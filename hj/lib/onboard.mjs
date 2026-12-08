// Onboarding: whether a person folder is through its first session, and what Hax does next (Plan 021).
//
// onboarding.json at the person root holds one state, written only by `hj` and read by `hj brief`,
// `hj next` and the app's onboarding view. A folder without the file is not onboarding: the
// campaign pack in the repo never had one, and it must keep working unchanged.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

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
