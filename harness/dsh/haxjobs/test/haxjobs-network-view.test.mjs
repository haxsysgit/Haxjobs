// Network's view shaping: everyone in one People list, grouped by whose move it is, with where each person came from,
// the filters they match, and the same way in and contact routes as A job for people tied to a job.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shapeNetwork } from '../hj-shell/app/v3/network.js'
import { shapePeople, rowWord, statusOf, wayStep, subline, personStory, sourceWords, companyOf, titleFromAppId, dueWords, initials, day, SECTIONS, FILTERS, filterOptions, rowSecondLine } from '../hj-shell/app/v3/networkView.js'

const TODAY = '2026-12-15'
const APP = '2026-11-22-acme-product-engineer'
const contact = (id, over) => ({
  schema: 'hax.contact/1', id, name: 'Ann Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager',
  found: { via: 'company_people', reason: 'leads the team the job sits in', on: '2026-11-22' },
  connected: false, apps: [], stage: 'found', history: [{ stage: 'found', at: '2026-11-22T10:00:00Z' }], next: null, ...over,
})
const roles = [{ app_id: APP, company: 'Acme', role: 'Product Engineer' }]
const ways = [{
  app_id: APP, company: 'Acme', title: 'Product Engineer', state: 'open',
  plan: { first_contact: 'a1', channel: 'connection_request', opener: 'Hi Ann, your post on review agents stuck with me.', why: 'Ann leads the team.' },
  people: [{ id: 'a1', reach: { email: { address: 'ann@acme.test', guessed: true }, socials: { linkedin: 'https://linkedin.test/ann' }, best: 'linkedin', best_label: 'LinkedIn' } }],
}]
const events = [{ id: 'ev1', name: 'London AI Meetup', date: '2026-12-20', speakers: ['Ben Talker'], why: 'Applied AI talks' }]

function fixture() {
  const people = { contacts: [
    contact('a1', { apps: [APP], stage: 'messaged', history: [{ stage: 'found', at: '2026-11-22T10:00:00Z' }, { stage: 'requested', at: '2026-11-23T10:00:00Z' }, { stage: 'requested', at: '2026-11-23T11:00:00Z' }, { stage: 'messaged', at: '2026-11-24T10:00:00Z' }], next: { action: 'follow up once if no reply', due: '2026-12-12' } }),
    contact('a2', { name: 'Al Second', role: 'Recruiter', kind: 'in_house_recruiter', apps: [APP] }),
    contact('b1', { name: 'Ben Talker', company: 'Beta', kind: 'senior_engineer', found: { via: 'event', reason: 'speaks on agents', on: '2026-12-01' }, stage: 'replied', next: { action: 'reply to Ben', due: '2026-12-20' } }),
    contact('c1', { name: 'Cat Waiting', company: 'Gamma', kind: 'agency_recruiter', found: { via: 'my_connection', reason: 'places AI engineers' }, stage: 'requested', next: { action: 'wait for the acceptance', due: '2026-12-20' } }),
    contact('d1', { name: 'Dee Community', company: 'Delta', kind: 'other', found: { via: 'community', reason: 'runs the London agents meetup' } }),
    contact('e1', { name: 'Eve Closed', company: 'Epsilon', stage: 'closed' }),
    contact('f1', { name: 'Fay Binned', company: 'Zeta', kind: 'founder', found: { via: 'people_search', reason: 'founder hiring' } }),
  ] }
  const network = shapeNetwork({ people, roles, agencies: [], events, wayins: { ways }, today: TODAY })
  return { network, rows: shapePeople(network, { ways, holds: [{ id: 'f1' }], today: TODAY }) }
}
const by = (rows, id) => rows.find((r) => r.id === id)

test('everyone is in one list, grouped by whose move it is, in the section order', () => {
  const { rows } = fixture()
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.id, r.group])), { a1: 'due', b1: 'talking', c1: 'waiting', a2: 'start', d1: 'start', e1: 'closed', f1: 'closed' })
  const order = SECTIONS.map((s) => s.key)
  const seen = rows.map((r) => order.indexOf(r.group))
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b))
  assert.equal(by(rows, 'f1').binned, true)
})

test('each person says where they came from and matches its filters', () => {
  const { rows } = fixture()
  assert.equal(by(rows, 'a1').source, 'For Product Engineer', 'the row already names the company')
  assert.equal(by(rows, 'b1').source, 'Speaking at London AI Meetup')
  assert.equal(by(rows, 'c1').source, 'Agency recruiter')
  assert.equal(by(rows, 'd1').source, 'From a community')
  assert.deepEqual([...by(rows, 'a1').filters].sort(), ['all', 'jobs', 'linkedin'])
  assert.ok(by(rows, 'b1').filters.has('events'))
  assert.ok(by(rows, 'c1').filters.has('recruiters') && by(rows, 'c1').filters.has('linkedin'))
  assert.ok(by(rows, 'd1').filters.has('communities'))
  assert.deepEqual(FILTERS.map((f) => f.id), ['all', 'jobs', 'linkedin', 'recruiters'])
  assert.deepEqual(FILTERS.map((f) => f.label), ['Everyone', 'From jobs', 'LinkedIn', 'Recruiters'])
})

test('stream C: the source select lists everyone and only sources that have people, with counts', () => {
  const { rows } = fixture()
  assert.deepEqual(filterOptions(rows).map((f) => [f.id, f.label, f.count]), [
    ['all', 'Everyone', 7], ['jobs', 'From jobs', 2], ['linkedin', 'LinkedIn', 5], ['recruiters', 'Recruiters', 2],
  ])
  const onlyAll = filterOptions([{ filters: new Set(['all']) }])
  assert.deepEqual(onlyAll.map((f) => [f.id, f.count]), [['all', 1]])
  assert.deepEqual(filterOptions([]).map((f) => [f.id, f.count]), [['all', 0]])
})

test('stream C: a person row\'s second line is the company only, else their role, else where they came from', () => {
  assert.equal(rowSecondLine({ company: 'Acme', name: 'Ann', role: 'Engineer', source: 'For Product Engineer' }), 'Acme')
  assert.equal(rowSecondLine({ company: '', name: 'Ann', role: 'Engineer', source: 'For Product Engineer' }), 'Engineer')
  assert.equal(rowSecondLine({ company: null, name: null, role: 'Engineer', source: 'From a community' }), 'Engineer')
  assert.equal(rowSecondLine({ company: null, name: 'Dee', role: '', source: 'From a community' }), 'From a community')
  assert.equal(rowSecondLine(null), '')
})

test('a person tied to a job carries the job, the way in and the same routes as A job', () => {
  const { rows } = fixture()
  const ann = by(rows, 'a1')
  assert.deepEqual(ann.wayJob, { appId: APP, title: 'Product Engineer', company: 'Acme', hasPlan: true, first: true })
  assert.match(ann.plan.opener, /review agents/)
  assert.equal(ann.reach.email.guessed, true)
  const al = by(rows, 'a2')
  assert.equal(al.wayJob.first, false)
  assert.equal(al.plan, null, 'only the person who goes first carries the opener')
  assert.equal(by(rows, 'c1').reach, null)
})

test('row words, the status sentence and the way-in step', () => {
  const { rows } = fixture()
  assert.equal(rowWord(by(rows, 'a1')), 'Messaged, no reply')
  assert.equal(rowWord(by(rows, 'b1')), 'Talking')
  assert.equal(rowWord(by(rows, 'c1')), 'Asked to connect')
  assert.equal(rowWord(by(rows, 'f1')), 'Binned')
  const s = statusOf(by(rows, 'a1'), TODAY)
  assert.equal(s.head, 'Hax messaged Ann Example on 24 Nov. No reply yet.')
  assert.equal(s.sub, 'Next step: follow up once if no reply.')
  assert.equal(s.due, 'Due 12 Dec, 3 days late.')
  assert.equal(s.late, true)
  assert.match(statusOf(by(rows, 'f1'), TODAY).head, /in the bin/)
  assert.equal(statusOf(by(rows, 'd1'), TODAY).head, 'Hax found Dee Community and has not reached out yet.')
  const unnamed = { ...by(rows, 'd1'), name: null, displayName: 'Engineering lead', company: 'Acme' }
  assert.equal(statusOf(unnamed, TODAY).head, 'Hax knows the role to look for at Acme, not a named person yet.')
  assert.equal(rowWord(unnamed), 'Name to find')
  assert.equal(wayStep(by(rows, 'd1')), 1)
  assert.equal(wayStep(by(rows, 'c1')), 2)
  assert.equal(wayStep(by(rows, 'a1')), 3)
  assert.equal(wayStep(by(rows, 'b1')), 4)
  assert.equal(wayStep(by(rows, 'e1')), 0)
})

test('the subline, the company around a person, a story and the small words', () => {
  const { network, rows } = fixture()
  assert.equal(subline(rows, network.eventsUpcoming, TODAY), '1 due now · 1 talking · 1 event in the next two weeks')
  const around = companyOf(rows, by(rows, 'a1'), network)
  assert.deepEqual(around.people.map((p) => p.id), ['a2'])
  assert.deepEqual(around.jobs.map((j) => j.appId), [APP])
  const story = personStory(by(rows, 'a1'))
  assert.match(story, /^Found through company people on 22 Nov\./)
  assert.equal((story.match(/Asked to connect/g) || []).length, 1, 'a repeated step is told once')
  assert.equal(sourceWords({ foundVia: 'public_source', jobs: [], events: [] }), 'Found in a public source')
  assert.equal(dueWords('2026-12-15', TODAY), 'today')
  assert.equal(dueWords('2026-12-14', TODAY), '1 day late')
  assert.equal(titleFromAppId('2026-11-17-brio-logic-ai-recruiter', 'Brio Logic'), 'AI recruiter')
  assert.equal(initials('Checkout.com'), 'CC')
  assert.equal(day('2026-11-23T18:59:29Z'), '23 Nov')
})

test('the shaped people carry no phone numbers or profile links from the people read', () => {
  const people = { contacts: [contact('x1', { phone: '07700 900123', profile_url: 'https://x.test/ann' })] }
  const network = shapeNetwork({ people, roles, agencies: [], events: [], today: TODAY })
  const text = JSON.stringify(shapePeople(network, { today: TODAY }), (k, v) => (v instanceof Set ? [...v] : v))
  assert.doesNotMatch(text, /07700|x\.test\/ann/)
})

test('034 S2: a person in People carries what they posted or built, with the day and a safe link', () => {
  const people = { contacts: [contact('a1', {
    apps: ['2026-11-22-acme-product-engineer'], stage: 'found',
    research: [
      { on: '2026-12-14', url: 'https://example.test/post', what: 'Wrote about running review agents on real tickets.' },
      { on: '2026-12-13', url: 'javascript:alert(1)', what: 'Email sam@acme.test or 07700 900123 for the talk notes.' },
    ],
  })] }
  const net = shapeNetwork({ people, roles, agencies: [], events: [], today: TODAY })
  const p = shapePeople(net, { today: TODAY }).find((r) => r.id === 'a1')
  assert.equal(p.research.length, 2)
  assert.equal(p.research[0].on, '2026-12-14')
  assert.equal(p.research[0].url, 'https://example.test/post')
  assert.equal(p.research[1].url, null)
  assert.match(p.research[1].what, /sam@acme\.test or 07700 900123/, 'what they wrote shows as written')
})

test('A job: its people in one sentence, the one who goes first leading, and the step of whoever is talking', async () => {
  const { peopleForJob, jobPeopleSummary } = await import('../hj-shell/app/v3/people.js')
  const { rows } = fixture()
  const mine = peopleForJob(rows, APP)
  assert.deepEqual(mine.map((p) => p.id), ['a1', 'a2'], 'Ann goes first, so she leads')
  const way = { state: 'open', next: { action: 'Send the email to Ann Example', due: '2026-12-14', owner: true } }
  const sum = jobPeopleSummary(way, mine, TODAY)
  assert.equal(sum.head, 'Ann Example goes first.')
  assert.equal(sum.next, 'Next step: send the email to Ann Example. Yours.')
  assert.equal(sum.late, true)
  assert.deepEqual([sum.action, sum.whose, sum.mark], ['Send the email to Ann Example', 'Yours', '1 day late'], 'the short form the section leads with')
  // Once Ann is talking, the plan's first message is not the next step any more: hers is.
  const talking = mine.map((p) => (p.id === 'a1' ? { ...p, stageKey: 'talking', next: { action: 'Reply to Ann', due: '2026-12-16' } } : p))
  const s = jobPeopleSummary(way, talking, TODAY)
  assert.equal(s.head, 'You are talking to Ann Example.')
  assert.equal(s.next, 'Next step: reply to Ann.', 'a contact step does not guess whose it is')
  assert.equal(s.late, false)
  assert.equal(jobPeopleSummary(way, [], TODAY).head, 'Hax has not found the people behind this job yet.')
  assert.equal(jobPeopleSummary({ state: 'binned' }, mine, TODAY).head, 'The people for this job are in the bin.')
})

test('a person found outside a job still shows their public work route', async () => {
  const { workRoute } = await import('../hj-shell/app/v3/network.js')
  assert.equal(workRoute(null), null)
  const r = workRoute({ email: { address: 'sam@acme.example', guessed: false, source: 'javascript:x' }, socials: { github: 'https://github.com/sam' }, best: 'linkedin_message' })
  assert.deepEqual(r.email, { address: 'sam@acme.example', guessed: false, source: null })
  assert.equal(r.best_label, 'LinkedIn message')
  assert.equal(workRoute({ email: { address: 'not an email 07700900123' } }), null)
})

test('033 owner day: a step more than a week late moves to its own folded section and the subline counts it', async () => {
  const { shapePeople: shape, subline: line, SECTIONS: secs, currentPerson: cur } = await import('../hj-shell/app/v3/networkView.js')
  const network = { people: [
    { id: 'p1', displayName: 'Pat Late', stageKey: 'found', due: '2026-11-20', appIds: [] },
    { id: 'p2', displayName: 'Sam Now', stageKey: 'found', due: '2026-12-14', appIds: [] },
  ], jobsById: {}, events: [] }
  const rows = shape(network, { today: TODAY })
  assert.deepEqual(Object.fromEntries(rows.map((r) => [r.id, r.group])), { p2: 'due', p1: 'stale' })
  assert.equal(secs.find((s) => s.key === 'stale').folded, true)
  assert.equal(line(rows, [], TODAY), '1 due now · 1 overdue', 'a count of nothing is not said')
  assert.equal(cur(rows).id, 'p2', 'the first person shown is one due now, not one weeks late')
})

test('033 owner day: a person tied only to jobs with no open way in has no step due', async () => {
  const { shapePeople: shape } = await import('../hj-shell/app/v3/networkView.js')
  const network = { people: [
    { id: 'h1', displayName: 'Dan Collector', stageKey: 'found', due: '2026-12-08', appIds: ['2026-12-09-humanoid-ai-data-collector'] },
    { id: 'k1', displayName: 'Kim Career', stageKey: 'found', due: '2026-12-14', appIds: ['2026-12-01-acme-engineer'] },
  ], jobsById: {}, events: [] }
  const ways = [{ app_id: '2026-12-01-acme-engineer', state: 'open', people: [] }]
  const rows = shape(network, { ways, today: TODAY })
  assert.equal(rows.find((r) => r.id === 'h1').group, 'start')
  assert.equal(rows.find((r) => r.id === 'h1').due, null)
  assert.equal(rows.find((r) => r.id === 'k1').group, 'due')
  // Without the way-in read nothing is dropped.
  assert.equal(shape(network, { ways: [], today: TODAY }).find((r) => r.id === 'h1').group, 'due')
})

test('16 Dec: a late wait for an acceptance is under Waiting on them, a late follow-up is due', async () => {
  const { shapePeople: shape } = await import('../hj-shell/app/v3/networkView.js')
  const network = { people: [
    { id: 'w1', displayName: 'Dan Asked', stageKey: 'asked', due: '2026-12-13', appIds: [] },
    { id: 'm1', displayName: 'Mo Messaged', stageKey: 'messaged', due: '2026-12-13', appIds: [] },
  ], jobsById: {}, events: [] }
  const rows = shape(network, { today: TODAY })
  assert.equal(rows.find((r) => r.id === 'w1').group, 'waiting')
  assert.equal(rows.find((r) => r.id === 'm1').group, 'due')
})
