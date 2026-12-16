// Plan 013.6 slice 3: masked credentials in the browser tool server and the native helper.
// A mask may go only into a password field; the helper resolves it for the page's host and the entry's hosts, refuses
// denied sites, scrubs every relayed result, and never logs the value; after a mask fill a script, style read or batch
// is refused until the page navigates.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeBackend } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { writeBank, readBank, BANK_SCHEMA } from '../../../hj/lib/cred.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HOST = join(HERE, '..', 'host', 'host.mjs')
const PASSWORD = 's3cret-pass!'
const work = mkdtempSync(join(tmpdir(), 'hax-browser-cred-'))
const logDir = join(work, 'logs', 'browser')
const extDir = join(work, 'extension')
mkdirSync(extDir)
const bankFile = join(work, 'credentials.json')
const configFile = join(work, 'host.config.json')
writeFileSync(configFile, JSON.stringify({ uploadRoots: [], logDir, extensionDir: extDir, credentialsFile: bankFile }))
test.after(() => rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }))

const entry = (over = {}) => ({ name: 'mitie', hosts: ['jobs.example.com'], login: 'owner@example.com', value: PASSWORD, made: 'owner_set', created_at: '2026-12-16T10:00:00Z', last_used_at: null, ...over })
const bankWith = (...entries) => ({ schema: BANK_SCHEMA, entries: Object.fromEntries(entries.map((e) => [e.name, e])) })
const text = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
const uidOf = (snap, label) => snap.match(new RegExp(`uid=(\\S+) \\S+ "${label.replace(/[*?]/g, '\\$&')}"`))?.[1]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pipeNo = 0
const pipeName = () => (process.platform === 'win32' ? `\\\\.\\pipe\\hax-cred-test-${process.pid}-${++pipeNo}` : join(tmpdir(), `hax-cred-${process.pid}-${++pipeNo}.sock`))

async function startHost() {
  const pipe = pipeName()
  const browser = fakeBrowser()
  const seen = []
  const p = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: pipe, HJ_BROWSER_HOST_CONFIG: configFile }, stdio: ['pipe', 'pipe', 'inherit'] })
  const send = (msg) => { const b = Buffer.from(JSON.stringify(msg)); const h = Buffer.alloc(4); h.writeUInt32LE(b.length); p.stdin.write(Buffer.concat([h, b])) }
  let buf = Buffer.alloc(0)
  p.stdout.on('data', async (c) => {
    buf = Buffer.concat([buf, c])
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0); if (buf.length < 4 + len) break
      const m = JSON.parse(buf.subarray(4, 4 + len)); buf = buf.subarray(4 + len)
      seen.push(m)
      if (m.id === undefined) continue
      try { send({ id: m.id, result: (await browser[m.cmd](...m.args)) ?? null }) } catch (e) { send({ id: m.id, error: e.message }) }
    }
  })
  for (let i = 0; i < 50; i++) {
    const ok = await new Promise((r) => { const s = net.connect(pipe); s.on('connect', () => { s.destroy(); r(true) }); s.on('error', () => r(false)) })
    if (ok) break
    await sleep(50)
  }
  await sleep(50)
  const backend = pipeBackend({ path: pipe, driver: 'hax', label: 'Hax', returnWaitMs: 300, retryMs: 50, busyWaitMs: 0 })
  const server = createBrowserServer({ backend, roots: [] })
  const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: text(r) } }
  const exit = async () => { backend.close(); await sleep(100); await new Promise((r) => { p.on('exit', r); p.stdin.end() }) }
  return { p, pipe, browser, seen, call, exit }
}

function plainServer() {
  const backend = fakeBrowser()
  const server = createBrowserServer({ backend, roots: [] })
  const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: text(r) } }
  return { backend, server, call }
}

test('the server lets a mask into a password field only, never a plain value there, and refuses a malformed mask', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  const pw = uidOf(snap, 'Password'), name = uidOf(snap, 'Name*')
  let r = await call('fill', { pageId: 101, uid: name, value: '{{cred:mitie}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /may only go into a password field/)
  r = await call('fill', { pageId: 101, uid: pw, value: 'a plain password' })
  assert.equal(r.isError, true)
  assert.match(r.text, /password field/)
  r = await call('fill', { pageId: 101, uid: pw, value: '{{cred:Mitie}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /exactly \{\{cred:name\}\}/)
  r = await call('fill', { pageId: 101, uid: pw, value: '{{cred:mitie}}' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /with \{\{cred:mitie\}\}/)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 1)
  assert.equal(backend.log.find((l) => l[0] === 'fill')[3], '{{cred:mitie}}', 'the server never resolves the mask')
})

test('fill_form accepts a mask in a password field and refuses the whole form if one plain value touches one', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  let r = await call('fill_form', { pageId: 101, elements: [{ uid: uidOf(snap, 'Name*'), value: 'Ada' }, { uid: uidOf(snap, 'Password'), value: 'plain' }] })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 0)
  r = await call('fill_form', { pageId: 101, elements: [{ uid: uidOf(snap, 'Name*'), value: 'Ada' }, { uid: uidOf(snap, 'Password'), value: '{{cred:mitie}}' }] })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /"Password" with \{\{cred:mitie\}\}/)
  assert.deepEqual(backend.log.filter((l) => l[0] === 'fill').map((l) => l[3]), ['Ada', '{{cred:mitie}}'])
})

test('type_text and compose refuse a mask; a batch is checked as a whole', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  let r = await call('type_text', { pageId: 101, text: '{{cred:mitie}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /use fill with the field uid/)
  r = await call('compose', { pageId: 101, uid: uidOf(snap, 'Name*'), text: '{{cred:mitie}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /message box/)
  r = await call('batch', { pageId: 101, actions: [{ tool: 'fill', uid: uidOf(snap, 'Name*'), value: '{{cred:mitie}}' }] })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 0)
})

test('after a password fill a script, style read and batch are refused until the page navigates', async () => {
  const { backend, call } = plainServer()
  let snap = (await call('take_snapshot', { pageId: 101 })).text
  const fill = await call('batch', { pageId: 101, actions: [{ tool: 'fill', uid: uidOf(snap, 'Password'), value: '{{cred:mitie}}' }] })
  assert.equal(fill.isError, false, fill.text)
  for (const [name, args] of [
    ['evaluate_script', { pageId: 101, function: '() => document.getElementById("pw").value' }],
    ['get_css_styles', { pageId: 101, uid: uidOf(snap, 'Name*') }],
    ['batch', { pageId: 101, actions: [{ tool: 'click', uid: uidOf(snap, 'I agree') }] }],
  ]) {
    const r = await call(name, args)
    assert.equal(r.isError, true, name)
    assert.match(r.text, /navigate or reload/)
  }
  assert.equal(backend.log.filter((l) => l[0] === 'evaluate').length, 0)
  let r = await call('navigate_page', { pageId: 101, type: 'url', url: 'https://jobs.example.com/next' })
  assert.equal(r.isError, false, r.text)
  snap = (await call('take_snapshot', { pageId: 101 })).text
  r = await call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, false, r.text)
})

test('a mask fill: the helper resolves it for the page host, the extension types it, and the result, snapshot and log hold only the mask', async () => {
  writeBank(bankWith(entry()), bankFile)
  const h = await startHost()
  try {
    let snap = (await h.call('take_snapshot', { pageId: 101 })).text
    const r = await h.call('fill', { pageId: 101, uid: uidOf(snap, 'Password'), value: '{{cred:mitie}}' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, new RegExp(`with \\{\\{cred:mitie\\}\\} \\(${PASSWORD.length} characters\\)`))
    assert.equal(r.text.includes(PASSWORD), false, 'the fill result does not carry the value')
    const fill = h.seen.find((m) => m.cmd === 'fill')
    assert.equal(fill.args[2], PASSWORD, 'the helper hands the resolved value to the extension')
    assert.deepEqual(fill.args[3], { credential: true })
    const pw = h.browser.tabs.get(101).tree.children.find((n) => n.ref === 'pw')
    assert.equal(pw.props.value, PASSWORD)
    // The snapshot after the fill is scrubbed before it leaves the helper.
    snap = (await h.call('take_snapshot', { pageId: 101 })).text
    assert.equal(snap.includes(PASSWORD), false)
    assert.match(snap, /\{\{cred:mitie\}\}/)
    const bank = readBank(bankFile)
    assert.equal(bank.entries.mitie.value, PASSWORD)
    assert.ok(bank.entries.mitie.last_used_at)
    const logs = readdirSync(logDir).map((f) => readFileSync(join(logDir, f), 'utf8')).join('\n')
    assert.equal(logs.includes(PASSWORD), false, 'no host log line holds the password')
    assert.match(logs, /"kind":"credential_fill"/)
    assert.match(logs, /"cmd":"fill"/)
  } finally { await h.exit() }
})

test('the helper refuses a mask for another host, a denied site, a missing entry, and a raw driver with no host', async () => {
  writeBank(bankWith(entry({ name: 'mitie', hosts: ['careers.mitie.com'] }), entry({ name: 'gh', hosts: ['github.com'] })), bankFile)
  const h = await startHost()
  try {
    let snap = (await h.call('take_snapshot', { pageId: 101 })).text
    const pw = uidOf(snap, 'Password')
    let r = await h.call('fill', { pageId: 101, uid: pw, value: '{{cred:mitie}}' })
    assert.equal(r.isError, true)
    assert.match(r.text, /only for careers\.mitie\.com, not jobs\.example\.com/)
    assert.equal(h.seen.some((m) => m.cmd === 'fill'), false, 'nothing reached the page')
    r = await h.call('fill', { pageId: 101, uid: pw, value: '{{cred:nope}}' })
    assert.equal(r.isError, true)
    assert.match(r.text, /no credential is saved/)
    assert.equal(h.seen.some((m) => m.cmd === 'fill'), false)
    await h.call('navigate_page', { pageId: 101, type: 'url', url: 'https://www.linkedin.com/jobs' })
    snap = (await h.call('take_snapshot', { pageId: 101 })).text
    r = await h.call('fill', { pageId: 101, uid: uidOf(snap, 'Password'), value: '{{cred:gh}}' })
    assert.equal(r.isError, true)
    assert.match(r.text, /human mode|bot-sensitive/, 'a high site is refused before the helper even sees the mask')
    await h.call('navigate_page', { pageId: 101, type: 'url', url: 'https://github.com/signup' })
    snap = (await h.call('take_snapshot', { pageId: 101 })).text
    r = await h.call('fill', { pageId: 101, uid: uidOf(snap, 'Password'), value: '{{cred:gh}}' })
    assert.equal(r.isError, true)
    assert.match(r.text, /never signs in or signs up/)
    assert.equal(h.seen.some((m) => m.cmd === 'fill'), false)
  } finally { await h.exit() }
  // A raw driver that skips the server and sends a mask without a host is refused too.
  const raw = await startHost()
  try {
    const s = net.connect(raw.pipe)
    const lines = []
    s.on('data', (d) => lines.push(...String(d).split('\n').filter(Boolean).map((l) => JSON.parse(l))))
    await new Promise((res) => s.on('connect', res))
    s.write(JSON.stringify({ hello: 'raw' }) + '\n'); await sleep(100)
    s.write(JSON.stringify({ id: 1, cmd: 'fill', args: [101, 'pw', '{{cred:mitie}}'] }) + '\n')
    await sleep(250)
    const reply = lines.find((l) => l.id === 1)
    assert.match(reply.error, /no host was given/)
    assert.equal(raw.seen.some((m) => m.cmd === 'fill'), false)
    s.destroy()
  } finally { await raw.exit() }
})

test('the helper scrubs a bank value from a page text and an error as well', async () => {
  writeBank(bankWith(entry()), bankFile)
  const h = await startHost()
  try {
    h.browser.evaluate = async () => ({ value: `the field holds ${PASSWORD} in plain text` })
    let r = await h.call('page_text', { pageId: 101 })
    assert.equal(r.isError, false, r.text)
    assert.equal(r.text.includes(PASSWORD), false)
    assert.match(r.text, /\{\{cred:mitie\}\}/)
    h.browser.waitFor = async () => { throw new Error(`nothing appeared; check ${PASSWORD}`) }
    r = await h.call('wait_for', { pageId: 101, text: ['never'] })
    assert.equal(r.isError, true)
    assert.equal(r.text.includes(PASSWORD), false)
    assert.match(r.text, /\{\{cred:mitie\}\}/)
  } finally { await h.exit() }
})
