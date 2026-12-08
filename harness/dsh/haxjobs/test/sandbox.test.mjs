// Plan 017b S2: the sandbox Hax works in from HaxJobs. Written before sandbox.mjs.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { SANDBOX_DIR, WS, shouldCopy, copyTree, assertTarget, localNote, make, status, refresh } from '../sandbox.mjs'

const HERE = import.meta.dirname

test('the sandbox lives at one fixed place outside the repo', () => {
  assert.equal(SANDBOX_DIR, join(homedir(), '.dsh', 'haxjobs-sandbox'))
  assert.equal(WS, join(SANDBOX_DIR, 'ws'))
  assert.throws(() => assertTarget('/tmp/elsewhere'), /only/)
  assert.throws(() => assertTarget(join(homedir(), 'HJharness')), /only/)
  assert.doesNotThrow(() => assertTarget(WS))
})

test('what is copied: never git, node_modules, logs or a secrets file', () => {
  for (const rel of ['.git', '.git/config', 'node_modules', 'hj/node_modules/x', 'logs', 'logs/hax/a.jsonl',
    'campaign/secrets', 'campaign/secrets/companies-house.env', 'campaign/mail/.secrets.env', 'campaign/mail/accounts.json',
    '.claude/settings.local.json', '.claude/hooks/redact.local.txt', 'AGENTS.local.md']) {
    assert.equal(shouldCopy(rel), false, rel)
  }
  for (const rel of ['AGENTS.md', 'hax.person.json', 'campaign/timeline.jsonl', 'campaign/mail/apply/2026-11/x.json', 'model/person/contact.json', 'hj/bin/hj.mjs', '.agents/skills/fit/SKILL.md']) {
    assert.equal(shouldCopy(rel), true, rel)
  }
})

test('copyTree copies a tree and leaves the secrets out', () => {
  const base = mkdtempSync(join(tmpdir(), 'haxjobs-sandbox-test-'))
  try {
    const src = join(base, 'src'), dest = join(base, 'dest')
    for (const f of ['AGENTS.md', 'campaign/timeline.jsonl', 'campaign/mail/.secrets.env', 'campaign/secrets/x.env', 'logs/a.txt', 'hj/node_modules/m/i.js', 'hj/bin/hj.mjs']) {
      mkdirSync(join(src, f, '..'), { recursive: true })
      writeFileSync(join(src, f), f)
    }
    copyTree(src, dest)
    assert.ok(existsSync(join(dest, 'AGENTS.md')))
    assert.ok(existsSync(join(dest, 'campaign/timeline.jsonl')))
    assert.ok(existsSync(join(dest, 'hj/bin/hj.mjs')))
    for (const f of ['campaign/mail/.secrets.env', 'campaign/secrets/x.env', 'logs/a.txt', 'hj/node_modules/m/i.js']) assert.ok(!existsSync(join(dest, f)), f)
  } finally { rmSync(base, { recursive: true, force: true }) }
})

test('the local note tells Hax where it is and to keep its steps in todo_write', () => {
  const note = localNote({ ws: WS, madeAt: '2026-11-25T22:00:00Z', commit: 'abc1234' })
  assert.match(note, /copy/)
  assert.match(note, new RegExp(WS.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')))
  assert.match(note, /todo_write/)
  assert.match(note, /nothing is sent/i)
  assert.doesNotMatch(note, /—/)
})

test('make refuses any target but the sandbox, before touching anything', () => {
  assert.throws(() => make({ root: HERE, ws: '/tmp/not-the-sandbox' }), /only/)
})

test('make, status and refresh on a throwaway target (the target check is replaced only here)', () => {
  const base = mkdtempSync(join(tmpdir(), 'haxjobs-sandbox-test-'))
  try {
    const src = join(base, 'src'), ws = join(base, 'sb', 'ws')
    mkdirSync(join(src, 'campaign'), { recursive: true })
    writeFileSync(join(src, 'AGENTS.md'), 'rules\n')
    writeFileSync(join(src, 'campaign', 'timeline.jsonl'), '{}\n')
    execFileSync('git', ['init', '-q'], { cwd: src })
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@invalid', 'commit', '-q', '--allow-empty', '-m', 'x'], { cwd: src })
    const opts = { root: src, ws, check: () => {}, now: new Date('2026-11-25T22:00:00Z') }
    const made = make(opts)
    assert.equal(made.ws, ws)
    assert.ok(existsSync(join(ws, 'AGENTS.local.md')))
    const meta = JSON.parse(readFileSync(join(base, 'sb', 'SANDBOX.json'), 'utf8'))
    assert.equal(meta.made_at, '2026-11-25T22:00:00Z')
    assert.match(meta.source_commit, /^[0-9a-f]{7,}$/)
    assert.deepEqual(status(opts).changed, [])
    writeFileSync(join(ws, 'campaign', 'timeline.jsonl'), '{}\n{"x":1}\n')
    assert.deepEqual(status(opts).changed, ['M campaign/timeline.jsonl'])
    assert.throws(() => refresh(opts), /changes/)
    refresh({ ...opts, discard: true })
    assert.deepEqual(status(opts).changed, [])
    assert.equal(readFileSync(join(ws, 'campaign', 'timeline.jsonl'), 'utf8'), '{}\n')
  } finally { rmSync(base, { recursive: true, force: true }) }
})

// Plan 020, dev and live: the copy is the live campaign with the dev checkout's code laid over it.
test('make takes the campaign from the live checkout and the code from the code checkout', () => {
  const base = mkdtempSync(join(tmpdir(), 'haxjobs-sandbox-split-'))
  try {
    const live = join(base, 'live'), dev = join(base, 'dev'), ws = join(base, 'sb', 'ws')
    for (const [root, tag] of [[live, 'live'], [dev, 'dev']]) {
      mkdirSync(join(root, 'campaign', 'bin'), { recursive: true })
      mkdirSync(join(root, 'hj', 'lib'), { recursive: true })
      writeFileSync(join(root, 'campaign', 'timeline.jsonl'), `{"from":"${tag}"}\n`)
      writeFileSync(join(root, 'campaign', 'bin', 'watch.mjs'), `// ${tag}\n`)
      writeFileSync(join(root, 'hj', 'lib', 'x.mjs'), `// ${tag}\n`)
    }
    writeFileSync(join(live, 'hj', 'lib', 'only-live.mjs'), '// old file the dev code removed\n')
    mkdirSync(join(dev, 'hj', 'node_modules', 'pkg'), { recursive: true })
    execFileSync('git', ['init', '-q'], { cwd: dev })
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@invalid', 'commit', '-q', '--allow-empty', '-m', 'x'], { cwd: dev })
    const meta = make({ root: dev, dataRoot: live, ws, check: () => {} })
    assert.equal(meta.data_root, live)
    assert.equal(readFileSync(join(ws, 'campaign', 'timeline.jsonl'), 'utf8'), '{"from":"live"}\n')
    assert.equal(readFileSync(join(ws, 'campaign', 'bin', 'watch.mjs'), 'utf8'), '// dev\n')
    assert.equal(readFileSync(join(ws, 'hj', 'lib', 'x.mjs'), 'utf8'), '// dev\n')
    assert.equal(existsSync(join(ws, 'hj', 'lib', 'only-live.mjs')), false)
    assert.ok(existsSync(join(ws, 'hj', 'node_modules', 'pkg')), 'hj packages linked from the code checkout')
  } finally { rmSync(base, { recursive: true, force: true }) }
})
