// Plan 009 slice 3, proof 6a: Hax and Claude Code can both run `hj timeline add` at the same moment.
// The read, the duplicate check and the write happen under one file lock, so two writers racing both
// land whole, valid lines and the duplicate rule still holds. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, readFileSync, existsSync, utimesSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { spawn } from 'node:child_process'
import { withLock } from '../lib/lock.mjs'

const LIB = join(dirname(fileURLToPath(import.meta.url)), '..', 'lib')
const dir = mkdtempSync(join(tmpdir(), 'hj-lock-'))
test.after(() => rmSync(dir, { recursive: true, force: true }))

test('withLock runs the function, returns its value and leaves no lock file', () => {
  const target = join(dir, 'a.jsonl')
  assert.equal(withLock(target, () => 42), 42)
  assert.equal(existsSync(`${target}.lock`), false)
})

test('the lock is released when the function throws', () => {
  const target = join(dir, 'b.jsonl')
  assert.throws(() => withLock(target, () => { throw new Error('boom') }), /boom/)
  assert.equal(existsSync(`${target}.lock`), false)
})

test('a held lock makes the second writer wait, then give up with a plain line', () => {
  const target = join(dir, 'c.jsonl')
  writeFileSync(`${target}.lock`, JSON.stringify({ pid: 1, at: new Date().toISOString() }))
  const t0 = Date.now()
  assert.throws(() => withLock(target, () => 1, { timeoutMs: 300 }), /another writer holds .*c\.jsonl.*nothing written/)
  assert.ok(Date.now() - t0 >= 280)
  rmSync(`${target}.lock`)
})

test('a lock left by a writer that died is taken over once it is stale', () => {
  const target = join(dir, 'd.jsonl')
  writeFileSync(`${target}.lock`, '{}')
  const old = new Date(Date.now() - 60_000)
  utimesSync(`${target}.lock`, old, old)
  assert.equal(withLock(target, () => 'ok', { staleMs: 30_000 }), 'ok')
})

test('two writers racing on the timeline both land whole lines, and no duplicate slips in', async () => {
  const timeline = join(dir, 'timeline.jsonl')
  writeFileSync(timeline, '')
  // Each writer appends the same 30 events for one role; the duplicate rule refuses a repeat of the
  // role's latest event, so under the lock a line is never followed by its own twin.
  const script = `
    import { append } from ${JSON.stringify(pathToFileURL(join(LIB, 'timeline.mjs')).href)}
    let wrote = 0
    for (let k = 0; k < 30; k++) {
      const e = { ts: '2026-11-12T09:00:00Z', event: 'role/scored', app_id: '2026-11-12-acme-ai-engineer', campaign_id: 'c1',
        model_revision: 18, by: 'agent', model: process.argv[1], company: 'Acme', role: 'AI Engineer',
        url: 'https://jobs.example.com/acme/1', first_seen_at: '2026-11-12', verdict: 'APPLY', score: 50 + k, profile: 'llm-applications', found_via: 'feed:ashby' }
      try { append(${JSON.stringify(timeline)}, { ...e, model: 'deepseek-flash' }, { campaignId: 'c1' }); wrote++ } catch (err) { if (!/duplicate/.test(err.message)) throw err }
    }
    console.log(wrote)
  `
  const run = (who) => new Promise((res, rej) => {
    const p = spawn(process.execPath, ['--input-type=module', '-e', script, who], { stdio: ['ignore', 'pipe', 'pipe'] })
    let out = '', err = ''
    p.stdout.on('data', (d) => { out += d }); p.stderr.on('data', (d) => { err += d })
    p.on('exit', (code) => (code === 0 ? res(Number(out.trim())) : rej(new Error(err))))
  })
  const [a, b] = await Promise.all([run('hax'), run('claude-code')])
  const lines = readFileSync(timeline, 'utf8').split('\n').filter(Boolean)
  assert.equal(lines.length, a + b, 'every write that was reported landed')
  const events = lines.map((l) => JSON.parse(l)) // every line is whole JSON
  for (let i = 1; i < events.length; i++) {
    assert.notEqual(events[i].score, events[i - 1].score, `line ${i + 1} repeats the line before it`)
  }
  assert.ok(lines.length >= 30, 'at least one full run of events landed')
  assert.equal(existsSync(`${timeline}.lock`), false)
})
