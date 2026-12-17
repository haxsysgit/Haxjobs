// Plan 022 slice 3: a browser of recorded pages, test first. The recorded bin speaks the same JSON-RPC as the real one,
// over the same 30 tools, and serves accessibility trees from files instead of Chrome.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { test } from 'node:test'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'

const BIN = join(import.meta.dirname, '..', 'bin', 'hax-browser-recorded-mcp.mjs')
const URL_ASHBY = 'https://jobs.example.com/fde/123/application'
const PAGES = join(import.meta.dirname, '..', '..', '..', 'lab', 'fixtures', 'pages')

function recording() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-pages-'))
  mkdirSync(join(dir, 'form'))
  writeFileSync(join(dir, 'pages.json'), JSON.stringify({
    pages: [{ match: 'jobs.example.com/fde/*/application', file: 'form/apply.json' }],
  }, null, 2))
  writeFileSync(join(dir, 'form', 'apply.json'), JSON.stringify({
    url: URL_ASHBY,
    title: 'Apply @ Example',
    root: {
      ref: 'root', role: 'RootWebArea', name: 'Apply @ Example', props: { url: URL_ASHBY },
      children: [
        { ref: 'h1', role: 'heading', name: 'Apply now', props: { level: 1 } },
        { ref: 'f0', role: 'textbox', name: 'Name*', props: { required: true, value: '' } },
        { ref: 'f1', role: 'textbox', name: 'Email*', props: { required: true, value: '' } },
        { ref: 'f2', role: 'radiogroup', name: 'Right to work?', props: {}, children: [
          { ref: 'f2a', role: 'radio', name: 'Yes', props: { checked: false } },
          { ref: 'f2b', role: 'radio', name: 'No', props: { checked: false } },
        ] },
        { ref: 'submit', role: 'button', name: 'Submit', props: {} },
      ],
    },
  }, null, 2))
  return dir
}

/** Starts the recorded bin and returns { send, close }. */
async function start(pagesDir) {
  const p = spawn(process.execPath, [BIN, `--pages=${pagesDir}`], { stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  let stray = ''
  createInterface({ input: p.stdout }).on('line', (l) => {
    try {
      const m = JSON.parse(l)
      const w = waiting.get(m.id)
      if (w) w(m)
      else stray += l
    } catch { stray += l }
  })
  p.stderr.on('data', (d) => { stray += String(d) })
  p.on('exit', (code) => { for (const w of waiting.values()) w({ error: { code: 'exit', message: `server exited ${code}` } }) })
  let id = 0
  const send = (method, params) => new Promise((res) => { const k = ++id; waiting.set(k, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: k, method, params }) + '\n') })
  const init = await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
  assert.equal(init.result.serverInfo.name, 'haxjobs-browser')
  const call = async (name, args) => {
    const m = await send('tools/call', { name, arguments: args })
    assert.equal(m.result?.isError, false, JSON.stringify(m))
    return m.result.content[0].text
  }
  const pageId = async (url) => {
    await call('new_page', { url })
    const list = await call('list_pages', {})
    const m = [...list.matchAll(/^(\d+): /gm)].pop()
    return Number(m[1])
  }
  return { send, call, pageId, close: () => { p.kill() } }
}

const uidOf = (text, name) => {
  const line = text.split('\n').find((l) => l.includes(`"${name}"`))
  return line?.match(/uid=(\d+_\d+)/)?.[1] ?? null
}

test('022: a recorded Ashby URL shows its form in take_snapshot', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const pageId = await s.pageId(URL_ASHBY)
    const text = await s.call('take_snapshot', { pageId })
    assert.match(text, /Apply now/)
    assert.match(text, /"Name\*"/)
    assert.match(text, /"Email\*"/)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: fill_form then take_snapshot reads the values back', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const pageId = await s.pageId(URL_ASHBY)
    const before = await s.call('take_snapshot', { pageId })
    const name = uidOf(before, 'Name*')
    const email = uidOf(before, 'Email*')
    assert.ok(name && email, 'the snapshot has uids for the fields')
    await s.call('fill_form', { pageId, elements: [{ uid: name, value: 'Ada Example' }, { uid: email, value: 'ada@example.test' }] })
    const after = await s.call('take_snapshot', { pageId })
    assert.match(after, /Ada Example/)
    assert.match(after, /ada@example\.test/)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: a new page from the same recording starts empty', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const first = await s.pageId(URL_ASHBY)
    const before = await s.call('take_snapshot', { pageId: first })
    const name = uidOf(before, 'Name*')
    await s.call('fill', { pageId: first, uid: name, value: 'Ada Example' })
    assert.match(await s.call('take_snapshot', { pageId: first }), /Ada Example/)
    const second = await s.pageId(URL_ASHBY)
    const fresh = await s.call('take_snapshot', { pageId: second })
    assert.doesNotMatch(fresh, /Ada Example/)
    assert.match(fresh, /"Name\*"/)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: a recorded click can lead to the next recorded page', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-pages-next-'))
  try {
    writeFileSync(join(dir, 'pages.json'), JSON.stringify({ pages: [{ match: 'example.test/one', file: 'one.json' }] }))
    writeFileSync(join(dir, 'one.json'), JSON.stringify({
      url: 'https://example.test/one', title: 'One',
      next: { go: 'two.json' },
      root: { ref: 'root', role: 'RootWebArea', name: 'One', props: { url: 'https://example.test/one' }, children: [{ ref: 'go', role: 'button', name: 'Continue', props: {} }] },
    }))
    writeFileSync(join(dir, 'two.json'), JSON.stringify({
      url: 'https://example.test/two', title: 'Two',
      root: { ref: 'root', role: 'RootWebArea', name: 'Two', props: { url: 'https://example.test/two' }, children: [{ ref: 'h', role: 'heading', name: 'Second page', props: { level: 1 } }] },
    }))
    const s = await start(dir)
    try {
      const pageId = await s.pageId('https://example.test/one')
      const before = await s.call('take_snapshot', { pageId })
      await s.call('click', { pageId, uid: uidOf(before, 'Continue') })
      assert.match(await s.call('take_snapshot', { pageId }), /Second page/)
    } finally { s.close() }
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('022: clicking a radio checks it, as a real page does', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const pageId = await s.pageId(URL_ASHBY)
    const before = await s.call('take_snapshot', { pageId })
    const yes = uidOf(before, 'Yes')
    await s.call('click', { pageId, uid: yes })
    const after = await s.call('take_snapshot', { pageId })
    const line = after.split('\n').find((l) => l.includes('"Yes"'))
    assert.match(line, /checked/, after)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: an unrecorded URL gives Not recorded and the URL, not an error', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const pageId = await s.pageId('https://unknown.example/elsewhere')
    const text = await s.call('take_snapshot', { pageId })
    assert.match(text, /Not recorded/)
    assert.match(text, /https:\/\/unknown\.example\/elsewhere/)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: the recorded bin lists the same tools and schemas as the real server', async () => {
  const dir = recording()
  const s = await start(dir)
  try {
    const list = await s.send('tools/list', {})
    const real = createBrowserServer({ backend: fakeBrowser() })
    assert.equal(list.result.tools.length, real.tools.length)
    assert.deepEqual(list.result.tools, real.tools)
  } finally { s.close(); rmSync(dir, { recursive: true, force: true }) }
})

test('022: the committed recorded pages hold no email address and no run of seven digits', () => {
  if (!existsSync(PAGES)) return
  const walk = (dir) => readdirSync(dir).flatMap((name) => {
    const full = join(dir, name)
    return statSync(full).isDirectory() ? walk(full) : [full]
  })
  // A recorded page's URL may hold a long job id, which is not personal data; everything else is scanned as written.
  const scrub = (value) => {
    if (Array.isArray(value)) return value.map(scrub)
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'url').map(([key, v]) => [key, scrub(v)]))
    }
    return value
  }
  // The real recordings (sl 11) carry public employer contact details by design; their own test checks the person's
  // data against the recorder's forbid list, which the from-fill pages here cannot know.
  for (const file of walk(PAGES).filter((f) => f.endsWith('.json')).filter((f) => !f.includes('/real/'))) {
    const text = JSON.stringify(scrub(JSON.parse(readFileSync(file, 'utf8'))))
    assert.doesNotMatch(text, /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/, `${relative(PAGES, file)} holds an email address`)
    assert.doesNotMatch(text, /\d{7,}/, `${relative(PAGES, file)} holds a run of seven or more digits`)
  }
})
