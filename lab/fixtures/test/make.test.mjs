// Plan 022 slice 1: the new-person fixture, test first.
// A fictional person made by hj init with one CV, at onboarding state reading, with its own history.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { makeNewPerson } from '../make.mjs'

const FIXTURE = join(import.meta.dirname, '..', 'new-person', 'cv.md')
const LIVE_HOME = join(homedir(), '.haxjobs')
const DEV = join(import.meta.dirname, '..', '..', '..')
const devStatus = () => execFileSync('git', ['status', '--porcelain'], { cwd: DEV, encoding: 'utf8' })

test('022: makeNewPerson builds a folder at reading with one document', () => {
  const before = devStatus()
  const home = mkdtempSync(join(tmpdir(), 'hj-fixture-new-'))
  try {
    const made = makeNewPerson({ home })
    assert.equal(made.person, 'sam-okafor')
    assert.ok(existsSync(join(home, 'haxjobs.json')), 'the home was set up')
    const state = JSON.parse(readFileSync(join(made.folder, 'onboarding.json'), 'utf8'))
    assert.equal(state.state, 'reading')
    assert.equal(readFileSync(join(made.folder, 'documents', 'cv.md'), 'utf8'), readFileSync(FIXTURE, 'utf8'))
    const commits = execFileSync('git', ['log', '--oneline'], { cwd: made.folder, encoding: 'utf8' }).trim().split('\n')
    assert.ok(commits.length >= 2, `the folder has its own history (${commits.length} commits)`)
    assert.equal(devStatus(), before, 'nothing outside the temp home changed')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('022: makeNewPerson refuses a home under the live home', () => {
  assert.throws(() => makeNewPerson({ home: join(LIVE_HOME, 'people') }), /live home/)
})
