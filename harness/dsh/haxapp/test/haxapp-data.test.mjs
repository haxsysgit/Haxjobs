// Plan 017a S3: haxapp-data, the host half that answers the page's reads by running four read-only hj commands.
// Written before the code. Floor 1: every write command is refused by name, and the four reads run with --json.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { READS, ROUTE, PAPERS, planRead, runRead, readRole, guard, makeResource } from '../haxapp-data/index.js'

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
  const req = (headers) => new Request('http://placeholder/haxapp/read?q=next', { headers })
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

test('the bundle mounts haxapp-data by file path with the repo root pinned, and injects webServer', async () => {
  const mod = await import('../haxapp-data/index.js')
  assert.deepEqual(mod.inject, ['webServer'])
  const patch = readFileSync(join(import.meta.dirname, '..', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: haxapp-data\n\s+name: file:\/\/.*\/harness\/dsh\/haxapp\/haxapp-data\/index\.js\n\s+config:\n\s+root: \//)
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
  assert.ok(reads.every((p) => p.startsWith('/r/campaign/applications/2026-11-30-incident-founders-associate-product/')))
  assert.ok(reads.every((p) => PAPERS.some((x) => p.endsWith('/' + x.name))), 'only the fixed names are read')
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
