// Plan 028 slice 5b: one writer at a time. The lease names the holder, refuses another, expires, and every model
// write claims and releases it.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { leaseAcquire, leaseExpired, leaseShow } from '../lib/modellease.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const CLI = join(ROOT, 'hj', 'bin', 'hj.mjs')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

function person() {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-lease-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  const made = initPerson('Ada Example', { home })
  execFileSync(process.execPath, [CLI, 'model', 'add', 'person/identity', '--values', '{"full_name":"Ada Example"}', '--source', 'a test note', '--why', 'a test person'], { cwd: made.dir, env: { ...process.env, HAXJOBS_HOME: home }, encoding: 'utf8' })
  return {
    home, dir: made.dir,
    done: () => {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const envFor = (p) => ({ ...process.env, HAXJOBS_HOME: p.home })

test('028 lease: another holder refuses a model write, release frees it, and the write releases it', () => {
  const p = person()
  try {
    const acquire = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'lease', 'acquire', '--by', 'other', '--model', 'deepseek-flash', '--json'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' }))
    assert.equal(acquire.holder, 'other')
    assert.equal(leaseShow(p.dir).holder, 'other')
    let refused = null
    try {
      execFileSync(process.execPath, [CLI, 'model', 'set', 'person/identity.preferred_name', 'Ada', '--source', 'a test note', '--why', 'a test'], { cwd: p.dir, env: envFor(p), encoding: 'utf8', stdio: 'pipe' })
    } catch (err) { refused = err }
    assert.ok(refused, 'the write should be refused')
    assert.match(String(refused.stderr ?? refused.message), /leased by other/)
    assert.equal(leaseShow(p.dir).holder, 'other')
    const release = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'lease', 'release', '--by', 'other', '--json'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' }))
    assert.equal(release.ok, true)
    assert.equal(leaseShow(p.dir), null)
    execFileSync(process.execPath, [CLI, 'model', 'set', 'person/identity.preferred_name', 'Ada', '--source', 'a test note', '--why', 'a test'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' })
    assert.equal(leaseShow(p.dir), null, 'the write releases its own lease')
    const status = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'status', '--json'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' }))
    assert.equal(status.lease, null)
  } finally {
    p.done()
  }
})

test('028 lease: an expired lease does not block another writer', () => {
  const p = person()
  try {
    const start = new Date('2026-12-09T12:00:00Z')
    const lease = leaseAcquire(p.dir, { holder: 'first', model: 'deepseek-flash', ttlMinutes: 1, now: start })
    assert.equal(lease.holder, 'first')
    assert.equal(leaseExpired(lease, new Date('2026-12-09T12:02:00Z')), true)
    const next = leaseAcquire(p.dir, { holder: 'second', model: 'deepseek-flash', ttlMinutes: 60, now: new Date('2026-12-09T12:02:00Z') })
    assert.equal(next.holder, 'second')
    assert.equal(leaseShow(p.dir).holder, 'second')
  } finally {
    p.done()
  }
})

test('028 lease: the MCP model write is refused while another holds it', async () => {
  const p = person()
  try {
    execFileSync(process.execPath, [CLI, 'model', 'lease', 'acquire', '--by', 'other', '--model', 'deepseek-flash'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' })
    const s = await start(p)
    try {
      await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'lease-test', version: '0' } })
      const refused = (await s.send('tools/call', { name: 'model_set', arguments: { path: 'person/identity.preferred_name', value: 'Ada', source: 'a test note', why: 'a test', model: 'deepseek-flash' } })).result.content[0].text
      assert.match(refused, /leased by other/)
      execFileSync(process.execPath, [CLI, 'model', 'lease', 'release', '--by', 'other'], { cwd: p.dir, env: envFor(p), encoding: 'utf8' })
      const ok = body(await s.send('tools/call', { name: 'model_set', arguments: { path: 'person/identity.preferred_name', value: 'Ada', source: 'a test note', why: 'a test', model: 'deepseek-flash' } }))
      assert.equal(ok.ok, true, JSON.stringify(ok))
      assert.equal(leaseShow(p.dir), null)
    } finally {
      s.stop()
    }
  } finally {
    p.done()
  }
})

function start(p) {
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [SERVER], { cwd: p.dir, env: envFor(p), stdio: ['pipe', 'pipe', 'pipe'] })
    const waiting = new Map()
    let next = 1
    createInterface({ input: proc.stdout }).on('line', (line) => {
      let m
      try { m = JSON.parse(line) } catch { return }
      const w = waiting.get(m.id)
      if (w) { waiting.delete(m.id); w(m) }
    })
    const send = (method, params) => new Promise((res) => {
      const id = next++
      waiting.set(id, res)
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
    })
    resolve({ send, stop: () => proc.kill() })
  })
}

const body = (r) => JSON.parse(r.result.content[0].text)

test('028 review: a write that fails leaves no lease behind', () => {
  const p = person()
  try {
    const fails = [
      ['model', 'set', 'person/identity.full_name', 'Ada', '--expect', '"wrong"', '--source', 'a test note', '--why', 'a test'],
      ['model', 'rename', 'person/nothing', 'person/other', '--why', 'a test'],
      ['model', 'merge', 'person/identity', 'person/identity', '--why', 'a test'],
    ]
    for (const args of fails) {
      let failed = null
      try { execFileSync(process.execPath, [CLI, ...args], { cwd: p.dir, env: envFor(p), encoding: 'utf8', stdio: 'pipe' }) } catch (err) { failed = err }
      assert.ok(failed, `${args.slice(0, 2).join(' ')} should fail`)
      assert.equal(leaseShow(p.dir), null, `${args.slice(0, 2).join(' ')} left a lease behind`)
    }
  } finally {
    p.done()
  }
})
