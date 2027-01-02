// hj-artifacts: HaxJobs' artifact records, versions, trigger gate, HaxJobs question tool and read/action route
// (Plan 059 slice 3). One internal host plugin, no UI pixels. Hax chooses what to show through the `artifact` tool
// and asks the person through the `ask` tool; HaxJobs checks the real object, the reason, duplicates and outcomes,
// then stores records in the person's own `artifacts/` folder. The window reads the shelf, the detail sheet, the
// HaxJobs question card and host-owned approval artifacts through this route. Domain stores stay authoritative:
// plan actions go through /haxjobs/plan, approvals through /haxjobs/approval.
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

function askWords(args, value) {
  if (!value?.ok) return value?.message || `No question was shown: ${value?.reason ?? 'the request was refused'}`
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
 * Hax's one HaxJobs question tool. It creates one open question record, shows the HaxJobs question card above the
 * composer and blocks until the person answers, skips or cancels every question in the call. No timeout, no fake
 * answer and no auto-continue. The answer, skip or cancel is returned to Hax as plain tool output.
 */
export function askTool({ root, now = () => new Date(), waiters = questionWaiters(root) } = {}) {
  return {
    name: 'ask',
    description: [
      'Ask the person a real question in the HaxJobs question card above the composer, and wait for their answer.',
      'Use it only when the answer is needed to proceed or will materially change the plan, record or next action, and real options exist.',
      'Do not ask when the answer is known or not needed, when it was already asked, or when a card action already asks the same thing.',
      'Pass `questions` with one to three questions, each with two to eight options (a short `label`, optional one-line `description`),',
      'or a single `question` with `options`. Question ids are optional and unique; missing ones become q1, q2 and q3.',
      'The person can pick an option, write their own words, skip or cancel. The call waits until every question in it is',
      'answered, skipped or cancelled, then returns those answers. There is no timeout and no auto-continue.',
      'A skipped or cancelled question has no answer: proceed with what you have, never invent an answer, and you may ask again later.',
      'While the card is open the conversation is waiting for the person; do not send unrelated messages or rely on the answer before it returns.',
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
export function artifactTool({ root, now = () => new Date(), present = presentArtifact } = {}) {
  return {
    name: 'artifact',
    description: [
      'Show a real HaxJobs object on the conversation artifact shelf or in this turn, or withdraw your own non-binding item.',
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
      'The plan page opens from the artifact sheet; do not draw a plan card or review in your message.',
      'For a draft email: compose it with mail_compose, which returns the draft id; the draft is already on the shelf.',
      'Call this with kind "draft", the draft id and reason "offer", "result" or "asked" only to show or update that',
      'draft\'s metadata; edit its wording, recipient or CC through mail_compose with the same draft_id. A missing or',
      'ended draft is refused. Drafts are never sent from here: only the person\'s own press of Send sends one.',
      'For a job or pack: use kind "job" with the real app_id from the timeline, or kind "pack" when the role\'s pack',
      'folder exists under campaign/applications/<app_id>/. The card is shown in this turn as a one-off card, never on',
      'the shelf; several stack and fold. A missing role or pack, an object with nothing to act on, and an unchanged',
      'repeat in the same turn within two minutes are refused.',
      'Approvals, sends and permissions are host-owned: never author, approve, decline or send one with this tool.',
      'A real pending approval can only be presented from host state. Permissions, trusts and grants are never artifacts.',
      'To withdraw your own non-binding item, call with action "withdraw", kind and id. A plan or approval is not yours to withdraw.',
      'Unknown fields are refused; give only action, kind, id, reason and title.',
      'A refusal returns a short reason and renders no card: answer in prose or open the real page when the person asked.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['present', 'withdraw'], description: 'Default present. Use withdraw only for your own non-binding item.' },
        kind: { type: 'string', enum: ['plan', 'approval', 'draft', 'job', 'pack', 'live', 'watch', 'team', 'receipt', 'reference'], description: 'The kind of real object: plan, draft, job, pack and so on.' },
        id: { type: 'string', description: 'The real object id: the plan id for a plan, the draft id for a draft, the real app_id for a job or pack.' },
        reason: { type: 'string', enum: ['asked', 'decision', 'result', 'offer'], description: 'Why the person needs it now: asked, decision, result or offer.' },
        title: { type: 'string', description: 'Optional title only where the real object has none; a real plan title is always used.' },
      },
      required: ['kind', 'id'],
      additionalProperties: false,
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: (_args, value) => [{
        type: 'text',
        text: value?.ok
          ? value.message || `The ${String(value?.kind ?? 'artifact')} is on the shelf.`
          : value?.message || `No card was shown: ${value?.reason ?? 'the request was refused'}`,
      }],
    },
    async execute(rawArgs, exec) {
      if (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
        return { ok: false, refused: true, code: 'shape', reason: 'Give the artifact request as an object.', message: 'No card was shown: give the artifact request as an object.' }
      }
      return present(root, rawArgs, { now: clockOf(now), by: 'hax', sessionId: sessionIdOf(exec), callId: callIdOf(exec) })
    },
    presentCall: (args) => ({ card: 'generic', title: args?.action === 'withdraw' ? 'Withdraw an artifact' : 'Show an artifact', kind: 'other', rawInput: args }),
  }
}

/**
 * GET reads the shelf, history and host approvals; POST answers, skips or cancels a question, or cancels or restores
 * a non-binding artifact. Same-origin only. A question record carries a transient `waiting` flag while its `ask`
 * tool call is still blocked in this server.
 */
export function makeArtifactsRoute({ port, root, now = () => new Date(), state = artifactState, waiters = questionWaiters(root) } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    const at = clockOf(now)
    if (req.method === 'GET') {
      const view = withWaiting(state(root, { now: at }), waiters)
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
      const view = withWaiting(state(root, { now: at }), waiters)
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
    ctx.effect(() => {
      const offArtifact = ctx.tools.register(artifactTool({ root, now }))
      const offAsk = ctx.tools.register(askTool({ root, now, waiters }))
      return () => {
        try { offAsk?.() } catch { /* already gone */ }
        try { offArtifact?.() } catch { /* already gone */ }
        waiters.closeAll()
      }
    })
    const route = makeArtifactsRoute({ port: () => ctx.webServer.port, root, now, waiters })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, handler: route }))
    ctx.logger?.info?.(`hj-artifacts: artifact and ask tools and ${ROUTE} from ${root}`)
  } catch (error) {
    console.error('hj-artifacts: apply failed', error)
    throw error
  }
}

export default { name, inject, apply, artifactTool, askTool, makeArtifactsRoute, createQuestionWaiters, questionWaiters, ROUTE, guard }
