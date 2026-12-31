// Plan 058 slice 1: requirements belong to an ability, a strategy or a step, and the person's real state decides them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { abilities } from '../lib/ladder.mjs'
import { setCredential, writeBank } from '../lib/cred.mjs'
import { writePermissions } from '../lib/permissions.mjs'
import { addRecipe } from '../lib/watchrecipes.mjs'
import { addStrategy, gapsOf, readStrategy, upgradeStrategyRecord } from '../lib/strategy.mjs'
import { planView } from '../lib/planview.mjs'
import { contractProblems, resolveRequirement, resolveStrategyRequirements, validateRequirement, validateRequirements } from '../lib/requirements.mjs'

const NOW = new Date('2026-12-31T10:00:00Z')
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })
const root = () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-requirements-'))
  made.push(dir)
  writePerson(dir)
  return dir
}
const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'))
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value, null, 2) + '\n')

function fillBasics(dir, manifest) {
  const model = readJson(join(dir, manifest.paths.applicant_model))
  model.objects = {
    'experience/one': { id: 'experience/one', values: { title: 'Test work' }, history: [] },
    'track/one': { id: 'track/one', values: { name: 'Test work' }, history: [] },
    'preference/location': { id: 'preference/location', values: { city: 'London' }, history: [] },
    'person/right-to-work': { id: 'person/right-to-work', values: { public_wording: 'I can work in the UK.' }, history: [] },
  }
  writeJson(join(dir, manifest.paths.applicant_model), model)
}

function draft(over = {}) {
  return {
    id: 'test-plan', title: 'Test plan', goal: 'Find a job', tracks: ['test'],
    why: {
      kind: 'research', says: 'Roles are advertised.', confidence: 'medium',
      sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }],
    },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{
      id: 'check', label: 'Check the role', actor: 'agent', ability: 'check-fit', starts: { on: 'agreed' },
      done: { says: 'Checked', proof: { by: 'record', event: 'role/scored' } },
    }] }],
    signs: [{ id: 'interviews', label: 'Interviews', rung: 'interview', proof: { by: 'record', event: 'interview/scheduled' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
    ...over,
  }
}

test('058: every ability carries a complete contract', () => {
  const list = abilities()
  assert.ok(list.length > 0)
  for (const ability of list) assert.deepEqual(contractProblems(ability), [], ability.id)
  assert.deepEqual(contractProblems({ id: 'broken', label: 'Broken', does: 'Nothing', sends: false, tools: [] }).length > 0, true)
  assert.deepEqual(abilities().find((a) => a.id === 'apply').needs.map((need) => typeof need === 'string' ? need : need.kind + ':' + need.ref).filter((x) => x === 'browser' || x === 'approval:submit'), ['browser', 'approval:submit'])
})

test('058: requirement shapes and the kinds of requirement are checked', () => {
  assert.deepEqual(validateRequirement('browser'), { kind: 'connection', ref: 'browser' })
  assert.deepEqual(validateRequirement({ kind: 'login', ref: 'https://www.Jobs.Example.com/path' }), { kind: 'login', ref: 'jobs.example.com' })
  assert.deepEqual(validateRequirements([{ kind: 'document', ref: 'cv' }, { kind: 'permission', ref: 'submit' }, { kind: 'approval', ref: 'submit' }]).length, 3)
  for (const bad of [
    { kind: 'connection', ref: 'something' },
    { kind: 'login', ref: 'not a host' },
    { kind: 'document', ref: '../cv.md' },
    { kind: 'fact', ref: 'a random sentence' },
    { kind: 'permission', ref: 'not-a-row' },
    { kind: 'approval', ref: 'not-an-approval' },
    { kind: 'source', ref: 'bad id' },
    { kind: 'limit', ref: 'money' },
    { kind: 'local', ref: 'elsewhere' },
  ]) assert.throws(() => validateRequirement(bad), /requirement:/)
  assert.throws(() => validateRequirements([], 'requirements') && validateRequirements({ kind: 'fact', ref: 'basics' }), /requirement:/)
})

test('058: requirements read the real state and never invent a connection or a fact', () => {
  const dir = root()
  const manifest = writePerson(dir)
  const check = (req, options = {}) => resolveRequirement(dir, req, { now: NOW, env: {}, ...options })
  assert.equal(check({ kind: 'connection', ref: 'browser' }, { browserPath: join(dir, 'missing.sock'), browserToken: '' }).state, 'missing')
  assert.equal(check({ kind: 'connection', ref: 'mail' }).state, 'missing')
  const socket = join(dir, 'browser.sock')
  writeFileSync(socket, '')
  assert.equal(check({ kind: 'connection', ref: 'browser' }, { browserPath: socket, browserToken: 'test-token' }).state, 'present')

  assert.equal(check({ kind: 'document', ref: 'cv' }).state, 'missing')
  mkdirSync(join(dir, manifest.paths.cv_dir), { recursive: true })
  writeFileSync(join(dir, manifest.paths.cv_dir, 'base.md'), '# Base CV\n\nBuilt things.\n')
  assert.equal(check({ kind: 'document', ref: 'cv' }).state, 'present')
  assert.equal(check({ kind: 'document', ref: 'missing.md' }).state, 'missing')

  assert.equal(check({ kind: 'fact', ref: 'basics' }).state, 'missing')
  fillBasics(dir, manifest)
  assert.equal(check({ kind: 'fact', ref: 'basics' }).state, 'present')
  assert.equal(check({ kind: 'fact', ref: 'person/right-to-work.public_wording' }).state, 'present')
  assert.equal(check({ kind: 'fact', ref: 'person/right-to-work.sponsorship_now' }).state, 'missing')

  assert.equal(check({ kind: 'permission', ref: 'find' }).state, 'present')
  assert.equal(check({ kind: 'permission', ref: 'messages' }).state, 'gate')
  writePermissions(dir, { now: NOW, values: { messages: 'never' } })
  assert.equal(check({ kind: 'permission', ref: 'messages' }).state, 'missing')
  writeFileSync(join(dir, 'campaign', 'permissions.json'), '{broken')
  assert.equal(check({ kind: 'permission', ref: 'find' }).state, 'missing')

  assert.equal(check({ kind: 'approval', ref: 'submit' }).state, 'gate')
  mkdirSync(join(dir, 'campaign', 'actions'), { recursive: true })
  writeFileSync(join(dir, 'campaign', 'actions', 'approvals.jsonl'), '{broken\n')
  assert.equal(check({ kind: 'approval', ref: 'submit' }).state, 'missing')

  assert.equal(check({ kind: 'source', ref: 'test-recipe' }).state, 'missing')
  assert.equal(check({ kind: 'source', ref: '*' }).state, 'missing')
  addRecipe(dir, {
    id: 'test-recipe', title: 'Test recipe', purpose: 'For a requirement test.',
    sources: [{ type: 'page', id: 'test-page', location: 'https://example.test/jobs' }],
    searches: [{ id: 's', source: 'test-page', query: 'test' }],
    filters: {}, limits: { max_results: 5, search_budget: 1 }, stop_rules: { stop_at_max_results: true },
    evidence: [{ why: 'Test.', url: 'https://example.test/evidence', date: '2026-12-20' }],
  }, { now: NOW, by: 'hax', model: 'test' })
  assert.equal(check({ kind: 'source', ref: 'test-recipe' }).state, 'present')
  assert.equal(check({ kind: 'source', ref: '*' }).state, 'present')

  assert.equal(check({ kind: 'limit', ref: 'hours_per_week' }, { strategy: { limits: { hours_per_week: 10 } } }).state, 'present')
  assert.equal(check({ kind: 'limit', ref: 'hours_per_week' }, { strategy: { limits: { hours_per_week: null } } }).state, 'missing')
  assert.equal(check({ kind: 'local', ref: 'person-folder' }).state, 'present')
  assert.equal(check({ kind: 'local', ref: 'model' }).state, 'present')

  const bankFile = join(dir, 'bank.json')
  assert.equal(check({ kind: 'login', ref: 'jobs.example.com' }, { bankFile }).state, 'missing')
  const bank = { schema: 'hax.credentials/1', entries: {} }
  setCredential(bank, { name: 'example', hosts: ['jobs.example.com'], login: 'me@example.test', value: 'not-a-real-password', made: 'owner_set', now: NOW })
  writeBank(bank, bankFile)
  assert.equal(check({ kind: 'login', ref: 'jobs.example.com' }, { bankFile }).state, 'present')
  assert.equal(JSON.stringify(check({ kind: 'login', ref: 'jobs.example.com' }, { bankFile })).includes('not-a-real-password'), false)
})

test('058: a strategy resolves route, ability and step requirements and blocks a step before it runs', () => {
  const dir = root()
  const manifest = writePerson(dir)
  const saved = addStrategy(dir, draft({
    requirements: [{ kind: 'document', ref: 'cv' }],
    parts: [{ name: 'Work', steps: [
      { id: 'check', label: 'Check the role', actor: 'agent', ability: 'check-fit', starts: { on: 'agreed' },
        requirements: [{ kind: 'document', ref: 'base.md' }],
        done: { says: 'Checked', proof: { by: 'record', event: 'role/scored' } } },
    ] }],
  }), { now: NOW, by: 'hax', model: 'test' })
  const resolved = resolveStrategyRequirements(dir, saved, { now: NOW, env: {}, bankFile: join(dir, 'no-bank.json') })
  const keys = resolved.requirements.map((r) => r.key)
  assert.ok(keys.includes('document:cv'))
  assert.ok(keys.includes('document:base.md'))
  assert.ok(keys.includes('permission:find'))
  assert.ok(keys.includes('fact:basics'))
  assert.equal(resolved.steps.check.blocked, true)
  assert.equal(resolved.steps.check.requirements.some((r) => r.key === 'document:cv'), true)
  assert.equal(resolved.missing.some((r) => r.key === 'fact:basics'), true)

  fillBasics(dir, manifest)
  mkdirSync(join(dir, manifest.paths.cv_dir), { recursive: true })
  writeFileSync(join(dir, manifest.paths.cv_dir, 'base.md'), '# Base CV\n')
  const ready = resolveStrategyRequirements(dir, saved, { now: NOW, env: {} })
  assert.equal(ready.steps.check.blocked, false)
  assert.equal(ready.requirements.find((r) => r.key === 'document:cv').state, 'present')
  assert.equal(ready.requirements.find((r) => r.key === 'fact:basics').state, 'present')
  assert.equal(ready.requirements.find((r) => r.key === 'document:base.md').state, 'present')

  const view = planView(dir, { now: NOW })
  const shown = view.strategies.find((s) => s.id === saved.id)
  assert.ok(shown.requirements.some((r) => r.key === 'document:cv'))
  assert.ok(Array.isArray(shown.missing_requirements))
  assert.equal(shown.parts[0].steps[0].blocked, false)
})

test('058: one made-up strategy shows every requirement kind on its route and its step', () => {
  const dir = root()
  const manifest = writePerson(dir)
  fillBasics(dir, manifest)
  mkdirSync(join(dir, manifest.paths.cv_dir), { recursive: true })
  writeFileSync(join(dir, manifest.paths.cv_dir, 'base.md'), '# Base CV\n')
  addRecipe(dir, {
    id: 'test-recipe', title: 'Test recipe', purpose: 'For a requirement test.',
    sources: [{ type: 'page', id: 'test-page', location: 'https://example.test/jobs' }],
    searches: [{ id: 's', source: 'test-page', query: 'test' }],
    filters: {}, limits: { max_results: 5, search_budget: 1 }, stop_rules: { stop_at_max_results: true },
    evidence: [{ why: 'Test.', url: 'https://example.test/evidence', date: '2026-12-20' }],
  }, { now: NOW, by: 'hax', model: 'test' })
  const bankFile = join(dir, 'bank.json')
  const bank = { schema: 'hax.credentials/1', entries: {} }
  setCredential(bank, { name: 'example', hosts: ['jobs.example.com'], login: 'me@example.test', value: 'not-a-real-password', made: 'owner_set', now: NOW })
  writeBank(bank, bankFile)

  const saved = addStrategy(dir, draft({
    requirements: [
      { kind: 'connection', ref: 'browser' },
      { kind: 'connection', ref: 'mail' },
      { kind: 'login', ref: 'jobs.example.com' },
      { kind: 'fact', ref: 'basics' },
      { kind: 'limit', ref: 'hours_per_week' },
      { kind: 'local', ref: 'person-folder' },
    ],
    limits: { hours_per_week: 8, tokens_per_week: null, runs_for_days: null },
    parts: [{ name: 'Work', steps: [{
      id: 'send', label: 'Send the application', actor: 'agent', ability: 'apply', starts: { on: 'person' },
      requirements: [
        { kind: 'document', ref: 'cv' },
        { kind: 'permission', ref: 'messages' },
        { kind: 'approval', ref: 'submit' },
        { kind: 'source', ref: 'test-recipe' },
      ],
      done: { says: 'Sent', proof: { by: 'record', event: 'role/scored' } },
    }] }],
  }), { now: NOW, by: 'hax', model: 'test' })

  const resolved = resolveStrategyRequirements(dir, saved, { now: NOW, env: {}, bankFile })
  const state = (key) => resolved.requirements.find((r) => r.key === key)?.state
  for (const key of ['login:jobs.example.com', 'document:cv', 'fact:basics', 'permission:prepare', 'source:test-recipe', 'limit:hours_per_week', 'local:person-folder']) {
    assert.equal(state(key), 'present', key)
  }
  for (const key of ['connection:browser', 'connection:mail']) assert.equal(state(key), 'missing', key)
  assert.equal(state('permission:messages'), 'gate')
  assert.equal(state('approval:submit'), 'gate')
  assert.equal(resolved.steps.send.blocked, true)
  assert.equal(resolved.steps.send.requirements.some((r) => r.key === 'connection:mail'), true)
  assert.equal(resolved.steps.send.requirements.some((r) => r.key === 'source:test-recipe'), true)
  const chrome = resolved.requirements.find((r) => r.key === 'connection:browser')
  assert.ok(chrome.action)
  const mail = resolved.requirements.find((r) => r.key === 'connection:mail')
  assert.equal(mail.label, 'Email')
  assert.ok(mail.action)
})

test('058: an old hax.strategy/2 record reads as the new shape without inventing a satisfied requirement', () => {
  const dir = root()
  const saved = addStrategy(dir, draft(), { now: NOW, by: 'hax', model: 'test' })
  const file = join(dir, 'campaign', 'strategies', `${saved.id}.json`)
  const old = readJson(file)
  old.schema = 'hax.strategy/2'
  delete old.requirements
  for (const part of old.parts) for (const step of part.steps) delete step.requirements
  writeJson(file, old)
  const read = readStrategy(dir, saved.id)
  assert.equal(read.schema, 'hax.strategy/3')
  assert.deepEqual(read.requirements, [])
  assert.deepEqual(read.parts[0].steps[0].requirements, [])
  assert.equal(read.title, saved.title)
  assert.equal(read.version, saved.version)
  assert.deepEqual(upgradeStrategyRecord(read), read)
  assert.deepEqual(gapsOf(dir, read), [])
})
