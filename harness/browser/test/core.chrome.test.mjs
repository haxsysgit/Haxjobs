// Plan 009 slice 3: the extension's core against a real headless Chrome and a local page in the
// system temp folder, through the slice 2 server, so the whole path from tool call to CDP runs. Written
// with the code (not before it). Skipped when Chrome is not installed.
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { findChrome } from '../../../hj/lib/pack.mjs'
import { createCore, dayTitle } from '../extension/core.js'
import { createBrowserServer } from '../lib/server.mjs'
import { launch } from './chrome-cdp.mjs'

const CHROME = process.env.HJ_CHROME || findChrome()
const work = mkdtempSync(join(tmpdir(), 'hax-browser-page-'))
const apps = join(work, 'campaign', 'applications')
mkdirSync(join(apps, 'role'), { recursive: true })
const cv = join(apps, 'role', 'cv.pdf')
writeFileSync(cv, '%PDF-1.4 test')
writeFileSync(join(work, 'secret.txt'), 'no')
const FORM = pathToFileURL(join(work, 'form.html')).href
const NEXT = pathToFileURL(join(work, 'next.html')).href
writeFileSync(join(work, 'form.html'), `<!doctype html><html><head><title>Test application</title></head><body>
<h1>Forward Deployed Engineer</h1>
<form onsubmit="event.preventDefault()">
<label for=name>Name*</label><input id=name required>
<label for=email>Email*</label><input id=email type=email required>
<label for=pw>Password</label><input id=pw type=password>
<label for=cv>Resume*</label><input id=cv type=file required>
<label for=country>Country</label><select id=country><option value="">Pick one</option><option value=uk>United Kingdom</option><option value=ie>Ireland</option></select>
<label for=why>Why us?</label><textarea id=why></textarea>
<label><input type=checkbox id=agree> I agree</label>
<textarea name=trap style="display:none"></textarea>
<button type=button id=more onclick="this.textContent='Added'">Add another</button>
<button type=button id=ask onclick="document.getElementById('status').textContent = confirm('Really send?') ? 'accepted' : 'dismissed'">Ask</button>
<button type=submit>SUBMIT APPLICATION</button>
</form>
<p id=status>Waiting</p>
<iframe title="Extra" srcdoc="<label for=f>In frame</label><input id=f>"></iframe>
<script>console.log('page ready')</script>
</body></html>`)
writeFileSync(join(work, 'next.html'), '<!doctype html><title>Next page</title><h1>Second page</h1>')

let chrome, core, server, stops = []
const call = async (name, args = {}) => {
  const r = await server.call(name, args)
  return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
}
const uidOf = (text, label, role = '\\S+') => text.match(new RegExp(`uid=(\\S+) ${role} "${label.replace(/[*?]/g, '\\$&')}"`))?.[1]
const value = (pageId, expr) => core.evaluate(pageId, { fn: `() => ${expr}` }).then((r) => r.value)
let page

before(async () => {
  if (!CHROME) return
  chrome = await launch(CHROME)
  core = createCore({ browser: chrome.browser, onStopped: (by) => stops.push(by) })
  chrome.setOnEvent((tabId, method, params) => core.onEvent(tabId, method, params))
  server = createBrowserServer({ backend: core, roots: [apps], tempDir: join(work, 'tmp') })
})
after(async () => {
  if (chrome) await chrome.close()
  rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})
const needsChrome = (t) => { if (!CHROME) { t.skip('Chrome is not installed'); return true } return false }

test('new_page opens the form in the day\'s group, in blue, and attaches', async (t) => {
  if (needsChrome(t)) return
  const r = await call('new_page', { url: FORM })
  assert.equal(r.isError, false, r.text)
  page = (await core.pages())[0].pageId
  assert.match(r.text, new RegExp(`${page}: file:.*form\\.html \\[selected\\]`))
  const groups = [...chrome.groups.values()]
  assert.deepEqual(groups, [{ title: dayTitle(new Date()), color: 'blue' }])
  assert.ok(core.attached.has(page))
})

test('take_snapshot reads the form like chrome-devtools-mcp: names, required marks, frames; no hidden trap', async (t) => {
  if (needsChrome(t)) return
  const r = await call('take_snapshot', { pageId: page })
  assert.equal(r.isError, false, r.text)
  const s = r.text
  assert.match(s, /^uid=\d+_0 RootWebArea "Test application" url="file:/m)
  assert.match(s, /heading "Forward Deployed Engineer" level="1"/)
  assert.match(s, /textbox "Name\*" required/)
  assert.match(s, /textbox "Email\*" required/)
  assert.match(s, /textbox "Password" password/)
  assert.match(s, /combobox "Country"/)
  assert.match(s, /checkbox "I agree"/)
  assert.match(s, /button "SUBMIT APPLICATION"/)
  assert.match(s, /textbox "In frame"/, 'a same-process frame is read into the same tree')
  assert.equal((s.match(/textbox/g) ?? []).length, 5, 'Name, Email, Password, Why us?, In frame: the hidden trap is not there')
  assert.ok(uidOf(s, 'Resume*'), 'the file input is listed by its label')
})

test('fill, fill_form and click change the real page', async (t) => {
  if (needsChrome(t)) return
  const s = (await call('take_snapshot', { pageId: page })).text
  let r = await call('fill', { pageId: page, uid: uidOf(s, 'Name*'), value: 'Ada Lovelace' })
  assert.equal(r.isError, false, r.text)
  r = await call('fill_form', { pageId: page, elements: [
    { uid: uidOf(s, 'Email*'), value: 'ada@example.com' },
    { uid: uidOf(s, 'Country'), value: 'United Kingdom' },
    { uid: uidOf(s, 'Why us?'), value: 'I like forms.' },
    { uid: uidOf(s, 'I agree'), value: 'true' },
  ] })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("name").value'), 'Ada Lovelace')
  assert.equal(await value(page, 'document.getElementById("email").value'), 'ada@example.com')
  assert.equal(await value(page, 'document.getElementById("country").value'), 'uk')
  assert.equal(await value(page, 'document.getElementById("why").value'), 'I like forms.')
  assert.equal(await value(page, 'document.getElementById("agree").checked'), true)
  // Filling again replaces the text rather than adding to it.
  await call('fill', { pageId: page, uid: uidOf(s, 'Name*'), value: 'Ada King' })
  assert.equal(await value(page, 'document.getElementById("name").value'), 'Ada King')
  r = await call('click', { pageId: page, uid: uidOf(s, 'Add another') })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("more").textContent'), 'Added')
})

test('a password field is never typed into, by fill or by type_text', async (t) => {
  if (needsChrome(t)) return
  const s = (await call('take_snapshot', { pageId: page })).text
  let r = await call('fill', { pageId: page, uid: uidOf(s, 'Password'), value: 'x' })
  assert.equal(r.isError, true)
  await core.evaluate(page, { fn: '() => document.getElementById("pw").focus()' })
  r = await call('type_text', { pageId: page, text: 'secret' })
  assert.equal(r.isError, true)
  assert.match(r.text, /password field/)
  assert.equal(await value(page, 'document.getElementById("pw").value'), '')
  // Straight to the core, past the server: the core refuses too.
  const pwRef = (await core.snapshot(page)).root
  const find = (n) => (n.props?.password ? n : n.children.map(find).find(Boolean))
  await assert.rejects(core.fill(page, find(pwRef).ref, 'x'), /password field/)
})

test('Plan 013.6 + S0 P0-8: a credential fill needs a verified web origin, and only into a password field', async (t) => {
  if (needsChrome(t)) return
  const root = (await core.snapshot(page)).root
  const find = (n, pred) => (pred(n) ? n : n.children.map((c) => find(c, pred)).find(Boolean))
  const pwRef = find(root, (n) => n.props?.password)?.ref
  const nameRef = find(root, (n) => n.role === 'textbox' && n.name === 'Name*')?.ref
  await assert.rejects(core.fill(page, pwRef, 's3cret-pass!', { credential: true }), /needs the credential's site host/)
  await assert.rejects(core.fill(page, pwRef, 's3cret-pass!', { credential: true, host: 'jobs.example.com' }), /origin could not be checked/)
  await assert.rejects(core.fill(page, nameRef, 'x', { credential: true, host: 'jobs.example.com' }), /only be typed into a password field/)
  assert.equal(await value(page, 'document.getElementById("pw").value'), '', 'nothing was typed')
  // The successful same-origin fill and the cross-origin refusal are in frames.chrome.test.mjs over http.
})

test('upload_file puts a campaign file in the file input; a file outside is refused', async (t) => {
  if (needsChrome(t)) return
  const s = (await call('take_snapshot', { pageId: page })).text
  let r = await call('upload_file', { pageId: page, uid: uidOf(s, 'Resume*'), filePaths: [cv] })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("cv").files[0].name'), 'cv.pdf')
  r = await call('upload_file', { pageId: page, uid: uidOf(s, 'Resume*'), filePaths: [join(work, 'secret.txt')] })
  assert.equal(r.isError, true)
  assert.match(r.text, /outside the folders uploads may come from/)
})

test('upload_file reaches a hidden file input far from its link when the page has only one; two are refused', async (t) => {
  // Plan 013.5 K, first piece (2026-11-27): Exampleco8's full application form has an "Upload CV" link and a hidden file
  // input elsewhere on the page, more than six levels away, so the upload failed with "no file input at or near".
  if (needsChrome(t)) return
  const deep = (inner, n) => (n ? `<div>${deep(inner, n - 1)}</div>` : inner)
  const far = (inputs) => `<!doctype html><title>Far upload</title><main>${deep('<a href="#" id=up>Upload CV</a>', 8)}</main>${inputs}`
  writeFileSync(join(work, 'far.html'), far('<form><input type=file id=hidden style="display:none"></form>'))
  writeFileSync(join(work, 'far2.html'), far('<input type=file id=a style="display:none"><input type=file id=b style="display:none">'))
  await call('navigate_page', { pageId: page, type: 'url', url: pathToFileURL(join(work, 'far.html')).href, leaveForm: true })
  let s = (await call('take_snapshot', { pageId: page })).text
  let r = await call('upload_file', { pageId: page, uid: uidOf(s, 'Upload CV', 'link'), filePaths: [cv] })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("hidden").files[0].name'), 'cv.pdf')
  await call('navigate_page', { pageId: page, type: 'url', url: pathToFileURL(join(work, 'far2.html')).href, leaveForm: true })
  s = (await call('take_snapshot', { pageId: page })).text
  r = await call('upload_file', { pageId: page, uid: uidOf(s, 'Upload CV', 'link'), filePaths: [cv] })
  assert.equal(r.isError, true)
  assert.match(r.text, /2 file inputs on the page/)
  await call('navigate_page', { pageId: page, type: 'url', url: FORM, leaveForm: true })
})

test('upload_file catches the file chooser a link opens with an input that exists only during the click', async (t) => {
  // Plan 013.5 K (2026-11-27): Exampleco8's "Upload CV" link makes a file input, clicks it and removes it, so no input is
  // ever on the page for upload_file to find. The chooser the click opens is caught instead, and never shown.
  if (needsChrome(t)) return
  writeFileSync(join(work, 'chooser.html'), `<!doctype html><title>Chooser</title><p id=got>none</p>
<a href="#" id=up onclick="event.preventDefault(); const i = document.createElement('input'); i.type = 'file';
i.onchange = () => { document.getElementById('got').textContent = i.files[0].name }; document.body.appendChild(i); i.click(); i.remove()">Upload CV</a>`)
  await call('navigate_page', { pageId: page, type: 'url', url: pathToFileURL(join(work, 'chooser.html')).href, leaveForm: true })
  const s = (await call('take_snapshot', { pageId: page })).text
  const r = await call('upload_file', { pageId: page, uid: uidOf(s, 'Upload CV', 'link'), filePaths: [cv] })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("got").textContent'), 'cv.pdf')
  await call('navigate_page', { pageId: page, type: 'url', url: FORM, leaveForm: true })
})

test('upload_file with drop drops the file on a drop box, as a person drags a file onto it', async (t) => {
  // 2026-11-27: Exampleco8's CV box takes a file dropped anywhere on it and posts it itself; its Upload CV button (AjaxUpload
  // 3.1) defeated the input, the far input and the chooser catch. Its "Drop files here" line is hidden until a drag, so
  // the drop is aimed at something visible inside the box: the file already there. A real drop needs no input.
  if (needsChrome(t)) return
  writeFileSync(join(work, 'drop.html'), `<!doctype html><title>Drop</title><p id=got>none</p>
<div id=box style="width:300px;height:120px;border:1px dashed"><div>Uploaded Files</div><a href="#">old-cv.pdf</a></div>
<script>const box = document.getElementById('box')
box.addEventListener('dragover', (e) => e.preventDefault())
box.addEventListener('drop', (e) => { e.preventDefault(); document.getElementById('got').textContent = [...e.dataTransfer.files].map((f) => f.name + ':' + f.size).join(',') })</script>`)
  try {
    await call('navigate_page', { pageId: page, type: 'url', url: pathToFileURL(join(work, 'drop.html')).href, leaveForm: true })
    const s = (await call('take_snapshot', { pageId: page })).text
    const r = await call('upload_file', { pageId: page, uid: uidOf(s, 'old-cv.pdf', 'link'), filePaths: [cv], drop: true })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /Dropped 1 file/)
    assert.equal(await value(page, 'document.getElementById("got").textContent'), 'cv.pdf:13')
  } finally {
    await call('navigate_page', { pageId: page, type: 'url', url: FORM, leaveForm: true })
  }
})

test('a click that opens a dialog comes back at once; the dialog is dismissed, never accepted', async (t) => {
  if (needsChrome(t)) return
  const s = (await call('take_snapshot', { pageId: page })).text
  let r = await call('click', { pageId: page, uid: uidOf(s, 'Ask') })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /A dialog opened: "Really send\?"/)
  r = await call('handle_dialog', { pageId: page, action: 'accept' })
  assert.equal(r.isError, true)
  await assert.rejects(core.dialog(page, { action: 'accept' }), /only dismissing/)
  r = await call('handle_dialog', { pageId: page, action: 'dismiss' })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("status").textContent'), 'dismissed')
})

test('wait_for, press_key, screenshot, console and styles work on the real page', async (t) => {
  if (needsChrome(t)) return
  const s = (await call('take_snapshot', { pageId: page })).text
  assert.equal((await call('wait_for', { pageId: page, text: ['Nowhere', 'Second', 'dismissed'], timeout: 3000 })).isError, false)
  const late = await call('wait_for', { pageId: page, text: ['Nowhere'], timeout: 500 })
  assert.equal(late.isError, true)
  assert.match(late.text, /none of "Nowhere" appeared/)
  await call('fill', { pageId: page, uid: uidOf(s, 'Name*'), value: 'Ada' })
  assert.equal((await call('press_key', { pageId: page, key: 'Tab' })).isError, false)
  assert.equal(await value(page, 'document.activeElement.id'), 'email')
  const shot = await call('take_screenshot', { pageId: page })
  assert.equal(shot.isError, false, shot.text)
  assert.ok(Buffer.from(shot.content.find((c) => c.type === 'image').data, 'base64').subarray(1, 4).toString() === 'PNG')
  const el = await call('take_screenshot', { pageId: page, uid: uidOf(s, 'SUBMIT APPLICATION') })
  assert.equal(el.isError, false, el.text)
  assert.match((await call('list_console_messages', { pageId: page })).text, /\[log\] page ready/)
  assert.match((await call('get_css_styles', { pageId: page, uid: uidOf(s, 'Name*') })).text, /"font-family"/)
})

// Plan 009 slice 8 (Spotify on Lever, 2026-11-14): Lever's location box fetches suggestions on key-up, and
// type_text sent one insertText with no key events, so the list stayed empty until press_key was used. Typed
// text now arrives as key presses, as a person's would; a newline is inserted, never pressed as Enter.
test('type_text sends a key down and up for every character, and never presses Enter for a newline', async (t) => {
  if (needsChrome(t)) return
  await core.evaluate(page, { fn: `() => { const i = document.createElement('textarea'); i.id = 'keys'; i.dataset.downs = 0; i.dataset.ups = 0;
    i.addEventListener('keydown', (e) => { i.dataset.downs = +i.dataset.downs + 1; if (e.key === 'Enter') i.dataset.enter = 'yes' });
    i.addEventListener('keyup', () => { i.dataset.ups = +i.dataset.ups + 1 });
    document.body.append(i); i.focus(); return true }` })
  const r = await call('type_text', { pageId: page, text: 'Lond on\nEC1' })
  assert.equal(r.isError, false, r.text)
  assert.equal(await value(page, 'document.getElementById("keys").value'), 'Lond on\nEC1')
  assert.equal(await value(page, 'document.getElementById("keys").dataset.ups'), '10', 'one key-up per character except the newline')
  assert.equal(await value(page, 'document.getElementById("keys").dataset.downs'), '10')
  assert.equal(await value(page, 'document.getElementById("keys").dataset.enter ?? "no"'), 'no')
  await core.evaluate(page, { fn: '() => { document.getElementById("keys").remove(); return true }' })
})

// Plan 012.5 S3 (proof 2): in human mode a page sees a person's input. Keys come one at a time, each held, with
// gaps in the owner's range (from 150 ms, the odd pause up to a second), capitals with Shift; the pointer travels
// several steps to a point inside the element, not its exact centre, and every event is trusted.
test('human mode: typing has uneven gaps from 150 ms, and the pointer travels a path to a varied point', async (t) => {
  if (needsChrome(t)) return
  await core.evaluate(page, { fn: `() => { window.__h = []; const i = document.createElement('input'); i.id = 'hum'; i.style = 'position:absolute;left:200px;top:300px;width:240px;height:40px';
    for (const ty of ['keydown', 'keyup', 'pointermove', 'pointerdown', 'click']) document.addEventListener(ty, (e) => window.__h.push({ ty, t: e.timeStamp, k: e.key, x: e.clientX, y: e.clientY, tr: e.isTrusted }), true);
    document.body.append(i); return true }` })
  const box = await value(page, 'JSON.stringify(document.getElementById("hum").getBoundingClientRect())').then(JSON.parse)
  const { root } = await chrome.browser.send(page, 'DOM.getDocument', { depth: 0 })
  const { nodeId } = await chrome.browser.send(page, 'DOM.querySelector', { nodeId: root.nodeId, selector: '#hum' })
  const { node } = await chrome.browser.send(page, 'DOM.describeNode', { nodeId })
  const fast = { typing: { gap_ms: [150, 380], pause_ms: [450, 1000], pause_chance: 0.12, hold_ms: [40, 110] }, pointer: { move_ms: [200, 300] } }
  await core.click(page, node.backendNodeId, { human: fast })
  await core.typeText(page, 'Hi Jane', undefined, { human: fast })
  const h = await value(page, 'window.__h')
  assert.equal(await value(page, 'document.getElementById("hum").value'), 'Hi Jane')
  assert.ok(h.every((e) => e.tr), 'every event the page saw is trusted')
  const down = h.findIndex((e) => e.ty === 'pointerdown')
  const moves = h.slice(0, down).filter((e) => e.ty === 'pointermove')
  assert.ok(moves.length >= 8, `${moves.length} pointer moves before the press`)
  const press = h[down]
  assert.ok(press.x > box.left && press.x < box.right && press.y > box.top && press.y < box.bottom, 'the press lands inside the element')
  const keys = h.filter((e) => e.ty === 'keydown' && e.k !== 'Shift').map((e) => e.t)
  const gaps = keys.slice(1).map((t, i) => t - keys[i])
  assert.equal(keys.length, 7)
  assert.ok(gaps.every((g) => g >= 150), `gaps ${gaps.map(Math.round).join(', ')} ms`)
  assert.ok(new Set(gaps.map((g) => Math.round(g / 10))).size > 2, 'the gaps are uneven')
  assert.ok(h.some((e) => e.ty === 'keydown' && e.k === 'Shift'), 'a capital is typed with Shift')
  await core.evaluate(page, { fn: '() => { document.getElementById("hum").remove(); return true }' })
})

test('S0 P0-8: the extension core itself refuses Enter and type_text submit keys in human mode', async (t) => {
  if (needsChrome(t)) return
  await core.evaluate(page, { fn: `() => { window.__enter = 0; window.__enterHandler = (e) => { if (e.key === 'Enter') window.__enter += 1 }; document.addEventListener('keydown', window.__enterHandler, true); return true }` })
  const fast = { typing: { gap_ms: [10, 20], pause_ms: [10, 20], hold_ms: [1, 2] }, pointer: { move_ms: [10, 20] } }
  await assert.rejects(core.pressKey(page, 'Enter', { human: fast }), /submit key|never presses Enter/)
  await assert.rejects(core.pressKey(page, 'Control+Enter', { human: fast }), /submit key|never presses Enter/)
  await assert.rejects(core.typeText(page, 'Hi', 'Enter', { human: fast }), /does not press a key/)
  await assert.rejects(core.typeText(page, 'Hi', 'Tab', { human: fast }), /does not press a key/)
  assert.equal(await value(page, 'window.__enter'), 0, 'no Enter key reached the page')
  await core.evaluate(page, { fn: '() => { document.removeEventListener("keydown", window.__enterHandler, true); return true }' })
})

// Plan 012.5, live Indeed run (2026-11-17): with smooth scrolling the page kept moving after the wheel step and the
// press landed on the next card down. The pointer now aims once the element has stopped, and re-aims if it moved.
test('human mode: on a smooth-scrolling list the click lands on the card asked for', async (t) => {
  if (needsChrome(t)) return
  // The page eases each wheel step over 400 ms itself, as smooth scrolling does in a real window (headless Chrome
  // jumps at once, which hid the bug).
  await core.evaluate(page, { fn: `() => { window.__picked = null;
    window.__ease = (e) => { e.preventDefault(); const from = scrollY, by = e.deltaY, t0 = performance.now();
      const step = (t) => { const k = Math.min(1, (t - t0) / 400); window.scrollTo(0, from + by * k); if (k < 1) requestAnimationFrame(step) }; requestAnimationFrame(step) };
    addEventListener('wheel', window.__ease, { passive: false });
    const list = document.createElement('div'); list.id = 'cards';
    for (let i = 0; i < 40; i++) { const b = document.createElement('button'); b.textContent = 'Card ' + i; b.style = 'display:block;width:300px;height:70px;margin:4px';
      b.onclick = () => { window.__picked = i }; list.append(b) }
    document.body.append(list); window.scrollTo({ top: 0, behavior: 'instant' }); return true }` })
  const { root } = await chrome.browser.send(page, 'DOM.getDocument', { depth: 0 })
  const { nodeId } = await chrome.browser.send(page, 'DOM.querySelector', { nodeId: root.nodeId, selector: '#cards button:nth-child(31)' })
  const { node } = await chrome.browser.send(page, 'DOM.describeNode', { nodeId })
  await core.click(page, node.backendNodeId, { human: { pointer: { move_ms: [150, 250] } } })
  assert.equal(await value(page, 'window.__picked'), 30)
  await core.evaluate(page, { fn: '() => { document.getElementById("cards").remove(); removeEventListener("wheel", window.__ease); return true }' })
})

// Plan 012.5 (owner, 2026-11-17: "less scripts, i didnt say no scripts"): a quiet read runs in a world of its own. It
// reads the page's DOM; the page's own globals are not visible to it, and nothing it sets is visible to the page.
test('human mode: a quiet read sees the DOM, and the page sees nothing of it', async (t) => {
  if (needsChrome(t)) return
  await core.evaluate(page, { fn: '() => { window.__pageSecret = "page"; return true }' })
  const r = await core.evaluate(page, { fn: '() => { window.__readerMark = 1; return { title: document.title, h1: document.querySelector("h1")?.textContent, pageGlobal: typeof window.__pageSecret } }', isolated: true })
  assert.equal(r.value.pageGlobal, 'undefined', 'the page globals are not shared')
  assert.ok(r.value.title)
  assert.equal(await value(page, 'typeof window.__readerMark'), 'undefined', 'the page cannot see what the read set')
})

// Plan 009 slice 8 (Exampleco18 rematch, 2026-11-14): two fills took 5.1 and 3.9 s with Chrome behind another
// window, after the click fix. The helper log said only "fill 5071 ms". Each slow browser call is now kept, so
// the log names the call that held a command up.
test('a browser call over the threshold is kept with its method, and handed over once', async (t) => {
  if (needsChrome(t)) return
  core.takeSlow()
  await core.evaluate(page, { fn: '() => { const end = Date.now() + 900; while (Date.now() < end) {} return 1 }' })
  const slow = core.takeSlow()
  assert.ok(slow.some((s) => /^Runtime\./.test(s.method) && s.ms >= 800), JSON.stringify(slow))
  assert.deepEqual(core.takeSlow(), [], 'handed over once')
  await core.evaluate(page, { fn: '() => 1' })
  assert.deepEqual(core.takeSlow(), [], 'a quick call is not kept')
})

test('a tab outside the group is never listed or touched; another group is not ours either', async (t) => {
  if (needsChrome(t)) return
  const own = await chrome.ownTab(NEXT)
  const listed = (await call('list_pages')).text
  assert.doesNotMatch(listed, new RegExp(`^${own}:`, 'm'))
  const r = await call('take_snapshot', { pageId: own })
  assert.equal(r.isError, true)
  assert.match(r.text, /not in the HaxJobs tab group/)
  await assert.rejects(core.snapshot(own), /not in the HaxJobs tab group/)
  assert.equal(chrome.tabs.get(own).sessionId, null, 'never attached')
  const work2 = chrome.makeGroup('Work')
  await chrome.browser.addToGroup(own, work2, {})
  await assert.rejects(core.click(own, 1), /not in the HaxJobs tab group/)
})

test('navigate, back, a new page in the same group, and close one', async (t) => {
  if (needsChrome(t)) return
  // 2026-11-29: a filled Exampleco17 form left for the owner was lost when the same tab went on to EXAMPLECO4. A page
  // holding a filled form is not left unless the call says so; the next form opens with new_page.
  // As React does (Gem, 2026-11-29), the typed value is mirrored into defaultValue: still a filled form.
  await value(page, "(['name', 'why'].forEach((id) => { const e = document.getElementById(id); e.value = 'typed'; e.defaultValue = 'typed' }), true)")
  let r = await call('navigate_page', { pageId: page, type: 'url', url: NEXT })
  assert.equal(r.isError, true, r.text)
  assert.match(r.text, /holds a filled form \(\d+ fields\).*new_page.*leaveForm/s)
  assert.match(await value(page, 'location.href'), /form\.html/, 'the form is still there')
  r = await call('navigate_page', { pageId: page, type: 'url', url: NEXT, leaveForm: true })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /next\.html/)
  r = await call('navigate_page', { pageId: page, type: 'back' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /form\.html/)
  r = await call('new_page', { url: NEXT })
  assert.equal(r.isError, false, r.text)
  const ours = await core.pages()
  assert.equal(ours.length, 2)
  assert.equal(new Set([...chrome.tabs.values()].filter((x) => ours.some((o) => chrome.tabs.get(o.pageId) === x)).map((x) => x.groupId)).size, 1, 'both in one group')
  r = await call('close_page', { pageId: ours[1].pageId })
  assert.equal(r.isError, false, r.text)
  assert.equal((await core.pages()).length, 1)
})

// 2026-11-19, the hang: a tab opened behind another was frozen by Chrome, so a script that waited on a page
// timer never finished, the call never came back, and every later call queued behind it for an hour.
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(`no answer within ${ms} ms`)), ms))])

test('a script that waits on a timer finishes on a page Chrome has frozen', async (t) => {
  if (needsChrome(t)) return
  const own = createCore({ browser: chrome.browser, scriptLimitMs: 3000 })
  const { pageId } = await own.newPage({ url: NEXT })
  await chrome.browser.send(pageId, 'Page.setWebLifecycleState', { state: 'frozen' })
  const r = await within(own.evaluate(pageId, { fn: 'async () => { await new Promise((r) => setTimeout(r, 200)); return "timer fired" }' }), 8000)
  assert.equal(r.value, 'timer fired')
  await own.detachAll()
})

test('a script that never finishes is ended at the time limit, with the reason, and the next call runs', async (t) => {
  if (needsChrome(t)) return
  const own = createCore({ browser: chrome.browser, scriptLimitMs: 1500 })
  const { pageId } = await own.newPage({ url: NEXT })
  await assert.rejects(within(own.evaluate(pageId, { fn: '() => new Promise(() => {})' }), 8000), /did not finish within 2 seconds/)
  assert.equal((await within(own.evaluate(pageId, { fn: '() => document.title' }), 8000)).value, 'Next page')
  await own.detachAll()
})

test('Cancel on Chrome\'s debugging bar is a Stop; detachAll lets go of every tab', async (t) => {
  if (needsChrome(t)) return
  core.onDetach(page, 'target_closed')
  assert.deepEqual(stops, [])
  core.onDetach(page, 'canceled_by_user')
  assert.deepEqual(stops, ['owner'])
  // Nothing reattaches until a new session starts (slice 4).
  await assert.rejects(core.snapshot(page), /Stopped by the owner/)
  core.startSession('next session')
  await core.snapshot(page)
  assert.ok(core.attached.size >= 1)
  await core.detachAll()
  assert.equal(core.attached.size, 0)
  assert.equal(chrome.tabs.get(page).sessionId, null)
})

// 2026-11-29 (owner): "the date is 30/11/26 ... the tab group of today is still open 29/11/26, dsh uses it ...
// instead of closing the tab group and opening it ... the rule for the tab group only exist in prose". Only the
// day's own group is the agent's; on a new day the old day's group is closed the first time the agent acts.
test('on a new day the old day\'s group is closed, and only the new day\'s tabs are listed or touched', async (t) => {
  if (needsChrome(t)) return
  core.startSession('today')
  await core.navigate(page, { type: 'url', url: NEXT, leaveForm: true }) // the shared page still holds an earlier test's typing
  const { pageId: old } = await core.newPage({ url: NEXT })
  const tomorrow = new Date(Date.now() + 86400e3)
  const later = createCore({ browser: chrome.browser, now: () => tomorrow })
  assert.deepEqual(await later.pages(), [], 'yesterday\'s tabs are not listed')
  assert.equal(chrome.tabs.has(old), false, 'and they are closed')
  assert.equal(chrome.tabs.has(page), false)
  const { pageId } = await later.newPage({ url: NEXT })
  const titles = [...chrome.groups.values()].filter((g) => [...chrome.tabs.values()].some((x) => chrome.groups.get(x.groupId) === g)).map((g) => g.title).filter((x) => x.startsWith('Hax: '))
  assert.deepEqual(titles, [dayTitle(tomorrow)])
  assert.deepEqual((await later.pages()).map((p) => p.pageId), [pageId])
  await later.detachAll()
})

test('on a new day a tab holding a filled form moves into the new day\'s group instead of closing', async (t) => {
  if (needsChrome(t)) return
  const day1 = new Date(Date.now() + 2 * 86400e3), day2 = new Date(Date.now() + 3 * 86400e3)
  const first = createCore({ browser: chrome.browser, now: () => day1 })
  const { pageId: form } = await first.newPage({ url: FORM })
  const { pageId: plain } = await first.newPage({ url: NEXT })
  await first.evaluate(form, { fn: "() => { document.getElementById('name').value = 'Ada'; document.getElementById('email').value = 'a@b.test' }" })
  await first.detachAll()
  const second = createCore({ browser: chrome.browser, now: () => day2 })
  const listed = (await second.pages()).map((p) => p.pageId)
  assert.deepEqual(listed, [form], 'the filled form is kept and listed')
  assert.equal(chrome.groups.get(chrome.tabs.get(form).groupId).title, dayTitle(day2))
  assert.equal(chrome.tabs.has(plain), false, 'the empty tab is closed')
  assert.equal((await second.evaluate(form, { fn: "() => document.getElementById('name').value" })).value, 'Ada', 'with what was typed')
  await second.detachAll()
})

// 2026-12-07 (owner, of the summit entry left open after its Submit): "make the extension close submitted form tabs".
test('a filled form whose page says it was submitted closes on a new day and can be left without leaveForm', async (t) => {
  if (needsChrome(t)) return
  const day1 = new Date(Date.now() + 4 * 86400e3), day2 = new Date(Date.now() + 5 * 86400e3)
  const first = createCore({ browser: chrome.browser, now: () => day1 })
  const { pageId: sent } = await first.newPage({ url: FORM })
  const { pageId: draft } = await first.newPage({ url: FORM })
  const fill = "() => { document.getElementById('name').value = 'Ada'; document.getElementById('email').value = 'a@b.test' }"
  await first.evaluate(sent, { fn: fill })
  await first.evaluate(draft, { fn: fill })
  // An instruction about pressing Submit is not a sending; a status line saying Submitted is.
  await first.evaluate(draft, { fn: "() => { document.body.append(Object.assign(document.createElement('p'), { textContent: 'Nothing is sent for review until you press Submit application.' })) }" })
  await first.evaluate(sent, { fn: "() => { document.body.prepend(Object.assign(document.createElement('p'), { textContent: 'Submitted' })) }" })
  await first.detachAll()
  const second = createCore({ browser: chrome.browser, now: () => day2 })
  const listed = (await second.pages()).map((p) => p.pageId).filter((id) => id === sent || id === draft) // an earlier test's form rides along
  assert.deepEqual(listed, [draft], 'the unsent form is kept')
  assert.equal(chrome.tabs.has(sent), false, 'the submitted one is closed')
  await second.evaluate(draft, { fn: "() => { document.body.append(Object.assign(document.createElement('h1'), { textContent: 'Thank you for applying' })) }" })
  await second.navigate(draft, { type: 'url', url: NEXT })
  assert.match((await second.evaluate(draft, { fn: '() => location.href' })).value, /next\.html/, 'a sent form is left without leaveForm')
  await second.detachAll()
})

test('S0 P0-8: document identity survives hash and SPA URL changes and changes on reload', async (t) => {
  if (needsChrome(t)) return
  const srv = http.createServer((req, res) => { res.setHeader('content-type', 'text/html'); res.end('<!doctype html><title>Doc</title><h1>Doc</h1>') })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const own = createCore({ browser: chrome.browser, onStopped: () => {} })
  const route = (tabId, method, params, sessionId) => own.onEvent(tabId, method, params, sessionId)
  chrome.setOnEvent(route)
  try {
    const { pageId } = await own.newPage({ url: `http://127.0.0.1:${srv.address().port}/doc` })
    const first = await own.documentId(pageId)
    assert.ok(first, 'the document has an identity')
    await own.evaluate(pageId, { fn: '() => { location.hash = "two"; return location.href }' })
    assert.equal(await own.documentId(pageId), first, 'a hash change keeps the document identity')
    await own.evaluate(pageId, { fn: '() => { history.pushState({}, "", "/spa"); return location.href }' })
    assert.equal(await own.documentId(pageId), first, 'an SPA URL change keeps the document identity')
    await own.navigate(pageId, { type: 'reload' })
    assert.notEqual(await own.documentId(pageId), first, 'a reload is a new document')
  } finally {
    await own.detachAll()
    chrome.setOnEvent((tabId, method, params, sessionId) => core.onEvent(tabId, method, params, sessionId))
    srv.close()
  }
})
