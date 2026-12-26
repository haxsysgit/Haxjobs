// Onboarding: whether a person folder is through its first session, and what Hax does next (Plan 021).
//
// onboarding.json at the person root holds one state, written only by `hj` and read by `hj brief`,
// `hj next` and the app's onboarding view. A folder without the file is not onboarding: the
// campaign pack in the repo never had one, and it must keep working unchanged.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'
import { PATH } from '../model/schema/types.mjs'
import { loadModel } from './model.mjs'
import { display, paths } from './root.mjs'
import { readdirSync, statSync } from 'node:fs'
import { readTimeline, roleStates } from './timeline.mjs'
import { checkProfiles, loadProfiles } from './profile.mjs'
import { build } from '../model/build.mjs'
import { mayGoOut, resolve } from '../model/lib/objects.mjs'
import { CODE_ROOT } from './code.mjs'
import { modelAdd, modelSet } from './modelset.mjs'
import { PERMISSIONS_FILE, PERMISSIONS_SCHEMA, readPermissions, writePermissions as writePermissionsFile } from './permissions.mjs'
import { readUserSettings, setUserSettings } from './user-settings.mjs'

export const FILE = 'onboarding.json'
export const SCHEMA = 'haxjobs.onboarding/1'
export const STATES = ['material', 'reading', 'questions', 'direction', 'first_score', 'done']
export const APPROX_QUESTIONS = 6

export const LABELS = {
  material: 'Your material',
  reading: 'Hax reads it',
  questions: 'Questions',
  direction: 'Direction',
  first_score: 'First strategy',
  done: 'Done',
}

/** What Hax does next in each state, and the tool or skill that does it. */
export const STEPS = {
  material: { step: 'Add your CV, or write what you have done in your own words', tool: 'hj document add' },
  reading: { step: 'Hax reads the material and drafts the model from it', tool: 'hj model add' },
  questions: { step: 'Hax asks about six questions, each from something you gave it', tool: 'onboard skill' },
  direction: { step: 'Keep or cut the kinds of work Hax proposes', tool: 'hj profile' },
  first_score: { step: 'Hax shows you a better version of your record, and works out a first strategy with you', tool: 'improve-model and strategy skills' },
  done: null,
}

export const file = (root) => join(root, FILE)

/** Reads and checks the state; null when the folder is not onboarding. Throws on a file that cannot be trusted. */
export function read(root) {
  const path = file(root)
  if (!existsSync(path)) return null
  let raw
  try {
    raw = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
  } catch (err) {
    throw new Error(`hj: ${FILE} is not valid JSON (${err.message})`)
  }
  const bad = (msg) => {
    throw new Error(`hj: ${FILE} ${msg}`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) bad('must hold a JSON object')
  if (raw.schema !== SCHEMA) bad(`schema must be "${SCHEMA}", got ${JSON.stringify(raw.schema)}`)
  if (!STATES.includes(raw.state)) bad(`state must be one of ${STATES.join(', ')}, got ${JSON.stringify(raw.state)}`)
  if (!Number.isInteger(raw.questions_asked) || raw.questions_asked < 0) bad(`questions_asked must be a whole number from 0, got ${JSON.stringify(raw.questions_asked)}`)
  return raw
}

/** The state, or "done" when the folder is not onboarding at all. */
export const state = (root) => read(root)?.state ?? 'done'

/** Whether the folder is part-way through its first session. */
export const isUnfinished = (root) => {
  const r = read(root)
  return Boolean(r && r.state !== 'done')
}

/** What the person and Hax do next, or null when onboarding is finished. */
export function where(root) {
  const r = read(root)
  if (!r || r.state === 'done') return null
  const about = STEPS[r.state]
  return { state: r.state, label: LABELS[r.state], ...about, questions_asked: r.questions_asked, of_about: APPROX_QUESTIONS }
}

/** Writes the state. The caller decides whether the move is allowed (slice 5 adds the transitions). */
export function write(root, { state: next, questions_asked = null, now = new Date() } = {}) {
  const path = file(root)
  const before = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null
  if (next !== undefined && !STATES.includes(next)) throw new Error(`onboard: state must be one of ${STATES.join(', ')}, got ${JSON.stringify(next)}`)
  const date = now.toISOString().slice(0, 10)
  const out = {
    schema: SCHEMA,
    person: before?.person ?? null,
    state: next ?? before?.state ?? 'material',
    started: before?.started ?? date,
    updated: date,
    questions_asked: questions_asked ?? before?.questions_asked ?? 0,
  }
  writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`)
  return out
}

/** The line `hj brief` and `hj next` print for the state. */
export const asText = (w) => (w ? `Onboarding: ${w.label}. Next: ${w.step} (${w.tool}). Questions asked: ${w.questions_asked} of about ${w.of_about}.` : null)

/** Makes the file at the start of a person's first session, at "material". */
export function create(root, { person = null, now = new Date() } = {}) {
  const date = now.toISOString().slice(0, 10)
  // Plan 016: the flow's own fields. The path is chosen first, every answer is kept here as well as where it writes,
  // and the depth says how far setup goes (quick without a CV, standard with one, deep when the person asks).
  const out = { schema: SCHEMA, person, state: 'material', started: date, updated: date, questions_asked: 0, path: null, depth: 'quick', answers: {}, questions: [] }
  writeFileSync(file(root), `${JSON.stringify(out, null, 2)}\n`)
  return out
}

// ---- the notes Hax keeps about what it did not ask (Plan 021) ----

export const NOTES = 'campaign/onboarding/notes.json'
export const NOTES_SCHEMA = 'haxjobs.onboarding.notes/1'
// The kinds of thing a note can be: a claim with no evidence, a change with no number, a title or date or team that is
// unclear, two documents that disagree, something that deserves its own entry, a naming question, a transferable line.
export const NOTE_KINDS = ['thin', 'unmeasured', 'unclear', 'conflict', 'passing', 'reach', 'transferable']

export const notesPath = (root) => join(root, NOTES)

/** The notes kept, oldest first; [] when none. Throws on a file that cannot be trusted. */
export function notes(root) {
  const file = notesPath(root)
  if (!existsSync(file)) return []
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`hj: ${NOTES} is not valid JSON (${err.message})`) }
  if (raw?.schema !== NOTES_SCHEMA || !Array.isArray(raw.notes)) throw new Error(`hj: ${NOTES} must hold { schema: "${NOTES_SCHEMA}", notes: [] }`)
  return raw.notes
}

/** Adds one note about what Hax noticed and did not ask. Returns { id, file, count, dry_run }. */
export function note(root, { kind, about, line, note: text, now = new Date(), dryRun = false } = {}) {
  if (!NOTE_KINDS.includes(kind)) throw new Error(`onboard note: --kind must be one of ${NOTE_KINDS.join(', ')}, got ${JSON.stringify(kind)}`)
  if (typeof line !== 'string' || !line.trim()) throw new Error('onboard note: --line is the person\'s own line this note is about')
  if (typeof text !== 'string' || !text.trim()) throw new Error('onboard note: --note says what Hax noticed, in one or two sentences')
  if (typeof about !== 'string' || !about.trim()) throw new Error('onboard note: --about is the model path the note is about (it may not exist yet)')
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
  return dryRun ? add() : add()
}

/** The notes as short text. */
export function asNotesText(rows) {
  if (!rows.length) return 'No notes yet: Hax has not written down anything it noticed and left unasked.'
  return rows.map((r) => `${r.id} (${r.kind}, ${r.about}): ${r.note}\n    their line: ${r.line}`).join('\n')
}

// ---- the questions of the first session (Plan 021) ----

/** The question budget: about six, and never more than seven. */
export const BUDGET = 7

/** The states the first session moves through, in order. */
export const ORDER = ['material', 'reading', 'questions', 'direction', 'first_score', 'done']

/** Moves the state forward by one step. Returns { from, state, file }. `done` is refused here: finish checks the conditions. */
export function set(root, { state: next, now = new Date(), dryRun = false } = {}) {
  const before = read(root)
  if (!before) throw new Error('onboard set: this folder is not onboarding (no onboarding.json)')
  if (!STATES.includes(next)) throw new Error(`onboard set: state must be one of ${STATES.join(', ')}, got ${JSON.stringify(next)}`)
  if (next === 'done') throw new Error('onboard set: onboarding is finished by hj onboard finish, which checks that the record builds and the direction is set')
  const at = ORDER.indexOf(before.state)
  const to = ORDER.indexOf(next)
  if (to < at) throw new Error(`onboard set: ${before.state} does not go back to ${next}`)
  if (to > at + 1) throw new Error(`onboard set: ${before.state} moves to ${ORDER[at + 1]} next, not ${next}`)
  const date = now.toISOString().slice(0, 10)
  const out = { ...before, state: next, updated: date }
  if (!dryRun) {
    const path = file(root)
    withLock(path, () => writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`))
  }
  return { from: before.state, state: next, file: FILE, dry_run: dryRun || undefined }
}

/**
 * Records one question of the first session, before it is asked: the model path it is about, the line of the person's
 * material it quotes, and the wording. The seventh question closes the budget: what else matters goes to the notes.
 */
export function ask(root, { about, line, question = null, now = new Date(), dryRun = false } = {}) {
  const before = read(root)
  if (!before) throw new Error('onboard ask: this folder is not onboarding (no onboarding.json)')
  if (before.state === 'done') throw new Error('onboard ask: onboarding is finished; a gap is asked when a real role needs it')
  if (before.state === 'material') throw new Error('onboard ask: read the material first (hj document add and hj document text), so every question can quote it')
  if (typeof about !== 'string' || !PATH.test(about)) throw new Error(`onboard ask: --about must be a model path such as experience/excellerate-services or experience/x.summary, got ${JSON.stringify(about)}`)
  if (typeof line !== 'string' || !line.trim()) throw new Error('onboard ask: --line is the person\'s own line this question is about')
  const asked = Number(before.questions_asked ?? 0)
  if (asked >= BUDGET) throw new Error(`onboard ask: the first session asks at most ${BUDGET} questions, and ${asked} are asked; what else matters goes to hj onboard note, to be asked when a role needs it`)
  const date = now.toISOString().slice(0, 10)
  const questions = Array.isArray(before.questions) ? before.questions : []
  const row = { n: asked + 1, about: about.trim(), line: line.trim(), ...(question && String(question).trim() ? { question: String(question).trim() } : {}), asked_at: now.toISOString().slice(0, 19) + 'Z' }
  const out = { ...before, state: before.state === 'reading' ? 'questions' : before.state, updated: date, questions_asked: asked + 1, questions: [...questions, row] }
  if (!dryRun) {
    const path = file(root)
    withLock(path, () => writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`))
  }
  return { n: row.n, about: row.about, questions_asked: out.questions_asked, of_about: APPROX_QUESTIONS, state: out.state, file: FILE, dry_run: dryRun || undefined }
}

/**
 * The gaps in the model, with whether each is still open: an `information_missing` gap is open while the path in its
 * `about` does not resolve. `theme` keeps the gaps that name it.
 */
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

/** The gaps as short text: open first. */
export function asGapsText(rows) {
  if (!rows.length) return 'No gaps in the model yet.'
  return [...rows].sort((a, b) => Number(b.open) - Number(a.open) || a.id.localeCompare(b.id))
    .map((r) => `${r.open ? 'open' : 'closed'} ${r.id}: ${r.what}${r.themes.length ? ` (${r.themes.join(', ')})` : ''}${r.about ? `, about ${r.about}` : ''}`)
    .join('\n')
}

// ---- the direction and the end of the first session (Plan 021) ----

/** The line under "What this person is going for" in the targeting contract, on the person's word. */
export function positioning(root, { line, now = new Date(), dryRun = false } = {}) {
  const text = String(line ?? '').trim()
  if (!text) throw new Error('onboard positioning: --line is the one sentence the person is going for')
  if (text.includes('\n')) throw new Error('onboard positioning: the line is one sentence, not a paragraph')
  if (text.includes('\u2014')) throw new Error('onboard positioning: no em dashes (house style)')
  if (/[\u{1F300}-\u{1FAFF}]/u.test(text)) throw new Error('onboard positioning: no emoji')
  const file = paths(root).targeting
  if (!existsSync(file)) throw new Error(`onboard positioning: ${display(root, file)} does not exist`)
  const before = readFileSync(file, 'utf8')
  const head = '## 1. What this person is going for'
  const at = before.indexOf(head)
  if (at < 0) throw new Error(`onboard positioning: ${display(root, file)} has no "${head}" section`)
  const start = at + head.length
  const next = before.slice(start).search(/\n## /)
  const end = next < 0 ? before.length : start + next
  const after = `${before.slice(0, start)}\n\n${text}\n${before.slice(end)}`
  if (!dryRun) withLock(file, () => writeFileSync(file, after))
  return { file: display(root, file), line: text, dry_run: dryRun || undefined }
}

/**
 * The end of the first session: the model builds and its built file is current, the gates are set, one piece of work is
 * appraised and one profile is kept. Only then the state becomes done. No posting has to be scored (Plan 048).
 */
export function finish(root, { now = new Date(), dryRun = false } = {}) {
  const problems = []
  let model = null
  // 1. the model builds, and the built file is what the objects build now
  try {
    const r = build({ root })
    if (r.problems?.length) for (const p of r.problems) problems.push(`model: ${p}`)
    else {
      const current = existsSync(paths(root).model) ? readFileSync(paths(root).model, 'utf8') : null
      if (current !== r.text) problems.push('the built model is out of date; run hj model build')
    }
  } catch (err) {
    problems.push(`the model cannot be built: ${err.message}`)
  }
  try { model = loadModel(root) } catch (err) { problems.push(`the model cannot be read: ${err.message}`) }
  if (model) {
    // 2. the gates: right to work is known, one way or another
    const rtw = resolve(model, 'person/right-to-work')
    const v = rtw.ok ? (rtw.value ?? rtw.object?.values ?? null) : null
    const known = v && ['public_wording', 'route', 'sponsorship_now', 'sponsorship_later', 'uk_residence'].some((k) => v[k] !== undefined && v[k] !== null && v[k] !== '')
    if (!known) problems.push('the gates are not set: person/right-to-work holds no answer; ask the right-to-work question first')
    // 3. The quick depth stops at the person's own record. A CV or LinkedIn may still be reading, and Hax may not have
    // found a role yet; those happen after setup, in the thread, not as a condition for the person to leave it.
  }
  // 3. one line of work kept: the search needs a direction even when the record is thin.
  let kept = 0
  try {
    kept = loadProfiles(root).profiles.length
    if (!kept) problems.push('no profile is kept yet: propose the kinds of work and let the person keep one')
  } catch (err) {
    problems.push(`the profiles cannot be read: ${err.message}`)
  }
  // 4. the person has something for Hax to work with, or has said they are starting from scratch. The CV may still be
  // being read; the document itself is enough, and the model build follows in the background.
  const answers = read(root)?.answers ?? {}
  const evidence = Object.keys(model?.objects ?? {}).some((id) => /^(experience|education|project|achievement|skill)\//.test(id))
  const hasDocument = Object.keys(answers).some((k) => k === 'cv' && answers[k]?.value && answers[k].value !== 'later') || (() => { try { return readdirSync(join(root, 'documents')).some((f) => !f.startsWith('.')) } catch { return false } })()
  const fromScratch = Boolean(answers.last_role?.value || answers.did_what?.value || answers.linkedin?.value || answers.cv?.value === 'later')
  if (!evidence && !hasDocument && !fromScratch) problems.push('the record has nothing for Hax to work with yet: add a CV, a LinkedIn, or the three quick questions')
  const scored = (() => { try { return readTimeline(paths(root).timeline).events.filter((e) => e.event === 'role/scored').length } catch { return 0 } })()
  if (problems.length) {
    const err = new Error(`onboard finish: the first session is not finished yet:\n- ${problems.join('\n- ')}`)
    err.problems = problems
    throw err
  }
  const before = read(root)
  if (!before) throw new Error('onboard finish: this folder is not onboarding (no onboarding.json)')
  const date = now.toISOString().slice(0, 10)
  const out = { ...before, state: 'done', updated: date, finished: now.toISOString().slice(0, 19) + 'Z' }
  if (!dryRun) {
    const path = file(root)
    withLock(path, () => writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`))
  }
  return { state: 'done', file: FILE, model_revision: model?.revision ?? null, profiles: kept, scored, dry_run: dryRun || undefined }
}

// ---- what the onboarding screen reads (Plan 021) ----

const ORIGIN = (status) => status === 'document_reported' ? 'CV says' : status === 'user_reported' ? 'You said' : status === 'derived' ? 'Hax worked it out' : 'In the model'

/** The documents kept, and whether their text has been read, without loading the document module (which needs this one). */
function documentsIn(root) {
  const dir = join(root, 'documents')
  if (!existsSync(dir)) return []
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name !== 'README.md')
    .map((e) => {
      const stored = e.name
      const readDone = existsSync(join(dir, 'text', `${stored.replace(/\.[^.]+$/, '')}.txt`))
      return { stored, read: readDone, bytes: statSync(join(dir, stored)).size }
    })
    .sort((a, b) => a.stored.localeCompare(b.stored))
}

/**
 * One payload for the app's first-session screen: where the person is, the questions asked (and whether each is
 * answered), the documents kept, the model forming with where each piece came from, the notes to ask later, the gaps
 * still open, the profiles kept, and how many postings are scored.
 */
export function view(root, { now = new Date() } = {}) {
  const state = read(root)
  const first = state?.state ?? 'done'
  const idx = ORDER.indexOf(first)
  const stepper = ORDER.map((id, i) => ({ id, label: LABELS[id], current: i === idx, past: i < idx }))
  const notesRows = notes(root)
  let model = null
  try { model = loadModel(root) } catch { /* an empty or unreadable model shows as empty */ }
  const questions = state?.questions ?? []
  // A flow answer is a row with a key; Hax's own question is a row with a model path. Both show, answered or open.
  const isOpen = (q) => {
    if (q.key) return !(state?.answers?.[q.key]?.value !== undefined)
    if (!q.about) return true
    if (!model) return true
    const r = resolve(model, q.about)
    if (!r.ok) return true
    return r.meta?.status !== 'user_reported'
  }
  const openOn = (id) => questions.some((q) => q.about && isOpen(q) && (q.about === id || String(q.about).startsWith(id + '.') || String(q.about).startsWith(id + '/') || String(q.about).startsWith(id + '#')))
  const ITEM_TYPES = ['person', 'preference', 'experience', 'education', 'project', 'achievement', 'skill', 'view', 'gap']
  const items = []
  for (const type of ITEM_TYPES) {
    for (const [id, o] of Object.entries(model?.objects ?? {})) {
      if (!id.startsWith(`${type}/`)) continue
      const v = o.values ?? {}
      const title = v.title ?? v.name ?? v.employer ?? v.role ?? id.split('/')[1]
      const line = v.summary ?? v.outcome_line ?? v.public_wording ?? v.what ?? v.name ?? v.employer ?? null
      const meta = o.meta?.default ?? {}
      items.push({ id, type, title, line, origin: meta.status ?? null, origin_label: ORIGIN(meta.status), asking: openOn(id) })
    }
  }
  let profiles = []
  try { profiles = loadProfiles(root).profiles.map((x) => ({ id: x.id, name: x.name, kind: x.kind })) } catch { /* none kept yet */ }
  const scored = (() => {
    try { return readTimeline(paths(root).timeline).events.filter((e) => e.event === 'role/scored').length } catch { return 0 }
  })()
  const gaps = (() => {
    try { return gapsOpen(root) } catch { return [] }
  })()
  const flow = pathTable()
  return {
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    state: first,
    path: state?.path ?? null,
    depth: state?.depth ?? 'quick',
    answers: answersOf(state),
    next: nextScreen(state, flow),
    first: firstThree(root, { now }),
    permissions: permissions(root),
    needs: needs(root, { now }),
    flow,
    label: LABELS[first] ?? null,
    step: STEPS[first] ?? null,
    questions_asked: state?.questions_asked ?? 0,
    of_about: APPROX_QUESTIONS,
    finished: state?.finished ?? null,
    stepper,
    questions: questions.map((q) => ({ ...q, open: isOpen(q) })),
    documents: documentsIn(root),
    model: { revision: model?.revision ?? 0, items },
    notes: notesRows,
    gaps,
    profiles,
    scored,
  }
}

/** The open gaps only, for the screen's "Hax will ask later" list. */
function gapsOpen(root) {
  return gaps(root).filter((g) => g.open)
}

// ---- Plan 016: the flow's paths and answers, and a pack from nothing ----
//
// The first question picks one of seven paths; each adds only its own questions, and the six things Hax needs are
// written where the pack keeps them (the model, or the profiles). The table is a file, hj/lib/onboard-paths.json, so
// the page and Hax read one copy: no question text lives in the page. Every answer is recorded in answers (key ->
// { value, at }) and as a row in questions, so a reload lands on the same screen and Hax can re-read what was said.

export const PATHS_SCHEMA = 'haxjobs.onboarding.paths/1'
export const DEPTHS = ['quick', 'standard', 'deep']

let TABLE = null

/** The one table of paths, questions, lines of work and doors, checked before anything trusts it. */
export function pathTable() {
  if (TABLE) return TABLE
  const file = join(CODE_ROOT, 'hj', 'lib', 'onboard-paths.json')
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) {
    throw new Error('hj: hj/lib/onboard-paths.json cannot be read (' + err.message + ')')
  }
  const bad = (m) => { throw new Error('hj: hj/lib/onboard-paths.json ' + m) }
  if (raw?.schema !== PATHS_SCHEMA) bad('schema must be "' + PATHS_SCHEMA + '"')
  if (!Array.isArray(raw.paths) || !raw.paths.length) bad('needs the paths')
  if (!Array.isArray(raw.lines) || !raw.lines.length) bad('needs the lines of work')
  if (!Array.isArray(raw.questions) || !raw.questions.length) bad('needs the shared questions')
  const seen = new Set()
  for (const p of raw.paths) {
    for (const k of ['id', 'title', 'note']) if (typeof p?.[k] !== 'string' || !p[k].trim()) bad('a path has no ' + k)
    for (const q of p.questions ?? []) {
      if (typeof q?.key !== 'string' || !/^[a-z][a-z0-9_]*$/.test(q.key)) bad(p.id + ' has a question with no key')
      if (typeof q?.question !== 'string' || !q.question.trim()) bad(p.id + '.' + q.key + ' has no question')
      if (q.kind !== 'date' && (!Array.isArray(q.options) || !q.options.length)) bad(p.id + '.' + q.key + ' has no options')
    }
    for (const id of p.first ?? []) if (!raw.lines.some((l) => l.id === id)) bad(p.id + ' points at a line that does not exist: ' + id)
  }
  for (const q of raw.questions) {
    if (typeof q?.key !== 'string' || !/^[a-z][a-z0-9_]*$/.test(q.key)) bad('a shared question has no key')
    if (seen.has(q.key)) bad('two questions have the key ' + q.key)
    seen.add(q.key)
    if (typeof q.question !== 'string' || !q.question.trim()) bad(q.key + ' has no question')
    if (!['text', 'email', 'date', 'choice', 'multi', 'lines', 'confirm'].includes(q.kind)) bad(q.key + ' has kind ' + q.kind)
    if (['choice', 'multi'].includes(q.kind) && q.options_from !== 'doors' && (!Array.isArray(q.options) || !q.options.length)) bad(q.key + ' has no options')
  }
  for (const l of raw.lines) {
    for (const k of ['id', 'name', 'note']) if (typeof l?.[k] !== 'string' || !l[k].trim()) bad('a line of work has no ' + k)
    if (!['office', 'hands_on'].includes(l.kind)) bad('line ' + l.id + ' has kind ' + l.kind)
    if (!Array.isArray(l.covers) || !l.covers.length) bad('line ' + l.id + ' has no covers')
  }
  for (const d of raw.doors ?? []) if (typeof d?.id !== 'string' || typeof d?.name !== 'string') bad('a door has no id or name')
  TABLE = raw
  return TABLE
}

/** Every answer key, shared or a path's. */
export function answerKeys(table = pathTable()) {
  return [...table.questions.map((q) => q.key), ...table.paths.flatMap((p) => (p.questions ?? []).map((q) => q.key))]
}

/** One question by key, with the path it belongs to (null for a shared one). The chosen path wins a shared key. */
function questionOf(key, table = pathTable(), pathId = null) {
  const chosen = table.paths.find((p) => p.id === pathId)
  const own = (chosen?.questions ?? []).find((x) => x.key === key)
  if (own) return { q: own, path: chosen }
  const shared = table.questions.find((q) => q.key === key)
  if (shared) return { q: shared, path: null }
  for (const p of table.paths) {
    const q = (p.questions ?? []).find((x) => x.key === key)
    if (q) return { q, path: p }
  }
  return null
}

const OPTION_IDS = (q) => (q.options ?? []).map((o) => (typeof o === 'string' ? o : o.id))
/** The options of a question: its own, or the table's doors for "anything that opens doors". */
const optionsOf = (q, table = pathTable()) => (q.options_from === 'doors' ? (table.doors ?? []).map((d) => d.id) : OPTION_IDS(q))
const optionName = (q, id, table = pathTable()) => (q.options_from === 'doors' ? ((table.doors ?? []).find((d) => d.id === id)?.name ?? id) : OPTION_NAME(q, id))
const OPTION_NAME = (q, id) => {
  const o = (q.options ?? []).find((x) => (typeof x === 'string' ? x : x.id) === id)
  return o ? (typeof o === 'string' ? o : o.name) : id
}
const trim = (v) => String(v ?? '').trim().replace(/\s+/g, ' ')
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const ANSWER_DATE = /^\d{4}-\d{2}-\d{2}$/

/** The answer as the pack keeps it, or a sentence saying what is wrong with it. */
export function cleanAnswer(key, value, { q }, state) {
  const name = q.question
  if (q.kind === 'confirm') {
    if (value !== true) throw new Error('onboard answer: "' + name + '" is recorded when the person says yes (send true)')
    return true
  }
  if (q.kind === 'date') {
    const v = trim(value)
    if (!v) {
      if (q.optional) return null
      throw new Error('onboard answer: "' + name + '" needs a date (YYYY-MM-DD)')
    }
    if (!ANSWER_DATE.test(v) || Number.isNaN(Date.parse(v))) throw new Error('onboard answer: "' + name + '" needs a date as YYYY-MM-DD, got ' + JSON.stringify(v))
    return v
  }
  if (q.kind === 'choice') {
    const v = trim(value)
    if (!optionsOf(q).includes(v)) throw new Error('onboard answer: "' + name + '" takes one of ' + optionsOf(q).join(', ') + ', got ' + JSON.stringify(v))
    return v
  }
  if (q.kind === 'multi') {
    if (!Array.isArray(value)) throw new Error('onboard answer: "' + name + '" takes a list of ' + optionsOf(q).join(', '))
    for (const v of value) if (!optionsOf(q).includes(v)) throw new Error('onboard answer: "' + name + '" does not offer ' + JSON.stringify(v) + '; it offers ' + optionsOf(q).join(', '))
    return [...new Set(value)]
  }
  if (q.kind === 'lines') {
    if (!Array.isArray(value) || !value.length) throw new Error('onboard answer: "' + name + '" takes at least one kind of work, from ' + pathTable().lines.map((l) => l.id).join(', '))
    const ids = [...new Set(value)]
    for (const id of ids) if (!pathTable().lines.some((l) => l.id === id)) throw new Error('onboard answer: "' + name + '" has no line called ' + JSON.stringify(id))
    return ids
  }
  const v = trim(value)
  if (!v) {
    if (q.optional || key === 'email' || key === 'never' || key === 'start') return null
    throw new Error('onboard answer: "' + name + '" needs an answer')
  }
  if (v.length > 120) throw new Error('onboard answer: "' + name + '" is longer than 120 characters; keep it to one line')
  if (/[\u0000-\u001f]/.test(v)) throw new Error('onboard answer: "' + name + '" holds a control character')
  if (q.kind === 'email' && !EMAIL.test(v)) throw new Error('onboard answer: "' + name + '" needs an email address, got ' + JSON.stringify(v))
  if (key === 'linkedin' && !/linkedin\.com\//i.test(v)) throw new Error('onboard answer: "' + name + '" needs a LinkedIn link (linkedin.com/...)')
  if (key === 'country' && v.length > 80) throw new Error('onboard answer: "' + name + '" is longer than 80 characters')
  if (key === 'time_zone') {
    try { new Intl.DateTimeFormat('en-GB', { timeZone: v }) } catch { throw new Error('onboard answer: "' + name + '" needs a time zone name such as America/New_York, got ' + JSON.stringify(v)) }
  }
  if (key === 'currency') {
    if (!/^[A-Za-z]{3}$/.test(v)) throw new Error('onboard answer: "' + name + '" needs a three-letter currency code such as EUR, got ' + JSON.stringify(v))
    return v.toUpperCase()
  }
  if (key === 'wait_days') {
    const n = Number(v)
    if (!Number.isInteger(n) || n < 0 || n > 365) throw new Error('onboard answer: "' + name + '" needs a whole number of days from 0 to 365')
    return String(n)
  }
  if (key === 'checks_per_look') {
    const n = Number(v)
    if (!Number.isInteger(n) || n < 0 || n > 50) throw new Error('onboard answer: "' + name + '" needs a whole number from 0 to 50')
    return String(n)
  }
  return v
}

const sourceWords = (key) => "The person's answer in setup: " + key

/** Writes fields of a fixed person object, adding the object first when the pack has none. */
function put(root, id, values, { w, usage = {}, defaults = {}, addUsage = 'usable' }) {
  const model = loadModel(root)
  const has = Boolean(model.objects?.[id])
  const wrote = []
  if (!has) {
    modelAdd(root, {
      id, values,
      source: sourceWords(Object.keys(values).join('-')),
      sourceName: 'setup ' + Object.keys(values).join('-'),
      why: 'They answered the first questions in setup.',
      status: 'user_reported', usage: addUsage,
      date: w.date, dryRun: w.dryRun,
    })
    return [id + ' added']
  }
  for (const [k, v] of Object.entries(values)) {
    if (JSON.stringify(model.objects[id].values?.[k] ?? null) === JSON.stringify(v)) continue
    const out = modelSet(root, {
      path: id + '.' + k, value: v,
      source: sourceWords(k),
      sourceName: 'setup ' + k,
      why: 'They answered the first questions in setup.',
      status: 'user_reported',
      usage: usage[k] ?? defaults[k] ?? 'usable',
      date: w.date, dryRun: w.dryRun,
    })
    if (out.ok === false) throw new Error('onboard answer: ' + out.error)
    wrote.push(id + '.' + k)
  }
  return wrote
}

const DEFAULT_GATES = Object.freeze({
  min_hours_per_week: 0,
  min_hourly_rate_gbp: 0,
  zero_hour_contract: 'allow',
  licence: 'name_missing',
  why: 'The starting line for a new person: no hours or pay limit until they set one, and a licence the model lacks is named rather than guessed.',
})
const PROFILES_ABOUT = 'The kinds of work Hax looks for this person. Setup turns the lines on; a profile with setup true was chosen before its evidence was drafted.'

/** The profiles file as it stands, or the empty one a new pack starts with. */
function profilesData(root) {
  const file = paths(root).profiles
  if (!existsSync(file)) return { schema: 'hax.profiles/1', about: PROFILES_ABOUT, gates: { hands_on: { ...DEFAULT_GATES } }, out_of_scope: [], profiles: [] }
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
}

function saveProfiles(root, data, w) {
  const problems = checkProfiles(root, data, { allowEmpty: true })
  if (problems.length) throw new Error('onboard answer: the profiles refused it, so nothing was changed:\n- ' + problems.join('\n- '))
  if (!w.dryRun) {
    const file = paths(root).profiles
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => writeFileSync(file, JSON.stringify(data, null, 2) + '\n'))
  }
  return { file: 'campaign/profiles.json', on: data.profiles.map((p) => p.id) }
}

/** Writes the lines of work the person picked: profiles with those lines on, the others off (absent). */
function writeWanted(root, ids, w) {
  const table = pathTable()
  const data = profilesData(root)
  let model = null
  try { model = loadModel(root) } catch { /* an empty model has no evidence yet */ }
  const evidence = []
  if (model) {
    for (const id of Object.keys(model.objects ?? {})) {
      if (!/^(experience|project|achievement|education)\//.test(id)) continue
      const r = resolve(model, id)
      if (r.ok && !mayGoOut(r.meta)) evidence.push(id)
    }
  }
  data.schema = 'hax.profiles/1'
  data.about = data.about ?? PROFILES_ABOUT
  data.gates = data.gates ?? { hands_on: { ...DEFAULT_GATES } }
  data.out_of_scope = data.out_of_scope ?? []
  data.profiles = ids.map((id) => {
    const line = table.lines.find((l) => l.id === id)
    return {
      id, name: line.name, kind: line.kind, covers: line.covers,
      lead_with: evidence,
      ...(evidence.length ? {} : { setup: true }),
      why: 'Chosen in setup.',
    }
  })
  return saveProfiles(root, data, w)
}

/** "Never this kind": the line or title the person never wants Hax to apply for. */
function writeNever(root, text, w, why = 'They said in setup they never want this.') {
  const data = profilesData(root)
  data.out_of_scope = data.out_of_scope ?? []
  const at = data.out_of_scope.findIndex((x) => x.why === why && (x.covers ?? []).includes(text))
  if (at < 0) data.out_of_scope.push({ covers: [text], why })
  return saveProfiles(root, data, w)
}

/** Plan 016 S5: the deck's swipe down. The kind of role is kept with the bin line, so Hax does not show it again. */
export function neverKind(root, { title, appId = null, reason = 'Never this kind (the owner, from setup)', by = 'owner', model = 'haxjobs', now = new Date(), dryRun = false } = {}) {
  const text = String(title ?? '').trim()
  if (!text) throw new Error('onboard never: the role or line of work is needed')
  const w = { by, model, now, dryRun, date: now.toISOString().slice(0, 10) }
  const why = 'They said in setup this is never their kind' + (appId ? ' (' + appId + ').' : '.')
  const out = writeNever(root, text, w, why)
  return { never: text, covers: out.on, file: out.file, reason, dry_run: dryRun || undefined }
}

/** Records one answer in onboarding.json: the map, the questions row, the state and the depth. */
function recordAnswer(root, before, key, value, w) {
  const answers = { ...(before.answers ?? {}) }
  if (value !== null && value !== undefined) answers[key] = { value, at: w.now.toISOString().replace(/\.\d{3}Z$/, 'Z') }
  const questions = Array.isArray(before.questions) ? before.questions : []
  const out = {
    ...before,
    state: ['material', 'reading'].includes(before.state) ? 'questions' : before.state,
    depth: key === 'cv' ? 'standard' : (before.depth ?? 'quick'),
    answers,
    questions: [...questions, { n: questions.length + 1, key, answered_at: w.now.toISOString().slice(0, 19) + 'Z' }],
    updated: w.date,
  }
  if (!w.dryRun) {
    const target = file(root)
    withLock(target, () => writeFileSync(target, JSON.stringify(out, null, 2) + '\n'))
  }
  return out
}

/**
 * Records the path the person picked ("Which sounds most like you right now?"), the questions that follow, and what
 * Hax goes after first. Refuses a path the table does not name.
 */
export function setPath(root, { path, by = 'owner', model = 'haxjobs', now = new Date(), dryRun = false } = {}) {
  const before = read(root)
  if (!before) throw new Error('onboard path: this folder is not onboarding (no onboarding.json)')
  if (before.state === 'done') throw new Error('onboard path: onboarding is finished; the path is changed on You')
  const table = pathTable()
  const chosen = table.paths.find((p) => p.id === path)
  if (!chosen) throw new Error('onboard path: ' + JSON.stringify(path ?? '') + ' is not one of the paths; they are ' + table.paths.map((p) => p.id).join(', '))
  const w = { by, model, now, dryRun, date: now.toISOString().slice(0, 10) }
  const after = recordAnswer(root, before, 'path', chosen.id, { ...w, pathNow: true })
  const out = { ...after, path: chosen.id }
  if (!dryRun) {
    const target = file(root)
    withLock(target, () => writeFileSync(target, JSON.stringify(out, null, 2) + '\n'))
  }
  return { path: chosen.id, title: chosen.title, first: chosen.first, next: nextScreen(out), file: FILE, dry_run: dryRun || undefined }
}

/**
 * Records one answer of the setup flow and writes it where the pack keeps it, through the checked model tools:
 * name, email, place and travel, right to work (with the visa date form-only), what they have done, the lines of
 * work (the profiles), when they can work, the doors, and what Hax must never apply for.
 */
export function answer(root, { key, value, by = 'owner', model = 'haxjobs', now = new Date(), dryRun = false } = {}) {
  const before = read(root)
  if (!before) throw new Error('onboard answer: this folder is not onboarding (no onboarding.json)')
  if (before.state === 'done') throw new Error('onboard answer: onboarding is finished; a later answer is a card on You')
  const table = pathTable()
  const found = questionOf(key, table, before.path)
  if (!found) throw new Error('onboard answer: ' + JSON.stringify(key ?? '') + ' is not a question in setup; they are ' + answerKeys(table).join(', '))
  if (found.path && before.path !== found.path.id) throw new Error('onboard answer: "' + key + '" is a question on the ' + found.path.id + ' path, and the path is ' + (before.path ?? 'not chosen yet'))
  const v = cleanAnswer(key, value, found, before)
  const w = { by, model, now, dryRun, date: now.toISOString().slice(0, 10) }
  const wrote = []
  if (v !== null) {
    const slugOf = (text) => String(text).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '')
    const writers = {
      name: () => {
        const words = v.split(' ')
        const out = { full_name: v, given_name: words[0] }
        if (words.length > 1) out.family_name = words.slice(1).join(' ')
        return put(root, 'person/identity', out, { w })
      },
      email: () => put(root, 'person/contact', { email: v }, { w }),
      place: () => put(root, 'preference/location', { home: v, places: [v] }, { w }),
      travel: () => {
        const name = OPTION_NAME(found.q, v)
        const out = { commute_ok: [name === 'Remote only' ? 'Remote only' : 'Up to ' + name] }
        if (v === 'remote-only') { const country = readUserSettings(root).place.country; out.places = [country ? `Remote ${country}` : 'Remote'] }
        return put(root, 'preference/location', out, { w })
      },
      country: () => {
        setUserSettings(root, { place: { country: v } }, { now: w.now, by: 'owner', dryRun: w.dryRun })
        return put(root, 'person/contact', { country: v }, { w })
      },
      time_zone: () => {
        setUserSettings(root, { place: { time_zone: v } }, { now: w.now, by: 'owner', dryRun: w.dryRun })
        return []
      },
      currency: () => {
        setUserSettings(root, { place: { currency: v } }, { now: w.now, by: 'owner', dryRun: w.dryRun })
        return []
      },
      wait_days: () => {
        setUserSettings(root, { waiting: { reply_days: Number(v) } }, { now: w.now, by: 'owner', dryRun: w.dryRun })
        return []
      },
      checks_per_look: () => {
        setUserSettings(root, { watch: { checks_per_look: Number(v) } }, { now: w.now, by: 'owner', dryRun: w.dryRun })
        return []
      },
      rtw: () => {
        const country = readUserSettings(root).place.country || 'your country'
        const values = v === 'no'
          ? { public_wording: `Needs sponsorship to work in ${country}`, sponsorship_now: true, sponsorship_later: true }
          : v === 'limits'
            ? { public_wording: `Right to work in ${country}, with limits`, sponsorship_now: false }
            : { public_wording: `Full right to work in ${country}`, sponsorship_now: false }
        // The object is form-only (Plan 016); only the public wording goes into outgoing text.
        const wording = values.public_wording
        delete values.public_wording
        const formOnly = { sponsorship_now: 'form_only', sponsorship_later: 'form_only' }
        const wrote = put(root, 'person/right-to-work', values, { w, usage: formOnly, defaults: formOnly, addUsage: 'form_only' })
        wrote.push(...put(root, 'person/right-to-work', { public_wording: wording }, { w, usage: { public_wording: 'usable' }, defaults: { public_wording: 'usable' } }))
        return wrote
      },
      visa_until: () => put(root, 'person/right-to-work', { valid_until: v }, { w, usage: { valid_until: 'form_only' }, defaults: { valid_until: 'form_only' } }),
      linkedin: () => put(root, 'person/contact', { links: { linkedin: v } }, { w }),
      when: () => put(root, 'person/availability', { work_schedule: OPTION_NAME(found.q, v) }, { w }),
      start: () => put(root, 'person/availability', { earliest_start: { now: 'Can start now.', 'few-weeks': 'Can start in a few weeks.', 'after-exams': 'Can start after exams.' }[v] ?? OPTION_NAME(found.q, v) }, { w }),
      notice: () => put(root, 'person/availability', { notice: OPTION_NAME(found.q, v) }, { w }),
      soon: () => put(root, 'person/availability', { earliest_start: { 'this-week': 'Can start this week.', 'this-month': 'Can start this month.', 'no-rush': 'In no rush.' }[v] ?? OPTION_NAME(found.q, v) }, { w }),
      doors: () => {
        // "Skip" is an answer too: it says the person holds none of the doors, so setup does not ask again.
        if (!v.length) return []
        return put(root, 'person/background', { further_qualifications: v.map((id) => table.doors.find((d) => d.id === id)?.name ?? id) }, { w, addUsage: 'form_only', usage: { further_qualifications: 'form_only' }, defaults: { further_qualifications: 'form_only' } })
      },
      last_role: () => {
        const id = 'experience/' + (slugOf(v) || 'last-role')
        const values = { title: v }
        const summary = before.answers?.did_what?.value
        if (summary) values.summary = summary
        return put(root, id, values, { w, usage: { summary: 'confirm_first' }, defaults: { summary: 'confirm_first' } })
      },
      did_what: () => {
        const title = before.answers?.last_role?.value
        if (!title) throw new Error('onboard answer: "What did you do there?" comes after "Your last job or school"')
        return put(root, 'experience/' + (slugOf(title) || 'last-role'), { summary: v }, { w, usage: { summary: 'confirm_first' }, defaults: { summary: 'confirm_first' } })
      },
      cv: () => {
        // Plan 029: "I don't have one" is a real answer; it records that the CV waits, and writes no document.
        if (v === 'later') return []
        const dir = join(root, 'documents')
        const kept = existsSync(dir) ? readdirSync(dir) : []
        if (!kept.includes(v)) throw new Error('onboard answer: ' + v + ' is not one of the documents kept; upload it first, then answer')
        return ['documents/' + v]
      },
      want: () => [writeWanted(root, v, w).file],
      never: () => [writeNever(root, v, w).file],
      may: () => [writePermissions(root, w)],
    }
    const writer = writers[key]
    if (writer) wrote.push(...writer())
  }
  const after = recordAnswer(root, before, key, v, w)
  return {
    key, value: v, wrote, next: nextScreen(after), state: after.state, depth: after.depth,
    file: FILE, dry_run: dryRun || undefined,
  }
}

/** The first screen whose answer is missing, for a reload and for Hax. */
export function nextScreen(state, table = pathTable()) {
  if (!state || state.state === 'done') return null
  const a = state.answers ?? {}
  const has = (k) => {
    const v = a[k]?.value
    if (v === undefined || v === null) return false
    if (Array.isArray(v)) return v.length > 0
    return v !== ''
  }
  // The very first card is Hello; once any answer is in, a reload goes to the next thing to answer.
  if (!state.path) return Object.keys(a).length ? 'path' : 'hello'
  if (!has('name')) return 'name'
  if (!has('place')) return 'where'
  if (!has('country') || !has('time_zone') || !has('currency')) return 'where'
  if (!has('rtw')) return 'rtw'
  const chosen = table.paths.find((p) => p.id === state.path)
  for (const q of chosen?.questions ?? []) {
    if (q.optional) continue
    if (q.when && !(q.when.equals ?? []).includes(a[q.when.key]?.value)) continue
    if (!has(q.key)) return q.key
  }
  if (!has('cv') && !has('last_role') && !has('linkedin')) return 'done'
  if (!has('want')) return 'want'
  if (!has('when')) return 'when'
  if (!has('wait_days') || !has('checks_per_look')) return 'when'
  if (!has('understood')) return a.doors !== undefined || a.never !== undefined ? 'understood' : 'doors'
  if (!has('may')) return 'may'
  return 'deck'
}

/** The answers as { key: value }, for the page. */
export function answersOf(state) {
  return Object.fromEntries(Object.entries(state?.answers ?? {}).map(([k, v]) => [k, v.value]))
}

// ---- Plan 016 S5: the first three roles, and the end of the first session ----

/**
 * The first three roles for the deck: the best scored roles (APPLY first, then MAYBE) that are not submitted, held or
 * skipped, newest first among equal scores. Each names the line of work its profile covers, so the card can say it.
 */
export function firstThree(root, { limit = 3, now = new Date() } = {}) {
  const p = paths(root)
  let rows = []
  try { rows = roleStates(readTimeline(p.timeline).events, now) } catch { rows = [] }
  let profiles = []
  try { profiles = loadProfiles(root).profiles } catch { profiles = [] }
  const lineOf = (r) => {
    const x = profiles.find((q) => q.id === r.profile) ?? profiles.find((q) => (q.from_tracks ?? []).includes(r.track))
    return x ? { id: x.id, name: x.name } : null
  }
  // Only a role still to send is a card: one already sent, held, saved for later or skipped is not a first pick.
  const open = rows
    .filter((r) => (r.verdict === 'APPLY' || r.verdict === 'MAYBE') && r.state === 'to_send' && !r.sent_at)
    .sort((a, b) => (Number(b.score ?? 0) - Number(a.score ?? 0)) || String(b.first_seen_at ?? '').localeCompare(String(a.first_seen_at ?? '')))
  const picked = open.slice(0, limit).map((r) => ({
    app_id: r.app_id, company: r.company ?? null, role: r.role ?? null, url: r.url ?? null,
    verdict: r.verdict ?? null, score: r.score ?? null, first_seen_at: r.first_seen_at ?? null,
    line: lineOf(r), why: r.why ?? null,
  }))
  return {
    roles: picked,
    ready: picked.length > 0,
    scored: rows.filter((r) => r.verdict === 'APPLY' || r.verdict === 'MAYBE' || r.verdict === 'SKIP').length,
    open: open.length,
    state: read(root)?.state ?? 'done',
  }
}

// ---- Plan 016 S4 / Plan 041 S0 P1-7: what Hax may do ----

// One schema lives in hj/lib/permissions.mjs (hax.permissions/1, eight rows). Onboarding reads and writes through it;
// the old Plan 016 five-way file is read only to migrate safely and the locked submit row stays named.
export const PERMISSIONS = PERMISSIONS_FILE
export { PERMISSIONS_SCHEMA }

/**
 * Writes the permission set the "What Hax may do" card stands for through the one writer: documented defaults when
 * there is no file, the saved choices when there are any, and a safe migration of an old Plan 016 five-way file.
 * A corrupt or foreign file is refused rather than overwritten.
 */
export function writePermissions(root, w = {}) {
  writePermissionsFile(root, { now: w.now ?? new Date(), dryRun: w.dryRun === true })
  return PERMISSIONS
}

/**
 * The permission rows in the pack for the setup view. New code reads the unified rows/values; `mode` and `ways` are a
 * deprecated read-only shape for the old You page until it reads the rows.
 */
export function permissions(root, { now = new Date() } = {}) {
  const read = readPermissions(root, { now })
  const message = read.values.messages === 'always' ? 'tell_me_after' : 'ask_first'
  return {
    ...read,
    mode: message,
    ways: { apply: 'ask_first', message, chase: message, smaller_boards: 'ask_first', calendar: 'ask_first' },
  }
}

// ---- Plan 016 S6: one "Hax still needs" card a day ----

export const NEEDS_SCHEMA = 'haxjobs.onboarding.needs/1'
export const NEEDS = 'campaign/onboarding/needs.json'

/** The question a note's kind asks, in Hax's words. The person's own line is quoted inside it. */
const NOTE_QUESTIONS = Object.freeze({
  thin: (line) => 'What happened because of ' + line + '?',
  unmeasured: (line) => 'Can you put a number on ' + line + '?',
  unclear: (line) => 'Can you clear up ' + line + '?',
  conflict: (line) => 'Which is right: ' + line + '?',
  passing: (line) => 'Shall I add ' + line + ' to your record?',
  reach: (line) => 'May I name ' + line + '?',
  transferable: (line) => 'Could ' + line + ' show what you can do in another line of work?',
})

/** Every card waiting: the unanswered notes first, then the open gaps, each where it was kept. */
export function needsCards(root) {
  const out = []
  for (const n of notes(root)) {
    if (n.answered_on) continue
    const line = String(n.line ?? '').trim()
    out.push({ id: n.id, source: 'note', kind: n.kind, line, note: n.note, about: n.about, question: (NOTE_QUESTIONS[n.kind] ?? ((l) => 'Can you tell me more about ' + l + '?'))(line) })
  }
  for (const g of gaps(root)) {
    if (!g.open) continue
    const what = String(g.what ?? '').trim()
    out.push({ id: g.id, source: 'gap', kind: g.kind ?? 'gap', line: what, note: what, about: g.about, question: 'Can you tell me about ' + what.replace(/^No\s+/i, '').replace(/^the model has no\s+/i, '') + '?' })
  }
  return out
}

const dayNumber = (now) => Math.floor(Date.parse(now.toISOString().slice(0, 10) + 'T00:00:00Z') / 86400000)

/**
 * The one card Hax shows today, and how many are waiting. The pick is the day's number into the list, so it is the
 * same card all day and the next one tomorrow; a card answered today leaves the list and tomorrow's pick moves on.
 * Reads nothing else and writes nothing.
 */
export function needs(root, { now = new Date() } = {}) {
  const cards = needsCards(root)
  const on = now.toISOString().slice(0, 10)
  if (!cards.length) return { on, card: null, waiting: 0 }
  return { on, card: cards[dayNumber(now) % cards.length], waiting: cards.length }
}

/** Marks a note answered, so it stops being a card; the note itself stays in the list. */
function markNoteAnswered(root, { id, on, dryRun }) {
  const file = notesPath(root)
  const raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  raw.notes = (raw.notes ?? []).map((n) => (n.id === id ? { ...n, answered_on: on } : n))
  raw.updated = on
  if (!dryRun) withLock(file, () => writeFileSync(file, JSON.stringify(raw, null, 2) + '\n'))
}

/**
 * Answers one card: the person's words become a view object about the thing Hax asked, so the model grows without a
 * chat, and the note is marked answered. A gap card's gap closes when Hax writes the path in its about, not here.
 */
export function answerNeed(root, { id, value, by = 'owner', model = 'haxjobs', now = new Date(), dryRun = false } = {}) {
  const on = now.toISOString().slice(0, 10)
  const card = needsCards(root).find((c) => c.id === id)
  if (!card) throw new Error('onboard needs: ' + JSON.stringify(id ?? '') + ' is not one of the questions waiting; hj onboard needs names today\'s')
  const words = trim(value)
  if (!words) throw new Error('onboard needs: the answer is a sentence, in the person\'s words')
  if (words.length > 600) throw new Error('onboard needs: the answer is longer than 600 characters; keep it to a few lines')
  const slug = String(card.line || card.id).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-$/, '')
  const path = 'view/' + (/^[a-z]/.test(slug) ? slug : 'asked-' + (slug || 'answer')) + '-answered'
  const model_ = (() => { try { return loadModel(root) } catch { return null } })()
  if (model_ && model_.objects && model_.objects[path]) throw new Error('onboard needs: ' + path + ' is already in the model')
  modelAdd(root, {
    id: path,
    values: { topic: card.line || String(card.id), words, said_on: on },
    source: 'Their answer to "' + card.question + '"',
    why: 'They answered a Hax still needs card.',
    status: 'user_reported', usage: 'usable',
    date: on, dryRun,
  })
  if (card.source === 'note') markNoteAnswered(root, { id: card.id, on, dryRun })
  return { id: card.id, path, question: card.question, words, waiting: needsCards(root).length, dry_run: dryRun || undefined }
}
