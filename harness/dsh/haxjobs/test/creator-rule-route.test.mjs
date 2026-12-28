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
