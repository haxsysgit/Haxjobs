// Plan 038 S3: cross-origin (out-of-process) iframe support in the HaxJobs extension. A real headless Chrome opens a
// top page on 127.0.0.1 with an iframe on localhost (a different site), so Chrome makes it an OOPIF. The snapshot
// merges the frame under its owner; uids in the frame fill, click and upload through the frame's own flat CDP session.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore } from '../extension/core.js'
import { createBrowserServer } from '../lib/server.mjs'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-frames-'))
const apps = join(work, 'campaign', 'applications')
mkdirSync(join(apps, 'role'), { recursive: true })
const cv = join(apps, 'role', 'cv.pdf')
writeFileSync(cv, '%PDF-1.4 test')
let httpServer, chrome, core, server, pageId

const call = async (name, args = {}) => {
  const r = await server.call(name, args)
  return { ...r, text: (r.content ?? []).filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
}
const uidOf = (text, label, role) => text.split('\n').find((l) => l.includes(` ${role} "${label}"`))?.match(/uid=(\S+)/)?.[1] ?? null

before(async () => {
  if (!CHROME) return
  httpServer = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html')
    const port = httpServer.address().port
    if (req.url === '/top') {
      res.end(`<!doctype html><title>Frame fixture</title><h1>Top page</h1><input id=top-name aria-label="Top field"><iframe title="Child" src="http://localhost:${port}/frame"></iframe>`)
    } else if (req.url === '/cred-top') {
      res.end(`<!doctype html><title>Credential top</title><h1>Credential top</h1><input id=top-pw type=password aria-label="Top password"><iframe title="Cred frame" src="http://localhost:${port}/cred-frame"></iframe>`)
    } else if (req.url === '/cred-frame') {
      res.end(`<!doctype html><title>Cred frame</title><h1>Cred frame</h1><label for=frame-pw>Frame password</label><input id=frame-pw type=password>`)
    } else {
      res.end(`<!doctype html><title>Child frame</title><h1>Child frame</h1><label for=f>Frame field</label><input id=f><button type="button" id=b onclick="this.textContent='Frame clicked'">Frame button</button><label for=up>Frame CV</label><input id=up type=file>`)
    }
  })
  await new Promise((r) => httpServer.listen(0, '0.0.0.0', r))
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser, onStopped: () => {} })
  chrome.setOnEvent((tabId, method, params, sessionId) => core.onEvent(tabId, method, params, sessionId))
  server = createBrowserServer({ backend: core, roots: [apps], human: null, tempDir: join(work, 'tmp'), driver: 'test' })
})
after(async () => {
  if (chrome) await chrome.close()
  httpServer?.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})
const needsChrome = (t) => { if (!CHROME) { t.skip('Chrome is not installed'); return true } return false }

test('038 S3: a cross-origin iframe is in the snapshot, and its fields, buttons and upload work through their own session', async (t) => {
  if (needsChrome(t)) return
  const url = `http://127.0.0.1:${httpServer.address().port}/top`
  const opened = await call('new_page', { url })
  assert.equal(opened.isError, false, opened.text)
  pageId = Number(opened.text.match(/^(\d+):/m)?.[1])
  await new Promise((r) => setTimeout(r, 500))
  const snap = await call('take_snapshot', { pageId })
  assert.equal(snap.isError, false, snap.text)
  assert.match(snap.text, /Top page/)
  assert.match(snap.text, /Iframe "Child"/)
  assert.match(snap.text, /Frame field/)
  assert.match(snap.text, /Frame button/)
  const frameId = snap.text.match(/RootWebArea "Child frame"[^\n]*frameId="([^"]+)"/)?.[1]
  assert.ok(frameId, 'the child frame exposes its frameId for frame-scoped tools')
  const title = await call('evaluate_script', { pageId, function: '() => document.title', frameId })
  assert.equal(title.isError, false, title.text)
  assert.match(title.text, /Child frame/)
  const field = uidOf(snap.text, 'Frame field', 'textbox')
  const button = uidOf(snap.text, 'Frame button', 'button')
  const cvField = uidOf(snap.text, 'Frame CV', 'button')
  assert.ok(field && button && cvField, snap.text)
  const filled = await call('fill_form', { pageId, elements: [{ uid: field, value: 'Hello cross-origin frame' }] })
  assert.equal(filled.isError, false, filled.text)
  const clicked = await call('click', { pageId, uid: button })
  assert.equal(clicked.isError, false, clicked.text)
  const uploaded = await call('upload_file', { pageId, uid: cvField, filePaths: [cv] })
  assert.equal(uploaded.isError, false, uploaded.text)
  const after = await call('take_snapshot', { pageId })
  assert.match(after.text, /Frame clicked/)
  assert.match(after.text, /Hello cross-origin frame/)
  assert.match(after.text, /cv\.pdf/)
})

test('S0 P0-8: a credential fill checks the destination frame origin, not just the top-level host', async (t) => {
  if (needsChrome(t)) return
  const url = `http://127.0.0.1:${httpServer.address().port}/cred-top`
  const opened = await call('new_page', { url })
  assert.equal(opened.isError, false, opened.text)
  const credPage = Number(opened.text.match(/^(\d+): .*\[selected\]$/m)?.[1])
  await new Promise((r) => setTimeout(r, 500))
  const snap = await call('take_snapshot', { pageId: credPage })
  assert.equal(snap.isError, false, snap.text)
  const frameId = snap.text.match(/RootWebArea "Cred frame"[^\n]*frameId="([^"]+)"/)?.[1]
  assert.ok(frameId, 'the cross-origin frame is in the snapshot')
  const topPw = uidOf(snap.text, 'Top password', 'textbox')
  const framePw = uidOf(snap.text, 'Frame password', 'textbox')
  assert.ok(topPw && framePw, snap.text)
  const root = (await core.snapshot(credPage)).root
  const find = (n, pred) => (pred(n) ? n : n.children.map((c) => find(c, pred)).find(Boolean))
  const pwOf = (name) => find(root, (n) => n.props?.password && n.name === name)?.ref
  const topRef = pwOf('Top password')
  const frameRef = pwOf('Frame password')
  assert.ok(topRef && frameRef, 'both password fields are marked')
  // Same-origin top field: the credential for 127.0.0.1 may be typed there.
  await core.fill(credPage, topRef, 'top-secret-1', { credential: true, host: '127.0.0.1' })
  assert.equal(await core.evaluate(credPage, { fn: '() => document.getElementById("top-pw").value' }).then((r) => r.value), 'top-secret-1')
  // The cross-origin frame is on localhost, not 127.0.0.1: the credential is refused and nothing is typed.
  await assert.rejects(core.fill(credPage, frameRef, 'wrong-origin-secret', { credential: true, host: '127.0.0.1' }), /destination frame is on localhost, not 127\.0\.0\.1/)
  assert.equal(await core.evaluate(credPage, { fn: '() => document.getElementById("frame-pw").value', frameId }).then((r) => r.value), '')
  // The same field accepts a credential whose host does match the frame's actual origin.
  await core.fill(credPage, frameRef, 'right-origin-secret', { credential: true, host: 'localhost' })
  assert.equal(await core.evaluate(credPage, { fn: '() => document.getElementById("frame-pw").value', frameId }).then((r) => r.value), 'right-origin-secret')
})
