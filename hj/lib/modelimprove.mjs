// Plan 048: Hax improves the person's model with them. It looks at the record it has, says what is weak in it, proposes
// a better version or asks, and revises only what the person confirms, in their words. The record keeps the old value.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { loadModel } from './model.mjs'
import { modelAdd, modelSet } from './modelset.mjs'
import { modelAudit } from './modelaudit.mjs'
import { readStrategyRecords } from './strategy.mjs'
import { factsOf } from './strategyhax.mjs'
import { askNext, questionProblem } from './questions.mjs'
import { searchFindings } from './searchfindings.mjs'
import { freshness } from './freshness.mjs'
import { waitingOldCopies } from './oldcopies.mjs'

export const IMPROVE_FILE = 'campaign/improvements.jsonl'
export const WEAKNESSES = Object.freeze(['vague', 'undersold', 'unproven', 'missing', 'out-of-date', 'conflict'])
export const DECISIONS = Object.freeze(['yes', 'changed', 'no'])
const PATH = /^([a-z-]+\/[a-z0-9-]+)(?:\.([a-z_]+))?$/

const fail = (message) => { throw new Error(`improve: ${message}`) }
const stamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const fileOf = (root) => join(paths(root).root, ...IMPROVE_FILE.split('/'))
const lines = (root) => (existsSync(fileOf(root)) ? readFileSync(fileOf(root), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)) : [])
const say = (value, what) => (typeof value === 'string' && value.trim() ? value.trim() : fail(`each one needs its ${what}`))
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Every proposal with its answer, if it has one. */
export function proposals(root) {
  const all = lines(root)
  const answers = new Map()
  for (const l of all) { if (l.event === 'answered') answers.set(l.id, l); else if (l.event === 'reopened') answers.delete(l.id) }
  // One list of questions: when the fact was given some other way (in chat, on a form, on the page), its question closes.
  const facts = loadModel(root)?.objects ?? {}
  const changed = (p) => {
    const { id, field } = split(p.about)
    const now = (field ? facts[id]?.values?.[field] : facts[id]?.values) ?? null
    return now !== null && (field ? !same(now, p.now) : p.now === null)
  }
  return all.filter((l) => l.event === 'proposed').map((p) => ({ ...p, answered: answers.get(p.id) ?? (changed(p) ? { decision: 'settled', at: null, words: null, changed: null } : null) }))
}

function split(about) {
  const m = PATH.exec(String(about ?? ''))
  if (!m) fail(`"${about}" is not a model path such as experience/cafe.summary or achievement/allergen-sheet`)
  return { id: m[1], field: m[2] ?? null }
}
function valueAt(root, about) {
  const { id, field } = split(about)
  const object = loadModel(root)?.objects?.[id]
  return (field ? object?.values?.[field] : object?.values) ?? null
}

/** Numbers in a value must have come from the person: from the record, or from what they just said. */
function checkNumbers(root, value, words = '') {
  const numbers = (text) => text.match(/\d+(?:[.,]\d+)*/g) ?? []
  const known = new Set(numbers(`${JSON.stringify(factsOf(root).map((f) => f.values))} ${words}`))
  for (const n of numbers(JSON.stringify(value))) if (!known.has(n)) fail(`the person has not given the number ${n}; ask, do not guess. If it is on a page their record links to, use model_from_page and no yes is needed`)
}

/** A better version has to say something the old one does not. Moving the same words around is not an improvement. */
function saysTheSame(now, better) {
  if (typeof now !== 'string' || typeof better !== 'string') return false
  const roots = (text) => (text.toLowerCase().match(/[a-z]{4,}/g) ?? []).map((w) => w.slice(0, 5))
  const old = new Set(roots(now))
  const next = roots(better)
  return next.filter((w) => !old.has(w)).length < next.length * 0.34
}

/** The parts of an entry already on record that the person's answer changes. The rest of the entry is left alone. */
function partsChanged(root, about, value) {
  const now = valueAt(root, about)
  if (split(about).field || !now) return null
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail(`"${about}" has several parts, so give the ones the person spoke about, such as {"${Object.keys(now).at(-1)}": "..."}. It holds: ${Object.keys(now).join(', ')}`)
  return Object.fromEntries(Object.entries(value).filter(([k, v]) => !same(now[k], v)))
}

/** Write one value where it belongs: a field of a fact on record, several of them, or a new fact. */
function write(root, about, value, { source, why, date, dryRun }) {
  const { id, field } = split(about)
  const exists = Boolean(loadModel(root)?.objects?.[id])
  if (!field && exists) {
    const parts = Object.entries(partsChanged(root, about, value))
    // Every part is tried before any is written, so an answer is saved whole or not at all.
    for (const dry of dryRun ? [true] : [true, false]) for (const [k, v] of parts) write(root, `${id}.${k}`, v, { source, why, date, dryRun: dry })
    return { ok: true }
  }
  if (!field && (value === null || typeof value !== 'object')) fail(`"${about}" is a whole new fact, so its value lists its fields`)
  const out = exists
    ? modelSet(root, { path: about, value, source, why, status: 'user_reported', date, dryRun })
    : modelAdd(root, { id, values: field ? { [field]: value } : value, source, why, date, dryRun })
  if (out?.ok === false) fail(out.error)
  return out
}

const inApp = () => process.env.HAX_IN_APP === '1'
/** The one way a question about the record reaches the person in the app: a card, never the general question box. */
const cardFor = (ids) => `one line on why you are asking, then this block exactly, which the app draws as cards that save their answers. Do not ask it any other way (not with ask_user_question).\n\n\`\`\`improve\n${ids.join('\n')}\n\`\`\`\n\nThen stop and wait.`

/** What Hax reads before proposing anything. Read-only. */
export function diagnose(root) {
  const facts = factsOf(root)
  const all = proposals(root)
  let audit = null
  try { audit = modelAudit(root) } catch { audit = null }
  const open = all.filter((p) => !p.answered)
  return {
    ...(inApp() && open.length ? { ask_now: `Waiting for the person: ${cardFor(open.map((p) => p.id))}` } : {}),
    method: readFileSync(new URL('../../.agents/skills/improve-model/SKILL.md', import.meta.url), 'utf8').replace(/^---[\s\S]*?---\s*/, ''),
    wants: facts.filter((f) => f.path.startsWith('track/')).map((f) => ({ path: f.path, name: f.values.name ?? null, aim: f.values.aim ?? null })),
    facts,
    strategies: readStrategyRecords(root).filter((s) => s.status !== 'ended').map((s) => ({ id: s.id, status: s.status, relies_on: s.fit.relies_on, missing: s.fit.missing })),
    checklist: (audit?.blocks ?? []).filter((b) => b.state !== 'rich').map(({ block, state, missing }) => ({ block, state, missing })),
    stale: audit?.stale ?? [], conflicts: audit?.conflicts ?? [],
    ask_next: askNext(root, { waiting: all.filter((p) => !p.answered || p.answered.decision === 'no').map((p) => p.about) }),
    from_the_search: searchFindings(root),
    to_check: freshness(root).filter((f) => f.check).map(({ path, value, why, changes, how }) => ({ path, value, why, changes, how })),
    old_copies: waitingOldCopies(root),
    waiting: open.map(({ id, about, kind, now, better, question, matters }) => ({ id, about, kind, now, better, question, matters })),
    turned_down: all.filter((p) => p.answered?.decision === 'no').map((p) => ({ about: p.about, better: p.better, words: p.answered.words })),
  }
}

/** Save proposals for the person. All of them hold up, or none is saved, and the record itself is not touched. */
export function propose(root, items, { now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  if (!Array.isArray(items) || !items.length) fail('give at least one proposal')
  const before = proposals(root)
  const out = items.map((raw, i) => {
    split(raw?.about)
    if (!WEAKNESSES.includes(raw.kind)) fail(`kind must be one of ${WEAKNESSES.join(', ')}`)
    const better = raw.better ?? null
    if (before.some((p) => p.about === raw.about && p.answered?.decision === 'no' && same(p.better, better))) fail(`the person already turned down that version of ${raw.about}`)
    if (before.some((p) => p.about === raw.about && !p.answered)) fail(`${raw.about} is already waiting for their answer`)
    const badly = questionProblem(raw.question, { kind: raw.kind, better })
    if (badly) fail(`the question about ${raw.about} needs another go: ${badly}`)
    if (better !== null) {
      checkNumbers(root, better)
      if (saysTheSame(valueAt(root, raw.about), better)) fail(`your version of ${raw.about} says the same as the one on record; ask what would make it stronger instead, and leave better out`)
      write(root, raw.about, better, { source: 'Checking a proposal.', why: 'Checking a proposal.', date: stamp(now).slice(0, 10), dryRun: true })
    }
    return {
      event: 'proposed', id: `improve-${before.length + i + 1}`, at: stamp(now), about: raw.about, kind: raw.kind, now: valueAt(root, raw.about), better,
      weakness: say(raw.weakness, 'weakness'), question: say(raw.question, 'question for the person'), matters: say(raw.matters, 'reason it matters'), by, model,
    }
  })
  if (new Set(out.map((p) => p.about)).size !== out.length) fail('two proposals are about the same thing')
  if (!dryRun) {
    const file = fileOf(root)
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => appendFileSync(file, out.map((p) => JSON.stringify(p)).join('\n') + '\n'))
  }
  return {
    proposals: out,
    show_now: out.map((p) => [`Now: ${p.now === null ? 'nothing on record' : typeof p.now === 'string' ? p.now : JSON.stringify(p.now)}`, ...(p.better === null ? [] : [`Better: ${typeof p.better === 'string' ? p.better : JSON.stringify(p.better)}`]), `Why it matters: ${p.matters}`, p.question].join('\n')),
    then: inApp()
      ? `Put these to the person before you do anything else: ${cardFor(out.map((p) => p.id))} Do not research, plan or write a strategy first.`
      : 'Put these to the person in the chat before you do anything else, in your own words, showing now and better. Then stop and wait for their answer. Do not research, plan or write a strategy first.',
  }
}

/** How many improvements wait for the person. */
export const waitingImprovements = (root) => proposals(root).filter((p) => !p.answered).length

/** Record the person's answer. A yes or their own version revises the record with their words; a no changes nothing. */
export function answer(root, { id, decision, words = null, value = null } = {}, { now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  const p = proposals(root).find((x) => x.id === id) ?? fail(`there is no proposal "${id}"`)
  if (p.answered) fail(`"${id}" is already answered`)
  if (!DECISIONS.includes(decision)) fail(`the decision is one of ${DECISIONS.join(', ')}`)
  if (!words?.trim()) fail('give the person\'s own words')
  let changed = null
  if (decision !== 'no') {
    const next = decision === 'yes' ? p.better : value
    if (next === null || next === undefined) fail(`"${id}" needs a value: the version the person gave`)
    checkNumbers(root, next, words)
    const parts = partsChanged(root, p.about, next)
    write(root, p.about, next, { source: words.trim(), why: p.weakness, date: stamp(now).slice(0, 10), dryRun })
    changed = parts && !Object.keys(parts).length ? null : { path: p.about, was: p.now, now: parts ?? next }
  }
  const entry = { event: 'answered', id, at: stamp(now), decision, words: words.trim(), changed, by, model }
  if (!dryRun) withLock(fileOf(root), () => appendFileSync(fileOf(root), JSON.stringify(entry) + '\n'))
  return entry
}

/** Whether an answer can be taken back: a no always, a change when the record held something before it. */
export const canReopen = (p) => Boolean(p.answered) && p.answered.decision !== 'settled' && (!p.answered.changed || (p.answered.changed.was !== null && split(p.about).field !== null))

/** The person takes an answer back. The old value returns to the record and the question waits again. */
export function reopen(root, id, { now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  const p = proposals(root).find((x) => x.id === id) ?? fail(`there is no proposal "${id}"`)
  if (!p.answered) fail(`"${id}" has not been answered`)
  if (!canReopen(p)) fail('that answer added something new, so ask Hax to take it out')
  const { changed } = p.answered
  if (changed && !same(valueAt(root, p.about), changed.now)) fail('that part of the record has changed since; ask Hax to put it right')
  if (changed) write(root, p.about, changed.was, { source: `Took back the answer to: ${p.question}`, why: 'The person took their answer back.', date: stamp(now).slice(0, 10), dryRun })
  const entry = { event: 'reopened', id, at: stamp(now), by, model }
  if (!dryRun) withLock(fileOf(root), () => appendFileSync(fileOf(root), JSON.stringify(entry) + '\n'))
  return entry
}

/** One line for each chat when something waits for the person, or null. */
export function improvementSummary(root, { inApp: app = false } = {}) {
  const ids = proposals(root).filter((p) => !p.answered).map((p) => p.id)
  const n = ids.length
  if (!n) return null
  const how = app ? ` Put ${n === 1 ? 'it' : 'them'} to the person as cards (a \`\`\`improve block holding ${ids.join(', ')}), never with ask_user_question.` : ''
  return `[HaxJobs model] ${n} improvement${n === 1 ? '' : 's'} to this person's record ${n === 1 ? 'is' : 'are'} waiting for their answer (model_diagnose).${how}`
}
