// hj-artifacts: HaxJobs' artifact records, versions, trigger gate and read/action route (Plan 059 slice 3).
//
// One internal host plugin, no UI pixels. Hax chooses what to show through the `artifact` tool; HaxJobs checks the
// real object, the reason, duplicates and outcomes, then stores a record in the person's own `artifacts/` folder.
// The window reads the shelf, the detail sheet and (from slice 3C) the HaxJobs question card through this route.
// Domain stores stay authoritative: plan actions go through /haxjobs/plan, approvals through /haxjobs/approval.
import { artifactState, cancelArtifact, presentArtifact, restoreArtifact } from '@haxsys/hj/lib/artifacts.mjs'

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

/** Hax's one artifact tool. It asks; HaxJobs decides from real state. A refusal returns a short reason and no card. */
export function artifactTool({ root, now = () => new Date(), present = presentArtifact } = {}) {
  return {
    name: 'artifact',
    description: [
      'Show a real HaxJobs object on the conversation artifact shelf, or withdraw your own non-binding item.',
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
      'Approvals, sends and permissions are host-owned: never author, approve, decline or send one with this tool.',
      'A real pending approval can only be presented from host state. Permissions, trusts and grants are never artifacts.',
      'To withdraw your own non-binding item, call with action "withdraw", kind and id. A plan or approval is not yours to withdraw.',
      'A refusal returns a short reason and renders no card: answer in prose or open the real page when the person asked.',
    ].join(' '),
    parameters: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['present', 'withdraw'], description: 'Default present. Use withdraw only for your own non-binding item.' },
        kind: { type: 'string', enum: ['plan', 'approval', 'draft', 'job', 'live', 'watch', 'team', 'receipt', 'reference'], description: 'The kind of real object. Plan is the current kind.' },
        id: { type: 'string', description: 'The real object id: the plan id for a plan.' },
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
    async execute(rawArgs) {
      if (!rawArgs || typeof rawArgs !== 'object' || Array.isArray(rawArgs)) {
        return { ok: false, refused: true, code: 'shape', reason: 'Give the artifact request as an object.', message: 'No card was shown: give the artifact request as an object.' }
      }
      return present(root, rawArgs, { now: clockOf(now), by: 'hax' })
    },
    presentCall: (args) => ({ card: 'generic', title: args?.action === 'withdraw' ? 'Withdraw an artifact' : 'Show an artifact', kind: 'other', rawInput: args }),
  }
}

/** GET reads the shelf and history; POST cancels or restores a non-binding artifact. Same-origin only. */
export function makeArtifactsRoute({ port, root, now = () => new Date(), state = artifactState } = {}) {
  return async (req, res) => {
    const why = guard({ headers: headerGetter(req) }, { port: typeof port === 'function' ? port() : port })
    if (why) return sendNode(res, 403, { ok: false, error: why })
    const at = clockOf(now)
    if (req.method === 'GET') {
      const view = state(root, { now: at })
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
      if (body.action === 'cancel') out = cancelArtifact(root, id, { now: at, by: 'person' })
      else if (body.action === 'restore') out = restoreArtifact(root, id, { now: at, by: 'person' })
      else return sendNode(res, 400, { ok: false, error: 'action must be cancel or restore' })
      if (!out?.ok) {
        const status = out?.code === 'missing' ? 404 : ['not-cancellable', 'active', 'not-restorable', 'inactive'].includes(out?.code) ? 409 : 400
        return sendNode(res, status, { ok: false, code: out?.code ?? 'refused', error: out?.reason ?? 'that did not go through' })
      }
      const view = state(root, { now: at })
      return sendNode(res, 200, { ok: true, action: body.action, result: out, ...(view?.ok ? view : {}), at: at.toISOString() })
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
    const now = config.now ? () => new Date(config.now) : () => new Date()
    ctx.effect(() => ctx.tools.register(artifactTool({ root, now })))
    const route = makeArtifactsRoute({ port: () => ctx.webServer.port, root, now })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, handler: route }))
    ctx.logger?.info?.(`hj-artifacts: artifact tool and ${ROUTE} from ${root}`)
  } catch (error) {
    console.error('hj-artifacts: apply failed', error)
    throw error
  }
}

export default { name, inject, apply, artifactTool, makeArtifactsRoute, ROUTE, guard }
