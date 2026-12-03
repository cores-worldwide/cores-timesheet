// One identity per Add attempt, retained across connection errors. A retry
// resumes that identity and only uploads files that have not finished.
export function newToolDraft() {
  return { id: crypto.randomUUID(), saved: false, photos: new WeakMap() }
}

export async function saveToolDraft(draft, { fields, history, photos }, api) {
  if (!draft.saved) {
    await api.create({ ...fields, id: draft.id }, history)
    draft.saved = true
  } else {
    await api.update(draft.id, fields)
  }
  for (const { slot, file, label } of photos) {
    let slots = draft.photos.get(file)
    if (!slots) { slots = new Map(); draft.photos.set(file, slots) }
    let progress = slots.get(slot)
    if (!progress) { progress = { id: crypto.randomUUID(), done: false }; slots.set(slot, progress) }
    if (progress.done) continue
    try {
      await api.photo({ id: draft.id, photos: [] }, slot, file, label, { id: progress.id })
      progress.done = true
    } catch (error) {
      throw new Error(`The tool record is saved, but ${file.name || label} could not be saved: ${error.message}. Keep this popup open and click Save tool to resume the upload.`)
    }
  }
  return draft.id
}
