// Plan 039: the hiring case, the evidence auditor and blind critic records, readiness and the bin guards.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { buildCase, checkCase, readCase, caseReady, saveAudit, saveCritic, assertAgentBin, hardSkipReason, leadAdd, readAudit, readCritic } from '../lib/case.mjs'
import { runOp, planOp } from '../lib/ops.mjs'
import { readJob } from '../lib/jobteam.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const APP = '2026-12-19-cognizant-ai-engineer'
const ROLE = '2026-12-19-acme-analyst'
const NOW = new Date('2026-12-19T11:00:00Z')
const W = { by: 'agent', model: 'deepseek-flash', now: NOW }

function object(id, values, meta) {
  return { id, values, meta: meta ?? { default: { source: 'source/test', status: 'user_reported', usage: 'usable' } }, history: [] }
}

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-case-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, TEST_MODEL), JSON.stringify({
    schema: 'hax.model/3', revision: 18, themes: [], changes: [],
    objects: {
      'project/haxjobs': object('project/haxjobs', { name: 'HaxJobs', summary: 'Built a multi-agent job search app end to end' }),
      'experience/acme': object('experience/acme', { title: 'Analyst', employer: 'Acme' }),
      'skill/visa': object('skill/visa', { right_to_work: 'Time-limited to October 2028' }, { default: { source: 'source/test', status: 'user_reported', usage: 'qualify_if_used', usage_note: 'state the end date' } }),
    },
  }))
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    { ts: '2026-12-19T10:00:00Z', event: 'role/scored', app_id: ROLE, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Acme', role: 'Analyst', url: 'https://x.test/acme', first_seen_at: '2026-12-19', verdict: 'MAYBE', score: 45 },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n')
  return root
}

function fullCase(extra = {}) {
  return {
    employer: 'Cognizant', role: 'AI Engineer - London', source: 'https://www.cognizant.com/careers', tier: 'full', decision: 'pursue',
    lead: { channel: 'linkedin', sender: 'Sonia S', organisation: 'Cognizant', received_at: '2026-12-19T10:00:00Z' },
    needs: [{ id: 'n1', need: 'Build AI prototypes and MVPs', source: 'Sonia message' }],
    evidence: [{ need_id: 'n1', claim: 'Built HaxJobs, a multi-agent job search app, end to end', cites: ['project/haxjobs.summary'] }],
    gaps: [{ need_id: 'n1', gap: 'No consulting client delivery shown', handling: 'Name the gap honestly in the reply' }],
    questions: [{ question: 'Are you open to a permanent London role?', why: 'Sonia asks before sharing a CV' }],
    sources: [{ url: 'https://www.cognizant.com/about', title: 'About Cognizant', read_at: '2026-12-19', quote: 'Professional services and AI' }],
    positioning: 'A builder who ships AI agents from idea to deployed product.',
    narrative: 'I build working AI systems end to end; HaxJobs is one I use every day.',
    objections: [{ objection: 'No consulting experience', response: 'I have delivered directly to users and can learn a client context quickly.', cites: ['project/haxjobs.name'] }],
    draft: { reply: 'Thanks Sonia. I am interested in the AI Engineer role in London and would like to see the job description and job ID.' },
    next_step: 'Ask the owner whether to send the reply; nothing is sent.',
    ...extra,
  }
}

test('039 case: a full case builds, checks and writes JSON and markdown; an invented cite is refused', () => {
  const root = campaign()
  const built = buildCase(root, APP, fullCase(), { ...W, model: 'deepseek-flash' })
  assert.equal(built.wrote, true)
  assert.match(built.files[0], /hiring-case\.json$/)
  assert.match(readFileSync(built.files[1], 'utf8'), /Positioning/)
  assert.equal(readCase(root, APP).sha, built.case_sha)
  assert.equal(checkCase(root, APP).ok, true)
  const bank = JSON.parse(readFileSync(join(root, 'campaign', 'knowledge', 'proof-bank.json'), 'utf8'))
  assert.equal(bank.schema, 'hax.proof-bank/1')
  assert.equal(bank.cards[0].cites[0], 'project/haxjobs.summary')
  const company = JSON.parse(readFileSync(join(root, 'campaign', 'knowledge', 'companies', 'cognizant.json'), 'utf8'))
  assert.equal(company.sources[0].url, 'https://www.cognizant.com/about')
  const objections = JSON.parse(readFileSync(join(root, 'campaign', 'knowledge', 'objections.json'), 'utf8'))
  assert.equal(objections.objections[0].objection, 'No consulting experience')

  const bad = fullCase({ evidence: [{ need_id: 'n1', claim: 'Led a team of 50 engineers', cites: ['experience/ghost.metric'] }] })
  assert.throws(() => buildCase(root, APP + '-bad', bad, { ...W, model: 'deepseek-flash' }), /not a usable applicant model value/)

  const qualified = fullCase({ evidence: [{ need_id: 'n1', claim: 'I can work in the UK until October 2028', cites: ['skill/visa.right_to_work'] }] })
  assert.throws(() => buildCase(root, APP + '-q1', qualified, { ...W, model: 'deepseek-flash' }), /needs its qualifier/)
  assert.equal(buildCase(root, APP + '-q2', { ...qualified, evidence: [{ need_id: 'n1', claim: 'I can work in the UK until October 2028', cites: ['skill/visa.right_to_work'], qualifier: 'time-limited to October 2028' }] }, { ...W, model: 'deepseek-flash' }).wrote, true)

  const aliased = buildCase(root, APP + '-alias', { employer: 'Alias Co', role: 'Analyst', tier: 'quick', decision: 'pursue', needs: [{ id: 'n1', text: 'Spreadsheets' }], evidence: [{ need: 'n1', text: 'Analyst at Acme', cite: ['experience/acme.title'] }], positioning: 'Practical analyst', next_step: 'Ask the owner' }, { ...W, model: 'deepseek-flash' })
  assert.equal(aliased.case.needs[0].need, 'Spreadsheets')
  assert.equal(aliased.case.evidence[0].cites[0], 'experience/acme.title')

  assert.throws(() => buildCase(root, APP + '-nosrc', fullCase({ sources: [] }), { ...W, model: 'deepseek-flash' }), /needs at least one dated source/)
  assert.throws(() => buildCase(root, APP + '-neg', fullCase({ decision: 'set_aside', negative_reason: '' }), { ...W, model: 'deepseek-flash' }), /needs a negative_reason/)
})

test('039 case: ready needs a full case, a current auditor pass and a current blind critic advance', () => {
  const root = campaign()
  buildCase(root, APP, fullCase(), { ...W, model: 'deepseek-flash' })
  assert.equal(caseReady(root, APP).state, 'needs_audit')
  assert.throws(() => saveAudit(root, APP, { verdict: 'fail', issues: [], model: 'deepseek-flash' }), /at least one issue/)
  saveAudit(root, APP, { verdict: 'fail', issues: ['the reply overclaims client delivery'], model: 'deepseek-flash' }, {})
  assert.equal(caseReady(root, APP).state, 'audit_failed')
  saveAudit(root, APP, { verdict: 'pass', issues: [], model: 'deepseek-flash' })
  assert.equal(caseReady(root, APP).state, 'needs_critic')
  assert.throws(() => saveCritic(root, APP, { advance: true, probability: 1.5, model: 'deepseek-flash' }), /between 0 and 1/)
  saveCritic(root, APP, { advance: false, probability: 0.3, reasons_against: ['no consulting evidence'], improvements: ['make the first line concrete'], model: 'deepseek-flash' })
  assert.equal(caseReady(root, APP).state, 'critic_reject')
  saveCritic(root, APP, { advance: true, probability: 0.62, reasons_for: ['builder who ships'], improvements: ['shorten the reply'], model: 'deepseek-flash' })
  const ready = caseReady(root, APP)
  assert.equal(ready.ready, true)
  assert.equal(ready.state, 'ready')

  // A changed case makes both records stale, so an old pass cannot license the new text.
  buildCase(root, APP, fullCase({ positioning: 'A different positioning line.' }), { ...W, model: 'deepseek-flash' })
  const stale = caseReady(root, APP)
  assert.equal(stale.ready, false)
  assert.equal(stale.state, 'needs_audit')
  assert.equal(stale.audit.stale, true)
  assert.equal(readAudit(root, APP).verdict, 'pass', 'the old record stays in the file but is stale')
  assert.equal(readCritic(root, APP).advance, true)

  // A quick case is never ready to send; it is the cheap look before more work.
  const quickApp = APP + '-quick'
  buildCase(root, quickApp, { employer: 'Small Co', role: 'Analyst', tier: 'quick', needs: [{ id: 'n1', need: 'Spreadsheets' }], evidence: [{ need_id: 'n1', claim: 'Analyst at Acme', cites: ['experience/acme.title'] }], positioning: 'Practical analyst', next_step: 'Ask the owner' }, { ...W, model: 'deepseek-flash' })
  saveAudit(root, quickApp, { verdict: 'pass', issues: [], model: 'deepseek-flash' })
  saveCritic(root, quickApp, { advance: true, probability: 0.5, model: 'deepseek-flash' })
  assert.equal(caseReady(root, quickApp).state, 'needs_full_case')
})

test('039 case: an agent cannot bin a role without a completed set-aside case and current auditor pass; hard gates and the owner stay fast', () => {
  const root = campaign()
  assert.throws(() => runOp(root, 'job_aside', { app_id: ROLE, reason: 'not a fit for me' }, W), /named negative reason|no hiring case/)
  assert.throws(() => runOp(root, 'not_for_me', { app_id: ROLE }, W), /without a named negative reason/)

  // A completed set-aside case with a passing auditor allows the agent's named bin.
  const aside = {
    employer: 'Acme', role: 'Analyst', tier: 'quick', decision: 'set_aside', negative_reason: 'requires a driving licence the person does not hold',
    needs: [{ id: 'n1', need: 'Driving licence' }], evidence: [{ need_id: 'n1', claim: 'No driving licence in the model', gap: 'licence not held' }],
    gaps: [{ need_id: 'n1', gap: 'licence not held', handling: 'named negative reason' }], positioning: 'Not pursued', next_step: 'Nothing; the owner may override.',
  }
  buildCase(root, ROLE, aside, { ...W, model: 'deepseek-flash' })
  assert.throws(() => runOp(root, 'job_aside', { app_id: ROLE, reason: 'no driving licence' }, W), /auditor record is missing/)
  saveAudit(root, ROLE, { verdict: 'pass', issues: [], model: 'deepseek-flash' })
  const binned = runOp(root, 'job_aside', { app_id: ROLE, reason: 'requires a driving licence the person does not hold' }, W)
  assert.equal(binned.wrote, true)
  assert.deepEqual(binned.held, [ROLE])

  // Owner's own press is never blocked.
  const root2 = campaign()
  const own = runOp(root2, 'job_aside', { app_id: ROLE }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(own.wrote, true)

  // A hard gate is a fast named skip with no case.
  const root3 = campaign()
  mkdirSync(join(root3, 'campaign', 'applications', ROLE, 'assess'), { recursive: true })
  writeFileSync(join(root3, 'campaign', 'applications', ROLE, 'assess', 'gates.json'), JSON.stringify({ data: { verdict: 'fail', stopped_at: 'right_to_work', gates: [{ gate: 'right_to_work', result: 'fail', detail: 'requires permanent right to work' }] } }))
  assert.match(hardSkipReason(root3, ROLE), /hard gate right_to_work/)
  const fast = runOp(root3, 'job_aside', { app_id: ROLE, reason: 'right to work gate: requires permanent right to work' }, W)
  assert.equal(fast.wrote, true)
  assert.deepEqual(fast.held, [ROLE])
})

test('039 lead: a recruiter lead is recorded in the job ledger with its message, and lead_ready gives Hax the case brief', () => {
  const root = campaign()
  const lead = leadAdd(root, APP, {
    company: 'Cognizant', role: 'AI Engineer - London', url: 'https://www.cognizant.com/careers',
    lead: { channel: 'linkedin', sender: 'Sonia S', organisation: 'Cognizant', received_at: '2026-12-19T10:00:00Z', message_ref: 'linkedin-sonia' },
    source_text: 'Job Opportunity - AI Engineer - London. Are you open to a change at the moment?',
  }, { ...W, model: 'deepseek-flash' })
  assert.equal(lead.wrote, true)
  assert.equal(readJob(root, APP).lead.sender, 'Sonia S')
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'lead.md'), 'utf8'), /Job Opportunity/)
  const plan = planOp(root, 'lead_ready', { app_id: APP }, { now: NOW })
  assert.equal(plan.kind, 'task')
  assert.throws(() => planOp(root, 'job_get_ready', { app_id: APP }, { now: NOW }), /not ready:.*no hiring case/)
  assert.throws(() => planOp(root, 'job_apply', { app_id: APP }, { now: NOW }), /not ready:.*no hiring case/)
  assert.match(plan.prompt, /Get the lead AI Engineer - London at Cognizant/)
  assert.match(plan.prompt, /hj case build/)
  assert.match(plan.prompt, /fresh evidence auditor/)
  assert.match(plan.prompt.replace(/\s+/g, ' '), /Nothing is sent/)
  assert.match(plan.prompt, /ask_user_question/)
  assert.match(plan.prompt, /never reaches Needs you|never reaches you/i)
  assert.equal(existsSync(join(root, 'campaign', 'applications', APP, 'hiring-case.json')), false, 'the brief writes nothing')
  const aside = runOp(root, 'job_aside', { app_id: APP, reason: 'owner: not now' }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(aside.wrote, true)
  assert.deepEqual(aside.held, [APP])
})

test('039 CLI: case build, show, ready and audit brief work through hj', () => {
  const root = campaign()
  const file = join(root, 'case-input.json')
  writeFileSync(file, JSON.stringify(fullCase()))
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [HJ, ...args, '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, HJ_ROOT: root } }))
  const built = run('case', 'build', APP, '--file', file, '--model', 'deepseek-flash')
  assert.equal(built.wrote, true)
  const shown = run('case', 'show', APP)
  assert.equal(shown.case.employer, 'Cognizant')
  const ready = run('case', 'ready', APP)
  assert.equal(ready.ready, false)
  assert.equal(ready.state, 'needs_audit')
  const brief = run('case', 'audit', APP)
  assert.match(brief.brief, /Audit|auditor/)
})


test('039 hold: a direct hold set by an agent needs owner direction; the case-guarded job_aside is the default', () => {
  const root = campaign()
  const run = (...args) => execFileSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, HJ_ROOT: root }, stdio: 'pipe' })
  assert.throws(() => run('hold', 'set', ROLE, '--reason', 'not a fit', '--by', 'agent', '--model', 'deepseek-flash'), /needs --owner-directed/)
  const owned = run('hold', 'set', ROLE, '--reason', 'owner: keep this one aside', '--by', 'agent', '--model', 'deepseek-flash', '--owner-directed')
  assert.match(owned, /binned 1/)
})
