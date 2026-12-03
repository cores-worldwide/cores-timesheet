import { test } from 'node:test'
import assert from 'node:assert/strict'
import { newToolDraft, saveToolDraft } from '../src/utils/toolDraft.js'
import { duplicateToolSerial } from '../src/utils/tools.js'

test('serial matching excludes the edited record and deleted mistakes, including case/spaces', () => {
  const tools = [{ id: 'a', name: 'Existing', sticker_id: ' AbC123 ' }, { id: 'b', sticker_id: 'gone', deleted_at: '2026-12-03' }]
  assert.equal(duplicateToolSerial(tools, 'abc123').id, 'a')
  assert.equal(duplicateToolSerial(tools, ' ABC123 ', 'a'), null)
  assert.equal(duplicateToolSerial(tools, 'gone'), null)
  assert.equal(duplicateToolSerial(tools, ''), null)
  assert.equal(duplicateToolSerial(tools, null), null)
})

test('lost create/photo responses resume the same record and preserve finished uploads', async () => {
  const draft = newToolDraft()
  const records = new Map(), photos = new Map(), attempts = []
  let loseCreate = true, loseSecondPhoto = true
  const input = { fields: { sticker_id: 'TEST-RETRY' }, history: {}, photos: [
    { slot: 'closed', file: { name: 'first.png' }, label: 'Closed' },
    { slot: 'extra', file: { name: 'second.png' }, label: 'Extra' },
  ] }
  const api = {
    create: async fields => { records.set(fields.id, fields); if (loseCreate) { loseCreate = false; throw Error('Failed to fetch') } },
    update: async (id, fields) => records.set(id, { ...records.get(id), ...fields }),
    photo: async (tool, slot, file, label, { id }) => {
      attempts.push(file.name); photos.set(id, { tool: tool.id, slot, file })
      if (file.name === 'second.png' && loseSecondPhoto) { loseSecondPhoto = false; throw Error('Failed to fetch') }
    },
  }
  await assert.rejects(saveToolDraft(draft, input, api), /Failed to fetch/)
  await assert.rejects(saveToolDraft(draft, input, api), /record is saved.*second.png.*resume/)
  await saveToolDraft(draft, input, api)
  assert.equal(records.size, 1)
  assert.equal(photos.size, 2)
  assert.deepEqual(attempts, ['first.png', 'second.png', 'second.png'])
  assert.equal([...photos.values()].every(photo => photo.tool === draft.id), true)
})
