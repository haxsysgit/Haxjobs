// Plan 009 slice 2: the whole tool surface against a fake page, with no Chrome running.
// Written before the code. Proof items 2, 4 and 5 of the plan, and the refusals the extension keeps.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'

const work = mkdtempSync(join(tmpdir(), 'hax-browser-'))
const apps = join(work, 'campaign', 'applications')
mkdirSync(join(apps, '2026-11-12-example-fde'), { recursive: true })
const cv = join(apps, '2026-11-12-example-fde', 'cv.pdf')
writeFileSync(cv, '%PDF-1.4 fake')
const outside = join(work, 'secrets.txt')
writeFileSync(outside, 'no')
test.after(() => rmSync(work, { recursive: true, force: true }))

const setup = () => {
  const backend = fakeBrowser()
  const server = createBrowserServer({ backend, roots: [apps], tempDir: join(work, 'tmp') })
  const call = async (name, args = {}) => {
    const r = await server.call(name, args)
    const text = r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
    return { ...r, text }
  }
  return { backend, server, call, page: 101 }
}
const uidOf = (text, label) => text.match(new RegExp(`uid=(\\S+) \\S+ "${label.replace(/[*?]/g, '\\$&')}"`))?.[1]

test('the server lists 34 tools (chrome-devtools-mcp\'s 24 and HaxJobs\' find, page_text, batch, compose, select_option, network_requests, wait_for_element, wait_for_change, credential_list, credential_request)', () => {
  const { server } = setup()
  assert.equal(server.tools.length, 34)
})

test('list_pages shows the pages in the HaxJobs group', async () => {
  const { call } = setup()
  const r = await call('list_pages')
  assert.equal(r.isError, false)
  assert.match(r.text, /## Pages/)
  assert.match(r.text, /101: https:\/\/jobs\.example\.com\/fde\/application \[selected\]/)
})

test('take_snapshot renders the tree in the shape the skills and hj-policy read', async () => {
  const { call, page } = setup()
  const r = await call('take_snapshot', { pageId: page })
  assert.equal(r.isError, false)
  assert.match(r.text, /^## Latest page snapshot\nuid=1_0 RootWebArea "Forward Deployed Engineer @ Example" url="https:\/\/jobs\.example\.com\/fde\/application"$/m)
  assert.match(r.text, /^ {2}uid=1_\d+ textbox "Name\*" required$/m)
  assert.match(r.text, /^ {2}uid=1_\d+ heading "Forward Deployed Engineer" level="1"$/m)
  assert.match(r.text, /^ {2}uid=1_\d+ checkbox "I agree"$/m, 'a false flag is left out')
  // hj-policy learns labels with this pattern (harness/dsh/hj-policy/index.js).
  const seen = [...r.text.matchAll(/uid=(\S+)\s+([^\n]*)/g)].map((m) => m[2])
  assert.ok(seen.includes('button "SUBMIT APPLICATION"'))
})

test('fill, click and fill_form act on the element the uid names', async () => {
  const { call, backend, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  let r = await call('fill', { pageId: page, uid: uidOf(snap, 'Name*'), value: 'Ada Lovelace' })
  assert.equal(r.isError, false, r.text)
  r = await call('click', { pageId: page, uid: uidOf(snap, 'I agree') })
  assert.equal(r.isError, false, r.text)
  r = await call('fill_form', { pageId: page, elements: [{ uid: uidOf(snap, 'Email*'), value: 'ada@example.com' }, { uid: uidOf(snap, 'Country'), value: 'United Kingdom' }] })
  assert.equal(r.isError, false, r.text)
  assert.deepEqual(backend.log.filter((l) => l[0] === 'fill').map((l) => l[2]), ['name', 'email', 'country'])
  assert.deepEqual(backend.log.filter((l) => l[0] === 'click').map((l) => l[2]), ['agree'])
})

test('includeSnapshot returns the new snapshot with the action', async () => {
  const { call, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  const r = await call('fill', { pageId: page, uid: uidOf(snap, 'Name*'), value: 'Ada', includeSnapshot: true })
  assert.match(r.text, /textbox "Name\*" value="Ada" required/)
  assert.match(r.text, /uid=2_0 RootWebArea/)
})

test('a uid not in the latest snapshot is refused, with what to do', async () => {
  const { call, backend, page } = setup()
  let r = await call('click', { pageId: page, uid: '1_3' })
  assert.equal(r.isError, true)
  assert.match(r.text, /take_snapshot/)
  const first = (await call('take_snapshot', { pageId: page })).text
  await call('take_snapshot', { pageId: page })
  r = await call('click', { pageId: page, uid: uidOf(first, 'I agree') })
  assert.equal(r.isError, true, 'a uid from an older snapshot is stale')
  assert.match(r.text, /latest snapshot/)
  assert.equal(backend.log.filter((l) => l[0] === 'click').length, 0)
})

test('a page outside the HaxJobs group is refused with the reason (proof 5)', async () => {
  const { call } = setup()
  const r = await call('take_snapshot', { pageId: 7 })
  assert.equal(r.isError, true)
  assert.match(r.text, /page 7 is not in the HaxJobs tab group/)
})

test('an upload inside the campaign applications folder succeeds (proof 4)', async () => {
  const { call, backend, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  const r = await call('upload_file', { pageId: page, uid: uidOf(snap, 'Resume*'), filePaths: [cv] })
  assert.equal(r.isError, false, r.text)
  assert.deepEqual(backend.log.at(-1), ['upload', page, 'cv', [cv]])
})

test('an upload outside the folder is refused and names the path (proof 4)', async () => {
  const { call, backend, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  const uid = uidOf(snap, 'Resume*')
  for (const p of [outside, join(apps, '..', '..', 'secrets.txt'), 'cv.pdf']) {
    const r = await call('upload_file', { pageId: page, uid, filePaths: [p] })
    assert.equal(r.isError, true, p)
    assert.match(r.text, /outside the folders uploads may come from/)
    assert.ok(r.text.includes(p), `the refusal names ${p}`)
  }
  const missing = join(apps, '2026-11-12-example-fde', 'nope.pdf')
  const r = await call('upload_file', { pageId: page, uid, filePaths: [missing] })
  assert.equal(r.isError, true)
  assert.match(r.text, /does not exist/)
  assert.equal(backend.log.filter((l) => l[0] === 'upload').length, 0)
})

test('with no upload folder configured, every upload is refused', async () => {
  const backend = fakeBrowser()
  const server = createBrowserServer({ backend, roots: [] })
  await server.call('take_snapshot', { pageId: 101 })
  const r = await server.call('upload_file', { pageId: 101, uid: '1_5', filePaths: [cv] })
  assert.equal(r.isError, true)
  assert.match(r.content[0].text, /no upload folder is configured/)
})

test('a password field is never filled, and fill_form types nothing if one element is one', async () => {
  const { call, backend, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  let r = await call('fill', { pageId: page, uid: uidOf(snap, 'Password'), value: 'x' })
  assert.equal(r.isError, true)
  assert.match(r.text, /password field/)
  r = await call('fill_form', { pageId: page, elements: [{ uid: uidOf(snap, 'Name*'), value: 'Ada' }, { uid: uidOf(snap, 'Password'), value: 'x' }] })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 0)
})

test('typing into a focused password field is refused by the browser and reported', async () => {
  const { call, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  await call('click', { pageId: page, uid: uidOf(snap, 'Password') })
  const r = await call('type_text', { pageId: page, text: 'secret' })
  assert.equal(r.isError, true)
  assert.match(r.text, /type_text failed: the focused field is a password field/)
})

test('a dialog may be dismissed, never accepted', async () => {
  const { call, backend, page } = setup()
  backend.tabs.get(page).dialog = 'Submit your application?'
  let r = await call('handle_dialog', { pageId: page, action: 'accept' })
  assert.equal(r.isError, true)
  assert.match(r.text, /only dismissing a dialog is allowed/)
  r = await call('handle_dialog', { pageId: page, action: 'dismiss' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /Submit your application\?/)
})

test('navigate_page refuses an init script; new_page opens in the group', async () => {
  const { call, backend, page } = setup()
  let r = await call('navigate_page', { pageId: page, type: 'url', url: 'https://example.com', initScript: 'alert(1)' })
  assert.equal(r.isError, true)
  assert.match(r.text, /initScript/)
  r = await call('navigate_page', { pageId: page, type: 'url', url: 'https://jobs.example.com/other' })
  assert.equal(r.isError, false, r.text)
  r = await call('new_page', { url: 'https://jobs.example.com/second' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /102: https:\/\/jobs\.example\.com\/second \[selected\]/)
  assert.deepEqual(backend.log.at(-1), ['newPage', 'https://jobs.example.com/second'])
})

test('a page script may read the page, but not cookies, storage or local files', async () => {
  const { call, backend, page } = setup()
  let r = await call('evaluate_script', { pageId: page, function: '() => document.title' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /Forward Deployed Engineer @ Example/)
  for (const fn of ['() => document.cookie', '() => document?.cookie', '() => document["cookie"]', '() => window["localStorage"].getItem("t")', '() => localStorage.getItem("t")', '() => indexedDB.open("x")', '() => sessionStorage.length']) {
    r = await call('evaluate_script', { pageId: page, function: fn })
    assert.equal(r.isError, true, fn)
    assert.match(r.text, /cookies, storage or credentials/)
  }
  r = await call('evaluate_script', { pageId: page, sourcePath: outside })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'evaluate').length, 1)
})

test('lighthouse keeps its name but says it is not available (screencast works since Plan 013.5 L)', async () => {
  const { call, page } = setup()
  for (const t of ['lighthouse_audit']) {
    const r = await call(t, { pageId: page })
    assert.equal(r.isError, true, t)
    assert.match(r.text, /not available in the HaxJobs browser extension/)
  }
})

test('take_screenshot returns an image; a file is written only inside the allowed folders', async () => {
  const { call, page } = setup()
  let r = await call('take_screenshot', { pageId: page })
  assert.equal(r.isError, false, r.text)
  assert.ok(r.content.some((c) => c.type === 'image' && c.mimeType === 'image/png'))
  r = await call('take_screenshot', { pageId: page, filePath: join(work, 'shot.png') })
  assert.equal(r.isError, true)
  assert.match(r.text, /outside the folders/)
  r = await call('take_screenshot', { pageId: page, filePath: join(work, 'tmp', 'shot.png') })
  assert.equal(r.isError, false, r.text)
})

test('wait_for, press_key, hover, drag, console and styles all reach the page', async () => {
  const { call, backend, page } = setup()
  const snap = (await call('take_snapshot', { pageId: page })).text
  assert.equal((await call('wait_for', { pageId: page, text: ['Nothing here', 'Name*'] })).isError, false)
  assert.equal((await call('press_key', { pageId: page, key: 'Tab' })).isError, false)
  assert.equal((await call('hover', { pageId: page, uid: uidOf(snap, 'Country') })).isError, false)
  assert.equal((await call('drag', { pageId: page, from_uid: uidOf(snap, 'Name*'), to_uid: uidOf(snap, 'Email*') })).isError, false)
  assert.match((await call('list_console_messages', { pageId: page })).text, /msgid=1 \[log\] ready/)
  assert.match((await call('get_console_message', { pageId: page, msgid: 1 })).text, /ready/)
  assert.match((await call('get_css_styles', { pageId: page, uid: uidOf(snap, 'Name*') })).text, /display/)
  assert.equal((await call('select_page', { pageId: page })).isError, false)
  assert.deepEqual(backend.log.map((l) => l[0]), ['pressKey', 'hover', 'drag', 'selectPage'])
})

test('close_page closes a page, but never the last one, so the day\'s group stays open', async () => {
  const { call, backend, page } = setup()
  let r = await call('close_page', { pageId: page })
  assert.equal(r.isError, true)
  assert.match(r.text, /last page in the HaxJobs group/)
  await call('new_page', { url: 'https://jobs.example.com/second' })
  r = await call('close_page', { pageId: page })
  assert.equal(r.isError, false, r.text)
  assert.doesNotMatch(r.text, /101:/)
  assert.deepEqual(backend.log.at(-1), ['closePage', page])
})

test('a missing required argument is refused by name, and an unknown tool is an error', async () => {
  const { call } = setup()
  let r = await call('fill', { pageId: 101, uid: '1_1' })
  assert.equal(r.isError, true)
  assert.match(r.text, /fill needs value/)
  r = await call('no_such_tool', {})
  assert.equal(r.isError, true)
  assert.match(r.text, /unknown tool/)
})
