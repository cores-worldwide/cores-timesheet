import { supabase } from '../supabaseClient'
import { getAdminName } from '../components/PasswordGate'
import { todayIso, fileType } from './tools'

// Database + photo storage for the Tools tab. Tools, their photos and their
// history live in "Cores".tools / tool_photos / tool_history; photos are in
// the private tool-photos bucket and open through hour-long signed links.
// Nothing is ever deleted from here (see the migration).

const db = () => supabase.schema('Cores')
const BUCKET = 'tool-photos'
const DISPLAY_MAX = 1600

export async function loadTools() {
  const [t, p, h] = await Promise.all([
    db().from('tools').select('*').is('deleted_at', null),
    db().from('tool_photos').select('id, tool_id, slot, storage_path, display_path, file_name, content_type, created_at').is('replaced_at', null).order('created_at'),
    db().from('tool_history').select('*').order('event_date', { ascending: false }).order('created_at', { ascending: false }),
  ])
  for (const r of [t, p, h]) if (r.error) throw new Error(r.error.message)
  const photos = p.data || []
  // One signed link per photo, for the smaller display copy when there is one.
  const paths = [...new Set(photos.map((x) => x.display_path || x.storage_path))]
  const urls = {}
  if (paths.length) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)
    if (error) throw new Error(error.message)
    for (const d of data || []) if (d.signedUrl) urls[d.path] = d.signedUrl
  }
  const byTool = {}
  for (const x of photos) (byTool[x.tool_id] ||= []).push({ ...x, url: urls[x.display_path || x.storage_path] || '' })
  const hist = {}
  for (const x of h.data || []) (hist[x.tool_id] ||= []).push(x)
  return (t.data || []).map((tool) => ({ ...tool, photos: byTool[tool.id] || [], history: hist[tool.id] || [] }))
}

export async function createTool(fields, historyLine) {
  const name = getAdminName()
  let { data, error } = await db().from('tools').insert({ ...fields, created_by_name: name, updated_by_name: name }).select('*').single()
  if (error && fields.id && error.code === '23505') {
    // The prior response may have been lost after the insert committed.
    const existing = await db().from('tools').select('*').eq('id', fields.id).maybeSingle()
    if (existing.data) {
      const { id, ...editable } = fields
      await updateTool(id, editable)
      data = existing.data; error = null
    }
  }
  if (error) throw toolWriteError(error, fields)
  if (historyLine) await addHistory(data.id, { ...historyLine, id: fields.id || undefined })
  return data
}

export async function updateTool(id, fields, historyLine) {
  const { error } = await db().from('tools').update({ ...fields, updated_by_name: getAdminName() }).eq('id', id)
  if (error) throw toolWriteError(error, fields)
  if (historyLine) await addHistory(id, historyLine)
}

export async function undoToolRepair(tool) {
  const { error } = await db().rpc('undo_tool_repair', {
    p_tool_id: tool.id, p_updated_at: tool.updated_at, p_actor: getAdminName(),
  })
  if (error) throw new Error(error.message)
}

function toolWriteError(error, fields) {
  if (error.code === '23505' && String(error.message).includes('tools_serial_number_unique')) {
    return new Error(`Serial number "${String(fields.sticker_id || '').trim()}" is already in use. Open the existing tool instead.`)
  }
  return new Error(error.message)
}

export async function addHistory(toolId, { date, what, done_by = null, id }) {
  const { error } = await db().from('tool_history').insert({ ...(id ? { id } : {}), tool_id: toolId, event_date: date, what, done_by, entered_by_name: getAdminName() })
  if (id && error?.code === '23505') return // same known event already committed
  if (error) throw new Error(error.message)
}

// Smaller JPEG for the screen. The original is uploaded untouched beside it.
async function displayCopy(file) {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, DISPLAY_MAX / Math.max(bmp.width, bmp.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bmp.width * scale)
    canvas.height = Math.round(bmp.height * scale)
    canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height)
    return await new Promise((res) => canvas.toBlob(res, 'image/jpeg', 0.85))
  } catch {
    return null // e.g. HEIC the browser can't read: keep the original only
  }
}

const extOf = (f) => (/\.([a-z0-9]{2,5})$/i.exec(f.name || '')?.[1] || 'jpg').toLowerCase()

// Adds a photo to a slot. For closed/open/sticker/cert the slot's current
// photo is marked replaced (kept, not deleted); 'extra' photos just add up.
export async function addPhoto(tool, slot, file, label, attempt = {}) {
  const key = attempt.id || crypto.randomUUID()
  const base = `${tool.id}/${key}`
  const origPath = `${base}-original.${extOf(file)}`
  const type = fileType(file.name, file.type)
  const up = await supabase.storage.from(BUCKET).upload(origPath, file, { contentType: type, upsert: false })
  if (up.error && !(attempt.id && String(up.error.statusCode) === '409')) throw new Error(up.error.message)
  let displayPath = null
  const small = type.startsWith('image/') ? await displayCopy(file) : null
  if (small) {
    displayPath = `${base}-display.jpg`
    const up2 = await supabase.storage.from(BUCKET).upload(displayPath, small, { contentType: 'image/jpeg', upsert: false })
    if (up2.error && !(attempt.id && String(up2.error.statusCode) === '409')) displayPath = null
  }
  const name = getAdminName()
  if (slot !== 'extra') {
    const old = (tool.photos || []).filter((p) => p.slot === slot).map((p) => p.id)
    if (old.length) {
      const { error } = await db().from('tool_photos').update({ replaced_at: new Date().toISOString(), replaced_by_name: name }).in('id', old)
      if (error) throw new Error(error.message)
    }
  }
  const { error } = await db().from('tool_photos').insert({
    ...(attempt.id ? { id: attempt.id } : {}),
    tool_id: tool.id, slot, storage_path: origPath, display_path: displayPath,
    file_name: file.name || null, content_type: type, size_bytes: file.size ?? null, added_by_name: name,
  })
  if (error && !(attempt.id && error.code === '23505')) throw new Error(error.message)
  const had = slot !== 'extra' && (tool.photos || []).some((p) => p.slot === slot)
  const noun = type.startsWith('image/') ? 'photo' : 'file'
  await addHistory(tool.id, { id: attempt.id, date: todayIso(), what: (had ? 'Replaced ' : 'Added ') + noun + ': ' + label.toLowerCase() + (noun === 'file' && file.name ? ' (' + file.name + ')' : '') })
}

// Use the same archival marker as replacement to hide the attachment.
export async function removeToolPhoto(toolId, photo, label, eventId) {
  const { error } = await db().from('tool_photos')
    .update({ replaced_at: new Date().toISOString(), replaced_by_name: getAdminName() })
    .eq('tool_id', toolId).eq('id', photo.id).is('replaced_at', null)
  if (error) throw new Error(error.message)
  await addHistory(toolId, { id: eventId, date: todayIso(), what: 'Removed from gallery: ' + label + (photo.file_name ? ' (' + photo.file_name + ')' : '') })
}

// Full-size original, for "Open original" in the photo viewer.
export async function originalUrl(photo) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(photo.storage_path, 3600)
  if (error) throw new Error(error.message)
  return data.signedUrl
}
