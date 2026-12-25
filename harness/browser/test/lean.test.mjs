// Plan 012.6 slices 1 and 2: the reading tools Claude in Chrome has (find, a filtered snapshot, the page's text) and a
// batch of actions, against fake pages with no Chrome. Written before the code. Human mode keeps its rules: the new
// reading tools only read and are counted as reading; a batch is refused on a high site.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createBrowserServer } from '../lib/server.mjs'
import { createHuman, DEFAULT_REGISTRY } from '../lib/human.mjs'
import { TOOLS, HAXJOBS_TOOLS } from '../lib/tools.mjs'

const REGISTRY = JSON.parse(readFileSync(DEFAULT_REGISTRY, 'utf8'))
const work = mkdtempSync(join(tmpdir(), 'hax-lean-'))
const apps = join(work, 'campaign', 'applications')
mkdirSync(join(apps, 'r'), { recursive: true })
const cv = join(apps, 'r', 'cv.pdf')
writeFileSync(cv, '%PDF-1.4 fake')
test.after(() => rmSync(work, { recursive: true, force: true }))

// A job board results page: a list of cards and an open posting pane, nested as a real page is.
const n = (ref, role, name, props = {}, children = []) => ({ ref, role, name, props, children })
const board = (url) => n('root', 'RootWebArea', 'AI Engineer jobs', { url }, [
  n('nav', 'navigation', 'Main', {}, [n('home', 'link', 'Home'), n('search', 'searchbox', 'What')]),
  n('list', 'list', 'Results', {}, [
    n('c1', 'listitem', '', {}, [n('t1', 'heading', 'full details of Machine Learning Engineer', { level: 3 }), n('b1', 'button', 'full details of Machine Learning Engineer'), n('s1', 'button', 'Save job Toggle')]),
    n('c2', 'listitem', '', {}, [n('t2', 'heading', 'full details of AI Engineer', { level: 3 }), n('b2', 'button', 'full details of AI Engineer'), n('s2', 'button', 'Save job Toggle')]),
  ]),
  n('pane', 'region', 'Job Post Details', {}, [
    n('ph', 'heading', 'Machine Learning Engineer', { level: 2 }),
    n('pt', 'StaticText', 'Python, FastAPI and LLM workflows. London, hybrid.'),
    n('apply', 'button', 'Apply now'),
  ]),
  n('form', 'form', '', {}, [
    n('name', 'textbox', 'Name*'), n('email', 'textbox', 'Email*'), n('pw', 'textbox', 'Password', { password: true }),
    n('upl', 'button', 'Resume*', { file: true, value: 'No file chosen' }),
  ]),
])

function fake(url = 'https://jobs.example.com/search?q=ai') {
  const log = []
  let pagesCalls = 0
  const page = { pageId: 5, url, title: 'AI Engineer jobs', selected: true }
  const backend = {
    log,
    get pagesCalls() { return pagesCalls },
    pages: async () => { pagesCalls++; return [{ ...page }] },
    snapshot: async () => ({ url: page.url, title: page.title, root: board(page.url) }),
    click: async (id, ref, o) => { log.push(['click', ref, o?.human ? 'human' : 'plain']); if (ref === 'boom') throw new Error('no box') },
    hover: async (id, ref) => { log.push(['hover', ref]) },
    fill: async (id, ref, v) => { log.push(['fill', ref, v]) },
    typeText: async (id, t) => { log.push(['type', t]) },
    pressKey: async (id, k) => { log.push(['key', k]) },
    waitFor: async (id, texts) => { log.push(['wait', texts]); return { found: texts[0] } },
    upload: async (id, ref, paths) => { log.push(['upload', ref, paths]) },
    navigate: async (id, o) => { log.push(['nav', o]); page.url = o.url ?? page.url; return { url: page.url } },
    evaluate: async (id, o) => { log.push(['evaluate', o]); return { value: 'Machine Learning Engineer\n\n\n\nPython, FastAPI and LLM workflows.\nLondon, hybrid.' } },
  }
  return { backend, log, page }
}

function setup({ url, human = null } = {}) {
  const f = fake(url)
  const server = createBrowserServer({ backend: f.backend, roots: [apps], tempDir: join(work, 'tmp'), human })
  const call = async (name, args = {}) => {
    const r = await server.call(name, { pageId: 5, ...args })
    return { ...r, text: r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n') }
  }
  return { ...f, server, call }
}
const uidOf = (text, label) => text.match(new RegExp(`uid=(\\S+) \\S+ "${label.replace(/[*?()]/g, '\\$&')}"`))?.[1]

test('S1: the HaxJobs tools are listed beside the 24 chrome-devtools-mcp ones', () => {
  assert.deepEqual([...HAXJOBS_TOOLS].sort(), ['batch', 'compose', 'credential_list', 'credential_request', 'find', 'network_requests', 'page_text', 'select_option', 'wait_for_change', 'wait_for_element'])
  for (const name of HAXJOBS_TOOLS) assert.ok(TOOLS.some((t) => t.name === name), name)
  const snap = TOOLS.find((t) => t.name === 'take_snapshot').inputSchema.properties
  for (const k of ['interactive', 'root_uid', 'max_lines']) assert.ok(k in snap, k)
})

test('S1: find returns only the matching elements, with uids the other tools accept', async () => {
  const t = setup()
  const r = await t.call('find', { query: 'apply' })
  assert.equal(r.isError, false)
  assert.match(r.text, /^## Found 1 element/)
  assert.match(r.text, /uid=\S+ button "Apply now"/)
  assert.doesNotMatch(r.text, /Save job|Name\*/)
  const clicked = await t.call('click', { uid: uidOf(r.text, 'Apply now') })
  assert.equal(clicked.isError, false)
  assert.deepEqual(t.log.at(-1), ['click', 'apply', 'plain'])
})

test('S1: find matches every word, in role, name or value, and says how many more there are', async () => {
  const t = setup()
  const r = await t.call('find', { query: 'save job', limit: 1 })
  assert.match(r.text, /^## Found 2 element/)
  assert.equal((r.text.match(/uid=/g) ?? []).length, 1)
  assert.match(r.text, /1 more/)
  assert.match((await t.call('find', { query: 'textbox email' })).text, /"Email\*"/)
  const none = await t.call('find', { query: 'salary expectations' })
  assert.equal(none.isError, false)
  assert.match(none.text, /Nothing on page 5 matches "salary expectations"/)
})

test('S1: an interactive snapshot keeps the controls and headings and drops the rest', async () => {
  const t = setup()
  const full = (await t.call('take_snapshot')).text
  const r = await t.call('take_snapshot', { interactive: true })
  assert.ok(r.text.length < full.length)
  assert.match(r.text, /searchbox "What"/)
  assert.match(r.text, /heading "Machine Learning Engineer"/)
  assert.doesNotMatch(r.text, /StaticText|Python, FastAPI|region|listitem/)
  assert.equal((await t.call('fill', { uid: uidOf(r.text, 'Name*'), value: 'Arinze' })).isError, false)
})

test('S1: root_uid reads one region of the page, by a uid from the snapshot before', async () => {
  const t = setup()
  const full = (await t.call('take_snapshot')).text
  const r = await t.call('take_snapshot', { root_uid: uidOf(full, 'Job Post Details') })
  assert.equal(r.isError, false)
  assert.match(r.text, /region "Job Post Details"/)
  assert.match(r.text, /Python, FastAPI and LLM workflows/)
  assert.match(r.text, /button "Apply now"/)
  assert.doesNotMatch(r.text, /Save job|Email/)
  assert.equal((await t.call('click', { uid: uidOf(r.text, 'Apply now') })).isError, false)
  const gone = await t.call('take_snapshot', { root_uid: '1_999' })
  assert.equal(gone.isError, true)
})

test('S1: max_lines cuts a long snapshot and says how to narrow it', async () => {
  const t = setup()
  const r = await t.call('take_snapshot', { max_lines: 4 })
  assert.equal(r.text.split('\n').filter((l) => l.includes('uid=')).length, 4)
  assert.match(r.text, /\d+ more lines/)
  assert.match(r.text, /interactive|root_uid|find/)
})

test('S1: page_text gives the page text without uids, tidied, and can save it', async () => {
  const t = setup()
  const r = await t.call('page_text')
  assert.equal(r.isError, false)
  assert.doesNotMatch(r.text, /uid=/)
  assert.match(r.text, /Machine Learning Engineer\n\nPython, FastAPI/)
  const fn = t.log.at(-1)[1].fn
  assert.match(fn, /innerText/)
  const short = await t.call('page_text', { maxChars: 20 })
  assert.match(short.text, /cut at 20 characters/)
  const file = join(work, 'tmp', 'posting.txt')
  const saved = await t.call('page_text', { filePath: file })
  assert.match(saved.text, /Saved the text of page 5/)
  assert.match(readFileSync(file, 'utf8'), /LLM workflows/)
  const one = await t.call('page_text', { uid: uidOf((await t.call('take_snapshot')).text, 'Job Post Details') })
  assert.equal(t.log.at(-1)[1].args.length, 1)
  assert.equal(one.isError, false)
})

// Human mode on a high site: the reading tools work, quietly, and count as reading.
function human(url = 'https://uk.indeed.com/jobs?q=AI+Engineer&l=London') {
  const dir = mkdtempSync(join(work, 'h-'))
  const clock = { t: Date.parse('2026-11-20T12:00:00Z') }
  const waits = []
  const H = createHuman({ registry: REGISTRY, dir, now: () => new Date(clock.t), sleep: async (ms) => { waits.push(ms); clock.t += ms }, random: () => 0.5 })
  return { ...setup({ url, human: H }), waits }
}

test('S1: in human mode find and page_text read quietly and take reading time', async () => {
  const t = human()
  const f = await t.call('find', { query: 'apply' })
  assert.equal(f.isError, false)
  assert.match(f.text, /Apply now/)
  const p = await t.call('page_text')
  assert.equal(p.isError, false)
  assert.equal(t.log.at(-1)[1].isolated, true, 'the text is read in its own world')
  const s = await t.call('take_snapshot', { interactive: true })
  assert.equal(s.isError, false)
})

test('S2: a batch is refused on a high site: one action per call there', async () => {
  const t = human()
  const r = await t.call('batch', { actions: [{ tool: 'click', uid: '1_1' }] })
  assert.equal(r.isError, true)
  assert.match(r.text, /batch is not used on indeed in human mode/)
})

test('S2: a batch runs its steps in order and reports each one', async () => {
  const t = setup()
  const s = (await t.call('take_snapshot')).text
  const r = await t.call('batch', { actions: [
    { tool: 'fill', uid: uidOf(s, 'Name*'), value: 'Arinze' },
    { tool: 'fill', uid: uidOf(s, 'Email*'), value: 'a@example.com' },
    { tool: 'upload_file', uid: uidOf(s, 'Resume*'), filePaths: [cv] },
    { tool: 'press_key', key: 'Tab' },
    { tool: 'wait_for', text: ['Apply now'] },
    { tool: 'click', uid: uidOf(s, 'Apply now') },
  ] })
  assert.equal(r.isError, false, r.text)
  assert.match(r.text, /6 of 6 steps done/)
  assert.deepEqual(t.log.map((l) => l[0]), ['fill', 'fill', 'upload', 'key', 'wait', 'click'])
})

test('S2: a batch is checked as a whole first: a bad step means nothing runs', async () => {
  const t = setup()
  const s = (await t.call('take_snapshot')).text
  for (const bad of [
    [{ tool: 'fill', uid: uidOf(s, 'Name*'), value: 'x' }, { tool: 'fill', uid: uidOf(s, 'Password'), value: 'x' }],
    [{ tool: 'fill', uid: uidOf(s, 'Name*'), value: 'x' }, { tool: 'navigate_page', url: 'https://x' }],
    [{ tool: 'batch', actions: [] }],
    [{ tool: 'click', uid: '9_9' }],
    [],
  ]) {
    const r = await t.call('batch', { actions: bad })
    assert.equal(r.isError, true, JSON.stringify(bad))
  }
  assert.deepEqual(t.log, [])
})

test('S2: a batch stops at the first step that fails and says what ran', async () => {
  const t = setup()
  const s = (await t.call('take_snapshot')).text
  const r = await t.call('batch', { actions: [
    { tool: 'fill', uid: uidOf(s, 'Name*'), value: 'Arinze' },
    { tool: 'upload_file', uid: uidOf(s, 'Resume*'), filePaths: [join(work, 'missing.pdf')] },
    { tool: 'click', uid: uidOf(s, 'Apply now') },
  ] })
  assert.equal(r.isError, true)
  assert.match(r.text, /1 of 3 steps done/)
  assert.match(r.text, /step 2 \(upload_file\)/)
  assert.deepEqual(t.log.map((l) => l[0]), ['fill'])
})

test('S2: a human-mode click asks the extension for its pages at most twice', async () => {
  const t = human()
  const s = (await t.call('take_snapshot')).text
  const before = t.backend.pagesCalls
  const r = await t.call('click', { uid: uidOf(s, 'full details of AI Engineer') })
  assert.equal(r.isError, false, r.text)
  assert.ok(t.backend.pagesCalls - before <= 2, `pages asked ${t.backend.pagesCalls - before} times`)
})
