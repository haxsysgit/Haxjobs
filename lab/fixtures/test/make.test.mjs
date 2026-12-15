// Plan 022 slice 1: the new-person fixture, test first.
// A fictional person made by hj init with one CV, at onboarding state reading, with its own history.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, writeFileSync } from 'node:fs'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { makeNewPerson, makeOwner } from '../make.mjs'
import { initPerson } from '../../../hj/lib/init.mjs'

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

test('022: makeOwner imports an old-layout campaign into its fixture person', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-fixture-owner-'))
  const sourceHome = mkdtempSync(join(tmpdir(), 'hj-fixture-source-'))
  try {
    const source = initPerson('Old Source', { home: sourceHome })
    const from = join(home, 'from')
    mkdirSync(join(from, 'campaign', 'surfaces'), { recursive: true })
    mkdirSync(join(from, 'campaign', 'applications', '2026-11-01-acme-analyst'), { recursive: true })
    const paths = {
      applicant_model: 'model/build.json', model_sources: 'model', answer_bank: 'bank.json',
      targeting: 'campaign/targeting.md', decisions: 'campaign/surfaces/DECISIONS.md', person_rules: 'rules.md',
      owner_actions: 'campaign/owner-actions.md', policy: 'campaign/surfaces/policy.json', cv_dir: 'campaign/cv',
      cv_style: 'campaign/cv/cv-style.html', applications: 'campaign/applications', timeline: 'campaign/timeline.jsonl',
      watch_inbox: 'campaign/watch/inbox',
    }
    writeFileSync(join(from, 'hax.person.json'), JSON.stringify({ schema: 'hax.person/1', person: { id: 'sam', full_name: 'Sam Okafor' }, paths }, null, 2))
    cpSync(join(source.dir, 'model'), join(from, 'model'), { recursive: true })
    writeFileSync(join(from, 'bank.json'), JSON.stringify({ entries: [{ id: 'question/sponsorship', wordings: ['Do you need sponsorship?'], answer_from: 'rule', rule: 'no sponsorship is needed', autonomy: 'agent_fills' }] }))
    writeFileSync(join(from, 'campaign', 'surfaces', 'DECISIONS.md'), '# Decisions\n')
    writeFileSync(join(from, 'campaign', 'surfaces', 'policy.json'), '{}\n')
    writeFileSync(join(from, 'rules.md'), '# Rules\n')
    writeFileSync(join(from, 'campaign', 'timeline.jsonl'), '{"event":"role/scored"}\n')
    const made = makeOwner({ home, from })
    assert.equal(made.person, 'sam-campaign')
    assert.match(readFileSync(join(made.folder, 'bank.json'), 'utf8'), /sponsorship/)
    assert.ok(existsSync(join(made.folder, 'campaign', 'imported.json')))
    const log = execFileSync('git', ['log', '--oneline'], { cwd: made.folder, encoding: 'utf8' })
    assert.match(log, /import campaign/)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(sourceHome, { recursive: true, force: true })
  }
})
