// Plan 005 slice 5: the hj MCP server (stdio, JSON-RPC 2.0, one message per line).
// Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { writePerson } from './helpers.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

function start(env = {}) {
  const p = spawn(process.execPath, [SERVER], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map(), stray = []
  createInterface({ input: p.stdout }).on('line', (l) => {
    let m
    try { m = JSON.parse(l) } catch { stray.push(l); return }
    const w = waiting.get(m.id)
    if (w) { waiting.delete(m.id); w(m) } else stray.push(l)
  })
  let next = 1
  const send = (method, params, raw) => new Promise((res) => {
    const id = next++
    waiting.set(raw ? null : id, res)
    p.stdin.write((raw ?? JSON.stringify({ jsonrpc: '2.0', id, method, params })) + '\n')
  })
  const notify = (method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  return { p, send, notify, stray, stop: () => p.kill() }
}

const init = async (s) => {
  const r = await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
  s.notify('notifications/initialized')
  return r
}
const call = (s, name, args = {}) => s.send('tools/call', { name, arguments: args })
const body = (r) => JSON.parse(r.result.content[0].text)

test('initialize and tools/list: the nine hj tools with schemas', async () => {
  const s = start()
  try {
    const r = await init(s)
    assert.equal(r.result.protocolVersion, '2025-06-18')
    assert.equal(r.result.serverInfo.name, 'haxjobs-mcp')
    assert.ok(r.result.capabilities.tools)
    const t = await s.send('tools/list', {})
    const names = t.result.tools.map((x) => x.name).sort()
    assert.deepEqual(names, ['answer', 'brief', 'handoff', 'ledger_add', 'ledger_check', 'ledger_status', 'lint', 'model_usable', 'pack'])
    for (const x of t.result.tools) { assert.equal(x.inputSchema.type, 'object'); assert.ok(x.description.length > 20) }
    assert.deepEqual((await s.send('ping', {})).result, {})
    assert.deepEqual(s.stray, []) // nothing but JSON-RPC on stdout
  } finally { s.stop() }
})

test('tools/call answer and model_usable work on the real campaign files', async () => {
  const s = start()
  try {
    await init(s)
    const a = await call(s, 'answer', { question: 'What are your salary expectations?' })
    assert.equal(a.result.isError, false)
    assert.equal(body(a).best.id, 'f01')
    const m = await call(s, 'model_usable')
    assert.ok(body(m).claims.length > 50)
  } finally { s.stop() }
})

test('ledger tools on a scratch campaign: add, refuse, status, check', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    // The role must be inside its 72-hour window to count as open, so the date is today's, not a fixed one
    // (fixed 2026-11-04 made this test fail on 2026-11-07, when the role became overdue).
    const today = new Date().toISOString().slice(0, 10)
    const good = await call(s, 'ledger_add', { event: 'role/scored', app_id: `${today}-acme-ai-engineer`, by: 'agent', model: 'deepseek-flash',
      fields: { company: 'Acme', role: 'AI Engineer', url: 'https://jobs.example.com/1', first_seen_at: today, verdict: 'APPLY', score: 80 } })
    assert.equal(good.result.isError, false, good.result.content[0].text)
    const bad = await call(s, 'ledger_add', { event: 'role/scored', app_id: '2026-11-04-x-role', by: 'agent', model: 'deepseek-flash', fields: {} })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /company/)
    assert.equal(readFileSync(join(root, 'campaign', 'ledger.jsonl'), 'utf8').trim().split('\n').length, 1)
    assert.equal(body(await call(s, 'ledger_status')).open.length, 1)
    assert.equal(body(await call(s, 'ledger_check')).errors.length, 0)
  } finally { s.stop() }
})

test('brief and handoff: the state survives a tool round trip, and a dry run writes nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const b = body(await call(s, 'brief'))
    assert.equal(b.person.full_name, 'Test Person')
    assert.equal(b.handoff, null)
    const h = await call(s, 'handoff', { doing: 'Drafting', next: 'Packing', questions: ['Which CV?'], files: ['a.md'] })
    assert.equal(h.result.isError, false, h.result.content[0].text)
    assert.equal(body(h).record.doing, 'Drafting')
    const dry = await call(s, 'handoff', { doing: 'x', next: 'y', dry_run: true })
    assert.equal(body(dry).dry_run, true)
    const b2 = body(await call(s, 'brief'))
    assert.equal(b2.handoff.doing, 'Drafting')
    assert.deepEqual(b2.handoff.open_questions, ['Which CV?'])
    const bad = await call(s, 'handoff', { doing: 'x' })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /next is required/)
  } finally { s.stop() }
})

test('initialize names the person from the manifest, not from the code', async () => {  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root, { fullName: 'Ada Example', campaignId: 't1' })
  const s = start({ HJ_ROOT: root })
  try {
    const r = await init(s)
    assert.match(r.result.instructions, /Campaign tools for Ada Example's job search/)
    assert.doesNotMatch(r.result.instructions, /Sam/)
  } finally { s.stop() }
  const real = start()
  try {
    const r = await init(real)
    assert.match(r.result.instructions, /Campaign tools for /)
  } finally { real.stop() }
})

test('bad input: unknown tool, bad app_id, out of bounds, unknown method, broken JSON', async () => {
  const s = start()
  try {
    await init(s)
    assert.equal((await call(s, 'nope')).error.code, -32602)
    const bad = await call(s, 'pack', { app_id: '../../etc' })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /app_id/)
    const far = await call(s, 'pack', { app_id: '2026-11-02-lendable-ai-engineer', out: 'C:/Windows/hj-test' })
    assert.equal(far.result.isError, true)
    assert.match(far.result.content[0].text, /out/)
    const lintFar = await call(s, 'lint', { files: ['C:/Windows/win.ini'] })
    assert.equal(lintFar.result.isError, true)
    assert.equal((await s.send('no/such/method', {})).error.code, -32601)
    const parse = await s.send(null, null, '{broken')
    assert.equal(parse.error.code, -32700)
  } finally { s.stop() }
})
