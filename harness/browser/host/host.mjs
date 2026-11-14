#!/usr/bin/env node
// The HaxJobs native helper (Plan 009 slice 3). Chrome starts it when the extension connects, and it
// lives as long as that connection. It is the single door to the extension:
//   - it opens the named pipe the browser tool server connects to (slice 1's bridge);
//   - it lets one driver in at a time and tells a second who holds the browser;
//   - it checks every upload path against the upload folders on disk, which the extension cannot do;
//   - it logs every command, without the values typed, to the campaign's logs/browser/ folder.
// Chrome's native messaging on stdio: a 4-byte little-endian length, then JSON. The pipe: lines of JSON.
import net from 'node:net'
import { readFileSync, existsSync, realpathSync, mkdirSync, appendFileSync } from 'node:fs'
import { resolve, isAbsolute, sep, join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defaultPipe, browserOf, METHODS } from '../lib/pipe-backend.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const configFile = process.env.HJ_BROWSER_HOST_CONFIG || join(HERE, 'local', 'host.config.json')
const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {}
// Which browser started this helper: `--browser=` from its host .cmd file (registration), Chrome when
// there is none. Chrome adds its own arguments (the caller's origin, a window handle); they are ignored.
const BROWSER = browserOf({}, process.argv.find((a) => a.startsWith('--browser='))?.slice(10))
const PIPE = defaultPipe({ HJ_BROWSER_PIPE: process.env.HJ_BROWSER_PIPE, HJ_BROWSER_PIPE_SUFFIX: process.env.HJ_BROWSER_PIPE_SUFFIX }, BROWSER)
const uploadRoots = (config.uploadRoots ?? []).filter(existsSync).map((r) => realpathSync(r))
const allowed = new Set(METHODS)

const norm = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p))
const under = (p, root) => { const a = norm(p), b = norm(root); return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep) }

function log(kind, detail = {}) {
  if (!config.logDir) return
  try {
    mkdirSync(config.logDir, { recursive: true })
    const now = new Date()
    appendFileSync(join(config.logDir, `host-${now.toISOString().slice(0, 10)}.jsonl`), JSON.stringify({ ts: now.toISOString(), browser: BROWSER, kind, ...detail }) + '\n')
  } catch { /* logging never stops the browser */ }
}

// --- the extension, on stdio -------------------------------------------------------------------
function toExtension(msg) {
  const body = Buffer.from(JSON.stringify(msg))
  const head = Buffer.alloc(4); head.writeUInt32LE(body.length)
  process.stdout.write(Buffer.concat([head, body]))
}
let inbuf = Buffer.alloc(0)
process.stdin.on('data', (chunk) => {
  inbuf = Buffer.concat([inbuf, chunk])
  while (inbuf.length >= 4) {
    const len = inbuf.readUInt32LE(0)
    if (inbuf.length < 4 + len) break
    let msg
    try { msg = JSON.parse(inbuf.subarray(4, 4 + len).toString('utf8')) } catch { msg = null }
    inbuf = inbuf.subarray(4 + len)
    if (msg) fromExtension(msg)
  }
})
process.stdin.on('end', () => { log('extension_gone'); process.exit(0) })

// --- the driver, on the pipe -------------------------------------------------------------------
let holder = null // { sock, label }
let nextId = 1
const inflight = new Map() // our id -> { sock, id, cmd, t0, tabId }

function fromExtension(msg) {
  if (msg.event === 'stopped') {
    log('stopped', { by: msg.by, driver: holder?.label })
    if (holder) { holder.sock.write(JSON.stringify(msg) + '\n'); holder.sock.end(); holder = null }
    return
  }
  const f = inflight.get(msg.id)
  if (!f) return
  inflight.delete(msg.id)
  log('done', { cmd: f.cmd, tabId: f.tabId, ms: Date.now() - f.t0, ok: msg.error === undefined, error: msg.error, ...(msg.slow ? { slow: msg.slow } : {}) })
  if (!f.sock.destroyed) f.sock.write(JSON.stringify(msg.error !== undefined ? { id: f.id, error: msg.error } : { id: f.id, result: msg.result }) + '\n')
}

function checkUploads(paths) {
  if (!uploadRoots.length) return 'no upload folder is configured for the helper; run the registration again'
  for (const p of paths ?? []) {
    const given = String(p)
    if (!isAbsolute(given) || !existsSync(given)) return `${given} does not exist`
    const real = realpathSync(given)
    if (!uploadRoots.some((r) => under(real, r))) return `${given} is outside the folders uploads may come from`
  }
  return null
}

const server = net.createServer((sock) => {
  let buf = '', me = null
  sock.on('error', () => {})
  sock.on('close', () => {
    if (holder && holder.sock === sock) {
      log('driver_left', { driver: holder.label })
      holder = null
      for (const [k, f] of inflight) if (f.sock === sock) inflight.delete(k)
      toExtension({ cmd: 'driver_left' })
    }
  })
  sock.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      let m
      try { m = JSON.parse(buf.slice(0, i)) } catch { m = null }
      buf = buf.slice(i + 1)
      if (!m) continue
      if (!me) {
        const label = String(m.label ?? m.hello ?? 'a session')
        if (holder) { log('busy', { asked: label, holder: holder.label }); sock.end(JSON.stringify({ error: 'busy', holder: holder.label }) + '\n'); return }
        me = label; holder = { sock, label }
        log('driver_joined', { driver: label })
        toExtension({ cmd: 'driver_joined', label })
        sock.write(JSON.stringify({ ok: true }) + '\n')
        continue
      }
      const reply = (body) => sock.write(JSON.stringify({ id: m.id, ...body }) + '\n')
      if (!allowed.has(m.cmd)) { reply({ error: `unknown command ${m.cmd}` }); continue }
      const args = Array.isArray(m.args) ? m.args : []
      if (m.cmd === 'upload') {
        const why = checkUploads(args[2])
        if (why) { log('refused', { cmd: 'upload', why }); reply({ error: why }); continue }
      }
      const id = nextId++
      const tabId = typeof args[0] === 'number' ? args[0] : undefined
      inflight.set(id, { sock, id: m.id, cmd: m.cmd, t0: Date.now(), tabId })
      // The log names the command and the tab, never the values typed; uploads by file name only.
      log('cmd', { cmd: m.cmd, tabId, driver: me, ...(m.cmd === 'upload' ? { files: (args[2] ?? []).map((p) => basename(String(p))) } : {}) })
      toExtension({ id, cmd: m.cmd, args })
    }
  })
})
server.on('error', (e) => { log('pipe_error', { code: e.code }); process.exit(e.code === 'EADDRINUSE' ? 3 : 1) })
server.listen(PIPE, () => log('started', { pipe: PIPE, uploadRoots: uploadRoots.length }))
