// Plan 034 S1: a sent career job opens a way in, with its track agent, shown in the wayin read; hands-on, operator,
// rule 29 and binned roles stay out. Temporary folders only.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { openWayIn, binWayIn, restoreWayIn, readWayIns, showWayIn, careerSentJob, trackForRole, wayInBrief, rule29Role, wayInFile } from '../lib/wayin.mjs'
import { addContact, researchContact } from '../lib/contact.mjs'
import { runOp, planOp } from '../lib/ops.mjs'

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
  writeFileSync(join(root, m.paths.timeline), lines.join('\n') + (lines.length ? '\n' : ''))
  if (tracks.length) {
    mkdirSync(join(root, 'model', 'track'), { recursive: true })
    for (const t of tracks) writeFileSync(join(root, 'model', 'track', `${t.id}.json`), JSON.stringify({ id: `track/${t.id}`, values: t.values, meta: {}, history: [] }, null, 2))
  }
  return root
}

const scored = (app, company, role, extra = {}) => line('role/scored', app, { company, role, url: 'https://x.test/' + app, first_seen_at: '2026-11-20', verdict: 'APPLY', score: 70, ...extra })
const sent = (app, extra = {}) => line('application/submitted', app, { submitted_at: '2026-11-20', treatment: 'T1', source: 'x.test', first_seen_at: '2026-11-20', ...extra })

const DATA_TRACK = { id: 'data-analysis', values: { name: 'Data and analysis', aim: 'Goal', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-data-analysis', order: 1 } }
const AI_TRACK = { id: 'ai-operations', values: { name: 'AI operations', aim: 'Next', branches: ['AI operations', 'Agent operations'], state: 'active', agent: 'hax-track-ai-operations', order: 2 } }

test('034 S1: a sent career job opens a way in with its track agent and next step; other roles stay out', () => {
  const career = '2026-11-20-acme-data-engineer'
  const hands = '2026-11-20-sodexo-cleaning-operative'
  const rule29 = '2026-11-20-humanoid-ai-data-collector'
  const notSent = '2026-11-20-beta-analyst'
  const binned = '2026-11-20-gamma-engineer'
  const root = rootWith([
    scored(career, 'Acme', 'Data Engineer', { class: 'career' }),
    sent(career),
    scored(hands, 'Sodexo', 'Cleaning Operative', { class: 'hands-on', profile: 'cleaning' }),
    sent(hands),
    scored(rule29, 'Humanoid', 'AI Data Collector', { class: 'career', profile: 'ai-agents' }),
    sent(rule29),
    scored(notSent, 'Beta', 'Analyst', { class: 'career', profile: 'analysis' }),
    scored(binned, 'Gamma', 'Software Engineer', { class: 'career' }),
    sent(binned),
    line('hold/set', binned, { reason: 'not this one' }),
  ], [DATA_TRACK, AI_TRACK])

  assert.equal(rule29Role({ role: 'AI Data Collector' }), true)
  assert.equal(rule29Role({ role: 'Data Engineer' }), false)
  const read = readWayIns(root, { now: NOW })
  assert.deepEqual(read.ways.map((w) => w.app_id), [career])
  const way = read.ways[0]
  assert.equal(way.company, 'Acme')
  assert.equal(way.role, 'Data Engineer')
  assert.equal(way.state, 'open')
  assert.deepEqual(way.track, { id: 'data-analysis', name: 'Data and analysis', agent: 'hax-track-data-analysis' })
  assert.equal(way.agent, 'hax-track-data-analysis')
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
    { id: 'data-analysis', name: 'Data and analysis', branches: ['Data analyst', 'Data engineer'], state: 'active', agent: 'hax-track-data-analysis' },
    { id: 'ai-operations', name: 'AI operations', branches: ['AI operations', 'Agent operations'], state: 'active', agent: 'hax-track-ai-operations' },
    { id: 'old', name: 'Old track', branches: ['Data engineer'], removed: true },
  ]
  assert.equal(trackForRole(tracks, { role: 'Data Engineer' })?.id, 'data-analysis')
  assert.equal(trackForRole(tracks, { role: 'Associate Backend Engineer' }), null)
  assert.equal(trackForRole(tracks, { track: 'track/data-analysis', role: 'Anything' })?.id, 'data-analysis')
  const fakeProfiles = { out_of_scope: [], profiles: [{ id: 'ai-agents', name: 'AI and agent engineering', kind: 'office', covers: ['Applied AI Engineer'], signals: [], strong_signals: [] }] }
  assert.equal(trackForRole(tracks, { profile: 'ai-agents', role: 'Applied AI Engineer', profiles: fakeProfiles })?.id, 'ai-operations')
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
  assert.equal(out.way.track.id, 'data-analysis')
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
  const way = showWayIn(root, app, { now: NOW })
  assert.equal(way.people.length, 1)
  assert.equal(way.people[0].name, 'Sam Example')
  assert.equal(way.people[0].research[0].what, 'Wrote about evaluation sets for agents.')
  assert.deepEqual(way.person_ids, [added.id])
  const p = planOp(root, 'way_start', { app_id: app }, { now: NOW })
  assert.equal(p.kind, 'task')
  assert.equal(p.title, 'Way in: Acme, Data Engineer')
  assert.equal(p.way.app_id, app)
  assert.match(p.prompt, /hj contact research/)
  const r = runOp(root, 'way_start', { app_id: app }, { by: 'owner', model: 'haxjobs-app', now: NOW })
  assert.equal(r.wrote, false)
  assert.equal(r.prompt, p.prompt)
  assert.ok(!r.prompt.includes('\u2014'))
})
