// Plan 043: the old first-session questionnaire was removed. What remains here are the durable notes Hax keeps about
// what it noticed and did not ask, the open gaps in the model, and the "never this kind" list. Setup itself is the
// separate Setup gate; the first Hax conversation is discovery in hj/lib/discovery.mjs.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'
import { loadModel } from './model.mjs'
import { paths } from './root.mjs'
import { checkProfiles } from './profile.mjs'
import { resolve } from '../model/lib/objects.mjs'

export const NOTES = 'campaign/onboarding/notes.json'
export const NOTES_SCHEMA = 'haxjobs.onboarding.notes/1'
export const NOTE_KINDS = ['thin', 'unmeasured', 'unclear', 'conflict', 'passing', 'reach', 'transferable']
export const notesPath = (root) => join(root, NOTES)

export function notes(root) {
  const file = notesPath(root)
  if (!existsSync(file)) return []
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`hj: ${NOTES} is not valid JSON (${err.message})`) }
  if (raw?.schema !== NOTES_SCHEMA || !Array.isArray(raw.notes)) throw new Error(`hj: ${NOTES} must hold { schema: "${NOTES_SCHEMA}", notes: [] }`)
  return raw.notes
}

export function note(root, { kind, about, line, note: text, now = new Date(), dryRun = false } = {}) {
  if (!NOTE_KINDS.includes(kind)) throw new Error(`discovery note: kind must be one of ${NOTE_KINDS.join(', ')}, got ${JSON.stringify(kind)}`)
  if (typeof line !== 'string' || !line.trim()) throw new Error('discovery note: the line is the person\'s own line this note is about')
  if (typeof text !== 'string' || !text.trim()) throw new Error('discovery note: a note says what Hax noticed, in one or two sentences')
  if (typeof about !== 'string' || !about.trim()) throw new Error('discovery note: about is the model path the note is about (it may not exist yet)')
  const file = notesPath(root)
  const add = () => {
    const rows = notes(root)
    const n = Math.max(0, ...rows.map((r) => Number(String(r.id).replace(/^note-/, '')) || 0)) + 1
    const row = { id: `note-${n}`, kind, about: about.trim(), line: line.trim(), note: text.trim(), created: now.toISOString().slice(0, 10) }
    const next = { schema: NOTES_SCHEMA, updated: row.created, notes: [...rows, row] }
    if (!dryRun) {
      mkdirSync(dirname(file), { recursive: true })
      withLock(file, () => writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`))
    }
    return { id: row.id, file: NOTES, count: next.notes.length, dry_run: dryRun || undefined }
  }
  return add()
}

export function asNotesText(rows) {
  if (!rows.length) return 'No notes yet: Hax has not written down anything it noticed and left unasked.'
  return rows.map((r) => `${r.id} (${r.kind}, ${r.about}): ${r.note}\n    their line: ${r.line}`).join('\n')
}

export function gaps(root, { theme = null } = {}) {
  const model = loadModel(root)
  const rows = []
  for (const [id, o] of Object.entries(model.objects ?? {})) {
    if (!id.startsWith('gap/')) continue
    const themes = o.values?.themes ?? []
    if (theme && !themes.includes(theme)) continue
    const about = o.values?.about ?? null
    const open = about ? !resolve(model, about).ok : true
    rows.push({ id, what: o.values?.what ?? null, kind: o.values?.kind ?? null, themes, about, open, seen_in: o.values?.seen_in ?? [] })
  }
  return rows
}

export function asGapsText(rows) {
  if (!rows.length) return 'No gaps in the model yet.'
  return [...rows].sort((a, b) => Number(b.open) - Number(a.open) || a.id.localeCompare(b.id))
    .map((r) => `${r.open ? 'open' : 'closed'} ${r.id}: ${r.what}${r.themes.length ? ` (${r.themes.join(', ')})` : ''}${r.about ? `, about ${r.about}` : ''}`)
    .join('\n')
}

const DEFAULT_GATES = Object.freeze({
  min_hours_per_week: 0,
  min_hourly_rate_gbp: 0,
  zero_hour_contract: 'allow',
  licence: 'name_missing',
  why: 'The starting line for a new person: no hours or pay limit until they set one, and a licence the model lacks is named rather than guessed.',
})
const PROFILES_ABOUT = 'The kinds of work Hax looks for this person.'

function profilesData(root) {
  const file = paths(root).profiles
  if (!existsSync(file)) return { schema: 'hax.profiles/1', about: PROFILES_ABOUT, gates: { hands_on: { ...DEFAULT_GATES } }, out_of_scope: [], profiles: [] }
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}

function saveProfiles(root, data, w) {
  const problems = checkProfiles(root, data, { allowEmpty: true })
  if (problems.length) throw new Error('never kind: the profiles refused it, so nothing was changed:\n- ' + problems.join('\n- '))
  if (!w.dryRun) {
    const file = paths(root).profiles
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => writeFileSync(file, JSON.stringify(data, null, 2) + '\n'))
  }
  return { file: 'campaign/profiles.json', on: data.profiles.map((p) => p.id) }
}

/** "Never this kind": the line or title the person never wants Hax to apply for. */
export function neverKind(root, { title, appId = null, reason = 'Never this kind (the owner)', by = 'owner', model = 'haxjobs', now = new Date(), dryRun = false } = {}) {
  const text = String(title ?? '').trim()
  if (!text) throw new Error('never kind: the role or line of work is needed')
  const w = { by, model, now, dryRun, date: now.toISOString().slice(0, 10) }
  const why = 'They said this is never their kind' + (appId ? ' (' + appId + ').' : '.')
  const data = profilesData(root)
  data.out_of_scope = data.out_of_scope ?? []
  if (!data.out_of_scope.some((x) => x.why === why && (x.covers ?? []).includes(text))) data.out_of_scope.push({ covers: [text], why })
  const out = saveProfiles(root, data, w)
  return { never: text, covers: out.on, file: out.file, reason, dry_run: dryRun || undefined }
}
