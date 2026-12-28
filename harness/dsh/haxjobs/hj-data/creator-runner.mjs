// Plan 053b: the host's small queue between Hax and Creator Hax. Hax routes a typed job; this starts one Creator Hax
// session for a requested job, then wakes Hax when the builder has a tested card or a refusal to report. It never builds,
// approves or writes a job itself; the builder's own tools do that. Tests inject create, tell and the clock.
import { randomUUID } from 'node:crypto'
import { homeFor } from '../../../../hj/lib/root.mjs'
import { CREATOR_PRESET, creatorPresent } from '../../../../hj/lib/creator-mode.mjs'
import { openRouter } from '../../../../hj/lib/agentjobs.mjs'

export function createCreatorRunner({
  root, appHome = homeFor(root), person, create, tell = null, ensurePreset = null,
  now = () => new Date(), setTimer = setInterval, clearTimer = clearInterval, everyMs = 3000,
  maxRunningMs = 15 * 60 * 1000,
  log = (message, error) => { try { console.warn(message, error?.message ?? error ?? '') } catch { /* no logger */ } },
} = {}) {
  let disposed = false, timer = null, busy = null
  let live = null
  const attempted = new Set()
  const notified = new Map()
  const clock = () => { const value = now(); return value instanceof Date ? value : new Date(value) }
  const host = { actor: 'hax', person }
  const router = () => openRouter({ appHome, now: () => clock() })
  const readJobs = () => {
    try { return router().list(host, {}) } catch (error) { log('hj-data: could not read the creator queue', error); return [] }
  }
  const wake = async (job) => {
    const status = job.status
    const text = status === 'tested'
      ? `Creator Hax has tested extension job ${job.id} for this person. Read it with creator_jobs, then call creator_present to put its plain card on Needs you and tell the person in plain words what was noticed, what would change and how it was checked. Do not approve it yourself.`
      : status === 'returned'
        ? `Creator Hax returned extension job ${job.id} to you: ${job.returned?.reason ?? 'another shape may fit'}. Read it with creator_jobs and tell the person plainly what happened; do not make them choose a shape or a tool.`
        : `Creator Hax could not build extension job ${job.id}: ${job.reason ?? job.failure ?? 'the build did not complete'}. Read it with creator_jobs and tell the person plainly what happened.`
    let said = false
    if (typeof tell === 'function') {
      try { said = await tell(text) } catch (error) { log('hj-data: could not wake Hax for a creator job', error) }
    }
    // Hax is the presenter. If its chat cannot be woken, still put the tested card where the person can decide it.
    if (status === 'tested' && !said) {
      try { creatorPresent(root, person, { id: job.id, now: clock(), appHome }) } catch (error) { log('hj-data: could not present a tested creator job without Hax', error) }
    }
    notified.set(job.id, status)
  }
  async function startJob(job) {
    attempted.add(job.id)
    let presetId = CREATOR_PRESET
    try { if (typeof ensurePreset === 'function') presetId = (await ensurePreset()) || CREATOR_PRESET } catch (error) { log('hj-data: could not prepare the Creator Hax preset', error) }
    const made = await create({ title: 'Creator Hax', agentPreset: presetId })
    if (!made?.sessionId || !made?.agent) throw new Error('the Creator Hax session did not start')
    const prompt = `A job is waiting for you in Creator Hax. Read it with creator_jobs (id: ${job.id}); accept and start it, build the smallest extension for its shape, test it, then finish it with a plain card and its draft. If the shape does not fit, return it with the shapes that do; if the build or test fails, fail it with a plain reason. Do not approve, activate or write the person's search record.`
    made.agent.followup({ role: 'user', id: randomUUID(), content: [{ type: 'text', text: prompt }], source: { kind: 'user' } })
    live = { sessionId: made.sessionId, jobId: job.id, startedMs: clock().getTime(), agent: made.agent }
    if (typeof made.agent.whenIdle === 'function') {
      Promise.resolve(made.agent.whenIdle()).then(() => {
        if (disposed) return
        if (live?.sessionId === made.sessionId) live = null
        const later = setTimeout(() => { kick().catch((error) => log('hj-data: the creator queue tick failed', error)) }, 0)
        later?.unref?.()
      }).catch(() => {})
    }
    return made.sessionId
  }
  async function tick() {
    if (disposed) return { started: 0, woken: 0 }
    let started = 0, woken = 0
    const jobs = readJobs()
    for (const job of jobs) {
      if (['tested', 'returned', 'failed'].includes(job.status) && notified.get(job.id) !== job.status) {
        await wake(job)
        woken += 1
      }
    }
    if (live && clock().getTime() - live.startedMs > maxRunningMs) {
      try { live.agent?.cancel?.() } catch { /* best effort */ }
      live = null
    }
    if (!live) {
      const waiting = jobs.find((job) => job.status === 'requested' && !attempted.has(job.id))
      if (waiting) {
        try { await startJob(waiting); started += 1 } catch (error) { log('hj-data: could not start Creator Hax for a requested job', error) }
      }
    }
    return { started, woken }
  }
  const kick = () => {
    if (disposed) return Promise.resolve({ started: 0, woken: 0 })
    if (busy) return busy
    busy = tick().finally(() => { busy = null })
    return busy
  }
  return {
    kick,
    start() {
      if (timer || disposed) return
      kick().catch((error) => log('hj-data: the creator queue tick failed', error))
      timer = setTimer(() => { kick().catch((error) => log('hj-data: the creator queue tick failed', error)) }, everyMs)
      timer?.unref?.()
    },
    dispose() {
      disposed = true
      if (timer) clearTimer(timer)
      timer = null
      live = null
    },
    get live() { return live ? { sessionId: live.sessionId, jobId: live.jobId } : null },
  }
}
