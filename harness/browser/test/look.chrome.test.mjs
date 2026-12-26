// Plan 009 slice 4: the visible signs, in a real headless Chrome. Proofs 6 and 7 of the plan: the
// overlay takes no click but Stop's, a hostile page cannot cover or hide the pill, the cursor reaches
// the element's centre before the click lands, and Stop lets go of every tab within a second and keeps
// them let go until a new session starts. Written after overlay.js and before its wiring was tested.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore } from '../extension/core.js'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-browser-look-'))
const url = (name) => pathToFileURL(join(work, name)).href
// A plain page that records where and when a real mouse press lands.
writeFileSync(join(work, 'plain.html'), `<!doctype html><title>Plain</title><body style="margin:0;background:#fff">
<button id=b style="position:absolute;left:300px;top:200px;width:160px;height:40px">Press me</button>
<p id=out>none</p>
<script>
window.hits = []
document.getElementById('b').addEventListener('mousedown', (e) => window.hits.push({ x: e.clientX, y: e.clientY, t: performance.now() }))
document.getElementById('b').addEventListener('click', () => { document.getElementById('out').textContent = 'pressed' })
document.addEventListener('click', (e) => { window.lastClickTarget = e.target.tagName })
</script></body>`)
// A page that tries everything to cover or hide an overlay.
writeFileSync(join(work, 'hostile.html'), `<!doctype html><title>Hostile</title>
<style>
  body { display: none !important; }
  haxjobs-overlay { display: none !important; visibility: hidden !important; opacity: 0 !important; }
  * { visibility: hidden !important; }
  html { filter: blur(2px); transform: scale(.5); }
</style>
<body><div id=cover style="position:fixed;inset:0;z-index:2147483647;background:red"></div></body>`)
writeFileSync(join(work, 'next.html'), '<!doctype html><title>Next</title><h1>Next page</h1>')

let chrome, core, stops = []
const worldOf = new Map()
before(async () => {
  if (!CHROME) return
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser, onStopped: (by) => stops.push(by) })
  chrome.setOnEvent((tabId, method, params) => {
    // The overlay's private world, per tab, so a test can slow its timers the way a background window does.
    if (method === 'Runtime.executionContextCreated' && params.context?.name === 'haxjobs') worldOf.set(tabId, params.context.id)
    core.onEvent(tabId, method, params)
  })
  core.startSession('Hax, HaxJobs profile')
})
after(async () => {
  if (chrome) await chrome.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})
const skip = (t) => { if (!CHROME) { t.skip('Chrome is not installed'); return true } return false }
const page = (tabId, expr) => core.evaluate(tabId, { fn: `() => ${expr}` }).then((r) => r.value)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const press = async (tabId, x, y) => {
  for (const type of ['mousePressed', 'mouseReleased']) await chrome.browser.send(tabId, 'Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
}
const buttonRef = async (tabId, name) => {
  const find = (n) => (n.name === name ? n : n.children.map(find).find(Boolean))
  return find((await core.snapshot(tabId)).root).ref
}
let plain

test('the overlay appears on a driven tab: glow in Sky, the pill naming the driver, in the top layer', async (t) => {
  if (skip(t)) return
  plain = (await core.newPage({ url: url('plain.html') })).pageId
  const s = await core.overlayState(plain)
  assert.equal(s.mounted, true)
  assert.equal(s.open, true, 'in the top layer')
  assert.equal(s.glowOn, true)
  assert.match(s.glow, /rgba?\(14, 165, 233/)
  assert.equal(s.label, 'for Hax, HaxJobs profile')
  assert.ok(s.pill.width > 150 && s.pill.y > 1400, 'the pill sits at the bottom')
  assert.equal(await page(plain, 'typeof window.__hj'), 'undefined', 'the page cannot see the overlay\'s code')
  assert.equal(await page(plain, 'typeof window.__hjStop'), 'undefined', 'the page cannot call Stop')
})

// Slice 7 drill finding (2026-11-14): the pill and its Stop button showed in take_snapshot, so an agent
// could see the owner's Stop and press it. The agent's view of the page leaves the overlay out.
test('the agent\'s snapshot leaves out the pill and its Stop button', async (t) => {
  if (skip(t)) return
  assert.equal((await core.overlayState(plain)).mounted, true)
  const names = []
  const walk = (n) => { names.push(`${n.role} ${n.name}`); n.children.forEach(walk) }
  walk((await core.snapshot(plain)).root)
  assert.ok(names.some((n) => n.includes('Press me')), 'the page itself is still read')
  for (const hidden of ['HaxJobs is working', 'for Hax', 'button Stop']) {
    assert.ok(!names.some((n) => n.includes(hidden)), `"${hidden}" is not in the snapshot`)
  }
})

test('the glow shows in the pixels at the edge of the page, not in the middle', async (t) => {
  if (skip(t)) return
  assert.equal(await page(plain, 'document.querySelectorAll("haxjobs-overlay").length'), 1, 'one overlay, not two')
  // The glow fades in over 200 ms. On a busy machine (the whole suite runs several Chromes at once)
  // the fade can finish later, so the test reads the pixels again until the edge is Sky, for up to
  // 2 seconds, and reports every reading if it never is.
  const read = async () => {
    const { data } = await core.screenshot(plain, {})
    return page(plain, `new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); const at = (x, y) => [...g.getImageData(x, y, 1, 1).data].slice(0, 3); res({ line: at(0, 700), edge: at(8, 700), middle: at(640, 700) }) }; i.src = 'data:image/png;base64,${data}' })`)
  }
  const readings = []
  let px
  for (const t0 = Date.now(); Date.now() - t0 < 2000;) {
    px = await read()
    readings.push(px.line)
    if (px.line[2] - px.line[0] > 120) break
    await sleep(150)
  }
  // The solid line at the very edge is Sky; the soft glow inside it is tinted, and how strong it looks
  // is the owner's call (slice 4 review). These only prove it is there.
  assert.ok(px.line[2] - px.line[0] > 120, `edge line never Sky within 2 s; readings ${JSON.stringify(readings)}`)
  assert.ok(px.line[2] - px.line[0] > 120, `edge line ${px.line} is Sky`)
  assert.ok(px.edge[2] - px.edge[0] > 20, `glow ${px.edge} is tinted blue`)
  assert.deepEqual(px.middle, [255, 255, 255], 'the middle of the page is untouched')
})

test('the overlay takes no click: a press on the page lands on the page', async (t) => {
  if (skip(t)) return
  assert.equal(await page(plain, 'document.elementFromPoint(380, 220).id'), 'b')
  await press(plain, 380, 220)
  assert.equal(await page(plain, 'document.getElementById("out").textContent'), 'pressed')
  assert.match(await page(plain, 'document.elementFromPoint(5, 700).tagName'), /^(BODY|HTML)$/, 'the glow at the edge lets clicks through')
})

test('only the pill takes clicks, and the page never hears them', async (t) => {
  if (skip(t)) return
  const s = await core.overlayState(plain)
  const cx = s.pill.x + 20, cy = s.pill.y + s.pill.height / 2
  assert.equal(await page(plain, `document.elementFromPoint(${cx}, ${cy}).tagName`), 'HAXJOBS-OVERLAY')
  await page(plain, 'window.lastClickTarget = null')
  await press(plain, cx, cy)
  assert.equal(await page(plain, 'window.lastClickTarget'), null, 'the click on the pill did not reach the page')
  assert.deepEqual(stops, [], 'pressing the pill, not Stop, stops nothing')
})

test('the cursor reaches the element\'s centre before the click lands (proof 7)', async (t) => {
  if (skip(t)) return
  await page(plain, 'window.hits = []')
  await core.click(plain, await buttonRef(plain, 'Press me'))
  const s = await core.overlayState(plain)
  const hit = (await page(plain, 'window.hits'))[0]
  const arrived = s.arrivals.at(-1)
  assert.ok(Math.abs(arrived.x - 380) < 1 && Math.abs(arrived.y - 220) < 1, `cursor at ${arrived.x}, ${arrived.y}`)
  assert.ok(Math.abs(hit.x - 380) < 1 && Math.abs(hit.y - 220) < 1, `press at ${hit.x}, ${hit.y}`)
  assert.ok(arrived.at <= hit.t, `the cursor arrived at ${arrived.at.toFixed(1)} ms, the press at ${hit.t.toFixed(1)} ms`)
  assert.equal(s.cursor.shown, true)
})

// Slice 7 drill (2026-11-14): with Chrome behind the DSH window, every click and fill took about five
// seconds, because the cursor's glide waits on a page timer that Chrome slows there. The look never
// holds up the work: a slow glide is cut short and the action goes ahead.
test('a slowed overlay timer does not hold up a click', async (t) => {
  if (skip(t)) return
  await core.overlayState(plain) // make sure the world exists
  const ctx = worldOf.get(plain)
  assert.ok(ctx, 'the overlay world was seen')
  const slow = 'globalThis.__realST ??= setTimeout; globalThis.setTimeout = (f, ms) => __realST(f, ms > 0 ? 5000 : 0)'
  await chrome.browser.send(plain, 'Runtime.evaluate', { expression: slow, contextId: ctx })
  try {
    const t0 = Date.now()
    await core.click(plain, await buttonRef(plain, 'Press me'))
    const ms = Date.now() - t0
    assert.ok(ms < 1500, `the click took ${ms} ms`)
  } finally {
    await chrome.browser.send(plain, 'Runtime.evaluate', { expression: 'globalThis.setTimeout = __realST', contextId: ctx }).catch(() => {})
  }
})

// Slice 8 (Exampleco18 runs, 2026-11-14): with Chrome behind another window, Input.dispatchMouseEvent took about
// 5 s for a click and a fill. A mouse move is a continuous event Chrome holds for the next frame, and a window
// nobody can see paints no frames; the press that follows is discrete and goes at once, taking the move with
// it. So the move is sent but not waited on for more than a moment.
test('a mouse move the hidden window holds back does not hold up a click or a fill', async (t) => {
  if (skip(t)) return
  const real = chrome.browser.send
  chrome.browser.send = async (tabId, method, params) => {
    if (method === 'Input.dispatchMouseEvent' && params?.type === 'mouseMoved') await sleep(3000)
    return real.call(chrome.browser, tabId, method, params)
  }
  try {
    await page(plain, '(document.getElementById("out").textContent = "waiting")')
    const t0 = Date.now()
    await core.click(plain, await buttonRef(plain, 'Press me'))
    const ms = Date.now() - t0
    assert.ok(ms < 1200, `the click took ${ms} ms`)
    assert.equal(await page(plain, 'document.getElementById("out").textContent'), 'pressed', 'the click still landed')
  } finally {
    chrome.browser.send = real
  }
})

// Slice 8 live drill (Exampleco3, 2026-11-14): in a tab Chrome counts as hidden (opened in the background, or its
// window covered by another), mouse input from the debugger never reaches the page: clicks returned and
// nothing was pressed. On a hidden page the click goes to the element itself, as page events.
test('on a hidden page a click still lands, dispatched on the element', async (t) => {
  if (skip(t)) return
  await page(plain, `(() => { document.getElementById("out").textContent = "waiting"; window.__trusted = [];
    document.getElementById("b").addEventListener("mousedown", (e) => window.__trusted.push(e.isTrusted));
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" }); return 1 })()`)
  try {
    const t0 = Date.now()
    await core.click(plain, await buttonRef(plain, 'Press me'))
    assert.ok(Date.now() - t0 < 1200)
    assert.equal(await page(plain, 'document.getElementById("out").textContent'), 'pressed')
    assert.deepEqual(await page(plain, 'window.__trusted'), [false], 'one press, sent as a page event')
  } finally {
    await page(plain, '(delete document.visibilityState, 1)')
  }
  // Visible again: the real mouse is used.
  await page(plain, '(window.__trusted = [], 1)')
  await core.click(plain, await buttonRef(plain, 'Press me'))
  assert.deepEqual(await page(plain, 'window.__trusted'), [true])
})

test('while another agent waits, the pill says so on a second line, and the line goes when it stops', async (t) => {
  if (skip(t)) return
  await core.overlayState(plain)
  await core.setWaiting(['Claude Code'])
  assert.equal((await core.overlayState(plain)).waiting, 'Claude Code is waiting')
  await core.setWaiting(['Claude Code', 'Hax'])
  assert.equal((await core.overlayState(plain)).waiting, 'Claude Code and Hax are waiting')
  await core.setWaiting([])
  assert.equal((await core.overlayState(plain)).waiting, '')
})

test('a hostile page cannot cover or hide the pill (proof 7)', async (t) => {
  if (skip(t)) return
  const hostile = (await core.newPage({ url: url('hostile.html') })).pageId
  const s = await core.overlayState(hostile)
  assert.equal(s.open, true)
  assert.ok(s.pill.width > 150, 'the pill keeps its size under the page\'s styles')
  const cx = s.pill.x + 20, cy = s.pill.y + s.pill.height / 2
  assert.equal(await page(hostile, `document.elementFromPoint(${cx}, ${cy}).tagName`), 'HAXJOBS-OVERLAY', 'above the page\'s own top z-index cover')
  assert.equal(await page(hostile, 'getComputedStyle(document.querySelector("haxjobs-overlay")).display'), 'block')
  assert.equal(await page(hostile, 'getComputedStyle(document.querySelector("haxjobs-overlay")).visibility'), 'visible')
  await core.closePage(hostile)
})

test('a new page in a driven tab gets the glow back by itself', async (t) => {
  if (skip(t)) return
  await core.navigate(plain, { type: 'url', url: url('next.html') })
  let back = false
  for (let i = 0; i < 20 && !back; i++) { back = await page(plain, '!!document.querySelector("haxjobs-overlay")'); if (!back) await sleep(100) }
  assert.ok(back, 'the overlay is back after the page loaded')
  await core.navigate(plain, { type: 'back' })
})

test('Stop lets go of every tab within a second, and nothing reattaches until a new session (proof 6)', async (t) => {
  if (skip(t)) return
  const second = (await core.newPage({ url: url('next.html') })).pageId
  assert.equal(core.attached.size, 2)
  const s = await core.overlayState(plain)
  const t0 = Date.now()
  await press(plain, s.stop.x + s.stop.width / 2, s.stop.y + s.stop.height / 2)
  while (core.attached.size && Date.now() - t0 < 3000) await sleep(20)
  const took = Date.now() - t0
  assert.equal(core.attached.size, 0)
  assert.ok(took < 1000, `let go of both tabs in ${took} ms`)
  assert.deepEqual(stops, ['owner'])
  for (const tab of [plain, second]) {
    assert.equal(chrome.tabs.get(tab).sessionId, null, 'detached')
    // Read straight through CDP, since the core now refuses: the overlay is gone from the page.
    const { sessionId } = await chrome.cdp('Target.attachToTarget', { targetId: chrome.tabs.get(tab).targetId, flatten: true })
    const r = await chrome.cdp('Runtime.evaluate', { expression: '!!document.querySelector("haxjobs-overlay")', returnByValue: true }, sessionId)
    assert.equal(r.result.value, false, 'no glow or pill left behind')
    await chrome.cdp('Target.detachFromTarget', { sessionId })
  }
  await assert.rejects(core.snapshot(plain), /Stopped by the owner/)
  await assert.rejects(core.newPage({ url: url('next.html') }), /Stopped by the owner/)
  core.startSession('Claude Code')
  const s2 = await core.overlayState(plain).catch(() => null)
  assert.equal(s2, null, 'a new session does not reattach by itself')
  await core.snapshot(plain)
  assert.equal((await core.overlayState(plain)).label, 'for Claude Code', 'the pill names the new driver')
})

test('when the driver leaves, the glow fades and the tab is let go', async (t) => {
  if (skip(t)) return
  await core.endSession()
  assert.equal(core.attached.size, 0)
  const { sessionId } = await chrome.cdp('Target.attachToTarget', { targetId: chrome.tabs.get(plain).targetId, flatten: true })
  const r = await chrome.cdp('Runtime.evaluate', { expression: '!!document.querySelector("haxjobs-overlay")', returnByValue: true }, sessionId)
  assert.equal(r.result.value, false)
})
