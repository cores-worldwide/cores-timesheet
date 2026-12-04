import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CATS, buildName, namingFields, statusOf, needsReminder, actionText, sortTools, toolLabel, addYears, addMonths, specSummary, typeOf, toolSpecs, toolChoices } from '../src/utils/tools.js'
import { buildToolsReport } from '../src/utils/toolsPdf.js'
import { reminderSchedule, reminderDue, reminderField } from '../supabase/functions/tool-reminders/rules.js'

const T = '2026-12-01'
const mic = (o = {}) => ({ id: 'x', tool_type: 'measuring', name: 'Outside micrometer, digital', make: 'Asimeto', range_text: '6–7 in', sticker_id: '081224903', status: 'active', expires: '2027-09-24', ...o })

test('status from the expiry date', () => {
  assert.equal(statusOf(mic(), T).key, 'ok')
  assert.equal(statusOf(mic({ expires: '2027-01-01' }), T).key, 'soon')       // 31 days
  assert.equal(statusOf(mic({ expires: '2027-01-02' }), T).key, 'ok')         // 32 days
  assert.equal(statusOf(mic({ expires: '2026-12-01' }), T).key, 'soon')       // expires today: still in date
  assert.equal(statusOf(mic({ expires: '2026-11-30' }), T).key, 'overdue')
  assert.equal(statusOf(mic({ expires: null }), T).key, 'nodate')
})

test('repair, out and retired win over dates', () => {
  assert.equal(statusOf(mic({ status: 'repair', expires: '2020-01-01' }), T).key, 'repair')
  assert.equal(statusOf(mic({ status: 'cal', expires: '2020-01-01' }), T).key, 'cal')
  assert.equal(statusOf(mic({ status: 'retired' }), T).key, 'retired')
  assert.equal(statusOf(mic({ status: 'cal' }), T).text, 'Out for calibration')
  assert.equal(statusOf({ ...mic({ status: 'cal' }), tool_type: 'chain' }, T).text, 'Out for inspection')
})

test('emails only at 30 and 7 days, with independent delivery records', () => {
  assert.equal(needsReminder(mic({ expires: '2026-12-31' }), T), true)
  assert.equal(needsReminder(mic({ expires: '2026-12-31', reminded_for_expires: '2026-12-31' }), T), false)
  assert.equal(needsReminder(mic({ expires: '2027-12-31', reminded_for_expires: '2026-12-31' }), T), false) // new date, too far out
  const tool = mic({ expires: '2026-12-31', reminded_for_expires: '2026-12-31' })
  assert.equal(reminderDue(tool, '2026-12-24'), 7)
  assert.equal(needsReminder({ ...tool, reminded_7_for_expires: tool.expires }, '2026-12-24'), false)
  assert.equal(reminderDue({ ...tool, expires: '2027-01-23' }, '2026-12-24'), 30) // new expiry resets eligibility
  assert.equal(reminderField(30), 'reminded_for_expires')
  assert.equal(reminderField(7), 'reminded_7_for_expires')
  for (const days of [-1, 0, 1, 6, 8, 29, 31, 32]) {
    const expires = new Date(T + 'T12:00:00Z')
    expires.setUTCDate(expires.getUTCDate() + days)
    assert.equal(needsReminder(mic({ expires: expires.toISOString().slice(0, 10) }), T), false, `no email ${days} days before expiry`)
  }
})

test('neither reminder sends for repair, out, retired, deleted or undated units', () => {
  for (const expires of ['2026-12-31', '2026-12-08', '2026-05-31']) {
    for (const status of ['repair', 'cal', 'retired']) {
      assert.equal(needsReminder(mic({ expires, status }), T), false, `${status} ${expires}`)
    }
    assert.equal(needsReminder(mic({ expires, deleted_at: '2026-12-01T00:00:00Z' }), T), false)
  }
  assert.equal(needsReminder(mic({ expires: '2026-12-31', status: 'repair' }), T), false)
  assert.equal(needsReminder(mic({ expires: '2026-12-31', status: 'cal' }), T), false)
  assert.equal(needsReminder(mic({ expires: '2026-12-31', status: 'retired' }), T), false)
  assert.equal(needsReminder(mic({ expires: '2026-12-31', deleted_at: '2026-12-01T00:00:00Z' }), T), false)
  assert.equal(needsReminder(mic({ expires: null }), T), false)
  assert.equal(needsReminder(mic({ expires: '2027-01-02' }), T), false)
})

test('calendar reminder dates work across leap days, year boundaries and daylight saving', () => {
  for (const [expires, thirty, seven] of [
    ['2027-01-02', '2026-12-03', '2026-12-26'],
    ['2028-03-01', '2028-01-31', '2028-02-23'],
    ['2027-03-20', '2027-02-18', '2027-03-13'],
    ['2027-11-20', '2027-10-21', '2027-11-13'],
  ]) {
    const tool = mic({ expires })
    assert.deepEqual(reminderSchedule(tool).map(({ days, date }) => [days, date]), [[30, thirty], [7, seven]])
    assert.equal(reminderDue(tool, thirty), 30)
    assert.equal(reminderDue(tool, seven), 7)
  }
})

test('labels and words per kind', () => {
  assert.equal(toolLabel(mic()), 'Outside micrometer, digital (Asimeto 6–7 in, S/N 081224903)')
  const chain = { tool_type: 'chain', name: 'Chain block', capacity: '2 t', status: 'active', expires: '2026-11-01' }
  assert.equal(specSummary(chain), '2 t')
  assert.equal(typeOf(chain).cat, 'rigging')
  assert.match(actionText(chain, T), /inspection expired Nov 1, 2026/)
  assert.match(actionText(mic({ status: 'repair', status_date: '2026-12-01', status_where: 'the shop' }), T), /out of service since Dec 1, 2026/)
  assert.equal(actionText(mic(), T), '')
})

test('dates', () => {
  assert.equal(addYears('2026-09-24', 1), '2027-09-24')
  assert.equal(addMonths('2027-09-24', -1), '2027-08-24')
})

test('unit selection gives matching examples without converting stored readings', () => {
  const original = mic({ unit_system: 'metric' })
  assert.equal(toolSpecs(original).find(([key]) => key === 'range_text')[2], 'e.g. 0–25 mm')
  assert.equal(toolSpecs(original).find(([key]) => key === 'resolution')[2], 'e.g. 0.001 mm')
  assert.equal(original.range_text, '6–7 in')
  assert.equal(toolSpecs({ tool_type: 'torque', unit_system: 'metric' })[0][2], 'e.g. 20–200 N·m')
  assert.equal(toolSpecs({ tool_type: 'forklift', unit_system: 'imperial' })[0][2], 'e.g. 5,000 lb')
  assert.equal(toolSpecs({ tool_type: 'forklift', unit_system: 'metric' })[1][2], 'e.g. 3 m')
  assert.deepEqual(toolSpecs(mic()), typeOf(mic()).specs)
})

test('editable dropdown choices reuse existing values and include new saved entries', () => {
  const tools = [{ make: ' Starrett ', done_by: 'Example lab', capacity: '2 t' }, { make: 'starrett', capacity: '2 T' }, { make: 'Asimeto', capacity: '5 t' }, { make: null }]
  assert.deepEqual(toolChoices(tools, 'make'), ['Asimeto', 'Starrett'])
  assert.deepEqual(toolChoices([...tools, { make: 'New make' }], 'make'), ['Asimeto', 'New make', 'Starrett'])
  assert.deepEqual(toolChoices(tools, 'done_by'), ['Example lab'])
  assert.deepEqual(toolChoices(tools, 'capacity'), ['2 t', '5 t'])
})

test('sort puts overdue and repair first', () => {
  const list = sortTools([mic({ id: 'a' }), mic({ id: 'b', status: 'repair' }), mic({ id: 'c', expires: '2026-01-01' }), mic({ id: 'd', status: 'retired' })], T)
  assert.deepEqual(list.map((t) => t.id), ['c', 'b', 'a', 'd'])
})

test('status report PDF builds, and runs to a second page when long', () => {
  const one = buildToolsReport([mic(), mic({ id: 'r', status: 'retired', status_date: '2026-11-01', status_reason: 'Lost' })], T)
  assert.equal(one.getNumberOfPages(), 1)
  const eighteen = buildToolsReport(Array.from({ length: 18 }, (_, i) => mic({ id: 'e' + i })), T)
  assert.equal(eighteen.getNumberOfPages(), 1)  // a status word must never wrap letter by letter onto extra pages
  const many = Array.from({ length: 40 }, (_, i) => mic({ id: 'm' + i, range_text: i + '–' + (i + 1) + ' in' }))
  const doc = buildToolsReport(many, T)
  assert.ok(doc.getNumberOfPages() >= 2)
  assert.ok(doc.output('arraybuffer').byteLength > 1000)
})

test('name built from type, kind and digital/analog', () => {
  assert.equal(buildName({ tool_type: 'measuring', kind: 'Outside', readout: 'digital' }), 'Outside micrometer, digital')
  assert.equal(buildName({ tool_type: 'measuring', kind: 'Inside', readout: 'analog' }), 'Inside micrometer, analog')
  assert.equal(buildName({ tool_type: 'measuring' }), 'Micrometer')
  assert.equal(buildName({ tool_type: 'torque', kind: 'Click' }), 'Click torque wrench')
  assert.equal(buildName({ tool_type: 'chain', kind: 'Electric' }), 'Electric chain block')
  assert.equal(buildName({ tool_type: 'crane', name: ' Gantry crane ' }), 'Gantry crane')
  assert.equal(buildName({ tool_type: 'bore', kind: 'Dial' }), 'Dial bore gauge')
  assert.equal(buildName({ tool_type: 'finger', name: 'anything' }), 'Lever indicator')
  // a kind from another type is dropped when the type changes
  assert.deepEqual(namingFields({ tool_type: 'torque', kind: 'Outside', readout: 'digital' }), { kind: null, readout: null, name: 'Torque wrench' })
})

test('forklift names use the fuel kind and inspection fields in their own group', () => {
  for (const kind of ['Electric', 'Propane', 'Diesel']) {
    assert.equal(buildName({ tool_type: 'forklift', kind }), `${kind} forklift`)
  }
  assert.equal(buildName({ tool_type: 'forklift' }), 'Forklift')
  assert.deepEqual(namingFields({ tool_type: 'forklift', kind: 'Manual', readout: 'digital' }), { kind: null, readout: null, name: 'Forklift' })
  const ty = typeOf({ tool_type: 'forklift' })
  assert.equal(ty.cat, 'forklift')
  assert.equal(ty.by, 'Inspected by')
  assert.equal(ty.exp, 'Inspection expires')
  assert.deepEqual(ty.specs.map(([column, label]) => [column, label]), [['capacity', 'Capacity'], ['lift', 'Lift height']])
})

test('three groups have matching add defaults and a consistent sort order', () => {
  for (const group of Object.values(CATS)) {
    assert.equal(typeOf({ tool_type: group.defaultType }).cat, group.key)
  }
  const measuring = mic({ id: 'measure' })
  const rigging = mic({ id: 'rigging', tool_type: 'chain', name: 'Manual chain block' })
  const forklift = mic({ id: 'forklift', tool_type: 'forklift', name: 'Propane forklift' })
  for (const list of [[forklift, rigging, measuring], [rigging, measuring, forklift], [measuring, forklift, rigging]]) {
    assert.deepEqual(sortTools(list, T).map(t => t.id), ['measure', 'rigging', 'forklift'])
  }
})
