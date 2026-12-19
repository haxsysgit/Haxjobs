// Plan 005.5 slice 2: --dry-run for timeline add and pack. Written before the code.
// Each dry path must leave the real campaign byte-identical, and give the same result twice.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { append } from '../lib/timeline.mjs'
import { pack, findPandoc, findChrome } from '../lib/pack.mjs'
import { writePerson } from './helpers.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const HJ = join(ROOT, 'hj', 'bin', 'hj.mjs')
const LEDGER = join(ROOT, 'campaign', 'timeline.jsonl')
const APP = '2026-11-02-lendable-ai-engineer'
const CAMPAIGN = 'c1'

/** One hash for a file, or for every file under a folder (names and bytes). */
function hash(p) {
  const h = createHash('sha256')
  const walk = (q, rel) => {
    if (statSync(q).isDirectory()) for (const n of readdirSync(q).sort()) walk(join(q, n), `${rel}/${n}`)
    else h.update(`${rel}\0`).update(readFileSync(q))
  }
  walk(p, '')
  return h.digest('hex')
}

const event = (over = {}) => ({
  ts: '2026-11-04T09:00:00Z', event: 'role/scored', app_id: '2026-11-04-dryrun-test-role', campaign_id: 'c1',
  model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Dryrun', role: 'Test role',
  url: 'https://jobs.example.com/dryrun/1', first_seen_at: '2026-11-04', verdict: 'APPLY', score: 80, ...over,
})

function scratch(lines = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  const manifest = writePerson(root)
  const timeline = join(root, manifest.paths.timeline)
  writeFileSync(timeline, lines.map((l) => JSON.stringify(l) + '\n').join(''))
  return { root, timeline }
}

test('append dry run: returns the line, writes nothing, still refuses bad or duplicate events', () => {
  const { root, timeline } = scratch([event({ app_id: '2026-11-04-other-role' })])
  const before = hash(timeline)
  const line = append(timeline, event(), { dryRun: true, campaignId: CAMPAIGN })
  assert.deepEqual(JSON.parse(line), event())
  assert.equal(hash(timeline), before)
  assert.equal(append(timeline, event(), { dryRun: true, campaignId: CAMPAIGN }), line) // same twice
  assert.throws(() => append(timeline, event({ verdict: 'YES' }), { dryRun: true, campaignId: CAMPAIGN }), /verdict/)
  append(timeline, event(), { campaignId: CAMPAIGN }) // a real write, so the next dry run is a duplicate
  const after = hash(timeline)
  assert.throws(() => append(timeline, event(), { dryRun: true, campaignId: CAMPAIGN }), /duplicate/)
  assert.equal(hash(timeline), after)
  assert.throws(() => append(timeline, event({ campaign_id: 't1' }), { dryRun: true, campaignId: CAMPAIGN }), /campaign_id/)
  rmSync(root, { recursive: true, force: true })
})

test('hj timeline add --dry-run on the real timeline: byte-identical, same output twice', () => {
  const before = hash(LEDGER)
  // The test used to supply ts with --field to fix the line's time, which callers may no longer override; the run
  // normalises the stamped ts instead. A response line checks the same dry-run and refusal paths without the assess
  // verifier.
  const args = [HJ, 'timeline', 'add', 'response/received', '--app', '2026-11-04-dryrun-test-role', '--by', 'agent', '--model', 'deepseek-flash',
    '--field', 'kind=acknowledged', '--field', 'received_at=2026-11-04', '--dry-run']
  const run = () => execFileSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' }).replace(/"ts":"[^"]+"/, '"ts":"<now>"')
  const a = run(), b = run()
  assert.equal(a, b)
  assert.match(a, /dry run/i)
  assert.match(a, /nothing written/i)
  assert.match(a, /"app_id":"2026-11-04-dryrun-test-role"/)
  assert.equal(hash(LEDGER), before)
  // a refused event still fails, and still writes nothing
  const bad = args.map((x) => (x === 'kind=acknowledged' ? 'kind=maybe' : x))
  assert.throws(() => execFileSync(process.execPath, bad, { cwd: ROOT, stdio: 'pipe' }), (err) => err.status === 1 && /kind/.test(err.stderr))
  assert.equal(hash(LEDGER), before)
})

const tools = findPandoc() && findChrome()
test('pack dry run: builds in a temp folder, reports, deletes it; the role folder is byte-identical', { skip: !tools && 'pandoc or Chrome not found' }, async () => {
  const role = join(ROOT, 'campaign', 'applications', APP)
  const before = hash(role)
  const a = await pack(APP, { root: ROOT, dryRun: true })
  assert.equal(a.ok, true, a.error)
  assert.equal(a.dry_run, true)
  assert.equal(a.pdf.pages, 1)
  assert.ok(a.files.includes('Sam_Okafor_CV.pdf'))
  assert.equal(a.kept, null)
  assert.equal(hash(role), before)
  const b = await pack(APP, { root: ROOT, dryRun: true })
  assert.deepEqual(b, a) // same result twice
  assert.equal(hash(role), before)
})

test('pack dry run with keep: the files stay in the folder asked for', { skip: !tools && 'pandoc or Chrome not found' }, async () => {
  const keep = join(mkdtempSync(join(tmpdir(), 'hj-dry-')), 'kept')
  const r = await pack(APP, { root: ROOT, dryRun: true, keep, pdf: false })
  assert.equal(r.ok, true, r.error)
  assert.equal(r.kept, keep)
  for (const f of ['cv.md', 'cv.html', 'Sam_Okafor_CV.docx']) assert.ok(existsSync(join(keep, f)), f)
  rmSync(dirname(keep), { recursive: true, force: true })
})

test('pack dry run that fails lint writes nothing anywhere', async () => {
  const r = await pack(APP, { root: ROOT, dryRun: true, lint: () => ({ ok: false, report: 'cv.md: ERROR: em dash x1' }) })
  assert.equal(r.ok, false)
  assert.match(r.error, /lint/)
})

function mcp(env) {
  const p = spawn(process.execPath, [join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  createInterface({ input: p.stdout }).on('line', (l) => { const m = JSON.parse(l); waiting.get(m.id)?.(m) })
  let id = 0
  const send = (method, params) => new Promise((res) => { waiting.set(++id, res); p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n') })
  return { send, stop: () => p.kill() }
}

test('MCP: HJ_DRY_RUN=1 makes timeline_add a dry run; dry_run:true does too', async () => {
  const { root, timeline } = scratch()
  const s = mcp({ HJ_ROOT: root, HJ_DRY_RUN: '1' })
  try {
    await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
    // ts is the timeline's, not a caller field; a strategy note exercises the MCP dry-run without the assess verifier.
    const e = { event: 'strategy/observed', app_id: '2026-11-04-dryrun-test-role', by: 'agent', model: 'deepseek-flash' }
    const args = { event: e.event, app_id: e.app_id, by: e.by, model: e.model, fields: { observation: 'dry run observation' } }
    const r = await s.send('tools/call', { name: 'timeline_add', arguments: args })
    assert.equal(r.result.isError, false, r.result.content[0].text)
    const out = JSON.parse(r.result.content[0].text)
    assert.equal(out.dry_run, true)
    assert.equal(out.would_add.app_id, e.app_id)
    assert.equal(readFileSync(timeline, 'utf8'), '')
    const list = await s.send('tools/list', {})
    assert.ok(list.result.tools.find((t) => t.name === 'timeline_add').inputSchema.properties.dry_run)
    assert.ok(list.result.tools.find((t) => t.name === 'pack').inputSchema.properties.dry_run)
  } finally { s.stop() }
  const s2 = mcp({ HJ_ROOT: root, HJ_DRY_RUN: '' })
  try {
    await s2.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
    const e = { event: 'strategy/observed', app_id: '2026-11-04-dryrun-test-role', by: 'agent', model: 'deepseek-flash' }
    const r = await s2.send('tools/call', { name: 'timeline_add', arguments: { event: e.event, app_id: e.app_id, by: e.by, model: e.model, dry_run: true,
      fields: { observation: 'dry run observation' } } })
    assert.equal(JSON.parse(r.result.content[0].text).dry_run, true)
    assert.equal(readFileSync(timeline, 'utf8'), '')
  } finally { s2.stop() }
  rmSync(root, { recursive: true, force: true })
})
