// Plan 035: an archived campaign folder is read-only for locks, CLI writes and MCP writes; reads and tests still work.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { CODE_ROOT } from '../lib/code.mjs'
import { assertWritableRoot, archiveInfo } from '../lib/root.mjs'
import { withLock } from '../lib/lock.mjs'
import { readTimeline, check } from '../lib/timeline.mjs'
import { brief } from '../lib/state.mjs'
import { importCampaign } from '../lib/importer.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function archivedPack() {
  const root = mkdtempSync(join(tmpdir(), 'hj-archive-')); made.push(root)
  writePerson(root, { revision: 7 })
  const app = '2026-12-01-acme-ai'
  const line = (o) => JSON.stringify(o) + '\n'
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), line({ ts: '2026-12-01T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 7, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'AI Engineer', url: 'https://acme.example/1', first_seen_at: '2026-12-01', verdict: 'MAYBE', score: 55, profile: 'default', found_via: 'owner' }))
  mkdirSync(join(root, 'campaign'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'ARCHIVED.json'), JSON.stringify({ schema: 'hax.archive/1', archived_on: '2026-12-17', canonical: '/home/example/.haxjobs/people/sam' }) + '\n')
  return root
}

test('assertWritableRoot and archiveInfo: an archived root refuses writes and names the canonical campaign', () => {
  const root = archivedPack()
  assert.equal(archiveInfo(root).canonical, '/home/example/.haxjobs/people/sam')
  assert.throws(() => assertWritableRoot(root, 'test write'), /archived read-only.*test write.*canonical campaign is at \/home\/example\/.haxjobs\/people\/sam/)
  const free = mkdtempSync(join(tmpdir(), 'hj-free-')); made.push(free)
  assert.doesNotThrow(() => assertWritableRoot(free, 'test write'))
  assert.equal(archiveInfo(free), null)
})

test('withLock refuses inside an archived campaign; reads and timeline check still work', () => {
  const root = archivedPack()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  assert.throws(() => withLock(join(root, 'campaign', 'timeline.jsonl'), () => { throw new Error('must not run') }), /archived read-only.*refused/)
  assert.throws(() => withLock(join(root, 'campaign', 'applications', 'x', 'posting.md'), () => {}), /archived read-only/)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before, 'the refused lock changed nothing')
  assert.equal(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length, 1)
  assert.equal(check(join(root, 'campaign', 'timeline.jsonl'), 'c1').errors.length, 0)
  assert.equal(brief(root, { now: new Date('2026-12-02T12:00:00Z') }).roles.total, 1, 'reads still work on the archived root')
})

test('CLI: read commands work from an archived root; write commands refuse before writing', () => {
  const root = archivedPack()
  const cli = join(CODE_ROOT, 'hj', 'bin', 'hj.mjs')
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '/nonexistent-hj-archive-test', HJ_DRY_RUN: '' }
  const read = spawnSync(process.execPath, [cli, 'timeline', 'check'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(read.status, 0, read.stdout + read.stderr)
  const briefRun = spawnSync(process.execPath, [cli, 'brief'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(briefRun.status, 0, briefRun.stdout + briefRun.stderr)
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const add = spawnSync(process.execPath, [cli, 'timeline', 'add', 'role/scored', '--app', '2026-12-02-beta-role', '--by', 'agent', '--model', 'deepseek-flash'], { cwd: root, env, encoding: 'utf8' })
  assert.notEqual(add.status, 0)
  assert.match(add.stderr + add.stdout, /archived read-only.*canonical campaign is at/)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  // A dry run is allowed and writes nothing.
  const dry = spawnSync(process.execPath, [cli, 'timeline', 'add', 'strategy/observed', '--app', '2026-12-01-acme-ai', '--by', 'agent', '--model', 'deepseek-flash', '--field', 'observation=test', '--dry-run'], { cwd: root, env, encoding: 'utf8' })
  assert.equal(dry.status, 0, dry.stdout + dry.stderr)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  assert.equal(existsSync(join(root, 'campaign', 'timeline.jsonl.lock')), false)
})

test('MCP: read tools work from an archived root; a write tool refuses and names the canonical campaign', () => {
  const root = archivedPack()
  const mcp = join(CODE_ROOT, 'hj', 'bin', 'hj-mcp.mjs')
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '/nonexistent-hj-archive-test', HJ_DRY_RUN: '' }
  const init = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'test' } } })
  const read = JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'brief', arguments: {} } })
  const write = JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'timeline_add', arguments: { event: 'strategy/observed', app_id: '2026-12-01-acme-ai', by: 'agent', model: 'deepseek-flash', observation: 'x' } } })
  const r = spawnSync(process.execPath, [mcp], { cwd: root, env, input: [init, read, write, ''].join('\n'), encoding: 'utf8', timeout: 20000 })
  const lines = r.stdout.split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l) } catch { return null } }).filter(Boolean)
  const byId = Object.fromEntries(lines.map((m) => [m.id, m]))
  assert.ok(byId[2], 'a read reply')
  assert.equal(Boolean(byId[2].result?.isError), false, JSON.stringify(byId[2]))
  assert.ok(byId[3], 'a refusal reply')
  assert.equal(byId[3].result?.isError, true)
  assert.match(byId[3].result.content[0].text, /archived read-only.*canonical campaign is at/)
})

test('importer: importing into an archived campaign is refused before anything is written', () => {
  const source = mkdtempSync(join(tmpdir(), 'hj-archive-src-')); made.push(source)
  writePerson(source, { revision: 7 })
  const target = archivedPack()
  const before = readFileSync(join(target, 'campaign', 'timeline.jsonl'), 'utf8')
  assert.throws(() => importCampaign({ from: source, to: target, dryRun: true }), /archived read-only.*canonical campaign/)
  assert.throws(() => importCampaign({ from: source, to: target }), /archived read-only.*canonical campaign/)
  assert.equal(readFileSync(join(target, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  assert.equal(existsSync(join(target, 'campaign', 'imported.json')), false)
})
