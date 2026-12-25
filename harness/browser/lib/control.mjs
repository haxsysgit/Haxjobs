// Plan 038 S1: a local control bridge beside the stdio MCP server, so tools that run as DSH program bindings (such as
// hj-sites' site_fill under tool-registry-ptc) can call the same browser server without going back through ctx.tools.
// The MCP server process starts a same-process JSON-line socket, writes a 0600 control file in the workspace's
// logs/browser folder and serves calls with the SAME createBrowserServer instance: one pipe driver, human mode,
// upload roots, Stop, tab-group checks and credential rules all stay in force. Calls are serialised with MCP calls.
// No network listener: this is a local Unix socket or Windows named pipe, with a random per-process token.
import { redactUrl, redactText } from './redact.mjs'
import net from 'node:net'
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

export class ControlUnavailableError extends Error {
  constructor(message) { super(message); this.name = 'ControlUnavailableError'; this.code = 'CONTROL_UNAVAILABLE' }
}

/** The workspace whose logs/browser folder carries the bridge file. Live and headless both pass HJ_WORKSPACE. */
export function workspaceOf(env = process.env, cwd = process.cwd()) {
  return resolve(env.HJ_WORKSPACE || env.HAXJOBS_WORKSPACE || cwd)
}

/** Where the bridge file, socket and action log live; HJ_BROWSER_CONTROL overrides the file for tests. */
export function controlPaths({ env = process.env, cwd = process.cwd(), workspace = null, pid = process.pid } = {}) {
  const ws = resolve(workspace || workspaceOf(env, cwd))
  const dir = join(ws, 'logs', 'browser')
  const file = env.HJ_BROWSER_CONTROL ? resolve(env.HJ_BROWSER_CONTROL) : join(dir, 'tools-control.json')
  const hash = createHash('sha1').update(ws).digest('hex').slice(0, 12)
  const socket = env.HJ_BROWSER_CONTROL_SOCKET || (process.platform === 'win32'
    ? `\\\\.\\pipe\\haxjobs-browser-tools-${hash}-${pid}`
    : join(tmpdir(), `haxjobs-browser-tools-${hash}-${pid}.sock`))
  const actions = env.HJ_BROWSER_ACTIONS ? resolve(env.HJ_BROWSER_ACTIONS) : join(dir, 'tool-actions.jsonl')
  return { workspace: ws, dir, file, socket, actions }
}

/** Serialise calls across the stdio server and the control bridge so a fill cannot overtake a click. */
export function serialQueue() {
  let tail = Promise.resolve()
  return (fn) => {
    const next = tail.then(fn, fn)
    tail = next.then(() => {}, () => {})
    return next
  }
}

const sameToken = (a, b) => {
  const x = Buffer.from(String(a ?? ''))
  const y = Buffer.from(String(b ?? ''))
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}

/** Keep page URLs and ids for the browser status; never write typed values, files or scripts into the action log. */
export function safeActionInput(args = {}) {
  const out = {}
  if (typeof args?.url === 'string') out.url = redactUrl(args.url)
  if (args?.pageId !== undefined) out.pageId = args.pageId
  if (typeof args?.type === 'string') out.type = args.type
  return out
}

/** Only URLs and short error lines go to the status action log; page text, typed values, files and scripts never do. */
export function safeActionResult(tool, result) {
  const text = (result?.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')
  const urls = [...text.matchAll(/https?:\/\/[^\s"'<>]+/g)].map((m) => redactUrl(m[0].slice(0, 240)))
  if (tool === 'list_pages') return urls.slice(0, 20).join('\n')
  if (['new_page', 'navigate_page', 'select_page', 'close_page'].includes(tool)) return urls[0] ?? ''
  if (tool === 'take_snapshot') return urls[0] ? `url="${urls[0]}"` : ''
  if (result?.isError === true) return redactText(String(text).replace(/\s+/g, ' ')).slice(0, 300)
  return ''
}

function actionRow({ at, session, driver, tool, args, result, ok, ms }) {
  return {
    ts: at, session: session ?? null, call: 'site_fill:bridge', tool: `mcp__browser__${tool}`,
    input: JSON.stringify(safeActionInput(args)), result: safeActionResult(tool, result),
    ok: ok !== false && result?.isError !== true, ms, driver: driver ?? null,
  }
}

/**
 * Start the control socket beside an MCP browser server. `call(tool, args)` is the shared serialised call; `server`
 * is used only when no call wrapper is given. Returns { file, socket, close, closeSync }.
 */
export async function startBrowserControl({ call, server, driver = null, label = null, env = process.env, cwd = process.cwd(), workspace = null, logActions = true } = {}) {
  const paths = controlPaths({ env, cwd, workspace })
  const invoke = call ?? ((tool, args) => server.call(tool, args))
  const token = randomBytes(24).toString('hex')
  mkdirSync(paths.dir, { recursive: true })
  const sockets = new Set()
  const reply = (sock, obj) => { try { sock.write(JSON.stringify(obj) + '\n') } catch { /* the caller went away */ } }
  const handle = async (sock, msg) => {
    if (!msg || typeof msg !== 'object' || typeof msg.tool !== 'string' || !sameToken(msg.token, token)) {
      reply(sock, { ok: false, error: 'unauthorized control request' })
      sock.end(); return
    }
    if (!server?.tools?.some((t) => t.name === msg.tool)) { reply(sock, { ok: false, error: `unknown browser tool ${msg.tool}` }); return }
    const at = new Date().toISOString()
    const started = Date.now()
    let result
    try { result = await invoke(msg.tool, msg.args ?? {}) } catch (err) {
      result = { content: [{ type: 'text', text: `${msg.tool} failed: ${err?.message ?? err}` }], isError: true }
    }
    const ms = Date.now() - started
    if (logActions && paths.actions) {
      try { appendFileSync(paths.actions, JSON.stringify(actionRow({ at, session: msg.session, driver: driver ?? label, tool: msg.tool, args: msg.args ?? {}, result, ok: result?.isError !== true, ms })) + '\n') } catch { /* status log is best effort */ }
    }
    reply(sock, { ok: true, result })
  }
  const srv = net.createServer((sock) => {
    sockets.add(sock)
    let buf = ''
    sock.on('error', () => {})
    sock.on('close', () => sockets.delete(sock))
    sock.on('data', (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        if (!line.trim()) continue
        let msg
        try { msg = JSON.parse(line) } catch { reply(sock, { ok: false, error: 'bad JSON' }); continue }
        handle(sock, msg).catch((err) => reply(sock, { ok: false, error: String(err?.message ?? err) }))
      }
    })
  })
  await new Promise((resolveListen, rejectListen) => {
    srv.once('error', (err) => rejectListen(new ControlUnavailableError(`could not start the browser control bridge: ${err.message}`)))
    srv.listen(paths.socket, () => resolveListen())
  })
  try { chmodSync(paths.socket, 0o600) } catch { /* Windows named pipes have no chmod */ }
  const meta = { pid: process.pid, token, socket: paths.socket, file: paths.file, actions: paths.actions, driver: driver ?? label ?? null, startedAt: new Date().toISOString() }
  const tmp = paths.file + '.' + process.pid + '.tmp'
  writeFileSync(tmp, JSON.stringify(meta, null, 2) + '\n', { mode: 0o600 })
  try { chmodSync(tmp, 0o600) } catch { /* platform */ }
  renameSync(tmp, paths.file)
  try { chmodSync(paths.file, 0o600) } catch { /* platform */ }
  let closed = false
  const cleanupSync = () => {
    if (closed) return
    closed = true
    try { srv.close() } catch { /* already closing */ }
    for (const s of sockets) { try { s.destroy() } catch { /* gone */ } }
    try { if (existsSync(paths.socket) && process.platform !== 'win32') unlinkSync(paths.socket) } catch { /* gone */ }
    try {
      const onDisk = JSON.parse(readFileSync(paths.file, 'utf8'))
      if (onDisk?.token === token) unlinkSync(paths.file)
    } catch { /* gone or replaced by a newer server */ }
  }
  const close = async () => { cleanupSync() }
  return { ...meta, close, closeSync: cleanupSync, paths }
}

/** Read the bridge file; validate that its process still exists so a stale file is a clear unavailable error. */
export function readControl({ env = process.env, cwd = process.cwd(), workspace = null } = {}) {
  const paths = controlPaths({ env, cwd, workspace })
  let meta
  try { meta = JSON.parse(readFileSync(paths.file, 'utf8')) } catch { throw new ControlUnavailableError('no browser control bridge is running for this workspace') }
  if (!meta?.socket || !meta?.token || !meta?.pid) throw new ControlUnavailableError('the browser control file is incomplete')
  if (meta.pid !== process.pid) {
    try { process.kill(meta.pid, 0) } catch (err) {
      if (err?.code === 'ESRCH') throw new ControlUnavailableError('the browser control bridge process is no longer running')
    }
  }
  return { ...paths, ...meta }
}

/**
 * Call one browser tool through the local bridge. Throws ControlUnavailableError when no bridge is running (so a
 * native-mode caller can fall back to ctx.tools); a browser failure returns { text, isError: true }.
 */
export function callBrowserTool({ tool, args = {}, session = null, env = process.env, cwd = process.cwd(), workspace = null, timeoutMs = 180000, signal = null } = {}) {
  return new Promise((resolveCall, rejectCall) => {
    let meta
    try { meta = readControl({ env, cwd, workspace }) } catch (err) { rejectCall(err); return }
    let settled = false
    let dispatched = false
    const failure = (message, code = null) => {
      if (!dispatched && ['ENOENT', 'ECONNREFUSED'].includes(code)) return new ControlUnavailableError(message)
      return Object.assign(new Error(message), { dispatched })
    }
    const finish = (fn, value) => { if (settled) return; settled = true; cleanup(); fn(value) }
    const sock = net.connect(meta.socket)
    let buf = ''
    let timer = null
    const onAbort = () => { finish(rejectCall, failure('the browser control call was cancelled')); try { sock.destroy() } catch { /* gone */ } }
    const cleanup = () => { if (timer) clearTimeout(timer); signal?.removeEventListener?.('abort', onAbort); try { sock.destroy() } catch { /* gone */ } }
    sock.on('connect', () => {
      dispatched = true
      sock.write(JSON.stringify({ token: meta.token, tool, args, session }) + '\n')
    })
    sock.on('error', (err) => {
      finish(rejectCall, failure(`the browser control bridge is not reachable: ${err.code ?? err.message}`, err?.code))
    })
    sock.on('close', () => { if (!settled) finish(rejectCall, dispatched ? failure('the browser control bridge closed before answering') : new ControlUnavailableError('the browser control bridge closed before connecting')) })
    sock.on('data', (d) => {
      buf += d
      let i
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1)
        let msg
        try { msg = JSON.parse(line) } catch { continue }
        if (msg.ok === true && msg.result) {
          const text = (msg.result.content ?? []).filter((c) => c?.type === 'text').map((c) => c.text).join('\n')
          finish(resolveCall, { text, isError: msg.result.isError === true, result: msg.result })
          return
        }
        finish(resolveCall, { text: String(msg.error ?? 'the browser control bridge refused the call'), isError: true })
        return
      }
    })
    if (signal?.aborted) { onAbort(); return }
    signal?.addEventListener?.('abort', onAbort, { once: true })
    timer = setTimeout(() => finish(rejectCall, failure(`browser control call timed out after ${Math.round(timeoutMs / 1000)} s`)), timeoutMs)
  })
}

/** Read recent direct-bridge actions for the browser status view, newest last. */
export function readControlActions({ env = process.env, cwd = process.cwd(), workspace = null, limit = 200 } = {}) {
  const paths = controlPaths({ env, cwd, workspace })
  try {
    const lines = readFileSync(paths.actions, 'utf8').split('\n').filter(Boolean)
    return lines.slice(-limit).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  } catch { return [] }
}
