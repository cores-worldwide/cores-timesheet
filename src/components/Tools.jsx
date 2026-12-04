import React, { useState, useEffect, useCallback, useMemo, useId, useRef } from 'react'
import './Tools.css'
import { useSearchParams } from 'react-router-dom'
import {
  CATS, TYPES, PHOTO_SLOTS, SPEC_COLUMNS, UNIT_SYSTEMS, toolSpecs, toolChoices, duplicateToolSerial, typeOf, specSummary, specText, toolLabel, statusOf,
  sortTools, fmtDate, todayIso, addYears, reminderSchedule, slotLabel, CERT_ACCEPT, isImageFile, READOUTS, hasKinds, buildName, namingFields } from '../utils/tools'
import { loadTools, createTool, updateTool, undoToolRepair, addPhoto, removeToolPhoto, originalUrl } from '../utils/toolsApi'
import { downloadToolsReport } from '../utils/toolsPdf'
import { getAdminName } from './PasswordGate'
import { newToolDraft, saveToolDraft } from '../utils/toolDraft'

// Tools tab (Jim, 2026-12-01): the office's calibrated measuring tools and
// inspected rigging and forklifts. Built from the mockup Tracy and Niki saw
// (https://claude.ai/artifact/WdD5L84seUo3x4gLdnid3e). Office only.

const C = {
  lbl: { display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#333', marginBottom: '0.25rem' },
  inp: { width: '100%', minWidth: 0, boxSizing: 'border-box', padding: '0.5rem 0.6rem', border: '1px solid #c5c9d1', borderRadius: '4px', fontSize: '0.95rem', fontFamily: 'inherit', minHeight: '40px', background: '#fff' },
  btn: { padding: '0.55rem 1rem', borderRadius: '4px', fontWeight: 600, fontSize: '0.92rem', minHeight: '42px', cursor: 'pointer', fontFamily: 'inherit', border: '1px solid #0066cc' },
  card: { background: '#fff', border: '1px solid #e2e4e8', borderRadius: '6px', padding: '1rem 1.1rem' },
  link: { background: 'none', border: 'none', padding: 0, color: '#0066cc', cursor: 'pointer', textDecoration: 'underline', fontSize: '0.92rem', fontFamily: 'inherit' },
  th: { padding: '0.6rem 0.75rem', fontWeight: 600, whiteSpace: 'nowrap' },
  td: { padding: '0.55rem 0.75rem', verticalAlign: 'middle' },
  grid2: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.8rem' },
}
const btn = (bg, fg = '#fff', border = bg) => ({ ...C.btn, background: bg, color: fg, borderColor: border })
const B = { primary: btn('#0066cc'), plain: btn('#fff', '#0066cc', '#0066cc'), purple: btn('#5b3a9e'), grey: btn('#fff', '#444', '#777'), red: btn('#a8281c') }

const RETIRE_WHY = ['Worn out', 'Broken — not worth repairing', 'Failed calibration or inspection', 'Lost', 'Replaced', 'Sold or given away', 'Other']
const EMPTY_FORM = { tool_type: 'measuring', kind: '', readout: '', unit_system: '', name: '', make: '', model: '', range_text: '', resolution: '', drive_size: '', accuracy: '', capacity: '', lift: '', sticker_id: '', cores_number: '', inspection_tag_number: '', done_by: '', last_done: '', expires: '', notes: '' }
const DRAFT_KEYS = ['tool_type', 'kind', 'readout', 'unit_system', 'name', 'make', 'model', ...SPEC_COLUMNS, 'sticker_id', 'cores_number', 'inspection_tag_number', 'done_by', 'last_done', 'expires', 'notes', 'jib_tool_id']
const clean = (v) => (typeof v === 'string' ? (v.trim() || null) : v || null)

function Dialog({ title, children, onClose, width = 560 }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(10,10,20,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '3rem 1rem', overflow: 'auto', zIndex: 1000 }}>
      <div role="dialog" aria-label={title} style={{ background: '#fff', borderRadius: '8px', padding: '1.4rem 1.5rem', width: '100%', maxWidth: width, boxShadow: '0 10px 30px rgba(0,0,0,0.25)' }}>
        <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.3rem' }}>{title}</h2>
        {children}
      </div>
    </div>
  )
}

function Field({ label, children, wide }) {
  return <div style={{ minWidth: 0, ...(wide ? { gridColumn: '1 / -1' } : {}) }}><label style={C.lbl}>{label}{children}</label></div>
}
// <label> wraps the control so clicks focus it; the label text sits above.
function Input({ label, value, onChange, type = 'text', placeholder, wide, note, choices }) {
  const listId = useId()
  return (
    <div style={{ minWidth: 0, ...(wide ? { gridColumn: '1 / -1' } : {}) }}>
      <label style={C.lbl}>{label}
        <input style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} type={type} max={type === 'date' ? '9999-12-31' : undefined} value={value || ''} placeholder={placeholder} list={choices ? listId : undefined} onChange={(e) => onChange(e.target.value)} />
      </label>
      {choices && <datalist id={listId}>{choices.map((choice) => <option key={choice} value={choice} />)}</datalist>}
      {note && <span style={{ display: 'block', fontSize: '0.78rem', color: '#666', marginTop: '0.2rem' }}>{note}</span>}
    </div>
  )
}

// Type-dependent naming boxes (Jim, 2026-12-02): Kind (+ Digital / analog for
// micrometers) for the common types, a typed description for Crane / Other.
function NameFields({ v, set, ty }) {
  if (ty.fixedName) return null
  if (!ty.kinds) return <Input label="Description *" value={v.name} onChange={set('name')} placeholder={ty.namePh} />
  return (
    <>
      <Field label="Kind">
        <select style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={ty.kinds.includes(v.kind) ? v.kind : ''} onChange={(e) => set('kind')(e.target.value)}>
          <option value="">— choose —</option>
          {ty.kinds.map((k) => <option key={k} value={k}>{k}</option>)}
        </select>
      </Field>
      {ty.readout && (
        <Field label="Digital / analog">
          <select style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={v.readout || ''} onChange={(e) => set('readout')(e.target.value)}>
            <option value="">— choose —</option>
            {READOUTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </Field>
      )}
    </>
  )
}

function TypeSelect({ value, onChange, cat }) {
  return (
    <select style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={value} onChange={(e) => onChange(e.target.value)}>
      {Object.values(CATS).filter((c) => !cat || c.key === cat).map((c) => (
        <optgroup key={c.key} label={c.label}>
          {Object.values(TYPES).filter((t) => t.cat === c.key).map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

// Keep the Add popup and edit screen in the same field order. Each explicit
// row keeps related inputs together, regardless of Type/Kind field counts.
function ToolFields({ value, set, tools, toolId, adding = false, expiryNote }) {
  const ty = typeOf(value)
  return (
    <div style={{ display: 'grid', gap: '0.8rem' }}>
      {ty.cat === 'rigging' ? (
        <div style={C.grid2}>
          <Input label="Cores #" value={value.cores_number} onChange={set('cores_number')} />
          <Input label={ty.tagLabel} value={value.sticker_id} onChange={set('sticker_id')} />
        </div>
      ) : <Input label={ty.tagLabel} value={value.sticker_id} onChange={set('sticker_id')} />}
      <div style={C.grid2}>
        <Field label="Type"><TypeSelect value={value.tool_type} onChange={set('tool_type')} cat={adding ? ty.cat : undefined} /></Field>
        <Field label="Units">
          <select style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={value.unit_system || ''} onChange={(e) => set('unit_system')(e.target.value)}>
            <option value="">— choose —</option>
            {UNIT_SYSTEMS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </Field>
      </div>
      <div style={C.grid2}>
        <Input label="Make" value={value.make} onChange={set('make')} choices={toolChoices(tools, 'make')} note="Choose an entry or type a new one." />
        <Input label="Model" value={value.model} onChange={set('model')} />
      </div>
      {!ty.fixedName && <div style={C.grid2}><NameFields v={value} set={set} ty={ty} /></div>}
      {ty.key === 'electricHoist' && (
        <Field label="Linked jib crane">
          <select style={C.inp} value={value.jib_tool_id || ''} onChange={(e) => set('jib_tool_id')(e.target.value)}>
            <option value="">None</option>
            {tools.filter((jib) => jib.tool_type === 'crane' && jib.id !== toolId).map((jib) =>
              <option key={jib.id} value={jib.id}>{jib.name}{jib.cores_number ? ' · Cores # ' + jib.cores_number : ''}</option>)}
          </select>
        </Field>
      )}
      <div style={C.grid2}>
        {toolSpecs(value).map(([key, label, example]) => <Input key={key} label={label} value={value[key]} onChange={set(key)} placeholder={example} choices={key === 'capacity' ? toolChoices(tools, 'capacity') : undefined} note={key === 'capacity' ? 'Choose an entry or type a new one.' : undefined} />)}
      </div>
      <div style={C.grid2}>
        <Input label={ty.last} type="date" value={value.last_done} onChange={set('last_done')} />
        <Input label={ty.exp + (adding ? ' *' : '')} type="date" value={value.expires} onChange={set('expires')} note={expiryNote} />
      </div>
      {ty.cat === 'rigging' ? (
        <div style={C.grid2}>
          <Input label={ty.by} value={value.done_by} onChange={set('done_by')} choices={toolChoices(tools, 'done_by')} note="Choose an entry or type a new one." />
          <Input label="Inspection Tag #" value={value.inspection_tag_number} onChange={set('inspection_tag_number')} />
        </div>
      ) : <Input label={ty.by} value={value.done_by} onChange={set('done_by')} choices={toolChoices(tools, 'done_by')} note="Choose an entry or type a new one." />}
    </div>
  )
}

function ErrorLine({ text }) {
  return text ? <p role="alert" style={{ margin: '0.8rem 0 0', color: '#a8281c', fontSize: '0.9rem' }}>{text}</p> : null
}

function Buttons({ children }) {
  return <div style={{ display: 'flex', justifyContent: 'flex-end', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1.2rem' }}>{children}</div>
}

function PhotoPick({ label, onFile, busy, accept = 'image/*' }) {
  return (
    <label style={{ color: '#0066cc', textDecoration: 'underline', cursor: busy ? 'wait' : 'pointer', fontSize: '0.85rem' }}>
      {label}
      <input type="file" accept={accept} disabled={busy} style={{ display: 'none' }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
    </label>
  )
}

// Current photos for a tool, in slot order: closed, open, sticker, cert, extras.
function photoList(t) {
  const out = []
  for (const [slot] of PHOTO_SLOTS) {
    const p = [...t.photos].reverse().find((x) => x.slot === slot)
    out.push({ slot, label: slotLabel(slot, t), photo: p || null })
  }
  t.photos.filter((x) => x.slot === 'extra').forEach((p) => out.push({ slot: 'extra', label: 'Extra photo', photo: p }))
  return out
}
function thumbOf(t) {
  const pick = (s) => [...t.photos].reverse().find((x) => x.slot === s && isImageFile(x))
  return (pick('open') || pick('closed') || pick('extra') || pick('sticker') || {}).url || ''
}

function PhotoViewer({ tool, start, onClose }) {
  const list = photoList(tool).filter((x) => x.photo && isImageFile(x.photo))
  const [i, setI] = useState(Math.max(0, list.findIndex((x) => x.photo.id === start)))
  const cur = list[i]
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') setI((n) => Math.min(list.length - 1, n + 1))
      if (e.key === 'ArrowLeft') setI((n) => Math.max(0, n - 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [list.length, onClose])
  if (!cur) return null
  const openOriginal = async () => {
    const tab = window.open('', '_blank')
    try { const url = await originalUrl(cur.photo); if (tab) tab.location.href = url; else window.location.href = url } catch { tab?.close() }
  }
  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(10,10,20,0.9)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.75rem', padding: '1.5rem', zIndex: 1100 }}>
      <div style={{ color: '#fff', fontSize: '0.95rem' }}>{tool.name} · {cur.label}</div>
      <img src={cur.photo.url} alt={`${tool.name}: ${cur.label}`} style={{ maxWidth: '100%', maxHeight: '74vh', borderRadius: '6px', background: '#fff' }} />
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.5rem' }}>
        {list.map((x, n) => (
          <button key={x.photo.id} type="button" onClick={() => setI(n)} style={{ ...C.btn, background: n === i ? '#fff' : 'transparent', color: n === i ? '#222' : '#fff', borderColor: '#fff', fontWeight: 400, fontSize: '0.85rem' }}>{x.label}</button>
        ))}
        <button type="button" onClick={openOriginal} style={{ ...C.btn, background: 'transparent', color: '#fff', borderColor: '#fff', fontWeight: 400, fontSize: '0.85rem' }}>Open original</button>
        <button type="button" onClick={onClose} style={{ ...C.btn, background: '#fff', color: '#222', borderColor: '#fff' }}>Close</button>
      </div>
    </div>
  )
}

export default function Tools() {
  const [tools, setTools] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [params, setParams] = useSearchParams()
  const openId = params.get('tool')
  const [cat, setCat] = useState('all')
  const [typeFilter, setTypeFilter] = useState('all')
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [flash, setFlash] = useState('')
  const [modal, setModal] = useState(null) // add | calOut | repair | back | retire | remove | email
  const [dlg, setDlg] = useState({})
  const [form, setForm] = useState(EMPTY_FORM)
  const [formPhotos, setFormPhotos] = useState({})
  const [formExtraPhotos, setFormExtraPhotos] = useState([])
  const addDraft = useRef(null)
  const [draft, setDraft] = useState(null)
  const [viewer, setViewer] = useState(null) // { toolId, photoId }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const today = todayIso()

  const reload = useCallback(() => loadTools().then((t) => { setTools(t); setLoadError('') }).catch((e) => setLoadError(e.message)), [])
  useEffect(() => { reload() }, [reload])
  useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(''), 4000); return () => clearTimeout(id) }, [flash])

  const tool = tools && openId ? tools.find((t) => t.id === openId) : null
  // A link to a tool this page hasn't loaded yet (added elsewhere since): reload once.
  const [triedId, setTriedId] = useState(null)
  useEffect(() => {
    if (tools && openId && !tool && triedId !== openId) { setTriedId(openId); reload() }
  }, [tools, openId, tool, triedId, reload])
  useEffect(() => {
    if (!tool) { setDraft(null); return }
    setDraft(Object.fromEntries(DRAFT_KEYS.map((k) => [k, tool[k] || ''])))
    // Only when another tool is opened, so a reload after saving keeps edits in sync.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool?.id, tool?.updated_at])

  const goTool = (id) => { setParams(id ? { tool: id } : {}); setError(''); window.scrollTo(0, 0) }
  const closeModal = () => { setModal(null); setError('') }

  // Runs a save, reloads, and shows the flash line. Keeps the dialog open on error.
  const run = async (fn, done) => {
    setBusy(true); setError('')
    try { await fn(); await reload(); setModal(null); if (done) setFlash(done) } catch (e) { setError(e.message) } finally { setBusy(false) }
  }

  const rows = useMemo(() => {
    if (!tools) return []
    return sortTools(tools, today).map((t) => ({ t, s: statusOf(t, today), ty: typeOf(t) }))
  }, [tools, today])

  if (loadError) return <main style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem' }}><p style={{ color: '#a8281c' }}>Couldn't load tools: {loadError}</p><button style={B.plain} onClick={reload}>Try again</button></main>
  if (!tools) return <main style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem' }}><p>Loading tools…</p></main>

  const inUse = rows.filter((r) => r.s.key !== 'retired')
  const inCat = (r) => cat === 'all' || r.ty.cat === cat
  const counts = { overdue: 0, soon: 0, cal: 0, repair: 0, ok: 0 }
  for (const r of inUse.filter(inCat)) counts[r.s.key === 'nodate' ? 'overdue' : r.s.key] += 1
  const cards = [
    ['ok', 'In service', '#1e6b34'], ['overdue', 'Quarantined — don\'t use', '#a8281c'], ['soon', 'Due within a month', '#7a4f00'],
    ['cal', 'Out for calibration/repair', '#1d5a9e'], ['repair', "Req's Repair", '#5b3a9e'],
  ]
  const q = search.trim().toLowerCase()
  const shown = rows.filter(inCat).filter((r) => typeFilter === 'all' || r.ty.key === typeFilter).filter((r) => {
    const k = r.s.key
    if (filter === 'retired') return k === 'retired'
    if (k === 'retired') return false
    if (filter === 'attention') return ['overdue', 'nodate', 'soon', 'repair'].includes(k)
    if (filter === 'cal') return k === 'cal'
    if (filter === 'repair') return k === 'repair'
    if (['overdue', 'soon', 'ok'].includes(filter)) return filter === 'overdue' ? (k === 'overdue' || k === 'nodate') : k === filter
    return true
  }).filter((r) => !q || [r.t.name, r.t.make, r.t.model, specSummary(r.t), r.t.sticker_id, r.t.cores_number, r.t.inspection_tag_number, r.t.done_by, r.ty.label].some((v) => (v || '').toLowerCase().includes(q)))
  const showRiggingIds = cat === 'rigging' || (cat === 'all' && rows.some((r) => r.ty.cat === 'rigging'))
  const pills = [['all', 'All in use'], ['attention', 'Needs attention'], ['cal', 'Out for calibration/repair'], ['repair', "Req's Repair"], ['retired', 'Retired']]
  const clearFilters = () => { setFilter('all'); setSearch(''); setTypeFilter('all'); setCat('all') }

  // ---------------- add tool ----------------
  const fty = typeOf(form)
  const saveNew = () => {
    if (busy) return
    if (!addDraft.current) addDraft.current = newToolDraft()
    const duplicate = duplicateToolSerial(tools, form.sticker_id, addDraft.current.id)
    if (duplicate) return setError(`Serial number "${form.sticker_id.trim()}" is already used by ${duplicate.name}. Open that tool instead.`)
    if (!hasKinds(form) && !form.name.trim()) return setError('Enter a description of the tool.')
    if (!form.expires) return setError(`Enter when the ${fty.check} expires (from the ${fty.stickerLabel.toLowerCase()}).`)
    run(async () => {
      const fields = { ...Object.fromEntries(DRAFT_KEYS.map((k) => [k, clean(form[k])])), ...namingFields(form) }
      await saveToolDraft(addDraft.current, {
        fields: { ...fields, jib_tool_id: fty.key === 'electricHoist' ? fields.jib_tool_id : null, category: fty.cat, status: 'active' },
        history: { date: today, what: 'Added to the Tools tab' + (form.last_done ? ' · ' + fty.last.toLowerCase() + ' ' + fmtDate(form.last_done) + ', expires ' + fmtDate(form.expires) : ''), done_by: clean(form.done_by) },
        photos: [
          ...Object.entries(formPhotos).map(([slot, file]) => ({ slot, file, label: slotLabel(slot, form) })),
          ...formExtraPhotos.map((file) => ({ slot: 'extra', file, label: 'Extra photo' })),
        ],
      }, { create: createTool, update: updateTool, photo: addPhoto })
      addDraft.current = null
      setForm(EMPTY_FORM); setFormPhotos({}); setFormExtraPhotos([]); setFilter('all'); setSearch(''); setTypeFilter('all'); setCat('all')
    }, `Added "${buildName(form)}".`)
  }
  const setF = (k) => (v) => setForm((f) => {
    const next = { ...f, [k]: v }
    // Expiry fills in 1 year after the last calibration, until it's typed in.
    if (k === 'last_done' && v && (!f.expires || f.expires === addYears(f.last_done, 1))) next.expires = addYears(v, 1)
    return next
  })

  // ---------------- list ----------------
  if (!tool) {
    return (
      <main style={{ maxWidth: 1440, margin: '0 auto', padding: '1.5rem 1.5rem 2.5rem' }}>
        {flash && <div role="status" style={{ background: '#e6f4ea', border: '1px solid #b7dfc2', color: '#1e6b34', padding: '0.6rem 0.9rem', borderRadius: 6, marginBottom: '1rem' }}>{flash}</div>}
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h1 style={{ margin: '0 0 0.3rem', fontSize: '1.9rem' }}>Tools</h1>
            <p style={{ margin: 0, color: '#555' }}><strong>Measuring</strong> tools are calibrated. <strong>Rigging</strong> and <strong>Forklifts</strong> are inspected.</p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button type="button" style={B.plain} onClick={() => downloadToolsReport(tools, today)}>Status report (PDF)</button>
            <button type="button" style={B.primary} onClick={() => { addDraft.current = newToolDraft(); setForm({ ...EMPTY_FORM, tool_type: CATS[cat]?.defaultType || 'measuring' }); setFormPhotos({}); setFormExtraPhotos([]); setError(''); setModal('add') }}>+ Add tool</button>
          </div>
        </div>

        <div role="tablist" aria-label="Kind of tool" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.25rem', borderBottom: '1px solid #d9dce2', marginBottom: '1rem' }}>
          {[{ key: 'all', label: 'All tools', blurb: inUse.length + ' in use' }, ...Object.values(CATS).map((c) => ({ ...c, blurb: c.blurb }))].map((c) => (
            <button key={c.key} type="button" role="tab" aria-selected={cat === c.key} onClick={() => { setCat(c.key); setTypeFilter('all') }} style={{ padding: '0.6rem 1rem 0.55rem', background: 'none', border: 'none', borderBottom: `3px solid ${cat === c.key ? '#0066cc' : 'transparent'}`, marginBottom: -1, color: cat === c.key ? '#0b4f99' : '#333', fontWeight: cat === c.key ? 700 : 500, fontSize: '1rem', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left', minHeight: 44 }}>
              <span style={{ display: 'block' }}>{c.label}</span>
              <span style={{ display: 'block', fontSize: '0.78rem', fontWeight: 400, color: '#666' }}>{c.blurb}</span>
            </button>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', marginBottom: '1.25rem' }}>
          {cards.map(([k, label, color]) => (
            <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(filter === k ? 'all' : k)} style={{ textAlign: 'left', background: filter === k ? '#f0f6ff' : '#fff', border: `2px solid ${filter === k ? color : '#858d9a'}`, borderRadius: 6, padding: '0.9rem 1rem', cursor: 'pointer', fontFamily: 'inherit' }}>
              <div style={{ fontSize: '1.8rem', fontWeight: 700, color: counts[k] ? color : '#333' }}>{counts[k]}</div>
              <div style={{ color: '#444', fontSize: '0.9rem' }}>{label}</div>
            </button>
          ))}
        </div>


        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', marginBottom: '0.9rem' }}>
          <select style={{ ...C.inp, maxWidth: 230, borderColor: typeFilter !== 'all' ? '#0066cc' : undefined, background: typeFilter !== 'all' ? '#f0f6ff' : undefined, boxShadow: typeFilter !== 'all' ? '0 0 0 2px #0066cc22' : undefined }} value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Tool type">
            <option value="all">All types</option>
            {Object.values(TYPES).filter((x) => cat === 'all' || x.cat === cat).map((x) => (
              <option key={x.key} value={x.key}>{x.plural} ({inUse.filter((r) => r.ty.key === x.key).length})</option>
            ))}
          </select>
          <input style={{ ...C.inp, maxWidth: 340, borderColor: search.trim() ? '#0066cc' : undefined, background: search.trim() ? '#f0f6ff' : undefined, boxShadow: search.trim() ? '0 0 0 2px #0066cc22' : undefined }} type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search tools and identification numbers…" aria-label="Search tools" />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
            {pills.map(([k, label]) => (
              <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} style={{ padding: '0.4rem 0.85rem', borderRadius: 999, border: `1px solid ${filter === k ? '#0066cc' : '#c5c9d1'}`, background: filter === k ? '#0066cc' : '#fff', color: filter === k ? '#fff' : '#333', fontSize: '0.88rem', minHeight: 38, cursor: 'pointer', fontFamily: 'inherit' }}>{label}</button>
            ))}
          </div>
        </div>

        <div className={showRiggingIds ? 'tools-results tools-results--rigging' : 'tools-results'}>
          <p className="tools-scroll-hint">Scroll sideways to see all columns.</p>
          <div className="tools-table-scroll" role="region" aria-label="Tool inventory" tabIndex={0}>
          <table className="tools-table" style={{ fontSize: '0.92rem' }}>
            <thead>
              <tr style={{ background: '#f7f8fa', textAlign: 'left', color: '#555' }}>
                {['Tool', 'Make', 'Model', 'Size / range', ...(showRiggingIds ? ['Cores #'] : []), 'Serial Number', 'Calibrated / inspected by', ...(showRiggingIds ? ['Inspection Tag #'] : []), 'Last done', 'Expires', 'Status'].map((h) => <th key={h} scope="col">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map(({ t, s, ty }) => {
                const thumb = thumbOf(t)
                return (
                  <tr key={t.id} style={{ borderTop: '1px solid #eee' }}>
                    <td style={C.td}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        {thumb
                          ? <button type="button" aria-label="Enlarge photo" onClick={() => setViewer({ toolId: t.id, photoId: null })} style={{ padding: 0, border: 'none', background: 'none', cursor: 'zoom-in' }}><img src={thumb} alt="" style={{ width: 60, height: 44, borderRadius: 4, objectFit: 'cover', display: 'block' }} /></button>
                          : <div style={{ width: 60, height: 44, borderRadius: 4, background: '#e9ebef' }} />}
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <button type="button" onClick={() => goTool(t.id)} style={{ ...C.link, fontWeight: 600, textAlign: 'left' }}>{t.name}</button>
                          <span style={{ fontSize: '0.8rem', color: '#666' }}>{CATS[ty.cat].label} · {ty.label}</span>
                        </div>
                      </div>
                    </td>
                    <td style={C.td}>{t.make || '—'}</td>
                    <td style={C.td}>{t.model || '—'}</td>
                    <td style={C.td}>{specSummary(t) || '—'}</td>
                    {showRiggingIds && <>
                      <td style={C.td}>{ty.cat === 'rigging' ? (t.cores_number || '—') : '—'}</td>
                    </>}
                    <td style={{ ...C.td, color: '#555' }}>{t.sticker_id || '—'}</td>
                    <td style={C.td}>{t.done_by || '—'}</td>
                    {showRiggingIds && <td style={C.td}>{ty.cat === 'rigging' ? (t.inspection_tag_number || '—') : '—'}</td>}
                    <td style={C.td}>{fmtDate(t.last_done)}</td>
                    <td style={C.td}>{s.key === 'retired' ? '— (retired)' : fmtDate(t.expires) + (s.key === 'repair' ? ' (sent for repair)' : '')}</td>
                    <td style={C.td}><span style={{ display: 'inline-block', padding: '0.2rem 0.5rem', borderRadius: 12, background: s.bg, color: s.fg, fontWeight: 600, fontSize: '0.82rem' }}>{s.text}</span></td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {shown.length === 0 && <p style={{ margin: 0, padding: '1.2rem', color: '#555' }}>{tools.length ? <>No tools match. <button type="button" style={C.link} onClick={clearFilters}>Show all tools</button></> : 'No tools yet. Use + Add tool.'}</p>}
          </div>
        </div>

        {modal === 'add' && (
          <Dialog title="Add tool" width={720} onClose={closeModal}>
            <span style={C.lbl}>Group</span>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.5rem', marginBottom: '0.8rem' }}>
              {Object.values(CATS).map((c) => {
                const on = fty.cat === c.key
                return (
                  <button key={c.key} type="button" onClick={() => setForm((f) => ({ ...f, tool_type: c.defaultType }))} style={{ padding: '0.6rem 0.9rem', borderRadius: 6, border: `1px solid ${on ? '#0066cc' : '#c5c9d1'}`, background: on ? '#0066cc' : '#fff', color: on ? '#fff' : '#222', textAlign: 'left', cursor: 'pointer', fontFamily: 'inherit', minHeight: 56 }}>
                    <span style={{ display: 'block', fontWeight: 700 }}>{c.label}</span>
                    <span style={{ display: 'block', fontSize: '0.8rem', opacity: 0.85 }}>{c.blurb}</span>
                  </button>
                )
              })}
            </div>
            <ToolFields value={form} set={setF} tools={tools} adding expiryNote={`Fills in 1 year after the last ${fty.check}; change it to match the sticker.`} />
            <div style={{ marginTop: '0.8rem' }}><Input label="Notes" value={form.notes} onChange={setF('notes')} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.8rem', marginTop: '1rem' }}>
              {PHOTO_SLOTS.map(([slot]) => {
                const f = formPhotos[slot]
                const label = slotLabel(slot, form)
                const uploaded = f && addDraft.current?.photos.get(f)?.get(slot)?.done
                return (
                  <div key={slot}>
                    <span style={C.lbl}>{slot === 'cert' ? 'Certification (PDF, Word, Excel or photo)' : 'Photo: ' + label.toLowerCase()}</span>
                    {f && <div style={{ fontSize: '0.82rem', color: '#1e6b34', marginBottom: '0.2rem' }}>✓ {f.name}</div>}
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
                      <PhotoPick busy={busy} accept={slot === 'cert' ? CERT_ACCEPT : 'image/*'} label={f ? 'Change' : slot === 'cert' ? 'Add certification' : 'Add photo'} onFile={(file) => setFormPhotos((p) => ({ ...p, [slot]: file }))} />
                      {f && !uploaded && <button type="button" aria-label={'Remove pending ' + label.toLowerCase()} style={C.link} disabled={busy} onClick={() => {
                        setFormPhotos(({ [slot]: removed, ...remaining }) => remaining)
                        setError('')
                      }}>Remove</button>}
                    </div>
                  </div>
                )
              })}
            </div>
            <div style={{ marginTop: '0.9rem' }}>
              {formExtraPhotos.map((file, index) => (
                <div key={index} style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                  <span style={{ overflowWrap: 'anywhere' }}>{file.name}</span>
                  <button type="button" aria-label={'Remove extra photo ' + (index + 1)} style={C.link} disabled={busy} onClick={() => setFormExtraPhotos((files) => files.filter((_, i) => i !== index))}>Remove</button>
                </div>
              ))}
              <PhotoPick busy={busy} label="+ Add another photo" onFile={(file) => setFormExtraPhotos((files) => [...files, file])} />
            </div>
            <ErrorLine text={error} />
            <Buttons>
              <button type="button" style={B.plain} onClick={closeModal}>Cancel</button>
              <button type="button" style={B.primary} disabled={busy} onClick={saveNew}>{busy ? 'Saving…' : 'Save tool'}</button>
            </Buttons>
          </Dialog>
        )}
        {viewer && <PhotoViewer tool={tools.find((t) => t.id === viewer.toolId)} start={viewer.photoId} onClose={() => setViewer(null)} />}
      </main>
    )
  }

  // ---------------- one tool ----------------
  const t = tool
  const linkedTools = tools.filter((other) => other.id === t.jib_tool_id || other.jib_tool_id === t.id)
  const s = statusOf(t, today)
  const ty = typeOf(t)
  const subtitle = [t.make, t.model, specText(t)].filter(Boolean).join(' · ') + (t.sticker_id ? ' · S/N ' + t.sticker_id : '')
  const retired = s.key === 'retired'
  const paused = ['repair', 'cal', 'retired'].includes(s.key)
  const unsaved = draft && DRAFT_KEYS.some((k) => (draft[k] || '') !== (t[k] || ''))
  const setD = (k) => (v) => setDraft((d) => ({ ...d, [k]: v }))
  const openDlg = (name, init) => { setDlg(init); setError(''); setModal(name) }
  const openCal = () => openDlg('calOut', { date: today, where: (t.done_by || '').replace(/\s*\(.*\)$/, '') })
  const openBack = () => openDlg('back', { date: today, expires: addYears(today, 1), done_by: t.done_by || '', sticker_id: t.sticker_id || '', photo: null })
  const setG = (k) => (v) => setDlg((g) => {
    const next = { ...g, [k]: v }
    if (k === 'date' && modal === 'back' && v && (!g.expires || g.expires === addYears(g.date, 1))) next.expires = addYears(v, 1)
    return next
  })

  let banner = null
  if (s.key === 'repair') banner = { bg: '#efe9fa', border: '#d6c8f0', fg: '#5b3a9e', title: "Out of service — don't use. Sent for repair.", line1: 'Sent ' + fmtDate(t.status_date) + ' to ' + (t.status_where || 'the shop') + (t.status_reason ? ' · Reason: ' + t.status_reason : ''), line2: 'Its ' + ty.check + ' expired on ' + fmtDate(t.expires) + ', the day it went out. Reminders are paused until it is back.', btn: 'Back from repair — enter new ' + ty.check, act: openBack }
  if (s.key === 'cal') banner = { bg: '#e4eefa', border: '#bcd3ee', fg: '#1d5a9e', title: 'Out for ' + ty.check + '.', line1: 'Sent ' + fmtDate(t.status_date) + (t.status_where ? ' to ' + t.status_where : '') + '.', line2: 'Reminders are stopped. Enter the new dates when it comes back.', btn: 'Back from ' + ty.check + ' — enter new dates', act: openBack }
  if (s.key === 'overdue') banner = { bg: '#fde8e6', border: '#f1c0bb', fg: '#a8281c', title: ty.Check + " expired — don't use.", line1: 'Expired ' + fmtDate(t.expires) + '.', line2: 'Send it out for ' + ty.check + '.', btn: ty.sendBtn, act: openCal }
  if (s.key === 'nodate') banner = { bg: '#fde8e6', border: '#f1c0bb', fg: '#a8281c', title: 'No ' + ty.check + ' expiry entered.', line1: 'Add the expiry date from the ' + ty.stickerLabel.toLowerCase() + ' below, then Save.', line2: 'Without it, no reminder can be sent.', btn: null }
  if (s.key === 'soon') banner = { bg: '#fdf1d8', border: '#f0d49a', fg: '#7a4f00', title: ty.Check + ' due soon.', line1: 'Expires ' + fmtDate(t.expires) + '.', line2: 'Reminder emails go out 30 and 7 days before expiry.', btn: ty.sendBtn, act: openCal }
  if (retired) banner = { bg: '#f0f0f0', border: '#d0d0d0', fg: '#555', title: 'Retired — no longer in use.', line1: 'Retired ' + fmtDate(t.status_date) + (t.status_reason ? ' · ' + t.status_reason : '') + '.', line2: 'No reminders. Kept here so its photos and ' + ty.check + ' history stay on record.', btn: 'Put back in use', act: openBack }

  const saveDetail = () => {
    const duplicate = duplicateToolSerial(tools, draft.sticker_id, t.id)
    if (duplicate) return setError(`Serial number "${draft.sticker_id.trim()}" is already used by ${duplicate.name}. Open that tool instead.`)
    if (!hasKinds(draft) && !(draft.name || '').trim()) return setError('Enter a description of the tool.')
    const nty = typeOf(draft)
    if (nty.key !== 'crane' && tools.some((other) => other.jib_tool_id === t.id)) return setError('Unlink the hoists before changing this crane’s type.')
    const fields = { ...Object.fromEntries(DRAFT_KEYS.map((k) => [k, clean(draft[k])])), ...namingFields(draft), category: nty.cat }
    if (nty.key !== 'electricHoist') fields.jib_tool_id = null
    const changed = DRAFT_KEYS.filter((k) => k !== 'name' && (fields[k] || '') !== (t[k] || ''))
    if (fields.name !== t.name && !changed.includes('kind') && !changed.includes('readout')) changed.push('name')
    run(() => updateTool(t.id, fields, { date: today, what: 'Details edited: ' + changed.map((k) => k.replace('_text', '').replace(/_/g, ' ')).join(', ') }), 'Saved.')
  }
  const confirmCalOut = () => {
    if (!dlg.date) return setError('Enter the date it was sent.')
    run(() => updateTool(t.id, { status: 'cal', status_date: dlg.date, status_where: clean(dlg.where), status_reason: null },
      { date: dlg.date, what: ty.sendBtn + (dlg.where ? ' to ' + dlg.where.trim() : '') }), ty.outWord + '.')
  }
  const confirmRepair = () => {
    if (!dlg.date) return setError('Enter the date it went for repair.')
    run(() => updateTool(t.id, { status: 'repair', status_date: dlg.date, status_where: clean(dlg.where), status_reason: clean(dlg.reason), prev_expires: t.expires, expires: dlg.date },
      { date: dlg.date, what: 'Taken out of service — sent for repair' + (dlg.where ? ' to ' + dlg.where.trim() : '') + (dlg.reason ? ' (' + dlg.reason.trim() + ')' : '') + '. ' + ty.Check + ' expiry set to this date (was ' + fmtDate(t.expires) + ').' }),
    'Taken out of service.')
  }
  const confirmBack = () => {
    if (!dlg.date || !dlg.expires) return setError(`Enter the ${ty.check} date and the new expiry.`)
    if (dlg.expires <= dlg.date) return setError('The expiry has to be after the ' + ty.check + ' date.')
    const was = s.key === 'repair' ? 'Back from repair' : s.key === 'cal' ? 'Back from ' + ty.check : retired ? 'Put back in use' : ty.doneWord
    run(async () => {
      await updateTool(t.id, { status: 'active', status_date: null, status_where: null, status_reason: null, prev_expires: null, last_done: dlg.date, expires: dlg.expires, done_by: clean(dlg.done_by), sticker_id: clean(dlg.sticker_id) },
        { date: dlg.date, what: was + ' · ' + ty.doneWord.toLowerCase() + ', expires ' + fmtDate(dlg.expires) + (dlg.sticker_id && dlg.sticker_id !== t.sticker_id ? ' · new ID ' + dlg.sticker_id.trim() : ''), done_by: clean(dlg.done_by) })
      if (dlg.photo) await addPhoto(t, 'sticker', dlg.photo, ty.stickerLabel)
    }, 'Back in use. Reminders start again from ' + fmtDate(dlg.expires) + '.')
  }
  const confirmRetire = () => {
    if (!dlg.date) return setError('Enter the date it was retired.')
    const why = dlg.why + (dlg.note ? ' — ' + dlg.note.trim() : '')
    run(() => updateTool(t.id, { status: 'retired', status_date: dlg.date, status_reason: why, status_where: null }, { date: dlg.date, what: 'Retired: ' + why }), 'Retired.')
  }
  const confirmRemove = () => run(async () => {
    await updateTool(t.id, { deleted_at: new Date().toISOString(), deleted_by_name: getAdminName() || null }, { date: today, what: 'Deleted (added by mistake)' })
    goTool(null)
  }, `Deleted "${t.name}".`)
  // Non-photo files (e.g. a PDF certification) open in a new tab.
  const openFile = async (photo) => {
    const tab = window.open('', '_blank')
    try { const url = await originalUrl(photo); if (tab) tab.location.href = url; else window.location.href = url } catch (e) { tab?.close(); setError('Could not open the file: ' + e.message) }
  }
  const pickPhoto = (slot, label) => (file) => run(() => addPhoto(t, slot, file, label), 'Saved.')

  const last = t.history.find((h) => h.done_by)
  const reminderLine = paused ? 'No reminders while it is ' + (retired ? 'retired' : 'away') + '.'
    : !t.expires ? 'No reminder until an expiry date is entered.'
      : reminderSchedule(t).map(({ days, date, sent }) =>
        days + '-day reminder: ' + (sent ? 'sent' : date < today ? 'date passed' : fmtDate(date))
      ).join(' · ') + '. No emails on other days.'

  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: '1.5rem 1.5rem 2.5rem' }}>
      {flash && <div role="status" style={{ background: '#e6f4ea', border: '1px solid #b7dfc2', color: '#1e6b34', padding: '0.6rem 0.9rem', borderRadius: 6, marginBottom: '1rem' }}>{flash}</div>}
      <button type="button" style={C.link} onClick={() => goTool(null)}>← All tools</button>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', margin: '0.6rem 0 1.25rem' }}>
        <div>
          <h1 style={{ margin: '0 0 0.25rem', fontSize: '1.8rem' }}>{t.name}</h1>
          <div style={{ color: '#555' }}>{CATS[ty.cat].label} · {ty.label}{subtitle ? ' · ' + subtitle : ''}</div>
        </div>
        <span style={{ padding: '0.35rem 0.85rem', borderRadius: 999, background: s.bg, color: s.fg, fontWeight: 600 }}>{s.text}</span>
      </div>

      {banner && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'center', justifyContent: 'space-between', background: banner.bg, border: `1px solid ${banner.border}`, borderRadius: 6, padding: '0.9rem 1.1rem', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            <strong style={{ color: banner.fg }}>{banner.title}</strong>
            <span style={{ fontSize: '0.9rem', color: '#333' }}>{banner.line1}</span>
            <span style={{ fontSize: '0.85rem', color: '#555' }}>{banner.line2}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {s.key === 'repair' && <button type="button" style={B.plain} onClick={() => openDlg('undoRepair', {})}>Undo mistaken repair</button>}
            {banner.btn && <button type="button" onClick={banner.act} style={btn(banner.fg)}>{banner.btn}</button>}
          </div>
        </div>
      )}
      {linkedTools.length > 0 && <section style={{ ...C.card, marginBottom: '1rem' }}>
        <h2 style={{ margin: '0 0 0.5rem', fontSize: '1rem' }}>Linked equipment</h2>
        {linkedTools.map((other) => <div key={other.id}><button type="button" style={C.link} onClick={() => goTool(other.id)}>{other.name}</button> · {statusOf(other, today).text}</div>)}
      </section>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'flex-start' }}>
        <section style={{ ...C.card, flex: '1 1 520px', minWidth: 0 }}>
          <h2 style={{ margin: '0 0 0.8rem', fontSize: '1.05rem' }}>Photos <span style={{ fontWeight: 400, color: '#666', fontSize: '0.85rem' }}>· click to enlarge</span></h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '0.8rem' }}>
            {photoList(t).map(({ slot, label, photo }, n) => (
              <figure key={photo?.id || slot + n} style={{ margin: 0 }}>
                {photo && !isImageFile(photo)
                  ? <button type="button" aria-label={'Open ' + label} onClick={() => openFile(photo)} style={{ width: '100%', aspectRatio: '4 / 3', border: '1px solid #ccd0d7', borderRadius: 6, background: '#f7f8fa', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '0.3rem', cursor: 'pointer', fontFamily: 'inherit', color: '#0b4f99', padding: '0.5rem', boxSizing: 'border-box' }}>
                    <span style={{ fontSize: '1.8rem' }} aria-hidden="true">📄</span>
                    <span style={{ fontSize: '0.8rem', wordBreak: 'break-all', textAlign: 'center' }}>{photo.file_name || 'Open file'}</span>
                  </button>
                  : photo
                  ? <button type="button" aria-label={'Enlarge ' + label} onClick={() => setViewer({ toolId: t.id, photoId: photo.id })} style={{ padding: 0, border: 'none', background: 'none', width: '100%', cursor: 'zoom-in', display: 'block' }}>
                    <img src={photo.url} alt={label} style={{ width: '100%', aspectRatio: '4 / 3', objectFit: slot === 'sticker' || slot === 'cert' ? 'contain' : 'cover', background: '#f2f2f2', borderRadius: 6, display: 'block' }} />
                  </button>
                  : <div style={{ width: '100%', aspectRatio: '4 / 3', border: '2px dashed #ccd0d7', borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#777', fontSize: '0.85rem', boxSizing: 'border-box' }}>No photo yet</div>}
                <figcaption style={{ marginTop: '0.4rem', fontSize: '0.85rem', color: '#444', display: 'flex', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <span>{label}</span>
                  {slot !== 'extra' && <PhotoPick busy={busy} accept={slot === 'cert' ? CERT_ACCEPT : 'image/*'} label={photo ? 'Replace' : slot === 'cert' ? 'Add certification' : 'Add photo'} onFile={pickPhoto(slot, label)} />}
                  {photo && <button type="button" style={C.link} disabled={busy} aria-label={'Remove ' + label.toLowerCase()} onClick={() => openDlg('removePhoto', { photo, label, eventId: crypto.randomUUID() })}>Remove</button>}
                </figcaption>
              </figure>
            ))}
          </div>
          <div style={{ marginTop: '0.8rem', display: 'flex', flexWrap: 'wrap', gap: '1.2rem' }}>
            <PhotoPick busy={busy} label="+ Add another photo" onFile={pickPhoto('extra', 'Extra photo')} />
            <PhotoPick busy={busy} accept={CERT_ACCEPT} label={photoList(t).find((x) => x.slot === 'cert')?.photo ? '+ Replace certification' : '+ Add certification'} onFile={pickPhoto('cert', slotLabel('cert', t))} />
          </div>
          <p style={{ margin: '0.6rem 0 0', fontSize: '0.8rem', color: '#666' }}>Photos and files are kept exactly as added; a replaced one is kept on record too. Certification can be a PDF, Word or Excel file, or a photo.</p>
        </section>

        {draft && (
          <section style={{ ...C.card, flex: '1 1 420px', minWidth: 0 }}>
            <h2 style={{ margin: '0 0 0.8rem', fontSize: '1.05rem' }}>Details</h2>
            <ToolFields value={draft} set={setD} tools={tools} toolId={t.id} expiryNote={s.key === 'repair' && t.prev_expires ? 'Set to the repair date (was ' + fmtDate(t.prev_expires) + ')' : undefined} />
            <div style={{ marginTop: '0.8rem' }}>
              <label style={C.lbl}>Notes
                <textarea rows={3} style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={draft.notes || ''} onChange={(e) => setD('notes')(e.target.value)} />
              </label>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '1rem' }}>
              <button type="button" style={{ ...B.primary, opacity: busy || !unsaved ? 0.45 : 1, cursor: busy || !unsaved ? 'default' : 'pointer' }} disabled={busy || !unsaved} onClick={saveDetail}>Save</button>
              {!paused && <button type="button" style={B.plain} onClick={openCal}>{ty.sendBtn}</button>}
              {s.key !== 'repair' && !retired && <button type="button" style={B.purple} onClick={() => openDlg('repair', { date: today, where: '', reason: '' })}>Take out of service (repair)</button>}
              {!retired && <button type="button" style={B.grey} onClick={() => setModal('email')}>Preview reminder email</button>}
              {!retired && <button type="button" style={B.grey} onClick={() => openDlg('retire', { date: today, why: RETIRE_WHY[0], note: '' })}>Retire tool</button>}
              <button type="button" style={{ ...C.link, color: '#a8281c', alignSelf: 'center' }} onClick={() => { setError(''); setModal('remove') }}>Delete (added by mistake)</button>
            </div>
            {unsaved && <p style={{ margin: '0.6rem 0 0', fontSize: '0.85rem', color: '#7a4f00' }}>You have changes that aren't saved yet.</p>}
            {!modal && <ErrorLine text={error} />}
          </section>
        )}
      </div>

      <section style={{ ...C.card, marginTop: '1.25rem' }}>
        <h2 style={{ margin: '0 0 0.6rem', fontSize: '1.05rem' }}>History</h2>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem', minWidth: 700 }}>
            <thead><tr style={{ textAlign: 'left', color: '#555', background: '#f7f8fa' }}>{['Date', 'What happened', 'Calibrated / inspected by', 'Entered by'].map((h) => <th key={h} style={C.th}>{h}</th>)}</tr></thead>
            <tbody>
              {t.history.map((h) => (
                <tr key={h.id} style={{ borderTop: '1px solid #eee' }}>
                  <td style={{ ...C.td, whiteSpace: 'nowrap' }}>{fmtDate(h.event_date)}</td>
                  <td style={C.td}>{h.what}</td>
                  <td style={C.td}>{h.done_by || ''}</td>
                  <td style={C.td}>{h.entered_by_name || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p style={{ margin: '0.6rem 0 0', fontSize: '0.85rem', color: '#555' }}>{reminderLine}</p>
      </section>

      {modal === 'calOut' && (
        <Dialog title={ty.sendBtn} onClose={closeModal}>
          <p style={{ margin: '0 0 1rem', color: '#555' }}>{toolLabel(t)}. Reminder emails stop while it's away.</p>
          <div style={C.grid2}>
            <Input label="Date sent" type="date" value={dlg.date} onChange={setG('date')} />
            <Input label="Sent to" value={dlg.where} onChange={setG('where')} />
          </div>
          <ErrorLine text={error} />
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Cancel</button><button type="button" style={B.primary} disabled={busy} onClick={confirmCalOut}>Mark as {ty.outWord.toLowerCase()}</button></Buttons>
        </Dialog>
      )}
      {modal === 'repair' && (
        <Dialog title="Take out of service — repair" onClose={closeModal}>
          <p style={{ margin: '0 0 1rem', color: '#555' }}>{toolLabel(t)}. Its {ty.check} expiry will be set to the date it goes out, and reminders pause until it's back.</p>
          <div style={C.grid2}>
            <Input label="Date sent for repair" type="date" value={dlg.date} onChange={setG('date')} />
            <Input label="Sent to (shop)" value={dlg.where} onChange={setG('where')} placeholder="Repair shop" />
            <Input wide label="What's wrong" value={dlg.reason} onChange={setG('reason')} placeholder="e.g. display flickers, dropped" />
          </div>
          <ErrorLine text={error} />
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Cancel</button><button type="button" style={B.purple} disabled={busy} onClick={confirmRepair}>Take out of service</button></Buttons>
        </Dialog>
      )}
      {modal === 'back' && (
        <Dialog title={s.key === 'repair' ? 'Back from repair — new ' + ty.check : retired ? 'Put back in use — new ' + ty.check : 'Back — enter the new dates'} onClose={closeModal}>
          <p style={{ margin: '0 0 1rem', color: '#555' }}>Copy these from the new {ty.stickerLabel.toLowerCase()}. Reminders start again from the new expiry.</p>
          <div style={C.grid2}>
            <Input label={ty.doneOn} type="date" value={dlg.date} onChange={setG('date')} />
            <Input label={ty.exp} type="date" value={dlg.expires} onChange={setG('expires')} />
            <Input label={ty.by} value={dlg.done_by} onChange={setG('done_by')} choices={toolChoices(tools, 'done_by')} note="Choose an entry or type a new one." />
            <Input label={ty.tagLabel} value={dlg.sticker_id} onChange={setG('sticker_id')} />
          </div>
          <div style={{ marginTop: '0.9rem' }}>
            <span style={C.lbl}>Photo of the new {ty.stickerLabel.toLowerCase()} (optional)</span>
            {dlg.photo && <div style={{ fontSize: '0.82rem', color: '#1e6b34' }}>✓ {dlg.photo.name}</div>}
            <PhotoPick label={dlg.photo ? 'Change photo' : 'Add photo'} onFile={(f) => setDlg((g) => ({ ...g, photo: f }))} />
          </div>
          <ErrorLine text={error} />
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Cancel</button><button type="button" style={B.primary} disabled={busy} onClick={confirmBack}>Back in service</button></Buttons>
        </Dialog>
      )}
      {modal === 'retire' && (
        <Dialog title="Retire this tool" onClose={closeModal}>
          <p style={{ margin: '0 0 1rem', color: '#555' }}>{toolLabel(t)}. It comes off the main list and never gets reminders again. Its photos and {ty.check} history are kept under <strong>Retired</strong>.</p>
          <div style={C.grid2}>
            <Input label="Date retired" type="date" value={dlg.date} onChange={setG('date')} />
            <Field label="Why">
              <select style={{ ...C.inp, marginTop: '0.25rem', fontWeight: 400 }} value={dlg.why} onChange={(e) => setG('why')(e.target.value)}>{RETIRE_WHY.map((w) => <option key={w}>{w}</option>)}</select>
            </Field>
            <Input wide label="Note (optional)" value={dlg.note} onChange={setG('note')} placeholder="e.g. replaced by the new Mitutoyo 6–7 in" />
          </div>
          <ErrorLine text={error} />
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Cancel</button><button type="button" style={btn('#555')} disabled={busy} onClick={confirmRetire}>Retire tool</button></Buttons>
        </Dialog>
      )}
      {modal === 'undoRepair' && (
        <Dialog title="Undo mistaken repair?" width={480} onClose={() => { if (!busy) closeModal() }}>
          <p>Use this if the tool was marked for repair by mistake. Its previous status and expiry will be restored and the correction recorded in History.</p>
          <ErrorLine text={error} />
          <Buttons>
            <button type="button" style={B.plain} disabled={busy} onClick={closeModal}>Cancel</button>
            <button type="button" style={B.primary} disabled={busy} onClick={() => run(() => undoToolRepair(t), 'Repair status undone.')}>Undo repair status</button>
          </Buttons>
        </Dialog>
      )}
      {modal === 'removePhoto' && (
        <Dialog title="Remove this attachment?" width={480} onClose={() => { if (!busy) closeModal() }}>
          <p>{dlg.label}{dlg.photo.file_name ? ' · ' + dlg.photo.file_name : ''}</p>
          <p>The attachment will disappear from this tool’s gallery. The original file stays on record.</p>
          <ErrorLine text={error} />
          <Buttons>
            <button type="button" style={B.plain} disabled={busy} onClick={closeModal}>Cancel</button>
            <button type="button" style={B.red} disabled={busy} onClick={() => run(() => removeToolPhoto(t.id, dlg.photo, dlg.label, dlg.eventId), 'Attachment removed.')}>Remove attachment</button>
          </Buttons>
        </Dialog>
      )}
      {modal === 'remove' && (
        <Dialog title="Delete this tool?" width={480} onClose={closeModal}>
          <p style={{ margin: '0 0 0.6rem', color: '#444' }}>{toolLabel(t)}</p>
          <p style={{ margin: 0, color: '#444' }}>Only for a tool that was added by mistake. If it's worn out, broken for good, lost or replaced, use <strong>Retire tool</strong> instead so its history stays on the list.</p>
          <ErrorLine text={error} />
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Cancel</button><button type="button" style={B.red} disabled={busy} onClick={confirmRemove}>Delete tool</button></Buttons>
        </Dialog>
      )}
      {modal === 'email' && (
        <Dialog title="Reminder email (preview)" width={660} onClose={closeModal}>
          <p style={{ margin: '0 0 0.8rem', color: '#555', fontSize: '0.9rem' }}>{reminderLine} This is only a preview.</p>
          <div style={{ border: '1px solid #e6e8ec', borderRadius: 6, padding: '1rem 1.2rem', fontSize: '0.95rem', lineHeight: 1.55 }}>
            <div style={{ fontSize: '0.88rem', color: '#555', marginBottom: '0.6rem' }}><strong>Subject:</strong> {ty.Check} reminder: {toolLabel(t)}</div>
            <p style={{ margin: '0 0 0.6rem' }}>This tool needs to go out for {ty.check}. Its {ty.check} runs out on <strong>{fmtDate(t.expires)}</strong>.</p>
            <p style={{ margin: '0 0 0.6rem' }}>{toolLabel(t)}<br />{ty.last}: {fmtDate(t.last_done)}{t.done_by ? ' by ' + t.done_by : ''}{last && !t.done_by ? ' by ' + last.done_by : ''}</p>
            <p style={{ margin: 0, color: '#555', fontSize: '0.88rem' }}>When you send it out, click <em>{ty.sendBtn}</em> on the tool so the reminders stop. When it comes back, enter the new dates.</p>
          </div>
          <Buttons><button type="button" style={B.plain} onClick={closeModal}>Close</button></Buttons>
        </Dialog>
      )}
      {viewer && <PhotoViewer tool={t} start={viewer.photoId} onClose={() => setViewer(null)} />}
    </main>
  )
}
