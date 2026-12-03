import assert from 'node:assert/strict'

// Exercise the actual handler and Supabase queries; intercept every outgoing
// request. No test can send email or connect to a real database.
Deno.test('reminder handler: milestones, delivery records, pauses and retry', async (test) => {
  const envNames = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY', 'TOOL_REMINDERS_SECRET', 'TOOL_REMINDER_TO', 'RESEND_API_KEY']
  const savedEnv = new Map(envNames.map((name) => [name, Deno.env.get(name)]))
  const env = ['https://dev-reminders.example.invalid', 'test-service-key', 'test-secret', 'jim@example.invalid', 'test-mail-key']
  envNames.forEach((name, i) => Deno.env.set(name, env[i]))
  const savedServe = Deno.serve
  const savedFetch = globalThis.fetch
  let handler: (req: Request) => Promise<Response>
  Deno.serve = ((serveHandler: typeof handler) => { handler = serveHandler; return {} }) as typeof Deno.serve
  let rows: any[] = []
  let mail: any[] = []
  let writes: any[] = []
  let failMail = false
  const tool = (id: string, expires: string, other = {}) => ({ id, expires, tool_type: 'measuring', name: 'TEST micrometer', status: 'active', deleted_at: null, ...other })
  const response = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } })
  globalThis.fetch = async (input, init) => {
    const request = input instanceof Request ? input : new Request(input, init)
    const url = new URL(request.url)
    if (url.origin === 'https://api.resend.com' && request.method === 'POST') {
      mail.push(await request.json())
      return response(failMail ? { error: 'test failure' } : { id: 'test-email' }, failMail ? 503 : 200)
    }
    assert.equal(url.origin, env[0], 'no other network destination permitted')
    if (url.pathname.endsWith('/rpc/usage_bump')) return response(null)
    assert.equal(url.pathname, '/rest/v1/tools')
    if (request.method === 'GET') {
      assert.equal(url.searchParams.get('status'), 'eq.active')
      assert.equal(url.searchParams.get('deleted_at'), 'is.null')
      assert.equal(url.searchParams.get('expires'), 'in.(2027-01-02,2026-12-10)')
      return response(rows)
    }
    assert.equal(request.method, 'PATCH')
    const patch = await request.json()
    writes.push(patch)
    const row = rows.find((row) => 'eq.' + row.id === url.searchParams.get('id'))
    assert.equal(url.searchParams.get('expires'), 'eq.' + row.expires)
    assert.equal(url.searchParams.get('status'), 'eq.active')
    Object.assign(row, patch)
    return new Response(null, { status: 204 })
  }
  const call = (body = {}) => handler(new Request('https://mailer.example.invalid', { method: 'POST', body: JSON.stringify({ secret: 'test-secret', today: '2026-12-03', ...body }) }))
  const reset = (data: any[]) => { rows = data; mail = []; writes = []; failMail = false }
  try {
    await import('./index.ts')
    await test.step('unauthorized callers cannot read or send', async () => {
      reset([])
      assert.equal((await call({ secret: 'wrong' })).status, 401)
      assert.equal(mail.length, 0)
    })
    await test.step('one email groups only the 30-day and 7-day tools', async () => {
      reset([
        tool('thirty', '2027-01-02'), tool('seven', '2026-12-10', { reminded_for_expires: '2026-12-10' }),
        tool('repair30', '2027-01-02', { status: 'repair' }), tool('repair7', '2026-12-10', { status: 'repair' }),
        tool('out', '2026-12-10', { status: 'cal' }), tool('retired', '2027-01-02', { status: 'retired' }),
        tool('deleted', '2026-12-10', { deleted_at: '2026-12-01' }),
        tool('overdue', '2026-12-02'), tool('tomorrow', '2026-12-04'), tool('twentynine', '2027-01-01'),
      ])
      const result = await (await call()).json()
      assert.equal(result.sent, true)
      assert.deepEqual(result.tools.map((t: any) => [t.id, t.reminder_days]), [['thirty', 30], ['seven', 7]])
      assert.equal(mail.length, 1)
      assert.deepEqual(mail[0].to, ['jim@example.invalid'])
      assert.match(mail[0].text, /expires in 30 days/)
      assert.match(mail[0].text, /expires in 7 days/)
      assert.deepEqual(writes, [{ reminded_for_expires: '2027-01-02' }, { reminded_7_for_expires: '2026-12-10' }])
      assert.equal((await (await call()).json()).sent, false)
      assert.equal(mail.length, 1, 'same-day retry cannot send again')
    })
    await test.step('repair-only and non-milestone days send nothing', async () => {
      reset([tool('repair', '2026-12-10', { status: 'repair' }), tool('late', '2026-12-01')])
      assert.equal((await (await call()).json()).sent, false)
      assert.equal(mail.length, 0)
      assert.equal(writes.length, 0)
    })
    await test.step('preview does not send or mark; inspection uses the right words', async () => {
      reset([tool('forklift', '2026-12-10', { tool_type: 'forklift', capacity: '5,000 lb' })])
      const result = await (await call({ dry_run: true })).json()
      assert.equal(result.dry_run, true)
      assert.match(result.subject, /7-day inspection reminder/)
      assert.match(result.text, /5,000 lb/)
      assert.equal(mail.length, 0)
      assert.equal(writes.length, 0)
    })
    await test.step('mail failure leaves milestones eligible for retry', async () => {
      reset([tool('thirty', '2027-01-02')])
      failMail = true
      assert.equal((await call()).status, 502)
      assert.equal(writes.length, 0)
      failMail = false
      assert.equal((await (await call()).json()).sent, true)
      assert.deepEqual(writes, [{ reminded_for_expires: '2027-01-02' }])
    })
  } finally {
    Deno.serve = savedServe
    globalThis.fetch = savedFetch
    for (const [name, value] of savedEnv) value === undefined ? Deno.env.delete(name) : Deno.env.set(name, value)
  }
})
