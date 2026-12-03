async page => {
  const serial = 'TEST-RIGGING-IDS-20261203'
  let createdId
  await page.route('**/rest/v1/**', async route => {
    const request = route.request(), url = new URL(request.url())
    if (url.hostname !== 'giwexoouqxioxkjhoxoe.supabase.co') throw Error('Dev database required')
    if (request.method() === 'POST' && url.pathname === '/rest/v1/tools') {
      if (request.postDataJSON().sticker_id !== serial) throw Error('Only the synthetic tool may be created')
    }
    if (request.method() === 'PATCH' && url.pathname === '/rest/v1/tools' && url.searchParams.get('id') !== 'eq.' + createdId) throw Error('Only the synthetic tool may be edited')
    return route.continue()
  })
  await page.evaluate(() => { localStorage.setItem('cores_unlocked','true'); localStorage.setItem('cores_admin_name','Dev review') })
  await page.reload()
  await page.getByRole('button',{name:'+ Add tool',exact:true}).waitFor()
  if (!(await page.title()).startsWith('[DEV · dev DB]')) throw Error('Green dev banner required')
  await page.getByRole('tab',{name:/^Rigging/}).click()
  for (const name of ['Cores #','Inspection Tag #']) await page.getByRole('columnheader',{name,exact:true}).waitFor()
  await page.getByRole('button',{name:'+ Add tool',exact:true}).click()
  const add = page.getByRole('dialog',{name:'Add tool',exact:true})
  for (const type of ['chain','crane','rigOther']) {
    await add.getByRole('combobox',{name:/^Type/}).selectOption(type)
    for (const name of ['Cores #','Inspection Tag #']) await add.getByLabel(name,{exact:true}).waitFor()
  }
  await add.getByRole('button',{name:/^Measuring/}).click()
  if (await add.getByLabel('Cores #',{exact:true}).count()) throw Error('Rigging fields leaked into Measuring')
  await add.getByRole('button',{name:/^Forklifts/}).click()
  if (await add.getByLabel('Inspection Tag #',{exact:true}).count()) throw Error('Rigging fields leaked into Forklifts')
  await add.getByRole('button',{name:/^Rigging/}).click()
  await add.getByLabel('Serial Number',{exact:true}).fill(serial)
  await add.getByLabel('Cores #',{exact:true}).fill('TEST-CORE-001')
  await add.getByLabel('Inspection Tag #',{exact:true}).fill('TEST-TAG-001')
  await add.getByRole('combobox',{name:/^Kind/}).selectOption('Manual')
  await add.getByLabel('Inspection expires *',{exact:true}).fill('2027-12-03')
  const saved = page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/rest/v1/tools')
  await add.getByRole('button',{name:'Save tool',exact:true}).click()
  const response = await saved
  if(!response.ok())throw Error('Synthetic add failed')
  const created=await response.json(); createdId=created.id
  if(created.cores_number!=='TEST-CORE-001'||created.inspection_tag_number!=='TEST-TAG-001'||created.sticker_id!==serial)throw Error('Identifiers did not save independently')
  await add.waitFor({state:'hidden'})
  const row = page.getByRole('row').filter({hasText:serial})
  for (const value of ['TEST-CORE-001','TEST-TAG-001']) if(await row.getByRole('cell',{name:value,exact:true}).count()!==1)throw Error('Identifier column missing')
  const search=page.getByRole('searchbox',{name:'Search tools',exact:true})
  for (const value of ['TEST-CORE-001','TEST-TAG-001']) {
    await search.fill(value)
    if(await row.count()!==1)throw Error('Identifier search failed')
  }
  await search.fill('')
  await row.getByRole('button',{name:'Manual chain block',exact:true}).click()
  const details=page.locator('section').filter({has:page.getByRole('heading',{name:'Details',exact:true})})
  await details.getByLabel('Cores #',{exact:true}).waitFor()
  if(await details.getByLabel('Inspection Tag #',{exact:true}).inputValue()!=='TEST-TAG-001')throw Error('Tag lost in edit')
  await details.getByLabel('Cores #',{exact:true}).fill('TEST-CORE-002')
  await details.getByLabel('Inspection Tag #',{exact:true}).fill('TEST-TAG-002')
  await details.getByRole('button',{name:'Save',exact:true}).click()
  await page.getByRole('status').filter({hasText:'Saved.'}).waitFor()
  await page.reload()
  await details.getByLabel('Cores #',{exact:true}).waitFor()
  if(await details.getByLabel('Cores #',{exact:true}).inputValue()!=='TEST-CORE-002'||await details.getByLabel('Inspection Tag #',{exact:true}).inputValue()!=='TEST-TAG-002'||await details.getByLabel('Serial Number',{exact:true}).inputValue()!==serial)throw Error('Edit/reload changed identifiers')
  await page.setViewportSize({width:390,height:1000})
  const a=await details.getByLabel('Cores #',{exact:true}).boundingBox(), b=await details.getByLabel('Inspection Tag #',{exact:true}).boundingBox()
  if(Math.abs(a.y-b.y)>1||b.x<=a.x)throw Error('Identifier row misaligned on mobile')
  await page.screenshot({path:'/private/tmp/cores-rigging-identifiers/supabase/.temp/rigging-edit-mobile.png',fullPage:true})
  await page.setViewportSize({width:1440,height:1000})
  await page.getByRole('button',{name:'← All tools',exact:true}).click()
  await page.getByRole('tab',{name:/^Measuring/}).click()
  if(await page.getByRole('columnheader',{name:'Cores #',exact:true}).count())throw Error('Rigging columns leaked into Measuring')
  await page.getByRole('tab',{name:/^Rigging/}).click()
  await page.getByRole('columnheader',{name:'Inspection Tag #',exact:true}).waitFor()
  return {syntheticTool:createdId,allRiggingTypes:true,addEditReload:true,bothColumns:true,searchByBothIds:true,serialPreserved:true,mobilePair:true,productionWrites:0}
}
