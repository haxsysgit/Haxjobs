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
import { readTimeline } from './timeline.mjs'
import { loadProfiles } from './profile.mjs'
import { build } from '../model/build.mjs'
import { resolve } from '../model/lib/objects.mjs'

export const FILE = 'onboarding.json'
export const SCHEMA = 'haxjobs.onboarding/1'
export const STATES = ['material', 'reading', 'questions', 'direction', 'first_score', 'done']
export const APPROX_QUESTIONS = 6

export const LABELS = {
  material: 'Your material',
  reading: 'Hax reads it',
  questions: 'Questions',
  direction: 'Direction',
  first_score: 'First score',
  done: 'Done',
}

/** What Hax does next in each state, and the tool or skill that does it. */
export const STEPS = {
  material: { step: 'Add your CV, or write what you have done in your own words', tool: 'hj document add' },
  reading: { step: 'Hax reads the material and drafts the model from it', tool: 'hj model add' },
  questions: { step: 'Hax asks about six questions, each from something you gave it', tool: 'onboard skill' },
  direction: { step: 'Keep or cut the kinds of work Hax proposes', tool: 'hj profile' },
  first_score: { step: 'Hax scores one real posting with the model, in front of you', tool: 'fit skill' },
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
  const out = { schema: SCHEMA, person, state: 'material', started: date, updated: date, questions_asked: 0 }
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
  if (next === 'done') throw new Error('onboard set: onboarding is finished by hj onboard finish, which checks the design\'s conditions (direction, one scored posting)')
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
 * appraised, one profile is kept, and one real posting has been scored. Only then the state becomes done.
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
    // 3. one piece of work appraised: who used it, and whether it is still running
    const appraised = Object.entries(model.objects ?? {})
      .filter(([id]) => /^(achievement|project)\//.test(id))
      .some(([, o]) => (o.values?.details ?? []).some((d) => d.used_by && d.in_production !== undefined && d.in_production !== null))
    if (!appraised) problems.push('no piece of work is appraised yet: one detail needs used_by and in_production (who used it, and whether it still runs)')
  }
  // 4. one profile kept
  let kept = 0
  try {
    kept = loadProfiles(root).profiles.length
    if (!kept) problems.push('no profile is kept yet: propose the kinds of work and let the person keep one')
  } catch (err) {
    problems.push(`the profiles cannot be read: ${err.message}`)
  }
  // 5. one real posting scored
  const scored = readTimeline(paths(root).timeline).events.filter((e) => e.event === 'role/scored').length
  if (!scored) problems.push('no posting is scored yet: score one real posting with the model (the fit skill)')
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
  const isOpen = (q) => {
    if (!model) return true
    const r = resolve(model, q.about)
    if (!r.ok) return true
    return r.meta?.status !== 'user_reported'
  }
  const openOn = (id) => questions.some((q) => isOpen(q) && (q.about === id || String(q.about).startsWith(`${id}.`) || String(q.about).startsWith(`${id}/`) || String(q.about).startsWith(`${id}#`)))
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
  return {
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    state: first,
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
