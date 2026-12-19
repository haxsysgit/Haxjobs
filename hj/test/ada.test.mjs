// Plan 007 slice 3: a made-up second person, Ada Example, runs end to end with no Sam
// file present. Written before the code.
//
// The fixture is a whole person pack in one folder: manifest, model, answer bank, timeline,
// one role folder, a CV style sheet and its own stand-in linter (the linter is engine code
// and stays out of the manifest). Every tool here must work from the manifest alone.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { loadPerson } from '../lib/person.mjs'
import { findRoot, paths } from '../lib/root.mjs'
import { usable, loadModel } from '../lib/model.mjs'
import { answer, loadBank } from '../lib/answer.mjs'
import { lint } from '../lib/lint.mjs'
import { findChrome, findPandoc, pack } from '../lib/pack.mjs'
import { check as checkTimeline, readTimeline } from '../lib/timeline.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const ADA = join(HERE, 'fixtures', 'person-ada')
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const APP = '2027-01-05-example-ai-engineer'

/** Copy the fixture into a throwaway folder, so a test can write without touching it. */
function copy() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-ada-'))
  cpSync(ADA, join(dir, 'ws'), { recursive: true })
  return join(dir, 'ws')
}

const env = () => ({ ...process.env, HJ_ROOT: '', HJ_DRY_RUN: '' })
const run = (cwd, args) => execFileSync(process.execPath, [HJ, ...args], { cwd, env: env(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })

test('the fixture is a second person, and holds no Sam file', () => {
  const p = loadPerson(ADA)
  assert.equal(p.person.full_name, 'Ada Example')
  assert.equal(p.person.file_stem, 'Ada_Example')
  assert.equal(p.campaign.id, 't1')
  const all = readdirSync(ADA, { recursive: true }).map(String)
  assert.deepEqual(all.filter((f) => /sam/i.test(f)), [])
  // and nothing in the fixture's own files mentions the other person
  for (const f of all) {
    const full = join(ADA, f)
    if (!statSync(full).isFile() || /\.docx$|\.pdf$/.test(f)) continue
    assert.doesNotMatch(readFileSync(full, 'utf8'), /sam/i, f)
  }
})

test('findRoot and paths: the Ada folder is found from a nested role folder', () => {
  const dir = copy()
  try {
    const nested = join(dir, 'campaign', 'applications', APP)
    assert.equal(findRoot(nested), dir)
    const p = paths(dir)
    assert.equal(p.timeline, join(dir, 'campaign', 'timeline.jsonl'))
    assert.equal(p.model, join(dir, 'Ada_Example_Applicant_Model.json'))
    assert.equal(p.applications, join(dir, 'campaign', 'applications'))
  } finally { rmSync(dirname(dir), { recursive: true, force: true }) }
})

test('model usable: Ada revision 3, only her usable values', () => {
  const u = usable(ADA)
  assert.equal(u.revision, 3)
  const paths = u.items.map((c) => c.path)
  assert.ok(paths.includes('achievement/acme-billing#invoice-api'))
  assert.ok(paths.includes('person/contact.email'))
  assert.ok(!paths.includes('achievement/acme-billing#old-report'), 'history only')
  assert.ok(!paths.includes('person/contact.phone'), 'form only')
})

test('answer: reads Ada answer bank, and the owner-only entry stays blank', () => {
  const bank = loadBank(ADA)
  assert.equal(bank.revision, 3)
  const start = answer(bank, 'When could you start?', [], loadModel(ADA))
  assert.equal(start.best.id, 'question/start-date')
  assert.deepEqual(start.best.answer, { 'person/availability.earliest_start': 'Four weeks from an offer.' })
  assert.equal(answer(bank, 'What are you looking for in your next role?').best, null)
  const salary = answer(bank, 'What are your salary expectations?')
  assert.equal(salary.best.id, 'question/salary-expectations')
  assert.equal(salary.best.answer, null)
})

test('lint: a role lints through the folder own linter, and a banned word is reported', () => {
  const ok = lint(ADA, [APP])
  assert.equal(ok.ok, true, ok.report)
  assert.match(ok.report, /cv\.md: ok/)
  const dir = copy()
  try {
    const bad = join(dir, 'campaign', 'applications', APP, 'cover.md')
    writeFileSync(bad, 'A passionate engineer.\n')
    const r = lint(dir, [APP])
    assert.equal(r.ok, false)
    assert.match(r.report, /banned word: passionate/)
  } finally { rmSync(dirname(dir), { recursive: true, force: true }) }
})

test('timeline add: campaign t1 from the manifest, dry run first, and the fixture stays empty', () => {
  const dir = copy()
  const timeline = join(dir, 'campaign', 'timeline.jsonl')
  const before = readFileSync(timeline, 'utf8')
  try {
    // The old test backdated a role/scored line to 2026-11-01 with --field ts to skip the later checks; callers can no
    // longer set ts. A strategy note still exercises the manifest campaign id and model revision.
    const fields = ['--field', 'observation=Ada saw this role']
    const dry = run(dir, ['timeline', 'add', 'strategy/observed', '--app', APP, '--by', 'agent', '--model', 'deepseek-flash', ...fields, '--dry-run'])
    assert.match(dry, /nothing written/)
    assert.match(dry, /"campaign_id":"t1"/)
    assert.match(dry, /"model_revision":3/)
    assert.equal(readFileSync(timeline, 'utf8'), before)
    run(dir, ['timeline', 'add', 'strategy/observed', '--app', APP, '--by', 'agent', '--model', 'deepseek-flash', ...fields])
    const [line] = readTimeline(timeline).events
    assert.equal(line.campaign_id, 't1')
    assert.equal(line.model_revision, 3)
    assert.equal(line.event, 'strategy/observed')
    assert.equal(line.observation, 'Ada saw this role')
    assert.equal(line.app_id, APP)
    assert.deepEqual(checkTimeline(timeline, 't1').errors, [])
    assert.equal(readFileSync(join(ADA, 'campaign', 'timeline.jsonl'), 'utf8'), '')
  } finally { rmSync(dirname(dir), { recursive: true, force: true }) }
})

test('timeline check: a line with the wrong campaign id is refused, and says which id is right', () => {
  const dir = copy()
  try {
    const line = { ts: '2027-01-05T09:00:00Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', model_revision: 3,
      by: 'agent', model: 'deepseek-flash', company: 'Example', role: 'AI Engineer', url: 'https://jobs.example.com/ada/1',
      first_seen_at: '2027-01-05', verdict: 'APPLY', score: 70 }
    writeFileSync(join(dir, 'campaign', 'timeline.jsonl'), JSON.stringify(line) + '\n')
    const r = checkTimeline(join(dir, 'campaign', 'timeline.jsonl'), 't1')
    assert.equal(r.errors.length, 1)
    assert.match(r.errors[0].error, /campaign_id must be "t1"/)
  } finally { rmSync(dirname(dir), { recursive: true, force: true }) }
})

const hasPandoc = Boolean(findPandoc())
const hasChrome = Boolean(findChrome())

test('pack: dry run uses Ada_Example send names and the fixture CV style sheet', { skip: !hasPandoc && 'pandoc not found' }, async () => {
  const role = join(ADA, 'campaign', 'applications', APP)
  const r = await pack(APP, { root: ADA, dryRun: true, pdf: hasChrome })
  assert.equal(r.ok, true, r.error)
  assert.equal(r.dry_run, true)
  assert.ok(r.files.includes('cv.md'), r.files.join(', '))
  assert.ok(r.files.includes('answers.md'), r.files.join(', '))
  assert.ok(r.files.includes('Ada_Example_CV.docx'), r.files.join(', '))
  assert.ok(r.files.includes('cv.html'), r.files.join(', '))
  assert.equal(r.files.some((f) => /sam/i.test(f)), false, r.files.join(', '))
  if (hasChrome) {
    assert.ok(r.files.includes('Ada_Example_CV.pdf'), r.files.join(', '))
    assert.ok(r.pdf.pages >= 1)
  } else {
    assert.equal(r.pdf, null)
  }
  assert.equal(existsSync(join(role, 'send')), false, 'the dry run must not write into the role folder')
})

test('pack: a missing role is refused with the manifest path, and no name is guessed', async () => {
  const r = await pack('2027-01-01-nobody-nothing', { root: ADA, dryRun: true, pdf: false })
  assert.equal(r.ok, false)
  assert.match(r.error, /campaign\/applications\/2027-01-01-nobody-nothing/)
  assert.doesNotMatch(r.error, /sam/i)
})
