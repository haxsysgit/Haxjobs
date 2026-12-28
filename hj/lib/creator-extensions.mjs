// Plan 053b slice 7: one record per extension, outside the person's folder, with an append-only history. The job
// record says what Hax asked and what Creator Hax built; this record says what is in use for the person now, what was
// turned off and why, and whether Hax was asked to change or repair it. It never holds a message or a secret.
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { appendLine, assertSafe, cleanSlug, cleanText, creatorDir, isoOf, readJsonLines } from './creator/store.mjs'
import { withLock } from './lock.mjs'

export const EXTENSION_SCHEMA = 'haxjobs.creator.extension/1'
export const EXTENSIONS_FILE = 'extensions.jsonl'
export const EXTENSION_SHAPES = Object.freeze(['rule', 'source', 'site', 'role', 'skill', 'tool'])
export const EXTENSION_ACTIONS = Object.freeze(['activated', 'off', 'change_asked', 'repair_asked', 'replaced'])

const fileOf = (appHome) => join(creatorDir(appHome), EXTENSIONS_FILE)
const ensureDir = (file) => mkdirSync(join(file, '..'), { recursive: true, mode: 0o700 })
const shapeOf = (shape) => {
  if (!EXTENSION_SHAPES.includes(shape)) throw new Error(`extension records: unknown shape "${String(shape)}"`)
  return shape
}
const targetOf = (target) => {
  if (target === undefined || target === null) return null
  if (typeof target !== 'object' || Array.isArray(target)) throw new Error('extension records: target must be a plain object')
  return target
}

function makeEvent({ person, extension, job, shape, title, target, reads, contacts, action, at, now }) {
  if (!EXTENSION_ACTIONS.includes(action)) throw new Error(`extension records: unknown action "${String(action)}"`)
  const event = {
    schema: EXTENSION_SCHEMA,
    at: at === undefined ? isoOf(now ?? new Date()) : isoOf(at),
    action,
    person: cleanSlug(person, 'person', 80),
    extension: cleanSlug(extension, 'extension', 80),
    job: cleanSlug(job, 'job', 80),
    shape: shapeOf(shape),
    title: cleanText(String(title ?? '').slice(0, 400), { field: 'title', max: 400, allowEmpty: true }),
    ...(targetOf(target) ? { target: targetOf(target) } : {}),
    ...(Array.isArray(reads) && reads.length ? { reads: reads.map((v) => cleanText(String(v).slice(0, 120), { field: 'reads', max: 120 })) } : {}),
    ...(contacts === undefined || contacts === null || contacts === '' ? {} : { contacts: cleanText(String(contacts).slice(0, 300), { field: 'contacts', max: 300 }) }),
  }
  assertSafe(event, { where: `extension ${action}` })
  return event
}

/** Record that a job's extension is now in use. Called by the host after activation. */
export function recordExtensionActivated(appHome, event, { now = new Date() } = {}) {
  const record = makeEvent({ ...event, action: 'activated', now })
  const file = fileOf(appHome)
  ensureDir(file)
  return withLock(file, () => { appendLine(file, record); return record })
}

/** Record that the person turned an extension off, or asked Hax to change or repair it. No person words are kept. */
export function recordExtensionAction(appHome, event, { now = new Date() } = {}) {
  const record = makeEvent({ ...event, now })
  const file = fileOf(appHome)
  ensureDir(file)
  return withLock(file, () => { appendLine(file, record); return record })
}

/** Every extension event for one person, oldest first. */
function readEvents(appHome) {
  return readJsonLines(fileOf(appHome), { label: 'extension records', schema: EXTENSION_SCHEMA })
}

/** One current record per extension for this person, derived from its history. */
export function readExtensionRecords(appHome, { person = null } = {}) {
  const map = new Map()
  for (const event of readEvents(appHome)) {
    if (person && event.person !== person) continue
    const key = `${event.person}\u0000${event.extension}`
    let rec = map.get(key)
    if (!rec) {
      rec = { id: event.extension, person: event.person, shape: event.shape, job: null, title: null, target: null, reads: [], contacts: '', state: 'off', last_action: null, last_at: null, history: [] }
      map.set(key, rec)
    }
    rec.history.push({
      at: event.at, action: event.action, job: event.job, shape: event.shape,
      ...(event.target ? { target: event.target } : {}),
    })
    rec.last_action = event.action
    rec.last_at = event.at
    rec.shape = event.shape
    if (event.action === 'activated') {
      rec.state = 'in_use'
      rec.job = event.job
      rec.title = event.title || rec.title
      rec.target = event.target ?? rec.target
      rec.reads = event.reads ?? rec.reads
      rec.contacts = event.contacts ?? rec.contacts
    } else if (event.action === 'off') {
      rec.state = 'off'
      rec.job = event.job
    } else if (event.action === 'replaced') {
      if (rec.job === event.job) rec.state = 'replaced'
    }
  }
  return [...map.values()]
}

/** The record for one job, if there is one. Older active jobs may have no record yet. */
export function extensionRecordForJob(appHome, person, jobId) {
  return readExtensionRecords(appHome, { person }).find((rec) => rec.job === jobId || rec.history.some((h) => h.job === jobId)) ?? null
}
