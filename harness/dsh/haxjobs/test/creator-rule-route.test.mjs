// Plan 053b slice 3: the host approval route puts a rule job in force only on the person's Allow, and leaves it out on Decline.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { Readable } from 'node:stream'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { readApprovals } from '../../../../hj/lib/approvals.mjs'
import { rulesList } from '../../../../hj/lib/person-rules.mjs'
import { readRecipe } from '../../../../hj/lib/watchrecipes.mjs'
import { readRoster } from '../../../../hj/lib/agents.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { creatorActivateRule } from '../../../../hj/lib/creator-mode.mjs'
import { makeApproval } from '../hj-data/index.js'

const SERVER = fileURLToPath(new URL('../../../../hj/bin/hj-mcp.mjs', import.meta.url))
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function box() {
  const dir = mkdtempSync(join(tmpdir(), 'hax-rule-route-'))
  made.push(dir)
  const person = join(dir, 'person')
  const home = join(dir, 'home')
  mkdirSync(home, { recursive: true })
  writePerson(person)
  return { dir, person, home }
}

function envOf(place) {
  return { ...process.env, HJ_ROOT: place.person, HAXJOBS_HOME: place.home, HAXJOBS_WORKSPACE: place.person, HJ_WORKSPACE: place.person, HAX_IN_APP: '1' }
}

function call(name, args = {}, place = null) {
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } },
  ].map((m) => JSON.stringify(m)).join('\n') + '\n'
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', maxBuffer: 1e8, ...(place ? { cwd: place.person, env: envOf(place) } : {}) })
  const lines = r.stdout.trim().split('\n').map((line) => JSON.parse(line))
  return lines.find((m) => m.id === 3)?.result
}

function decide(place, requestId, decision, port = 4321) {
  const handler = makeApproval({ port, root: place.person, now: () => new Date() })
  const oldHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = place.home
  return new Promise((resolve) => {
    const req = Readable.from([Buffer.from(JSON.stringify({ action: 'decide', request_id: requestId, decision }))])
    req.method = 'POST'
    req.headers = { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json' }
    const res = {
      statusCode: 0, headers: {}, body: '',
      setHeader(k, v) { this.headers[k] = v },
      end(text) { this.body = text; resolve({ status: this.statusCode, body: JSON.parse(text) }) },
    }
    handler(req, res).catch((error) => resolve({ status: 500, body: { ok: false, error: String(error?.message ?? error) } }))
  }).finally(() => {
    if (oldHome === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = oldHome
  })
}

const CARD = {
  noticed: 'I keep contacting recruiters before asking you.',
  change: 'I will ask you before I contact a recruiter.',
  reads: ['Your rules', 'The roles you save'],
  contacts: 'Nothing outside HaxJobs',
  checked: 'I checked that a role waits for your yes.',
}

const RULE = {
  says: 'Ask me before contacting a recruiter.',
  words: 'Ask me before contacting a recruiter',
  strength: 'must',
  applies: ['message'],
  check: { never_words: ['guaranteed'], most_words: 120 },
}

const JOB = {
  need: 'I keep forgetting to ask the person before contacting a recruiter.',
  why: 'The person asked me to ask first.',
  shape: 'rule',
  evidence: [{ kind: 'preference', ref: 'chat-1', says: 'Ask me before contacting a recruiter' }],
  reads: ['The person’s rules', 'Roles the person saves'],
  contacts: [],
  acceptance: ['A message waits for the person’s yes.'],
}

function testedRule(place, rule, { need = JOB.need, reads = JOB.reads } = {}) {
  const routed = call('creator_route', { ...JOB, need, reads }, place)
  const job = JSON.parse(routed.content[0].text)
  for (const [action, extra] of [['accept', {}], ['start', {}], ['finish', { result: { card: CARD, tests: [{ name: 'The message waits', ok: true }], revision: 'r1', rule } }]]) {
    const worked = call('creator_work', { action, id: job.id, ...extra }, place)
    assert.equal(worked.isError, false, worked.content[0].text)
  }
  const presented = call('creator_present', { id: job.id }, place)
  assert.equal(presented.isError, false, presented.content[0].text)
  return { job, presented: JSON.parse(presented.content[0].text) }
}

test('A4 approval route: Allow mints the host grant, activates the job and puts the rule in force', async () => {
  const place = box()
  const { job, presented } = testedRule(place, RULE)
  assert.equal(rulesList(place.person).in_force, 0)
  const out = await decide(place, presented.request_id, 'allow')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  assert.equal(out.body.rule.state, 'active')
  assert.equal(out.body.job.status, 'active')
  assert.equal(rulesList(place.person).in_force, 1)
  assert.equal(rulesList(place.person).rules[0].says, RULE.says)
  assert.equal(readApprovals(place.person).grants[0].state, 'spent')
  const after = JSON.parse(call('creator_jobs', { id: job.id }, place).content[0].text)
  assert.equal(after.job.status, 'active')
})

test('A4 approval route: Decline leaves the rule out and marks the job declined', async () => {
  const place = box()
  const rule = { ...RULE, says: 'Do not contact recruiters on Fridays.' }
  const { job, presented } = testedRule(place, rule)
  const out = await decide(place, presented.request_id, 'decline')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.decision, 'decline')
  assert.equal(rulesList(place.person).in_force, 0)
  assert.equal(JSON.parse(call('creator_jobs', { id: job.id }, place).content[0].text).job.status, 'declined')
})


test('A4: a second, wider rule asks for a fresh card; the first card does not put it in force', async () => {
  const place = box()
  const first = testedRule(place, RULE)
  const firstOut = await decide(place, first.presented.request_id, 'allow')
  assert.equal(firstOut.body.ok, true, JSON.stringify(firstOut.body))
  assert.equal(rulesList(place.person).in_force, 1)
  const second = testedRule(place, { ...RULE, says: 'Do not contact recruiters on Fridays.' }, {
    need: 'I also keep contacting recruiters on Fridays.',
    reads: [...JOB.reads, 'Your saved roles'],
  })
  assert.notEqual(second.presented.request_id, first.presented.request_id)
  assert.equal(rulesList(place.person).in_force, 1, 'the wider rule is not in force before its own yes')
  const old = readApprovals(place.person).requests.find((r) => r.id === first.presented.request_id)
  assert.throws(() => creatorActivateRule(place.person, 'test', {
    jobId: second.job.id, approval: old.payload, grantId: old.grant_id,
  }), /does not match|not waiting|no approval|grant/i)
  const secondOut = await decide(place, second.presented.request_id, 'allow')
  assert.equal(secondOut.body.ok, true, JSON.stringify(secondOut.body))
  assert.equal(rulesList(place.person).in_force, 2)
})


const SOURCE = {
  id: 'example-board',
  title: 'Example board',
  purpose: 'Reads roles the person keeps missing.',
  sources: [{ type: 'page', id: 'example', location: 'https://example.com/jobs' }],
  searches: [],
  filters: {},
  limits: { max_results: 5, search_budget: 2 },
  stop_rules: {},
  evidence: [{ why: 'The person found roles here.', url: 'https://example.com/jobs', date: '2026-12-28' }],
}

const SITE = { name: 'Example Co', add: 'employer', sets: ['platform=own_page'] }
const ROLE = {
  id: 'example-role', name: 'Example role', purpose: 'Checks one kind of role for this person.',
  instructions: 'Read the person\'s saved roles and report the ones that fit. Do not send or change anything.',
  area: 'Example work',
}
const GUIDE = { id: 'example-guide', name: 'Example guide', description: 'Use when the person asks about example work.', guide: 'Read the record. Ask before any send. Keep the notes short.' }

function testedExtension(place, shape, extra, { need = `A ${shape} job for this person.`, reads = ['The person\'s rules'], contacts = [] } = {}) {
  const routed = call('creator_route', { ...JOB, shape, need, reads, contacts }, place)
  assert.equal(routed.isError, false, routed.content[0].text)
  const job = JSON.parse(routed.content[0].text)
  for (const [action, args] of [['accept', {}], ['start', {}], ['finish', { result: { card: CARD, tests: [{ name: 'A fixture check passes', ok: true }], revision: 'r1', ...extra } }]]) {
    const worked = call('creator_work', { action, id: job.id, ...args }, place)
    assert.equal(worked.isError, false, `${action}: ${worked.content[0].text}`)
  }
  const presented = call('creator_present', { id: job.id }, place)
  assert.equal(presented.isError, false, presented.content[0].text)
  return { job, presented: JSON.parse(presented.content[0].text) }
}

test('A1: a source recipe becomes saved after the person says yes, and a failed update leaves the old one', async () => {
  const place = box()
  const first = testedExtension(place, 'source', { recipe: SOURCE })
  assert.equal(readRecipe(place.person, SOURCE.id), null)
  const out = await decide(place, first.presented.request_id, 'allow')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  assert.equal(out.body.recipe.id, SOURCE.id)
  const saved = readRecipe(place.person, SOURCE.id)
  assert.equal(saved.title, SOURCE.title)
  assert.equal(saved.version, 1)

  const bad = call('creator_route', { ...JOB, shape: 'source', need: 'Update the board with no places.' }, place)
  const badJob = JSON.parse(bad.content[0].text)
  for (const action of ['accept', 'start']) assert.equal(call('creator_work', { action, id: badJob.id }, place).isError, false)
  const failed = call('creator_work', { action: 'finish', id: badJob.id, result: { card: CARD, tests: [{ name: 'A fixture check', ok: true }], revision: 'r2', recipe: { ...SOURCE, sources: [] } } }, place)
  assert.equal(failed.isError, true)
  assert.equal(readRecipe(place.person, SOURCE.id).version, 1, 'the old recipe stays at its version')
})

test('A1: a site record becomes readable after the person says yes', async () => {
  const place = box()
  const first = testedExtension(place, 'site', { site: SITE })
  const out = await decide(place, first.presented.request_id, 'allow')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  const employers = JSON.parse(readFileSync(join(place.person, 'campaign/sites/employers.json'), 'utf8'))
  assert.ok(employers.employers.some((e) => e.name === 'Example Co' && e.kind === 'employer'))
})

test('A5: a specialist role is added to this person\'s team after the person says yes', async () => {
  const place = box()
  const first = testedExtension(place, 'role', { role: ROLE })
  assert.ok(!readRoster(place.person).agents.some((a) => a.id === ROLE.id))
  const out = await decide(place, first.presented.request_id, 'allow')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  assert.ok(readRoster(place.person).agents.some((a) => a.id === ROLE.id && a.name === ROLE.name))
})

test('A5: a guide is saved in this person\'s own skills after the person says yes', async () => {
  const place = box()
  const first = testedExtension(place, 'skill', { skill: GUIDE })
  const file = join(place.person, '.agents/skills', GUIDE.id, 'SKILL.md')
  assert.equal(existsSync(file), false)
  const out = await decide(place, first.presented.request_id, 'allow')
  assert.equal(out.status, 200, JSON.stringify(out.body))
  assert.equal(out.body.ok, true)
  assert.equal(existsSync(file), true)
  const text = readFileSync(file, 'utf8')
  assert.match(text, /name: Example guide/)
  assert.match(text, /Ask before any send/)
})
