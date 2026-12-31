// Plan 048: when an agreed strategy's steps start. There is no timer here: the app and the background worker already
// tick the one saved wake queue, and ask this file what has come due. A step for Hax or an agent leaves a note that
// wakes Hax; a look reads its recipes. Nothing here sends, signs in or approves, and a step that sends never starts.
import { activeSince, agreedStrategies, readStrategyVersion, stepsOf } from './strategy.mjs'
import { occurrences } from './strategyproof.mjs'
import { finishEngineRun, prepareDueStepRun, RUN_ID } from './strategyrun.mjs'
import { readContext } from './jobsubjects.mjs'
import { usageSummary } from './learning.mjs'
import { readUserSettings } from './user-settings.mjs'
import { readRecipes, readRecipeRuns } from './watchrecipes.mjs'
import { readQueue } from './wakequeue.mjs'
import { urlKey } from './watchinbox.mjs'
import { zoneParts, zoneToUtc } from './watchstate.mjs'
import { zoneFor } from './place.mjs'
import { runWatch, writeWatchInbox, lookFailed, LOOK_FAILED_MESSAGE } from './watchloop.mjs'
import { readRuns } from './strategyrun.mjs'

const DAY_MS = 86_400_000
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
export const isLook = (step) => step.recipes.length > 0 && step.starts.on === 'time'
const labelsFor = (strategy, step) => [{ strategy: strategy.id, version: strategy.version, step: step.id, ability: step.ability }]

/** The latest set time at or before now. Only the latest: times missed while the computer was off are done once. */
function latestSlot({ days, at }, now, zone = 'UTC') {
  const [hour, minute] = at.split(':').map(Number)
  const today = zoneParts(zone, now)
  for (let back = 0; back < 8; back += 1) {
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day - back))
    if (!days.includes(DAYS[d.getUTCDay()])) continue
    const slot = zoneToUtc(zone, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, minute)
    if (slot <= now) return slot
  }
  return null
}

/** The first set time after now. */
export function nextSlot({ days, at }, now, zone = 'UTC') {
  const [hour, minute] = at.split(':').map(Number)
  const today = zoneParts(zone, now)
  for (let on = 0; on < 8; on += 1) {
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + on))
    const slot = zoneToUtc(zone, d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), hour, minute)
    if (days.includes(DAYS[d.getUTCDay()]) && slot > now) return iso(slot)
  }
  return null
}

/**
 * When a step came due for one subject, or null. A named thing (a job, a school) has each step once. What is about nothing
 * in particular (`subject` null) has it again each time it is set off after it was last done.
 */
function subjectDue(step, { done, once, happened }, subject) {
  if (step.depends_on.some((d) => done.has(d) && !done.get(d) && !once.get(d))) return null
  let from = null
  if (step.starts.on === 'wait') {
    from = step.depends_on.map((d) => done.get(d)).filter(Boolean).sort().at(-1)
    if (from && step.starts.unless && happened(step.starts.unless).some((ts) => ts > from)) return null
  } else if (step.starts.on === 'event') from = happened(step.starts.event).sort().at(-1)
  if (!from) return null
  const last = step.done && done.get(step.id)
  if (last && (subject !== null || last >= from)) return null
  return step.starts.on === 'wait' ? iso(Date.parse(from) + step.starts.days * DAY_MS) : from
}

/**
 * When each step of a strategy was proven, and when each of its events happened, for one subject; null is what is about
 * nothing in particular. `once` holds the steps done for the whole strategy, which work on any one thing may rest on.
 */
export function subjectState(ctx, strategy, subject) {
  const times = (item, about) => occurrences(ctx, strategy, item).filter((o) => (o.about ?? null) === about).map((o) => o.ts).sort()
  const mine = (item) => times(item, subject)
  const proofs = stepsOf(strategy).filter((s) => s.done).map((s) => ({ id: s.id, proof: s.done.proof }))
  const once = new Map(proofs.map((p) => [p.id, times(p, null).at(-1) ?? null]))
  const done = subject === null ? once : new Map(proofs.map((p) => [p.id, mine(p)[0] ?? null]))
  const job = ctx.subjects.find((s) => s.id === subject)
  const happened = (eventId) => {
    const event = strategy.events.find((e) => e.id === eventId)
    // Something a look finds becomes a subject of its own once it is tracked.
    if (event?.proof.by === 'look') return job ? [job.created_at] : []
    return event ? mine(event) : []
  }
  return { done, once, happened }
}

/** Every subject a strategy has: its tracked ones, anything a proof names, and the strategy's own once-only work (null). */
function subjectsOf(ctx, strategy) {
  const tracked = ctx.subjects.filter((s) => s.strategies.some((x) => x.id === strategy.id))
  const named = ctx.proofs.filter((p) => p.about && (p.labels ?? []).some((l) => l.strategy === strategy.id)).map((p) => p.about)
  const out = new Map(named.map((id) => [id, { id, version: strategy.version, name: id, tracked: false, stopped: false }]))
  for (const s of tracked) out.set(s.id, { id: s.id, version: s.strategies.find((x) => x.id === strategy.id).version, name: s.name, tracked: true, stopped: s.stopped, strategies: s.strategies })
  return [{ id: null, version: strategy.version, tracked: false, stopped: false }, ...out.values()]
}

/**
 * The abilities another strategy already uses on a shared job. The first running one a job came under leads it, so the
 * same employer is not approached, or the same papers made, twice.
 */
function takenFrom(root, books, book, subject) {
  const lead = (subject.strategies ?? []).find((x) => books.some((b) => b.id === x.id))
  if (!lead || lead.id === book.id) return new Set()
  return new Set(stepsOf(readStrategyVersion(root, lead.id, lead.version) ?? books.find((b) => b.id === lead.id)).map((s) => s.ability).filter(Boolean))
}

/**
 * When everything a step waits for was finished: null while something is not, '' when it waits for nothing. What a step
 * waits for may have been done for one job or for the whole plan; one that has no way to be marked done holds nothing up.
 */
function clearSince(ctx, book, step) {
  let last = ''
  for (const id of step.depends_on) {
    const before = stepsOf(book).find((s) => s.id === id)
    if (!before?.done) continue
    const at = occurrences(ctx, book, { id, proof: before.done.proof }).map((o) => o.ts).sort()[0]
    if (!at) return null
    if (at > last) last = at
  }
  return last
}

/** Every step that has come due by now, each with a key that stays the same however often it is asked. */
export function dueSteps(root, { now = new Date() } = {}) {
  const zone = zoneFor(root)
  const books = agreedStrategies(root)
  if (!books.length) return []
  const out = []
  const looksOn = readUserSettings(root).watch.schedule !== false
  const ctx = readContext(root, { now })
  for (const book of books) {
    const since = activeSince(root, book.id)
    const add = (version, step, due, extra = {}) => {
      if (step.sends || step.starts.on === 'person') return
      if (isLook(step) && !looksOn) return
      if (!due || due < since || Date.parse(due) > now.getTime()) return
      out.push({ kind: isLook(step) ? 'strategy_look' : 'strategy_step', strategy: book.id, title: book.title, step: step.id, label: step.label, due_at: due, labels: labelsFor(version, step), key: ['strategy', book.id, step.id, extra.about ?? '', step.starts.on === 'agreed' ? 'once' : due].join(':'), ...extra })
    }
    const { once } = subjectState(ctx, book, null)
    for (const step of stepsOf(book)) {
      const clear = ['time', 'agreed'].includes(step.starts.on) ? clearSince(ctx, book, step) : null
      if (step.starts.on === 'time' && clear !== null) { const slot = latestSlot(step.starts, now, zone); if (slot && iso(slot) >= clear) add(book, step, iso(slot)) }
      // Once, however often it is paused and started again: its key carries no time.
      if (step.starts.on === 'agreed' && clear !== null && !once.get(step.id)) add(book, step, clear > since ? clear : since)
      if (step.starts.on === 'review' && book.review.on) {
        const [y, m, d] = book.review.on.split('-').map(Number)
        add(book, step, iso(zoneToUtc(zone, y, m, d, 8, 0)))
      }
    }
    for (const subject of subjectsOf(ctx, book)) {
      if (subject.stopped) continue
      const version = readStrategyVersion(root, book.id, subject.version)
      if (!version) continue
      const state = subjectState(ctx, version, subject.id)
      const taken = takenFrom(root, books, book, subject)
      for (const step of stepsOf(version)) {
        if (taken.has(step.ability)) continue
        add(version, step, subjectDue(step, state, subject.id), subject.id === null ? {} : { about: subject.id, about_name: subject.name, ...(subject.tracked ? { app_id: subject.id } : {}) })
      }
    }
  }
  return out.sort((a, b) => a.due_at.localeCompare(b.due_at))
}

/** The due steps that have not been started yet: held back by the spending ceiling, or waiting for the next tick. */
export function waitingSteps(root, { now = new Date() } = {}) {
  const started = new Set(readQueue(root).map((entry) => entry.idempotency_key))
  // A due step whose run is blocked is not waiting to be woken: it needs something first, and the plan view says what.
  const blocked = new Set(readRuns(root, { status: 'blocked' }).map((run) => run.due_key).filter(Boolean))
  return dueSteps(root, { now }).filter((d) => !started.has(d.key) && !blocked.has(d.key))
}

/** Whether today's or this month's model spending is used up, so a new step for Hax should wait. */
export function atSpendingCeiling(root, now = new Date()) {
  const { spending } = readUserSettings(root)
  if (spending.enabled === false) return false
  const day = iso(now).slice(0, 10)
  const used = (from) => usageSummary(root, { from, to: day }).totals.total_tokens || 0
  return used(day) >= spending.daily_tokens || used(`${day.slice(0, 8)}01`) >= spending.monthly_tokens
}

/** One strategy's look. Throws when nothing at all could be read, so the queue tries it again later. */
export async function runStrategyLook(root, id, stepId, { fetchText, now = new Date(), model = 'deepseek-flash', run = null } = {}) {
  const book = agreedStrategies(root).find((s) => s.id === id)
  if (!book) return { ok: true, note: 'The strategy is not agreed any more.' }
  const step = stepsOf(book).find((s) => s.id === stepId && isLook(s))
  const recipes = step ? readRecipes(root).filter((r) => step.recipes.includes(r.id)) : []
  if (!recipes.length) return { ok: true, note: 'The strategy has no recipe to read.' }
  let runId = typeof run === 'string' && RUN_ID.test(run) ? run : null
  if (!runId) {
    // A direct Look now or the app's own sweep runs the look inside a real run too, so every watch look has its id.
    const prepared = prepareDueStepRun(root, { kind: 'strategy_look', key: `look-now:${id}:${stepId}`, strategy: id, step: stepId, labels: [{ version: book.version }], due_at: new Date(now).toISOString(), title: book.title, label: step.label }, { now })
    if (prepared?.blocked) return { ok: false, blocked: true, strategy: id, candidates: 0, errors: 0, run: prepared.run?.id ?? null, error: prepared.run?.outcome?.says ?? 'The look is blocked.' }
    if (prepared?.run?.status === 'open') runId = prepared.run.id
  }
  const started = Date.now()
  let out
  try {
    out = await runWatch(root, { fetchText, dryRun: false, now, recipes, by: 'hax', model, labels: labelsFor(book, step).map((l) => ({ ...l, ...(runId ?? run ? { run: runId ?? run } : {}) })) })
  } catch (error) {
    if (runId) finishEngineRun(root, runId, { now, status: 'incomplete', summary: String(error?.message ?? error) })
    throw error
  }
  if (lookFailed(out)) {
    if (runId) finishEngineRun(root, runId, { now, status: 'incomplete', summary: LOOK_FAILED_MESSAGE, evidence: { kind: 'look', recipes: recipes.map((r) => r.id), candidates: out.candidates?.length ?? 0, failed: true }, ms: Date.now() - started })
    throw new Error(LOOK_FAILED_MESSAGE)
  }
  if (out.candidates.length) writeWatchInbox(root, out.candidates, { now, run: 'strategy' })
  if (runId) finishEngineRun(root, runId, { now, status: 'done', summary: `Watch look read ${out.candidates.length} new role${out.candidates.length === 1 ? '' : 's'}`, evidence: { kind: 'look', recipes: recipes.map((r) => r.id), candidates: out.candidates.length, errors: out.errors?.length ?? 0 }, ms: Date.now() - started })
  return { ok: true, strategy: id, candidates: out.candidates.length, errors: out.errors.length }
}

/**
 * Looks that went oddly over the last seven days: far fewer or more new finds than the strategy expects, or places that
 * could not be read. A thing seen before is not a new find. With no expectation set, a week with nothing new is odd.
 */
export function oddLooks(root, { now = new Date() } = {}) {
  const runs = readRecipeRuns(root).filter((r) => Date.parse(r.at) <= now.getTime())
  const from = iso(now.getTime() - 7 * DAY_MS)
  const week = iso(now.getTime() - ((now.getUTCDay() + 6) % 7) * DAY_MS).slice(0, 10)
  const out = []
  for (const book of agreedStrategies(root)) {
    const step = stepsOf(book).find(isLook)
    if (!step) continue
    const mine = runs.filter((r) => (r.labels ?? []).some((l) => l.strategy === book.id))
    const recent = mine.filter((r) => r.at > from)
    if (!recent.length) continue
    const first = new Map()
    for (const r of mine) for (const c of r.candidates ?? []) if (c.url && !first.has(urlKey(c.url))) first.set(urlKey(c.url), r.at)
    const found = [...first.values()].filter((at) => at > from).length
    const { min, max } = book.signs.find((s) => s.proof.by === 'look' && s.expect?.per === 'week')?.expect ?? { min: 1, max: Infinity }
    const add = (what, text) => out.push({ strategy: book.id, what, found, text, labels: labelsFor(book, step), key: `odd:${book.id}:${what}:${week}` })
    const expected = `expected ${min} to ${max}`
    if (found > max) add('too_many', `${book.title} found ${found} new in a week; ${expected}. Its search may be too wide.`)
    if (found < min && Date.parse(activeSince(root, book.id)) <= now.getTime() - 7 * DAY_MS) add('too_few', `${book.title} found ${found} new in a week; ${max === Infinity ? 'at least one was expected' : expected}. Its search may be too narrow or its places wrong.`)
    const reads = new Map(recent.flatMap((r) => (r.reads ?? []).map((x) => [`${r.recipe_id}/${x.source_id}`, x.status])))
    const bad = [...reads.values()].filter((s) => s === 'failed' || s === 'missing').length
    if (bad && bad < reads.size) add('some_failed', `${book.title} could not read ${bad} of its ${reads.size} places at the last look.`)
  }
  return out
}
