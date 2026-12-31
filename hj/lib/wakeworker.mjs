// Plan 042 S9: one bounded tick of the saved wake queue. It catches up missed watch slots as one coalesced wake,
// claims one due wake, runs its handler, and records the outcome. It never submits, sends or signs in. The handler is
// injected, so tests use a fake watch; the CLI supplies the real watch command.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { readUserSettings } from './user-settings.mjs'
import { coalesceMissed, claimNextWake, completeWake, enqueueWake, failWake, readQueue } from './wakequeue.mjs'
import { readApprovals } from './approvals.mjs'
import { dueContacts } from './contact.mjs'
import { addRecord } from './teamrecord.mjs'
import { abilityOf } from './ladder.mjs'
import { atSpendingCeiling, dueSteps, oddLooks } from './strategyclock.mjs'
import { lookBacksDue } from './strategyreview.mjs'
import { zoneFor } from './place.mjs'
import { prepareDueStepRun } from './strategyrun.mjs'

export const WORKER_STATE_FILE = 'campaign/team/wake-worker.json'
export const WORKER_STATE_SCHEMA = 'hax.wakeworker/1'
export const DEFAULT_LOOKBACK_HOURS = 36
/** How long a failed look waits before each new try. After the last one it gives up until the next look. */
export const LOOK_RETRY_MS = Object.freeze([2, 10, 60].map((minutes) => minutes * 60_000))

const stateFile = (root) => join(paths(root).root, ...WORKER_STATE_FILE.split('/'))
const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const partsOf = (d, zone) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d).map((p) => [p.type, p.value]))

export function readWorkerState(root) {
  const file = stateFile(root)
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    return { schema: WORKER_STATE_SCHEMA, last_due: typeof doc?.last_due === 'string' ? doc.last_due : null, last_at: typeof doc?.last_at === 'string' ? doc.last_at : null, last_ok: typeof doc?.last_ok === 'boolean' ? doc.last_ok : null, last_error: typeof doc?.last_error === 'string' ? doc.last_error.slice(0, 300) : null, runs: Number.isInteger(doc?.runs) && doc.runs >= 0 ? doc.runs : 0 }
  } catch { return { schema: WORKER_STATE_SCHEMA, last_due: null, last_at: null, last_ok: null, last_error: null, runs: 0 } }
}
export function writeWorkerState(root, next) {
  const file = stateFile(root); mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => { const tmp = `${file}.${process.pid}.tmp`; writeFileSync(tmp, JSON.stringify({ schema: WORKER_STATE_SCHEMA, ...next }, null, 2) + '\n'); renameSync(tmp, file) })
}

/** Watch slots (as UTC times) since last_due up to now, in the person's hours. A first run looks back a short window. */
export function dueWatchSlots(now = new Date(), lastDue = null, hours = [8, 20], lookbackHours = DEFAULT_LOOKBACK_HOURS, zone = 'UTC') {
  const nowDate = now instanceof Date ? now : new Date(now)
  const nowMs = nowDate.getTime()
  const lastMs = lastDue ? Date.parse(lastDue) : NaN
  const wanted = new Set((Array.isArray(hours) ? hours : [8, 20]).map(Number).filter((h) => Number.isInteger(h) && h >= 0 && h <= 23))
  const from = Number.isFinite(lastMs) ? lastMs + 60_000 : nowMs - lookbackHours * 3600_000
  const out = []
  for (let t = Math.ceil(from / 60_000) * 60_000; t <= nowMs; t += 60_000) {
    const p = partsOf(new Date(t), zone)
    if (!wanted.has(Number(p.hour)) || Number(p.minute) !== 0) continue
    const isoTime = iso(new Date(t))
    if (!Number.isFinite(lastMs) || t > lastMs) out.push(isoTime)
  }
  const uniq = [...new Set(out)].sort()
  if (!Number.isFinite(lastMs) && uniq.length > 1) return [uniq.at(-1)]
  return uniq
}

/** Put due watch slots on the queue as one wake (coalesced when more than one was missed). Returns what was queued. */
export function enqueueDueWatch(root, { now = new Date(), user = null, last_due = null } = {}) {
  const settings = user ?? readUserSettings(root)
  if (settings?.watch?.schedule === false) return { enqueued: false, reason: 'watch schedule is off' }
  const hours = Array.isArray(settings?.watch?.hours) ? settings.watch.hours : [8, 20]
  const last = last_due ?? readWorkerState(root).last_due
  const slots = dueWatchSlots(now, last, hours, DEFAULT_LOOKBACK_HOURS, zoneFor(root))
  if (!slots.length) return { enqueued: false, reason: 'no watch slot is due' }
  const out = coalesceMissed(root, { now: now instanceof Date ? now : new Date(now), kind: 'schedule', slots })
  return { enqueued: true, duplicate: out.duplicate === true, entry: out.entry, slots, coalesced: out.entry?.coalesced === true }
}

export const CHORE_KINDS = Object.freeze(['followup', 'approval_expiry', 'strategy_step'])
const EXPIRY_WARNING_MS = 24 * 3600_000
const clockText = (value, zone) => new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', weekday: 'long', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(value))

/** Queue what else has come due: today's follow-ups once a day, and each waiting yes that runs out within a day. */
export function enqueueDueChores(root, { now = new Date() } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const queued = []
  const add = (kind, key, payload) => {
    const out = enqueueWake(root, { kind, due_at: iso(at), idempotency_key: key, payload }, { now: at })
    if (!out.duplicate) queued.push(out.entry)
  }
  try {
    const due = dueContacts(root, { now: at })
    if (due.length) add('followup', `followup:${iso(at).slice(0, 10)}`, { count: due.length })
  } catch { /* no people recorded, or a file the contact tools report themselves */ }
  try {
    for (const request of readApprovals(root, { now: at }).pending) {
      const left = Date.parse(request.expires_at) - at.getTime()
      if (left > 0 && left <= EXPIRY_WARNING_MS) add('approval_expiry', `approval_expiry:${request.id}`, { summary: String(request.summary).slice(0, 200), expires_at: request.expires_at })
    }
  } catch { /* a closed approvals record is already shown on its own screen */ }
  // Plan 048: strategy steps. One that ran, or gave up, under a key is never queued under it again. Waking Hax costs
  // model use, so at the spending ceiling those steps wait; a look costs none.
  try { enqueueStrategySteps(root, at, add) } catch (error) { console.warn('wake worker: strategy steps could not be read', error?.message ?? error) }
  return queued
}

function enqueueStrategySteps(root, at, add) {
  const steps = dueSteps(root, { now: at })
  const odd = oddLooks(root, { now: at })
  const looks = lookBacksDue(root, { now: at })
  if (!steps.length && !odd.length && !looks.length) return
  const seen = new Set(readQueue(root).map((entry) => entry.idempotency_key))
  const wait = atSpendingCeiling(root, at)
  for (const d of steps) {
    if (seen.has(d.key) || (wait && d.kind === 'strategy_step')) continue
    let run = null
    if (d.kind === 'strategy_step' || d.kind === 'strategy_look') {
      // Plan 058: the run is created and its requirements checked before anything wakes. A blocked step is recorded
      // and wakes nobody; a ready one wakes the agent with its run id.
      const prepared = prepareDueStepRun(root, d, { now: at })
      if (!prepared || prepared.skip || prepared.blocked) continue
      run = prepared.run
    }
    add(d.kind, d.key, { ...d.labels[0], slot: d.due_at, summary: `${d.about_name ? `${d.about_name}: ` : ''}${d.label} (${d.title})`.slice(0, 280), ...(d.about ? { about: d.about } : {}), ...(d.app_id ? { app_id: d.app_id } : {}), ...(run ? { run: run.id } : {}) })
  }
  if (!wait) for (const o of odd) if (!seen.has(o.key)) add('strategy_step', o.key, { strategy: o.strategy, version: o.labels[0].version, about_look: true, summary: o.text.slice(0, 280) })
  if (!wait) for (const look of looks) {
    const key = `lookback:${look.id}:${look.trigger}`
    if (!seen.has(key)) add('strategy_step', key, { strategy: look.id, version: look.version, look_back: true, summary: `Time to look back at "${look.title}".`.slice(0, 280) })
  }
}

/** The note a chore leaves on the shared record, where Hax and the person both read it. No model is used. */
function choreNote(wake, zone) {
  if (wake.kind === 'followup') {
    const n = Number(wake.payload?.count) || 1
    return `${n === 1 ? 'One follow-up is' : `${n} follow-ups are`} due with people you are in touch with.`
  }
  if (wake.kind === 'strategy_step') return wake.payload?.step ? `Now due: ${wake.payload.summary}` : String(wake.payload?.summary)
  return `Waiting for your yes, and it runs out on ${clockText(wake.payload?.expires_at, zone)}: ${wake.payload?.summary ?? 'an approval'}`
}

/** Marks a due step, so the app can tell it from Hax's other notes and wake Hax for it. */
const dueData = ({ kind, payload }) => (kind !== 'strategy_step' ? {} : { data: { due: payload?.step ? 'step' : payload?.look_back ? 'look_back' : 'look', strategy: payload.strategy, ...(payload.run ? { run: payload.run } : {}), ...(payload.step ? { step: payload.step, ...(abilityOf(payload.ability)?.skill ? { skill: abilityOf(payload.ability).skill } : {}) } : {}) } })

/** Queue and do the due chores. Each one is a note that wakes Hax; nothing is sent. Returns how many were done. */
export function runDueChores(root, { now = new Date(), owner = 'worker' } = {}) {
  const at = now instanceof Date ? now : new Date(now)
  enqueueDueChores(root, { now: at })
  let done = 0
  for (let i = 0; i < 20; i += 1) {
    let wake
    try { wake = claimNextWake(root, { now: at, owner, kinds: [...CHORE_KINDS], leaseMs: 60_000 }) } catch (error) {
      if (error?.code === 'wake_queue_busy') break
      throw error
    }
    if (!wake) break
    try {
      addRecord(root, { kind: 'note', by: 'hax', text: choreNote(wake, zoneFor(root)).slice(0, 400), ...dueData(wake), ...(wake.payload?.app_id ? { about: wake.payload.app_id } : {}) }, { now: at })
      completeWake(root, { id: wake.id, state: 'done', result: { ok: true }, now: at })
      done += 1
    } catch (error) {
      failWake(root, { id: wake.id, error: String(error?.message ?? error).slice(0, 240), now: at })
    }
  }
  return done
}

/** Record a failed look: it goes back on the queue to be tried later, until the tries run out. */
export function failLook(root, wake, { error, now = new Date() } = {}) {
  const retryAfterMs = LOOK_RETRY_MS[Math.min(wake.attempts, LOOK_RETRY_MS.length) - 1] ?? 0
  const out = failWake(root, { id: wake.id, error, now, maxAttempts: LOOK_RETRY_MS.length + 1, retryAfterMs })
  if (wake.attempts > LOOK_RETRY_MS.length) {
    const what = wake.payload?.summary ? `${wake.payload.summary}: ` : ''
    try { addRecord(root, { kind: 'note', by: 'hax', text: `${what}the look failed ${wake.attempts} times and has stopped until its next time. ${error}`.slice(0, 400) }, { now }) } catch { /* the queue still holds the failure */ }
  }
  return out
}

/**
 * One tick: queue missed watch slots (when asked), claim one due wake, run its handler, record the result.
 * `handlers` maps wake kind to an async function; `runWatch` is the default for schedule wakes. No work means
 * `{ claimed: null }`. A live lease elsewhere returns `{ busy: true }` rather than waiting.
 */
export async function tickWakeWorker(root, {
  now = new Date(),
  handlers = {},
  runWatch = null,
  enqueueSchedule = true,
  user = null,
  leaseMs = 120_000,
  owner = 'worker',
  maxAttempts = 3,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  if (enqueueSchedule) {
    try { enqueueDueWatch(root, { now: at, user }) } catch (error) { /* a bad settings file must not stop other wakes */ }
    try { runDueChores(root, { now: at, owner }) } catch (error) { /* a chore that cannot run must not stop the look */ }
  }
  let wake
  try { wake = claimNextWake(root, { now: at, owner, leaseMs }) } catch (error) {
    if (error?.code === 'wake_queue_busy') return { at: iso(at), claimed: null, busy: true, error: String(error.message ?? error) }
    throw error
  }
  if (!wake) return { at: iso(at), claimed: null, busy: false }
  const handler = handlers[wake.kind] ?? (wake.kind === 'schedule' ? runWatch : null)
  if (typeof handler !== 'function') {
    completeWake(root, { id: wake.id, state: 'skipped', error: `no handler for ${wake.kind} wakes`, now: at })
    return { at: iso(at), claimed: wake, state: 'skipped', result: null }
  }
  try {
    const result = await handler(wake)
    completeWake(root, { id: wake.id, state: 'done', result: result && typeof result === 'object' ? result : { ok: true }, now: at })
    const state = readWorkerState(root)
    const slots = Array.isArray(wake.payload?.missed_due) ? wake.payload.missed_due.map(String).filter((s) => Number.isFinite(Date.parse(s))) : []
    const doneDue = slots.length ? slots.sort().at(-1) : (Number.isFinite(Date.parse(wake.due_at)) ? wake.due_at : state.last_due)
    writeWorkerState(root, { ...state, last_due: wake.kind === 'schedule' ? doneDue : state.last_due, last_at: iso(at), last_ok: true, last_error: null, runs: state.runs + 1 })
    return { at: iso(at), claimed: wake, state: 'done', result: result ?? null }
  } catch (error) {
    const message = String(error?.message ?? error).slice(0, 240)
    const out = ['schedule', 'strategy_look'].includes(wake.kind) ? failLook(root, wake, { error: message, now: at }) : failWake(root, { id: wake.id, error: message, now: at, maxAttempts })
    const state = readWorkerState(root)
    writeWorkerState(root, { ...state, last_at: iso(at), last_ok: false, last_error: message, runs: state.runs + 1 })
    return { at: iso(at), claimed: wake, state: 'failed', error: message, retry: out?.state === 'pending' || out?.entry?.state === 'pending' }
  }
}

/** A small loop for the background worker process; tests inject timers. Never starts by itself. */
export function startWakeWorkerLoop(root, { intervalMs = 60_000, tick = tickWakeWorker, setTimer = setInterval, clearTimer = clearInterval, log = () => {}, onTick = null, unref = true, ...options } = {}) {
  let stopped = false
  const run = async () => {
    if (stopped) return
    try { const out = await tick(root, { ...options, now: options.now ? options.now() : new Date() }); if (onTick) onTick(out) } catch (error) { log('wake worker tick failed', error) }
  }
  const timer = setTimer(() => { run() }, intervalMs)
  if (unref) timer?.unref?.()
  run()
  return () => { stopped = true; try { clearTimer(timer) } catch { /* timer already gone */ } }
}
