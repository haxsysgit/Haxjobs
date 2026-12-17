// Plan 037 Block 3: job ledger, automatic routing to tracks and their strategy paths, and the track agent's job brief.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { proposeTrack, agreeTrack, readTracks } from '../lib/tracks.mjs'
import { proposeStrategy, activateStrategy, readPath } from '../lib/strategies.mjs'
import { routeJob, peekRoute, readJob, readJobs, updateJob, trackJobBrief } from '../lib/jobteam.mjs'

const NOW = new Date('2026-12-17T19:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
function rootWithModel() {
  const root = mkdtempSync(join(tmpdir(), 'hj-jobteam-')); made.push(root)
  writePerson(root)
  copyFileSync(join(process.cwd(), 'campaign', 'profiles.json'), join(root, 'campaign', 'profiles.json'))
  mkdirSync(join(root, 'model'), { recursive: true })
  writeFileSync(join(root, 'model', 'model.json'), JSON.stringify({ model_id: 'test-applicant-model', person: 'Test Person', revision: 18, as_of: '2026-12-15', schema: 'hax.model.sources/3' }, null, 2))
  writeFileSync(join(root, 'model', 'CHANGES.jsonl'), '')
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  for (const f of ['policy.json', 'DECISIONS.md']) { try { copyFileSync(join(process.cwd(), 'campaign', 'surfaces', f), join(root, 'campaign', 'surfaces', f)) } catch { /* optional */ } }
  return root
}
const TRACKS = [
  { id: 'ai-software', name: 'AI and software engineering', aim: 'Goal', profiles: ['ai-agents', 'software'], keywords: ['ai engineer', 'software engineer', 'backend', 'llm'], branches: ['AI and agent engineering', 'Software engineering'], how: 'Goal track; portfolio and referrals.', rules: ['owner names the role before submit'], priority: 1 },
  { id: 'office-it-bridge', name: 'Office and IT bridge', aim: 'Next', profiles: ['support', 'analysis'], keywords: ['service desk', 'it support', 'data analyst'], branches: ['Technical support', 'Analysis and data'], how: 'Bridge track; fast applications.', rules: ['owner names the role before submit'], priority: 2 },
  { id: 'public-sector-graduate', name: 'Public sector and graduate schemes', aim: 'Alongside', profiles: ['ai-agents', 'software', 'analysis', 'support'], sector_keywords: ['council', 'nhs', 'civil service', 'university'], branches: ['Public sector and graduate schemes'], how: 'Public-sector track; eligibility first.', rules: ['eligibility screen first'], priority: 3 },
  { id: 'income-hands-on', name: 'Hands-on and soft FM income', aim: 'Paying the way', profiles: ['front-of-house', 'cleaning', 'kitchen', 'warehouse', 'events', 'operator'], keywords: ['cleaner', 'cleaning', 'reception', 'warehouse'], branches: ['Cleaning', 'Front of house and workplace hosting'], how: 'Income track; agencies and portals.', rules: ['no hiring-manager search by default'], priority: 4 },
]
function activeRoot() {
  const root = rootWithModel()
  for (const t of TRACKS) { proposeTrack(root, t, { now: NOW }); agreeTrack(root, t.id, { now: NOW }) }
  const base = (id, track, profile, title, keywords) => ({ id, title, track, scope: { profiles: [profile], keywords }, thesis: 'How people get hired here.', channels: [{ label: 'Agency', description: 'Register and call' }], steps: [{ id: 'eligibility', label: 'Check eligibility', actor: 'agent' }, { id: 'apply', label: 'Apply', actor: 'agent', approval: 'owner names the role' }], people_policy: track === 'ai-software' ? 'core' : track === 'public-sector-graduate' ? 'none' : 'optional', evidence: [{ title: 'Evidence', url: 'https://example.test/evidence', date: '2026-12-17', claim: 'Supports the route.' }], reviewed_at: '2026-12-17' })
  for (const [id, track, profile, title, kw] of [
    ['cleaning-agency-portals', 'income-hands-on', 'cleaning', 'Cleaning via agencies', ['cleaner', 'cleaning', 'cleaning operative']],
    ['ai-swe', 'ai-software', 'ai-agents', 'AI/SWE direct', ['ai engineer', 'software engineer']],
    ['office-bridge', 'office-it-bridge', 'support', 'IT support bridge', ['service desk', 'it support', 'data analyst']],
    ['public-sector', 'public-sector-graduate', 'support', 'Public-sector route', ['council', 'nhs', 'civil service', 'software engineer']],
  ]) { proposeStrategy(root, base(id, track, profile, title, kw), { now: NOW }); activateStrategy(root, id, { now: NOW }) }
  return root
}
function timeline(root, roles) {
  const lines = roles.map((r, i) => JSON.stringify({ ts: `2026-12-17T10:0${i}:00Z`, event: 'role/scored', app_id: r.app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: r.company, role: r.role, url: r.url ?? `https://example.test/${r.app_id}`, profile: r.profile, class: r.class ?? 'career', verdict: 'MAYBE', score: 50, found_via: 'feed:test' })).join('\n') + '\n'
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines)
}
const CLEAN = '2026-12-16-anabas-cleaning-operative-va136'
const AI = '2026-12-17-acme-ai-engineer'
const COUNCIL_SWE = '2026-12-17-leeds-software-engineer'
const NHS_SUPPORT = '2026-12-17-nhs-it-support'
const COUNCIL_CLEAN = '2026-12-17-leeds-cleaner'
const NO_TRACK = '2026-12-17-space-astronaut'

test('job routing: each job routes to its track, strategy path and agent; cleaning never gets a people workflow', () => {
  const root = activeRoot()
  timeline(root, [
    { app_id: CLEAN, company: 'Anabas', role: 'Cleaning Operative VA136', profile: 'cleaning', class: 'hands-on' },
    { app_id: AI, company: 'Acme', role: 'AI Engineer', profile: 'ai-agents', class: 'career' },
    { app_id: COUNCIL_SWE, company: 'Leeds City Council', role: 'Software Engineer', profile: 'software', class: 'career' },
    { app_id: NHS_SUPPORT, company: 'NHS Trust', role: 'IT Support Officer', profile: 'support', class: 'career' },
    { app_id: COUNCIL_CLEAN, company: 'Leeds City Council', role: 'Cleaner', profile: 'cleaning', class: 'hands-on' },
    { app_id: NO_TRACK, company: 'Space Co', role: 'Astronaut', profile: null, class: 'career' },
  ])
  const peek = peekRoute(root, CLEAN, { now: NOW })
  assert.equal(peek.track.id, 'income-hands-on')
  assert.equal(peek.strategy.id, 'cleaning-agency-portals')
  assert.equal(existsSync(join(root, 'campaign', 'jobs')), false, 'peek writes nothing')
  assert.equal(peek.path, null)

  const clean = routeJob(root, CLEAN, { now: NOW })
  assert.equal(clean.track.id, 'income-hands-on')
  assert.equal(clean.job.agent, 'hax-track-income-hands-on')
  assert.equal(clean.job.state, 'routed')
  assert.equal(clean.job.strategy_id, 'cleaning-agency-portals')
  assert.equal(clean.job.path_id, CLEAN)
  assert.deepEqual(clean.job.write_scopes, [`campaign/applications/${CLEAN}/`, `campaign/paths/${CLEAN}.json`])
  assert.equal(clean.path.owner_agent, 'hax-track-income-hands-on')
  assert.deepEqual(clean.path.steps.map((s) => s.id), ['eligibility', 'apply'])
  assert.equal(readPath(root, CLEAN).strategy_id, 'cleaning-agency-portals')

  assert.equal(routeJob(root, AI, { now: NOW }).track.id, 'ai-software')
  assert.equal(routeJob(root, AI, { now: NOW }).strategy.id, 'ai-swe')
  assert.equal(routeJob(root, COUNCIL_SWE, { now: NOW }).track.id, 'public-sector-graduate')
  assert.equal(routeJob(root, COUNCIL_SWE, { now: NOW }).strategy.id, 'public-sector')
  assert.equal(routeJob(root, NHS_SUPPORT, { now: NOW }).track.id, 'public-sector-graduate')
  // A hands-on job at a public employer stays on the income track (public-sector track covers office job families only).
  assert.equal(routeJob(root, COUNCIL_CLEAN, { now: NOW }).track.id, 'income-hands-on')
  // No track fits: Hax owns it, no strategy path.
  const none = routeJob(root, NO_TRACK, { now: NOW })
  assert.equal(none.track, null)
  assert.equal(none.job.agent, 'hax')
  assert.equal(none.job.state, 'unassigned')
  assert.equal(none.job.strategy_id, null)
  assert.equal(none.job.path_id, null)
  assert.equal(readJobs(root).jobs.length, 6)
})

test('job routing is idempotent, preserves work state, and updates record history', () => {
  const root = activeRoot()
  timeline(root, [{ app_id: AI, company: 'Acme', role: 'AI Engineer', profile: 'ai-agents' }])
  const first = routeJob(root, AI, { now: NOW })
  assert.equal(first.created, true)
  const updated = updateJob(root, AI, { state: 'preparing', next: 'Pack the CV', blockers: [{ label: 'Need DBS number' }] }, { now: NOW, by: 'hax-track-ai-software' })
  assert.equal(updated.job.state, 'preparing')
  assert.equal(updated.job.next, 'Pack the CV')
  assert.equal(updated.job.blockers.length, 1)
  const second = routeJob(root, AI, { now: new Date('2026-12-17T19:05:00Z') })
  assert.equal(second.created, false)
  assert.equal(second.job.state, 'preparing', 'rerouting keeps the state the agent reached')
  assert.equal(second.job.next, 'Pack the CV')
  assert.equal(second.job.history.length, 2)
  assert.equal(second.path.owner_agent, 'hax-track-ai-software')
  assert.throws(() => updateJob(root, AI, { state: 'nonsense' }), /state must be one of/)
  assert.throws(() => updateJob(root, '2026-12-17-missing-job', { state: 'preparing' }), /no ledger yet/)
  assert.throws(() => peekRoute(root, 'bad'), /not an app_id/)
})

test('without accepted tracks a job stays unassigned with Hax and no strategy path; track briefs follow the playbook', () => {
  const bare = rootWithModel()
  timeline(bare, [{ app_id: CLEAN, company: 'Anabas', role: 'Cleaning Operative VA136', profile: 'cleaning', class: 'hands-on' }])
  const none = routeJob(bare, CLEAN, { now: NOW })
  assert.equal(none.track, null)
  assert.equal(none.job.agent, 'hax')
  assert.equal(none.job.state, 'unassigned')
  assert.equal(none.path, null)

  const root = activeRoot()
  timeline(root, [
    { app_id: CLEAN, company: 'Anabas', role: 'Cleaning Operative VA136', profile: 'cleaning', class: 'hands-on' },
    { app_id: AI, company: 'Acme', role: 'AI Engineer', profile: 'ai-agents', class: 'career' },
  ])
  routeJob(root, CLEAN, { now: NOW }); routeJob(root, AI, { now: NOW })
  const cleanApply = trackJobBrief(root, CLEAN, { phase: 'apply', now: NOW })
  assert.match(cleanApply, /Hands-on and soft FM income agent/)
  assert.match(cleanApply, /cleaning-agency-portals/)
  assert.match(cleanApply, /Apply for me.*names this role/)
  assert.match(cleanApply, /people policy: optional/)
  assert.match(cleanApply, /No active playbook matched|researched playbook/)
  const aiPrepare = trackJobBrief(root, AI, { phase: 'prepare', now: NOW })
  assert.match(aiPrepare, /AI and software engineering agent/)
  assert.match(aiPrepare, /people policy: core/)
  assert.match(aiPrepare, /PREPARE phase/)
  assert.match(aiPrepare, /Do not submit/)
  assert.match(aiPrepare, /job update/)
})

test('ops: job_get_ready and job_apply route to the owning track agent; job_apply needs a staged pack', async () => {
  const { planOp } = await import('../lib/ops.mjs')
  const root = activeRoot()
  const lines = [
    { ts: '2026-12-17T10:01:00Z', event: 'role/scored', app_id: CLEAN, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Anabas', role: 'Cleaning Operative VA136', url: 'https://example.test/anabas', profile: 'cleaning', class: 'hands-on', verdict: 'MAYBE', score: 50, found_via: 'feed:test' },
    { ts: '2026-12-17T10:02:00Z', event: 'role/scored', app_id: AI, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Acme', role: 'AI Engineer', url: 'https://example.test/ai', profile: 'ai-agents', class: 'career', verdict: 'APPLY', score: 80, found_via: 'feed:test' },
    { ts: '2026-12-17T10:03:00Z', event: 'application/staged', app_id: AI, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Acme', role: 'AI Engineer', url: 'https://example.test/ai', profile: 'ai-agents', pack_sha: 'abc123' },
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((x) => JSON.stringify(x)).join('\n') + '\n')
  assert.equal(existsSync(join(root, 'campaign', 'jobs')), false)
  const prep = planOp(root, 'job_get_ready', { app_id: CLEAN }, { now: NOW })
  assert.equal(prep.kind, 'task')
  assert.equal(prep.track.id, 'income-hands-on')
  assert.match(prep.title, /^Hands-on and soft FM income agent: getting/)
  assert.match(prep.prompt, /cleaning-agency-portals/)
  assert.equal(prep.route_hint.profile, 'cleaning')
  assert.equal(readJob(root, CLEAN), null, 'planning writes no ledger')

  const applyPlan = planOp(root, 'job_apply', { app_id: AI }, { now: NOW })
  assert.equal(applyPlan.kind, 'task')
  assert.equal(applyPlan.track.id, 'ai-software')
  assert.match(applyPlan.title, /^AI and software engineering agent: applying for/)
  assert.match(applyPlan.prompt, /APPLY phase/)
  assert.match(applyPlan.prompt, /Apply for me.*names this role/)
  assert.throws(() => planOp(root, 'job_apply', { app_id: CLEAN }, { now: NOW }), /no staged pack/)

  const bare = rootWithModel()
  timeline(bare, [{ app_id: CLEAN, company: 'Anabas', role: 'Cleaning Operative VA136', profile: 'cleaning', class: 'hands-on' }])
  const fallback = planOp(bare, 'job_get_ready', { app_id: CLEAN }, { now: NOW })
  assert.equal(fallback.track, undefined)
  assert.match(fallback.prompt, /Pack .* so it is ready to send/)
})

test('legacy way-ins migrate to strategy paths, preserve contacts, and stop inventing people work', async () => {
  const { readWayIns } = await import('../lib/wayin.mjs')
  const { openWayIn, planWayIn } = await import('../lib/wayin.mjs')
  const { addContact } = await import('../lib/contact.mjs')
  const { readPaths, readWayMigration } = await import('../lib/strategies.mjs')
  const { migrateWayIns } = await import('../lib/migrate.mjs')
  const { planOp } = await import('../lib/ops.mjs')
  const root = activeRoot()
  const lines = [
    { ts: '2026-12-17T10:01:00Z', event: 'role/scored', app_id: AI, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Acme', role: 'AI Engineer', profile: 'ai-agents', class: 'career', verdict: 'APPLY', score: 80, found_via: 'feed:test' },
    { ts: '2026-12-17T10:02:00Z', event: 'application/staged', app_id: AI, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Acme', role: 'AI Engineer', profile: 'ai-agents', pack_sha: 'abc123' },
    { ts: '2026-12-17T10:03:00Z', event: 'application/submitted', app_id: AI, campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', submitted_at: '2026-12-17', source: 'example.test', pack_sha: 'abc123' },
    { ts: '2026-12-17T10:04:00Z', event: 'role/scored', app_id: COUNCIL_SWE, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Leeds City Council', role: 'Software Engineer', profile: 'software', class: 'career', verdict: 'MAYBE', score: 60, found_via: 'feed:test' },
    { ts: '2026-12-17T10:05:00Z', event: 'application/staged', app_id: COUNCIL_SWE, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Leeds City Council', role: 'Software Engineer', profile: 'software', pack_sha: 'def456' },
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((x) => JSON.stringify(x)).join('\n') + '\n')
  const before = readWayIns(root, { now: NOW })
  assert.equal(before.counts.open, 2)
  // Legacy way-in planning is still possible before migration and opens a record with a person.
  openWayIn(root, AI, { now: NOW, by: 'hax' })
  const sam = addContact(root, { name: 'Sam Example', role: 'AI Lead', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the AI team', apps: [AI], by: 'agent', model: 'deepseek-flash', now: NOW })
  planWayIn(root, AI, { first: sam.id, channel: 'connection_request', opener: 'A specific short opener about the role and my work.', why: 'Builds on their work', by: 'hax', now: NOW })
  const legacy = readWayIns(root, { now: NOW })
  assert.equal(legacy.counts.open, 2)

  const dry = migrateWayIns(root, { now: NOW, dryRun: true })
  assert.equal(dry.counts.migrated, 2)
  assert.equal(readPaths(root).paths.length, 0, 'dry run writes no paths')
  assert.equal(readWayIns(root, { now: NOW }).counts.open, 2)

  const out = migrateWayIns(root, { now: NOW })
  assert.equal(out.counts.before_open, 2)
  assert.equal(out.counts.migrated, 2)
  assert.equal(out.counts.after_open, 0, 'old ways are retired')
  assert.equal(readPaths(root).paths.length, 2)
  assert.equal(readWayMigration(root).app_ids.length, 2)
  const aiPath = readPath(root, AI)
  assert.equal(aiPath.strategy_id, 'ai-swe')
  assert.equal(aiPath.owner_agent, 'hax-track-ai-software', 'with an active track the path is handed to its agent')
  assert.equal(aiPath.migrated_from.from, 'way-in')
  assert.match(aiPath.migrated_from.previous_next, /Send the connection request to Sam Example|Find the people behind the job/)
  assert.equal(aiPath.contacts.length, 1)
  assert.equal(aiPath.contacts[0].id, sam.id)
  const councilPath = readPath(root, COUNCIL_SWE)
  assert.equal(councilPath.strategy_id, 'public-sector')
  assert.equal(councilPath.contacts.length, 0)
  const ledger = readJob(root, AI)
  assert.equal(ledger.agent, 'hax-track-ai-software', 'active track owns it; without an accepted track it would stay hax')
  assert.equal(ledger.strategy_id, 'ai-swe')
  assert.equal(ledger.state, 'awaiting_ack', 'submitted without an acknowledgement is awaiting ack')
  assert.equal(ledger.path_id, AI)
  // Idempotent: a second run migrates nothing new.
  const again = migrateWayIns(root, { now: NOW })
  assert.equal(again.counts.migrated, 0)
  assert.equal(again.counts.before_open, 0)
  // New jobs sent after the migration do not become old way-ins; legacy people actions are blocked on a path.
  assert.throws(() => planOp(root, 'way_start', { app_id: AI }, { now: NOW }), /strategy path/)
  assert.throws(() => planOp(root, 'way_ask', { app_id: AI }, { now: NOW }), /strategy path/)
  assert.equal(readWayIns(root, { now: NOW }).counts.open, 0)
})

test('derived work state: acknowledgement/reply tracking, awaiting ack, awaiting owner and preserved agent state', () => {
  const root = activeRoot()
  const ack = '2026-12-17-ack-job', noAck = '2026-12-17-noack-job', stagedJob = '2026-12-17-staged-job', prep = '2026-12-17-prep-job'
  const base = (id, extra = {}) => ({ ts: '2026-12-17T10:00:00Z', event: 'role/scored', app_id: id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', company: 'Acme', role: 'AI Engineer', profile: 'ai-agents', class: 'career', verdict: 'APPLY', score: 80, found_via: 'feed:test', ...extra })
  const lines = [
    base(ack), { ts: '2026-12-17T10:01:00Z', event: 'application/staged', app_id: ack, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', profile: 'ai-agents', pack_sha: 'a1' }, { ts: '2026-12-17T10:02:00Z', event: 'application/submitted', app_id: ack, campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', submitted_at: '2026-12-17', pack_sha: 'a1' }, { ts: '2026-12-17T10:03:00Z', event: 'response/received', app_id: ack, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', kind: 'acknowledged' },
    base(noAck), { ts: '2026-12-17T10:01:00Z', event: 'application/staged', app_id: noAck, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', pack_sha: 'a2' }, { ts: '2026-12-17T10:02:00Z', event: 'application/submitted', app_id: noAck, campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', submitted_at: '2026-12-17', pack_sha: 'a2' },
    base(stagedJob), { ts: '2026-12-17T10:01:00Z', event: 'application/staged', app_id: stagedJob, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', pack_sha: 'a3' },
    base(prep),
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((x) => JSON.stringify(x)).join('\n') + '\n')
  assert.equal(routeJob(root, ack, { now: NOW }).job.state, 'tracking')
  assert.match(routeJob(root, ack, { now: NOW }).job.next, /Acknowledged/)
  assert.equal(routeJob(root, noAck, { now: NOW }).job.state, 'awaiting_ack')
  assert.equal(routeJob(root, stagedJob, { now: NOW }).job.state, 'awaiting_owner')
  assert.match(routeJob(root, stagedJob, { now: NOW }).job.next, /Apply for me/)
  routeJob(root, prep, { now: NOW })
  updateJob(root, prep, { state: 'preparing', next: 'Packing the CV' }, { now: NOW })
  const again = routeJob(root, prep, { now: NOW })
  assert.equal(again.job.state, 'preparing', 'an agent state is preserved on reroute')
  assert.equal(again.job.next, 'Packing the CV')
})

test('unscored found job: routing keeps its ledger hints on reroute without hints', () => {
  const root = activeRoot()
  const app = '2026-12-17-found-cleaning-job'
  const first = routeJob(root, app, { now: NOW, title: 'Cleaning Operative', company: 'Anabas', profile: 'cleaning' })
  assert.equal(first.track.id, 'income-hands-on')
  assert.equal(first.job.company, 'Anabas')
  assert.equal(first.job.role, 'Cleaning Operative')
  assert.equal(first.job.profile, 'cleaning')
  const again = routeJob(root, app, { now: NOW })
  assert.equal(again.track.id, 'income-hands-on', 'a reroute with no hints uses the ledger fields')
  assert.equal(again.job.agent, 'hax-track-income-hands-on')
  assert.equal(again.job.strategy_id, 'cleaning-agency-portals')
})

test('without an accepted track a role still gets its fitting active playbook path, owned by Hax', () => {
  const root = rootWithModel()
  proposeStrategy(root, { id: 'cleaning-agency-portals', title: 'Cleaning via agencies', track: 'income-hands-on', scope: { profiles: ['cleaning'], keywords: ['cleaner', 'cleaning'] }, thesis: 'Agencies and portals.', channels: [{ label: 'Agency' }], steps: [{ id: 'eligibility', label: 'Check eligibility', actor: 'agent' }, { id: 'apply', label: 'Apply', actor: 'agent' }], people_policy: 'optional', evidence: [{ title: 'E', url: 'https://example.test/e', claim: 'c' }], reviewed_at: '2026-12-17' }, { now: NOW })
  activateStrategy(root, 'cleaning-agency-portals', { now: NOW })
  timeline(root, [{ app_id: CLEAN, company: 'Anabas', role: 'Cleaning Operative VA136', profile: 'cleaning', class: 'hands-on' }])
  const r = routeJob(root, CLEAN, { now: NOW })
  assert.equal(r.track, null)
  assert.equal(r.job.agent, 'hax')
  assert.equal(r.job.strategy_id, 'cleaning-agency-portals', 'the playbook is selected even before the track is agreed')
  assert.equal(r.job.path_id, CLEAN)
  assert.equal(r.job.state, 'routed')
  assert.equal(r.path.owner_agent, 'hax')
  assert.deepEqual(r.path.steps.map((s) => s.id), ['eligibility', 'apply'])
})
