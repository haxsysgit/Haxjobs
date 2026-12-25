// The link from the browser tool server to the native helper that Chrome starts for the HaxJobs
// extension (Plan 009; the bridge proved in slice 1). The helper opens a named pipe; this side
// connects, says hello with the driver's name, and holds that one connection for the whole session,
// because the helper lets one driver in at a time and a reconnect per call would race its own lock.
//
// Lines of JSON both ways: {id, cmd, args} out; {id, result} or {id, error} back; events with no id,
// such as {event: "stopped", by: "owner"} when the owner presses Stop. Every failure of the link is
// one plain line for the agent, never a hang.
import net from 'node:net'
import { homedir } from 'node:os'
import { join as joinPath, basename } from 'node:path'
import { readFileSync, statSync } from 'node:fs'
import { LinkError } from './server.mjs'

export const METHODS = ['pages', 'newPage', 'selectPage', 'closePage', 'navigate', 'snapshot', 'click', 'hover', 'drag', 'fill', 'selectOption', 'upload', 'typeText', 'pressKey', 'waitFor', 'waitForElement', 'waitForChange', 'digest', 'documentId', 'networkRequests', 'screenshot', 'dialog', 'evaluate', 'consoleMessages', 'consoleMessage', 'cssStyles', 'screencastStart', 'screencastFrames', 'screencastStop', 'credentialList', 'credentialRequest']

// The browsers the extension runs in (Plan 009 slice 6). Each starts its own helper, so each has its
// own pipe; Chrome keeps the name it had. `reg` is the browser's own folder under HKCU\Software.
export const BROWSERS = {
  chrome: { name: 'Chrome', pipe: 'haxjobs-browser', reg: 'Google\\Chrome', page: 'chrome://extensions' },
  edge: { name: 'Edge', pipe: 'haxjobs-browser-edge', reg: 'Microsoft\\Edge', page: 'edge://extensions' },
  brave: { name: 'Brave', pipe: 'haxjobs-browser-brave', reg: 'BraveSoftware\\Brave-Browser', page: 'brave://extensions' },
}
/** Which browser: the flag, else HJ_BROWSER_APP, else Chrome. */
export function browserOf(env = process.env, flag) {
  const b = flag || env.HJ_BROWSER_APP || 'chrome'
  if (!BROWSERS[b]) throw new Error(`unknown browser ${b}: chrome, edge or brave`)
  return b
}
/**
 * Plan 045: the helper's socket and token live in an owner-only runtime directory, not in the shared temp folder.
 * Unix uses $XDG_RUNTIME_DIR/haxjobs when the desktop provides one, else ~/.haxjobs/runtime (0700). On Windows,
 * where a pipe is a kernel name, the token sits in the same runtime folder and the pipe keeps its short name.
 * HJ_BROWSER_RUNTIME_DIR overrides the folder, and HJ_BROWSER_PIPE/HJ_BROWSER_TOKEN_FILE override the paths.
 */
export function runtimeDir(env = process.env) {
  if (env.HJ_BROWSER_RUNTIME_DIR) return env.HJ_BROWSER_RUNTIME_DIR
  if (process.platform !== 'win32' && env.XDG_RUNTIME_DIR && env.XDG_RUNTIME_DIR.trim()) return joinPath(env.XDG_RUNTIME_DIR, 'haxjobs')
  return joinPath(homedir(), '.haxjobs', 'runtime')
}
export function defaultPipe(env = process.env, browser) {
  const b = browserOf(env, browser) // checked even when overridden, so a typo is caught
  if (env.HJ_BROWSER_PIPE) return env.HJ_BROWSER_PIPE
  const base = BROWSERS[b].pipe + (env.HJ_BROWSER_PIPE_SUFFIX || '')
  return process.platform === 'win32' ? `\\\\.\\pipe\\${base}` : joinPath(runtimeDir(env), `${base}.sock`)
}
/**
 * Plan 041 S0 P0-8: the owner-only token file beside the helper's pipe. On Unix it sits beside the socket; on
 * Windows (where a pipe is not a file) it sits in the temp folder under the pipe's own name. HJ_BROWSER_TOKEN_FILE
 * overrides both for a test or a managed install. The helper writes it 0600; the driver reads it at each connect.
 */
export function tokenPathFor(pipePath, env = process.env) {
  if (env.HJ_BROWSER_TOKEN_FILE) return env.HJ_BROWSER_TOKEN_FILE
  if (process.platform !== 'win32') return `${pipePath}.token`
  return joinPath(env.HJ_BROWSER_RUNTIME_DIR || joinPath(homedir(), '.haxjobs', 'runtime'), `${basename(String(pipePath).replace(/[\\/]+$/, ''))}.token`)
}
export function readPipeToken(pipePath, env = process.env) {
  try {
    const file = tokenPathFor(pipePath, env)
    if (process.platform !== 'win32') {
      const st = statSync(file)
      if (!st.isFile() || (typeof process.getuid === 'function' && st.uid !== process.getuid()) || (st.mode & 0o077) !== 0) return null
    }
    const token = readFileSync(file, 'utf8').trim()
    return token || null
  } catch { return null }
}

const notRunning = (b) => `The HaxJobs browser extension is not running: open ${BROWSERS[b].name} and check the extension is on in ${BROWSERS[b].page}.`
const RELEASED = 'The browser was let go after a quiet spell just as this call was sent; nothing was done. Try the call again.'
// A Stop ends the task in hand, not the session (owner, 2026-11-16: "yes i want this, isnt this common sense?"). The
// calls running are refused, and so is any call in the hold that follows, so the stopped task cannot carry on; the
// first call after the hold connects again, which is how the owner's next instruction gets the browser back.
const STOPPED = 'Stopped by the owner. The task in hand is over: tell the owner where it stopped, and use the browser again only for a new instruction from them.'
const held = (s, holdS) => `Stopped by the owner ${s} s ago. The task in hand is over; the browser is held for ${holdS} s after a Stop, then comes back for the owner's next instruction.`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// One minute and a few seconds: the extension's alarm reconnects within a minute (slice 1: 21 s).
// busyWaitMs: how long a driver turned away because another agent holds the browser keeps trying (slice 8).
// The helper lets an idle holder go after 15 s once someone waits; 90 s covers a holder that finishes a
// minute of work first and stays under Hax's 120 s tool-call limit (drill, 2026-11-14: 60 s ran out 6 s early).
// stopHoldMs: how long after a Stop every call is refused (60 s: longer than an agent's retry, shorter than the owner
// reading the report and typing the next instruction).
export function pipeBackend({ browser = 'chrome', path = defaultPipe(process.env, browser), driver = 'agent', label = driver, returnWaitMs = 65000, retryMs = 1000, busyWaitMs = 90000, stopHoldMs = 60000, now = Date.now, token = null, tokenPath = null, launch = null, launchWaitMs = 25000, launchRetryMs = 500 } = {}) {
  const NOT_RUNNING = notRunning(browser)
  const tokenFile = tokenPath ?? tokenPathFor(path)
  let sock = null
  let connecting = null
  let everConnected = false
  let stopped = false
  let stoppedAt = 0
  let closed = false
  let nextId = 1
  let launchTried = false
  const pending = new Map()

  const failAll = (msg) => { for (const p of pending.values()) p.reject(new LinkError(msg)); pending.clear() }

  function connect() {
    return new Promise((resolve, reject) => {
      const s = net.connect(path)
      let buf = '', greeted = false
      s.on('error', (e) => {
        if (!greeted) reject(Object.assign(new LinkError(NOT_RUNNING), { absent: true, code: e.code }))
      })
      s.on('connect', () => {
        const auth = token ?? readPipeToken(path, { ...process.env, ...(tokenPath ? { HJ_BROWSER_TOKEN_FILE: tokenFile } : {}) })
        s.write(JSON.stringify({ hello: driver, label, ...(auth ? { token: auth } : {}) }) + '\n')
      })
      s.on('close', () => {
        if (!greeted) { reject(Object.assign(new LinkError(NOT_RUNNING), { absent: true })); return }
        if (sock === s) sock = null
        failAll(s.released ? RELEASED : 'The browser extension went away while this call was running. Check the page with take_snapshot once it is back before trying the step again.')
      })
      s.on('data', (d) => {
        buf += d
        let i
        while ((i = buf.indexOf('\n')) >= 0) {
          let m
          try { m = JSON.parse(buf.slice(0, i)) } catch { m = null }
          buf = buf.slice(i + 1)
          if (!m) continue
          if (!greeted) {
            if (m.error === 'busy') { s.destroy(); reject(Object.assign(new LinkError(`The browser is in use by ${m.holder ?? 'another session'}. Wait for it to finish, or ask the owner.`), { busy: true, holder: m.holder ?? 'another session' })); return }
            if (m.error) { s.destroy(); reject(new LinkError(`The browser helper refused the connection: ${m.error}`)); return }
            greeted = true; everConnected = true; sock = s
            resolve()
            continue
          }
          if (m.event === 'stopped') { stopped = true; stoppedAt = now(); failAll(STOPPED); s.destroy(); continue }
          // Let go for being idle: quiet; the next call says hello again.
          if (m.event === 'released') { s.released = true; continue }
          if (m.id !== undefined && m.error === 'released') { const p = pending.get(m.id); if (p) { pending.delete(m.id); p.reject(new LinkError(RELEASED)) } continue }
          const p = pending.get(m.id)
          if (!p) continue
          pending.delete(m.id)
          if (m.error !== undefined) p.reject(new Error(m.error))
          else p.resolve(m.result)
        }
      })
    })
  }

  // Connect, and while another agent holds the browser, try again every retryMs for busyWaitMs.
  async function join() {
    const t0 = Date.now()
    let waited = false
    for (;;) {
      try { return await connect() } catch (e) {
        // Plan 042 S7 follow-up: the owner's Chrome is closed. Start it once, wait for the extension helper to connect,
        // then carry on; if Chrome is already open this branch is never reached.
        if (e.absent && !everConnected && typeof launch === 'function' && !launchTried) {
          launchTried = true
          try { await launch() } catch (error) { throw new LinkError(`The browser is closed and could not be started: ${String(error?.message ?? error).slice(0, 160)}`) }
          const deadline = Date.now() + launchWaitMs
          for (;;) {
            if (stopped || closed) throw new LinkError(stopped ? STOPPED : 'The browser link is closed.')
            await sleep(launchRetryMs)
            try { return await connect() } catch (retry) {
              if (!retry.absent) throw retry
              if (Date.now() + launchRetryMs > deadline) throw new LinkError(`The browser was started but the HaxJobs extension did not connect within ${Math.round(launchWaitMs / 1000)} seconds. Check the browser window and the extension in ${BROWSERS[browser].page}.`)
            }
          }
        }
        // Once turned away as busy, a helper that is briefly gone is the extension reloading: keep waiting.
        if (e.absent && waited && Date.now() - t0 + retryMs <= busyWaitMs) { await sleep(retryMs); continue }
        if (!e.busy) throw e
        waited = true
        if (Date.now() - t0 + retryMs > busyWaitMs) {
          throw new LinkError(`The browser is in use by ${e.holder}. Waited ${Math.round((Date.now() - t0) / 1000)} s; try again later, or ask the owner.`)
        }
        await sleep(retryMs)
        if (stopped || closed) throw new LinkError(stopped ? STOPPED : 'The browser link is closed.')
      }
    }
  }

  async function ensure() {
    if (stopped) {
      const since = now() - stoppedAt
      if (since < stopHoldMs) throw new LinkError(held(Math.round(since / 1000), Math.round(stopHoldMs / 1000)))
      // The hold is over: forget the Stop, and say hello again as if new (the extension clears its own Stop then).
      stopped = false; everConnected = false
    }
    if (closed) throw new LinkError('The browser link is closed.')
    if (sock && (sock.destroyed || !sock.writable)) sock = null
    if (sock) return
    if (connecting) return connecting
    connecting = (async () => {
      if (!everConnected) return join()
      // It was here and went away: wait for the extension's reconnect, then carry on.
      const deadline = Date.now() + returnWaitMs
      for (;;) {
        try { return await join() } catch (e) {
          if (!e.absent) throw e
          if (Date.now() + retryMs > deadline) {
            throw new LinkError(`The browser extension went away and did not come back within ${Math.round(returnWaitMs / 1000)} seconds. Check ${BROWSERS[browser].name} is open and the HaxJobs extension is on.`)
          }
          await sleep(retryMs)
          if (stopped || closed) throw new LinkError(stopped ? STOPPED : 'The browser link is closed.')
        }
      }
    })()
    try { await connecting } finally { connecting = null }
  }

  async function request(cmd, args) {
    await ensure()
    const id = nextId++
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject })
      sock.write(JSON.stringify({ id, cmd, args }) + '\n')
    })
  }

  const backend = Object.fromEntries(METHODS.map((m) => [m, (...args) => request(m, args)]))
  backend.close = () => { closed = true; if (sock) sock.destroy(); sock = null }
  return backend
}
