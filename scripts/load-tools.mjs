// Loads tools + their photos into the Tools tab from a folder made outside
// the repo (the repo is public; tool data and photos stay out of it):
//   <folder>/tools.json      [{ key, tool_type, name, ..., photos: [{ slot, original, display }], history: [...] }]
//   <folder>/originals/      photos exactly as taken — uploaded byte for byte, never changed
//   <folder>/display/        cleaned-up copies for the screen (optional per photo;
//                            when missing, a smaller copy is made from the original)
//
//   node scripts/load-tools.mjs <folder>            # dev database (.env.development.local)
//   LOAD_TOOLS_PROD=yes-jim-approved node scripts/load-tools.mjs <folder> --prod
//
// Safe to re-run: a tool already on file (same name + sticker ID) is skipped.
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import sharp from 'sharp'
import { createClient } from '@supabase/supabase-js'
import { TYPES } from '../src/utils/tools.js'

const DEV_REF = 'giwexoouqxioxkjhoxoe'
const folder = process.argv[2]
const prod = process.argv.includes('--prod')
if (!folder || !fs.existsSync(path.join(folder, 'tools.json'))) { console.error('usage: node scripts/load-tools.mjs <folder> [--prod]'); process.exit(1) }
if (prod && process.env.LOAD_TOOLS_PROD !== 'yes-jim-approved') { console.error('Refusing to load into the LIVE database without LOAD_TOOLS_PROD=yes-jim-approved.'); process.exit(1) }

const envFile = new URL(prod ? '../.env.local' : '../.env.development.local', import.meta.url)
const env = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split('\n').filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()]))
const url = env.VITE_SUPABASE_URL
if (!prod && !url.includes(DEV_REF)) { console.error('.env.development.local does not point at the dev database; stopping.'); process.exit(1) }
if (prod && url.includes(DEV_REF)) { console.error('.env.local points at dev, not live; stopping.'); process.exit(1) }
const supabase = createClient(url, env.VITE_SUPABASE_ANON_KEY)
const db = supabase.schema('Cores')
const BY = 'Jim'
const TYPE = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.heic': 'image/heic' }

const must = (r, what) => { if (r.error) throw new Error(what + ': ' + r.error.message); return r.data }
const tools = JSON.parse(fs.readFileSync(path.join(folder, 'tools.json'), 'utf8'))
console.log(`Loading ${tools.length} tools into ${prod ? 'LIVE' : 'dev'}…`)

let added = 0, skipped = 0, photos = 0
for (const t of tools) {
  const type = TYPES[t.tool_type]
  if (!type) throw new Error('Unknown tool type: ' + t.tool_type)
  const existing = must(await db.from('tools').select('id').eq('name', t.name).eq('sticker_id', t.sticker_id).is('deleted_at', null), 'check')
  if (existing.length) { skipped++; console.log('  skip (already on file):', t.name, t.sticker_id); continue }
  const { key, photos: ph, history, ...fields } = t
  const row = must(await db.from('tools').insert({ ...fields, category: type.cat, created_by_name: BY, updated_by_name: BY }).select('id').single(), 'insert ' + key)
  for (const h of history) must(await db.from('tool_history').insert({ tool_id: row.id, event_date: h.date, what: h.what, done_by: h.done_by, entered_by_name: BY }), 'history')
  for (const p of ph) {
    const id = crypto.randomUUID()
    const origFile = path.join(folder, 'originals', p.original)
    const ext = path.extname(p.original).toLowerCase()
    const bytes = fs.readFileSync(origFile)
    const origPath = `${row.id}/${id}-original${ext}`
    must(await supabase.storage.from('tool-photos').upload(origPath, bytes, { contentType: TYPE[ext] || 'image/jpeg', upsert: false }), 'upload ' + p.original)
    const small = p.display
      ? fs.readFileSync(path.join(folder, 'display', p.display))
      : await sharp(bytes).rotate().resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer()
    const dispPath = `${row.id}/${id}-display.jpg`
    must(await supabase.storage.from('tool-photos').upload(dispPath, small, { contentType: 'image/jpeg', upsert: false }), 'upload display ' + p.original)
    must(await db.from('tool_photos').insert({ tool_id: row.id, slot: p.slot, storage_path: origPath, display_path: dispPath, file_name: p.original, content_type: TYPE[ext] || 'image/jpeg', size_bytes: bytes.length, added_by_name: BY }), 'photo row')
    photos++
  }
  added++
  console.log('  added:', t.name, t.range_text || '', t.sticker_id, `(${ph.length} photos)`)
}
console.log(`Done: ${added} added, ${skipped} skipped, ${photos} photos uploaded.`)
