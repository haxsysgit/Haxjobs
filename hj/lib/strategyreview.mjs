// Plan 048 slice 9: looking back at a strategy. Every count comes from proof, never from Hax's say-so. Too early to tell
// is a real answer: before the review date a strategy is never called failed unless its own stop or change rule is met.
// Hax proposes keep, change, pause or end; only the person decides, and what was learnt goes back to their record.
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { agreedStrategies, endStrategy, pauseStrategy, readChanges, readStrategy, readStrategyVersion, stepsOf, updateStrategy } from './strategy.mjs'
import { occurrences } from './strategyproof.mjs'
import { readContext } from './jobsubjects.mjs'
import { readRecords } from './learning.mjs'
import { modelAdd } from './modelset.mjs'
import { LADDER } from './ladder.mjs'
import { readRuns, summariseRuns } from './strategyrun.mjs'

export const LOOKBACK_FILE = 'campaign/strategies/lookbacks.jsonl'
export const CHOICES = Object.freeze(['keep', 'change', 'pause', 'end'])
export const CHOICE_WORDS = Object.freeze({ keep: 'Keep going', change: 'Change it', pause: 'Pause it', end: 'Stop it' })
const VERDICT_WORDS = Object.freeze({
  got_job: 'It got you the job', working: 'It is working', mixed: 'Part of it is working',
  not_working: 'It is not working', not_tried: 'It has not really been tried', too_early: 'Too early to tell',
})
const PERIOD_DAYS = Object.freeze({ week: 7, month: 30 })
const DAY_MS = 86_400_000

const fail = (message) => { throw new Error(`look back: ${message}`) }
const stamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const dayOf = (d) => new Date(d).toISOString().slice(0, 10)
const addDays = (day, n) => dayOf(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS)
const longDay = (day) => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))
const fileOf = (root) => join(paths(root).root, ...LOOKBACK_FILE.split('/'))
const short = (text) => createHash('sha256').update(text).digest('hex').slice(0, 8)
/** What a strategy tries, so a real change can be told from a new review date. */
const approach = (s) => JSON.stringify([s?.why.says, s?.events, s?.parts, s?.signs])

/** Each time the person decided at a look back, with what was known then. */
export function readLookBacks(root, id = null) {
  if (!existsSync(fileOf(root))) return []
  return readFileSync(fileOf(root), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l)).filter((l) => !id || l.id === id)
}

/** The change that put the version now running in place: the first yes, or the yes to a waiting change, never a resume. */
function startIndexOf(changes) {
  const undone = new Set(changes.map((c) => c.undo_of).filter(Boolean))
  for (let i = changes.length - 1; i >= 0; i -= 1) {
    const c = changes[i]
    if (!undone.has(c.id) && c.action === 'agree' && c.before?.status !== 'paused') return i
  }
  return -1
}
/** Whole days this version has been running: paused time does not count, and an older version's days are not its own. */
function daysRunning(strategy, changes, now, from = 0) {
  let ms = 0
  for (let i = Math.max(0, from); i < changes.length; i += 1) {
    const change = changes[i]
    const after = changes[i + 1]?.before?.status ?? strategy.status
    if (after !== 'agreed') continue
    const until = changes[i + 1] ? Date.parse(changes[i + 1].at) : now.getTime()
    ms += Math.max(0, Math.min(until, now.getTime()) - Date.parse(change.at))
  }
  return Math.floor(ms / DAY_MS)
}

const expectedWords = ({ min, max, per }) => `${min === max ? max : min === 0 ? `up to ${max}` : `${min} to ${max}`} a ${per}`
const rank = (sign) => (sign.rung ? LADDER.indexOf(sign.rung) : -1)
/** The signs that say most come first: the higher up the ladder, the sooner. */
const countWords = (signs) => [...signs].sort((a, b) => rank(b) - rank(a)).map((s) => `${s.label}: ${s.count}`).join(', ')

/** What it cost, only where it was recorded. */
function costOf(root, strategy, jobs, days, past) {
  const used = readRecords(root).records.filter((r) => r.kind === 'run_usage' && ((r.labels ?? []).some((l) => l.strategy === strategy.id) || jobs.has(r.app_id)))
  const counted = used.filter((r) => Number.isInteger(r.input_tokens) || Number.isInteger(r.output_tokens))
  const hours = past.map((p) => p.hours).filter((h) => Number.isFinite(h))
  return {
    days,
    model_tokens: counted.length ? counted.reduce((n, r) => n + (r.input_tokens ?? 0) + (r.output_tokens ?? 0), 0) : null,
    your_hours: hours.length ? hours.reduce((a, b) => a + b, 0) : null,
  }
}

/** The verdict and what Hax proposes, from the counts alone. */
function judge({ signs, steps, sends, days, due, strategy, stop, change, past, changed }) {
  const reached = signs.some((s) => s.rung && s.count > 0)
  const nothingSent = !reached && sends.length > 0 && sends.every((n) => n === 0)
  const next = strategy.review.on ? longDay(strategy.review.on) : 'the day we set'
  const early = `We look again on ${next}. It has been running ${days} ${days === 1 ? 'day' : 'days'}.`
  if (signs.some((s) => s.rung === 'job' && s.count > 0 && !s.short)) return ['got_job', 'end', 'You got the job it was for.']
  if (nothingSent && (stop || change || due)) return ['not_tried', 'change', 'Nothing has been sent yet, so it has not been tried. It needs changing, or your yes to a first one.']
  if (stop) return ['not_working', 'end', `Its own rule to stop is met: ${stop.says}.`]
  if (change) return ['not_working', 'change', `Its own rule to change is met: ${change.says}.`]
  // Once they have looked and chosen to keep it, what the counts showed still stands until the next date.
  const kept = !due && past.at(-1)?.choice === 'keep' && past.at(-1).verdict !== 'too_early'
  if (!due && !kept) {
    if (reached && days >= 14 && !signs.some((s) => s.short)) return ['working', 'keep', 'It is bringing what we hoped for.']
    return ['too_early', 'keep', early]
  }
  const [verdict, proposal, why] = byCounts({ signs, steps, reached, past, changed })
  return kept ? [verdict, 'keep', `${why} You chose to keep it going, so we look again on ${next}.`] : [verdict, proposal, why]
}

/** What the counts say once a strategy has had its time. */
function byCounts({ signs, steps, reached, past, changed }) {
  if (![...signs, ...steps].some((x) => x.count > 0)) return ['not_tried', 'change', 'Nothing has happened under it, so it cannot be judged.']
  const behind = signs.filter((s) => s.rung && s.short).map((s) => s.label.toLowerCase())
  if (reached) return behind.length ? ['mixed', 'change', `Some of it works, but we hoped for more ${behind.join(' and ')}.`] : ['working', 'keep', 'It is bringing what we hoped for.']
  const theirs = steps.filter((s) => s.actor === 'person')
  if (theirs.length && theirs.every((s) => s.count === 0)) return ['not_tried', 'pause', 'Your part has not happened yet, so it cannot be judged. Pause it until you have the time, or change it.']
  if (signs.some((s) => !s.rung && s.short)) return ['not_tried', 'change', 'Too little was done to judge it. Change it so it can be done.']
  if (changed) return ['not_working', 'end', 'It has been changed once already and still has not moved you closer to a job.']
  if (past.some((p) => p.verdict === 'not_working')) return ['not_working', 'change', 'It is as it was at the last look back, and still has not moved you closer to a job.']
  return ['not_working', 'change', 'It has been tried, and nothing has moved you closer to a job.']
}

/** One strategy looked back on, as it stands now. Writes nothing. */
export function lookBack(root, id, { now = new Date(), ctx = null, changes = null } = {}) {
  const strategy = readStrategy(root, id) ?? fail(`there is no strategy "${id}"`)
  const mine = (changes ?? readChanges(root)).filter((c) => c.strategy_id === id)
  const startIndex = startIndexOf(mine)
  const started = mine[startIndex]?.at ?? fail(`"${id}" has never been agreed, so there is nothing to look back on`)
  ctx ??= readContext(root, { now })
  const past = readLookBacks(root, id)
  const days = daysRunning(strategy, mine, now, startIndex)
  // How often, and the day it last happened: a count with no date cannot tell a quiet month from a busy yesterday.
  const count = (itemId, proof) => {
    const when = occurrences(ctx, strategy, { id: itemId, proof }).map((o) => o.ts).filter((ts) => ts >= started && ts <= stamp(now)).sort()
    return { count: when.length, last: when.length ? dayOf(when.at(-1)) : null }
  }
  const signs = strategy.signs.map((s) => {
    const { count: n, last } = count(s.id, s.proof)
    const periods = s.expect ? Math.floor(days / PERIOD_DAYS[s.expect.per]) : 0
    return { id: s.id, label: s.label, rung: s.rung, count: n, last, expected: s.expect ? expectedWords(s.expect) : null, short: periods > 0 && n < s.expect.min * periods }
  })
  const steps = stepsOf(strategy).filter((s) => s.done).map((s) => ({ id: s.id, label: s.label, actor: s.actor, ...count(s.id, s.done.proof) }))
  const sends = stepsOf(strategy).filter((s) => s.sends && s.done).map((s) => count(s.id, s.done.proof).count)
  const countOf = (itemId) => (signs.find((s) => s.id === itemId) ?? steps.find((s) => s.id === itemId))?.count ?? 0
  const met = (c) => (c.after.days ? days >= c.after.days : countOf(c.after.of) >= c.after.count) && countOf(c.of) < c.under
  const stop = (strategy.review.checks ?? []).find((c) => c.then === 'stop' && met(c))
  const change = (strategy.review.checks ?? []).find((c) => c.then === 'change' && met(c))
  const due = Boolean(strategy.review.on && strategy.review.on <= dayOf(now))
  const changed = past.some((p) => p.verdict === 'not_working' && p.choice === 'change' && approach(readStrategyVersion(root, id, p.version)) !== approach(strategy))
  const [verdict, proposal, why] = judge({ signs, steps, sends, days, due, strategy, stop, change, past, changed })

  const jobs = ctx.subjects.filter((s) => s.strategies.some((x) => x.id === id))
  const titleOf = (other) => readStrategy(root, other)?.title ?? other
  const shared = jobs.filter((s) => s.strategies.length > 1).map((s) => ({ name: s.name, with: s.strategies.filter((x) => x.id !== id).map((x) => titleOf(x.id)) }))
  const strategyRuns = readRuns(root, { strategy: id })
  const ownerRuns = readRuns(root, { source: 'owner' }).filter((r) => String(r.started_at ?? '') >= started && String(r.started_at ?? '') <= stamp(now))
  const runs = summariseRuns(strategyRuns)
  const offPlan = summariseRuns(ownerRuns)
  const allRuns = summariseRuns([...strategyRuns, ...ownerRuns])
  const cost = {
    ...costOf(root, strategy, new Set(jobs.map((j) => j.id)), days, past),
    ...(runs.total ? { run_actions: runs.actions, run_time_ms: runs.time_ms, run_model_tokens: runs.model_tokens } : {}),
    ...(offPlan.total ? { owner_run_actions: offPlan.actions, owner_run_time_ms: offPlan.time_ms, owner_run_model_tokens: offPlan.model_tokens } : {}),
  }
  const rule = (stop ?? change)?.says ?? null
  const asked = (test) => past.some(test)
  const cause = due ? `date:${strategy.review.on}`
    : rule !== null && !asked((p) => p.rule === rule) ? `rule:${short(rule)}`
      : verdict === 'got_job' && !asked((p) => p.verdict === 'got_job') ? 'job' : null
  // A decision answers one question only, so the next one gets a new key: the wake and the card are not used up.
  const trigger = strategy.status === 'agreed' && cause ? `${cause}:${past.length}` : null
  return {
    id, version: strategy.version, title: strategy.title, status: strategy.status,
    days, due, review_on: strategy.review.on, started_at: started,
    signs, steps, jobs: jobs.length, shared, cost, runs, owner_runs: offPlan, all_runs: allRuns,
    verdict, verdict_words: VERDICT_WORDS[verdict], proposal, proposal_words: CHOICE_WORDS[proposal], rule,
    because: [why, ...(signs.length ? [`So far: ${countWords(signs)}.`] : [])],
    learnt: `"${strategy.title}", after ${days} ${days === 1 ? 'day' : 'days'}: ${countWords(signs)}.`,
    // Whether the person is asked to decide now, and why.
    open: trigger !== null, trigger,
  }
}

/** The agreed strategies that are asking the person for a decision. */
export function lookBacksDue(root, { now = new Date() } = {}) {
  const books = agreedStrategies(root)
  if (!books.length) return []
  const ctx = readContext(root, { now })
  const changes = readChanges(root)
  return books.filter((b) => changes.some((c) => c.strategy_id === b.id && c.action === 'agree')).map((b) => lookBack(root, b.id, { now, ctx, changes })).filter((l) => l.open)
}

/**
 * Keep what was learnt where the next round of research will read it. It is a count about their own search, so it is
 * marked never to be written to anyone else.
 */
function keepOnRecord(root, look, choice, now) {
  const day = dayOf(now)
  const mark = createHash('sha256').update(`${look.id} ${look.learnt} ${stamp(now)}`).digest('hex').slice(0, 8)
  const id = `view/learnt-${look.id}-${mark}`
  const save = () => modelAdd(root, {
    id, values: { topic: `What we learnt: ${look.title}`, words: look.learnt, said_on: day },
    source: `Pressed "${CHOICE_WORDS[choice]}" on the look back, which counted: ${look.learnt}`, sourceName: `learnt ${mark}`,
    why: 'What a strategy showed, kept for the next one.', status: 'user_reported', usage: 'history_only', date: day,
  })
  // The choice is already made by now, so a record that cannot take the line is reported and never throws.
  let out
  try { out = save() } catch (error) { out = { ok: false, error: String(error?.message ?? error) } }
  return out?.ok === false ? { on_record: null, record_error: out.error } : { on_record: id }
}

/** The person's decision at a look back. It needs their words, changes only this strategy and sends nothing. */
export function decideLookBack(root, id, { choice, words = null, hours = null, record = true, now = new Date(), by = 'person', model = null } = {}) {
  if (!CHOICES.includes(choice)) fail('the choice is keep, change, pause or end')
  if (!words?.trim()) fail('give the person\'s own words')
  if (hours !== null && !(Number.isFinite(hours) && hours >= 0 && hours <= 1000)) fail('hours is a number from 0 to 1000, or left out')
  const look = lookBack(root, id, { now })
  if (look.status !== 'agreed') fail(`"${id}" is not running`)
  if (!look.open) fail(`there is nothing to decide yet${look.review_on ? `: it is looked at again on ${longDay(look.review_on)}` : ''}`)
  const strategy = readStrategy(root, id)
  const who = { now, by, model }
  const today = dayOf(now)
  let alsoPaused = []
  if (choice === 'pause' || choice === 'end') {
    alsoPaused = (choice === 'pause' ? pauseStrategy : endStrategy)(root, id, { ...who, why: words.trim() }).also_paused
  } else if (look.due || look.rule) {
    // Looked at again later, not asked again today: a change is checked sooner than a strategy that is working.
    const span = strategy.review.on ? Math.round((Date.parse(`${strategy.review.on}T00:00:00Z`) - Date.parse(look.started_at)) / DAY_MS) : 30
    const on = addDays(today, choice === 'change' ? 14 : Math.min(90, Math.max(14, span)))
    updateStrategy(root, id, { review: { ...strategy.review, on } }, { ...who, words: words.trim(), summary: `Next look back on ${on}.` })
  }
  const kept = record ? keepOnRecord(root, look, choice, now) : { on_record: null }
  const entry = {
    schema: 'hax.lookback/1', at: stamp(now), id, version: look.version, choice, verdict: look.verdict, proposal: look.proposal, rule: look.rule,
    because: look.because, learnt: look.learnt, counts: Object.fromEntries(look.signs.map((s) => [s.id, s.count])), cost: look.cost, hours, words: words.trim(), ...kept, by, model,
  }
  mkdirSync(dirname(fileOf(root)), { recursive: true })
  withLock(fileOf(root), () => appendFileSync(fileOf(root), JSON.stringify(entry) + '\n'))
  return { ...entry, also_paused: alsoPaused }
}
