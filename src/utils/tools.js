// Tools tab rules (Jim, 2026-12-01), shared by the Tools screen, its status
// report PDF and scripts/test-tools.mjs. Measuring tools are calibrated;
// Rigging and Forklifts are inspected — same lifecycle, different fields.
import { reminderDue } from '../../supabase/functions/tool-reminders/rules.js'
export { reminderSchedule } from '../../supabase/functions/tool-reminders/rules.js'

const CAL = {
  check: 'calibration', Check: 'Calibration', by: 'Calibrated by', last: 'Last calibrated', exp: 'Calibration expires',
  doneOn: 'Calibrated on', doneWord: 'Calibrated', sendBtn: 'Sent out for calibration', outWord: 'Out for calibration',
  tagLabel: 'Serial Number', stickerLabel: 'Calibration sticker', byPh: '',
}
const INSP = {
  check: 'inspection', Check: 'Inspection', by: 'Inspected by', last: 'Last inspected', exp: 'Inspection expires',
  doneOn: 'Inspected on', doneWord: 'Inspected', sendBtn: 'Sent out for inspection', outWord: 'Out for inspection',
  tagLabel: 'Serial Number', stickerLabel: 'Inspection tag', byPh: '',
}

export const CATS = {
  measure: { key: 'measure', label: 'Measuring', defaultType: 'measuring', blurb: 'micrometers, torque wrenches — calibrated' },
  rigging: { key: 'rigging', label: 'Rigging', defaultType: 'chain', blurb: 'chain blocks, cranes, slings — inspected' },
  forklift: { key: 'forklift', label: 'Forklifts', defaultType: 'forklift', blurb: 'electric, propane, diesel — inspected' },
}

// specs: [column, label, placeholder]
export const TYPES = {
  measuring: { ...CAL, cat: 'measure', key: 'measuring', label: 'Micrometer', plural: 'Micrometers', namePh: 'e.g. Outside micrometer, digital',
    kinds: ['Outside', 'Inside', 'Depth'], readout: true,
    specs: [['range_text', 'Range', 'e.g. 0–1 in'], ['resolution', 'Reads to', 'e.g. 0.00005 in']] },
  torque: { ...CAL, cat: 'measure', key: 'torque', label: 'Torque wrench', plural: 'Torque wrenches', namePh: 'e.g. Click-type torque wrench',
    kinds: ['Click', 'Dial', 'Digital'],
    specs: [['range_text', 'Range', 'e.g. 60–600 ft-lb'], ['drive_size', 'Drive size', 'e.g. 1/2 in'], ['accuracy', 'Accuracy', 'e.g. ±4%']] },
  bore: { ...CAL, cat: 'measure', key: 'bore', label: 'Bore gauge', plural: 'Bore gauges', namePh: 'e.g. Dial bore gauge',
    kinds: ['Dial', 'Digital'],
    specs: [['range_text', 'Range', 'e.g. 2–6 in'], ['resolution', 'Reads to', 'e.g. 0.0001 in']] },
  // Jim, 2026-12-02: shop name for now; he'll rename it later.
  finger: { ...CAL, cat: 'measure', key: 'finger', label: 'Lever indicator', plural: 'Lever indicators', namePh: '',
    fixedName: true,
    specs: [['range_text', 'Range', 'e.g. 1–2 in'], ['resolution', 'Reads to', 'e.g. 0.0005 in']] },
  measureOther: { ...CAL, cat: 'measure', key: 'measureOther', label: 'Other measuring tool', plural: 'Other measuring', namePh: 'e.g. Dial bore gauge',
    specs: [['range_text', 'Range', 'e.g. 2–6 in'], ['resolution', 'Reads to / accuracy', 'e.g. 0.0001 in']] },
  chain: { ...INSP, cat: 'rigging', key: 'chain', label: 'Chain block', plural: 'Chain blocks', namePh: 'e.g. Manual chain block',
    kinds: ['Manual', 'Electric'],
    specs: [['capacity', 'Capacity (WLL)', 'e.g. 2 t'], ['lift', 'Lift height', 'e.g. 3 m']] },
  crane: { ...INSP, cat: 'rigging', key: 'crane', label: 'Crane', plural: 'Cranes', namePh: 'e.g. Portable gantry crane',
    specs: [['capacity', 'Capacity (WLL)', 'e.g. 5 t'], ['lift', 'Span / reach', 'e.g. 6 m']] },
  electricHoist: { ...INSP, cat: 'rigging', key: 'electricHoist', label: 'Electric Hoist', plural: 'Electric Hoists', namePh: 'e.g. Electric Hoist #1',
    specs: [['capacity', 'Capacity (WLL)', 'e.g. 1/2 ton'], ['lift', 'Lift height', 'e.g. 3 m']] },
  forklift: { ...INSP, cat: 'forklift', key: 'forklift', label: 'Forklift', plural: 'Forklifts', namePh: 'e.g. Electric forklift',
    kinds: ['Electric', 'Propane', 'Diesel'],
    specs: [['capacity', 'Capacity', 'e.g. 5,000 lb'], ['lift', 'Lift height', 'e.g. 15 ft']] },
  rigOther: { ...INSP, cat: 'rigging', key: 'rigOther', label: 'Other rigging', plural: 'Other rigging', namePh: 'e.g. Wire rope sling, shackle, lifting beam',
    specs: [['capacity', 'Capacity (WLL)', 'e.g. 3.25 t'], ['lift', 'Size / length', 'e.g. 1/2 in × 10 ft']] },
}

export const SPEC_COLUMNS = ['range_text', 'resolution', 'drive_size', 'accuracy', 'capacity', 'lift']

export function typeOf(t) { return TYPES[t?.tool_type] || TYPES.measuring }

export const READOUTS = [['analog', 'Analog'], ['digital', 'Digital']]
export const UNIT_SYSTEMS = [['metric', 'Metric'], ['imperial', 'Imperial']]

export function toolChoices(tools, field) {
  const choices = new Map()
  for (const tool of tools) {
    const value = String(tool[field] || '').trim()
    if (value && !choices.has(value.toLowerCase())) choices.set(value.toLowerCase(), value)
  }
  return [...choices.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base', numeric: true }))
}

export function duplicateToolSerial(tools, serial, excludeId) {
  const value = String(serial || '').trim().toLowerCase()
  if (!value) return null
  return tools.find((tool) => !tool.deleted_at && tool.id !== excludeId && String(tool.sticker_id || '').trim().toLowerCase() === value) || null
}

// Examples guide entry; existing readings remain exactly as entered.
export function toolSpecs(t) {
  const metric = t.unit_system === 'metric'
  if (!UNIT_SYSTEMS.some(([key]) => key === t.unit_system)) return typeOf(t).specs
  const examples = typeOf(t).cat === 'measure'
    ? t.tool_type === 'torque'
      ? { range_text: metric ? 'e.g. 20–200 N·m' : 'e.g. 60–600 ft-lb' }
      : { range_text: metric ? 'e.g. 0–25 mm' : 'e.g. 0–1 in', resolution: metric ? 'e.g. 0.001 mm' : 'e.g. 0.00005 in' }
    : { capacity: metric ? 'e.g. 2,000 kg' : 'e.g. 5,000 lb', lift: metric ? 'e.g. 3 m' : 'e.g. 10 ft' }
  return typeOf(t).specs.map(([key, label, example]) => [key, label, examples[key] || example])
}

// Jim, 2026-12-02: micrometers, torque wrenches and chain blocks are named
// from Type + Kind (+ digital/analog), not typed. Crane and "Other" types keep
// the typed description. Same rule as the 20261202120000 migration.
export function hasKinds(t) { const ty = typeOf(t); return !!(ty.kinds || ty.fixedName) }
// The kind / readout / name to store for a tool being saved.
export function namingFields(t) {
  const ty = typeOf(t)
  return {
    kind: ty.kinds && ty.kinds.includes(t.kind) ? t.kind : null,
    readout: ty.readout && (t.readout === 'digital' || t.readout === 'analog') ? t.readout : null,
    name: buildName(t),
  }
}
export function buildName(t) {
  const ty = typeOf(t)
  if (ty.fixedName) return ty.label
  if (!ty.kinds) return (t.name || '').trim()
  const kind = ty.kinds.includes(t.kind) ? t.kind : ''
  const base = kind ? kind + ' ' + ty.label.toLowerCase() : ty.label
  const ro = ty.readout && (t.readout === 'digital' || t.readout === 'analog') ? ', ' + t.readout : ''
  return base + ro
}

// First spec, e.g. "6–7 in" or "2 t" — the "Range / size" column.
export function specSummary(t) { return t[typeOf(t).specs[0][0]] || '' }

export function specText(t) {
  return typeOf(t).specs.map(([k]) => {
    const v = t[k]
    if (!v) return ''
    if (k === 'resolution') return 'reads to ' + v
    if (k === 'drive_size') return v + ' drive'
    if (k === 'accuracy') return v + ' accuracy'
    if (k === 'capacity') return v + ' capacity'
    return v
  }).filter(Boolean).join(' · ')
}

// e.g. "Outside micrometer, digital (Asimeto 6–7 in, S/N 081224903)"
export function toolLabel(t) {
  const inner = [t.make, specSummary(t)].filter(Boolean).join(' ')
  const id = t.sticker_id ? 'S/N ' + t.sticker_id : ''
  const bits = [inner, id].filter(Boolean).join(', ')
  return t.name + (bits ? ' (' + bits + ')' : '')
}

// ---------- dates (plain YYYY-MM-DD strings, local time) ----------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
export function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') }
export function todayIso() { return iso(new Date()) }
function parse(s) { return new Date(s + 'T12:00:00') }
export function fmtDate(s) { if (!s) return '—'; const p = s.split('-'); return MONTHS[Number(p[1]) - 1] + ' ' + Number(p[2]) + ', ' + p[0] }
export function addYears(s, n) { if (!s) return ''; const d = parse(s); d.setFullYear(d.getFullYear() + n); return iso(d) }
export function addMonths(s, n) { if (!s) return ''; const d = parse(s); d.setMonth(d.getMonth() + n); return iso(d) }
export function daysBetween(a, b) { return Math.round((parse(b) - parse(a)) / 86400000) }

export const SOON_DAYS = 31

// Status order on the list: things that need someone first.
export const STATUS = {
  overdue: { key: 'overdue', order: 0, text: 'Quarantined', bg: '#fde8e6', fg: '#a8281c' },
  nodate: { key: 'nodate', order: 1, text: 'No expiry date', bg: '#fde8e6', fg: '#a8281c' },
  repair: { key: 'repair', order: 2, text: "Req's Repair", bg: '#efe9fa', fg: '#5b3a9e' },
  soon: { key: 'soon', order: 3, text: 'Due soon', bg: '#fdf1d8', fg: '#7a4f00' },
  cal: { key: 'cal', order: 4, text: 'Out', bg: '#e4eefa', fg: '#1d5a9e' },
  ok: { key: 'ok', order: 5, text: 'In service', bg: '#e6f4ea', fg: '#1e6b34' },
  retired: { key: 'retired', order: 6, text: 'Retired', bg: '#f0f0f0', fg: '#555' },
}

export function statusOf(t, today = todayIso()) {
  const ty = typeOf(t)
  if (t.status === 'retired') return STATUS.retired
  if (t.status === 'repair') return STATUS.repair
  if (t.status === 'cal') return { ...STATUS.cal, text: ty.outWord }
  if (!t.expires) return STATUS.nodate
  const left = daysBetween(today, t.expires)
  if (left < 0) return STATUS.overdue
  if (left <= SOON_DAYS) return { ...STATUS.soon, text: 'Due in ' + left + (left === 1 ? ' day' : ' days') }
  return STATUS.ok
}

// What the office needs to do, for the list's "Needs action" box and the PDF.
export function actionText(t, today = todayIso()) {
  const s = statusOf(t, today)
  const ty = typeOf(t)
  const name = toolLabel(t)
  if (s.key === 'repair') return name + ' — out of service since ' + fmtDate(t.status_date) + ', at ' + (t.status_where || 'the shop') + '. When it is back, record the new ' + ty.check + '.'
  if (s.key === 'cal') return name + ' — out for ' + ty.check + ' since ' + fmtDate(t.status_date) + (t.status_where ? ' at ' + t.status_where : '') + '. Enter the new dates when it is back.'
  if (s.key === 'overdue') return name + ' — ' + ty.check + ' expired ' + fmtDate(t.expires) + '. Do not use; send it out.'
  if (s.key === 'nodate') return name + ' — no ' + ty.check + ' expiry entered. Add the date from the sticker.'
  if (s.key === 'soon') return name + ' — ' + ty.check + ' expires ' + fmtDate(t.expires) + '. Send it out this month.'
  return ''
}

// Sort: needs-attention first, then by kind, name and range.
export function sortTools(list, today = todayIso()) {
  const num = (s) => { const m = /([\d.]+)/.exec(s || ''); return m ? Number(m[1]) : 9999 }
  return [...list].sort((a, b) => {
    const sa = statusOf(a, today), sb = statusOf(b, today)
    if (sa.order !== sb.order) return sa.order - sb.order
    const ca = typeOf(a).cat, cb = typeOf(b).cat
    if (ca !== cb) return Object.keys(CATS).indexOf(ca) - Object.keys(CATS).indexOf(cb)
    if (a.name !== b.name) return a.name.localeCompare(b.name)
    return num(specSummary(a)) - num(specSummary(b))
  })
}

// Email only on the exact 30-day and 7-day dates, once at each milestone.
// The list's 31-day "due soon" status is independent of the email schedule.
export function needsReminder(t, today = todayIso()) {
  return reminderDue(t, today) !== null
}

export const PHOTO_SLOTS = [
  ['closed', 'Case closed'],
  ['open', "Case open — what's inside"],
  ['sticker', 'Calibration sticker'],
  ['cert', 'Certification'],
]
export function slotLabel(slot, t) {
  // Keep existing photo attachments; change their labels for equipment.
  if (typeOf(t).cat !== 'measure' && slot === 'closed') return 'Overall view'
  if (typeOf(t).cat !== 'measure' && slot === 'open') return 'Identification plate'
  if (slot === 'sticker') return typeOf(t).stickerLabel
  if (slot === 'extra') return 'Extra photo'
  return (PHOTO_SLOTS.find(([k]) => k === slot) || [slot, slot])[1]
}

// Certification files (Jim, 2026-12-02): PDFs, Word, Excel, text or photos.
export const CERT_ACCEPT = 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt'
const EXT_TYPES = { pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', csv: 'text/csv', txt: 'text/plain',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', heic: 'image/heic', heif: 'image/heif', webp: 'image/webp' }
export function fileType(name, given) {
  if (given) return given
  const ext = String(name || '').split('.').pop().toLowerCase()
  return EXT_TYPES[ext] || 'application/octet-stream'
}
export function isImageFile(photo) { return !!photo && (!!photo.display_path || String(photo.content_type || '').startsWith('image/')) }
