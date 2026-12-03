async page => {
  const base = 'http://127.0.0.1:5216/cores-timesheet/#/tools'
  const serial = 'TEST-RETRY-20261203'
  let lostMetadata = false, lostSecondOriginal = false, originals = 0, inserts = 0
  await page.route('**/rest/v1/tools*', async route => {
    if (new URL(route.request().url()).hostname !== 'giwexoouqxioxkjhoxoe.supabase.co') throw Error('Dev required')
    if (route.request().method() === 'POST') inserts++
    await route.continue()
  })
  await page.route('**/rest/v1/tool_photos*', async route => {
    if (route.request().method() === 'POST' && !lostMetadata) {
      const response = await route.fetch()
      if (!response.ok()) throw Error('Test photo insert failed')
      lostMetadata = true
      return route.abort('failed') // server committed, but browser lost the response
    }
    return route.continue()
  })
  await page.route('**/storage/v1/object/tool-photos/**', async route => {
    if (route.request().method() === 'POST' && /-original\.png(?:\?|$)/.test(route.request().url())) {
      originals++
      if (lostMetadata && originals === 3 && !lostSecondOriginal) {
        const response = await route.fetch()
        if (!response.ok()) throw Error('Test original upload failed')
        lostSecondOriginal = true
        return route.abort('failed') // object exists, response lost before metadata
      }
    }
    return route.continue()
  })
  await page.goto(base)
  await page.getByRole('button', { name: '+ Add tool', exact: true }).click()
  const dialog = page.getByRole('dialog', { name: 'Add tool', exact: true })
  await dialog.getByLabel('Serial Number', { exact: true }).fill('  081224903  ')
  await dialog.getByLabel('Calibration expires *', { exact: true }).fill('2027-12-03')
  await dialog.getByRole('button', { name: 'Save tool', exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: 'already used' }).waitFor()
  if (inserts !== 0) throw Error('Duplicate must be caught before saving')
  await dialog.getByLabel('Serial Number', { exact: true }).fill(serial)
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jK1kAAAAASUVORK5CYII=', 'base64')
  for (const name of ['TEST-retry-a.png', 'TEST-retry-b.png']) {
    await dialog.getByLabel('+ Add another photo', { exact: true }).setInputFiles({ name, mimeType: 'image/png', buffer: pixel })
  }
  await dialog.getByRole('button', { name: 'Save tool', exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: 'record is saved' }).waitFor()
  if (!lostMetadata) throw Error('Lost photo-metadata response not exercised')
  await dialog.getByRole('button', { name: 'Save tool', exact: true }).click()
  await dialog.getByRole('alert').filter({ hasText: 'TEST-retry-b.png' }).waitFor()
  if (!lostSecondOriginal) throw Error('Lost original response not exercised')
  await dialog.getByRole('button', { name: 'Save tool', exact: true }).click()
  await dialog.waitFor({ state: 'hidden' })
  if (inserts !== 1) throw Error('Retry created another tool record')
  if (await page.getByRole('row').filter({ hasText: serial }).count() !== 1) throw Error('Expected exactly one saved tool')
  await page.getByRole('row').filter({ hasText: serial }).getByRole('button', { name: 'Micrometer', exact: true }).click()
  await page.getByRole('heading', { name: 'Details', exact: true }).waitFor()
  if (await page.getByText('Extra photo', { exact: true }).count() !== 2) throw Error('Exactly two photos should survive')
  const history = page.locator('section').filter({ has: page.getByRole('heading', { name: 'History', exact: true }) })
  if (await history.getByRole('row').filter({ hasText: 'Added photo: extra photo' }).count() !== 2) throw Error('Photo history duplicated or lost')
  const details = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Details', exact: true }) })
  await details.getByLabel('Serial Number', { exact: true }).fill('081224903')
  await details.getByRole('button', { name: 'Save', exact: true }).click()
  await details.getByRole('alert').filter({ hasText: 'already used' }).waitFor()
  await page.reload()
  await details.getByLabel('Serial Number', { exact: true }).waitFor()
  if (await details.getByLabel('Serial Number', { exact: true }).inputValue() !== serial) throw Error('Duplicate edit was persisted')
  await page.unroute('**/rest/v1/tools*')
  await page.unroute('**/rest/v1/tool_photos*')
  await page.unroute('**/storage/v1/object/tool-photos/**')
  return { serial, toolInserts: inserts, lostMetadataResponseRecovered: lostMetadata, lostOriginalResponseRecovered: lostSecondOriginal, photos: 2, duplicateAddAndEditRejected: true }
}
