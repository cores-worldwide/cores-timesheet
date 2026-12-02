import { jsPDF } from 'jspdf'
import { typeOf, specSummary, statusOf, actionText, sortTools, fmtDate, toolLabel } from './tools.js'

// Tools tab "Status report (PDF)" (Jim, 2026-12-01): Letter landscape —
// counts, every tool in use, retired tools, and what needs action. Runs on
// as many pages as the list needs.

const REPORT_STATUS = { overdue: 'QUARANTINED', nodate: 'NO DATE', repair: 'IN REPAIR', soon: 'DUE SOON', cal: 'OUT', ok: 'IN DATE' }
const RED = [168, 40, 28], PURPLE = [74, 45, 133], AMBER = [122, 79, 0], BLUE = [29, 90, 158], INK = [26, 26, 26]
const COLOR = { overdue: RED, nodate: RED, repair: PURPLE, soon: AMBER, cal: BLUE, ok: INK }

export function buildToolsReport(tools, today) {
  const doc = new jsPDF({ unit: 'pt', format: 'letter', orientation: 'landscape' })
  const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight()
  const M = 40
  const rows = sortTools(tools, today).map((t) => ({ t, s: statusOf(t, today), ty: typeOf(t) }))
  const inUse = rows.filter((r) => r.s.key !== 'retired')
  const retired = rows.filter((r) => r.s.key === 'retired')
  let y = M

  const header = () => {
    doc.setTextColor(...INK)
    doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.text('CORES WORLDWIDE', M, y + 10)
    doc.setFontSize(20); doc.text('Tool calibration & inspection status', M, y + 34)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(10)
    doc.text('As of ' + fmtDate(today), W - M, y + 14, { align: 'right' })
    doc.text(inUse.length + ' tools in use' + (retired.length ? ', ' + retired.length + ' retired' : ''), W - M, y + 30, { align: 'right' })
    doc.setLineWidth(1.5); doc.line(M, y + 44, W - M, y + 44)
    y += 60
  }
  const newPage = () => { doc.addPage(); y = M; header() }
  const need = (h) => { if (y + h > H - M - 20) newPage() }
  header()

  // Count boxes
  const counts = { overdue: 0, soon: 0, cal: 0, repair: 0, ok: 0 }
  for (const r of inUse) counts[r.s.key === 'nodate' ? 'overdue' : r.s.key] += 1
  const boxes = [['overdue', "Quarantined — don't use"], ['soon', 'Due within a month'], ['cal', 'Out for calibration / inspection'], ['repair', "In repair — don't use"], ['ok', 'In date']]
  const bw = (W - 2 * M - 4 * 8) / 5
  boxes.forEach(([k, label], i) => {
    const x = M + i * (bw + 8)
    const hot = counts[k] > 0 && k !== 'ok'
    doc.setDrawColor(...(hot ? COLOR[k] : [150, 150, 150])); doc.setLineWidth(hot ? 1.5 : 0.75)
    doc.roundedRect(x, y, bw, 44, 3, 3)
    doc.setTextColor(...(hot ? COLOR[k] : INK)); doc.setFont('helvetica', 'bold'); doc.setFontSize(18); doc.text(String(counts[k]), x + 8, y + 22)
    doc.setTextColor(60, 60, 60); doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.text(label, x + 8, y + 36)
  })
  doc.setDrawColor(0, 0, 0)
  y += 62

  const list = (title, items) => {
    if (!items.length) return
    if (y > M + 60) y += 4
    need(30)
    doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text(title, M, y); y += 15
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5)
    for (const it of items) {
      const lines = doc.splitTextToSize(it, W - 2 * M - 14)
      need(lines.length * 12 + 2)
      doc.text('•', M + 2, y); doc.text(lines, M + 14, y)
      y += lines.length * 12 + 2
    }
  }
  const actions = inUse.map((r) => actionText(r.t, today)).filter(Boolean)
  list('Needs action', actions.length ? actions : ['Nothing needs action.'])
  y += 14

  // Table
  const cols = [['Tool', 150], ['Make / model', 104], ['Size / range', 62], ['Serial Number', 66], ['Calibrated / inspected by', 118], ['Last done', 62], ['Expires', 82], ['Status', 0]]
  const used = cols.reduce((a, [, w]) => a + w, 0)
  cols[cols.length - 1][1] = W - 2 * M - used
  if (cols[cols.length - 1][1] < 60) throw new Error('Status report columns are too wide for the page')
  const tableHead = () => {
    doc.setTextColor(...INK); doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5)
    let x = M
    for (const [h, w] of cols) { doc.text(h, x + 3, y); x += w }
    doc.setLineWidth(1); doc.line(M, y + 4, W - M, y + 4)
    y += 15
  }
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...INK); doc.text('Tools in use', M, y); y += 16
  tableHead()
  doc.setFontSize(8.5)
  for (const { t, s } of inUse) {
    const cells = [
      t.name, [t.make, t.model].filter(Boolean).join(' ') || '—', specSummary(t) || '—', t.sticker_id || '—', t.done_by || '—',
      fmtDate(t.last_done), fmtDate(t.expires) + (s.key === 'repair' ? ' (sent for repair)' : ''), REPORT_STATUS[s.key],
    ]
    doc.setFont('helvetica', 'normal')
    const wrapped = cells.map((c, i) => doc.splitTextToSize(String(c), cols[i][1] - 6))
    const lines = Math.max(...wrapped.map((w) => w.length))
    const h = lines * 10 + 6
    if (y + h > H - M - 20) { newPage(); tableHead() }
    let x = M
    wrapped.forEach((w, i) => {
      w.forEach((line, n) => {
        doc.setFont('helvetica', i === 0 || i === 7 ? 'bold' : 'normal')
        doc.setTextColor(...(i === 7 ? COLOR[s.key] : INK))
        doc.setFontSize(8.5)
        doc.text(line, x + 3, y + n * 10)
      })
      x += cols[i][1]
    })
    doc.setDrawColor(190, 190, 190); doc.setLineWidth(0.5); doc.line(M, y + h - 7, W - M, y + h - 7); doc.setDrawColor(0, 0, 0)
    y += h
  }

  list('Retired tools', retired.map((r) => toolLabel(r.t) + ' — retired ' + fmtDate(r.t.status_date) + (r.t.status_reason ? ': ' + r.t.status_reason : '')))

  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(90, 90, 90)
    doc.text('Printed from the Tools tab · Cores Worldwide timesheets', M, H - M + 10)
    doc.text('Page ' + p + ' of ' + pages, W - M, H - M + 10, { align: 'right' })
  }
  return doc
}

export function downloadToolsReport(tools, today) {
  buildToolsReport(tools, today).save('Tool status ' + today + '.pdf')
}
