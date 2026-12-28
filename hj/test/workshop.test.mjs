// Plan 053b slice 6a: the Workshop read on real creator jobs. Plain words only; no shape, path or code word.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { openRouter } from '../lib/agentjobs.mjs'
import { draftRule, agreeRule } from '../lib/person-rules.mjs'
import { workshopView, asWorkshopText, workshopTry } from '../lib/workshop.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const CLI = fileURLToPath(new URL('../bin/hj.mjs', import.meta.url))

function box() {
  const dir = mkdtempSync(join(tmpdir(), 'hax-workshop-'))
  made.push(dir)
  const person = join(dir, 'people', 'test')
  const home = join(dir, 'home')
  mkdirSync(join(person, 'campaign'), { recursive: true })
  mkdirSync(home, { recursive: true })
  writePerson(person)
  return { person, home }
}

const CARD = {
  noticed: 'You keep having to ask me to check first.',
  change: 'Ask you before contacting a recruiter.',
  reads: ['Your saved permissions', 'Your rules'], contacts: 'Nobody',
  checked: 'Checked on a sample message and a made-up person.',
}
const RULE = { says: 'Ask before contacting a recruiter.', words: 'Ask me first.', strength: 'must', applies: ['message'] }
const JOB = {
  need: 'Ask before contacting a recruiter.', why: 'The person asked for it.',
  shape: 'rule', evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
  acceptance: ['A message waits for the person before it goes out.'],
}

test('the bench shows a job moving from asked, to being checked, to waiting, to in use, with plain words only', () => {
  const place = box()
  const router = openRouter({ appHome: place.home, verifyGrant: (grant) => grant?.id === 'grant-1', now: () => new Date('2026-12-28T12:00:00Z') })
  const h = { actor: 'hax', person: 'test' }
  const c = { actor: 'creator-hax', person: 'test' }
  const job = router.submit(h, JOB)
  let view = workshopView(place.person, { appHome: place.home, now: new Date('2026-12-28T12:00:01Z') })
  assert.equal(view.bench.length, 1)
  assert.equal(view.bench[0].stage, 'Hax has asked the workshop for this')
  assert.equal(view.bench[0].phase, 1)
  assert.equal(view.bench[0].title, JOB.need)
  assert.deepEqual(Object.keys(view.bench[0]).sort(), ['can_see_card', 'checked', 'contacts', 'key', 'noticed', 'phase', 'reads', 'reason', 'stage', 'tests', 'title', 'tone', 'updated_at'])
  assert.ok(!JSON.stringify(view).includes('"shape"'))
  assert.ok(!JSON.stringify(view).includes('contract'))
  assert.match(asWorkshopText(view), /Hax has asked the workshop/)

  router.accept(c, job.id)
  router.startBuilding(c, job.id)
  router.finishTested(c, job.id, { card: CARD, tests: [{ name: 'A sample message waits', ok: true, says: 'It waits for the person.' }], revision: 'r1', rule: RULE })
  view = workshopView(place.person, { appHome: place.home, now: new Date('2026-12-28T12:00:02Z') })
  assert.equal(view.bench[0].stage, 'Being checked')
  assert.equal(view.bench[0].phase, 3)
  assert.equal(view.bench[0].title, CARD.change)
  assert.equal(view.bench[0].reads.length, 2)
  assert.equal(view.bench[0].contacts, 'Nobody')
  assert.equal(view.bench[0].tests[0].name, 'A sample message waits')

  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  view = workshopView(place.person, { appHome: place.home, now: new Date('2026-12-28T12:00:03Z') })
  assert.equal(view.waiting.length, 1)
  assert.equal(view.waiting[0].stage, 'Waiting for your yes')
  assert.equal(view.waiting[0].phase, 4)
  assert.equal(view.waiting[0].can_see_card, true)

  router.activate({ actor: 'host', person: 'test' }, job.id, { grant: { id: 'grant-1' } })
  view = workshopView(place.person, { appHome: place.home, now: new Date('2026-12-28T12:00:04Z') })
  assert.equal(view.in_use.length, 1)
  assert.equal(view.in_use[0].stage, 'In use')
  assert.equal(view.in_use[0].phase, 5)
  assert.equal(view.in_use[0].title, CARD.change)
  assert.equal(view.waiting.length, 0)
  assert.match(asWorkshopText(view), /In use/)
})

test('a failed job stays in history with its plain reason and no shape or path is shown', () => {
  const place = box()
  const router = openRouter({ appHome: place.home, now: () => new Date('2026-12-28T12:10:00Z') })
  const h = { actor: 'hax', person: 'test' }
  const c = { actor: 'creator-hax', person: 'test' }
  const job = router.submit(h, { ...JOB, need: 'Try something for the search.' })
  router.accept(c, job.id)
  router.startBuilding(c, job.id)
  router.fail(c, job.id, { reason: 'The sample could not be made to fit.' })
  const view = workshopView(place.person, { appHome: place.home, now: new Date('2026-12-28T12:10:01Z') })
  assert.equal(view.history.length, 1)
  assert.equal(view.history[0].stage, 'Could not be made')
  assert.equal(view.history[0].reason, 'The sample could not be made to fit.')
  assert.ok(!JSON.stringify(view).includes('shape'))
  assert.ok(!JSON.stringify(view.history[0]).includes('/'))
})

test('hj workshop --json is a real read from a person folder and an app home', () => {
  const place = box()
  const router = openRouter({ appHome: place.home })
  router.submit({ actor: 'hax', person: 'test' }, JOB)
  const r = spawnSync(process.execPath, [CLI, 'workshop', '--json'], {
    cwd: place.person, encoding: 'utf8', env: { ...process.env, HAXJOBS_HOME: place.home },
  })
  assert.equal(r.status, 0, r.stderr)
  const out = JSON.parse(r.stdout)
  assert.equal(out.schema, 'haxjobs.workshop/1')
  assert.equal(out.bench.length, 1)
  assert.equal(out.counts.bench, 1)
})


test('try/check runs the saved check again on a made-up example without changing the search', () => {
  const place = box()
  const router = openRouter({ appHome: place.home, verifyGrant: (grant) => grant?.id === 'grant-1', now: () => new Date('2026-12-28T12:20:00Z') })
  const h = { actor: 'hax', person: 'test' }, c = { actor: 'creator-hax', person: 'test' }
  const recipe = {
    id: 'example-board', title: 'Example board', purpose: 'Reads a made-up board.',
    sources: [{ type: 'page', id: 'example', location: 'https://example.com/jobs' }], searches: [], filters: {},
    limits: { max_results: 5, search_budget: 2 }, stop_rules: {}, evidence: [{ why: 'Made-up example.', url: 'https://example.com/jobs', date: '2026-12-28' }],
  }
  const job = router.submit(h, { ...JOB, need: 'Watch the example board.', shape: 'source', reads: ['campaign/person-rules.md'], contacts: [] })
  router.accept(c, job.id)
  router.startBuilding(c, job.id)
  router.finishTested(c, job.id, { card: CARD, tests: [{ name: 'A sample board reads', ok: true }], revision: 'r1', recipe })
  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  router.activate({ actor: 'host', person: 'test' }, job.id, { grant: { id: 'grant-1' } })
  const out = workshopTry(place.person, job.id, { appHome: place.home, now: new Date('2026-12-28T12:20:01Z') })
  assert.equal(out.ok, true)
  assert.equal(out.title, CARD.change)
  assert.equal(out.lines.length, 1)
  assert.equal(out.lines[0].ok, true)
  assert.match(out.summary, /Nothing in your search changed/)
})

test('try/check refuses something not in use and another person job', () => {
  const place = box()
  const router = openRouter({ appHome: place.home })
  const job = router.submit({ actor: 'hax', person: 'test' }, JOB)
  assert.throws(() => workshopTry(place.person, job.id, { appHome: place.home }), /Only something in use/)
  assert.throws(() => workshopTry(place.person, '', { appHome: place.home }), /Pick something/)
})


test('a rule can be checked again on a sample message and the check reads the active rule', () => {
  const place = box()
  const spec = { says: 'Ask before contacting a recruiter.', words: 'Ask me first.', strength: 'must', applies: ['message'] }
  const drafted = draftRule(place.person, spec, { by: 'hax' })
  agreeRule(place.person, drafted.rule.id, { words: 'Yes, add it', by: 'hax' })
  const router = openRouter({ appHome: place.home, verifyGrant: (grant) => grant?.id === 'grant-1' })
  const job = router.submit({ actor: 'hax', person: 'test' }, {
    need: 'Ask before contacting a recruiter.', why: 'The person asked.', shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
    acceptance: ['A message waits for the person before it goes out.'],
  })
  const c = { actor: 'creator-hax', person: 'test' }
  router.accept(c, job.id); router.startBuilding(c, job.id)
  router.finishTested(c, job.id, { card: { ...CARD, change: 'Ask before contacting a recruiter.' }, tests: [{ name: 'The rule passes', ok: true }], revision: 'r1', rule: spec })
  router.awaitYes({ actor: 'host', person: 'test' }, job.id)
  router.activate({ actor: 'host', person: 'test' }, job.id, { grant: { id: 'grant-1' } })
  const out = workshopTry(place.person, job.id, { appHome: place.home })
  assert.equal(out.ok, true)
  assert.equal(out.lines.length, 2)
  assert.equal(out.lines[0].name, 'The rule is still in force')
  assert.equal(out.lines[1].name, 'The sample message was checked')
  assert.equal(out.lines[1].ok, true)
})
