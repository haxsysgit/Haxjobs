// Plan 033 check-new-jobs: the host's queue for automatic checks after a watch look. It starts one Check it session
// per queued find, never more than CHECK_CONCURRENCY at once, records what the chain decided when a session ends,
// and carries on with the queue. The planning and the state file live in hj/lib/checks.mjs; everything the host
// needs (session creation, the check brief, the completion probe) is passed in so the queue can be tested alone.
import { randomUUID } from 'node:crypto'
import { jobDetail } from '../../../../hj/lib/jobs.mjs'
import {
  activeCheckItems, finishCheck, markCheckRunning, CHECK_CONCURRENCY,
} from '../../../../hj/lib/checks.mjs'

/** What the chain decided for one role, from the role read the jobs place draws. Null while nothing was written. */
export function checkOutcomeOf(root, appId, now = new Date()) {
  let detail
  try { detail = jobDetail(root, appId, { now }) } catch { return null }
  if (!detail || typeof detail !== 'object') return null
  if (detail.verdict === 'APPLY') return { verdict: 'APPLY', outcome: 'worth applying' }
  if (detail.verdict === 'MAYBE') return { verdict: 'MAYBE', outcome: 'worth a look' }
  if (detail.verdict === 'SKIP') return { verdict: 'SKIP', outcome: 'not for you' }
  if (detail.ended || detail.tab === 'aside') return { verdict: detail.verdict ?? 'SKIP', outcome: 'not for you' }
  if (detail.assess?.verdict === 'fail' || detail.assess?.stopped_at) return { verdict: null, outcome: 'not for you' }
  if (detail.stage && detail.stage !== 'found') return { verdict: null, outcome: 'checked' }
  return null
}

/**
 * The check queue. `planCheck(appId)` returns the Check it brief (`{ title, prompt }`); `trackPreset(track)` returns
 * the preset id for a track agent or null; `create({ title, agentPreset })` starts a session and returns
 * `{ sessionId, agent }` with `agent.followup(message)`; `probe({ sessionId, item, lookId, agent, startedAt })`
 * answers `{ done, failed?, reason? }`. The runner never throws out of `kick`.
 */
export function createCheckRunner({
  root, create, planCheck, trackPreset = null, probe = null, outcomeOf = null, afterCheck = null,
  now = () => new Date(), setTimer = setInterval, clearTimer = clearInterval, everyMs = 4000,
  maxRunningMs = 20 * 60 * 1000, log = (message, error) => { try { console.warn(message, error?.message ?? error ?? '') } catch { /* no logger */ } },
} = {}) {
  const live = new Map()
  let timer = null
  let disposed = false
  let tail = Promise.resolve()
  const clock = () => { const value = now(); return value instanceof Date ? value : new Date(value) }
  const readOutcome = (appId) => (typeof outcomeOf === 'function' ? outcomeOf(root, appId, clock()) : checkOutcomeOf(root, appId, clock()))

  async function startItem({ lookId, item }) {
    const plan = await planCheck(item.app_id)
    if (!plan || typeof plan.prompt !== 'string' || !plan.prompt.trim()) throw new Error('no check brief was given')
    const title = plan.title || `Checking ${[item.company, item.role].filter(Boolean).join(', ') || item.app_id}`
    let preset = null
    if (item.track && typeof trackPreset === 'function') {
      try { preset = await trackPreset(item.track) } catch (error) { log('hj-data: could not prepare a track check preset', error) }
    }
    if (typeof create !== 'function') throw new Error('this profile cannot start Hax in the background')
    const made = await create({ title, ...(preset ? { agentPreset: preset } : {}) })
    if (!made?.sessionId || !made?.agent) throw new Error('the check session did not start')
    made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: plan.prompt }], source: { kind: 'user' } })
    markCheckRunning(root, { lookId, appId: item.app_id, sessionId: made.sessionId, now: clock() })
    live.set(made.sessionId, { agent: made.agent, lookId, appId: item.app_id, startedMs: clock().getTime() })
    if (typeof made.agent.whenIdle === 'function') {
      Promise.resolve(made.agent.whenIdle()).then(() => {
        if (disposed) return
        const later = setTimeout(() => { kick().catch((error) => log('hj-data: the check queue tick failed', error)) }, 0)
        later?.unref?.()
      }).catch(() => {})
    }
    return made.sessionId
  }

  async function tick() {
    if (disposed) return { started: 0, finished: 0 }
    let started = 0
    let finished = 0
    const entries = activeCheckItems(root)
    const running = entries.filter((e) => e.item.state === 'running')
    for (const entry of running) {
      const { lookId, item } = entry
      const liveEntry = live.get(item.sessionId)
      const parsedStart = Date.parse(item.started_at ?? '')
      const startedMs = liveEntry?.startedMs ?? (Number.isFinite(parsedStart) ? parsedStart : clock().getTime())
      let result
      if (Number.isFinite(startedMs) && clock().getTime() - startedMs > maxRunningMs) {
        result = { done: true, failed: true, reason: 'the check took too long' }
      } else if (typeof probe === 'function') {
        try { result = await probe({ sessionId: item.sessionId, item, lookId, agent: liveEntry?.agent ?? null, startedAt: startedMs }) } catch (error) { log('hj-data: the check probe failed', error); result = { done: false } }
      } else {
        result = { done: false }
      }
      if (!result?.done) continue
      const outcome = readOutcome(item.app_id)
      if (outcome) {
        finishCheck(root, { lookId, appId: item.app_id, verdict: outcome.verdict ?? null, outcome: outcome.outcome, reason: null, now: clock() })
      } else {
        finishCheck(root, { lookId, appId: item.app_id, outcome: 'could not be checked', reason: result.reason || 'the check ended without a record', now: clock() })
      }
      if (item.sessionId) live.delete(item.sessionId)
      finished += 1
      // Plan 037 Block 3: once a role has been checked, route it to its track (ledger + strategy path). For an APPLY or
      // MAYBE verdict the host's afterCheck can start the track agent on preparation; SKIP roles are only routed.
      if (typeof afterCheck === 'function') {
        try { await afterCheck({ appId: item.app_id, lookId, verdict: outcome?.verdict ?? null, outcome: outcome?.outcome ?? null }) } catch (error) { log('hj-data: after-check routing failed', error) }
      }
    }
    const after = activeCheckItems(root)
    const stillRunning = after.filter((e) => e.item.state === 'running').length
    const queued = after.filter((e) => e.item.state === 'queued')
    let slots = Math.max(0, CHECK_CONCURRENCY - stillRunning)
    for (const entry of queued) {
      if (slots <= 0) break
      try {
        await startItem(entry)
        slots -= 1
        started += 1
      } catch (error) {
        finishCheck(root, { lookId: entry.lookId, appId: entry.item.app_id, outcome: 'could not be checked', reason: String(error?.message ?? error).slice(0, 160), now: clock() })
        finished += 1
      }
    }
    return { started, finished }
  }

  /** Run one pass over the queue; passes are serialized so two starts never race. */
  const kick = () => {
    if (disposed) return Promise.resolve({ started: 0, finished: 0 })
    const run = tail.catch(() => {}).then(() => tick())
    tail = run.catch(() => {})
    return run
  }

  /** Start the gentle fallback timer (the turn/end event also calls kick). */
  const start = () => {
    if (disposed || timer) return
    timer = setTimer(() => { kick().catch((error) => log('hj-data: the check queue tick failed', error)) }, everyMs)
    timer?.unref?.()
    kick().catch((error) => log('hj-data: the check queue start failed', error))
  }

  const dispose = () => {
    disposed = true
    if (timer) { try { clearTimer(timer) } catch { /* already gone */ } timer = null }
    live.clear()
  }

  return { kick, start, dispose, tick, noteTurnEnd: () => kick(), get live() { return live } }
}
