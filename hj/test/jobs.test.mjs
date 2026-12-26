// Plan 032 S4: Jobs and A job: the watch strip, the stage tabs and counts, derived inbox roles, flags, the assess
// chain, story, applying, after, people, and the CLI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { readJobs, jobDetail, inboxAppId, nextRun, tabIds } from '../lib/jobs.mjs'
const TAB_IDS_ALL = tabIds()
import { writeWatchInbox } from '../lib/watchinbox.mjs'
import { readTimeline, roleStatus } from '../lib/timeline.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const NOW = new Date('2026-12-14T09:20:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const ev = (event, app_id, ts, extra = {}) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'deepseek-flash', ...extra })
const score = (app_id, ts, extra = {}) => ev('role/scored', app_id, ts, {
  company: 'Acme', role: 'Data Analyst', url: `https://example.test/${app_id}`, first_seen_at: ts.slice(0, 10),
  verdict: 'APPLY', score: 70, profile: 'analysis', found_via: 'feed:ashby', ...extra,
})
const staged = (app_id, ts, extra = {}) => ev('application/staged', app_id, ts, { company: 'Acme', role: 'Data Analyst', url: `https://example.test/${app_id}`, profile: 'analysis', ...extra })
const submitted = (app_id, ts, extra = {}) => ev('application/submitted', app_id, ts, { submitted_at: ts.slice(0, 10), treatment: 'T1', source: 'example.test', first_seen_at: ts.slice(0, 10), ...extra })

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hj-jobs-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1',
    profiles: [
      { id: 'analysis', name: 'Analysis and data', kind: 'office', covers: ['Data Analyst'], lead_with: [], setup: true },
      { id: 'support', name: 'Technical support', kind: 'office', covers: ['Support Analyst'], lead_with: [], setup: true },
      { id: 'software', name: 'Software engineering', kind: 'office', covers: ['Data Engineer'], lead_with: [], setup: true },
    ],
  }, null, 2))
  const appDir = (id) => join(root, 'campaign', 'applications', id)
  const mk = (id) => { mkdirSync(join(appDir(id), 'assess'), { recursive: true }); return appDir(id) }
  const json = (file, value) => { mkdirSync(join(file, '..'), { recursive: true }); writeFileSync(file, JSON.stringify(value, null, 2) + '\n') }

  const lines = []
  const addRole = (id, events) => lines.push(...events)

  addRole('2026-12-14-new-analyst', [
    score('2026-12-14-new-analyst', '2026-12-14T07:30:00Z', { company: 'NewCo', role: 'Data Analyst', url: 'https://new.test/1', first_seen_at: '2026-12-14', score: 70, found_via: 'feed:ashby' }),
  ])
  addRole('2026-12-12-worth-analyst', [
    score('2026-12-12-worth-analyst', '2026-12-12T10:00:00Z', { company: 'WorthCo', role: 'Data Analyst', url: 'https://worth.test/1', first_seen_at: '2026-12-11', score: 66, found_via: 'owner', deadline: '2026-12-15T12:00:00Z' }),
  ])
  addRole('2026-11-29-fit-analyst', [
    score('2026-11-29-fit-analyst', '2026-11-29T10:00:00Z', { company: 'FitCo', role: 'Support Analyst', url: 'https://fit.test/1', first_seen_at: '2026-11-29', score: 61, profile: 'support', found_via: undefined }),
  ])
  addRole('2026-12-11-matched-analyst', [
    score('2026-12-11-matched-analyst', '2026-12-11T10:00:00Z', { company: 'Matched Co', role: 'Analyst', url: 'https://boards.example/1', first_seen_at: '2026-12-11', score: 64, found_via: 'traverse:exampleco8' }),
  ])
  addRole('2026-12-13-drafted-analyst', [
    score('2026-12-13-drafted-analyst', '2026-12-13T10:00:00Z', { company: 'DraftCo', role: 'Data Analyst', url: 'https://draft.test/1', first_seen_at: '2026-12-13', score: 72 }),
  ])
  addRole('2026-12-10-packed-support', [
    score('2026-12-10-packed-support', '2026-12-10T10:00:00Z', { company: 'PackCo', role: 'Support Analyst', url: 'https://pack.test/1', first_seen_at: '2026-12-10', score: 68, profile: 'support' }),
    staged('2026-12-10-packed-support', '2026-12-11T10:00:00Z'),
  ])
  addRole('2026-12-09-sent-analyst', [
    score('2026-12-09-sent-analyst', '2026-12-09T10:00:00Z', { company: 'Acme', role: 'Data Analyst', url: 'https://careers.acme.test/jobs/1', first_seen_at: '2026-12-09', score: 65, found_via: 'board:indeed', city: 'London' }),
    staged('2026-12-09-sent-analyst', '2026-12-10T10:00:00Z'),
    submitted('2026-12-09-sent-analyst', '2026-12-14T08:00:00Z', { submitted_at: '2026-12-14', submitted_time: '2026-12-14T08:00:00Z' }),
  ])
  addRole('2026-12-08-back-task', [
    score('2026-12-08-back-task', '2026-12-08T10:00:00Z', { first_seen_at: '2026-12-08' }),
    submitted('2026-12-08-back-task', '2026-12-09T10:00:00Z'),
    ev('response/received', '2026-12-08-back-task', '2026-12-12T09:00:00Z', { kind: 'task', received_at: '2026-12-12', deadline: '2026-12-15T17:00:00Z' }),
  ])
  addRole('2026-12-07-interview-analyst', [
    score('2026-12-07-interview-analyst', '2026-12-07T10:00:00Z', { first_seen_at: '2026-12-07' }),
    submitted('2026-12-07-interview-analyst', '2026-12-08T10:00:00Z'),
    ev('response/received', '2026-12-07-interview-analyst', '2026-12-11T09:00:00Z', { kind: 'interview', received_at: '2026-12-11' }),
    ev('interview/scheduled', '2026-12-07-interview-analyst', '2026-12-12T10:00:00Z', { stage: 'hiring_manager', date: '2026-12-17T14:00:00Z', interviewer_role: 'hiring manager', location: 'London', duration_minutes: 30 }),
  ])
  addRole('2026-12-06-offer-analyst', [
    score('2026-12-06-offer-analyst', '2026-12-06T10:00:00Z', { first_seen_at: '2026-12-06' }),
    submitted('2026-12-06-offer-analyst', '2026-12-07T10:00:00Z'),
    ev('response/received', '2026-12-06-offer-analyst', '2026-12-12T10:00:00Z', { kind: 'offer', received_at: '2026-12-12' }),
    ev('outcome/recorded', '2026-12-06-offer-analyst', '2026-12-13T10:00:00Z', { outcome: 'offer', reason: '14:00 to 22:00, four on two off' }),
  ])
  addRole('2026-12-05-later-analyst', [
    score('2026-12-05-later-analyst', '2026-12-05T10:00:00Z', { first_seen_at: '2026-12-05' }),
    ev('role/saved', '2026-12-05-later-analyst', '2026-12-12T10:00:00Z', { reason: 'Later (the owner, from Today)', kind: 'apply_later', by_date: '2026-12-20' }),
  ])
  addRole('2026-12-04-held-analyst', [
    score('2026-12-04-held-analyst', '2026-12-04T10:00:00Z', { first_seen_at: '2026-12-04' }),
    ev('hold/set', '2026-12-04-held-analyst', '2026-12-13T10:00:00Z', { reason: 'Not this one (the owner, from Today)' }),
  ])
  addRole('2026-12-03-held-generic', [
    score('2026-12-03-held-generic', '2026-12-03T10:00:00Z', { first_seen_at: '2026-12-03' }),
    ev('hold/set', '2026-12-03-held-generic', '2026-12-13T10:00:00Z', { reason: 'Waiting for the right time' }),
  ])
  addRole('2026-12-02-skipped-analyst', [
    score('2026-12-02-skipped-analyst', '2026-12-02T10:00:00Z', { first_seen_at: '2026-12-02', verdict: 'SKIP', score: 20, reason: 'Below the pay line' }),
  ])
  addRole('2026-12-01-rejected-analyst', [
    score('2026-12-01-rejected-analyst', '2026-12-01T10:00:00Z', { first_seen_at: '2026-12-01' }),
    submitted('2026-12-01-rejected-analyst', '2026-12-02T10:00:00Z'),
    ev('response/received', '2026-12-01-rejected-analyst', '2026-12-10T09:00:00Z', { kind: 'rejection', received_at: '2026-12-10' }),
  ])
  addRole('2026-11-30-closed-analyst', [
    score('2026-11-30-closed-analyst', '2026-11-30T10:00:00Z', { first_seen_at: '2026-11-30' }),
    submitted('2026-11-30-closed-analyst', '2026-12-01T10:00:00Z'),
    ev('outcome/recorded', '2026-11-30-closed-analyst', '2026-12-11T10:00:00Z', { outcome: 'withdrawn', reason: 'Role pulled' }),
  ])
  addRole('2026-12-13-stopped-engineer', [
    score('2026-12-13-stopped-engineer', '2026-12-13T08:00:00Z', { company: 'Middlesex University', role: 'Data Engineer', url: 'https://jobs.ac.uk/job/1', first_seen_at: '2026-12-13', verdict: 'SKIP', score: 20, profile: 'software', found_via: 'feed:greenhouse', city: 'London' }),
  ])
  // A strategy note for a role that is not a job: it must not appear in jobs or counts.
  addRole('2026-10-21-example-job-1', [
    ev('strategy/observed', '2026-10-21-example-job-1', '2026-11-04T10:00:00Z', { observation: 'A note about the market' }),
  ])
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')

  // draft commit, fill record, fit check
  json(join(appDir('2026-12-13-drafted-analyst'), 'draft', 'commit.json'), { schema: 'hax.assess/1', step: 'draft-commit', ts: '2026-12-13T12:00:00Z', data: {} })
  json(join(appDir('2026-12-09-sent-analyst'), 'fill.json'), {
    schema: 'hax.fill/1', app_id: '2026-12-09-sent-analyst', url: 'https://careers.acme.test/jobs/1',
    site: 'careers.acme.test', filled_at: '2026-12-14T07:30:00Z', fields: [],
  })
  json(join(appDir('2026-11-29-fit-analyst'), 'fit.json'), {
    app_id: '2026-11-29-fit-analyst', verdict: 'APPLY', score: 61, profile: 'support',
    requirements: [{ text: 'Support experience', state: 'met' }, { text: 'ITIL', state: 'met' }],
  })

  // the stopped-at-gates role: an assess chain in its folder, no later steps
  mk('2026-12-13-stopped-engineer')
  writeFileSync(join(appDir('2026-12-13-stopped-engineer'), 'posting.md'), '# Posting\n\nSource: https://jobs.ac.uk/job/1\nFetched: 2026-12-13\n\n---\n\nData Engineer at Middlesex University.\n')
  json(join(appDir('2026-12-13-stopped-engineer'), 'assess', 'facts.json'), {
    schema: 'hax.assess/1', app_id: '2026-12-13-stopped-engineer', step: 'facts', ts: '2026-12-13T08:10:00Z', by: 'agent', model: 'deepseek-flash',
    data: {
      employer: { name: 'Middlesex University' }, title: 'Data Engineer',
      workplace: { kind: 'office', city: 'London' }, location: { city: 'London' }, place: { city: 'London', quote: 'Location: London' },
      pay: { quote: '£43,811', min: 43811, max: 43811, unit: 'year' }, hours: { quote: null, per_week: null },
      duties: [{ text: 'Build data pipelines', type: 'build' }], requirements: [], needs_second: [],
    },
  })
  json(join(appDir('2026-12-13-stopped-engineer'), 'assess', 'legitimacy.json'), {
    schema: 'hax.assess/1', app_id: '2026-12-13-stopped-engineer', step: 'legitimacy', ts: '2026-12-13T08:11:00Z', by: 'agent', model: 'deepseek-flash',
    data: { verdict: 'pass', rules: [{ id: 'posting_rules', result: 'pass', evidence: 'the posting check found nothing' }], failed: [], flags: [] },
  })
  json(join(appDir('2026-12-13-stopped-engineer'), 'assess', 'class.json'), {
    schema: 'hax.assess/1', app_id: '2026-12-13-stopped-engineer', step: 'class', ts: '2026-12-13T08:12:00Z', by: 'agent', model: 'deepseek-flash',
    data: { class: 'career', because: ['4 of 5 duties are career work'], shares: { career: 1 } },
  })
  json(join(appDir('2026-12-13-stopped-engineer'), 'assess', 'gates.json'), {
    schema: 'hax.assess/1', app_id: '2026-12-13-stopped-engineer', step: 'gates', ts: '2026-12-13T08:13:00Z', by: 'agent', model: 'deepseek-flash',
    data: {
      verdict: 'fail', stopped_at: 'place',
      gates: [
        { gate: 'out_of_scope', result: 'pass', detail: 'the title is not ruled out' },
        { gate: 'right_to_work', result: 'pass', detail: 'nothing in the posting asks' },
        { gate: 'place', result: 'fail', detail: 'no workplace given is not one of your places' },
      ],
      open_questions: [],
    },
  })

  // watch inbox JSON for the day
  writeWatchInbox(root, '2026-12-14', {
    run: 'morning', at: '2026-12-14T08:00:00Z',
    read: { boards: 194, sites: 15, notices: 3 },
    roles: [
      { app_id: null, company: 'example-site-6.test', role: 'Data Analyst, Operations Analytics', url: 'https://jobs.ashbyhq.com/example-site-6.test/7c43', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:checkout' },
      { app_id: null, company: 'Exampleco31', role: 'Fraud Analyst', url: 'https://jobs.ashbyhq.com/fundingcircle/4158', place: 'London', pay: null, hours: null, first_look: 'check', note: 'KNOCKOUT? What is your eligibility to work in the UK?', source: 'ashby:fundingcircle' },
      { app_id: null, company: 'Matched Co', role: 'Analyst', url: 'https://boards.example/1', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'traverse:exampleco8' },
    ],
    dropped: [{ reason: 'Under 35 hours a week', count: 7 }],
  })

  // site accounts, employer and a person linked to the sent role
  mkdirSync(join(root, 'campaign', 'sites'), { recursive: true })
  json(join(root, 'campaign', 'sites', 'accounts.json'), { accounts: [{ site: 'Acme Careers', host: 'careers.acme.test', kind: 'ats', platform: 'eploy', method: 'google', created: '2026-12-01' }] })
  json(join(root, 'campaign', 'sites', 'employers.json'), { employers: [{ name: 'Acme', platform: 'eploy', careers_url: 'https://careers.acme.test/', website: 'https://acme.test/' }] })
  mkdirSync(join(root, 'campaign', 'network', 'people'), { recursive: true })
  json(join(root, 'campaign', 'network', 'people', '2026-12-09-acme-hiring.json'), { id: '2026-12-09-acme-hiring', apps: ['2026-12-09-sent-analyst'], name: 'Alex Smith' })
  return root
}

const ROW_KEYS = ['answer', 'app_id', 'closes', 'closes_when', 'company', 'ended', 'flags', 'found', 'job_next', 'job_owner_agent', 'job_state', 'offer_answer', 'path', 'path_name', 'pay', 'place', 'role', 'score', 'stage', 'stage_label', 'stage_n', 'tab', 'verdict'].sort()
const TAB_IDS = ['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside']

test('032 S4: hj jobs without a tab returns only at, watch and tabs, with the watch strip from the inbox JSON', () => {
  const root = fixture()
  const r = readJobs(root, { now: NOW })
  assert.deepEqual(Object.keys(r).sort(), ['at', 'tabs', 'watch'])
  assert.equal(r.at, '2026-12-14T09:20:00Z')
  // This fixture has an inbox but no boards and no strategy, so there is no Watchtower to show.
  assert.deepEqual(r.watch, {
    in_use: false,
    last_run: '2026-12-14T08:00:00Z', last_run_when: '08:00',
    next_run: '2026-12-14T20:00:00Z', next_run_when: '20:00',
    read: { boards: 194, sites: 15, notices: 3 }, found: 3,
  })
  assert.deepEqual(r.tabs.map((t) => t.id), TAB_IDS)
  assert.deepEqual(r.tabs.map((t) => t.label), ['New', 'Worth it', 'Getting ready', 'Sent', 'Heard back', 'Later', 'Put aside'])
  assert.deepEqual(Object.fromEntries(r.tabs.map((t) => [t.id, t.count])), { new: 3, worth: 3, ready: 2, sent: 1, back: 3, later: 1, aside: 6 })
  for (const t of r.tabs) assert.ok(t.about && t.about.length > 5, t.id)
  assert.throws(() => readJobs(root, { tab: 'bogus', now: NOW }), /is not a tab/)
})

test('032 S4: every tab returns the contract row shape, and only roles in that tab', () => {
  const root = fixture()
  const seen = new Set()
  for (const tab of TAB_IDS) {
    const r = readJobs(root, { tab, now: NOW })
    assert.equal(r.rows.length, r.tabs.find((t) => t.id === tab).count, tab)
    for (const row of r.rows) {
      assert.deepEqual(Object.keys(row).sort(), ROW_KEYS, `${tab} ${row.app_id}`)
      assert.equal(row.tab, tab)
      assert.ok(!seen.has(row.app_id), `${row.app_id} appears in two tabs`)
      seen.add(row.app_id)
      assert.ok(['found', 'checked', 'drafted', 'packed', 'sent', 'heard_back', 'interview', 'offer', 'started'].includes(row.stage))
      assert.equal(typeof row.stage_label, 'string')
      assert.equal(row.stage_n, ['found', 'checked', 'drafted', 'packed', 'sent', 'heard_back', 'interview', 'offer', 'started'].indexOf(row.stage) + 1)
      assert.ok(Array.isArray(row.flags))
      assert.ok(row.found && typeof row.found === 'object')
      assert.ok(['board', 'agency', 'traverse', 'sweep', 'feed', 'owner', 'mail', 'unknown'].includes(row.found.via))
      assert.equal(typeof row.found.via_label, 'string')
    }
  }
  // strategy-only and contact-only roles are not jobs
  assert.ok(!seen.has('2026-10-21-example-job-1'))
  assert.equal(seen.size, 19)
})

test('032 S4: stages and tabs follow the timeline, and the counts line up with timeline status where they overlap', () => {
  const root = fixture()
  const { events } = readTimeline(join(root, 'campaign', 'timeline.jsonl'))
  const status = roleStatus(events, {}, NOW)
  const tabs = Object.fromEntries(readJobs(root, { now: NOW }).tabs.map((t) => [t.id, t.count]))
  const row = (tab, id) => readJobs(root, { tab, now: NOW }).rows.find((r) => r.app_id === id)

  // Waiting roles are in Sent; saved roles in Later; Plan 035: an offer is heard back in both Jobs and timeline status,
  // and strategy-only notes are not roles in either.
  assert.equal(tabs.sent, status.counts.waiting)
  assert.equal(tabs.later, status.counts.saved)
  assert.equal(tabs.back, status.counts.replied)
  assert.equal(tabs.aside, status.counts.held + status.counts.skipped + status.counts.closed)
  // APPLY/MAYBE roles not yet sent are New (checked today) or Worth it (checked earlier), or Getting ready once drafted/packed.
  assert.equal(status.counts.to_send, 1 + tabs.worth + tabs.ready)
  assert.equal(status.counts.other, 0)

  assert.equal(row('new', '2026-12-14-new-analyst').stage, 'checked')
  assert.equal(row('worth', '2026-12-12-worth-analyst').stage, 'checked')
  assert.equal(row('ready', '2026-12-13-drafted-analyst').stage, 'drafted')
  assert.equal(row('ready', '2026-12-10-packed-support').stage, 'packed')
  assert.equal(row('sent', '2026-12-09-sent-analyst').stage, 'sent')
  assert.equal(row('back', '2026-12-08-back-task').stage, 'heard_back')
  assert.equal(row('back', '2026-12-07-interview-analyst').stage, 'interview')
  assert.equal(row('back', '2026-12-06-offer-analyst').stage, 'offer')
  assert.equal(row('later', '2026-12-05-later-analyst').stage, 'checked')
  assert.equal(row('aside', '2026-12-04-held-analyst').ended.kind, 'not_for_me')
  assert.equal(row('aside', '2026-12-04-held-analyst').ended.label, 'Not for you')
  assert.equal(row('aside', '2026-12-03-held-generic').ended.kind, 'held')
  assert.equal(row('aside', '2026-12-03-held-generic').ended.label, 'Put aside')
  assert.equal(row('aside', '2026-12-02-skipped-analyst').ended.kind, 'not_for_me')
  assert.equal(row('aside', '2026-12-01-rejected-analyst').ended.kind, 'rejected')
  assert.equal(row('aside', '2026-12-01-rejected-analyst').stage, 'sent')
  assert.equal(row('aside', '2026-11-30-closed-analyst').ended.kind, 'closed')
  assert.equal(row('aside', '2026-11-30-closed-analyst').ended.label, 'You moved on')
  assert.equal(row('aside', '2026-12-13-stopped-engineer').ended.kind, 'not_for_me')
})

test('032 S4: inbox roles become found rows in New with a derived app_id, matched to the timeline by URL so none is duplicated', () => {
  const root = fixture()
  const r = readJobs(root, { tab: 'new', now: NOW })
  const checkout = r.rows.find((x) => x.company === 'example-site-6.test')
  assert.ok(checkout)
  assert.equal(checkout.app_id, inboxAppId('2026-12-14', 'example-site-6.test', 'Data Analyst, Operations Analytics'))
  assert.equal(checkout.app_id, '2026-12-14-example-site-6-test-data-analyst-operations-analytics')
  assert.equal(checkout.stage, 'found')
  assert.equal(checkout.stage_label, 'Found')
  assert.equal(checkout.stage_n, 1)
  assert.equal(checkout.tab, 'new')
  assert.equal(checkout.place, 'London')
  assert.equal(checkout.score, null)
  assert.equal(checkout.verdict, null)
  assert.equal(checkout.found.via, 'feed')
  assert.equal(checkout.found.on, '2026-12-14')
  assert.equal(checkout.found.when, '14 Dec')
  assert.equal(checkout.answer, 'Not checked yet.')
  // the inbox role that matches the timeline by URL is not shown as a second row
  const matchedRows = readJobs(root, { tab: 'worth', now: NOW }).rows.filter((x) => x.app_id === '2026-12-11-matched-analyst')
  assert.equal(matchedRows.length, 1)
  assert.equal(matchedRows[0].stage, 'checked')
  assert.ok(!r.rows.some((x) => x.url === 'https://boards.example/1'))
  // deterministic slug
  assert.equal(inboxAppId('2026-12-14', 'example-site-6.test', 'Data Analyst, Operations Analytics'), inboxAppId('2026-12-14', 'Example Site 6 Test', 'Data Analyst, Operations Analytics'))
})

test('032 S4: flags: past_72h, closes_soon, stopped_at_gate, asks_rtw; only the deadline and stopped flags are urgent', () => {
  const root = fixture()
  const worth = readJobs(root, { tab: 'worth', now: NOW }).rows.find((r) => r.app_id === '2026-12-12-worth-analyst')
  const worthFlags = Object.fromEntries(worth.flags.map((f) => [f.kind, f]))
  assert.equal(worthFlags.past_72h.urgent, true)
  assert.equal(worthFlags.past_72h.label, 'Past its 72 hours')
  assert.equal(worthFlags.closes_soon.urgent, true)
  assert.match(worthFlags.closes_soon.label, /16 Dec|15 Dec/)
  assert.equal(worth.closes, '2026-12-15T12:00:00Z')
  assert.match(worth.closes_when, /^Closes 15 Dec/)
  const stopped = readJobs(root, { tab: 'aside', now: NOW }).rows.find((r) => r.app_id === '2026-12-13-stopped-engineer')
  assert.ok(stopped.flags.some((f) => f.kind === 'stopped_at_gate' && f.urgent === true && f.label === 'Against your rules'))
  const funding = readJobs(root, { tab: 'new', now: NOW }).rows.find((r) => r.company === 'Exampleco31')
  assert.ok(funding.flags.some((f) => f.kind === 'asks_rtw' && f.urgent === false))
  for (const tab of TAB_IDS) {
    for (const row of readJobs(root, { tab, now: NOW }).rows) {
      for (const f of row.flags) {
        if (f.urgent) assert.ok(['past_72h', 'closes_soon', 'stopped_at_gate'].includes(f.kind), `${row.app_id} ${f.kind}`)
      }
    }
  }
})

test('032 S4: found.via comes from the timeline line, else the inbox index, else unknown', () => {
  const root = fixture()
  const row = (tab, id) => readJobs(root, { tab, now: NOW }).rows.find((r) => r.app_id === id)
  const owner = row('worth', '2026-12-12-worth-analyst')
  assert.deepEqual(owner.found, { on: '2026-12-11', when: '11 Dec', via: 'owner', via_label: 'From you', source: null })
  const board = row('sent', '2026-12-09-sent-analyst')
  assert.equal(board.found.via, 'board')
  assert.equal(board.found.via_label, 'Job board')
  assert.equal(board.found.source, 'board:indeed')
  const traverse = row('worth', '2026-12-11-matched-analyst')
  assert.equal(traverse.found.via, 'traverse')
  assert.equal(traverse.found.via_label, "Employer's own site")
  const unknown = row('worth', '2026-11-29-fit-analyst')
  assert.equal(unknown.found.via, 'unknown')
  assert.equal(unknown.found.via_label, 'Not recorded')
  assert.equal(unknown.found.source, null)
})

test('032 S4: found.via is inferred from the markdown inbox index when the score line has none', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-jobs-md-'))
  made.push(root)
  writePerson(root)
  const line = score('2026-11-28-md-analyst', '2026-11-28T10:00:00Z', { company: 'MDCo', role: 'Analyst', url: 'https://md.test/1', first_seen_at: '2026-11-28', found_via: undefined })
  delete line.found_via
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(line) + '\n')
  mkdirSync(join(root, 'campaign', 'watch', 'inbox'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', '2026-11-28.md'), '\n## 2026-11-28T09:00:00.000Z (1 boards, 1 new)\n- [ ] MDCo: Analyst | London | 1h old | found via traverse:md | https://md.test/1\n')
  const row = readJobs(root, { tab: 'worth', now: NOW }).rows.find((r) => r.app_id === '2026-11-28-md-analyst')
  assert.equal(row.found.via, 'traverse')
  assert.equal(row.found.source, 'traverse:md')
  assert.equal(row.found.on, '2026-11-28')
})

test('032 S4: a person\'s own hold line is a contact, not a job', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-jobs-contact-'))
  made.push(root)
  writePerson(root)
  const role = score('2026-12-12-real-analyst', '2026-12-12T10:00:00Z', { first_seen_at: '2026-12-12' })
  const contact = '2026-12-12-acme-person'
  const lines = [
    role,
    ev('hold/set', contact, '2026-12-13T10:00:00Z', { reason: 'No reply after the follow-up', contact_id: contact }),
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  mkdirSync(join(root, 'campaign', 'network', 'people'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'network', 'people', `${contact}.json`), JSON.stringify({ id: contact, name: 'Sam Person', company: 'Acme', apps: [] }))
  const all = TAB_IDS.flatMap((tab) => readJobs(root, { tab, now: NOW }).rows)
  assert.ok(all.some((r) => r.app_id === '2026-12-12-real-analyst'))
  assert.ok(!all.some((r) => r.app_id === contact))
})

test('032 S4: nextRun is 08:00 or 20:00 Europe/London, across midnight and British Summer Time', () => {
  assert.equal(nextRun(new Date('2026-12-14T06:00:00Z')).iso, '2026-12-14T08:00:00Z')
  assert.equal(nextRun(new Date('2026-12-14T09:20:00Z')).iso, '2026-12-14T20:00:00Z')
  assert.equal(nextRun(new Date('2026-12-14T21:00:00Z')).iso, '2026-12-15T08:00:00Z')
  const summer = nextRun(new Date('2026-07-01T09:00:00Z'), 'Europe/London')
  assert.equal(summer.iso, '2026-07-01T19:00:00Z')
  assert.equal(summer.when, '20:00')
})

test('032 S4: watch strip is graceful with no inbox JSON and uses the latest day when there are several', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-jobs-empty-'))
  made.push(root)
  writePerson(root)
  const r = readJobs(root, { now: NOW })
  assert.equal(r.watch.last_run, null)
  assert.equal(r.watch.last_run_when, null)
  assert.equal(r.watch.next_run, '2026-12-14T20:00:00Z')
  assert.deepEqual(r.watch.read, { boards: 0, sites: 0, notices: 0 })
  assert.equal(r.watch.found, 0)
  assert.deepEqual(r.tabs.map((t) => t.count), [0, 0, 0, 0, 0, 0, 0])
  writeWatchInbox(root, '2026-12-13', { run: 'evening', at: '2026-12-13T20:00:00Z', read: { boards: 100 }, roles: [], dropped: [] })
  writeWatchInbox(root, '2026-12-14', { run: 'morning', at: '2026-12-14T08:00:00Z', read: { boards: 194, sites: 15 }, roles: [{ company: 'A', role: 'B', url: 'https://a.test/1', source: 'ashby:a' }], dropped: [] })
  const w = readJobs(root, { now: NOW }).watch
  assert.equal(w.last_run, '2026-12-14T08:00:00Z')
  assert.equal(w.read.boards, 194)
  assert.equal(w.read.sites, 15)
  assert.equal(w.found, 1)
})

test('032 S4: A job detail for a timeline role: facts, story, applying, people and the after events', () => {
  const root = fixture()
  const sent = jobDetail(root, '2026-12-09-sent-analyst', { now: NOW })
  assert.equal(sent.app_id, '2026-12-09-sent-analyst')
  assert.equal(sent.company, 'Acme')
  assert.equal(sent.role, 'Data Analyst')
  assert.equal(sent.url, 'https://careers.acme.test/jobs/1')
  assert.equal(sent.first_seen_at, '2026-12-09')
  assert.equal(sent.stage, 'sent')
  assert.equal(sent.tab, 'sent')
  assert.equal(sent.ended, null)
  assert.deepEqual(sent.facts, [['Where', 'London'], ['Pay', 'Not given'], ['Closes', 'Not given'], ['Found', '9 Dec, from a job board']])
  assert.equal(sent.applying.site, 'Acme Careers')
  assert.equal(sent.applying.platform, 'eploy')
  assert.deepEqual(sent.applying.account, { exists: true, method: 'google', created: '2026-12-01' })
  assert.equal(sent.applying.mode, 'fill')
  assert.equal(sent.applying.mode_label, 'Filled and read back')
  assert.deepEqual(sent.applying.steps.map((s) => [s.state, s.text]), [['done', 'Filled and read back'], ['done', 'Sent']])
  assert.equal(sent.applying.steps[0].when, 'today')
  assert.match(sent.applying.steps[1].when, /^today, 08:00$/)
  assert.deepEqual(sent.people, ['2026-12-09-acme-hiring'])
  assert.deepEqual(sent.after, [])
  assert.deepEqual(sent.story.map((s) => s.text), ['Found on a job board', 'Checked: worth applying', 'Packed', 'Sent on 14 Dec'])

  const interview = jobDetail(root, '2026-12-07-interview-analyst', { now: NOW })
  assert.equal(interview.stage, 'interview')
  assert.equal(interview.after.length, 2)
  const [reply, booked] = interview.after
  assert.equal(reply.event, 'response/received')
  assert.equal(reply.kind_label, 'Interview')
  assert.equal(reply.text, 'Invited to an interview')
  assert.equal(booked.event, 'interview/scheduled')
  assert.equal(booked.kind_label, 'Invited')
  assert.equal(booked.on, '2026-12-12')
  assert.equal(booked.when, '12 Dec')
  assert.match(booked.text, /30-minute hiring manager interview on 17 Dec at London/)
  assert.deepEqual(booked.fields, { date: '2026-12-17T14:00:00Z', interviewer_role: 'hiring manager', location: 'London', duration_minutes: 30 })
  assert.ok(interview.story.some((s) => s.text === 'Interview scheduled for 17 Dec'))
})

test('032 S4: A job detail shows the assess chain in order, with todo for missing steps and the stopped-at-gates record', () => {
  const root = fixture()
  const d = jobDetail(root, '2026-12-13-stopped-engineer', { now: NOW })
  assert.equal(d.assess.verdict, 'fail')
  assert.equal(d.assess.stopped_at, 'gates')
  assert.deepEqual(d.assess.steps.map((s) => s.step), ['posting', 'form', 'facts', 'second', 'legitimacy', 'class', 'gates', 'evidence', 'score', 'against', 'review', 'commit'])
  assert.deepEqual(d.assess.steps.map((s) => s.result), ['pass', 'todo', 'pass', 'todo', 'pass', 'pass', 'fail', 'todo', 'todo', 'todo', 'todo', 'pass'])
  const gates = d.assess.steps.find((s) => s.step === 'gates')
  assert.equal(gates.label, 'Your rules')
  assert.equal(gates.detail, 'Stopped at place: no workplace given is not one of your places')
  assert.equal(gates.contested, null)
  assert.deepEqual(gates.gates.map((g) => [g.gate, g.label, g.result]), [['out_of_scope', 'Title', 'pass'], ['right_to_work', 'Right to work', 'pass'], ['place', 'Place', 'fail']])
  assert.ok(gates.gates.every((g) => !('contested' in g)))
  assert.equal(gates.record.step, 'gates')
  assert.equal(gates.file, 'campaign/applications/2026-12-13-stopped-engineer/assess/gates.json')
  assert.equal(gates.at, '2026-12-13T08:13:00Z')
  const facts = d.assess.steps.find((s) => s.step === 'facts')
  assert.match(facts.detail, /Data Engineer/)
  assert.match(facts.detail, /£43,811 a year/)
  assert.equal(facts.record.step, 'facts')
  const commit = d.assess.steps.find((s) => s.step === 'commit')
  assert.equal(commit.result, 'pass')
  assert.equal(commit.record.event, 'role/scored')
  assert.equal(commit.file, 'campaign/timeline.jsonl')
  assert.deepEqual(d.facts, [['Where', 'London'], ['Pay', '£43,811 a year'], ['Closes', 'Not given'], ['Found', '13 Dec, from the watch']])
  assert.ok(d.flags.some((f) => f.kind === 'stopped_at_gate'))
})

test('032 S4: an older fit-only role gives one step, fit', () => {
  const root = fixture()
  const d = jobDetail(root, '2026-11-29-fit-analyst', { now: NOW })
  assert.equal(d.assess.verdict, 'APPLY')
  assert.equal(d.assess.stopped_at, null)
  assert.equal(d.assess.steps.length, 1)
  const step = d.assess.steps[0]
  assert.equal(step.step, 'fit')
  assert.equal(step.label, 'The fit check')
  assert.equal(step.result, 'pass')
  assert.match(step.detail, /Worth applying; 2 of 2 requirements met/)
  assert.equal(step.record.verdict, 'APPLY')
  assert.equal(step.file, 'campaign/applications/2026-11-29-fit-analyst/fit.json')
  assert.equal(step.at, '2026-11-29T10:00:00Z')
})

test('032 S4: A job detail for a found inbox role derives the job, and nulls assess, applying and after', () => {
  const root = fixture()
  const id = inboxAppId('2026-12-14', 'example-site-6.test', 'Data Analyst, Operations Analytics')
  const d = jobDetail(root, id, { now: NOW })
  assert.equal(d.app_id, id)
  assert.equal(d.company, 'example-site-6.test')
  assert.equal(d.role, 'Data Analyst, Operations Analytics')
  assert.equal(d.url, 'https://jobs.ashbyhq.com/example-site-6.test/7c43')
  assert.equal(d.first_seen_at, '2026-12-14')
  assert.equal(d.stage, 'found')
  assert.equal(d.tab, 'new')
  assert.equal(d.ended, null)
  assert.equal(d.assess, null)
  assert.equal(d.applying, null)
  assert.deepEqual(d.after, [])
  assert.deepEqual(d.people, [])
  assert.deepEqual(d.facts, [['Where', 'London'], ['Pay', 'Not given'], ['Closes', 'Not given'], ['Found', '14 Dec, from the watch']])
  assert.deepEqual(d.story, [{ on: '2026-12-14', when: '14 Dec', text: 'Found by the watch' }])
  assert.equal(d.state, 'Not checked yet.')
  // a derived inbox id whose role is in the timeline by URL resolves to the timeline role
  const matched = jobDetail(root, inboxAppId('2026-12-14', 'Matched Co', 'Analyst'), { now: NOW })
  assert.equal(matched.app_id, '2026-12-11-matched-analyst')
  assert.equal(matched.stage, 'checked')
})

test('032 S4: A job detail refuses a bad id and an unknown role, and tolerates a missing posting or folder', () => {
  const root = fixture()
  assert.throws(() => jobDetail(root, '../../etc'), /not a role id/)
  assert.throws(() => jobDetail(root, '2026-12-05-nobody-here', { now: NOW }), /no role/)
  // a timeline role with no application folder at all: still a detail, with todo chain and no applying/after
  const bare = jobDetail(root, '2026-12-12-worth-analyst', { now: NOW })
  assert.equal(bare.stage, 'checked')
  assert.equal(bare.assess, null)
  assert.equal(bare.applying, null)
  assert.deepEqual(bare.after, [])
  assert.deepEqual(bare.people, [])
})

test('032 S4: A job detail opens a folder-only stopped role with its chain and stopped gate', () => {
  const root = fixture()
  const id = '2026-12-12-middlesex-data-engineer'
  const dir = join(root, 'campaign', 'applications', id)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), '# Posting\n\nSource: https://jobs.ac.uk/job/mdx\nFetched: 2026-12-12\n\n---\n\nData Engineer at Middlesex University. Location: London.\n')
  writeFileSync(join(dir, 'assess', 'facts.json'), JSON.stringify({
    schema: 'hax.assess/1', app_id: id, step: 'facts', ts: '2026-12-12T01:38:00Z', by: 'agent', model: 'deepseek-flash',
    data: {
      employer: { name: 'Middlesex University' }, title: 'Data Engineer',
      workplace: { kind: 'office', city: 'London' }, location: { city: 'London' }, place: { city: 'London', quote: 'Location: London' },
      pay: { min: null, max: null, unit: null }, hours: { per_week: null },
      duties: [{ text: 'Build data pipelines', type: 'build' }], requirements: [], needs_second: [],
    },
  }, null, 2))
  writeFileSync(join(dir, 'assess', 'gates.json'), JSON.stringify({
    schema: 'hax.assess/1', app_id: id, step: 'gates', ts: '2026-12-12T01:40:48Z', by: 'agent', model: 'deepseek-flash',
    data: {
      verdict: 'fail', stopped_at: 'place',
      gates: [
        { gate: 'out_of_scope', result: 'pass', detail: 'the title is not ruled out' },
        { gate: 'place', result: 'fail', detail: 'no workplace given is not one of your places (London) and is not remote in the UK' },
      ],
      open_questions: [], seniority: null, stopgap: null, form: 'not read', places: ['London'],
    },
  }, null, 2))
  const d = jobDetail(root, id, { now: NOW })
  assert.equal(d.stage, 'checked')
  assert.equal(d.company, 'Middlesex University')
  assert.equal(d.role, 'Data Engineer')
  assert.equal(d.assess.stopped_at, 'gates')
  const gatesStep = d.assess.steps.find((s) => s.step === 'gates')
  assert.equal(gatesStep.result, 'fail')
  assert.ok(gatesStep.gates.some((g) => g.gate === 'place' && g.result === 'fail'))
  assert.equal(gatesStep.file, `campaign/applications/${id}/assess/gates.json`)
  assert.ok(gatesStep.record, 'the raw record is there for Show the record')
  assert.ok(d.flags.some((f) => f.kind === 'stopped_at_gate' && f.urgent === true))
  assert.match(d.state, /^Stopped at the place gate: no workplace given/)
  assert.ok(d.story.some((s) => /Checked: stopped at a gate/.test(s.text)))
  assert.equal(d.applying, null)
})

test('032 S4: CLI hj jobs --json, a tab, a bad tab, and --help', () => {
  const root = fixture()
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: join(root, 'home') }
  delete env.HJ_DRY_RUN
  const cli = (...args) => spawnSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env })
  const now = '2026-12-14T09:20:00Z'
  const noTab = cli('jobs', '--json', '--now', now)
  assert.equal(noTab.status, 0, noTab.stderr)
  const noTabOut = JSON.parse(noTab.stdout)
  assert.deepEqual(Object.keys(noTabOut).sort(), ['at', 'tabs', 'watch'])
  const tab = cli('jobs', '--tab', 'new', '--json', '--now', now)
  assert.equal(tab.status, 0, tab.stderr)
  const tabOut = JSON.parse(tab.stdout)
  assert.equal(tabOut.rows.length, 3)
  assert.deepEqual(Object.keys(tabOut.rows[0]).sort(), ROW_KEYS)
  const plain = cli('jobs', '--tab', 'new', '--now', now)
  assert.equal(plain.status, 0, plain.stderr)
  assert.match(plain.stdout, /Jobs, /)
  assert.match(plain.stdout, /Watch: last looked 08:00/)
  const bad = cli('jobs', '--tab', 'bogus', '--json')
  assert.equal(bad.status, 1)
  assert.match(JSON.parse(bad.stdout).error, /is not a tab/)
  const badNow = cli('jobs', '--json', '--now', 'not-a-time')
  assert.equal(badNow.status, 1)
  assert.match(JSON.parse(badNow.stdout).error, /is not a time like/)
  const help = cli('jobs', '--help')
  assert.equal(help.status, 0)
  assert.match(help.stdout, /hj jobs/)
  assert.match(help.stdout, /--now <ISO time>/)
})

test('033 owner day: the watch note reads in plain words', async () => {
  const { watchNoteWords } = await import('../lib/jobs.mjs')
  assert.equal(watchNoteWords('KNOCKOUT? What is your eligibility to work in the UK?* I am a Citizen of the United Kingdom &...'), 'Its form asks about your right to work; Hax reads the question when it checks it.')
  assert.equal(watchNoteWords('already in the timeline: 2026-12-01-acme-x'), 'It is already in your search.')
  assert.equal(watchNoteWords(''), '')
})

test('Owner 23 Dec: a job that carries on an earlier application shows the link from both ends, in the story and as a link', () => {
  const root = fixture()
  const line = ev('role/linked', '2026-12-14-new-analyst', '2026-12-14T09:00:00Z', { links_to: '2026-12-06-offer-analyst', relation: 'continues', reason: 'The employer moved the hiring to a new posting' })
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(line) + '\n')
  const fresh = jobDetail(root, '2026-12-14-new-analyst', { now: NOW })
  assert.deepEqual(fresh.linked, [{ app_id: '2026-12-06-offer-analyst', company: 'Acme', role: 'Data Analyst', relation: 'continues', direction: 'from', words: 'Carries on your earlier application: Acme, Data Analyst', reason: 'The employer moved the hiring to a new posting' }])
  assert.ok(fresh.story.some((s) => s.text === 'Carries on your earlier application: Acme, Data Analyst'))
  const old = jobDetail(root, '2026-12-06-offer-analyst', { now: NOW })
  assert.deepEqual(old.linked.map((l) => [l.app_id, l.direction, l.words]), [['2026-12-14-new-analyst', 'to', 'Carried on in a newer application: NewCo, Data Analyst']])
  assert.ok(old.story.some((s) => s.text === 'Carried on in a newer application: NewCo, Data Analyst'))
  const plain = jobDetail(root, '2026-12-09-sent-analyst', { now: NOW })
  assert.deepEqual(plain.linked, [])
})

test('Owner 26 Dec: a job carried on in a newer posting is one job: the older row leaves the lists, its offer history reads on the newer row, and the older row still opens', () => {
  const root = fixture()
  // The worth role (first seen 11 Dec, so past its 72 hours on 14 Dec) carries on the offer role from 14 Dec.
  const line = ev('role/linked', '2026-12-12-worth-analyst', '2026-12-14T08:00:00Z', { links_to: '2026-12-06-offer-analyst', relation: 'continues', reason: 'The employer asked for a resubmit on the new posting' })
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(line) + '\n')
  const all = TAB_IDS_ALL.flatMap((tab) => readJobs(root, { tab, now: NOW }).rows.map((r) => r.app_id))
  assert.ok(!all.includes('2026-12-06-offer-analyst'), 'the carried-on job is not a second row')
  assert.ok(all.includes('2026-12-12-worth-analyst'))
  const head = readJobs(root, { tab: 'back', now: NOW }).rows.find((r) => r.app_id === '2026-12-12-worth-analyst')
  assert.ok(head, 'the offer history recorded on the earlier application shows on the newer one')
  assert.equal(head.stage, 'offer')
  assert.equal(head.answer, 'Offer received.')
  assert.ok(!(head.flags ?? []).some((f) => f.kind === 'past_72h'), 'the clock starts when the employer moved the hiring')
  const headDetail = jobDetail(root, '2026-12-12-worth-analyst', { now: NOW })
  assert.ok(headDetail.story.some((s) => s.text.startsWith('Earlier application: ')), 'the story names the earlier application')
  assert.ok(!readJobs(root, { tab: 'worth', now: NOW }).rows.some((r) => r.app_id === '2026-12-12-worth-analyst'))
  assert.equal(jobDetail(root, '2026-12-06-offer-analyst', { now: NOW }).linked[0].app_id, '2026-12-12-worth-analyst')
  const reposted = fixture()
  appendFileSync(join(reposted, 'campaign', 'timeline.jsonl'), JSON.stringify({ ...line, relation: 'reposted' }) + '\n')
  const both = TAB_IDS_ALL.flatMap((tab) => readJobs(reposted, { tab, now: NOW }).rows.map((r) => r.app_id))
  assert.ok(both.includes('2026-12-06-offer-analyst'), 'a repost applied to afresh keeps both jobs')
})

test('Owner 23 Dec: the Jobs universe leaves a carried-on job out of rows and timeline roles alike, and names it as carried', async () => {
  const { readRoleUniverse } = await import('../lib/jobs.mjs')
  const root = fixture()
  const before = readRoleUniverse(root, { now: NOW })
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(ev('role/linked', '2026-12-12-worth-analyst', '2026-12-14T08:00:00Z', { links_to: '2026-12-06-offer-analyst', relation: 'continues', reason: 'Resubmit on the new posting' })) + '\n')
  const after = readRoleUniverse(root, { now: NOW })
  assert.equal(after.counts.total, before.counts.total - 1)
  assert.equal(after.timeline_roles, before.timeline_roles - 1)
  assert.equal(after.rows.filter((r) => r.source === 'timeline').length, after.timeline_roles)
  assert.deepEqual(after.carried, ['2026-12-06-offer-analyst'])
})

test('Owner 26 Dec: answering the offer on an earlier application keeps the answer on the newest one, so every view shows it', async () => {
  const root = fixture()
  const OLD = '2026-12-06-offer-analyst'
  const NEW = '2026-12-12-worth-analyst'
  appendFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(ev('role/linked', NEW, '2026-12-14T08:00:00Z', { links_to: OLD, relation: 'continues', reason: 'The employer asked for a resubmit on the new posting' })) + '\n')
  const { recordOfferAnswer, readOfferAnswers } = await import('../lib/offers.mjs')
  const out = recordOfferAnswer(root, { app_id: OLD, answer: 'accepted', by: 'owner', now: NOW })
  assert.equal(out.app_id, NEW)
  assert.equal(readOfferAnswers(root, NEW).answer, 'accepted')
  assert.equal(readOfferAnswers(root, OLD), null, 'the answer is not kept under the earlier application')
  const head = readJobs(root, { tab: 'back', now: NOW }).rows.find((r) => r.app_id === NEW)
  assert.equal(head.offer_answer, 'accepted')
  assert.equal(jobDetail(root, OLD, { now: NOW }).offer_answer, 'accepted', 'the earlier application still shows the same hiring answer')
})
