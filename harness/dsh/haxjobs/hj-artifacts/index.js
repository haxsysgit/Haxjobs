// hj-artifacts: HaxJobs' artifact records, versions, trigger gate, HaxJobs question tool and read/action route
// (Plan 059 slice 3). One internal host plugin, no UI pixels. Hax chooses what to show through the `artifact` tool
// and asks the person through the `ask` tool; HaxJobs checks the real object, the reason, duplicates and outcomes,
// then stores records in the person's own `artifacts/` folder. The window reads the inline widget area, the HaxJobs
// question widget and host-owned approval artifacts through this route. Domain stores stay authoritative:
// plan actions go through /haxjobs/plan, approvals through /haxjobs/approval.
// Live work is resolved from DSH's root Hax sessions in this workspace; a live record is stored once per run and its
// running state is read fresh. The active watch is synthetic from real settings and the last look, and is never stored.
import { realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import {
  answerQuestion, artifactState, cancelArtifact, cancelQuestion, createQuestionRecord, parseAskRequest,
  presentArtifact, questionResult, restoreArtifact, restoreArtifactVersion, skipQuestion,
} from '@haxsys/hj/lib/artifacts.mjs'

export const name = 'hj-artifacts'
export const inject = ['tools', 'webServer']
export const ROUTE = '/haxjobs/artifacts'
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

/** Why a request is refused, or null when it comes from this server's own page. */
export function guard(request, { port } = {}) {
  const host = (request.headers.get('host') ?? '').toLowerCase()
  const at = host.lastIndexOf(':')
  const hostname = at > 0 ? host.slice(0, at) : host
  const hostPort = at > 0 ? Number(host.slice(at + 1)) : NaN
  if (!LOOPBACK.has(hostname) || hostPort !== Number(port)) return `host "${host}" is not this server`
  const origin = request.headers.get('origin')
  if (origin && origin.toLowerCase() !== `http://${host}`) return `origin "${origin}" is not this server`
  const site = request.headers.get('sec-fetch-site')
  if (site && site !== 'same-origin' && site !== 'none') return `a ${site} request`
  return null
}

function headerGetter(req) {
  return { get: (name) => { const v = req.headers?.[String(name).toLowerCase()]; return Array.isArray(v) ? v[0] ?? null : v ?? null } }
}
function sendNode(res, status, body) {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.setHeader('x-content-type-options', 'nosniff')
  res.end(JSON.stringify(body))
}
function readBody(req, max) {
  return new Promise((resolve, reject) => {
    let size = 0
    const chunks = []
    req.on('data', (chunk) => {
      size += chunk.length
      if (size > max) { reject(Object.assign(new Error('the body is too large'), { status: 413 })); req.destroy?.(); return }
      chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

const clockOf = (now) => (typeof now === 'function' ? now() : now instanceof Date ? now : new Date(now ?? Date.now()))
const cleanText = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

const askRefused = (code, reason) => ({ ok: false, refused: true, code, reason, message: `No question was shown: ${reason}` })
const abortError = (message = 'the question was stopped before the person answered') => {
  const error = new Error(message)
  error.name = 'AbortError'
  return error
}

/**
 * In-memory waits for open question records. One `ask` tool call registers a wait on its record; the route resolves
 * it when the last question in that record is answered, skipped or cancelled. There is no timeout and no
 * auto-continue. A server restart leaves the record open and the wait gone, which is why reads carry `waiting`.
 */
export function createQuestionWaiters() {
  const byRecord = new Map()
  const detach = (recordId, entry) => {
    const set = byRecord.get(recordId)
    if (set) { set.delete(entry); if (!set.size) byRecord.delete(recordId) }
    if (entry.signal && entry.onAbort) entry.signal.removeEventListener('abort', entry.onAbort)
  }
  return {
    wait(recordId, { signal = null } = {}) {
      return new Promise((resolve, reject) => {
        const entry = { resolve, reject, signal, onAbort: null }
        if (signal?.aborted) { reject(abortError()); return }
        if (signal && typeof signal.addEventListener === 'function') {
          entry.onAbort = () => { detach(recordId, entry); reject(abortError()) }
          signal.addEventListener('abort', entry.onAbort, { once: true })
        }
        let set = byRecord.get(recordId)
        if (!set) { set = new Set(); byRecord.set(recordId, set) }
        set.add(entry)
      })
    },
    notify(record) {
      if (!record || record.kind !== 'question' || record.state === 'open') return 0
      const set = byRecord.get(record.id)
      if (!set || !set.size) return 0
      const entries = [...set]
      const result = questionResult(record)
      for (const entry of entries) { detach(record.id, entry); entry.resolve(result) }
      return entries.length
    },
    pending(recordId) { return byRecord.get(recordId)?.size ?? 0 },
    closeAll(error = null) {
      const reason = error ?? abortError('hj-artifacts unloaded while the question was open')
      for (const [recordId, set] of [...byRecord.entries()]) {
        for (const entry of [...set]) { detach(recordId, entry); entry.reject(reason) }
      }
      byRecord.clear()
    },
  }
}

const SHARED_WAITERS = new Map()

/** The waits shared by a tool and route built separately for the same person folder. */
export function questionWaiters(root) {
  const key = String(root ?? '')
  let waiters = SHARED_WAITERS.get(key)
  if (!waiters) { waiters = createQuestionWaiters(); SHARED_WAITERS.set(key, waiters) }
  return waiters
}

function sessionIdOf(exec) {
  const session = exec?.agent?.session
  const raw = session?.header?.id ?? session?.id ?? exec?.session?.id ?? exec?.agent?.id ?? ''
  const id = typeof raw === 'string' ? raw.trim() : ''
  if (!id || id.length > 200 || /[\u0000-\u001f\u007f]/.test(id)) return ''
  return id
}

function callIdOf(exec) {
  const raw = exec?.callId ?? exec?.call_id ?? ''
  const id = typeof raw === 'string' ? raw.trim() : String(raw)
  if (!id || id.length > 200 || /[\u0000-\u001f\u007f]/.test(id)) return ''
  return id
}

// ----- live run resolution -----
// The host reads the same DSH services as hj-data: ctx.get('sessions') for live root Hax sessions and
// ctx.get('sessionQuery') for a finished session that has left the live store. The filter is the same root Hax rule
// as hj-data's isRootHaxSession and homeCandidates (root Hax only, never a subagent, side chat or track agent, and in
// this workspace's folder). The running flag comes from ctx.agents status first, then the session's own live flag and
// the haxjobs.task projection; the last turn's end reason comes from the projection or the session events.

const LIVE_SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/
const SIDE_SESSION = /^side-/

const liveService = (ctx, name) => {
  if (!ctx) return null
  if (typeof ctx.get === 'function') { try { const found = ctx.get(name); if (found) return found } catch { /* not declared */ } }
  try { return ctx[name] ?? null } catch { return null }
}

const sameFolder = (a, b) => {
  if (typeof a !== 'string' || !a || typeof b !== 'string' || !b) return false
  const norm = (p) => { try { return realpathSync(p) } catch { return resolve(p) } }
  return norm(a) === norm(b)
}

const chatTitle = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 200) : '')

function chatTextOf(content) {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.filter((c) => c?.type === 'text' && typeof c.text === 'string').map((c) => c.text).join(' ').trim()
  return ''
}

async function readSessionEvents(session) {
  if (!session || typeof session !== 'object') return []
  try {
    if (typeof session.readEvents === 'function') return await session.readEvents()
    const view = typeof session.readonlyView === 'function' ? session.readonlyView() : null
    if (view && typeof view.readEvents === 'function') return await view.readEvents()
    if (typeof session.snapshotEvents === 'function') return session.snapshotEvents()
  } catch { /* unreadable log: fall back to no events */ }
  return []
}

function taskProjectionOf(projections, session) {
  if (!projections || !session || typeof projections.getProjections !== 'function') return null
  try {
    const snap = projections.getProjections(session, ['haxjobs.task'])
    const task = snap?.values?.['haxjobs.task']
    return task && typeof task === 'object' && !Array.isArray(task) ? task : null
  } catch { return null }
}

/** Fold the run facts from session events: the last turn, whether it is still open, and todo steps when no projection exists. */
export function foldLiveEvents(events = []) {
  let openTurn = false
  let endedReason = null
  let steps = []
  let firstUser = ''
  for (const event of Array.isArray(events) ? events : []) {
    const data = event?.data ?? {}
    if (event?.type === 'turn/start') { openTurn = true; endedReason = null }
    else if (event?.type === 'turn/end') {
      openTurn = false
      endedReason = typeof data.reason?.kind === 'string' ? data.reason.kind : typeof data.reason === 'string' ? data.reason : 'unknown'
    } else if (event?.type === 'todo/write' && Array.isArray(data.todos)) {
      steps = data.todos.map((todo) => ({
        text: typeof todo?.content === 'string' ? todo.content.trim().slice(0, 200) : '',
        status: typeof todo?.status === 'string' ? todo.status : '',
      })).filter((step) => step.text)
    } else if (event?.type === 'user/message' && !firstUser) {
      firstUser = chatTextOf(data.content).replace(/\s+/g, ' ').trim()
    }
  }
  return { openTurn, endedReason, steps, firstUser }
}

/**
 * Build the live resolver for one host. It returns a real run state for a root Hax session in this workspace,
 * including a finished session read through sessionQuery for a decision card, and refuses a subagent, side chat,
 * track agent, other folder or unknown id. When the session service is missing it reports unavailable instead of
 * guessing.
 */
export function createLiveResolver({ ctx = null, root = null, workspace = root, sessions = null, sessionQuery = null, projections = null, sessionTitle = null, agents = null } = {}) {
  const services = {
    sessions: () => sessions ?? liveService(ctx, 'sessions'),
    sessionQuery: () => sessionQuery ?? liveService(ctx, 'sessionQuery'),
    projections: () => projections ?? liveService(ctx, 'sessionProjections'),
    sessionTitle: () => sessionTitle ?? liveService(ctx, 'sessionTitle'),
    agents: () => agents ?? liveService(ctx, 'agents'),
  }
  return async function resolveLiveRun(rawId) {
    const id = typeof rawId === 'string' ? rawId.trim() : ''
    if (!id || !LIVE_SESSION_ID.test(id) || id.includes('..')) return { ok: false, code: 'invalid', reason: 'That is not a run id.' }
    const store = services.sessions()
    if (!store) return { ok: false, code: 'unavailable', reason: 'The run list is not available right now.' }
    let live = null
    try { live = typeof store.get === 'function' ? store.get(id) ?? null : null } catch { live = null }
    let header = live?.header ?? null
    let coldEvents = null
    let cold = false
    if (!live) {
      const query = services.sessionQuery()
      if (!query || typeof query.readSession !== 'function') {
        return { ok: false, code: 'missing', reason: 'There is no live Hax run with that id in this workspace.' }
      }
      let snap = null
      try { snap = await query.readSession(id) } catch { snap = null }
      const coldHeader = snap?.session ?? snap?.header ?? null
      if (!coldHeader || typeof coldHeader !== 'object') {
        return { ok: false, code: 'missing', reason: 'There is no Hax run with that id in this workspace.' }
      }
      header = coldHeader
      coldEvents = Array.isArray(snap?.events) ? snap.events : []
      cold = true
    }
    // Root Hax sessions only, in this workspace's folder, matching hj-data's isRootHaxSession and homeCandidates.
    if (header.origin === 'subagent' || header.origin === 'side' || SIDE_SESSION.test(id)) {
      return { ok: false, code: 'not-hax', reason: 'That chat is not a root Hax run.' }
    }
    if (typeof header.agentPreset === 'string' && header.agentPreset && header.agentPreset !== 'hax') {
      return { ok: false, code: 'not-hax', reason: 'That chat is not a root Hax run.' }
    }
    if (!header.cwd || !sameFolder(header.cwd, workspace)) {
      return { ok: false, code: 'foreign', reason: 'That run belongs to another folder, so it cannot be shown.' }
    }
    let agent = null
    try { agent = services.agents()?.get?.(id) ?? null } catch { agent = null }
    const task = cold ? null : taskProjectionOf(services.projections(), live)
    let serviceTitle = ''
    try { serviceTitle = chatTitle(services.sessionTitle()?.get?.(live)?.title) } catch { serviceTitle = '' }
    // The task projection carries the turn, title and steps when it is available; read the log only when a cold
    // session, a missing projection or a missing title needs it.
    const haveTitle = Boolean(serviceTitle || chatTitle(task?.title) || chatTitle(header.title))
    const needEvents = cold || !task || !haveTitle
    const events = needEvents ? (cold ? coldEvents : await readSessionEvents(live)) : []
    const folded = foldLiveEvents(events)
    const title = serviceTitle || chatTitle(task?.title) || chatTitle(header.title) || chatTitle(folded.firstUser).slice(0, 120) || 'Live work'
    const agentStatus = agent?.status === 'running' ? 'running' : agent?.status === 'idle' ? 'idle' : undefined
    const taskRunning = task?.running === true
    const liveRunning = live?.running === true
    // The live agent's status is the most direct running signal; the session's own flag and the task projection are
    // fallbacks for tests or a host where the agent registry is missing, and an open turn is the last resort.
    const hasRunSignal = typeof live?.running === 'boolean' || task !== null
    const running = !cold && (agentStatus !== undefined
      ? agentStatus === 'running'
      : liveRunning || taskRunning || (!hasRunSignal && folded.openTurn))
    const steps = (Array.isArray(task?.steps)
      ? task.steps.map((step) => ({ text: String(step?.text ?? step?.content ?? '').trim().slice(0, 200), status: String(step?.status ?? '') })).filter((step) => step.text)
      : folded.steps).slice(0, 12)
    const endedReason = running
      ? null
      : typeof task?.ended?.reason === 'string' && task.ended.reason
        ? task.ended.reason
        : task?.ended
          ? 'unknown'
          : folded.endedReason ?? (folded.openTurn ? 'interrupted' : null)
    const ended = endedReason ? { reason: cleanText(endedReason) || 'unknown' } : null
    const attention = !running && (endedReason ? endedReason !== 'completed' : folded.openTurn === true)
    const current = steps.find((step) => step.status === 'in_progress')?.text ?? steps.at(-1)?.text ?? null
    const state = running ? 'running' : attention ? 'stopped' : 'done'
    return {
      ok: true,
      sessionId: id,
      title,
      running,
      state,
      status: state,
      exists: true,
      attention,
      waiting: false,
      current,
      steps,
      ended,
      available: true,
    }
  }
}

function askWords(args, value) {
  if (!value?.ok) return value?.message || `No question was shown: ${value?.reason ?? 'the request was refused'}`
  if (value?.waiting) return value.message || 'The question is in this turn. End the turn and wait for the answer; it will arrive as the next message.'
  const asked = Array.isArray(args?.questions) ? args.questions : null
  const textFor = (answer, index) => {
    if (asked) {
      const found = asked.find((item) => item?.id && item.id === answer.id) ?? asked[index]
      return cleanText(found?.question)
    }
    return index === 0 && typeof args?.question === 'string' ? cleanText(args.question) : ''
  }
  const answers = Array.isArray(value.answers) ? value.answers : []
  const parts = answers.map((answer, index) => {
    const text = textFor(answer, index)
    const lead = text ? `Question "${text}"` : 'A question'
    if (answer.state === 'skipped') return `${lead} was skipped, so no answer was given.`
    if (answer.state === 'cancelled') return `${lead} was cancelled, so no answer was given.`
    const picked = Array.isArray(answer.selected) && answer.selected.length ? `picked "${answer.selected.join(', ')}"` : ''
    const words = typeof answer.words === 'string' && answer.words.trim() ? `own words: "${answer.words.trim()}"` : ''
    const how = [picked, words].filter(Boolean).join('; ')
    return how ? `${lead} was answered: ${how}.` : `${lead} was answered.`
  })
  return parts.length ? parts.join(' ') : 'The person answered, but no answers were recorded.'
}

/**
 * Hax's one HaxJobs question tool. It creates one open question record, shows the HaxJobs question card in the turn and
 * can return at once so Hax ends its turn; the answer then arrives as the next message. No timeout, no fake
 * answer and no auto-continue. The answer, skip or cancel is returned to Hax as plain tool output.
 */
export function askTool({ root, now = () => new Date(), waiters = questionWaiters(root), waitForAnswer = true } = {}) {
  return {
    name: 'ask',
    description: [
      'Ask the person a real question in a HaxJobs question card in this turn. After calling it, make no more tool calls except `wrap_up`, write one short sentence and end your turn; the answer arrives as the next message.',
      'Use it only when the answer is needed to proceed or will materially change the plan, record or next action, and real options exist.',
      'Do not ask when the answer is known or not needed, when it was already asked, or when a card action already asks the same thing.',
      'Pass `questions` with one to three questions, each with two to eight options (a short `label`, optional one-line `description`),',
      'or a single `question` with `options`. Question ids are optional and unique; missing ones become q1, q2 and q3.',
      'The person can pick an option, write their own words, skip or cancel in the card. Do not assume an answer and do not',
      'continue work that depends on it in this turn; it will arrive as the next message. There is no timeout and no auto-continue.',
      'A skipped or cancelled question has no answer: proceed with what you have, never invent an answer, and do not re-ask it.',
      'The question stays in the turn as a persisted card after it is answered, skipped or cancelled. The composer stays free.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        questions: {
          type: 'array',
          description: 'One to three questions to ask the person.',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string', description: 'Optional short id for this question, unique in the call.' },
              question: { type: 'string', description: 'The real question, in plain words.' },
              options: {
                type: 'array',
                description: 'Two to eight real options.',
                items: {
                  type: 'object',
                  properties: {
                    label: { type: 'string', description: 'Short option text.' },
                    description: { type: 'string', description: 'Optional one-line explanation.' },
                  },
                  required: ['label'],
                  additionalProperties: false,
                },
              },
            },
            required: ['question', 'options'],
            additionalProperties: false,
          },
        },
        question: { type: 'string', description: 'Single question text; use instead of questions.' },
        options: {
          type: 'array',
          description: 'Two to eight real options.',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: 'Short option text.' },
              description: { type: 'string', description: 'Optional one-line explanation.' },
            },
            required: ['label'],
            additionalProperties: false,
          },
        },
        id: { type: 'string', description: 'Optional short id for the single question.' },
      },
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (args, value) => [{ type: 'text', text: askWords(args, value) }],
    },
    async execute(rawArgs, exec) {
      const checked = parseAskRequest(rawArgs)
      if (!checked.ok) return checked
      const sessionId = sessionIdOf(exec)
      if (!sessionId) return askRefused('session', 'A question needs a live Hax conversation session, so no card was shown.')
      const created = createQuestionRecord(root, checked.questions, { now: clockOf(now), sessionId })
      if (!created.ok) return created
      if (created.record?.state !== 'open') return questionResult(created.record)
      if (!waitForAnswer) {
        return {
          ok: true,
          waiting: true,
          record_id: created.id,
          questions: checked.questions,
          message: 'The question is in this turn. End the turn now and wait; the answer will arrive as the next message.',
        }
      }
      return waiters.wait(created.id, { signal: exec?.signal ?? null })
    },
    presentCall: (args) => ({ card: 'generic', title: 'Ask the person a question', kind: 'other', rawInput: args }),
  }
}

const withWaiting = (view, waiters) => {
  if (!view || view.ok === false || !Array.isArray(view.artifacts)) return view
  return {
    ...view,
    artifacts: view.artifacts.map((artifact) => artifact?.kind === 'question'
      ? { ...artifact, waiting: artifact.state === 'open' && waiters.pending(artifact.id) > 0 }
      : artifact),
  }
}

/** Hax's one artifact tool. It asks; HaxJobs decides from real state. A refusal returns a short reason and no card. */
export function artifactTool({ root, now = () => new Date(), present = presentArtifact, liveResolver = null } = {}) {
  return {
    name: 'artifact',
    description: [
      'Show a real HaxJobs object as a clean card in the turn where you present it, or as a one-off card in this turn, or withdraw your own non-binding item.',
      'Hax chooses what to show; HaxJobs checks the real state. Use only for a real reason:',
      '"asked" when the person asked to see it or asked for the thing it controls;',
      '"decision" when a real decision, review or approval is due from the person;',
      '"result" when you just created or changed the thing this turn and the person now needs to act on or inspect it;',
      '"offer" when you are proposing a real object for the person to decide, such as a draft plan.',
      'Never use it for a routine status update, an ambient card, a duplicate, a double ask, a fake object or a card with no action, answer or Open link.',
      'One object has one artifact: call again with the same kind and real id to update it in place and append a version;',
      'an unchanged active artifact is refused. Never spawn a second card for an edit or a later state.',
      'For a plan: kind "plan", id is the plan id. Use "offer" for a draft plan waiting for the person\'s yes,',
      '"decision" when a look back or a waiting change is due, "result" when you saved or changed the plan,',
      'and "asked" when the person asks to see it. Do not show an ended plan or a plan that cannot be decided.',
      'The plan page opens from the card or with app_open; do not draw a plan card or review in your message.',
      'For a draft email: compose it with mail_compose, which returns the draft id; the draft is already in the conversation.',
      'Call this with kind "draft", the draft id and reason "offer", "result" or "asked" only to show or update that',
      'draft\'s metadata; edit its wording, recipient or CC through mail_compose with the same draft_id. A missing or',
      'ended draft is refused. Drafts are never sent from here: only the person\'s own press of Send sends one.',
      'For a job or pack: use kind "job" with the real app_id from the timeline, or kind "pack" when the role\'s pack',
      'folder exists under campaign/applications/<app_id>/. The card is shown in this turn as a one-off card, never in',
      'shared artifact cards; several stack and fold. A missing role or pack, an object with nothing to act on, and an unchanged',
      'repeat in the same turn within two minutes are refused.',
      'For live work: use kind "live" with no id or id "current" for this run, or the id of another real root Hax run in',
      'this workspace. Use "asked" when the person asks to see the run or presses View, and "decision" only when the run',
      'has stopped or failed and needs a look. Never show a live card for every running agent or as a routine status;',
      'a finished run is refused for "asked" and a run that needs no attention is refused for "decision". The widget gives',
      'the person the real Stop, Retry and Open in Under the desk controls; it leaves the active surface when the run ends.',
      'For the watch: use kind "watch" with id "active" (or no id) when the watch is paused or its last look failed,',
      'with reason "asked" or "decision". The watch widget exists only while the watch has a real control: a paused',
      'schedule or a failed last look. When the watch is on and its last look is fine this is refused; open the watch',
      'instead. Never store or withdraw a watch card.',
      'For start: the start card is the one start surface and appears by itself while the conversation is empty.',
      'A "start" artifact is always refused: Start is the empty conversation card, not an artifact.',
      'Approvals, sends and permissions are host-owned: never author, approve, decline or send one with this tool.',
      'A real pending approval can only be presented from host state. Permissions, trusts and grants are never artifacts.',
      'To withdraw your own non-binding item, call with action "withdraw", kind and id. A plan, approval, live run or watch is not yours to withdraw.',
      'Unknown fields are refused; give only action, kind, id, reason and title.',
      'A refusal returns a short reason and renders no card: answer in prose or open the real page when the person asked.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['present', 'withdraw'], description: 'Default present. Use withdraw only for your own non-binding item.' },
        kind: { type: 'string', enum: ['plan', 'approval', 'draft', 'job', 'pack', 'live', 'watch', 'team', 'receipt', 'reference', 'start'], description: 'The kind of real object: plan, draft, job, pack, live, watch and so on. Start is always refused.' },
        id: { type: 'string', description: 'The real object id: the plan id, draft id, real app_id for a job or pack, or a run id for live. Omit it or use "current" for this live run, and omit it or use "active" for the watch.' },
        reason: { type: 'string', enum: ['asked', 'decision', 'result', 'offer'], description: 'Why the person needs it now: asked, decision, result or offer.' },
        title: { type: 'string', description: 'Optional title only where the real object has none; a real plan title is always used.' },
      },
      required: ['kind'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{
        type: 'text',
        text: value?.ok
          ? value.message || `The ${String(value?.kind ?? 'artifact')} is shown in the conversation.`
          : value?.message || `No card was shown: ${value?.reason ?? 'the request was refused'}`,
      }],
    },
    async execute(rawArgs, exec) {
      if (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
        return { ok: false, refused: true, code: 'shape', reason: 'Give the artifact request as an object.', message: 'No card was shown: give the artifact request as an object.' }
      }
      return await present(root, rawArgs, { now: clockOf(now), by: 'hax', sessionId: sessionIdOf(exec), callId: callIdOf(exec), liveResolver })
    },
    presentCall: (args) => ({
      card: 'generic',
      title: args?.action === 'withdraw' ? 'Withdraw an artifact' : args?.kind === 'live' ? 'Show live work' : args?.kind === 'watch' ? 'Show the watch' : 'Show an artifact',
      kind: 'other', rawInput: args,
    }),
  }
}

/**
 * GET reads active artifacts, history and host approvals; POST answers, skips or cancels a question, or cancels or restores
 * a non-binding artifact. Same-origin only. A question record carries a transient `waiting` flag while its `ask`
 * tool call is still blocked in this server.
 */
export function makeArtifactsRoute({ port, root, now = () => new Date(), state = artifactState, waiters = questionWaiters(root), liveResolver = null } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    const at = clockOf(now)
    if (req.method === 'GET') {
      let view
      try { view = withWaiting(await state(root, { now: at, liveResolver }), waiters) } catch (error) {
        console.error('hj-artifacts: read failed', error)
        return sendNode(res, 500, { ok: false, error: 'the artifacts could not be read' })
      }
      if (view?.ok === false) return sendNode(res, 500, { ok: false, error: view.error || 'the artifacts could not be read' })
      return sendNode(res, 200, { ok: true, ...view, at: at.toISOString() })
    }
    if (req.method !== 'POST') return sendNode(res, 405, { ok: false, error: 'GET or POST only' })
    let body
    try { body = JSON.parse(await readBody(req, 16 * 1024)) } catch (error) {
      return sendNode(res, error?.status === 413 ? 413 : 400, { ok: false, error: error instanceof SyntaxError ? 'the body must be JSON' : String(error?.message ?? error) })
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return sendNode(res, 400, { ok: false, error: 'the body must be a JSON object' })
    const id = typeof body.id === 'string' ? body.id.trim() : ''
    if (!id) return sendNode(res, 400, { ok: false, error: 'say which artifact by id' })
    try {
      let out
      if (body.action === 'answer_question') out = answerQuestion(root, id, { question_id: body.question_id, selected: body.selected, words: body.words }, { now: at, by: 'person' })
      else if (body.action === 'skip_question') out = skipQuestion(root, id, { question_id: body.question_id }, { now: at, by: 'person' })
      else if (body.action === 'cancel_question') out = cancelQuestion(root, id, { now: at, by: 'person' })
      else if (body.action === 'cancel') out = cancelArtifact(root, id, { now: at, by: 'person' })
      else if (body.action === 'restore') out = restoreArtifact(root, id, { now: at, by: 'person' })
      else if (body.action === 'restore_version') out = restoreArtifactVersion(root, id, body.version, { now: at, by: 'person' })
      else return sendNode(res, 400, { ok: false, error: 'action must be answer_question, skip_question, cancel_question, cancel, restore or restore_version' })
      if (!out?.ok) {
        const status = ['missing', 'missing-question', 'missing-version'].includes(out?.code) ? 404
          : ['not-cancellable', 'active', 'not-restorable', 'inactive', 'resolved', 'closed', 'declined', 'sent', 'cancelled', 'ledger'].includes(out?.code) ? 409 : 400
        return sendNode(res, status, { ok: false, code: out?.code ?? 'refused', error: out?.reason ?? 'that did not go through' })
      }
      const { record: changed, ...shown } = out
      if (changed?.kind === 'question' && changed.state !== 'open') waiters.notify(changed)
      const view = withWaiting(await state(root, { now: at, liveResolver }), waiters)
      return sendNode(res, 200, { ok: true, action: body.action, result: shown, ...(view?.ok ? view : {}), at: at.toISOString() })
    } catch (error) {
      console.error('hj-artifacts: action failed', error)
      return sendNode(res, 500, { ok: false, error: String(error?.message ?? error).slice(0, 400) })
    }
  }
}

export function apply(ctx, config = {}) {
  try {
    const root = config.root
    if (!root) throw new Error('hj-artifacts: config.root is required (the person folder)')
    const now = typeof config.now === 'function' ? config.now : config.now ? () => new Date(config.now) : () => new Date()
    const waiters = config.waiters ?? questionWaiters(root)
    const liveResolver = typeof config.liveResolver === 'function'
      ? config.liveResolver
      : createLiveResolver({ ctx, root, workspace: config.workspace ?? root })
    ctx.effect(() => {
      const offArtifact = ctx.tools.register(artifactTool({ root, now, liveResolver }))
      const offAsk = ctx.tools.register(askTool({ root, now, waiters, waitForAnswer: false }))
      return () => {
        try { offAsk?.() } catch { /* already gone */ }
        try { offArtifact?.() } catch { /* already gone */ }
        waiters.closeAll()
      }
    })
    const route = makeArtifactsRoute({ port: () => ctx.webServer.port, root, now, waiters, liveResolver })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, handler: route }))
    ctx.logger?.info?.(`hj-artifacts: artifact and ask tools and ${ROUTE} from ${root}`)
  } catch (error) {
    console.error('hj-artifacts: apply failed', error)
    throw error
  }
}

export default { name, inject, apply, artifactTool, askTool, makeArtifactsRoute, createQuestionWaiters, questionWaiters, createLiveResolver, foldLiveEvents, ROUTE, guard }
