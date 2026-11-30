// Plan 013.5 L: a recording made by the extension's core in a real headless Chrome, through the server. Skipped when
// Chrome is not installed.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore } from '../extension/core.js'
import { createBrowserServer } from '../lib/server.mjs'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-cast-chrome-'))
const PAGE = pathToFileURL(join(work, 'ticker.html')).href
writeFileSync(join(work, 'ticker.html'), `<!doctype html><title>Ticker</title><h1 id=t>0</h1>
<script>let n = 0; setInterval(() => { document.getElementById('t').textContent = ++n; document.body.style.background = n % 2 ? '#fff' : '#eef' }, 100)</script>`)
const recordDir = join(work, 'recordings')
let chrome, core, server

before(async () => {
  if (!CHROME) return
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser })
  chrome.setOnEvent((tabId, method, params) => core.onEvent(tabId, method, params))
  server = createBrowserServer({ backend: core, human: null, recordDir, sessionId: 'chrome-test', pullMs: 300, ffmpeg: () => false })
})
after(async () => { if (chrome) await chrome.close(); rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) })
const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: r.content.map((c) => c.text).join('\n') } }

test('a changing page is recorded frame by frame and plays back from its folder', async (t) => {
  if (!CHROME) { t.skip('Chrome is not installed'); return }
  await call('new_page', { url: PAGE })
  const pageId = (await core.pages())[0].pageId
  const start = await call('screencast_start', { pageId })
  assert.equal(start.isError, false, start.text)
  await new Promise((r) => setTimeout(r, 2500))
  const stop = await call('screencast_stop', { pageId })
  assert.equal(stop.isError, false, stop.text)
  const [dir] = readdirSync(recordDir).filter((d) => d.includes('chrome-test'))
  const jpgs = readdirSync(join(recordDir, dir)).filter((f) => f.endsWith('.jpg'))
  assert.ok(jpgs.length >= 3, `only ${jpgs.length} frames`)
  const first = readFileSync(join(recordDir, dir, jpgs[0]))
  assert.equal(first[0], 0xff, 'a JPEG file')
  assert.equal(first[1], 0xd8)
  assert.match(readFileSync(join(recordDir, dir, 'frames.js'), 'utf8'), new RegExp(`"${jpgs.at(-1)}"`))
})
