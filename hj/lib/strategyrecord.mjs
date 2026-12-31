// Plan 048: what happened under each strategy. Nothing is ticked by hand and nothing is stored twice: a step is done when
// its proof exists, and the numbers are each strategy's own signs, read against the one ladder. A job touched by two
// strategies is listed under both and counted once in the totals.
import { agreedStrategies, findsOf, readStrategy, readStrategyRecords, readStrategyVersion, stepsOf } from './strategy.mjs'
import { occurrences } from './strategyproof.mjs'
import { subjectState } from './strategyclock.mjs'
import { readContext } from './jobsubjects.mjs'
import { LADDER } from './ladder.mjs'
import { readRecords } from './learning.mjs'
import { readJob, updateJob } from './jobteam.mjs'
import { readRuns, summariseRuns } from './strategyrun.mjs'

function stepList(ctx, strategy, subject) {
  const { done } = subjectState(ctx, strategy, subject)
  return stepsOf(strategy).map((s) => ({ id: s.id, label: s.label, actor: s.actor, sends: s.sends, ability: s.ability, starts: s.starts, depends_on: s.depends_on, status: done.get(s.id) ? 'done' : s.done ? 'to_do' : 'not_tracked', done_at: done.get(s.id) ?? null }))
}

/** A strategy's steps for one subject (a job, or anything a proof names). */
export function subjectSteps(root, id, subject) {
  const strategy = readStrategy(root, id)
  if (!strategy) throw new Error(`strategy: there is no strategy "${id}"`)
  return stepList(readContext(root), strategy, subject)
}

/** One job under its strategies: every step with whether it happened, the next step, and which strategy found it. */
export function jobStrategy(root, appId) {
  const job = readJob(root, appId)
  if (!job) throw new Error(`strategy: there is no job ${appId}`)
  const ctx = readContext(root)
  const strategies = (job.strategies ?? []).map(({ id, version }) => {
    const strategy = readStrategyVersion(root, id, version)
    if (!strategy) throw new Error(`strategy: version ${version} of "${id}" could not be found`)
    return { id, version, title: strategy.title, steps: stepList(ctx, strategy, appId) }
  })
  return { app_id: appId, strategies, next: strategies[0]?.steps.find((s) => s.status === 'to_do') ?? null, found_by: findsOf(root, job.url) }
}

/** The same for the job's own page, from the one plan that leads it. Null when the job came under none. */
export function jobPlan(root, appId) {
  const job = readJob(root, appId)
  const lead = job?.strategies?.[0]
  const strategy = lead && readStrategyVersion(root, lead.id, lead.version)
  if (!strategy) return null
  const started = (s) => !['time', 'agreed', 'review'].includes(s.starts.on)
  const allRuns = readRuns(root, { strategy: lead.id }).filter((r) => r.subject?.id === appId)
  const latestFor = (stepId, status = null) => [...allRuns].reverse().find((r) => r.step === stepId && (!status || r.status === status)) ?? null
  const ownerRuns = readRuns(root, { source: 'owner' }).filter((r) => r.subject?.id === appId)
  return {
    id: lead.id, title: strategy.title,
    steps: stepList(readContext(root), strategy, appId).filter(started).map((s) => {
      const run = latestFor(s.id)
      const blocked = latestFor(s.id, 'blocked')
      return {
        id: s.id, label: s.label, who: s.actor === 'person' ? 'you' : 'hax', yes: s.sends && s.actor !== 'person', status: s.status, done_at: s.done_at,
        ability: s.ability ?? null, run: run ? { id: run.id, status: run.status, outcome: run.outcome?.says ?? null } : null,
        ...(blocked ? { blocked_run: { id: blocked.id, says: blocked.outcome?.says ?? null, blocked_by: blocked.blocked_by ?? [] } } : {}),
      }
    }),
    runs: summariseRuns(allRuns), owner_runs: summariseRuns(ownerRuns),
  }
}

/** Put one job on a strategy's current version, on purpose. `from` names the one it replaces. */
export function moveJobStrategy(root, appId, to, { from = null, now = new Date(), by = 'hax', model = null, dryRun = false } = {}) {
  const strategy = agreedStrategies(root).find((s) => s.id === to)
  if (!strategy) throw new Error(`strategy: there is no agreed strategy "${to}"`)
  const job = readJob(root, appId)
  if (!job) throw new Error(`strategy: there is no job ${appId}`)
  const list = job.strategies ?? []
  const replaces = from ?? (list.some((x) => x.id === to) ? to : list[0]?.id)
  const pin = { id: strategy.id, version: strategy.version }
  const next = replaces ? list.map((x) => (x.id === replaces ? pin : x)) : [pin]
  return updateJob(root, appId, { strategies: next }, { now, by, model, dryRun }).job
}

/** Each strategy's numbers, in its own signs. A cost that was never recorded is null, not nought. */
export function strategyResults(root, { id = null, now = new Date() } = {}) {
  const books = readStrategyRecords(root).filter((s) => !id || s.id === id)
  if (id && !books.length) throw new Error(`strategy: there is no strategy "${id}"`)
  const ctx = readContext(root, { now })
  const usage = readRecords(root).records.filter((r) => r.kind === 'run_usage')
  return books.map((book) => {
    const mine = ctx.subjects.filter((s) => s.strategies.some((x) => x.id === book.id))
    const ids = new Set(mine.map((s) => s.id))
    const signs = book.signs.map((s) => ({ id: s.id, label: s.label, rung: s.rung, expect: s.expect, happened: occurrences(ctx, book, s) })).map(({ happened, ...s }) => ({ ...s, count: happened.length, about: happened.map((o, i) => o.about ?? `#${i}`) }))
    const rungs = Object.fromEntries(LADDER.map((rung) => [rung, new Set(signs.filter((s) => s.rung === rung).flatMap((s) => s.about)).size]))
    const tasks = usage.filter((u) => ids.has(u.app_id))
    const looks = ctx.runs.filter((r) => (r.labels ?? []).some((l) => l.strategy === book.id))
    const found = new Set(ctx.contacts.filter((c) => (c.found_under ? c.found_under.id === book.id : (c.apps ?? []).some((a) => ids.has(a)))).map((c) => c.id))
    const mineRuns = readRuns(root, { strategy: book.id })
    const ownerRuns = readRuns(root, { source: 'owner' })
    return {
      id: book.id, title: book.title, version: book.version, status: book.status,
      signs: signs.map(({ about, ...s }) => s), rungs, jobs: mine.length, people: found.size,
      shared_jobs: mine.filter((s) => s.strategies.length > 1).length,
      model_tokens: tasks.length ? tasks.reduce((n, u) => n + (u.input_tokens ?? 0) + (u.output_tokens ?? 0), 0) : null,
      failed_runs: tasks.filter((u) => u.outcome !== 'ok').length + looks.filter((r) => (r.reads ?? []).length > 0 && r.reads.every((x) => ['failed', 'missing'].includes(x.status))).length,
      runs: summariseRuns(mineRuns),
      owner_runs: summariseRuns(ownerRuns),
      all_runs: summariseRuns([...mineRuns, ...ownerRuns]),
    }
  })
}

/** The whole search, with each job counted once however many strategies touched it. */
export function strategyTotals(root) {
  const ctx = readContext(root)
  return { jobs: ctx.subjects.filter((s) => s.strategies.length).length }
}
