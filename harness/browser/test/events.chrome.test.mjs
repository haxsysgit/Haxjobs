// Plan 038 S5: bounded redacted network capture, console preserved across navigation, and frame-aware waits, all
// against a real local server and headless Chrome.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore } from '../extension/core.js'
import { createBrowserServer } from '../lib/server.mjs'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-events-'))
let httpServer, chrome, core, server

const call = async (name, args = {}) => {
  const r = await server.call(name, args)
  return { ...r, text: (r.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
}
const pageIdOf = (text) => Number((text.match(/^(\d+): .*\[selected\]/m) ?? text.match(/^(\d+):/m))?.[1])

before(async () => {
  if (!CHROME) return
  httpServer = http.createServer((req, res) => {
    const port = httpServer.address().port
    const url = new URL(req.url, `http://127.0.0.1:${port}`)
    if (url.pathname === '/api/data') { res.setHeader('content-type', 'application/json'); res.setHeader('x-secret-header', 'HEADER_SECRET'); res.end(JSON.stringify({ ok: true, body: 'BODY_SECRET' })); return }
    if (url.pathname === '/api/forbidden') { res.statusCode = 403; res.end('no'); return }
    res.setHeader('content-type', 'text/html')
    if (url.pathname === '/events') {
      res.end(`<!doctype html><title>Events page</title><h1>Events page</h1><button id=change type=button>Change status</button><p id=status>waiting</p><iframe title="Child" src="http://localhost:${port}/frame"></iframe>
<script>
console.log('before load')
setTimeout(() => console.log('before later'), 120)
fetch('/api/data?token=SECRETTOKEN123456789012345678901234567890&email=alice@example.test').then((r) => r.text()).catch(() => {})
fetch('/api/forbidden?key=VERYSECRET').catch(() => {})
const img = new Image(); img.src = 'http://127.0.0.1:1/fail.png?token=FAILSECRET'
document.getElementById('change').addEventListener('click', () => setTimeout(() => { document.getElementById('status').textContent = 'changed now' }, 350))
</script>`)
    } else if (url.pathname === '/frame') {
      res.end(`<!doctype html><title>Child frame</title><p>Child ready</p>`)
    } else {
      res.end(`<!doctype html><title>Next page</title><h1>Next page</h1><script>console.log('after navigation')</script>`)
    }
  })
  await new Promise((r) => httpServer.listen(0, '0.0.0.0', r))
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser, onStopped: () => {} })
  chrome.setOnEvent((tabId, method, params, sessionId) => core.onEvent(tabId, method, params, sessionId))
  server = createBrowserServer({ backend: core, roots: [], human: null, tempDir: join(work, 'tmp'), driver: 'test' })
})
after(async () => {
  if (chrome) await chrome.close()
  httpServer?.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})
const needsChrome = (t) => { if (!CHROME) { t.skip('Chrome is not installed'); return true } return false }

test('038 S5: network capture is bounded and redacted; console survives navigation', async (t) => {
  if (needsChrome(t)) return
  const port = httpServer.address().port
  const opened = await call('new_page', { url: `http://127.0.0.1:${port}/events` })
  const pageId = pageIdOf(opened.text)
  await new Promise((r) => setTimeout(r, 900))
  const net = await call('network_requests', { pageId })
  assert.equal(net.isError, false, net.text)
  assert.match(net.text, /## Network requests \(redacted metadata/) 
  assert.match(net.text, /200 GET http:\/\/127\.0\.0\.1:\d+\/api\/data \(fetch/)
  assert.match(net.text, /403 GET http:\/\/127\.0\.0\.1:\d+\/api\/forbidden \(fetch/)
  assert.match(net.text, /FAILED GET http:\/\/127\.0\.0\.1:1\/fail\.png/)
  for (const secret of ['SECRETTOKEN', 'alice@example.test', 'VERYSECRET', 'FAILSECRET', 'BODY_SECRET', 'HEADER_SECRET']) assert.ok(!net.text.includes(secret), `network output leaked ${secret}`)
  assert.doesNotMatch(net.text, /\?token=|\?key=|\?email=/)

  const before = await call('list_console_messages', { pageId })
  assert.match(before.text, /before later/)
  assert.doesNotMatch(before.text, /after navigation/)
  const nav = await call('navigate_page', { pageId, url: `http://127.0.0.1:${port}/next` })
  assert.equal(nav.isError, false, nav.text)
  await new Promise((r) => setTimeout(r, 400))
  const current = await call('list_console_messages', { pageId })
  assert.match(current.text, /after navigation/)
  assert.doesNotMatch(current.text, /before later/, 'default console list is this load only')
  const preserved = await call('list_console_messages', { pageId, includePreservedMessages: true })
  assert.match(preserved.text, /before later/)
  assert.match(preserved.text, /after navigation/)
})

test('038 S5: waits cover delayed elements, page changes and OOPIF text', async (t) => {
  if (needsChrome(t)) return
  const port = httpServer.address().port
  const opened = await call('new_page', { url: `http://127.0.0.1:${port}/events` })
  const pageId = pageIdOf(opened.text)

  // Schedule the delayed element after the page is open, so the wait is deterministic (not a page-load race).
  await call('evaluate_script', { pageId, function: `() => { setTimeout(() => { const p = document.createElement('p'); p.id = 'late'; p.textContent = 'Late element'; document.body.appendChild(p) }, 700) }` })
  const t0 = Date.now()
  const el = await call('wait_for_element', { pageId, selector: '#late', timeout: 4000 })
  assert.equal(el.isError, false, el.text)
  assert.match(el.text, /Appeared: <p> "Late element"/)
  assert.ok(Date.now() - t0 >= 400, 'wait_for_element should wait for the delayed element')

  let snap = await call('take_snapshot', { pageId })
  let frameId = snap.text.match(/RootWebArea "Child frame"[^\n]*frameId="([^"]+)"/)?.[1]
  for (let i = 0; i < 12 && !frameId; i++) { await new Promise((r) => setTimeout(r, 200)); snap = await call('take_snapshot', { pageId }); frameId = snap.text.match(/RootWebArea "Child frame"[^\n]*frameId="([^"]+)"/)?.[1] }
  assert.ok(frameId, 'child frame has a frameId: ' + snap.text.slice(0, 800))
  await call('evaluate_script', { pageId, frameId, function: `() => { setTimeout(() => { const p = document.createElement('p'); p.id = 'frame-late'; p.textContent = 'Frame ready'; document.body.appendChild(p) }, 700) }` })
  const t1 = Date.now()
  const frameWait = await call('wait_for', { pageId, text: 'Frame ready', timeout: 5000 })
  assert.equal(frameWait.isError, false, frameWait.text)
  assert.match(frameWait.text, /Found "Frame ready"/)
  assert.ok(Date.now() - t1 >= 400, 'wait_for should search a cross-origin frame and wait for the text')
  const frameEl = await call('wait_for_element', { pageId, selector: '#frame-late', frameId })
  assert.equal(frameEl.isError, false, frameEl.text)
  assert.match(frameEl.text, new RegExp(`in frame ${frameId}`))

  const fresh = await call('take_snapshot', { pageId })
  const status = fresh.text.match(/uid=(\S+) \S+ "Change status"/)?.[1]
  assert.ok(status, 'Change status button uid')
  const clicked = await call('click', { pageId, uid: status })
  assert.equal(clicked.isError, false, clicked.text)
  const t2 = Date.now()
  const change = await call('wait_for_change', { pageId, timeout: 4000 })
  assert.equal(change.isError, false, change.text)
  assert.match(change.text, /The page changed/)
  assert.ok(Date.now() - t2 >= 150, 'wait_for_change should wait for the delayed DOM change')
  const after = await call('take_snapshot', { pageId })
  assert.match(after.text, /changed now/)
})
