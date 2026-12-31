// Plan 034 S1: a sent career job opens a way in, with its track agent, shown in the wayin read; hands-on, operator,
// rule 29 and binned roles stay out. Temporary folders only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson, writeAutomation, OWNER_AUTOMATION } from './helpers.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { openWayIn, binWayIn, restoreWayIn, readWayIns, showWayIn, planWayIn, advanceContact, careerSentJob, trackForRole, wayInBrief, rule29Role, wayInFile } from '../lib/wayin.mjs'
import { addContact, researchContact, reachContact, stageContact } from '../lib/contact.mjs'
import { runOp, planOp } from '../lib/ops.mjs'
import { foryou } from '../lib/foryou.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const NOW = new Date('2026-12-15T10:00:00Z')
const line = (event, app_id, extra = {}) => JSON.stringify({
  ts: '2026-11-20T10:00:00Z', event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...extra,
})

function rootWith(lines = [], tracks = []) {
  const root = mkdtempSync(join(tmpdir(), 'hj-wayin-'))
  made.push(root)
  const m = writePerson(root)
  writeAutomation(root)
  writeFileSync(join(root, m.paths.timeline), lines.join('\n') + (lines.length ? '\n' : ''))
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'surfaces', 'policy.json'), JSON.stringify({ retired_emails: [], never_reintroduce: [] }))
  if (tracks.length) {
    mkdirSync(join(root, 'model', 'track'), { recursive: true })
    for (const t of tracks) writeFileSync(join(root, 'model', 'track', `${t.id}.json`), JSON.stringify({ id: `track/${t.id}`, values: t.values, meta: {}, history: [] }, null, 2))
  }
  addPeoplePlan(root, tracks)
  return root
}

const scored = (app, company, role, extra = {}) => line('role/scored', app, { company, role, url: 'https://x.test/' + app, first_seen_at: '2026-11-20', verdict: 'APPLY', score: 70, ...extra })
const sent = (app, extra = {}) => line('application/submitted', app, { submitted_at: '2026-11-20', treatment: 'T1', source: 'x.test', first_seen_at: '2026-11-20', ...extra })

const DATA_TRACK = { id: 'example-analysis', values: { name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-example-analysis', order: 1 } }
const AI_TRACK = { id: 'ai-operations', values: { name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], state: 'active', agent: 'hax-track-ai-operations', order: 2 } }

/** Plan 058: people work opens only for an agreed strategy that names people. */
function addPeoplePlan(root, tracks) {
  const names = tracks.map((t) => t.values?.name ?? t.name).filter(Boolean)
  if (!names.length) return
  const draft = {
    id: 'people-plan', title: 'Meet the people behind the job', goal: 'Get a conversation with someone who hires', tracks: names,
    why: { kind: 'research', says: 'People hire people.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/people', date: '2026-12-01', claim: 'People hire people.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'People', steps: [{ id: 'find-people', label: 'Find the people behind the job', actor: 'agent', ability: 'people', starts: { on: 'agreed' } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
  addStrategy(root, draft, { now: NOW, by: 'hax', model: 'deepseek-flash' })
  agreeStrategy(root, draft.id, { now: NOW, by: 'person', model: null, words: 'Yes.' })
}

test('034 S1: a sent career job opens a way in with its track agent and next step; other roles stay out', () => {
  const career = '2026-11-20-acme-data-engineer'
  const hands = '2026-11-20-exampleco15-cleaning-operative'
  const rule29 = '2026-11-20-example-ai-ai-data-collector'
  const notSent = '2026-11-20-beta-analyst'
  const binned = '2026-11-20-gamma-engineer'
  const root = rootWith([
    scored(career, 'Acme', 'Data Engineer', { class: 'career' }),
    sent(career),
    scored(hands, 'Exampleco15', 'Cleaning Operative', { class: 'hands-on', profile: 'cleaning' }),
    sent(hands),
    scored(rule29, 'Example AI', 'AI Data Collector', { class: 'career', profile: 'llm-applications' }),
    sent(rule29),
    scored(notSent, 'Beta', 'Analyst', { class: 'career', profile: 'analysis' }),
    scored(binned, 'Gamma', 'Software Engineer', { class: 'career' }),
    sent(binned),
    line('hold/set', binned, { reason: 'not this one' }),
  ], [DATA_TRACK, AI_TRACK])

  assert.equal(rule29Role({ role: 'AI Data Collector', config: OWNER_AUTOMATION.rule29 }), true)
  assert.equal(rule29Role({ role: 'Data Engineer', config: OWNER_AUTOMATION.rule29 }), false)
  const read = readWayIns(root, { now: NOW })
  assert.deepEqual(read.ways.map((w) => w.app_id), [career])
  const way = read.ways[0]
  assert.equal(way.company, 'Acme')
  assert.equal(way.role, 'Data Engineer')
  assert.equal(way.state, 'open')
  assert.deepEqual(way.track, { id: 'example-analysis', name: 'Data and analysis', agent: 'hax-track-example-analysis' })
  assert.equal(way.agent, 'hax-track-example-analysis')
  assert.equal(way.next.action, 'Find the people behind the job')
  assert.equal(way.due, '2026-11-23')
  assert.equal(way.overdue, true)
  assert.deepEqual(way.people, [])
  assert.deepEqual(read.counts, { open: 1, binned: 0, overdue: 1 })

  // A hands-on role profile is excluded too, even with no class on the line.
  const fake = { out_of_scope: [], profiles: [{ id: 'cleaning', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaning Operative'], signals: [], strong_signals: [] }, { id: 'analysis', name: 'Analysis', kind: 'office', covers: ['Data Engineer'], signals: [], strong_signals: [] }] }
  assert.equal(careerSentJob(root, hands, { now: NOW, profiles: fake }), null)
  assert.equal(careerSentJob(root, career, { now: NOW, profiles: fake })?.company, 'Acme')
  assert.equal(careerSentJob(root, notSent, { now: NOW, profiles: null }), null)
  assert.equal(careerSentJob(root, binned, { now: NOW, profiles: null }), null)
})

test('034 S1: the job track matches by id, profile, branch phrase or shared words, and none means Hax', () => {
  const tracks = [
    { id: 'example-analysis', name: 'Data and analysis', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-example-analysis' },
    { id: 'ai-operations', name: 'AI operations', branches: ['AI operations', 'Agent operations'], state: 'active', agent: 'hax-track-ai-operations' },
    { id: 'old', name: 'Old track', branches: ['Data engineer'], removed: true },
  ]
  assert.equal(trackForRole(tracks, { role: 'Data Engineer' })?.id, 'example-analysis')
  assert.equal(trackForRole(tracks, { role: 'Associate Backend Engineer' }), null)
  assert.equal(trackForRole(tracks, { track: 'track/example-analysis', role: 'Anything' })?.id, 'example-analysis')
  const fakeProfiles = { out_of_scope: [], profiles: [{ id: 'llm-applications', name: 'AI and agent engineering', kind: 'office', covers: ['Applied AI Engineer'], signals: [], strong_signals: [] }] }
  assert.equal(trackForRole(tracks, { profile: 'llm-applications', role: 'Applied AI Engineer', profiles: fakeProfiles })?.id, 'ai-operations')
})

test('058: a career job with no agreed people plan opens no way in, and an old plan does not open one', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)])
  assert.equal(careerSentJob(root, app, { now: NOW, profiles: null }), null)
  assert.equal(openWayIn(root, app, { now: NOW }), null)
  assert.deepEqual(readWayIns(root, { now: NOW }).ways, [])
})

test('034 S1: opening writes one record, bin and restore change the read, and a dry run writes nothing', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const opened = openWayIn(root, app, { now: NOW, by: 'agent' })
  assert.equal(opened.state, 'open')
  assert.ok(readFileSync(wayInFile(root, app), 'utf8').includes('hax.wayin/1'))
  assert.equal(openWayIn(root, app, { now: NOW }).opened_on, opened.opened_on, 'idempotent')
  assert.equal(binWayIn(root, app, { reason: 'not now', by: 'owner', now: NOW, dryRun: true }).state, 'binned')
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'open', 'a dry run writes nothing')
  assert.throws(() => binWayIn(root, app, { reason: ' ', by: 'owner', now: NOW }), /reason is required/)
  const binned = binWayIn(root, app, { reason: 'not now', by: 'owner', now: NOW })
  assert.equal(binned.state, 'binned')
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'binned')
  assert.equal(readWayIns(root, { now: NOW, includeBinned: false }).ways.length, 0)
  assert.equal(restoreWayIn(root, app, { by: 'owner', now: NOW }).state, 'open')
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'open')
})

test('034 S1: a sent job opens its way in through the job_sent operation and the CLI reads it', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([
    scored(app, 'Acme', 'Data Engineer', { class: 'career' }),
    line('application/staged', app, { company: 'Acme', role: 'Data Engineer', url: 'https://x.test/' + app, cv_variant: 'analysis', claim_states_used: ['user_reported'], profile: 'analysis', pack_sha: 'p1' }),
  ], [DATA_TRACK])
  const out = runOp(root, 'job_sent', { app_id: app }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(out.wrote, true)
  assert.equal(out.way.app_id, app)
  assert.equal(out.way.track.id, 'example-analysis')
  assert.equal(out.way.next.action, 'Find the people behind the job')
  assert.ok(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.some((e) => e.event === 'application/submitted' && e.app_id === app))
  assert.ok(readFileSync(wayInFile(root, app), 'utf8').includes('"opened"'))
  const cli = (args) => JSON.parse(execFileSync(process.execPath, [HJ, 'way', ...args, '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, HJ_ROOT: root } }))
  const shown = cli(['show'])
  assert.equal(shown.ways.length, 1)
  assert.equal(shown.ways[0].app_id, app)
  assert.equal(cli(['show', app]).way.company, 'Acme')
  const brief = wayInBrief(shown.ways[0], { rows: [{ id: 'messages', label: 'Message employers and agencies', value: 'ask' }] })
  assert.match(brief, /You are the Data and analysis agent/)
  assert.match(brief, /hj way show 2026-11-20-acme-data-engineer/)
  assert.match(brief, /hj contact route/)
  assert.match(brief, /site-linkedin-people/)
  assert.match(brief, /--app 2026-11-20-acme-data-engineer/)
  assert.match(brief, /Message employers and agencies: Ask first/)
  assert.ok(!brief.includes('\u2014'))
})

test('034 S2: people recorded for the job and their research come back on the way in; way_start is a task for the track agent', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const added = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  researchContact(root, added.id, { what: 'Wrote about evaluation sets for agents.', url: 'https://example.test/post', on: '2026-12-14', by: 'agent', model: 'deepseek-flash', now: NOW })
  reachContact(root, added.id, { email: 'sam@acme.example', emailSource: 'https://acme.example/team', emailGuessed: true, linkedin: 'https://www.linkedin.com/in/sam-example', github: 'https://github.com/sam', best: 'linkedin_request', why: 'Active on LinkedIn.', now: NOW })
  const way = showWayIn(root, app, { now: NOW })
  assert.equal(way.people.length, 1)
  assert.equal(way.people[0].name, 'Sam Example')
  assert.equal(way.people[0].research[0].what, 'Wrote about evaluation sets for agents.')
  assert.equal(way.people[0].reach.email.address, 'sam@acme.example')
  assert.equal(way.people[0].reach.email.guessed, true)
  assert.equal(way.people[0].reach.socials.linkedin, 'https://www.linkedin.com/in/sam-example')
  assert.equal(way.people[0].reach.socials.github, 'https://github.com/sam')
  assert.equal(way.people[0].reach.best_label, 'Connection request')
  assert.deepEqual(way.person_ids, [added.id])
  assert.equal(way.next.action, 'Choose who goes first', 'people found and no plan: the next step is choosing who goes first')
  const p = planOp(root, 'way_start', { app_id: app }, { now: NOW })
  assert.equal(p.kind, 'task')
  assert.equal(p.title, 'Way in: Acme, Data Engineer')
  assert.equal(p.way.app_id, app)
  assert.match(p.prompt, /hj contact research/)
  assert.match(p.prompt, /hj way plan/)
  assert.match(p.prompt, /connection_request\|message\|email\|event/)
  const r = runOp(root, 'way_start', { app_id: app }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(r.wrote, false)
  assert.equal(r.prompt, p.prompt)
  assert.ok(!r.prompt.includes('\u2014'))
  const change = planOp(root, 'way_change', { app_id: app }, { now: NOW })
  assert.equal(change.kind, 'task')
  assert.match(change.prompt, /way_plan/)
  assert.match(change.prompt, /who should go first/)
})

test('034 correction: a job packed (staged) opens its people work before it is sent', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([
    scored(app, 'Acme', 'Data Engineer', { class: 'career' }),
    line('application/staged', app, { company: 'Acme', role: 'Data Engineer', url: 'https://x.test/' + app, cv_variant: 'analysis', claim_states_used: ['user_reported'], profile: 'analysis', pack_sha: 'p1' }),
  ], [DATA_TRACK])
  const read = readWayIns(root, { now: NOW })
  assert.deepEqual(read.ways.map((w) => w.app_id), [app])
  assert.equal(read.ways[0].state, 'open')
  assert.equal(read.ways[0].track.id, 'example-analysis')
  assert.equal(read.ways[0].next.action, 'Find the people behind the job')
  assert.equal(read.ways[0].opened_on, '2026-11-20')
  assert.equal(careerSentJob(root, app, { now: NOW })?.submitted_on, null)
})

test('034 S3: way plan records who first, the channel, the linted opener and its reason, and the next step due day', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const sam = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  const good = 'Hi Sam, your post on review agents stuck with me, especially how your team tests them against real tickets. I build AI systems that run real operations and I am looking at data engineering roles. Could I ask how you measure an agent\'s answers?'
  // A generic opener and a how-found opener are refused before anything is written.
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: 'Hi Sam, I came across your profile and would love to connect. We are hiring.', why: 'leads the team', now: NOW }), /did not lint.*generic opener/s)
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: 'Hi Sam, I was going through my connections and saw your work.', why: 'leads the team', now: NOW }), /did not lint.*how they were found/s)
  assert.equal(showWayIn(root, app, { now: NOW }).plan, null, 'a refused plan writes nothing')
  // The rest of the plan is checked too.
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'message', opener: good, why: 'x', now: NOW }), /not connected/)
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'fax', opener: good, why: 'x', now: NOW }), /channel must be one of/)
  assert.throws(() => planWayIn(root, app, { first: 'nobody', channel: 'connection_request', opener: good, why: 'x', now: NOW }), /no contact/)
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: good, why: ' ', now: NOW }), /why is required/)
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: good, why: 'x', due: 'tomorrow', now: NOW }), /due must be YYYY-MM-DD/)
  const out = planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: `Hi Sam, your post on review agents stuck with me, especially how your team tests them against real tickets.\n\nCould I ask how you measure an agent's answers?`, why: 'Sam leads the team the job sits in and wrote about review agents.', due: '2026-12-17', by: 'agent', now: NOW })
  assert.equal(out.plan.first_contact, sam.id)
  assert.equal(out.plan.channel, 'connection_request')
  assert.equal(out.plan.next.action, 'Send the connection request to Sam Example')
  assert.equal(out.plan.next.due, '2026-12-17')
  assert.equal(out.plan.next.owner, false)
  assert.equal(out.plan.lint.ok, true)
  assert.doesNotMatch(out.plan.opener, /<!--/)
  const way = showWayIn(root, app, { now: NOW })
  assert.equal(way.plan.opener, out.plan.opener)
  assert.equal(way.plan.why, 'Sam leads the team the job sits in and wrote about review agents.')
  assert.equal(way.plan.first_contact, sam.id)
  assert.equal(way.due, '2026-12-17')
  assert.deepEqual(way.history.map((h) => h.what), ['opened', 'planned'])
  // Hax or the owner can change the plan; an email waits for the owner and is recorded as plan changed.
  const changed = planWayIn(root, app, { first: sam.id, channel: 'email', opener: good, why: 'Email is public and the team is small.', due: '2026-12-18', by: 'owner', now: NOW })
  assert.equal(changed.plan.channel, 'email')
  assert.equal(changed.plan.next.owner, true)
  assert.equal(changed.plan.next.actor, 'owner')
  assert.equal(changed.plan.next.action, 'Send the email to Sam Example')
  assert.deepEqual(showWayIn(root, app, { now: NOW }).history.map((h) => h.what), ['opened', 'planned', 'plan changed'])
  const openerFile = join(root, 'opener.txt')
  writeFileSync(openerFile, `${good}\n`)
  const cli = (args) => JSON.parse(execFileSync(process.execPath, [HJ, 'way', ...args, '--json'], { cwd: root, encoding: 'utf8', env: { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: '' } }))
  const cliPlan = cli(['plan', app, '--first', sam.id, '--channel', 'email', '--opener-file', openerFile, '--why', 'Email is public.', '--due', '2026-12-19', '--model', 'deepseek-flash'])
  assert.equal(cliPlan.plan.channel, 'email')
  assert.equal(cliPlan.plan.next.due, '2026-12-19')
  // A connected person can be planned a message; a closed bin refuses planning.
  const connected = addContact(root, { name: 'Jo Connector', role: 'Recruiter', company: 'Acme', kind: 'in_house_recruiter', foundVia: 'my_connection', reason: 'connected on LinkedIn', connected: true, apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  const msg = planWayIn(root, app, { first: connected.id, channel: 'message', opener: 'Hi Jo, I saw your team is building data agents. I build AI systems that run real operations and am looking at data engineering roles. Are you the right person to ask about the data team?', why: 'Jo recruits for the data team and is a connection.', now: NOW })
  assert.equal(msg.plan.next.action, 'Send the message to Jo Connector')
  binWayIn(root, app, { reason: 'not now', by: 'owner', now: NOW })
  assert.throws(() => planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: good, why: 'x', now: NOW }), /in the bin/)
})

test('034 S4: a reply moves the company to Talking and says so in For you and the way read; overdue owner steps become needs', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const sam = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  const good = 'Hi Sam, your post on review agents stuck with me, especially how your team tests them against real tickets. I could ask how you measure an agent\'s answers?'
  planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: good, why: 'Sam leads the team.', due: '2026-12-16', now: NOW })
  // Move the contact through request, acceptance, message, follow-up and reply.
  advanceContact(root, sam.id, 'requested', { by: 'agent', model: 'deepseek-flash', now: NOW, note: true })
  assert.equal(showWayIn(root, app, { now: NOW }).plan.next.action, 'Wait for Sam Example to accept')
  advanceContact(root, sam.id, 'connected', { by: 'agent', model: 'deepseek-flash', now: NOW })
  assert.equal(showWayIn(root, app, { now: NOW }).plan.next.action, 'Send the first message to Sam Example')
  advanceContact(root, sam.id, 'messaged', { by: 'agent', model: 'deepseek-flash', now: NOW })
  assert.match(showWayIn(root, app, { now: NOW }).plan.next.action, /follow up once/i)
  const replied = advanceContact(root, sam.id, 'replied', { by: 'agent', model: 'deepseek-flash', now: new Date('2026-12-16T09:00:00Z') })
  assert.equal(replied.stage, 'replied')
  assert.equal(replied.way_progress.length, 1)
  const way = showWayIn(root, app, { now: NOW })
  assert.equal(way.talking, true)
  assert.deepEqual(way.talking_names, ['Sam Example'])
  assert.equal(way.plan.next.action, 'Answer Sam Example')
  assert.equal(way.plan.next.due, '2026-12-16')
  assert.ok(way.history.some((h) => h.what === 'contact replied'))
  const fy = foryou(root, { now: NOW })
  assert.ok(fy.updates.some((u) => /Talking to Sam Example at Acme after their reply\./.test(u.text)))
  // An overdue owner step (email) is a For you need, with its opener reason, and it can be put away.
  const emailWay = '2026-11-20-beta-data-engineer'
  const root2 = rootWith([
    scored(emailWay, 'Beta', 'Data Engineer', { class: 'career' }), sent(emailWay),
  ], [DATA_TRACK])
  const sam2 = addContact(root2, { name: 'Dee Example', role: 'Hiring Manager', company: 'Beta', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the team', apps: [emailWay], by: 'agent', model: 'deepseek-flash', now: NOW })
  planWayIn(root2, emailWay, { first: sam2.id, channel: 'email', opener: 'Hi Dee Example, your team builds data agents and I write about evaluation. Could I ask how you test them?', why: 'Dee leads the team and is public to email.', due: '2026-12-14', now: NOW })
  const read2 = readWayIns(root2, { now: NOW })
  assert.deepEqual(read2.due.map((x) => [x.app_id, x.actor, x.due]), [[emailWay, 'owner', '2026-12-14']])
  const fy2 = foryou(root2, { now: NOW })
  const need = fy2.needs.find((n) => n.id.startsWith(`wayin:${emailWay}:`))
  assert.ok(need, 'the overdue email step is a For you need')
  assert.equal(need.app_id, emailWay)
  assert.equal(need.title, 'Send the email to Dee Example')
  assert.equal(need.urgent, true)
  assert.equal(need.say, 'Send the email to Dee Example. The opener is ready on the job page.')
  assert.equal(need.more, 'Dee leads the team and is public to email.')
  assert.deepEqual(need.answers.map((a) => a.label), ["I've done it"], '047: a thing only the person can do always has a way to say so')
  assert.deepEqual(need.go, { place: 'job', app_id: emailWay })
  runOp(root2, 'need_put_away', { id: need.id }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(foryou(root2, { now: NOW }).needs.find((n) => n.id.startsWith(`wayin:${emailWay}:`)).put_away, true)
})

test('034 S5: the job people ops: talked, replied, who goes first, bin and bring back, ask Hax', () => {
  const app = '2026-11-20-acme-data-engineer'
  const root = rootWith([scored(app, 'Acme', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const sam = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  const jo = addContact(root, { name: 'Jo Connector', role: 'Recruiter', company: 'Acme', kind: 'in_house_recruiter', foundVia: 'my_connection', reason: 'connected on LinkedIn', connected: true, apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  const openerSam = 'Hi Sam Example, your post on review agents stuck with me. Could I ask how you measure an agent\'s answers?'
  planWayIn(root, app, { first: sam.id, channel: 'connection_request', opener: openerSam, why: 'Sam leads the team.', due: '2026-12-17', now: NOW })
  const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
  // Change who goes first: the channel adapts to a connection and the opener that named Sam is cleared.
  const first = runOp(root, 'way_first', { app_id: app, contact_id: jo.id }, W)
  assert.match(first.said, /Jo Connector goes first now/)
  assert.equal(first.plan.first_contact, jo.id)
  assert.equal(first.plan.channel, 'message')
  assert.equal(first.plan.opener, '')
  assert.equal(first.plan.next.action, 'Write the opener for Jo Connector')
  assert.throws(() => runOp(root, 'way_first', { app_id: app, contact_id: jo.id }, W), /already goes first/)
  // Planning again, then the owner logs a talk and a reply: logged by the owner, the company is Talking and For you says so.
  const openerJo = 'Hi Jo Connector, I saw your team is building data agents. Could I ask who owns the data engineer role?'
  planWayIn(root, app, { first: jo.id, channel: 'message', opener: openerJo, why: 'Jo recruits for data and is a connection.', due: '2026-12-17', now: NOW })
  const talked = runOp(root, 'way_talked', { app_id: app, contact_id: sam.id }, W)
  assert.match(talked.said, /talked to Sam Example/)
  let way = showWayIn(root, app, { now: NOW })
  assert.equal(way.people.find((p) => p.id === sam.id).stage, 'replied')
  let lines = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.filter((e) => e.contact_id === sam.id && e.event === 'response/received')
  assert.equal(lines.length, 1)
  assert.equal(lines[0].by, 'owner')
  assert.equal(lines[0].model, 'owner')
  assert.throws(() => runOp(root, 'way_talked', { app_id: app, contact_id: sam.id }, W), /already talking/)
  const replied = runOp(root, 'way_replied', { app_id: app, contact_id: jo.id }, W)
  assert.match(replied.said, /Jo Connector replied/)
  way = showWayIn(root, app, { now: NOW })
  assert.equal(way.talking, true)
  assert.ok(foryou(root, { now: NOW }).updates.some((u) => /Talking to Jo Connector at Acme after their reply\./.test(u.text)))
  // Bin one person, bring them back; bin the whole job people, bring them back.
  const binned = runOp(root, 'way_bin', { app_id: app, contact_id: sam.id }, W)
  assert.equal(binned.undo, 'way_restore')
  assert.equal(showWayIn(root, app, { now: NOW }).people.find((p) => p.id === sam.id).binned, true)
  runOp(root, 'way_restore', { app_id: app, contact_id: sam.id }, W)
  assert.equal(showWayIn(root, app, { now: NOW }).people.find((p) => p.id === sam.id).binned, false)
  const binnedJob = runOp(root, 'way_bin', { app_id: app }, W)
  assert.equal(binnedJob.bin_kind, 'people')
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'binned')
  runOp(root, 'way_restore', { app_id: app }, W)
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'open')
  // Ask Hax about it is a task op with a brief; nothing is written.
  const ask = planOp(root, 'way_ask', { app_id: app }, { now: NOW })
  assert.equal(ask.kind, 'task')
  assert.match(ask.prompt, /hj way show/)
  assert.match(ask.prompt, /way_plan or way_change/)
  assert.equal(runOp(root, 'way_ask', { app_id: app }, W).wrote, false)
  const dry = runOp(root, 'way_bin', { app_id: app }, { ...W, dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(showWayIn(root, app, { now: NOW }).state, 'open')
})

test('033 distill: an ended job (rejected, withdrawn, ghosted) closes its people work; an offer and an acknowledgement do not', () => {
  const rejected = '2026-11-20-acme-data-engineer'
  const withdrawn = '2026-11-20-beta-data-analyst'
  const acked = '2026-11-20-gamma-data-engineer'
  const offer = '2026-11-20-delta-data-engineer'
  const root = rootWith([
    scored(rejected, 'Acme', 'Data Engineer', { class: 'career' }), sent(rejected),
    line('response/received', rejected, { kind: 'acknowledged', received_at: '2026-11-21' }),
    line('response/received', rejected, { kind: 'rejection', received_at: '2026-11-25' }),
    line('response/received', rejected, { kind: 'acknowledged', received_at: '2026-11-26' }),
    scored(withdrawn, 'Beta', 'Data Analyst', { class: 'career' }), sent(withdrawn),
    line('outcome/recorded', withdrawn, { outcome: 'withdrawn', reason: 'Took another role' }),
    scored(acked, 'Gamma', 'Data Engineer', { class: 'career' }), sent(acked),
    line('response/received', acked, { kind: 'acknowledged', received_at: '2026-11-21' }),
    scored(offer, 'Delta', 'Data Engineer', { class: 'career' }), sent(offer),
    line('outcome/recorded', offer, { outcome: 'offer' }),
  ], [DATA_TRACK])
  assert.equal(careerSentJob(root, rejected, { now: NOW, profiles: null }), null)
  assert.equal(careerSentJob(root, withdrawn, { now: NOW, profiles: null }), null)
  assert.equal(careerSentJob(root, acked, { now: NOW, profiles: null })?.company, 'Gamma')
  assert.equal(careerSentJob(root, offer, { now: NOW, profiles: null })?.company, 'Delta')
  assert.deepEqual(readWayIns(root, { now: NOW }).ways.map((w) => w.company).sort(), ['Delta', 'Gamma'])
})

test('033 owner day: a plan written before its first contact replied reads the step from the reply, not the opener', () => {
  const app = '2026-11-20-beta-data-engineer'
  const root = rootWith([scored(app, 'Beta', 'Data Engineer', { class: 'career' }), sent(app)], [DATA_TRACK])
  const dee = addContact(root, { name: 'Dee Example', role: 'Hiring Manager', company: 'Beta', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the team', apps: [app], by: 'agent', model: 'deepseek-flash', now: NOW })
  planWayIn(root, app, { first: dee.id, channel: 'email', opener: 'Hi Dee Example, your team builds data agents and I write about evaluation. Could I ask how you test them?', why: 'Dee leads the team.', due: '2026-12-14', now: NOW })
  // The reply is logged by a path that does not move the plan (a seed, an older tool): the plan still says send.
  stageContact(root, dee.id, 'requested', { by: 'agent', model: 'deepseek-flash', now: NOW })
  stageContact(root, dee.id, 'connected', { by: 'agent', model: 'deepseek-flash', now: NOW })
  stageContact(root, dee.id, 'messaged', { by: 'agent', model: 'deepseek-flash', now: NOW })
  stageContact(root, dee.id, 'replied', { by: 'agent', model: 'deepseek-flash', now: NOW })
  const way = showWayIn(root, app, { now: NOW })
  assert.match(way.plan.next.action, /^Send/)
  assert.equal(way.next.action, 'Answer Dee Example')
  const need = foryou(root, { now: NOW }).needs.find((n) => n.id.startsWith(`wayin:${app}:`))
  assert.equal(need.title, 'Answer Dee Example')
  assert.doesNotMatch(need.say, /opener is ready/)
  // 16 Dec, used as the owner: the need says who replied and where, and offers a drafted answer from Hax.
  assert.equal(need.say, 'Dee Example replied by email. Answer while it is fresh; Hax can draft it.')
  assert.deepEqual(need.answers, [{ label: 'Draft my answer', reply: 'Draft my answer to Dee Example at Beta.', primary: true }])
})
