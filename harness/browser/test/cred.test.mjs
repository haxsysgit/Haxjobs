// Plan 013.6 slice 3: masked credentials in the browser tool server and the native helper.
// A mask may go only into a password field; the helper resolves it for the page's host and the entry's hosts, refuses
// denied sites, scrubs every relayed result, and never logs the value; after a mask fill a script, style read or batch
// is refused until the page navigates.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import { spawn } from 'node:child_process'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { pipeBackend, tokenPathFor } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'
import { createHuman } from '../lib/human.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { writeBank, readBank, BANK_SCHEMA } from '../../../hj/lib/cred.mjs'
import { recordCredentialResult } from '../../../hj/lib/credential-results.mjs'
import { makePassword, markOf, promptWords } from '../extension/prompt-core.js'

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

const entry = (over = {}) => ({ name: 'exampleco8', hosts: ['jobs.example.com'], login: 'owner@example.com', value: PASSWORD, made: 'owner_set', created_at: '2026-12-16T10:00:00Z', last_used_at: null, ...over })
const bankWith = (...entries) => ({ schema: BANK_SCHEMA, entries: Object.fromEntries(entries.map((e) => [e.name, e])) })
const text = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
const uidOf = (snap, label) => snap.match(new RegExp(`uid=(\\S+) \\S+ "${label.replace(/[*?]/g, '\\$&')}"`))?.[1]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let pipeNo = 0
const pipeName = () => (process.platform === 'win32' ? `\\\\.\\pipe\\hax-cred-test-${process.pid}-${++pipeNo}` : join(tmpdir(), `hax-cred-${process.pid}-${++pipeNo}.sock`))

let configNo = 0
async function startHost({ onPrompt = null, promptTimeoutMs } = {}) {
  const pipe = pipeName()
  const browser = fakeBrowser()
  const seen = []
  const prompts = []
  const closes = []
  let config = configFile
  if (promptTimeoutMs !== undefined) {
    config = join(work, `host.config.prompt.${++configNo}.json`)
    writeFileSync(config, JSON.stringify({ uploadRoots: [], logDir, extensionDir: extDir, credentialsFile: bankFile, promptTimeoutMs }))
  }
  const p = spawn(process.execPath, [HOST], { env: { ...process.env, HJ_BROWSER_PIPE: pipe, HJ_BROWSER_HOST_CONFIG: config }, stdio: ['pipe', 'pipe', 'inherit'] })
  const send = (msg) => { const b = Buffer.from(JSON.stringify(msg)); const h = Buffer.alloc(4); h.writeUInt32LE(b.length); p.stdin.write(Buffer.concat([h, b])) }
  let buf = Buffer.alloc(0)
  p.stdout.on('data', async (c) => {
    buf = Buffer.concat([buf, c])
    while (buf.length >= 4) {
      const len = buf.readUInt32LE(0); if (buf.length < 4 + len) break
      const m = JSON.parse(buf.subarray(4, 4 + len)); buf = buf.subarray(4 + len)
      seen.push(m)
      if (m.cmd === 'credential_prompt') {
        prompts.push(m)
        if (onPrompt) { try { const answer = await onPrompt(m); if (answer) send({ event: 'credential_prompt_result', requestId: m.requestId, ...answer }) } catch { /* leave unanswered */ } }
        continue
      }
      if (m.cmd === 'credential_prompt_close') { closes.push(m); continue }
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
  const human = createHuman({ dir: join(work, `human-${++configNo}`), now: () => new Date('2026-12-20T12:00:00Z') })
  const server = createBrowserServer({ backend, roots: [], human })
  const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: text(r) } }
  const exit = async () => { backend.close(); await sleep(100); await new Promise((r) => { p.on('exit', r); p.stdin.end() }) }
  return { p, pipe, browser, seen, prompts, closes, call, exit }
}

function plainServer() {
  const backend = fakeBrowser()
  const human = createHuman({ dir: join(work, `human-${++configNo}`), now: () => new Date('2026-12-20T12:00:00Z') })
  const server = createBrowserServer({ backend, roots: [], human })
  const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: text(r) } }
  return { backend, server, call }
}

test('the server lets a mask into a password field only, never a plain value there, and refuses a malformed mask', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  const pw = uidOf(snap, 'Password'), name = uidOf(snap, 'Name*')
  let r = await call('fill', { pageId: 101, uid: name, value: '{{cred:exampleco8}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /may only go into a password field/)
  r = await call('fill', { pageId: 101, uid: pw, value: 'a plain password' })
  assert.equal(r.isError, true)
  assert.match(r.text, /password field/)
  r = await call('fill', { pageId: 101, uid: pw, value: '{{cred:Exampleco8}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /exactly \{\{cred:name\}\}/)
  r = await call('fill', { pageId: 101, uid: pw, value: '{{cred:exampleco8}}' })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /with \{\{cred:exampleco8\}\}/)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 1)
  assert.equal(backend.log.find((l) => l[0] === 'fill')[3], '{{cred:exampleco8}}', 'the server never resolves the mask')
})

test('fill_form accepts a mask in a password field and refuses the whole form if one plain value touches one', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  let r = await call('fill_form', { pageId: 101, elements: [{ uid: uidOf(snap, 'Name*'), value: 'Ada' }, { uid: uidOf(snap, 'Password'), value: 'plain' }] })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 0)
  r = await call('fill_form', { pageId: 101, elements: [{ uid: uidOf(snap, 'Name*'), value: 'Ada' }, { uid: uidOf(snap, 'Password'), value: '{{cred:exampleco8}}' }] })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /"Password" with \{\{cred:exampleco8\}\}/)
  assert.deepEqual(backend.log.filter((l) => l[0] === 'fill').map((l) => l[3]), ['Ada', '{{cred:exampleco8}}'])
})

test('type_text and compose refuse a mask; a batch is checked as a whole', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  let r = await call('type_text', { pageId: 101, text: '{{cred:exampleco8}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /use fill with the field uid/)
  r = await call('compose', { pageId: 101, uid: uidOf(snap, 'Name*'), text: '{{cred:exampleco8}}' })
  assert.equal(r.isError, true)
  assert.match(r.text, /message box/)
  r = await call('batch', { pageId: 101, actions: [{ tool: 'fill', uid: uidOf(snap, 'Name*'), value: '{{cred:exampleco8}}' }] })
  assert.equal(r.isError, true)
  assert.equal(backend.log.filter((l) => l[0] === 'fill').length, 0)
})

test('after a password fill a script, style read and batch are refused until the page navigates', async () => {
  const { backend, call } = plainServer()
  let snap = (await call('take_snapshot', { pageId: 101 })).text
  const fill = await call('batch', { pageId: 101, actions: [{ tool: 'fill', uid: uidOf(snap, 'Password'), value: '{{cred:exampleco8}}' }] })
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

test('S0 P0-8: the post-password guard follows document identity, so a hash or SPA URL change does not clear it', async () => {
  const { backend, call } = plainServer()
  const snap = (await call('take_snapshot', { pageId: 101 })).text
  let r = await call('fill', { pageId: 101, uid: uidOf(snap, 'Password'), value: '{{cred:exampleco8}}' })
  assert.equal(r.isError, false, r.text)
  // A hash navigation changes the URL but not the document.
  backend.tabs.get(101).url = 'https://jobs.example.com/fde/application#step-2'
  r = await call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, true)
  assert.match(r.text, /navigate or reload/)
  // An SPA history change changes the URL but not the document.
  backend.tabs.get(101).url = 'https://jobs.example.com/fde/application/step-2'
  r = await call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, true)
  assert.match(r.text, /navigate or reload/)
  // Navigating to the same document through a hash-only address also keeps the guard.
  r = await call('navigate_page', { pageId: 101, type: 'url', url: 'https://jobs.example.com/fde/application#step-3' })
  assert.equal(r.isError, false, r.text)
  r = await call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, true)
  assert.match(r.text, /navigate or reload/)
  // A real document navigation clears it.
  r = await call('navigate_page', { pageId: 101, type: 'url', url: 'https://jobs.example.com/fde/next' })
  assert.equal(r.isError, false, r.text)
  r = await call('evaluate_script', { pageId: 101, function: '() => document.title' })
  assert.equal(r.isError, false, r.text)
})

test('a mask fill: the helper resolves it for the page host, the extension types it, and the result, snapshot and log hold only the mask', async () => {
  writeBank(bankWith(entry()), bankFile)
  const h = await startHost()
  try {
    let snap = (await h.call('take_snapshot', { pageId: 101 })).text
    const r = await h.call('fill', { pageId: 101, uid: uidOf(snap, 'Password'), value: '{{cred:exampleco8}}' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, new RegExp(`with \\{\\{cred:exampleco8\\}\\} \\(${PASSWORD.length} characters\\)`))
    assert.equal(r.text.includes(PASSWORD), false, 'the fill result does not carry the value')
    const fill = h.seen.find((m) => m.cmd === 'fill')
    assert.equal(fill.args[2], PASSWORD, 'the helper hands the resolved value to the extension')
    assert.deepEqual(fill.args[3], { credential: true, host: 'jobs.example.com', hosts: ['jobs.example.com'] })
    const pw = h.browser.tabs.get(101).tree.children.find((n) => n.ref === 'pw')
    assert.equal(pw.props.value, PASSWORD)
    // The snapshot after the fill is scrubbed before it leaves the helper.
    snap = (await h.call('take_snapshot', { pageId: 101 })).text
    assert.equal(snap.includes(PASSWORD), false)
    assert.equal(snap.includes('{{cred:exampleco8}}'), false, 'the password field value is left out of the snapshot')
    assert.match(snap, /"Password" password/)
    const bank = readBank(bankFile)
    assert.equal(bank.entries.exampleco8.value, PASSWORD)
    assert.ok(bank.entries.exampleco8.last_used_at)
    const logs = readdirSync(logDir).map((f) => readFileSync(join(logDir, f), 'utf8')).join('\n')
    assert.equal(logs.includes(PASSWORD), false, 'no host log line holds the password')
    assert.match(logs, /"kind":"credential_fill"/)
    assert.match(logs, /"cmd":"fill"/)
  } finally { await h.exit() }
})

test('the helper refuses a mask for another host, a denied site, a missing entry, and a raw driver with no host', async () => {
  writeBank(bankWith(entry({ name: 'exampleco8', hosts: ['careers.example-site-3.test'] }), entry({ name: 'gh', hosts: ['github.com'] })), bankFile)
  const h = await startHost()
  try {
    let snap = (await h.call('take_snapshot', { pageId: 101 })).text
    const pw = uidOf(snap, 'Password')
    let r = await h.call('fill', { pageId: 101, uid: pw, value: '{{cred:exampleco8}}' })
    assert.equal(r.isError, true)
    assert.match(r.text, /only for careers\.example-site-3\.test, not jobs\.example\.com/)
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
    const token = readFileSync(tokenPathFor(raw.pipe), 'utf8').trim()
    s.write(JSON.stringify({ hello: 'raw', token }) + '\n'); await sleep(100)
    s.write(JSON.stringify({ id: 1, cmd: 'fill', args: [101, 'pw', '{{cred:exampleco8}}'] }) + '\n')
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
    assert.match(r.text, /\{\{cred:exampleco8\}\}/)
    h.browser.waitFor = async () => { throw new Error(`nothing appeared; check ${PASSWORD}`) }
    r = await h.call('wait_for', { pageId: 101, text: ['never'] })
    assert.equal(r.isError, true)
    assert.equal(r.text.includes(PASSWORD), false)
    assert.match(r.text, /\{\{cred:exampleco8\}\}/)
  } finally { await h.exit() }
})


// Plan 033 UI-4: the prompt window's pure helpers, the server's two credential tools, and the helper's prompt loop.

test('UI-4 prompt helpers: passwords are 20 characters with each class, symbols optional, and the site mark is readable', () => {
  const pw = makePassword()
  assert.equal(pw.length, 20)
  assert.match(pw, /[a-z]/); assert.match(pw, /[A-Z]/); assert.match(pw, /[0-9]/); assert.match(pw, /[!@#$%^&*\-_=+?]/)
  const plain = makePassword({ symbols: false })
  assert.equal(plain.length, 20)
  assert.doesNotMatch(plain, /[!@#$%^&*\-_=+?]/)
  assert.match(plain, /[a-z]/); assert.match(plain, /[A-Z]/); assert.match(plain, /[0-9]/)
  assert.equal(makePassword({ rng: () => 0 }).length, 20)
  assert.equal(markOf('exampleco8', 'careers.example-site-3.test'), 'EX')
  assert.equal(markOf('exampleco26', 'careers.example-co.co.uk'), 'EX')
  assert.equal(markOf('', 'careers.example-co.co.uk'), 'CA')
  assert.equal(promptWords({ exists: false, host: 'careers.example-site-3.test', name: 'exampleco8' }).button, 'Save password')
  assert.equal(promptWords({ exists: true, host: 'careers.example-site-3.test', name: 'exampleco8' }).title, 'Replace the saved password?')
})

test('UI-4 server: credential_list is metadata only and credential_request asks the owner, refuses deny-listed sites and Claude Code', async () => {
  const calls = []
  const fake = fakeBrowser()
  const backend = {
    ...fake,
    credentialList: async () => ({ entries: [{ name: 'exampleco8', hosts: ['careers.example-site-3.test'], login: 'owner@example.com', made: 'owner_set', created_at: '2026-12-17T09:00:00Z', last_used_at: null }] }),
    credentialRequest: async (...args) => { calls.push(args); return { status: 'set', name: args[0], host: args[1], login: 'owner@example.com', replaced: false } },
  }
  const server = createBrowserServer({ backend, roots: [], driver: 'hax' })
  const call = async (name, args = {}) => { const r = await server.call(name, args); return { ...r, text: text(r) } }
  let r = await call('credential_list')
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /\{\{cred:exampleco8\}\}: careers\.example-site-3\.test \(login owner@example\.com\)/)
  assert.equal(/s3cret|password is/.test(r.text), false)
  r = await call('credential_request', { name: 'exampleco8', host: 'https://www.careers.example-site-3.test/apply', login: 'owner@example.com' })
  assert.equal(r.isError, false, r.text)
  assert.deepEqual(calls[0], ['exampleco8', 'careers.example-site-3.test', 'owner@example.com'])
  assert.match(r.text, /saved a password for careers\.example-site-3\.test as \{\{cred:exampleco8\}\}/)
  assert.match(r.text, /never reaches this chat/)
  r = await call('credential_request', { name: 'exampleco8', host: 'www.linkedin.com' })
  assert.equal(r.isError, true)
  assert.match(r.text, /never signs in or signs up/)
  assert.equal(calls.length, 1, 'a denied site never opens a prompt')
  r = await call('credential_request', { name: 'Bad Name', host: 'careers.example-site-3.test' })
  assert.equal(r.isError, true)
  assert.match(r.text, /lower-case letters, digits and hyphens/)
  const claude = createBrowserServer({ backend, roots: [], driver: 'claude-code' })
  r = await claude.call('credential_request', { name: 'exampleco8', host: 'careers.example-site-3.test' })
  assert.equal(r.isError, true)
  assert.match(text(r), /for Hax only/)
  const noTools = createBrowserServer({ backend: fakeBrowser(), roots: [] })
  r = await noTools.call('credential_list')
  assert.equal(r.isError, true)
  assert.match(text(r), /not available/)
})

test('UI-4 helper: the prompt saves a typed password, replaces it with a generated one, cancels, and never logs the value', async () => {
  writeBank({ schema: BANK_SCHEMA, entries: {} }, bankFile)
  const PROMPT_PW = 'Prompt-pass-7731!'
  const GENERATED_PW = 'Generated-pass-8842#'
  let answer = { action: 'set', value: PROMPT_PW, login: 'owner+new@example.com' }
  const h = await startHost({ onPrompt: async () => answer })
  try {
    let r = await h.call('credential_list')
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /No credentials are saved yet/)
    r = await h.call('credential_request', { name: 'exampleco8', host: 'https://www.careers.example-site-3.test/apply', login: 'owner@example.com' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /saved a password for careers\.example-site-3\.test as \{\{cred:exampleco8\}\}/)
    assert.match(r.text, /o\*\*\*w@e\*\*\*e\.com/)
    assert.equal(r.text.includes('owner+new@example.com'), false, 'the model result masks the login')
    assert.equal(r.text.includes(PROMPT_PW), false, 'the tool result never carries the password')
    const first = h.prompts[0]
    assert.equal(first.cmd, 'credential_prompt')
    assert.equal(first.requestId.startsWith('cred_'), true)
    assert.equal(first.name, 'exampleco8')
    assert.equal(first.host, 'careers.example-site-3.test')
    assert.equal(first.exists, false)
    assert.equal(h.seen.some((m) => JSON.stringify(m).includes(PROMPT_PW)), false, 'the extension never receives the value back')
    let bank = readBank(bankFile)
    assert.equal(bank.entries.exampleco8.value, PROMPT_PW)
    assert.deepEqual(bank.entries.exampleco8.hosts, ['careers.example-site-3.test'])
    assert.equal(bank.entries.exampleco8.login, 'owner+new@example.com')
    assert.equal(bank.entries.exampleco8.made, 'owner_set')
    assert.equal(statSync(bankFile).mode & 0o777, 0o600)
    r = await h.call('credential_list')
    assert.match(r.text, /\{\{cred:exampleco8\}\}: careers\.example-site-3\.test \(login o\*\*\*w@e\*\*\*e\.com\)/)
    assert.equal(r.text.includes(PROMPT_PW), false)
    // A second request replaces the saved password with a generated one and knows the entry already exists.
    answer = { action: 'generated', value: GENERATED_PW, login: 'owner+new@example.com' }
    r = await h.call('credential_request', { name: 'exampleco8', host: 'careers.example-site-3.test', login: 'owner@example.com' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /made and saved/)
    assert.equal(h.prompts[1].exists, true)
    bank = readBank(bankFile)
    assert.equal(bank.entries.exampleco8.value, GENERATED_PW)
    assert.equal(bank.entries.exampleco8.made, 'generated')
    // Cancel keeps the saved password.
    answer = { action: 'cancel' }
    r = await h.call('credential_request', { name: 'exampleco8', host: 'careers.example-site-3.test' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /did not save a password for careers\.example-site-3\.test/)
    assert.equal(readBank(bankFile).entries.exampleco8.value, GENERATED_PW)
    const logs = readdirSync(logDir).map((f) => readFileSync(join(logDir, f), 'utf8')).join('\n')
    assert.equal(logs.includes(PROMPT_PW), false, 'no host log line holds the typed password')
    assert.equal(logs.includes(GENERATED_PW), false, 'no host log line holds the generated password')
    assert.match(logs, /"kind":"credential_prompt_result"/)
    assert.match(logs, /"kind":"credential_prompt"/)
  } finally { await h.exit() }
})

test('UI-4 helper: a prompt that is never answered times out as cancelled and tells the extension to close it', async () => {
  writeBank({ schema: BANK_SCHEMA, entries: {} }, bankFile)
  const h = await startHost({ promptTimeoutMs: 150, onPrompt: async () => null })
  try {
    const r = await h.call('credential_request', { name: 'example-co', host: 'careers.example-co.co.uk' })
    assert.equal(r.isError, false, r.text)
    assert.match(r.text, /prompt timed out/)
    assert.match(r.text, /Nothing was saved/)
    assert.equal(readBank(bankFile).entries['example-co'], undefined)
    assert.equal(h.prompts.length, 1)
    assert.equal(h.closes.length, 1)
    assert.equal(h.closes[0].cmd, 'credential_prompt_close')
    assert.equal(h.closes[0].requestId, h.prompts[0].requestId)
  } finally { await h.exit() }
})


test('UI-4 follow-up: a saved one-window result returns success once without opening the extension prompt', async () => {
  const calls = []
  const backend = { ...fakeBrowser(), credentialRequest: async (...args) => { calls.push(args); return { status: 'set', name: args[0], host: args[1], login: 'owner@example.com' } } }
  const workspace = mkdtempSync(join(tmpdir(), 'hax-cred-result-'))
  try {
    recordCredentialResult(workspace, { id: 'apr-one', name: 'work-main', host: 'careers.example.com', login: 'owner@example.com', status: 'generated' })
    const server = createBrowserServer({ backend, roots: [], workspace, driver: 'hax' })
    const r = await server.call('credential_request', { name: 'work-main', host: 'careers.example.com' })
    assert.equal(r.isError, false, JSON.stringify(r))
    assert.match(text(r), /made and saved a password for careers\.example\.com as \{\{cred:work-main\}\}/)
    assert.match(text(r), /o\*\*\*r@e\*\*\*e\.com/)
    assert.equal(text(r).includes('owner@example.com'), false, 'the model result masks the login')
    assert.equal(calls.length, 0, 'the extension prompt was not opened')
    const again = await server.call('credential_request', { name: 'work-main', host: 'careers.example.com' })
    assert.equal(again.isError, false, JSON.stringify(again))
    assert.equal(calls.length, 1, 'a consumed result falls back to the existing prompt')
  } finally { rmSync(workspace, { recursive: true, force: true }) }
})
