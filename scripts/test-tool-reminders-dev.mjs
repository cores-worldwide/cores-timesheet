// Real dev database/function integration, using existing tools only. Always
// dry_run: no email, changes, production access or fixture cleanup required.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import { reminderDue, reminderSchedule } from '../supabase/functions/tool-reminders/rules.js'

const DEV = 'https://giwexoouqxioxkjhoxoe.supabase.co'
const env = Object.fromEntries(fs.readFileSync(new URL('../.env.development.local', import.meta.url), 'utf8')
  .split('\n').filter((line) => /^[A-Z_]+=/.test(line)).map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1).trim()]))
assert.equal(env.VITE_SUPABASE_URL, DEV, 'dev database required')
const headers = { apikey: env.VITE_SUPABASE_ANON_KEY, Authorization: `Bearer ${env.VITE_SUPABASE_ANON_KEY}` }
const secret = fs.readFileSync(os.homedir() + '/.config/cores-dev/tool-reminders-secret', 'utf8').trim()
const load = async () => {
  const result = await fetch(DEV + '/rest/v1/tools?select=id,name,tool_type,expires,status,deleted_at,reminded_for_expires,reminded_7_for_expires&order=id', { headers: { ...headers, 'Accept-Profile': 'Cores' } })
  assert.equal(result.status, 200)
  return result.json()
}
const before = await load()
const active = before.find((t) => t.status === 'active' && !t.deleted_at && t.expires && t.reminded_for_expires !== t.expires && t.reminded_7_for_expires !== t.expires)
assert.ok(active, 'an existing active dev tool with unsent milestones is required')
const dates = reminderSchedule(active).map((r) => r.date)
const offset = (date, days) => { const d = new Date(date + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10) }
const repair = before.find((t) => t.status === 'repair' && t.expires && !t.deleted_at)
assert.ok(repair, 'an existing repair tool is required')
dates.push(...reminderSchedule({ ...repair, status: 'active' }).map((r) => r.date), offset(active.expires, -29), offset(active.expires, -8), active.expires, offset(active.expires, 1))
let preview
for (const today of [...new Set(dates)]) {
  const response = await fetch(DEV + '/functions/v1/tool-reminders', {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ secret, today, dry_run: true }),
  })
  assert.equal(response.status, 200, 'dev function must succeed')
  const result = await response.json()
  assert.equal(result.sent, false)
  const expected = before.filter((t) => reminderDue(t, today) !== null).map((t) => `${t.id}:${reminderDue(t, today)}`).sort()
  assert.deepEqual(result.tools.map((t) => `${t.id}:${t.reminder_days}`).sort(), expected)
  assert.ok(!result.tools.some((t) => t.id === repair.id), 'repair unit must never appear')
  if (!preview && result.text) preview = { today, subject: result.subject, text: result.text }
}
assert.deepEqual(await load(), before, 'preview must not change any tool or delivery marker')
fs.mkdirSync(new URL('../supabase/.temp/', import.meta.url), { recursive: true })
fs.writeFileSync(new URL('../supabase/.temp/reminder-email-preview.txt', import.meta.url),
  `DEV PREVIEW — simulated check date ${preview.today}. No email sent.\n\nSubject: ${preview.subject}\n\n${preview.text}\n`)
console.log(JSON.stringify({ project: 'cores-timesheets-dev', checks: new Set(dates).size, existingTools: before.length, repairExcluded: true, databaseUnchanged: true, emailsSent: 0, preview: 'supabase/.temp/reminder-email-preview.txt' }))
