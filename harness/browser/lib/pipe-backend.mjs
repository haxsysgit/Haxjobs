// The link from the browser tool server to the native helper that Chrome starts for the HaxJobs
// extension (Plan 009; the bridge proved in slice 1). The helper opens a named pipe; this side
// connects, says hello with the driver's name, and holds that one connection for the whole session,
// because the helper lets one driver in at a time and a reconnect per call would race its own lock.
//
// Lines of JSON both ways: {id, cmd, args} out; {id, result} or {id, error} back; events with no id,
// such as {event: "stopped", by: "owner"} when the owner presses Stop. Every failure of the link is
// one plain line for the agent, never a hang.
import net from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LinkError } from './server.mjs'

export const METHODS = ['pages', 'newPage', 'selectPage', 'closePage', 'navigate', 'snapshot', 'click', 'hover', 'drag', 'fill', 'upload', 'typeText', 'pressKey', 'waitFor', 'screenshot', 'dialog', 'evaluate', 'consoleMessages', 'consoleMessage', 'cssStyles']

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
export function defaultPipe(env = process.env, browser) {
  const b = browserOf(env, browser) // checked even when overridden, so a typo is caught
  if (env.HJ_BROWSER_PIPE) return env.HJ_BROWSER_PIPE
  const base = BROWSERS[b].pipe + (env.HJ_BROWSER_PIPE_SUFFIX || '')
  return process.platform === 'win32' ? `\\\\.\\pipe\\${base}` : join(tmpdir(), `${base}.sock`)
}

const notRunning = (b) => `The HaxJobs browser extension is not running: open ${BROWSERS[b].name} and check the extension is on in ${BROWSERS[b].page}.`
const STOPPED = 'Stopped by the owner. The browser stays detached until a new session starts; tell the owner where the work stopped.'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// One minute and a few seconds: the extension's alarm reconnects within a minute (slice 1: 21 s).
export function pipeBackend({ browser = 'chrome', path = defaultPipe(process.env, browser), driver = 'agent', label = driver, returnWaitMs = 65000, retryMs = 1000 } = {}) {
  const NOT_RUNNING = notRunning(browser)
  let sock = null
  let connecting = null
  let everConnected = false
  let stopped = false
  let closed = false
  let nextId = 1
  const pending = new Map()

  const failAll = (msg) => { for (const p of pending.values()) p.reject(new LinkError(msg)); pending.clear() }

  function connect() {
    return new Promise((resolve, reject) => {
      const s = net.connect(path)
      let buf = '', greeted = false
      s.on('error', (e) => {
        if (!greeted) reject(Object.assign(new LinkError(NOT_RUNNING), { absent: true, code: e.code }))
      })
      s.on('connect', () => s.write(JSON.stringify({ hello: driver, label }) + '\n'))
      s.on('close', () => {
        if (!greeted) { reject(Object.assign(new LinkError(NOT_RUNNING), { absent: true })); return }
        if (sock === s) sock = null
        failAll('The browser extension went away while this call was running. Check the page with take_snapshot once it is back before trying the step again.')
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
            if (m.error === 'busy') { s.destroy(); reject(new LinkError(`The browser is in use by ${m.holder ?? 'another session'}. Wait for it to finish, or ask the owner.`)); return }
            if (m.error) { s.destroy(); reject(new LinkError(`The browser helper refused the connection: ${m.error}`)); return }
            greeted = true; everConnected = true; sock = s
            resolve()
            continue
          }
          if (m.event === 'stopped') { stopped = true; failAll(STOPPED); s.destroy(); continue }
          const p = pending.get(m.id)
          if (!p) continue
          pending.delete(m.id)
          if (m.error !== undefined) p.reject(new Error(m.error))
          else p.resolve(m.result)
        }
      })
    })
  }

  async function ensure() {
    if (stopped) throw new LinkError(STOPPED)
    if (closed) throw new LinkError('The browser link is closed.')
    if (sock && (sock.destroyed || !sock.writable)) sock = null
    if (sock) return
    if (connecting) return connecting
    connecting = (async () => {
      if (!everConnected) return connect()
      // It was here and went away: wait for the extension's reconnect, then carry on.
      const deadline = Date.now() + returnWaitMs
      for (;;) {
        try { return await connect() } catch (e) {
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
