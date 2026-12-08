// Plan 021: every `hj` command answers on a person folder with a manifest and no objects, before any
// material is read. A command says what is missing or where onboarding stands; it never throws a stack
// trace. Each test makes its own home in the temp folder.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initPerson } from '../lib/init.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')

/** A folder with one person in it, and a runner that uses it as the workspace. */
function person() {
  const h = mkdtempSync(join(tmpdir(), 'hj-empty-home-'))
  const r = initPerson('Ada Example', { home: h })
  const run = (args) => spawnSync(process.execPath, [HJ, ...args], {
    cwd: r.dir,
    env: { ...process.env, HJ_ROOT: '', HAXJOBS_HOME: h },
    encoding: 'utf8',
  })
  return { h, dir: r.dir, run, done: () => rmSync(h, { recursive: true, force: true }) }
}

const output = (r) => `${r.stdout ?? ''}${r.stderr ?? ''}`
const noTrace = (r) => assert.ok(!/\n\s+at .+\(/.test(output(r)), `no stack trace expected:\n${output(r)}`)

test('empty pack: brief says onboarding is not finished, and where it stands', () => {
  const p = person()
  try {
    const r = p.run(['brief'])
    assert.equal(r.status, 0, output(r))
    assert.match(output(r), /Person: Ada Example \(ada\)/)
    assert.match(output(r), /Model revision 0, 0 usable values/)
    assert.match(output(r), /Onboarding: Your material\. Next: Add your CV/)
    assert.match(output(r), /Questions asked: 0 of about 6/)
    noTrace(r)
  } finally {
    p.done()
  }
})

test('empty pack: next names the one onboarding step first', () => {
  const p = person()
  try {
    const r = p.run(['next'])
    assert.equal(r.status, 0, output(r))
    assert.match(output(r), /Next steps,/)
    assert.match(output(r), /- onboarding: Add your CV/)
    noTrace(r)
  } finally {
    p.done()
  }
})

test('empty pack: today, timeline status, model usable and model find answer', () => {
  const p = person()
  try {
    for (const args of [['today'], ['timeline', 'status'], ['model', 'usable'], ['model', 'find', '--theme', 'ai'], ['answer', 'Are you eligible to work in the UK?']]) {
      const r = p.run(args)
      assert.equal(r.status, 0, `${args.join(' ')}: ${output(r)}`)
      assert.ok(output(r).trim().length > 0, `${args.join(' ')} should say something`)
      noTrace(r)
    }
    assert.match(output(p.run(['today'])), /Today,/)
    assert.match(output(p.run(['model', 'usable'])), /model revision 0: 0 usable values/)
    assert.match(output(p.run(['answer', 'Are you eligible to work in the UK?'])), /No bank entry matches/)
  } finally {
    p.done()
  }
})

test('empty pack: model get names the missing object with exit 1, never a trace', () => {
  const p = person()
  try {
    const r = p.run(['model', 'get', 'person/identity'])
    assert.equal(r.status, 1, output(r))
    assert.match(output(r), /person\/identity is not in the model/)
    noTrace(r)
  } finally {
    p.done()
  }
})

test('empty pack: lint lints a line on the new folder, with the code\'s linter', () => {
  const p = person()
  try {
    const r = p.run(['lint', '--text', 'I build AI systems that do a job.'])
    assert.equal(r.status, 0, output(r))
    assert.match(output(r), /text: ok/)
    noTrace(r)
  } finally {
    p.done()
  }
})

test('empty pack: a first model write builds revision 1 from revision 0, and commits itself', () => {
  const p = person()
  try {
    const r = p.run(['model', 'add', 'person/identity', '--values', '{"full_name":"Ada Example"}',
      '--source', 'Ada Example CV, first line', '--why', 'The CV gives the name', '--status', 'document_reported',
      '--usage', 'confirm_first'])
    assert.equal(r.status, 0, output(r))
    assert.match(output(r), /model revision 1: added person\/identity/)
    const log = execFileSync('git', ['-C', p.dir, 'log', '--oneline'], { encoding: 'utf8' }).trim().split('\n')
    assert.equal(log.length, 2)
    assert.match(log[0], /hj: model add/)
    assert.equal(execFileSync('git', ['-C', p.dir, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '')
    const brief = p.run(['brief'])
    assert.match(output(brief), /Model revision 1, 1 usable value/)
  } finally {
    p.done()
  }
})
