// Plan 053b slice 2: the Hax to Creator Hax tools, role and mode. No model call, no UI, no live write.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import {
  CREATOR_GUIDE, CREATOR_PRESET, creatorActivateRule, creatorDeclineRule, creatorGuide, creatorPersona, creatorRuleCheck, creatorWork, ensureCreatorPreset,
} from '../lib/creator-mode.mjs'
import { decideApproval, readApprovals } from '../lib/approvals.mjs'
import { rulesList } from '../lib/person-rules.mjs'
import {
  CREATOR_NATIVE_TOOLS, agentOfPreset, commandRefusal, fileRefusal, roleText, shellRefusal, toolKind, toolRefusal,
} from '../lib/roles.mjs'

const SERVER = fileURLToPath(new URL('../bin/hj-mcp.mjs', import.meta.url))
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function box() {
  const dir = mkdtempSync(join(tmpdir(), 'hax-creator-mode-'))
  made.push(dir)
  const person = join(dir, 'person')
  const home = join(dir, 'home')
  mkdirSync(home, { recursive: true })
  writePerson(person)
  return { dir, person, home }
}

function envOf({ person, home }) {
  return { ...process.env, HJ_ROOT: person, HAXJOBS_HOME: home, HAXJOBS_WORKSPACE: person, HJ_WORKSPACE: person, HAX_IN_APP: '1' }
}

function call(name, args = {}, place = null) {
  const input = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
    { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name, arguments: args } },
  ].map((m) => JSON.stringify(m)).join('\n') + '\n'
  const r = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', maxBuffer: 1e8, ...(place ? { cwd: place.person, env: envOf(place) } : {}) })
  const lines = r.stdout.trim().split('\n').map((line) => JSON.parse(line))
  return { tools: lines.find((m) => m.id === 2)?.result?.tools ?? [], result: lines.find((m) => m.id === 3)?.result }
}

const GOOD_CARD = {
  noticed: 'I keep contacting recruiters before asking you.',
  change: 'I will ask you before I contact a recruiter.',
  reads: ['Your rules', 'The roles you save'],
  contacts: 'Nothing outside HaxJobs',
  checked: 'I checked that a role waits for your yes.',
}

const GOOD_RULE = {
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
  acceptance: ['A role that would contact a recruiter waits for the person’s yes.', 'The person is asked before any recruiter contact.'],
}

test('Creator Hax is a registered HaxJobs mode composed from Hax with its own persona and no shell', async () => {
  const definitions = new Map([['hax', { config: { plugins: [
    { id: 'persona', name: '@deepseek-ai/dsh-persona', config: { prefix: 'You are Hax.' } },
    { id: 'tool-bash', name: '@deepseek-ai/dsh-tool-bash' },
    { id: 'tool-fs', name: '@deepseek-ai/dsh-tool-fs' },
  ] } }]])
  const calls = []
  const agentPresets = {
    definitions,
    register: async (definition) => { calls.push(definition); definitions.set(definition.id, { config: definition }); return async () => {} },
    resolve: async (id) => ({ id, broken: false }),
  }
  assert.equal(await ensureCreatorPreset(agentPresets), CREATOR_PRESET)
  assert.equal(calls.length, 1)
  const made = calls[0]
  assert.equal(made.id, 'creator-hax')
  assert.equal(made.name, 'Creator Hax')
  assert.ok(made.plugins.some((p) => p.id === 'tool-fs'), 'read and build tools remain available')
  assert.ok(!made.plugins.some((p) => p.id === 'tool-bash'), 'no shell row for Creator Hax')
  const persona = made.plugins.find((p) => p.id === 'persona')
  assert.match(persona.config.prefix, /^# Creator Hax/)
  assert.match(persona.config.prefix, /Hax, the job-search agent, is the person's face/)
  assert.doesNotMatch(persona.config.prefix, /You are Hax, the HaxJobs agent/)
  assert.equal(definitions.get('hax').config.plugins[0].config.prefix, 'You are Hax.', 'the Hax preset is not changed')
  assert.equal(await ensureCreatorPreset(agentPresets), CREATOR_PRESET, 'a second call reuses the preset')
  assert.equal(calls.length, 1)
  assert.match(creatorPersona(), /creator_work/)
  assert.match(CREATOR_GUIDE, /First wave shapes/)
  assert.match(creatorGuide(box().person).guide, /rule: the existing additive person rules/)
})

test('the role lets Hax route and read, and lets only Creator Hax work a routed job', () => {
  const { person } = box()
  assert.equal(agentOfPreset('creator-hax'), CREATOR_PRESET)
  assert.equal(agentOfPreset('hax'), 'hax')
  assert.equal(agentOfPreset('hax-track-ai'), 'ai')
  assert.equal(toolKind('creator_route', {}), 'hax')
  assert.equal(toolKind('creator_work', {}), 'creator')
  assert.equal(toolKind('creator_jobs', {}), 'read')
  assert.equal(toolKind('creator_present', {}), 'hax')
  assert.equal(toolKind('creator_rule_check', {}), 'read')
  assert.equal(toolKind('creator_catalogue', {}), 'read')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'creator_route', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'creator_jobs', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'creator_work', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'rule_draft', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'rule_agree', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'boards_save', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'site_set', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'team_propose', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'rules_list', args: {} }), null)
  assert.equal(commandRefusal(person, { agent: 'hax', cmd: 'rule', sub: 'draft', args: [] })?.rule, 'role-creator')
  assert.equal(commandRefusal(person, { agent: 'hax', cmd: 'boards', sub: 'save', args: [] })?.rule, 'role-creator')
  assert.equal(commandRefusal(person, { agent: 'hax', cmd: 'rules', sub: 'list', args: [], readOnly: true }), null)
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'creator_present', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'hax', tool: 'creator_rule_check', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'creator_present', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'creator_work', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'creator_jobs', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'creator_rule_check', args: {} }), null)
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'creator_route', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'assess_facts', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'creator-hax', tool: 'team_propose', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(person, { agent: 'hax-track-ai', tool: 'creator_work', args: {} })?.rule, 'role-creator')
  assert.equal(shellRefusal(person, { agent: 'creator-hax', command: 'ls' })?.rule, 'role-creator')
  assert.equal(fileRefusal(person, { agent: 'creator-hax', file: 'campaign/notes.md' })?.rule, 'role-creator')
  assert.equal(fileRefusal(person, { agent: 'hax', file: 'campaign/rules.json' })?.rule, 'role-creator')
  assert.equal(fileRefusal(person, { agent: 'hax', file: '.agents/skills/example/SKILL.md' })?.rule, 'role-creator')
  assert.equal(shellRefusal(person, { agent: 'hax', command: 'ls' }), null)
  assert.match(roleText(person, { agent: 'creator-hax' }), /# Your role: Creator Hax/)
  assert.match(roleText(person, { agent: 'creator-hax' }), /creator_work/)
  assert.ok(CREATOR_NATIVE_TOOLS.has('run_code'))
  assert.ok(CREATOR_NATIVE_TOOLS.has('read'))
  assert.equal(CREATOR_NATIVE_TOOLS.has('ask_user_question'), false, 'Creator Hax does not ask the person directly')
  assert.equal(CREATOR_NATIVE_TOOLS.has('present'), false)
})

test('the hj tools expose catalogue, route, jobs and work; Hax submits and Creator Hax builds one job through the router', () => {
  const place = box()
  const list = call('creator_catalogue', {}, place)
  assert.ok(list.tools.some((t) => t.name === 'creator_route'))
  assert.ok(list.tools.some((t) => t.name === 'creator_jobs'))
  assert.ok(list.tools.some((t) => t.name === 'creator_work'))
  assert.ok(list.tools.some((t) => t.name === 'creator_catalogue'))
  assert.ok(list.tools.some((t) => t.name === 'creator_guide'))
  assert.equal(list.result.isError, false)
  const catalogue = JSON.parse(list.result.content[0].text)
  assert.equal(catalogue.shapes.filter((s) => s.open).map((s) => s.id).join(','), 'rule,source,site,role,skill,tool')

  const routed = call('creator_route', JOB, place)
  assert.equal(routed.result.isError, false, routed.result.content[0].text)
  const job = JSON.parse(routed.result.content[0].text)
  assert.equal(job.status, 'requested')
  assert.equal(job.person, 'test')
  assert.equal(job.to, 'creator-hax')
  assert.equal(job.shape, 'rule')

  const listed = call('creator_jobs', {}, place)
  assert.equal(listed.result.isError, false)
  const jobs = JSON.parse(listed.result.content[0].text)
  assert.equal(jobs.count, 1)
  assert.equal(jobs.jobs[0].id, job.id)

  for (const [action, extra] of [['accept', {}], ['start', {}], ['finish', { result: { card: GOOD_CARD, tests: [{ name: 'A role waits for the person', ok: true }], revision: 'r1', rule: GOOD_RULE } }]]) {
    const worked = call('creator_work', { action, id: job.id, ...extra }, place)
    assert.equal(worked.result.isError, false, `${action}: ${worked.result.content[0].text}`)
  }
  const after = JSON.parse(call('creator_jobs', { id: job.id }, place).result.content[0].text)
  assert.equal(after.job.status, 'tested')
  assert.equal(after.job.result.card.change, GOOD_CARD.change)
  assert.equal(after.job.history.map((h) => h.to).join(','), 'requested,accepted,building,tested')
})


function approveCard(place, requestId) {
  const pending = readApprovals(place.person).requests.find((r) => r.id === requestId)
  assert.ok(pending, 'the approval request exists')
  const out = decideApproval(place.person, { id: pending.id, decision: 'allow', by: 'owner' })
  assert.equal(out.ok, true)
  const oldHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = place.home
  try {
    return { pending, out, applied: creatorActivateRule(place.person, 'test', { jobId: pending.payload.creator_job.job, approval: pending.payload, grantId: out.grant.grant_id }) }
  } finally {
    if (oldHome === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = oldHome
  }
}

function ruleJob(place, rule = GOOD_RULE, need = JOB.need) {
  const routed = call('creator_route', { ...JOB, need, shape: 'rule' }, place)
  assert.equal(routed.result.isError, false, routed.result.content[0].text)
  const job = JSON.parse(routed.result.content[0].text)
  for (const [action, extra] of [['accept', {}], ['start', {}], ['finish', { result: { card: GOOD_CARD, tests: [{ name: 'A message waits for the person', ok: true }], revision: 'r1', rule } }]]) {
    const worked = call('creator_work', { action, id: job.id, ...extra }, place)
    assert.equal(worked.result.isError, false, `${action}: ${worked.result.content[0].text}`)
  }
  return job
}

test('A4: Creator Hax checks and returns a rule; Hax presents the card; the host grant activates the rule only after the person says yes', () => {
  const place = box()
  const checked = JSON.parse(call('creator_rule_check', { rule: GOOD_RULE }, place).result.content[0].text)
  assert.equal(checked.ok, true)
  assert.equal(call('creator_rule_check', { rule: { ...GOOD_RULE, says: '', words: '' } }, place).result.isError, true)
  assert.equal(call('creator_rule_check', { rule: { ...GOOD_RULE, strength: 'maybe' } }, place).result.isError, true)

  const job = ruleJob(place)
  assert.equal(call('creator_rule_check', { rule: GOOD_RULE }, place).result.isError, false)
  const before = call('creator_present', { id: job.id }, place)
  assert.equal(before.result.isError, false, before.result.content[0].text)
  const presented = JSON.parse(before.result.content[0].text)
  assert.equal(presented.waiting, true)
  assert.equal(presented.card.change, GOOD_CARD.change)
  assert.equal(presented.job.status, 'awaiting_yes')
  const pending = readApprovals(place.person).requests.find((r) => r.id === presented.request_id)
  assert.equal(pending.type, 'standing_rule')
  assert.equal(pending.payload.creator_job.job, job.id)
  assert.equal(pending.payload.rule.says, GOOD_RULE.says)
  assert.match(pending.payload.sub, /recruiters before asking/)
  assert.equal(rulesList(place.person).in_force, 0, 'nothing is in force before the person says yes')

  const approved = approveCard(place, presented.request_id)
  assert.equal(approved.applied.rule.state, 'active')
  assert.equal(approved.applied.rule.says, GOOD_RULE.says)
  assert.equal(approved.applied.job.status, 'active')
  const rules = rulesList(place.person)
  assert.equal(rules.in_force, 1)
  assert.equal(rules.rules[0].agreed.words, 'Yes, add it')
  const after = JSON.parse(call('creator_jobs', { id: job.id }, place).result.content[0].text)
  assert.equal(after.job.status, 'active')
  assert.equal(after.job.grant.id, approved.out.grant.grant_id)
  assert.equal(readApprovals(place.person).grants.find((g) => g.grant_id === approved.out.grant.grant_id).state, 'spent')
})

test('A4: a declined card leaves no rule in force, and the job is declined', () => {
  const place = box()
  const job = ruleJob(place, { ...GOOD_RULE, says: 'Do not contact recruiters on Fridays.' })
  const presented = JSON.parse(call('creator_present', { id: job.id }, place).result.content[0].text)
  const declined = decideApproval(place.person, { id: presented.request_id, decision: 'decline', by: 'owner' })
  assert.equal(declined.ok, true)
  const oldHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = place.home
  try { creatorDeclineRule(place.person, 'test', { jobId: job.id, reason: 'No, not now' }) } finally {
    if (oldHome === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = oldHome
  }
  assert.equal(rulesList(place.person).in_force, 0)
  assert.equal(JSON.parse(call('creator_jobs', { id: job.id }, place).result.content[0].text).job.status, 'declined')
})

test('A4: Hax cannot approve or build; Creator Hax cannot submit or present', () => {
  const place = box()
  assert.equal(toolRefusal(place.person, { agent: 'hax', tool: 'creator_work', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(place.person, { agent: 'creator-hax', tool: 'creator_route', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(place.person, { agent: 'creator-hax', tool: 'creator_present', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(place.person, { agent: 'creator-hax', tool: 'rule_agree', args: {} })?.rule, 'role-creator')
  assert.equal(toolRefusal(place.person, { agent: 'hax', tool: 'creator_present', args: {} }), null)
})
