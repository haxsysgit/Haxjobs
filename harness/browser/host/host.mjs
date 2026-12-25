#!/usr/bin/env node
// The HaxJobs native helper (Plan 009 slice 3). Chrome starts it when the extension connects, and it
// lives as long as that connection. It is the single door to the extension:
//   - it opens the named pipe the browser tool server connects to (slice 1's bridge);
//   - it lets one driver in at a time and tells a second who holds the browser;
//   - it checks every upload path against the upload folders on disk, which the extension cannot do;
//   - it logs every command, without the values typed, to the campaign's logs/browser/ folder.
// Chrome's native messaging on stdio: a 4-byte little-endian length, then JSON. The pipe: lines of JSON.
import net from 'node:net'
import { readFileSync, existsSync, realpathSync, mkdirSync, appendFileSync, watch, statSync, unlinkSync, writeFileSync, renameSync, chmodSync } from 'node:fs'
import { resolve, isAbsolute, sep, join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { randomBytes, timingSafeEqual } from 'node:crypto'
import { redactText } from '../lib/redact.mjs'
import { defaultPipe, browserOf, METHODS, tokenPathFor } from '../lib/pipe-backend.mjs'
import { bankPathForHelper, readBank, updateBank, setCredential, credentialList, credentialAgentList, maskLogin, resolveMask, scrubDeep, parseMask, looksLikeMask, markCredentialUsed, isValidName, normalizeHost, isDeniedHost, maskOf } from '../../../hj/lib/cred.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
// Unix: create this helper's socket, token, folders and logs owner-only from the start (chmod on listening closes the
// usual umask window as well). The helper writes nothing another user needs to read.
if (process.platform !== 'win32') { try { process.umask(0o077) } catch { /* keep the default */ } }
const configFile = process.env.HJ_BROWSER_HOST_CONFIG || join(HERE, 'local', 'host.config.json')
const config = existsSync(configFile) ? JSON.parse(readFileSync(configFile, 'utf8')) : {}
const BANK_FILE = bankPathForHelper(config)
// Values this helper has resolved during this run, so a result is scrubbed even if the bank file changes or is gone.
const knownSecrets = new Map()
// Which browser started this helper: `--browser=` from its host .cmd file (registration), Chrome when
// there is none. Chrome adds its own arguments (the caller's origin, a window handle); they are ignored.
const BROWSER = browserOf({}, process.argv.find((a) => a.startsWith('--browser='))?.slice(10))
const PIPE = defaultPipe({ HJ_BROWSER_PIPE: process.env.HJ_BROWSER_PIPE, HJ_BROWSER_PIPE_SUFFIX: process.env.HJ_BROWSER_PIPE_SUFFIX, HJ_BROWSER_RUNTIME_DIR: process.env.HJ_BROWSER_RUNTIME_DIR, XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR }, BROWSER)
const DEFAULT_RUNTIME = !process.env.HJ_BROWSER_PIPE
// Plan 041 S0 P0-8: only a driver holding this owner-only token may join the pipe. The helper writes it 0600 beside
// the socket when it starts listening; a second helper never overwrites a live helper's token.
const TOKEN_FILE = tokenPathFor(PIPE)
let TOKEN = null
const sameToken = (a, b) => {
  const x = Buffer.from(String(a ?? ''))
  const y = Buffer.from(String(b ?? ''))
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y)
}
function ownRuntimeDir(dir) {
  // Only the default runtime folder is ours to create/chmod; a test or managed HJ_BROWSER_PIPE path is left as set.
  if (!DEFAULT_RUNTIME) return
  try { mkdirSync(dir, { recursive: true, mode: 0o700 }); chmodSync(dir, 0o700) } catch { /* platform */ }
}
function writeToken() {
  const token = randomBytes(32).toString('hex')
  const tmp = `${TOKEN_FILE}.${process.pid}.tmp`
  try {
    ownRuntimeDir(dirname(TOKEN_FILE))
    mkdirSync(dirname(TOKEN_FILE), { recursive: true, mode: 0o700 })
    writeFileSync(tmp, token + '\n', { mode: 0o600 })
    try { chmodSync(tmp, 0o600) } catch { /* Windows has no mode bits */ }
    renameSync(tmp, TOKEN_FILE)
    try { chmodSync(TOKEN_FILE, 0o600) } catch { /* Windows has no mode bits */ }
    TOKEN = token
    return true
  } catch (e) {
    try { unlinkSync(tmp) } catch { /* never written */ }
    log('token_failed', { error: String(e?.message ?? e) })
    return false
  }
}
const uploadRoots = (config.uploadRoots ?? []).filter(existsSync).map((r) => realpathSync(r))
const allowed = new Set(METHODS)
// Slice 8, two agents (owner, 2026-11-14): a session that has made no call for IDLE_MS is let go, sooner
// when another agent is waiting; an agent turned away is named on the pill for WAITING_MS after its last try.
const IDLE_MS = config.idleMs ?? 120000
const IDLE_WAITED_MS = config.idleWhenWaitedMs ?? 15000
const WAITING_MS = config.waitingMs ?? 5000
// Slice 8, reload without the owner: a change in the extension's folder reloads it once no agent drives.
const EXT_DIR = config.extensionDir === undefined ? join(HERE, '..', 'extension') : config.extensionDir
const RELOAD_DEBOUNCE_MS = config.reloadDebounceMs ?? 1500
// Plan 033 UI-4: how long a credential prompt waits for the owner before it is cancelled (5 minutes by default).
const PROMPT_TIMEOUT_MS = config.promptTimeoutMs ?? 300000

const norm = (p) => (process.platform === 'win32' ? resolve(p).toLowerCase() : resolve(p))
const under = (p, root) => { const a = norm(p), b = norm(root); return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep) }

function log(kind, detail = {}) {
  if (!config.logDir) return
  try {
    mkdirSync(config.logDir, { recursive: true })
    const now = new Date()
    const safe = { ...detail }
    for (const k of ['error', 'why', 'asked', 'reason', 'holder']) if (typeof safe[k] === 'string') safe[k] = redactText(safe[k])
    appendFileSync(join(config.logDir, `host-${now.toISOString().slice(0, 10)}.jsonl`), JSON.stringify({ ts: now.toISOString(), browser: BROWSER, kind, ...safe }) + '\n')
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
const prompts = new Map() // requestId -> { sock, reqId, inflightId, name, host, login, timer }
let promptSeq = 0
let lastActivity = Date.now() // the holder's last command or answer
const waiting = new Map() // label -> when it last asked
let shownWaiting = ''
let reloadDue = 0

function publishWaiting() {
  const labels = [...waiting.keys()]
  const key = labels.join('\n')
  if (key === shownWaiting) return
  shownWaiting = key
  log('waiting', { labels })
  toExtension({ cmd: 'waiting', labels })
}
function release(reason) {
  const { sock, label } = holder
  log('released', { driver: label, reason, idle_ms: Date.now() - lastActivity })
  holder = null
  closePromptsFor(sock)
  toExtension({ cmd: 'driver_left' })
  try { sock.write(JSON.stringify({ event: 'released', reason }) + '\n'); sock.end() } catch { /* already gone */ }
}
/** Close prompt windows for a driver that has let go; the helper no longer waits for them. */
function closePromptsFor(sock) {
  for (const [requestId, p] of [...prompts]) {
    if (p.sock !== sock) continue
    clearTimeout(p.timer)
    prompts.delete(requestId)
    inflight.delete(p.inflightId)
    try { toExtension({ cmd: 'credential_prompt_close', requestId }) } catch { /* the extension may be gone */ }
  }
}
function tick() {
  const now = Date.now()
  for (const [label, at] of waiting) if (now - at > WAITING_MS) waiting.delete(label)
  publishWaiting()
  if (holder && ![...inflight.values()].some((f) => f.sock === holder.sock)) {
    if (now - lastActivity >= (waiting.size ? IDLE_WAITED_MS : IDLE_MS)) release('idle')
  }
  if (reloadDue && now >= reloadDue && !holder && !inflight.size) {
    reloadDue = 0
    log('reload', { why: 'the extension files changed' })
    toExtension({ cmd: 'reload' })
  }
}
setInterval(tick, config.tickMs ?? 250).unref()
if (EXT_DIR && existsSync(EXT_DIR)) {
  try { watch(EXT_DIR, () => { reloadDue = Date.now() + RELOAD_DEBOUNCE_MS }) } catch (e) { log('watch_failed', { error: String(e?.message ?? e) }) }
}

function fromExtension(msg) {
  // Plan 033 UI-4: the owner's answer from the prompt window. A value is used once and stored; it is never logged.
  if (msg.event === 'credential_prompt_result') {
    finishPrompt(String(msg.requestId ?? ''), msg)
    return
  }
  if (msg.event === 'stopped') {
    log('stopped', { by: msg.by, driver: holder?.label })
    if (holder) { closePromptsFor(holder.sock); holder.sock.write(JSON.stringify(msg) + '\n'); holder.sock.end(); holder = null }
    return
  }
  const f = inflight.get(msg.id)
  if (!f) return
  inflight.delete(msg.id)
  lastActivity = Date.now()
  const error = msg.error === undefined ? undefined : scrubWithBank(String(msg.error))
  let result = null
  if (f.credential && error === undefined) {
    try { markCredentialUsed(BANK_FILE, f.credential.name) } catch (e) { log('credential_used_failed', { error: String(e?.message ?? e) }) }
    result = { credential: { mask: f.credential.mask, length: f.credential.length } }
  } else if (msg.result !== undefined) {
    result = scrubWithBank(msg.result)
  }
  log('done', { cmd: f.cmd, tabId: f.tabId, ms: Date.now() - f.t0, ok: error === undefined, error, ...(f.credential ? { credential: f.credential.mask } : {}), ...(msg.slow ? { slow: msg.slow } : {}) })
  if (!f.sock.destroyed) f.sock.write(JSON.stringify(error !== undefined ? { id: f.id, error } : { id: f.id, result }) + '\n')
}

/** Every result the helper relays is scrubbed of every bank value (and every value resolved this run). */
function scrubWithBank(value) {
  let bank = null
  try { bank = readBank(BANK_FILE) } catch (e) { log('bank_unreadable', { error: String(e?.message ?? e) }) }
  const entries = { ...(bank?.entries ?? {}) }
  for (const [secret, mask] of knownSecrets) {
    const name = parseMask(mask)
    if (name && !entries[name]) entries[name] = { name, value: secret }
  }
  return scrubDeep(value, { schema: 'hax.credentials/1', entries })
}

/** Finishes one credential prompt: stores a set or generated password, or reports a cancellation. Never logs the value. */
function finishPrompt(requestId, msg) {
  const p = prompts.get(requestId)
  if (!p) return
  prompts.delete(requestId)
  clearTimeout(p.timer)
  inflight.delete(p.inflightId)
  const reply = (body) => { if (!p.sock.destroyed) p.sock.write(JSON.stringify({ id: p.reqId, ...body }) + '\n') }
  try {
    if (msg.action === 'cancel' || msg.action === 'closed') {
      const reason = msg.reason === 'timed out' ? 'timed out' : msg.reason === 'window_closed' ? 'window closed' : 'cancelled'
      log('credential_prompt_result', { name: p.name, host: p.host, action: 'cancelled', reason })
      reply({ result: { status: 'cancelled', reason, name: p.name, mask: maskOf(p.name), host: p.host } })
      return
    }
    if (msg.action !== 'set' && msg.action !== 'generated') throw new Error('the prompt gave an unknown action')
    const value = typeof msg.value === 'string' ? msg.value : ''
    if (!value) throw new Error('the prompt gave an empty password')
    if (value.length > 1024) throw new Error('the password is over 1024 characters')
    if (isDeniedHost(p.host)) throw new Error(`HaxJobs never signs in or signs up on ${p.host}; that account is the owner's own`)
    const login = typeof msg.login === 'string' ? msg.login.trim().slice(0, 200) || null : null
    const storedLogin = login || p.login || null
    const existed = (() => { try { return Boolean(readBank(BANK_FILE).entries[p.name]) } catch { return false } })()
    updateBank(BANK_FILE, (bank, now) => {
      setCredential(bank, { name: p.name, hosts: [p.host], login: storedLogin, value, made: msg.action === 'generated' ? 'generated' : 'owner_set', now })
      return { changed: true }
    })
    knownSecrets.set(value, maskOf(p.name))
    log('credential_prompt_result', { name: p.name, host: p.host, action: msg.action, replaced: existed })
    const status = msg.action === 'generated' ? 'generated' : 'set'
    reply({ result: { status, name: p.name, mask: maskOf(p.name), host: p.host, login: maskLogin(storedLogin), replaced: existed } })
  } catch (e) {
    log('credential_prompt_result', { name: p.name, host: p.host, action: 'error', error: String(e?.message ?? e) })
    reply({ error: `credential prompt failed: ${e?.message ?? e}` })
  }
}

function startPrompt(sock, reqId, name, host, login, exists) {
  const requestId = `cred_${++promptSeq}_${Date.now().toString(36)}`
  const inflightId = nextId++
  inflight.set(inflightId, { sock, id: reqId, cmd: 'credentialRequest', t0: Date.now(), prompt: true })
  const timer = setTimeout(() => {
    try { toExtension({ cmd: 'credential_prompt_close', requestId }) } catch { /* the extension may be gone */ }
    finishPrompt(requestId, { action: 'cancel', reason: 'timed out' })
  }, PROMPT_TIMEOUT_MS)
  prompts.set(requestId, { sock, reqId, inflightId, name, host, login, timer })
  log('credential_prompt', { name, host, exists: Boolean(exists) })
  toExtension({ cmd: 'credential_prompt', requestId, name, host, login: login ?? '', exists: Boolean(exists) })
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
      closePromptsFor(sock)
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
        // Plan 041 S0 P0-8: an unknown caller is refused before it can take the browser, probe the holder or wait.
        if (!TOKEN || !sameToken(m.token, TOKEN)) {
          log('refused', { why: 'unauthorized driver', asked: label.slice(0, 80) })
          sock.end(JSON.stringify({ error: 'unauthorized: the browser helper needs its local token' }) + '\n')
          return
        }
        if (holder) {
          if (!waiting.has(label)) log('busy', { asked: label, holder: holder.label })
          waiting.set(label, Date.now()); publishWaiting()
          sock.end(JSON.stringify({ error: 'busy', holder: holder.label }) + '\n'); return
        }
        me = label; holder = { sock, label }; lastActivity = Date.now()
        if (waiting.delete(label)) publishWaiting()
        log('driver_joined', { driver: label })
        toExtension({ cmd: 'driver_joined', label })
        sock.write(JSON.stringify({ ok: true }) + '\n')
        continue
      }
      const reply = (body) => sock.write(JSON.stringify({ id: m.id, ...body }) + '\n')
      // A command from a session already let go (it raced the release) is not run.
      if (!holder || holder.sock !== sock) { reply({ error: 'released' }); continue }
      lastActivity = Date.now()
      if (!allowed.has(m.cmd)) { reply({ error: `unknown command ${m.cmd}` }); continue }
      const args = Array.isArray(m.args) ? m.args : []
      // Plan 033 UI-4: metadata only for the agent, and the owner's prompt for a new password.
      if (m.cmd === 'credentialList') {
        try {
          const entries = credentialAgentList(readBank(BANK_FILE))
          log('credential_list', { driver: me, count: entries.length })
          reply({ result: { entries } })
        } catch (e) {
          log('credential_list', { driver: me, ok: false, error: String(e?.message ?? e) })
          reply({ error: `credential list failed: ${e?.message ?? e}` })
        }
        continue
      }
      if (m.cmd === 'credentialRequest') {
        try {
          const name = args[0]
          const host = normalizeHost(args[1])
          const login = typeof args[2] === 'string' && args[2].trim() ? args[2].trim().slice(0, 200) : null
          if (!isValidName(name)) throw new Error('name must be lower-case letters, digits and hyphens (at most 64 characters)')
          if (!host) throw new Error('host must be a site host name or web address')
          if (isDeniedHost(host)) throw new Error(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own`)
          let exists = false
          try { exists = Boolean(readBank(BANK_FILE).entries[name]) } catch { exists = false }
          startPrompt(sock, m.id, name, host, login, exists)
        } catch (e) {
          log('credential_request', { driver: me, ok: false, error: String(e?.message ?? e) })
          reply({ error: `credential request refused: ${e?.message ?? e}` })
        }
        continue
      }
      let forwardArgs = args
      let credential = null
      if (m.cmd === 'fill') {
        const value = args[2]
        if (looksLikeMask(value)) {
          const host = normalizeHost(args[3]?.host)
          try {
            if (parseMask(value) === null) throw new Error('a credential mask must be exactly {{cred:name}}')
            if (!host) throw new Error('no host was given for the credential fill, so the site cannot be checked')
            const resolved = resolveMask(readBank(BANK_FILE), value, host)
            knownSecrets.set(resolved.value, resolved.mask)
            // Plan 041 S0 P0-8: the extension checks the destination frame's actual origin against the credential's
            // own hosts (and the resolved site host), not just the URL the driver named.
            forwardArgs = [args[0], args[1], resolved.value, { credential: true, host, hosts: resolved.hosts }]
            credential = { name: resolved.name, mask: resolved.mask, length: resolved.length }
            log('credential_fill', { driver: me, mask: resolved.mask, host, chars: resolved.length })
          } catch (e) {
            log('credential_fill', { driver: me, ok: false, error: String(e?.message ?? e) })
            reply({ error: `credential fill refused: ${e?.message ?? e}` })
            continue
          }
        } else if (args[3] && typeof args[3] === 'object' && args[3].secret === true) {
          // Host-only protected fill for a card password or a one-time code: the value comes from the identity host,
          // never from the model; it is recorded as a secret and the extension checks the destination frame origin.
          try {
            const host = normalizeHost(args[3].host)
            if (!host) throw new Error('no host was given for the protected fill, so the site cannot be checked')
            knownSecrets.set(String(value), '[secret]')
            forwardArgs = [args[0], args[1], value, { secret: true, host, hosts: Array.isArray(args[3].hosts) && args[3].hosts.length ? args[3].hosts : [host] }]
            log('secret_fill', { driver: me, host, chars: String(value).length })
          } catch (e) {
            log('secret_fill', { driver: me, ok: false, error: String(e?.message ?? e) })
            reply({ error: `protected fill refused: ${e?.message ?? e}` })
            continue
          }
        } else {
          // A raw driver cannot mark a plain value as a credential or name its own host for the extension check.
          forwardArgs = [args[0], args[1], value]
        }
      } else if (m.cmd === 'typeText' && looksLikeMask(args[1])) {
        log('credential_fill', { driver: me, ok: false, error: 'type_text' })
        reply({ error: 'credential fill refused: use fill with the field uid, not type_text' })
        continue
      }
      if (m.cmd === 'upload') {
        const why = checkUploads(args[2])
        if (why) { log('refused', { cmd: 'upload', why }); reply({ error: why }); continue }
      }
      const id = nextId++
      const tabId = typeof args[0] === 'number' ? args[0] : undefined
      inflight.set(id, { sock, id: m.id, cmd: m.cmd, t0: Date.now(), tabId, credential })
      // The log names the command and the tab, never the values typed; uploads by file name only.
      log('cmd', { cmd: m.cmd, tabId, driver: me, ...(m.cmd === 'upload' ? { files: (args[2] ?? []).map((p) => basename(String(p))) } : {}) })
      toExtension({ id, cmd: m.cmd, args: forwardArgs })
    }
  })
})
// Linux and macOS (2026-11-18): the pipe is a socket file, and it outlives a helper that exits (a
// Windows pipe does not). Left behind, it made every later helper fail with EADDRINUSE, so the browser
// was down until someone deleted the file. Now a helper removes its own file when it exits, and a new
// helper that finds a file nothing answers on removes it and listens; a live helper's file is left
// alone and the new helper stops with 3, as on Windows.
const UNIX = process.platform !== 'win32'
let ownInode = null
let retried = false
const answers = (path) => new Promise((r) => {
  const s = net.connect(path)
  s.on('connect', () => { s.destroy(); r(true) })
  s.on('error', () => r(false))
})
// One 'listening' handler for the helper's life: a callback given to listen() stays attached after a
// failed try, so the retry logged `started` twice (seen live, 2026-11-18 12:09:41).
server.once('listening', () => {
  if (UNIX) {
    try { ownInode = statSync(PIPE).ino } catch { /* gone already */ }
    // Owner-only socket: the OS refuses other users before they reach the token check. Peer checks where the platform
    // exposes them are noted in deliverables/041-trust-boundary-and-integrity/s0-browser.md.
    try { chmodSync(PIPE, 0o600) } catch { /* platform */ }
    try {
      const st = statSync(PIPE)
      if (typeof process.getuid === 'function' && st.uid !== process.getuid()) throw new Error('the pipe is not owned by this user')
    } catch (e) {
      log('pipe_owner_refused', { error: String(e?.message ?? e) })
      try { server.close() } catch { /* already closed */ }
      process.exit(1)
    }
  }
  if (!writeToken()) { try { server.close() } catch { /* already closed */ } process.exit(1) }
  log('started', { pipe: PIPE, tokenFile: TOKEN_FILE, uploadRoots: uploadRoots.length })
})
function listen() {
  if (process.platform !== 'win32') ownRuntimeDir(dirname(PIPE))
  server.listen(PIPE)
}
server.on('error', async (e) => {
  if (UNIX && e.code === 'EADDRINUSE' && !retried) {
    retried = true
    if (!(await answers(PIPE))) {
      try { unlinkSync(PIPE) } catch { /* someone else removed it */ }
      log('stale_pipe_removed', { pipe: PIPE })
      listen()
      return
    }
  }
  log('pipe_error', { code: e.code })
  process.exit(e.code === 'EADDRINUSE' ? 3 : 1)
})
// Only the file this helper made: a newer helper may already have its own at the same path.
process.on('exit', () => {
  if (UNIX && ownInode !== null) {
    try { if (statSync(PIPE).ino === ownInode) unlinkSync(PIPE) } catch { /* already gone */ }
  }
  try { if (TOKEN && readFileSync(TOKEN_FILE, 'utf8').trim() === TOKEN) unlinkSync(TOKEN_FILE) } catch { /* already gone */ }
})
for (const signal of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(signal, () => process.exit(0))
listen()
