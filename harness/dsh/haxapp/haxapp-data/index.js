// haxapp-data: the host half that answers HaxApp's reads (Plan 017a S3).
//
// The page asks `GET /haxapp/read?q=<name>`; this runs one of four read-only hj commands and returns its JSON:
//   brief  -> hj brief --json
//   next   -> hj next --json
//   status -> hj timeline status --json
//   people -> hj contact show --json
//   today  -> hj today --json   (the Today page, 2026-12-01)
//   role   -> one role's papers by a fixed list of file names (q=role&app=<app_id>; Plan 017g slice 2)
// Anything else is refused by name before a process starts. No command that writes (timeline add, mail apply,
// contact stage, bank, log, handoff, pack, fill ...) can be reached: the table below is the whole list.
//
// Three guards keep the route to this server's own page:
// - the webserver answers 405 to any method but GET and HEAD for a resource route, so no body is ever read;
// - the Host header must be this server's loopback address and port (no DNS rebinding);
// - a request that says it came from another site (Origin or Sec-Fetch-Site) is refused, and no CORS header is sent.
// A local process can still read the route, as it can read the campaign files themselves.
//
// The repo root is configuration (`config.root`, pinned in cordis.patch.yml), never the working folder: the dsh
// process runs from wherever it was started.
import { execFile } from 'node:child_process'
import { readFile as fsReadFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'

export const name = 'haxapp-data'
export const inject = ['webServer']
export const ROUTE = '/haxapp/read'

export const READS = Object.freeze({
  brief: Object.freeze(['brief', '--json']),
  next: Object.freeze(['next', '--json']),
  status: Object.freeze(['timeline', 'status', '--json']),
  people: Object.freeze(['contact', 'show', '--json']),
  today: Object.freeze(['today', '--json']),
})

// Plan 017g slice 2: one role's papers for the canvas. Only these names, only inside that role's folder.
export const PAPERS = Object.freeze([
  Object.freeze({ name: 'SEND.md', label: 'What goes out' }),
  Object.freeze({ name: 'fit.md', label: 'Why it fits' }),
  Object.freeze({ name: 'interview.md', label: 'Interview notes' }),
  Object.freeze({ name: 'cv.md', label: 'Your CV for this' }),
  Object.freeze({ name: 'cover.md', label: 'Cover note' }),
  Object.freeze({ name: 'answers.md', label: 'Form answers' }),
  Object.freeze({ name: 'posting.md', label: 'The advert' }),
])
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/
const PAPER_MAX = 200 * 1024

/** One role's papers that exist, in PAPERS order, each cut at 200 kB. A bad id throws before any file is read. */
export async function readRole(appId, { root, readFile = (p) => fsReadFile(p, 'utf8') } = {}) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) throw Object.assign(new Error(`haxapp-data: "${appId}" is not a role id`), { status: 400 })
  if (!root) throw new Error('haxapp-data: config.root (the HaxJobs repo folder) is not set')
  const dir = join(root, 'campaign', 'applications', appId)
  const papers = []
  for (const { name, label } of PAPERS) {
    let text
    try { text = await readFile(join(dir, name)) } catch (error) { if (error?.code === 'ENOENT') continue; throw error }
    const cut = text.length > PAPER_MAX
    papers.push({ name, label, text: cut ? text.slice(0, PAPER_MAX) : text, ...(cut ? { cut: true } : {}) })
  }
  return { app_id: appId, papers }
}

const TIMEOUT_MS = 30000
const MAX_BUFFER = 16 * 1024 * 1024
const LOOPBACK = new Set(['127.0.0.1', 'localhost', '[::1]'])

/** The hj arguments for one read, or null when the name is not one of the reads. */
export function planRead(q) {
  if (typeof q !== 'string' || !Object.hasOwn(READS, q)) return null
  return [...READS[q]]
}

/** Runs one read from the repo root and returns its parsed JSON. A name not in the table never starts a process. */
export async function runRead(q, { root, exec = promisify(execFile), timeout = TIMEOUT_MS } = {}) {
  const args = planRead(q)
  if (!args) throw new Error(`haxapp-data: "${q}" is not a read`)
  if (!root) throw new Error('haxapp-data: config.root (the HaxJobs repo folder) is not set')
  const { stdout } = await exec(process.execPath, [join(root, 'hj', 'bin', 'hj.mjs'), ...args], { cwd: root, timeout, maxBuffer: MAX_BUFFER })
  return JSON.parse(stdout)
}

/** Why a request is refused, or null when it comes from this server's own page. */
export function guard(request, { port }) {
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

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
})

/** The route's resource: GET /haxapp/read?q=<name>. */
export function makeResource({ port, read, role }) {
  return async (request) => {
    const why = guard(request, { port: typeof port === 'function' ? port() : port })
    if (why) return json(403, { ok: false, error: why })
    const params = new URL(request.url).searchParams
    const q = params.get('q') ?? ''
    if (q === 'role') {
      try {
        return json(200, { ok: true, q, data: await role(params.get('app') ?? '') })
      } catch (error) {
        return json(error?.status === 400 ? 400 : 500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
      }
    }
    if (!planRead(q)) return json(400, { ok: false, error: `"${q}" is not a read; the reads are ${Object.keys(READS).join(', ')}` })
    try {
      return json(200, { ok: true, q, data: await read(q) })
    } catch (error) {
      return json(500, { ok: false, q, error: String(error?.message ?? error).slice(0, 500) })
    }
  }
}

export function apply(ctx, config = {}) {
  try {
    const root = config.root
    if (!root) throw new Error('haxapp-data: config.root is required (the HaxJobs repo folder)')
    const resource = makeResource({ port: () => ctx.webServer.port, read: (q) => runRead(q, { root }), role: (id) => readRole(id, { root }) })
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: ROUTE, resource }))
    ctx.logger?.info?.(`haxapp-data: GET ${ROUTE}?q=${Object.keys(READS).join('|')} from ${root}`)
  } catch (error) {
    // Cordis marks a failed apply without printing why (dsh-client-plugin skill, rule 4).
    console.error('haxapp-data: apply failed', error)
    throw error
  }
}
