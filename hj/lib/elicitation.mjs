// Plan 043: the first conversation's working record. It holds what Hax understands and what still blocks a first
// strategy. It is not a questionnaire, a score or a done flag. Facts stay in the applicant model with their sources.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { withLock } from './lock.mjs'
import { readStrategy } from './strategy.mjs'

export const FILE = 'elicitation.json'
export const SCHEMA = 'haxjobs.elicitation/1'
export const file = (root) => join(root, FILE)

const text = (value, what) => {
  if (typeof value !== 'string' || !value.trim()) throw new Error(`elicitation: ${what} is needed`)
  return value.trim()
}
const rows = (value, what) => {
  if (!Array.isArray(value)) throw new Error(`elicitation: ${what} must be a list`)
  return value
}
const plain = (value) => value && typeof value === 'object' && !Array.isArray(value)

export function read(root) {
  const path = file(root)
  if (!existsSync(path)) return null
  let raw
  try { raw = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`hj: ${FILE} is not valid JSON (${err.message})`) }
  if (!plain(raw) || raw.schema !== SCHEMA) throw new Error(`hj: ${FILE} must hold { schema: "${SCHEMA}", ... }`)
  if (!plain(raw.goal) && raw.goal !== null) throw new Error('hj: elicitation.json goal must be an object or null')
  if (!Array.isArray(raw.hypotheses) || !Array.isArray(raw.questions)) throw new Error('hj: elicitation.json hypotheses and questions must be lists')
  return raw
}

export function ensure(root, { person = null, now = new Date() } = {}) {
  const before = read(root)
  if (before) return before
  const date = now.toISOString().slice(0, 10)
  const out = { schema: SCHEMA, person, started: date, updated: date, goal: null, hypotheses: [], questions: [], strategy: null }
  writeFileSync(file(root), `${JSON.stringify(out, null, 2)}\n`)
  return out
}

function write(root, change, now = new Date()) {
  const before = ensure(root)
  const next = { ...before, ...change, updated: now.toISOString().slice(0, 10) }
  return withLock(file(root), () => { writeFileSync(file(root), `${JSON.stringify(next, null, 2)}\n`); return next })
}

/** The person's goal or mission, in their words. It is not a strategy: the strategy record says how to get there. */
export function setGoal(root, { text: value, source = 'person', confirmed = false, now = new Date(), dryRun = false } = {}) {
  const goal = { text: text(value, 'goal text'), source, confirmed: confirmed === true, at: now.toISOString() }
  if (dryRun) return { dry_run: true, goal }
  const out = write(root, { goal }, now)
  return { goal: out.goal, file: FILE }
}

export function addHypothesis(root, { text: value, about = null, evidence = [], now = new Date(), dryRun = false } = {}) {
  const row = { id: `hyp-${Date.now()}`, text: text(value, 'hypothesis text'), about, evidence: rows(evidence, 'evidence'), at: now.toISOString() }
  if (dryRun) return { dry_run: true, hypothesis: row }
  const before = ensure(root)
  const out = write(root, { hypotheses: [...before.hypotheses, row] }, now)
  return { hypothesis: row, count: out.hypotheses.length, file: FILE }
}

/** Record a question Hax means to ask, because the answer changes the first strategy. It stays open until answered. */
export function ask(root, { text: value, about = null, why = null, now = new Date(), dryRun = false } = {}) {
  const row = { id: `q-${Date.now()}`, text: text(value, 'question text'), about, why, status: 'open', answer: null, at: now.toISOString() }
  if (dryRun) return { dry_run: true, question: row }
  const before = ensure(root)
  const out = write(root, { questions: [...before.questions, row] }, now)
  return { question: row, open: out.questions.filter((q) => q.status === 'open').length, file: FILE }
}

/** Mark one recorded question answered or deferred. Facts go into the model through model_add/model_set. */
export function answer(root, { id, answer: value = null, status = 'answered', now = new Date(), dryRun = false } = {}) {
  if (!['answered', 'deferred'].includes(status)) throw new Error('elicitation: status must be answered or deferred')
  const before = ensure(root)
  const row = before.questions.find((q) => q.id === id)
  if (!row) throw new Error(`elicitation: there is no question "${id}"`)
  if (row.status !== 'open') throw new Error(`elicitation: question "${id}" is already ${row.status}`)
  const next = { ...row, status, answer: status === 'answered' ? text(value, 'answer text') : null, answeredAt: now.toISOString() }
  if (dryRun) return { dry_run: true, question: next }
  const questions = before.questions.map((q) => q.id === id ? next : q)
  const out = write(root, { questions }, now)
  return { question: next, open: out.questions.filter((q) => q.status === 'open').length, file: FILE }
}

export function openQuestions(root) { return (read(root)?.questions ?? []).filter((q) => q.status === 'open') }

/** Link the first strategy record. Readiness is about a strategy existing, never about a questionnaire being done. */
export function linkStrategy(root, { id, now = new Date(), dryRun = false } = {}) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('elicitation: a strategy id is needed')
  const strategy = readStrategy(root, id)
  if (!strategy) throw new Error(`elicitation: there is no strategy "${id}"`)
  const open = openQuestions(root)
  if (open.length) throw new Error(`elicitation: ${open.length} open question${open.length === 1 ? '' : 's'} still block the first strategy; answer or defer them first`)
  const before = ensure(root)
  if (!before.goal) throw new Error('elicitation: the person\'s goal is needed before a first strategy can be linked')
  const next = { id, status: strategy.status, at: now.toISOString() }
  if (dryRun) return { dry_run: true, strategy: next }
  const out = write(root, { strategy: next }, now)
  return { ready: true, strategy: out.strategy, file: FILE }
}


/** Link the first strategy if Hax forgot the second call. It is safe to call after every strategy save. */
export function linkFirst(root, { id, now = new Date(), dryRun = false } = {}) {
  const d = read(root)
  if (!d || d.strategy || !d.goal) return { linked: false, reason: d?.strategy ? 'a strategy is already linked' : 'no goal or no elicitation record' }
  const open = openQuestions(root)
  if (open.length) return { linked: false, reason: `${open.length} open question${open.length === 1 ? '' : 's'}` }
  const out = linkStrategy(root, { id, now, dryRun })
  return { ...out, linked: true }
}

export function view(root) {
  const d = read(root) ?? null
  const without = (list = []) => list.map(({ ...row }) => row)
  return {
    schema: SCHEMA,
    started: d?.started ?? null,
    updated: d?.updated ?? null,
    goal: d?.goal ?? null,
    hypotheses: without(d?.hypotheses),
    questions: without(d?.questions),
    open: (d?.questions ?? []).filter((q) => q.status === 'open'),
    strategy: d?.strategy ?? null,
    ready: Boolean(d?.strategy),
  }
}
