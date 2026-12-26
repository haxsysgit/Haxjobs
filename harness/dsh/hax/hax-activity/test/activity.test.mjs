// node --test harness/dsh/hax/hax-activity/test/
// The plugin contract for hax-activity (HaxJobs Plan 007, slice 2): one JSON line per tool
// call, including the calls another plugin denies, and logging that never breaks a call.
// Written before the plugin. The fake context mirrors the real event waterfall:
// tools/pre-execute is a waterfall with next(), tools/result is an emit.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { apply, createRecorder } from '../index.js'
import * as hjPolicy from '../../../hj-policy/index.js'

const pause = () => new Promise((resolve) => setTimeout(resolve, 5))

const hooksOf = (hooks) => ({ on: (event, fn) => { hooks[event] = fn } })

const lines = (file) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l))

function harness(config) {
  const hooks = {}
  apply(hooksOf(hooks), config)
  return hooks
}

const call = (over) => ({
  callId: 'call-1',
  name: 'pwsh',
  arguments: { command: 'git status --short' },
  agent: { id: 'session-abc' },
  ...over,
})

function withTempDir(fn) {
  return async () => {
    const dir = mkdtempSync(join(tmpdir(), 'hax-activity-'))
    try {
      await fn(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
}

test('allow: one line with ts, session, call, tool, input, decision, ok and ms', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({})
  const decision = await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  assert.equal(decision.kind, 'allow')
  await pause()
  hooks['tools/result'](exec, { isError: false, content: [] })

  const rows = lines(file)
  assert.equal(rows.length, 1)
  assert.deepEqual(Object.keys(rows[0]), ['ts', 'session', 'call', 'tool', 'input', 'decision', 'ok', 'ms'])
  assert.equal(rows[0].call, 'call-1')
  assert.match(rows[0].ts, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/)
  assert.equal(rows[0].session, 'session-abc')
  assert.equal(rows[0].tool, 'pwsh')
  assert.equal(rows[0].input, 'git status --short')
  assert.equal(rows[0].decision, 'allow')
  assert.equal(rows[0].ok, true)
  assert.ok(rows[0].ms >= 5)
}))

test('deny: a call the real hj-policy refuses is logged as deny with its reason', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hax = harness({ log: file })
  const policyHooks = {}
  hjPolicy.apply(hooksOf(policyHooks), { log: join(dir, 'policy.jsonl') })

  const exec = call({ name: 'pwsh', arguments: { command: 'echo npm i -g hax-canary' } })
  // hax-activity is registered first, so its listener wraps hj-policy's.
  const decide = () => policyHooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  const decision = await hax['tools/pre-execute'](exec, decide)
  assert.equal(decision.kind, 'deny')
  assert.match(decision.reason, /package-install/)
  hooksResult(hax, exec, { isError: true, error: { message: decision.reason }, content: [{ type: 'text', text: `Error: ${decision.reason}` }] })

  const rows = lines(file)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].decision, 'deny')
  assert.equal(rows[0].ok, false)
  assert.match(rows[0].error, /package-install/)
  assert.match(rows[0].input, /npm i -g hax-canary/)
}))

test('deny: a plain refusing listener later in the chain is logged as deny', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({ name: 'read', arguments: { file_path: 'C:/Users/example/.dsh/.credentials.yaml' } })
  const decision = await hooks['tools/pre-execute'](exec, async () => ({ kind: 'deny', reason: 'Denied by hj-policy (secrets): never read' }))
  assert.equal(decision.kind, 'deny')
  hooksResult(hooks, exec, { isError: true, error: { message: decision.reason }, content: [] })
  const row = lines(file)[0]
  assert.equal(row.decision, 'deny')
  assert.equal(row.ok, false)
  assert.match(row.error, /secrets/)
}))

test('error: an allowed call that fails keeps the error text, not ok', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({ name: 'read', arguments: { file_path: 'missing.md' } })
  await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  hooksResult(hooks, exec, { isError: true, error: { message: 'ENOENT: no such file or directory' }, content: [] })
  const row = lines(file)[0]
  assert.equal(row.decision, 'allow')
  assert.equal(row.ok, false)
  assert.match(row.error, /ENOENT/)
}))

test('order: a denial from a plugin registered earlier is still logged', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  // Nothing ran pre-execute for this call, so only tools/result sees it.
  const exec = call({ name: 'pwsh', arguments: { command: 'npm install x' } })
  hooksResult(hooks, exec, {
    isError: true,
    error: { message: 'Denied by hj-policy (package-install): installing packages is the owner\'s decision' },
    content: [{ type: 'text', text: 'Error: Denied by hj-policy (package-install): installing packages is the owner\'s decision' }],
  })
  const row = lines(file)[0]
  assert.equal(row.tool, 'pwsh')
  assert.equal(row.decision, 'deny')
  assert.ok(row.ms >= 0)
}))

test('privacy: a masked input never writes an email, phone or key', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({ name: 'pwsh', arguments: { command: 'mail ada@example.com or ring 07700 900123 with sk-abcdefgh1234' } })
  await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  hooksResult(hooks, exec, { isError: false, content: [] })
  const raw = readFileSync(file, 'utf8')
  assert.doesNotMatch(raw, /example\.com|07700|sk-abcdefgh/)
  assert.match(lines(file)[0].input, /<email>/)
  assert.match(lines(file)[0].input, /<number>/)
  assert.match(lines(file)[0].input, /<key>/)
}))

test('one line per call: two calls append two lines, never rewrite', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  for (const id of ['call-a', 'call-b']) {
    const exec = call({ callId: id, arguments: { command: `git log ${id}` } })
    await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
    hooksResult(hooks, exec, { isError: false, content: [] })
  }
  const rows = lines(file)
  assert.deepEqual(rows.map((r) => r.input), ['git log call-a', 'git log call-b'])
}))

test('never breaks a call: an unwritable log is swallowed', withTempDir(async (dir) => {
  const blocker = join(dir, 'not-a-folder')
  writeFileSync(blocker, 'x')
  const hooks = harness({ log: join(blocker, 'activity.jsonl') })
  const exec = call({})
  const decision = await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  assert.equal(decision.kind, 'allow')
  assert.doesNotThrow(() => hooksResult(hooks, exec, { isError: false, content: [] }))
  assert.equal(existsSync(join(blocker, 'activity.jsonl')), false)
}))

test('path: HAX_ACTIVITY_LOG wins, then config.log, then logs/hax under the working folder', withTempDir(async (dir) => {
  const at = new Date('2026-11-04T10:00:00.000Z')
  const now = () => at
  const fromEnv = createRecorder({ log: join(dir, 'ignored.jsonl') }, { env: { HAX_ACTIVITY_LOG: join(dir, 'from-env.jsonl') }, now })
  assert.equal(fromEnv.file(), join(dir, 'from-env.jsonl'))
  const fromConfig = createRecorder({ log: join(dir, 'from-config.jsonl') }, { env: {}, now })
  assert.equal(fromConfig.file(), join(dir, 'from-config.jsonl'))
  const fromCwd = createRecorder({}, { env: {}, now })
  assert.equal(fromCwd.file(), join(process.cwd(), 'logs', 'hax', '2026-11-04.jsonl'))
  const fromDir = createRecorder({ logDir: dir }, { env: {}, now })
  assert.equal(fromDir.file(), join(dir, '2026-11-04.jsonl'))
}))

test('try: a rehearsal\'s lines carry the try id, and an ordinary session\'s do not (R30)', withTempDir(async (dir) => {
  // Review R30: `hj try` passes HJ_TRY_ID to its child run, so the lines it writes into the real
  // logs/hax can be told apart from ordinary work (AGENTS.md, Rehearsals).
  process.env.HJ_TRY_ID = 'try-20261104-130909'
  try {
    const file = join(dir, 'activity.jsonl')
    const hooks = harness({ log: file })
    const exec = call({})
    await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
    hooksResult(hooks, exec, { isError: false, content: [] })
    assert.equal(lines(file)[0].try, 'try-20261104-130909')
  } finally {
    delete process.env.HJ_TRY_ID
  }
  const plain = join(dir, 'plain.jsonl')
  const hooks = harness({ log: plain })
  const exec = call({})
  await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  hooksResult(hooks, exec, { isError: false, content: [] })
  assert.equal('try' in lines(plain)[0], false)
}))

test('session: absent when the host gives none, and subagents keep their own id', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const root = call({ callId: 'root', agent: undefined, arguments: { command: 'git status' } })
  await hooks['tools/pre-execute'](root, async () => ({ kind: 'allow' }))
  hooksResult(hooks, root, { isError: false, content: [] })
  const child = call({ callId: 'child', agent: { id: 'session-child' }, arguments: { command: 'git diff' } })
  await hooks['tools/pre-execute'](child, async () => ({ kind: 'allow' }))
  hooksResult(hooks, child, { isError: false, content: [] })
  const rows = lines(file)
  assert.equal('session' in rows[0], false)
  assert.equal(rows[1].session, 'session-child')
}))

test('trace: a successful call says what came back, masked and short (owner, 2026-11-14)', withTempDir(async (dir) => {
  // Owner, 2026-11-14: "add better descriptive and traceable logs". A line that only says ok:true
  // does not say what the call found; the first words of the result do.
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({ name: 'mcp__browser__list_pages' })
  await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  const long = `1: https://job-boards.eu.greenhouse.io/exampleco18/jobs/5032627101 [selected] contact ada@example.com ${'x '.repeat(400)}`
  hooksResult(hooks, exec, { isError: false, content: [{ type: 'text', text: long }] })
  const row = lines(file)[0]
  assert.match(row.result, /^1: https:\/\/job-boards\.eu\.greenhouse\.io\/exampleco18/)
  assert.match(row.result, /<email>/)
  assert.ok(row.result.length <= 200)
  assert.equal('error' in row, false)
}))

test("trace: gap_ms is the time between a session's calls, the model's thinking time", withTempDir(async (dir) => {
  // The 2026-11-14 timing question: how much of a run is the model deciding and how much is the
  // tools working. ms is the tool; gap_ms is the wait before the call, from the end of the same
  // session's previous call. A session's first call has no gap.
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const first = call({ callId: 'a' })
  await hooks['tools/pre-execute'](first, async () => ({ kind: 'allow' }))
  hooksResult(hooks, first, { isError: false, content: [] })
  await new Promise((resolve) => setTimeout(resolve, 30))
  const other = call({ callId: 'o', agent: { id: 'session-other' } })
  await hooks['tools/pre-execute'](other, async () => ({ kind: 'allow' }))
  hooksResult(hooks, other, { isError: false, content: [] })
  const second = call({ callId: 'b' })
  await hooks['tools/pre-execute'](second, async () => ({ kind: 'allow' }))
  hooksResult(hooks, second, { isError: false, content: [] })
  const rows = lines(file)
  assert.equal('gap_ms' in rows[0], false)
  assert.equal('gap_ms' in rows[1], false)
  assert.ok(rows[2].gap_ms >= 25, `gap ${rows[2].gap_ms}`)
}))

test('input: a longer input is kept, up to 240 characters', withTempDir(async (dir) => {
  const file = join(dir, 'activity.jsonl')
  const hooks = harness({ log: file })
  const exec = call({ arguments: { command: `node hj/bin/hj.mjs ${'a '.repeat(150)}` } })
  await hooks['tools/pre-execute'](exec, async () => ({ kind: 'allow' }))
  hooksResult(hooks, exec, { isError: false, content: [] })
  const row = lines(file)[0]
  assert.ok(row.input.length > 160 && row.input.length <= 240, `length ${row.input.length}`)
}))

function hooksResult(hooks, exec, result) {
  hooks['tools/result'](exec, result)
}
