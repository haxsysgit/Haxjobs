// Plan 059 slice 3E: pure shaping for live work on the artifact shelf and in the detail sheet. No React, no fetch and
// no colours. The run is a real DSH session: the host resolves its state and the window stops, retries and opens it
// through the existing real run functions. Nothing here invents a running state or a control the props cannot call.
import { liveNeedsShelf } from '../artifact-format.js'

export const LIVE_KIND = 'live'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const list = (value) => (Array.isArray(value) ? value : [])

const RUNNING_WORDS = new Set(['running', 'working', 'active', 'in_progress', 'in-progress', 'started'])
const DONE_STEP = new Set(['done', 'completed', 'complete', 'passed', 'ok', 'success', 'succeeded'])
const FAILED_STEP = new Set(['failed', 'failure', 'error', 'errored', 'blocked', 'stopped'])

/** The real session id a live record points at: run_id, live.sessionId or its run link. Never an invented one. */
export function liveRunId(artifact) {
  const direct = clean(artifact?.run_id)
  if (direct) return direct
  const live = isObject(artifact?.live) ? artifact.live : {}
  const fromLive = clean(live.sessionId ?? live.session_id ?? live.id)
  if (fromLive) return fromLive
  const link = list(artifact?.links).find((entry) => entry && entry.kind === 'run' && clean(entry.id))
  if (link) return clean(link.id)
  const own = clean(artifact?.id)
  return own.startsWith('live:') ? own.slice('live:'.length) : ''
}

/** The real run state word the host resolved, from the live block only (artifact.state is the record lifecycle). */
export function liveRawState(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : {}
  return clean(live.state ?? live.status ?? '').toLowerCase()
}

/** True while the run is running: the real boolean wins, else the resolved state word when no boolean was sent. */
export function liveRunning(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : null
  if (typeof live?.running === 'boolean') return live.running
  return RUNNING_WORDS.has(liveRawState(artifact))
}

/** True when the host marked a stopped or unfinished run as needing a look. */
export function liveAttention(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : null
  return live?.attention === true
}

/** The real trigger the host recorded: asked, or decision when the run needs a look. */
export function liveTrigger(artifact) {
  return artifact?.trigger === 'decision' ? 'decision' : 'asked'
}

/** Whether a live record belongs on the shelf and in the sheet: running, or a decision that needs attention. */
export function liveOnShelf(artifact) {
  return liveNeedsShelf(artifact)
}

/**
 * The real state the card and the sheet show: running, waiting, a stopped run that needs a look, or ended. The host
 * sends state running, waiting, stopped, done or unknown; done and a plain unknown count as ended, never as a ghost.
 */
export function liveStateKey(artifact) {
  const raw = liveRawState(artifact)
  const running = liveRunning(artifact)
  if (raw === 'waiting') return 'waiting'
  if (running) return 'running'
  if (liveAttention(artifact) || raw === 'stopped') return 'stopped'
  return 'ended'
}

const stepStateOf = (raw) => {
  const word = clean(raw).toLowerCase()
  if (DONE_STEP.has(word)) return 'done'
  if (RUNNING_WORDS.has(word)) return 'running'
  if (FAILED_STEP.has(word)) return 'failed'
  return 'todo'
}

/** The real steps the host resolved, when it sent any. No step is made up. */
export function liveSteps(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : {}
  return list(live.steps).map((step, index) => {
    if (typeof step === 'string') {
      const label = clean(step)
      return label ? { key: `step-${index}`, label, state: 'todo' } : null
    }
    if (!isObject(step)) return null
    const label = clean(step.label ?? step.text ?? step.title ?? step.name ?? step.step ?? '')
    if (!label) return null
    return { key: clean(step.id) || `step-${index}`, label, state: stepStateOf(step.status ?? step.state ?? step.result ?? '') }
  }).filter(Boolean).slice(0, 12)
}

/** The current or latest step line the host resolved, when it sent one. */
export function liveCurrent(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : {}
  return clean(live.current ?? '')
}

/** The real kind, state, title and words the shelf card and the sheet header show for a live run. */
export function liveView(artifact) {
  const live = isObject(artifact?.live) ? artifact.live : {}
  const running = liveRunning(artifact)
  const attention = liveAttention(artifact)
  const stateKey = liveStateKey(artifact)
  const trigger = liveTrigger(artifact)
  const title = clean(live.title) || clean(artifact?.title) || 'Live work'
  const runId = liveRunId(artifact)
  const steps = liveSteps(artifact)
  const current = liveCurrent(artifact)
  const statusLabel = stateKey === 'running' ? 'Running'
    : stateKey === 'waiting' ? 'Waiting for you'
      : stateKey === 'stopped' ? 'Stopped needing a look' : 'Ended'
  const line = stateKey === 'waiting' ? 'This run is waiting for you.'
    : stateKey === 'running' ? 'This run is still going.'
      : stateKey === 'stopped' ? 'This run stopped before it finished.'
        : 'This run has ended.'
  const canRetry = Boolean(runId) && !running && trigger === 'decision' && attention
  const meta = running ? 'Open to see where it is, or stop it.'
    : canRetry ? 'Open to see what happened, or retry it.'
      : 'Open in Under the desk to see it.'
  return {
    title,
    runId,
    running,
    trigger,
    attention,
    stateKey,
    rawState: liveRawState(artifact),
    statusLabel,
    tone: stateKey === 'running' ? 'on' : stateKey === 'ended' ? 'off' : 'yours',
    statusState: stateKey === 'running' ? 'running' : stateKey === 'ended' ? 'done' : 'pending',
    line,
    meta,
    steps,
    current,
    canStop: Boolean(runId) && running,
    canRetry,
    canOpen: Boolean(runId),
  }
}

/**
 * Which real controls the sheet may draw for this record and these injected props. Stop and Retry are drawn only
 * when the run function passed down can really be called; Open needs a real run id for Under the desk.
 */
export function liveControls(artifact, { runStop = null, runResume = null } = {}) {
  const view = liveView(artifact)
  const callable = (fn) => typeof fn === 'function'
  return {
    canStop: view.canStop && callable(runStop),
    canRetry: view.canRetry && callable(runResume),
    canOpen: view.canOpen,
  }
}

export default {
  LIVE_KIND, liveAttention, liveControls, liveCurrent, liveOnShelf, liveRawState, liveRunId, liveRunning, liveStateKey,
  liveSteps, liveTrigger, liveView,
}
