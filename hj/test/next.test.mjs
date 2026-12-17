// Plan 012.6 slices 4 and 5: shorter default output, plain role counts, and `hj next`, which names each role's next
// step from the timeline and the role folders. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson, TEST_MODEL } from './helpers.mjs'
import { findRoot } from '../lib/root.mjs'
import { usableView, usable } from '../lib/model.mjs'
import { roleStates } from '../lib/timeline.mjs'
import { nextSteps, asNextText, forAgent } from '../lib/next.mjs'
import { brief, asBriefText } from '../lib/state.mjs'
import { hiringManagerRoute } from '../lib/contact.mjs'

const REAL = findRoot(join(import.meta.dirname, '..', '..'))
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

test('S4: model usable gives a summary by default, a few thousand characters at most, with the same total', () => {
  const full = usable(REAL)
  const s = usableView(REAL)
  assert.equal(s.total, full.items.length)
  assert.ok(!s.items, 'no list of values by default')
  assert.ok(s.by_type.experience > 0 && s.by_usage.usable > 0)
  assert.ok(JSON.stringify(s).length < 3000, `summary is ${JSON.stringify(s).length} characters`)
  assert.match(s.hint, /--type|--theme|model find|--all/)
})

test('S4: --type, --theme and --all narrow or widen the list', () => {
  const full = usable(REAL)
  const exp = usableView(REAL, { type: 'experience' })
  assert.ok(exp.items.length > 0 && exp.items.every((i) => i.path.startsWith('experience/')))
  const ev = usableView(REAL, { theme: 'evaluation' })
  assert.ok(ev.items.length > 0 && ev.items.every((i) => i.path.includes('#')), 'a theme names details')
  assert.equal(usableView(REAL, { all: true }).items.length, full.items.length)
})

const L = (e) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', ...e })
function campaign(lines, { now = '2026-11-20T12:00:00Z', folders = {}, inbox = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-next-'))
  made.push(root)
  const m = writePerson(root)
  writeFileSync(join(root, m.paths.timeline), lines.map(L).join('\n') + '\n')
  for (const [app, files] of Object.entries(folders)) {
    const dir = join(root, m.paths.applications, app)
    mkdirSync(join(dir, 'send'), { recursive: true })
    for (const [f, body] of Object.entries(files)) writeFileSync(join(dir, f), body)
  }
  if (inbox) {
    mkdirSync(join(root, m.paths.watch_inbox), { recursive: true })
    writeFileSync(join(root, m.paths.watch_inbox, `${now.slice(0, 10)}.md`), inbox)
  }
  return { root, now: new Date(now) }
}
const scored = (app, verdict, ts, extra = {}) => ({ ts, event: 'role/scored', app_id: app, company: 'X', role: 'Y', url: `https://x.example/${app}`, first_seen_at: ts.slice(0, 10), track: 't', verdict, score: 70, ...extra })

const EVENTS = [
  scored('2026-11-20-a-open', 'APPLY', '2026-11-20T09:00:00Z'),
  scored('2026-11-16-b-late', 'APPLY', '2026-11-16T09:00:00Z'),
  scored('2026-11-19-c-packed', 'APPLY', '2026-11-19T09:00:00Z'),
  scored('2026-11-19-d-filled', 'MAYBE', '2026-11-19T10:00:00Z'),
  scored('2026-11-10-e-sent', 'APPLY', '2026-11-10T09:00:00Z'),
  { ts: '2026-11-10T12:00:00Z', event: 'application/submitted', app_id: '2026-11-10-e-sent', submitted_at: '2026-11-10', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-10' },
  scored('2026-11-01-f-old', 'APPLY', '2026-11-01T09:00:00Z'),
  { ts: '2026-11-01T12:00:00Z', event: 'application/submitted', app_id: '2026-11-01-f-old', submitted_at: '2026-11-01', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-01' },
  { ts: '2026-11-02T08:00:00Z', event: 'response/received', app_id: '2026-11-01-f-old', kind: 'acknowledged', received_at: '2026-11-02' },
  scored('2026-11-12-g-task', 'APPLY', '2026-11-12T09:00:00Z'),
  { ts: '2026-11-12T12:00:00Z', event: 'application/submitted', app_id: '2026-11-12-g-task', submitted_at: '2026-11-12', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-12' },
  { ts: '2026-11-19T08:00:00Z', event: 'response/received', app_id: '2026-11-12-g-task', kind: 'task', received_at: '2026-11-19', deadline: '2026-11-22' },
  scored('2026-11-18-h-skip', 'SKIP', '2026-11-18T09:00:00Z'),
  scored('2026-11-18-i-corrected', 'APPLY', '2026-11-18T09:00:00Z'),
  { ts: '2026-11-18T10:00:00Z', event: 'timeline/corrected', app_id: '2026-11-18-i-corrected', corrects_ts: '2026-11-18T09:00:00Z', corrects_event: 'role/scored', reason: 'residence gate', set: { verdict: 'SKIP' } },
  scored('2026-11-14-k-rejected', 'APPLY', '2026-11-14T09:00:00Z'),
  { ts: '2026-11-14T12:00:00Z', event: 'application/submitted', app_id: '2026-11-14-k-rejected', submitted_at: '2026-11-14', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-14' },
  { ts: '2026-11-17T08:00:00Z', event: 'response/received', app_id: '2026-11-14-k-rejected', kind: 'rejection', received_at: '2026-11-17' },
  scored('2026-11-05-j-closed', 'APPLY', '2026-11-05T09:00:00Z'),
  { ts: '2026-11-06T09:00:00Z', event: 'outcome/recorded', app_id: '2026-11-05-j-closed', outcome: 'rejection', reason: 'r' },
]

test('S4: roleStates puts every role in one plain state', () => {
  const s = Object.fromEntries(roleStates(EVENTS, new Date('2026-11-20T12:00:00Z')).map((r) => [r.app_id, r.state]))
  assert.deepEqual(s, {
    '2026-11-20-a-open': 'to_send', '2026-11-16-b-late': 'to_send', '2026-11-19-c-packed': 'to_send', '2026-11-19-d-filled': 'to_send',
    '2026-11-10-e-sent': 'waiting', '2026-11-01-f-old': 'waiting', '2026-11-12-g-task': 'replied',
    '2026-11-18-h-skip': 'skipped', '2026-11-18-i-corrected': 'skipped', '2026-11-05-j-closed': 'closed', '2026-11-14-k-rejected': 'closed',
  })
})

test('S4: the brief says how many roles wait on what, in one plain line', () => {
  const c = campaign(EVENTS)
  const text = asBriefText(brief(c.root, { now: c.now }))
  assert.match(text, /Roles: 11: 1 new, 3 worth a look \(1 past the 72-hour deadline\), 0 getting ready, 2 sent and waiting for a reply, 1 heard back, 2 skipped, 0 in the bin, 2 closed\./)
  assert.doesNotMatch(text, /in other states/)
})

test('S5: next names each role\'s next step, most urgent first', () => {
  const fill = JSON.stringify({ schema: 'hax.fill/1', app_id: '2026-11-19-d-filled', filled_at: '2026-11-20T09:30:00Z', fields: [] })
  const c = campaign(EVENTS, { folders: { '2026-11-19-c-packed': {}, '2026-11-19-d-filled': { 'fill.json': fill } } })
  const r = nextSteps(c.root, { now: c.now })
  const by = Object.fromEntries(r.steps.map((s) => [s.app_id, s]))
  assert.match(by['2026-11-12-g-task'].step, /task.*2026-11-22/)
  assert.match(by['2026-11-16-b-late'].step, /past the 72-hour deadline/)
  assert.match(by['2026-11-20-a-open'].step, /pack/)
  assert.match(by['2026-11-19-c-packed'].step, /packed.*owner/)
  assert.match(by['2026-11-19-d-filled'].step, /form filled.*Submit|refill/)
  assert.match(by['2026-11-01-f-old'].step, /no reply in 19 days/)
  assert.match(by['2026-11-10-e-sent'].step, /waiting/)
  assert.equal(by['2026-11-18-h-skip'], undefined, 'a skipped role has no next step')
  assert.equal(by['2026-11-05-j-closed'], undefined)
  assert.equal(by['2026-11-14-k-rejected'], undefined, 'a rejection by reply closes the role')
  assert.equal(r.steps[0].app_id, '2026-11-12-g-task', 'a deadline from a reply comes first')
  assert.equal(r.steps[1].app_id, '2026-11-16-b-late')
  const text = asNextText(r)
  assert.ok(text.split('\n').length < 20)
})

test('S5: a reply with no deadline and nothing since for a week is a loose end to close, not a step to prepare', () => {
  // The Fast Stream case (2026-11-20): an invitation logged on 2 Nov, the window missed, the owner's "log it as missed"
  // written as an observation, so the role looked live for 18 days.
  const app = '2026-10-21-old-screen'
  const events = [...EVENTS, scored(app, 'APPLY', '2026-10-21T09:00:00Z'),
    { ts: '2026-11-01T21:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-11-01', treatment: 'T1', source: 'site', first_seen_at: '2026-10-21' },
    { ts: '2026-11-02T12:00:00Z', event: 'response/received', app_id: app, kind: 'screen', received_at: '2026-11-02' },
    { ts: '2026-11-08T23:00:00Z', event: 'strategy/observed', app_id: app, observation: 'window missed' }]
  const c = campaign(events)
  const step = nextSteps(c.root, { now: c.now }).steps.find((x) => x.app_id === app)
  assert.match(step.step, /nothing logged for 11 days.*outcome\/recorded/)
  assert.ok(step.rank >= 5, 'after the steps that are live')
})

test('a reply after the interview was booked keeps the booked date (Anabas, 2026-11-30)', () => {
  // The interview/scheduled line came first, then the invitation mail was logged as a reply with no date, so the role
  // showed an interview with no time in HaxApp's Waiting for you.
  const app = '2026-11-15-booked'
  const events = [...EVENTS, scored(app, 'APPLY', '2026-11-15T09:00:00Z'),
    { ts: '2026-11-16T09:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-11-16', treatment: 'T1', source: 'site', first_seen_at: '2026-11-15' },
    { ts: '2026-11-18T09:00:00Z', event: 'interview/scheduled', app_id: app, stage: 'intro_call', date: '2026-11-24T11:15:00Z', interviewer_role: 'recruiter' },
    { ts: '2026-11-19T09:00:00Z', event: 'response/received', app_id: app, kind: 'interview', received_at: '2026-11-17' }]
  const c = campaign(events)
  const step = nextSteps(c.root, { now: c.now }).steps.find((x) => x.app_id === app)
  assert.equal(step.due, '2026-11-24T11:15:00Z')
  assert.equal(step.rank, 0)
})

test('an interview whose date has passed waits for the outcome, below the live steps (Mitie, 2026-11-30)', () => {
  const app = '2026-11-10-done'
  const events = [...EVENTS, scored(app, 'APPLY', '2026-11-10T09:00:00Z'),
    { ts: '2026-11-11T09:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-11-11', treatment: 'T1', source: 'site', first_seen_at: '2026-11-10' },
    { ts: '2026-11-12T09:00:00Z', event: 'interview/scheduled', app_id: app, stage: 'hiring_manager', date: '2026-11-18T12:00', interviewer_role: 'manager' },
    { ts: '2026-11-19T09:00:00Z', event: 'strategy/observed', app_id: app, observation: 'waiting for their call' }]
  const c = campaign(events)
  const r = nextSteps(c.root, { now: c.now })
  const step = r.steps.find((x) => x.app_id === app)
  assert.equal(step.due, null, 'a past date is not a deadline')
  assert.ok(step.rank >= 5, 'after the steps that are live')
  assert.match(step.step, /was on 2026-11-18T12:00.*outcome\/recorded/)
  assert.notEqual(r.steps[0].app_id, app)
})

test('S5: next counts today\'s inbox roles nobody has scored', () => {
  const inbox = ['## run', `- [ ] X: Y | London | https://x.example/2026-11-20-a-open`, '- [ ] Z: Cleaner | London | 37.5 h/wk | https://z.example/1', '- [ ] Z: Cleaner | London | 37.5 h/wk | https://z.example/1', '- [ ] Z: Porter | London | already in the timeline: q, role/scored (SKIP) | https://z.example/2'].join('\n')
  const c = campaign(EVENTS, { inbox })
  const r = nextSteps(c.root, { now: c.now })
  assert.equal(r.inbox.unscored, 1)
  assert.match(asNextText(r), /1 role in today's inbox not scored yet/)
  // DSH proof run, 2026-11-20: matching the inbox against the timeline by eye was the one place a script was wanted.
  assert.deepEqual(r.inbox.roles.map((x) => x.url), ['https://z.example/1'])
  // Tidy (2026-12-01): the text gives the count and where they are; the roles stay in the JSON for the agent.
  assert.doesNotMatch(asNextText(r), /Z: Cleaner/)
  assert.match(asNextText(r), /hj next --json lists them/)
})

// Plan 013 S3b (2026-11-25): a sent career role with no hiring manager linked says so in its step, so finding one no
// longer depends on the pack skill being read.
test('013 S3b: a sent career APPLY role with no linked contact names the hiring-manager step; a linked one, a hands-on one and a MAYBE do not', () => {
  const ev = [
    scored('2026-11-18-m-nocontact', 'APPLY', '2026-11-18T09:00:00Z', { track: 't_ai' }),
    { ts: '2026-11-18T12:00:00Z', event: 'application/submitted', app_id: '2026-11-18-m-nocontact', submitted_at: '2026-11-18', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-18' },
    scored('2026-11-18-n-linked', 'APPLY', '2026-11-18T09:00:00Z', { track: 't_ai' }),
    { ts: '2026-11-18T12:00:00Z', event: 'application/submitted', app_id: '2026-11-18-n-linked', submitted_at: '2026-11-18', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-18' },
    scored('2026-11-18-o-handson', 'APPLY', '2026-11-18T09:00:00Z', { track: 't_operations' }),
    { ts: '2026-11-18T12:00:00Z', event: 'application/submitted', app_id: '2026-11-18-o-handson', submitted_at: '2026-11-18', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-18' },
    scored('2026-11-18-p-maybe', 'MAYBE', '2026-11-18T09:00:00Z', { track: 't_ai' }),
    scored('2026-11-18-q-notrack', 'APPLY', '2026-11-18T09:00:00Z', { track: undefined }),
    { ts: '2026-11-18T12:00:00Z', event: 'application/submitted', app_id: '2026-11-18-q-notrack', submitted_at: '2026-11-18', treatment: 'T1', source: 'eploy', first_seen_at: '2026-11-18' },
    { ts: '2026-11-18T12:00:00Z', event: 'application/submitted', app_id: '2026-11-18-p-maybe', submitted_at: '2026-11-18', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-18' },
  ]
  const c = campaign(ev)
  // Plan 013.5 A4: the step follows the profile's kind, so the campaign needs its profiles (t_ai office, t_operations
  // hands-on). The no-track role's title, "Y", routes nowhere, so it gets no step either.
  const meta = { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }
  writeFileSync(join(c.root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/w': { id: 'experience/w', values: { title: 'W' }, meta, history: [] } }, changes: [] }))
  mkdirSync(join(c.root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(c.root, 'campaign', 'cv', 'a.md'), '# CV\n')
  writeFileSync(join(c.root, 'campaign', 'profiles.json'), JSON.stringify({ schema: 'hax.profiles/1',
    gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing' } },
    profiles: [
      { id: 'ai', name: 'AI', kind: 'office', covers: ['AI Engineer'], lead_with: ['experience/w'], cv: ['a.md'], from_tracks: ['t_ai'] },
      { id: 'clean', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], lead_with: ['experience/w'], cv: ['a.md'], from_tracks: ['t_operations'] },
    ] }))
  const people = join(c.root, 'campaign', 'network', 'people')
  mkdirSync(people, { recursive: true })
  writeFileSync(join(people, 'p.json'), JSON.stringify({ schema: 'hax.contact/1', id: 'p', name: 'P', role: 'CTO', company: 'N', kind: 'hiring_manager', apps: ['2026-11-18-n-linked'], stage: 'requested', history: [] }))
  const by = Object.fromEntries(nextSteps(c.root, { now: c.now }).steps.map((s) => [s.app_id, s]))
  assert.match(by['2026-11-18-m-nocontact'].step, /waiting for a reply.*no hiring manager linked/)
  assert.match(by['2026-11-18-m-nocontact'].step, /no hiring manager linked: hj contact route 2026-11-18-m-nocontact$/)
  assert.ok(by['2026-11-18-m-nocontact'].rank < 6, 'shown as a step, not counted as waiting')
  for (const a of ['2026-11-18-n-linked', '2026-11-18-o-handson', '2026-11-18-p-maybe', '2026-11-18-q-notrack']) {
    assert.doesNotMatch(by[a].step, /hiring manager/, a)
    assert.equal(by[a].rank, 6, a)
  }
})

// Plan 013.5 I (013 S3b moved here, 2026-11-27): the step is for every live career APPLY role, sent or still to send,
// and it gives the company route: the people search by the LinkedIn company id when the employer's site record has one.
test('013.5 I: a to-send career APPLY role names the hiring-manager step too, with the company search when the id is known', () => {
  const ev = [
    scored('2026-11-19-accurx-ai-engineer', 'APPLY', '2026-11-19T09:00:00Z', { track: 't_ai', company: 'AccuRx' }),
    scored('2026-11-19-adthena-ai-engineer', 'APPLY', '2026-11-19T09:00:00Z', { track: 't_ai', company: 'Adthena' }),
    scored('2026-11-19-unknown-ai-engineer', 'APPLY', '2026-11-19T09:00:00Z', { track: 't_ai', company: 'Nowhere Co' }),
    scored('2026-11-19-clean-cleaner', 'APPLY', '2026-11-19T09:00:00Z', { track: 't_operations', company: 'OCS' }),
  ]
  const c = campaign(ev)
  const meta = { default: { source: 'source/x', status: 'user_reported', usage: 'usable' } }
  writeFileSync(join(c.root, TEST_MODEL), JSON.stringify({ schema: 'hax.model/3', revision: 18, themes: [], objects: { 'experience/w': { id: 'experience/w', values: { title: 'W' }, meta, history: [] } }, changes: [] }))
  mkdirSync(join(c.root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(c.root, 'campaign', 'cv', 'a.md'), '# CV\n')
  writeFileSync(join(c.root, 'campaign', 'profiles.json'), JSON.stringify({ schema: 'hax.profiles/1',
    gates: { hands_on: { min_hours_per_week: 20, min_hourly_rate_gbp: 14, zero_hour_contract: 'refuse', licence: 'name_missing' } },
    profiles: [
      { id: 'ai', name: 'AI', kind: 'office', covers: ['AI Engineer'], lead_with: ['experience/w'], cv: ['a.md'], from_tracks: ['t_ai'] },
      { id: 'clean', name: 'Cleaning', kind: 'hands_on', covers: ['Cleaner'], lead_with: ['experience/w'], cv: ['a.md'], from_tracks: ['t_operations'] },
    ] }))
  mkdirSync(join(c.root, 'campaign', 'sites'), { recursive: true })
  writeFileSync(join(c.root, 'campaign', 'sites', 'employers.json'), JSON.stringify({ employers: [
    { name: 'AccuRx Limited', kind: 'employer', linkedin: 'http://www.linkedin.com/company/accurx', linkedin_company_id: '12892742' },
    { name: 'Adthena Ltd', kind: 'employer', linkedin: 'http://www.linkedin.com/company/adthena' },
  ] }))
  const by = Object.fromEntries(nextSteps(c.root, { now: c.now }).steps.map((s) => [s.app_id, s]))
  // Tidy (2026-12-01): next names the step and the tool; the route itself is the contact tool's.
  assert.match(by['2026-11-19-accurx-ai-engineer'].step, /no hiring manager linked: hj contact route 2026-11-19-accurx-ai-engineer$/)
  assert.doesNotMatch(by['2026-11-19-accurx-ai-engineer'].step, /linkedin/)
  assert.doesNotMatch(by['2026-11-19-clean-cleaner'].step, /hiring manager/)
  const route = (app) => hiringManagerRoute(c.root, app).route
  assert.match(route('2026-11-19-accurx-ai-engineer'), /currentCompany=%5B%2212892742%22%5D/)
  assert.match(route('2026-11-19-adthena-ai-engineer'), /linkedin\.com\/company\/adthena.*Search more employees.*hj site set "Adthena Ltd" linkedin_company_id=/)
  assert.match(route('2026-11-19-unknown-ai-engineer'), /find one by the company route/)
  assert.match(route('2026-11-19-unknown-ai-engineer'), /hj contact add --kind hiring_manager --found-via company_people --app 2026-11-19-unknown-ai-engineer/)
  assert.throws(() => hiringManagerRoute(c.root, '2026-11-19-nope'), /no role 2026-11-19-nope/)
})

test('013 S7: contacts may be found at an event, in a job thread or from a funding round', async () => {
  const { FOUND_VIA } = await import('../lib/contact.mjs')
  for (const v of ['event', 'job_thread', 'funding_round']) assert.ok(FOUND_VIA.includes(v), v)
})

test('tidy: the agent is handed the steps to act on and saved roles; quiet waiting roles are counted, not listed', () => {
  const r = { at: 'x', steps: [{ app_id: 'a', state: 'to_send', rank: 3 }, { app_id: 'b', state: 'waiting', rank: 6 }, { app_id: 'c', state: 'saved', rank: 7 }], inbox: {}, counts: {} }
  const out = forAgent(r)
  assert.deepEqual(out.steps.map((s) => s.app_id), ['a', 'c'])
  assert.equal(out.waiting_quiet, 1)
})
