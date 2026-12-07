// Plan 017a S3: haxjobs-data, the host half that answers the page's reads by running four read-only hj commands.
// Written before the code. Floor 1: every write command is refused by name, and the four reads run with --json.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { READS, ROUTE, PAPERS, planRead, runRead, readRole, readStory, guard, makeResource, parseAnswer, makeAnswer, readDocuments, readCv, readCvPdf, makeCvRoute } from '../haxjobs-data/index.js'

const ROOT = resolve(import.meta.dirname, '..', '..', '..', '..')

test('exactly five reads (today added 2026-12-01), each an hj command ending in --json', () => {
  assert.deepEqual(Object.keys(READS).sort(), ['brief', 'next', 'people', 'status', 'today'])
  assert.deepEqual(planRead('brief'), ['brief', '--json'])
  assert.deepEqual(planRead('next'), ['next', '--json'])
  assert.deepEqual(planRead('status'), ['timeline', 'status', '--json'])
  assert.deepEqual(planRead('people'), ['contact', 'show', '--json'])
})

test('every write command, and anything unknown, is refused by name', () => {
  for (const q of ['timeline add', 'timeline', 'mail apply', 'mail live', 'mail sync', 'contact stage', 'contact add', 'bank add',
    'bank set', 'bank seen', 'log', 'handoff', 'pack', 'fill record', 'site set', 'source check', 'tidy', 'try', 'brief --yes',
    'next; rm -rf /', '', undefined, '__proto__', 'constructor', 'toString']) {
    assert.equal(planRead(q), null, String(q))
  }
})

test('runRead runs node hj/bin/hj.mjs from the repo root with a timeout, and parses the JSON', async () => {
  const calls = []
  const exec = async (file, args, opts) => { calls.push({ file, args, opts }); return { stdout: '{"steps":[]}' } }
  const out = await runRead('next', { root: '/r', exec })
  assert.deepEqual(out, { steps: [] })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].file, process.execPath)
  assert.deepEqual(calls[0].args, ['/r/hj/bin/hj.mjs', 'next', '--json'])
  assert.equal(calls[0].opts.cwd, '/r')
  assert.ok(calls[0].opts.timeout > 0 && calls[0].opts.timeout <= 60000)
  await assert.rejects(runRead('timeline add', { root: '/r', exec }), /not a read/)
  assert.equal(calls.length, 1, 'a refused read never runs')
})

test('guard: only this server, from the page itself', () => {
  const req = (headers) => new Request('http://placeholder/haxjobs/read?q=next', { headers })
  assert.equal(guard(req({ host: '127.0.0.1:3181' }), { port: 3181 }), null)
  assert.equal(guard(req({ host: 'localhost:3181', 'sec-fetch-site': 'same-origin', origin: 'http://localhost:3181' }), { port: 3181 }), null)
  assert.match(guard(req({ host: 'evil.example:3181' }), { port: 3181 }), /host/)
  assert.match(guard(req({ host: '127.0.0.1:9999' }), { port: 3181 }), /host/)
  assert.match(guard(req({ host: '127.0.0.1:3181', origin: 'http://evil.example' }), { port: 3181 }), /origin/)
  assert.match(guard(req({ host: '127.0.0.1:3181', 'sec-fetch-site': 'cross-site' }), { port: 3181 }), /cross-site/)
})

test('the resource answers JSON for a read, 400 for anything else, 403 for a stranger, and never caches', async () => {
  const resource = makeResource({ port: 3181, read: async (q) => ({ q }) })
  const get = (q, host = '127.0.0.1:3181') => resource(new Request(`http://placeholder${ROUTE}?q=${encodeURIComponent(q)}`, { headers: { host } }))
  const ok = await get('people')
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('cache-control'), 'no-store')
  assert.equal(ok.headers.get('access-control-allow-origin'), null)
  assert.deepEqual(await ok.json(), { ok: true, q: 'people', data: { q: 'people' } })
  assert.equal((await get('timeline add')).status, 400)
  assert.equal((await get('next', 'evil.example:3181')).status, 403)
})

test('a failing read is a 500 with the reason, not a crash', async () => {
  const resource = makeResource({ port: 3181, read: async () => { throw new Error('hj exited 2') } })
  const res = await resource(new Request(`http://placeholder${ROUTE}?q=next`, { headers: { host: '127.0.0.1:3181' } }))
  assert.equal(res.status, 500)
  assert.match((await res.json()).error, /hj exited 2/)
})

test('live: hj next --json from the real campaign parses and leaves the timeline as it was', async () => {
  const timeline = join(ROOT, 'campaign', 'timeline.jsonl')
  const before = readFileSync(timeline, 'utf8')
  const out = await runRead('next', { root: ROOT })
  assert.ok(Array.isArray(out.steps))
  assert.equal(readFileSync(timeline, 'utf8'), before)
})

test('the bundle mounts haxjobs-data by file path with the repo root pinned, and injects webServer and agents', async () => {
  const mod = await import('../haxjobs-data/index.js')
  assert.deepEqual(mod.inject, ['webServer', 'agents', 'agentPresets', 'permissionPresets', 'sessionTitle', 'workspaceRegistry'])
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxjobs-data\n\s+name: file:\/\/.*\/harness\/dsh\/haxjobs\/haxjobs-data\/index\.js\n\s+config:\n\s+root: \//)
})

// Plan 017g slice 2: one role's papers for the canvas, by a fixed list of names.
test('017g: readRole returns the papers that exist, in the fixed order, with words for names', async () => {
  const files = { 'fit.md': 'why', 'SEND.md': 'what', 'posting.md': 'advert', 'notes.txt': 'never' }
  const reads = []
  const readFile = async (p) => { reads.push(p); const f = p.split('/').at(-1); if (!(f in files)) { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e } return files[f] }
  const out = await readRole('2026-11-30-incident-founders-associate-product', { root: '/r', readFile })
  assert.equal(out.app_id, '2026-11-30-incident-founders-associate-product')
  assert.deepEqual(out.papers.map((p) => p.name), ['SEND.md', 'fit.md', 'posting.md'])
  assert.deepEqual(out.papers.map((p) => p.label), ['What goes out', 'Why it fits', 'The advert'])
  const papers = reads.filter((p) => p !== '/r/campaign/timeline.jsonl')
  assert.equal(reads.length - papers.length, 1, 'the timeline is read once, for the story')
  assert.ok(papers.every((p) => p.startsWith('/r/campaign/applications/2026-11-30-incident-founders-associate-product/')))
  assert.ok(papers.every((p) => PAPERS.some((x) => p.endsWith('/' + x.name))), 'only the fixed names are read')
})

// Plan 017j S5: a role object shows where the role stands, from its own timeline lines, corrections honoured.
test('017j: readStory keeps only this role, takes a correction, drops a voided line and names the role', async () => {
  const id = '2026-12-01-kroo-backend-engineer'
  const T = [
    { ts: '2026-12-01T09:00:00Z', event: 'role/scored', app_id: id, company: 'Kroo', role: 'Backend Engineer', url: 'https://x/y', verdict: 'APPLY', score: 7 },
    { ts: '2026-12-01T09:01:00Z', event: 'role/scored', app_id: '2026-12-01-kroo-backend-engineer-two', company: 'Other' },
    { ts: '2026-12-02T10:00:00Z', event: 'application/submitted', app_id: id, treatment: 'T1' },
    { ts: '2026-12-03T10:00:00Z', event: 'response/received', app_id: id, kind: 'acknowledged' },
    { ts: '2026-12-03T11:00:00Z', event: 'timeline/corrected', app_id: id, corrects_ts: '2026-12-03T10:00:00Z', corrects_event: 'response/received', set: { kind: 'interview' } },
    { ts: '2026-12-04T10:00:00Z', event: 'strategy/observed', app_id: id },
    { ts: '2026-12-04T11:00:00Z', event: 'timeline/corrected', app_id: id, corrects_ts: '2026-12-04T10:00:00Z', corrects_event: 'strategy/observed', void: true },
  ].map((e) => JSON.stringify(e)).join('\n') + '\nnot json\n'
  const out = await readStory(id, { root: '/r', readFile: async () => T })
  assert.equal(out.company, 'Kroo')
  assert.equal(out.role, 'Backend Engineer')
  assert.equal(out.url, 'https://x/y')
  assert.deepEqual(out.story.map((e) => e.event), ['role/scored', 'application/submitted', 'response/received'])
  assert.equal(out.story[2].kind, 'interview', 'the correction is taken')
  assert.equal(out.story[0].verdict, 'APPLY')
  assert.equal(out.story[0].company, undefined, 'only the story fields are kept')
  const none = await readStory(id, { root: '/r', readFile: async () => { const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e } })
  assert.deepEqual(none, { company: null, role: null, url: null, story: [] })
})

test('017g: readRole refuses a bad id before reading anything, and cuts a paper at 200 kB', async () => {
  let reads = 0
  const readFile = async () => { reads++; return 'x'.repeat(300 * 1024) }
  for (const bad of ['../x', '2026-11-30-a/../../etc', '2026-11-30-Acme', '2026-1-1-x', 'x', '', undefined, '2026-11-30-a?b']) {
    await assert.rejects(readRole(bad, { root: '/r', readFile }), /not a role/, String(bad))
  }
  assert.equal(reads, 0)
  const out = await readRole('2026-11-30-a', { root: '/r', readFile })
  assert.ok(out.papers.every((p) => p.text.length === 200 * 1024 && p.cut === true))
})

test('017g: the resource answers q=role&app=<id>, and a bad or missing id is a 400', async () => {
  const resource = makeResource({ port: 3181, read: async (q) => ({ q }), role: async (id) => { if (!/^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/.test(id ?? '')) throw Object.assign(new Error('not a role'), { status: 400 }); return { app_id: id, papers: [] } } })
  const get = (qs) => resource(new Request(`http://placeholder${ROUTE}?${qs}`, { headers: { host: '127.0.0.1:3181' } }))
  const ok = await get('q=role&app=2026-11-30-a')
  assert.equal(ok.status, 200)
  assert.deepEqual((await ok.json()).data, { app_id: '2026-11-30-a', papers: [] })
  assert.equal((await get('q=role&app=..%2Fx')).status, 400)
  assert.equal((await get('q=role')).status, 400)
})

// ---- Plan 017i slice 3: the one write, a message to Hax ----

test('017i: parseAnswer trims the answer and refuses an empty, long or badly identified one', () => {
  assert.deepEqual(parseAnswer({ sessionId: 'chat-1', text: '  I did it.  ' }), { sessionId: 'chat-1', text: 'I did it.' })
  assert.throws(() => parseAnswer({ sessionId: 'chat-1', text: '   ' }), /empty/)
  assert.deepEqual(parseAnswer({ text: 'x' }), { sessionId: '', text: 'x' }, 'no session means start the chat')
  assert.throws(() => parseAnswer({ sessionId: 'not a session!', text: 'x' }), /sessionId/)
  assert.throws(() => parseAnswer({ sessionId: 'chat-1', text: 'x'.repeat(4001) }), /longer/)
})

test('017i: the answer route sends one user message to the live agent, and starts the chat when none is open', async () => {
  const calls = []
  const agents = { get: (id) => (id === 'open' ? { followup: (m) => calls.push(m) } : undefined) }
  const made = { sessionId: 'made-1', agent: { followup: (m) => calls.push(m) } }
  const handler = makeAnswer({ port: 3199, agents, create: async () => made })
  const call = async (body, method = 'POST') => {
    const req = Readable.from(method === 'POST' ? [Buffer.from(JSON.stringify(body))] : [])
    req.method = method
    req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }
    let resolve
    const done = new Promise((r) => { resolve = r })
    const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
    await handler(req, res)
    await done
    return { status: res.statusCode, body: JSON.parse(res.body) }
  }
  const open = await call({ sessionId: 'open', text: 'I did it.' })
  assert.equal(open.status, 200)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].role, 'user')
  assert.deepEqual(calls[0].content, [{ type: 'text', text: 'I did it.' }])
  assert.equal(calls[0].source.kind, 'user')
  const started = await call({ text: 'Start it.' })
  assert.equal(started.status, 200)
  assert.equal(started.body.sessionId, 'made-1')
  assert.equal(calls.length, 2)
  const get = await call(null, 'GET')
  assert.equal(get.status, 405)
})


// ---- 017i slice 7: the CVs and their real PDFs ----

test('017i: the CV list names the base CVs and says which have a PDF', async () => {
  const out = await readDocuments({ root: ROOT })
  const names = out.items.map((i) => i.name)
  assert.ok(names.includes('hands-on'))
  assert.equal(out.items.find((i) => i.name === 'hands-on').pdf, true)
  assert.equal(out.items.find((i) => i.name === 'software').pdf, false)
})

test('017i: one CV reads its markdown, points at its PDF, and the PDF is a real PDF', async () => {
  const cv = await readCv({ root: ROOT, name: 'hands-on' })
  assert.match(cv.markdown, /Sam/)
  assert.equal(cv.pdf, true)
  assert.equal(cv.pdfUrl, '/haxjobs/cv?name=hands-on')
  const pdf = await readCvPdf({ root: ROOT, name: 'hands-on' })
  assert.equal(pdf.body.subarray(0, 4).toString(), '%PDF')
  await assert.rejects(readCvPdf({ root: ROOT, name: 'software' }), /no PDF/)
  await assert.rejects(readCvPdf({ root: ROOT, name: '../hax.person' }), /not a CV name/)
})

test('017i: the CV route serves a PDF inline and refuses a name it does not have', async () => {
  const route = makeCvRoute({
    port: 3199,
    pdf: async (name) => {
      if (name !== 'hands-on') throw Object.assign(new Error('no PDF for this CV'), { status: 404 })
      return { body: Buffer.from('%PDF-1.4 test'), file: 'cv.pdf' }
    },
  })
  const req = (name) => new Request(`http://127.0.0.1:3199/haxjobs/cv?name=${encodeURIComponent(name)}`, {
    headers: { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' },
  })
  const ok = await route(req('hands-on'))
  assert.equal(ok.status, 200)
  assert.equal(ok.headers.get('content-type'), 'application/pdf')
  assert.match(ok.headers.get('content-disposition'), /inline/)
  const missing = await route(req('software'))
  assert.equal(missing.status, 404)
})
