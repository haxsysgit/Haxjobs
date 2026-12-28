// Plan 053b slice 1: the router and job contract between Hax and Creator Hax. No model, no UI, no live write.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  AgentJobError, DEFAULT_AGENTS, DEFAULT_ROUTES, JOB_SCHEMA, cardFor, openRouter, plainCardProblems,
} from '../lib/agentjobs.mjs'

const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

const PERSON = 'sam-okafor'
const HAX = { actor: 'hax', person: PERSON }
const CREATOR = { actor: 'creator-hax', person: PERSON }
const HOST = { actor: 'host', person: PERSON }
const OTHER = { actor: 'hax', person: 'other-person' }

const GOOD_CARD = {
  noticed: 'I keep contacting recruiters before asking you.',
  change: 'I will ask you before I contact a recruiter.',
  reads: ['Your rules', 'The roles you save'],
  contacts: 'Nothing outside HaxJobs',
  checked: 'I checked that a role waits for your yes.',
}

function scopeKey(scope) { return JSON.stringify(scope) }

function openTest({ verifyGrant = null, id = null, agents = DEFAULT_AGENTS, routes = DEFAULT_ROUTES, maxActivePerPerson = 2 } = {}) {
  const appHome = mkdtempSync(join(tmpdir(), 'hax-agentjobs-'))
  made.push(appHome)
  let n = 0
  const router = openRouter({
    appHome, agents, routes, verifyGrant, maxActivePerPerson,
    now: () => new Date('2026-12-28T10:00:00Z'),
    id: id ?? (() => `job-${++n}`),
  })
  return { appHome, router }
}

function jobInput(over = {}) {
  return {
    need: 'I keep forgetting to ask the person before contacting a recruiter.',
    why: 'The person asked me to ask first.',
    shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1', says: 'Ask me before contacting a recruiter' }],
    reads: ['The person’s rules', 'Roles the person saves'],
    contacts: [],
    acceptance: [
      'A role that would contact a recruiter waits for the person’s yes.',
      'The person is asked before any recruiter contact.',
    ],
    ...over,
  }
}

function grantBook() {
  const grants = new Map()
  const verifyGrant = (grant, scope) => grants.get(grant?.id) === scopeKey(scope)
  const issue = (id, job) => grants.set(id, scopeKey({
    person: job.person, extension: job.extension,
    reads: [...job.reads].sort(), contacts: [...job.contacts].sort(),
  }))
  return { grants, verifyGrant, issue }
}

function toTested(router, job, { card = GOOD_CARD, tests = [{ name: 'The rule is tested on a made-up person', ok: true }] } = {}) {
  router.accept(CREATOR, job.id)
  router.startBuilding(CREATOR, job.id)
  return router.finishTested(CREATOR, job.id, { card, tests, revision: 'r1' })
}

function fails(fn, code, re = null) {
  let error = null
  try { fn() } catch (caught) { error = caught }
  assert.ok(error instanceof AgentJobError, `expected an AgentJobError, got ${error}`)
  assert.equal(error.code, code, error.message)
  if (re) assert.match(error.message, re)
  return error
}

test('the full route: Hax submits, Creator Hax builds, Hax gets a plain card, the host activates with a grant', () => {
  const { grants, verifyGrant, issue } = grantBook()
  const { router, appHome } = openTest({ verifyGrant })
  const job = router.submit(HAX, jobInput())
  assert.equal(job.schema, JOB_SCHEMA)
  assert.equal(job.status, 'requested')
  assert.equal(job.person, PERSON)
  assert.equal(job.from, 'hax')
  assert.equal(job.to, 'creator-hax')
  assert.equal(job.shape, 'rule')
  assert.match(job.extension, /^ext-/)
  assert.equal(job.history.length, 1)
  assert.ok(router.dir.startsWith(appHome), 'job records live under the app home')
  assert.ok(!router.dir.includes(`${join('people', PERSON)}`), 'job records stay outside the person folder')

  const accepted = router.accept(CREATOR, job.id)
  assert.equal(accepted.status, 'accepted')
  assert.equal(accepted.history.at(-1).to, 'accepted')
  assert.equal(router.startBuilding(CREATOR, job.id).status, 'building')
  const tested = router.finishTested(CREATOR, job.id, { card: GOOD_CARD, tests: [{ name: 'The rule is tested', ok: true }], revision: 'r1' })
  assert.equal(tested.status, 'tested')
  assert.deepEqual(cardFor(tested), GOOD_CARD)
  assert.equal(router.awaitYes(HOST, job.id).status, 'awaiting_yes')
  fails(() => router.activate(HOST, job.id, { grant: { id: 'grant-1' } }), 'grant_refused')

  issue('grant-1', tested)
  const active = router.activate(HOST, job.id, { grant: { id: 'grant-1' } })
  assert.equal(active.status, 'active')
  assert.equal(active.grant.id, 'grant-1')
  assert.equal(active.grant.reused, false)
  assert.deepEqual(active.grant.binding, { person: PERSON, extension: job.extension, reads: ['Roles the person saves', 'The person’s rules'], contacts: [] })
  assert.equal(grants.size, 1)
  assert.deepEqual(active.history.map((h) => h.to), ['requested', 'accepted', 'building', 'tested', 'awaiting_yes', 'active'])
  assert.equal(router.read(HAX, job.id).status, 'active')
  assert.equal(router.list(HOST).length, 1)
  assert.equal(router.list(HAX, { status: 'active' }).length, 1)
  assert.equal(router.list(HAX, { status: 'requested' }).length, 0)
})

test('Hax and Creator Hax cannot do each other’s job, and nobody can set the host fields', () => {
  const { router } = openTest()
  for (const field of ['person', 'from', 'to', 'status', 'grant', 'result', 'id', 'history']) {
    fails(() => router.submit(HAX, { ...jobInput(), [field]: 'x' }), 'unknown_field')
  }
  const job = router.submit(HAX, jobInput())
  fails(() => router.submit(CREATOR, jobInput({ need: 'Something else for Creator Hax.' })), 'actor_not_allowed')
  fails(() => router.submit(HOST, jobInput({ need: 'The host should not submit.' })), 'actor_not_allowed')
  fails(() => router.accept(HAX, job.id), 'actor_not_allowed')
  fails(() => router.startBuilding(HAX, job.id), 'actor_not_allowed')
  fails(() => router.finishTested(HAX, job.id, { card: GOOD_CARD, tests: [{ name: 'x', ok: true }] }), 'actor_not_allowed')
  fails(() => router.returnJob(HAX, job.id, { reason: 'no' }), 'actor_not_allowed')
  fails(() => router.awaitYes(CREATOR, job.id), 'actor_not_allowed')
  fails(() => router.activate(CREATOR, job.id, { grant: { id: 'grant-1' } }), 'actor_not_allowed')
  fails(() => router.activate(HAX, job.id, { grant: { id: 'grant-1' } }), 'actor_not_allowed')
  fails(() => router.decline(HAX, job.id, { reason: 'no' }), 'actor_not_allowed')
  fails(() => router.openCandidate(CREATOR, job.id, { reason: 'no' }), 'actor_not_allowed')
  fails(() => router.remove(HAX, job.id, { reason: 'no' }), 'actor_not_allowed')
  fails(() => router.submit({ actor: 'stranger', person: PERSON }, jobInput()), 'actor_not_allowed')
  const after = router.read(HOST, job.id)
  assert.equal(after.status, 'requested')
  assert.equal(after.history.length, 1, 'refused calls change nothing')
})

test('wrong, missing and unopened shapes go back to Hax with the allowed shapes; nothing is stored', () => {
  const { router } = openTest()
  fails(() => router.submit(HAX, jobInput({ shape: 'candidate' })), 'shape_unavailable', /last resort/)
  fails(() => router.submit(HAX, jobInput({ shape: 'plugin' })), 'shape_not_allowed')
  fails(() => router.submit(HAX, jobInput({ shape: undefined })), 'shape_required')
  const bad = fails(() => router.submit(HAX, jobInput({ shape: 'candidate' })), 'shape_unavailable')
  assert.deepEqual(bad.details.allowed, ['rule', 'source', 'site', 'role', 'skill', 'tool'])
  assert.equal(router.list(HOST).length, 0)
  assert.equal(existsSync(router.events), false, 'a refused job is not stored')
})

test('missing evidence, acceptance, reads, why or need is refused; another person’s data is refused', () => {
  const { router } = openTest()
  for (const field of ['need', 'why', 'evidence', 'reads', 'acceptance']) {
    fails(() => router.submit(HAX, jobInput({ [field]: undefined })), 'invalid_job')
  }
  fails(() => router.submit(HAX, jobInput({ evidence: [] })), 'invalid_job')
  fails(() => router.submit(HAX, jobInput({ evidence: [{ kind: 'person', ref: 'someone-else' }] })), 'other_person')
  fails(() => router.submit(HAX, jobInput({ acceptance: ['short'] })), 'invalid_job')
  const job = router.submit(HAX, jobInput())
  fails(() => router.read(OTHER, job.id), 'other_person')
  fails(() => router.accept({ actor: 'creator-hax', person: 'other-person' }, job.id), 'other_person')
  assert.equal(router.list(OTHER).length, 0)
})

test('a duplicate request returns the same job; one extension and two jobs per person are the limits', () => {
  const { router } = openTest()
  const one = router.submit(HAX, jobInput())
  const two = router.submit(HAX, jobInput())
  assert.equal(two.duplicate, true)
  assert.equal(two.id, one.id)
  assert.equal(router.list(HOST).length, 1)
  assert.equal(readFileSync(router.events, 'utf8').trim().split('\n').length, 1)

  const second = router.submit(HAX, jobInput({ need: 'A different rule about pay.', acceptance: ['Roles below the pay floor are skipped.'] }))
  assert.notEqual(second.id, one.id)
  fails(() => router.submit(HAX, jobInput({ need: 'A third rule.', acceptance: ['Roles outside the city are skipped.'] })), 'cap_reached')
  router.returnJob(CREATOR, one.id, { reason: 'A smaller rule fits better.', allowed: ['rule'] })
  const third = router.submit(HAX, jobInput({ need: 'A third rule.', acceptance: ['Roles outside the city are skipped.'] }))
  assert.equal(third.status, 'requested')
  assert.equal(router.list(HOST).length, 3, 'the returned job is kept, not deleted')
})

test('every legal move works and every illegal move is refused', () => {
  const { router } = openTest()
  const job = router.submit(HAX, jobInput())
  fails(() => router.startBuilding(CREATOR, job.id), 'bad_status')
  fails(() => router.awaitYes(HOST, job.id), 'bad_status')
  fails(() => router.decline(HOST, job.id, { reason: 'no' }), 'bad_status')
  fails(() => router.remove(HOST, job.id, { reason: 'no' }), 'bad_status')
  router.accept(CREATOR, job.id)
  fails(() => router.returnJob(CREATOR, job.id, { reason: 'too late' }), 'bad_status')
  router.startBuilding(CREATOR, job.id)
  fails(() => router.accept(CREATOR, job.id), 'bad_status')
  fails(() => router.awaitYes(HOST, job.id), 'bad_status')
  router.finishTested(CREATOR, job.id, { card: GOOD_CARD, tests: [{ name: 'works', ok: true }] })
  fails(() => router.decline(HOST, job.id, { reason: 'no' }), 'bad_status')
  fails(() => router.remove(HOST, job.id, { reason: 'no' }), 'bad_status')
  router.awaitYes(HOST, job.id)
  fails(() => router.remove(HOST, job.id, { reason: 'no' }), 'bad_status')

  const failed = router.submit(HAX, jobInput({ need: 'A rule that will fail.', acceptance: ['A failing rule is kept off.'] }))
  router.accept(CREATOR, failed.id)
  router.startBuilding(CREATOR, failed.id)
  assert.equal(router.fail(CREATOR, failed.id, { reason: 'The test failed.' }).status, 'failed')
  assert.equal(router.openCandidate(HOST, failed.id, { reason: 'Try as a candidate.' }).status, 'candidate_opened')
  fails(() => router.openCandidate(HOST, job.id, { reason: 'not from active' }), 'bad_status')
})

test('a card with a technical word, a path, a secret or a missing field is refused; a plain card passes', () => {
  assert.deepEqual(plainCardProblems(GOOD_CARD), [])
  const bad = [
    { ...GOOD_CARD, change: 'I will add a Cordis plugin to the running profile.' },
    { ...GOOD_CARD, change: 'I will use an MCP tool for this.' },
    { ...GOOD_CARD, checked: 'I ran checks in /home/sam/code/agentjobs.mjs' },
    { ...GOOD_CARD, noticed: 'I read an email at sam@example.com' },
    { ...GOOD_CARD, change: 'I will add a rule plugin for you.' },
    { ...GOOD_CARD, checked: 'The API returned JSON.' },
    { ...GOOD_CARD, noticed: '' },
    { ...GOOD_CARD, change: undefined },
    { ...GOOD_CARD, token: 'sk-123' },
  ]
  for (const card of bad) assert.ok(plainCardProblems(card).length > 0, JSON.stringify(card))
  const { router } = openTest()
  const job = router.submit(HAX, jobInput())
  router.accept(CREATOR, job.id)
  router.startBuilding(CREATOR, job.id)
  fails(() => router.finishTested(CREATOR, job.id, { card: { ...GOOD_CARD, change: 'I will add a Cordis plugin.' }, tests: [{ name: 'x', ok: true }] }), 'card_not_plain')
  assert.equal(router.read(HOST, job.id).status, 'building', 'a bad card leaves the job where it was')
  fails(() => router.finishTested(CREATOR, job.id, { card: GOOD_CARD, tests: [{ name: 'x', ok: false }] }), 'tests_failed')
  assert.equal(router.read(HOST, job.id).status, 'building')
})

test('a grant is bound to the person, extension, reads and contacts; activation without one changes nothing', () => {
  const { verifyGrant, issue } = grantBook()
  const { router } = openTest({ verifyGrant })
  const job = router.submit(HAX, jobInput())
  const tested = toTested(router, job)
  router.awaitYes(HOST, job.id)
  issue('grant-ok', tested)
  fails(() => router.activate(HOST, job.id), 'grant_required')
  assert.equal(router.read(HOST, job.id).status, 'awaiting_yes')
  fails(() => router.activate(HOST, job.id, { grant: { id: 'grant-wrong' } }), 'grant_refused')
  assert.equal(router.read(HOST, job.id).status, 'awaiting_yes')
  const active = router.activate(HOST, job.id, { grant: { id: 'grant-ok' } })
  assert.equal(active.status, 'active')
  assert.equal(active.grant.id, 'grant-ok')
  assert.equal(router.read(HOST, job.id).grant.id, 'grant-ok')
  fails(() => router.activate(HOST, job.id, { grant: { id: 'grant-ok' } }), 'bad_status')
})

test('a same-scope revision keeps the old grant; a wider read needs a fresh grant', () => {
  const { verifyGrant, issue } = grantBook()
  const { router } = openTest({ verifyGrant })
  const first = router.submit(HAX, jobInput())
  const tested = toTested(router, first)
  router.awaitYes(HOST, first.id)
  issue('grant-1', tested)
  const active = router.activate(HOST, first.id, { grant: { id: 'grant-1' } })
  assert.equal(active.status, 'active')

  const repair = router.submit(HAX, jobInput({
    extension: first.extension,
    need: 'Tighten the same rule so the ask comes earlier.',
    acceptance: ['The person is asked before any recruiter contact.', 'A role with no recruiter contact still goes ahead.'],
  }))
  assert.notEqual(repair.id, first.id)
  assert.equal(repair.extension, first.extension)
  const repairTested = toTested(router, repair)
  router.awaitYes(HOST, repair.id)
  const same = router.activate(HOST, repair.id)
  assert.equal(same.status, 'active')
  assert.equal(same.grant.id, 'grant-1')
  assert.equal(same.grant.reused, true)
  assert.equal(router.read(HOST, first.id).status, 'removed', 'the earlier active revision is replaced')
  assert.equal(router.read(HOST, first.id).replaced_by, repair.id)

  const wider = router.submit(HAX, jobInput({
    extension: first.extension,
    need: 'Let the rule also read the person’s mailbox.',
    reads: ['The person’s rules', 'Roles the person saves', 'The person’s mailbox'],
    acceptance: ['The person is asked before any recruiter contact.', 'A message about a recruiter waits for the person.'],
  }))
  const widerTested = toTested(router, wider)
  router.awaitYes(HOST, wider.id)
  fails(() => router.activate(HOST, wider.id), 'grant_required', /fresh host grant/)
  fails(() => router.activate(HOST, wider.id, { grant: { id: 'grant-1' } }), 'grant_refused')
  assert.equal(router.read(HOST, wider.id).status, 'awaiting_yes')
  issue('grant-2', widerTested)
  const widerActive = router.activate(HOST, wider.id, { grant: { id: 'grant-2' } })
  assert.equal(widerActive.status, 'active')
  assert.equal(widerActive.grant.id, 'grant-2')
  assert.equal(widerActive.grant.reused, false)
})

test('decline, failure and removal leave no active extension and keep the reason', () => {
  const { verifyGrant, issue } = grantBook()
  const { router } = openTest({ verifyGrant })
  const job = router.submit(HAX, jobInput())
  const tested = toTested(router, job)
  router.awaitYes(HOST, job.id)
  const declined = router.decline(HOST, job.id, { reason: 'The person said not yet.' })
  assert.equal(declined.status, 'declined')
  assert.equal(declined.reason, 'The person said not yet.')
  assert.equal(router.list(HOST, { status: 'active' }).length, 0)

  const second = router.submit(HAX, jobInput({ need: 'A second rule.', acceptance: ['A second rule is tested.'] }))
  const secondTested = toTested(router, second)
  router.awaitYes(HOST, second.id)
  issue('grant-2', secondTested)
  const active = router.activate(HOST, second.id, { grant: { id: 'grant-2' } })
  const removed = router.remove(HOST, second.id, { reason: 'The person turned it off.' })
  assert.equal(removed.status, 'removed')
  assert.equal(removed.reason, 'The person turned it off.')
  assert.equal(router.list(HOST, { status: 'active' }).length, 0)
  assert.equal(active.status, 'active')
})

test('the job records hold no message text or secrets, stay append-only and refuse a person folder as the app home', () => {
  const { router, appHome } = openTest()
  fails(() => router.submit(HAX, jobInput({ evidence: [{ kind: 'chat', ref: 'c1', says: 'my key is sk-abcdefghijklmnopqrstuvwxyz' }] })), 'invalid_job', /secret/)
  fails(() => router.submit(HAX, jobInput({ evidence: [{ kind: 'chat', ref: 'c1', text: 'the raw message' }] })), 'unknown_field')
  fails(() => router.submit(HAX, jobInput({ need: 'x'.repeat(501) })), 'invalid_job')
  const job = router.submit(HAX, jobInput())
  const firstLog = readFileSync(router.events, 'utf8')
  const second = router.submit(HAX, jobInput({ need: 'Another rule about location.', acceptance: ['Roles outside the city are skipped.'] }))
  const log = readFileSync(router.events, 'utf8')
  assert.ok(log.startsWith(firstLog), 'the existing event lines are unchanged')
  assert.equal(log.trim().split('\n').length, 2)
  const text = readFileSync(router.events, 'utf8')
  assert.ok(!text.includes('"text"') && !text.includes('raw message'))
  assert.ok(router.dir.startsWith(appHome))
  const personHome = mkdtempSync(join(tmpdir(), 'hax-agentjobs-person-'))
  made.push(personHome)
  writeFileSync(join(personHome, 'hax.person.json'), '{}\n')
  assert.throws(() => openRouter({ appHome: personHome, verifyGrant: () => true }), /person's folder|creator/i)
})

test('the registry is generic: a test agent and job type can be registered without enabling another route by default', () => {
  const agents = {
    ...DEFAULT_AGENTS,
    hax: { id: 'hax', role: 'job-search', submits: ['extension', 'review'], accepts: [] },
    reviewer: { id: 'reviewer', role: 'reviewer', accepts: ['review'] },
  }
  const routes = [...DEFAULT_ROUTES, { type: 'review', from: 'hax', to: 'reviewer' }]
  const reviewInput = {
    type: 'review',
    need: 'Check the last letter for tone.',
    why: 'The person asked for a fresh reader.',
    evidence: [{ kind: 'chat', ref: 'chat-2' }],
    reads: ['The last letter'],
    contacts: [],
    acceptance: ['The letter is read and a plain response is returned.'],
  }
  const plain = openTest()
  fails(() => plain.router.submit(HAX, reviewInput), 'actor_not_allowed')
  const noRoute = openTest({ agents: { ...DEFAULT_AGENTS, reviewer: { id: 'reviewer', role: 'reviewer', accepts: ['review'], submits: ['review'] } } })
  fails(() => noRoute.router.submit({ actor: 'reviewer', person: PERSON }, reviewInput), 'route_not_found')
  const { router } = openTest({ agents, routes })
  const job = router.submit(HAX, reviewInput)
  assert.equal(job.type, 'review')
  assert.equal(job.to, 'reviewer')
  assert.equal(job.shape, null)
  assert.equal(job.extension, null)
  const accepted = router.accept({ actor: 'reviewer', person: PERSON }, job.id)
  assert.equal(accepted.status, 'accepted')
  fails(() => router.submit({ actor: 'reviewer', person: PERSON }, reviewInput), 'actor_not_allowed')
  assert.equal(router.list(HOST).length, 1)
  assert.equal(router.catalogue().routes.length, 2)
  assert.equal(router.catalogue().shapes.filter((s) => s.open).map((s) => s.id).join(','), 'rule,source,site,role,skill,tool')
})
