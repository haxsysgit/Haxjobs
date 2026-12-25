// Plan 047 S3: the list of exactly what an application will send, kept in the role's folder as send-sheet.json.
// The person reads it on the Submit card, and their yes is bound to its fingerprint: if the form holds anything else
// just before the click, the fingerprint differs, nothing is pressed and they are asked again.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, isAbsolute, join, resolve, sep } from 'node:path'
import { withLock } from './lock.mjs'
import { paths } from './root.mjs'
import { readSendState } from './send-state.mjs'
import { heldValue, labelOf } from '../sites/adapter.mjs'

export const SHEET_SCHEMA = 'hax.send-sheet/1'
export const sheetPath = (root, appId) => join(paths(root).applications, appId, 'send-sheet.json')

const squeeze = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const sameWords = (kind, a, b) => {
  const tidy = (v) => (kind === 'number' ? squeeze(v).replace(/,/g, '') : squeeze(v))
  return tidy(a) === tidy(b)
}

function ownFile(root, appId, value) {
  if (!isAbsolute(String(value))) return null
  const file = resolve(String(value))
  if (!file.startsWith(resolve(paths(root).applications, appId) + sep)) return null
  return existsSync(file) && statSync(file).isFile() ? file : null
}
const fileSha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

/**
 * The sheet for one form. `recorded` is every answer the fill record holds (all pages). `live` is the fields on the
 * page as it is now, which win: they are what would be sent. `notes` says where an answer came from and why to check it.
 */
export function buildSheet(root, appId, { recorded = [], live = [], notes = new Map(), blank = [] } = {}) {
  const held = new Map()
  for (const f of recorded) if (squeeze(f.value)) held.set(labelOf(f.label), { value: String(f.value) })
  for (const field of live) {
    const label = labelOf(field.label)
    const before = held.get(label)?.value
    if (field.kind === 'checkbox') {
      if (field.checked) held.set(label, { value: 'ticked' })
      else held.delete(label)
      continue
    }
    const shown = heldValue(field)
    if (field.kind === 'file') {
      const file = before === undefined ? null : ownFile(root, appId, before)
      if (shown === null) held.delete(label)
      else {
        const name = shown.split(/[\\/]/).pop()
        if (!file || name !== basename(file)) held.set(label, { value: name, foreign: true })
      }
      continue
    }
    // Some sites draw Yes and No as plain buttons and mark neither: the answer cannot be read back.
    if (shown === null && field.kind === 'yes_no' && field.role === 'button') {
      if (before !== undefined) held.set(label, { value: before, unread: true })
      continue
    }
    if (shown === null) held.delete(label)
    else if (before === undefined || !sameWords(field.kind, before, shown)) held.set(label, { value: shown })
  }

  const noteOf = (label) => notes.get(label) ?? {}
  const answers = []
  const files = []
  const ticked = []
  for (const [label, entry] of held) {
    const file = entry.foreign ? null : ownFile(root, appId, entry.value)
    if (file) files.push({ label, name: basename(file), path: file, sha256: fileSha(file) })
    else if (entry.foreign) files.push({ label, name: entry.value, path: null, sha256: null })
    else if (entry.value === 'ticked') ticked.push(label)
    else {
      const note = noteOf(label)
      answers.push({ label, value: entry.value, from: note.from ?? 'recorded', ...(note.why ? { why: note.why } : {}), ...(entry.unread ? { unread: true } : {}) })
    }
  }
  const rank = (a) => (a.why ? 0 : a.from === 'hax' ? 1 : 2)
  answers.sort((a, b) => rank(a) - rank(b))
  return { schema: SHEET_SCHEMA, app_id: appId, answers, ticked, files, blank: [...new Set(blank.map(labelOf))].filter((label) => !held.has(label)) }
}

/** The fingerprint of what would be sent: answers, ticks and file contents. Order and notes do not count. */
export function sheetHash(sheet) {
  const sorted = (rows) => rows.map((r) => JSON.stringify(r)).sort()
  return createHash('sha256').update(JSON.stringify([
    sorted((sheet.answers ?? []).map((a) => [a.label, squeeze(a.value)])),
    sorted((sheet.ticked ?? []).map((label) => [label])),
    sorted((sheet.files ?? []).map((f) => [f.label, f.name, f.sha256])),
  ])).digest('hex')
}

/** The saved sheet, or null when there is none or it cannot be read. */
export function readSheet(root, appId) {
  try {
    const sheet = JSON.parse(readFileSync(sheetPath(root, appId), 'utf8'))
    return sheet?.schema === SHEET_SCHEMA && sheet.app_id === appId ? sheet : null
  } catch { return null }
}

/** Saves the sheet unless the saved one already says the same, so a later run never rewrites what was shown. */
export function keepSheet(root, appId, sheet, now = new Date()) {
  const hash = sheetHash(sheet)
  const saved = readSheet(root, appId)
  if (saved && sheetHash(saved) === hash) return { hash, sheet: saved }
  const file = sheetPath(root, appId)
  const next = { ...sheet, saved_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z') }
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify(next, null, 2) + '\n')
    renameSync(temp, file)
  })
  return { hash, sheet: next }
}

/** The saved list, only while it is still the one with this fingerprint. */
function heldSheet(root, appId, hash) {
  const saved = hash ? readSheet(root, appId) : null
  return saved && sheetHash(saved) === hash ? saved : null
}

/** For the screen: each card with the list it was made from, or without one when that list has changed since. */
export function withSheets(root, view) {
  const add = (card, hash) => {
    const saved = heldSheet(root, card.app_id, hash)
    if (!saved) return card
    const { answers, ticked, blank } = saved
    return { ...card, sheet: { answers, ticked, blank, files: saved.files.map(({ label, name }) => ({ label, name })) } }
  }
  // A card raised after a press whose fate is unknown says so, before the person can say yes again.
  const warn = (card) => {
    const unclear = readSendState(root, card.app_id).unclear
    return unclear && unclear.request !== card.id ? { ...card, earlier_press: unclear.at } : card
  }
  return {
    ...view,
    pending: (view.pending ?? []).map((r) => (r.type === 'submit' ? warn(add(r, r.payload?.answers_hash)) : r)),
    ...(view.sends ? { sends: view.sends.map((c) => (c.type === 'declaration' ? c : add(c, c.hash))) } : {}),
  }
}

/** One file from a card's list, handed to the screen to open. Only that very file, unchanged. */
export function sheetFile(root, { app_id: appId, hash }, name) {
  const saved = heldSheet(root, appId, hash)
  if (!saved) throw new Error('the list on this card is no longer the saved one')
  const listed = saved.files.find((f) => f.name === name)
  const file = listed?.path ? ownFile(root, appId, listed.path) : null
  if (!file) throw new Error('that is not one of the files on this card')
  if (fileSha(file) !== listed.sha256) throw new Error('that file has changed since the card was made')
  return { name: listed.name, base64: readFileSync(file).toString('base64') }
}
