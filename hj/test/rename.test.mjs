// Plan 011 slice 1: the ledger became the timeline (owner, 2026-11-15: "calling it ledger i dont like that").
// The old names keep working until the plan closes: the manifest key, the command, the MCP tools, and the key
// fill records written before the rename carry.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync, spawn } from 'node:child_process'
import { loadPerson } from '../lib/person.mjs'
import { testManifest } from './helpers.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..', '..')
const HJ = join(ROOT, 'hj', 'bin', 'hj.mjs')
const MCP = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

test('a pack that still names paths.ledger is read as paths.timeline', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  try {
    const m = testManifest()
    m.paths.ledger = m.paths.timeline
    delete m.paths.timeline
    writeFileSync(join(root, 'hax.person.json'), JSON.stringify(m))
    assert.equal(loadPerson(root).paths.timeline, join(root, 'campaign', 'timeline.jsonl'))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the live campaign: the file moved without a byte changed, and both commands check it the same', () => {
  // The 127 lines committed as the ledger in 9cdaeb5 open the timeline unchanged (line endings as git stores
  // them); lines added later are checked by timeline check below.
  const lines = (text) => text.replace(/\r\n/g, '\n').split('\n').filter(Boolean)
  const before = lines(execFileSync('git', ['show', '9cdaeb5:campaign/ledger.jsonl'], { cwd: ROOT, encoding: 'utf8' }))
  const now = lines(readFileSync(join(ROOT, 'campaign', 'timeline.jsonl'), 'utf8'))
  assert.equal(before.length, 127)
  assert.deepEqual(now.slice(0, before.length), before)
  const a = execFileSync(process.execPath, [HJ, 'timeline', 'check', '--json'], { cwd: ROOT, encoding: 'utf8' })
  const b = execFileSync(process.execPath, [HJ, 'ledger', 'check', '--json'], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(a, b)
})

test('the old MCP name ledger_check answers as timeline_check', async () => {
  const p = spawn(process.execPath, [MCP], { cwd: ROOT })
  const out = []
  p.stdout.on('data', (d) => out.push(d))
  const send = (id, method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  send(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } })
  send(2, 'tools/call', { name: 'ledger_check', arguments: {} })
  send(3, 'tools/call', { name: 'timeline_check', arguments: {} })
  await new Promise((ok) => { const t = setInterval(() => { if (Buffer.concat(out).toString().split('\n').filter(Boolean).length >= 3) { clearInterval(t); ok() } }, 20) })
  p.kill()
  const replies = Buffer.concat(out).toString().split('\n').filter(Boolean).map((l) => JSON.parse(l))
  const byId = Object.fromEntries(replies.map((r) => [r.id, r]))
  assert.equal(byId[2].result.content[0].text, byId[3].result.content[0].text)
})
