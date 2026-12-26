// Shared Network shaping tests: pure fixtures in memory only. Also checks the shared shell's static wiring.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  STAGES, WAY_STEPS, KIND_LABELS, KIND_FILTERS, FOUND_VIA_LABELS, REG_LABELS,
  stageOf, kindGroup, kindLabel, scrubText, safeUrl, formatDue, jobLabel, shapeNetwork, todayInZone,
} from '../hj-shell/app/v3/network.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (path) => readFileSync(join(DIR, path), 'utf8')

function fixtures() {
  const people = {
    contacts: [
      {
        id: 'p1', name: 'Ada Lovelace', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager',
        profile_url: 'https://www.linkedin.com/in/ada', phone: '020 8852 7494', email: 'ada@acme.example',
        found: { via: 'event', reason: 'Met at Past Meetup', on: '2026-11-20' },
        connected: false, apps: ['a1', 'ghost'], stage: 'requested', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-11-20T09:00:00Z' }, { stage: 'requested', at: '2026-11-21T09:00:00Z' }],
        next: { action: 'wait for the acceptance', due: '2026-12-08' },
      },
      {
        id: 'p2', name: null, role: 'Recruiter', company: 'Acme', kind: 'in_house_recruiter',
        raw_email: 'raw@acme.example',
        found: { via: 'people_search', reason: 'Call 020 8852 7494 or email recruiter@acme.example', on: '2026-11-22' },
        connected: true, apps: ['a2'], stage: 'messaged', messages_without_reply: 1,
        history: [
          { stage: 'found', at: '2026-11-22T09:00:00Z' },
          { stage: 'connected', at: '2026-11-23T09:00:00Z' },
          { stage: 'messaged', at: '2026-11-24T09:00:00Z' },
          { stage: 'messaged', at: '2026-11-26T09:00:00Z' },
        ],
        next: { action: 'follow up once if no reply', due: '2026-12-09' },
      },
      {
        id: 'p3', name: 'Ben Boss', role: 'CTO', company: 'Beta Ltd', kind: 'founder',
        found: { via: 'company_people', reason: 'Founder of Beta Ltd', on: '2026-11-25' },
        connected: false, apps: [], stage: 'found', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-11-25T09:00:00Z' }],
        next: { action: 'send a connection request', due: '2026-12-15' },
      },
      {
        id: 'p4', name: 'Cara Closed', role: 'Senior Engineer', company: 'Acme', kind: 'senior_engineer',
        found: { via: 'public_source', reason: 'Engineer at Acme', on: '2026-11-10' },
        connected: false, apps: ['a1'], stage: 'closed', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-11-10T09:00:00Z' }, { stage: 'closed', at: '2026-11-15T09:00:00Z' }],
        next: null,
      },
      {
        id: 'p5', name: 'Dai Reply', role: 'Lead Engineer', company: 'Acme', kind: 'technical_lead',
        found: { via: 'my_connection', reason: 'LinkedIn connection', on: '2026-11-18' },
        connected: true, apps: ['a4'], stage: 'replied', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-11-18T09:00:00Z' }, { stage: 'replied', at: '2026-12-10T09:00:00Z' }],
        next: { action: 'answer the reply', due: '2026-12-15' },
      },
      {
        id: 'p6', name: 'Eve Event', role: 'Engineer', company: 'Delta', kind: 'senior_engineer',
        found: { via: 'event', reason: 'Met at Acme AI Night, talked about roles', on: '2026-12-15' },
        connected: false, apps: [], stage: 'found', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-12-15T09:00:00Z' }],
        next: { action: 'send a connection request', due: '2026-12-20' },
      },
      {
        id: 'p7', name: 'Fay Agency', role: 'Branch Consultant', company: 'Exampleco28', kind: 'agency_recruiter',
        found: { via: 'public_source', reason: 'Branch page', on: '2026-11-28' },
        connected: false, apps: [], stage: 'found', messages_without_reply: 0,
        history: [{ stage: 'found', at: '2026-11-28T09:00:00Z' }],
        next: { action: 'send a connection request', due: '2026-12-15' },
      },
    ],
  }
  const roles = {
    roles: {
      a1: { app_id: 'a1', company: 'Acme', role: 'Backend Engineer', score: 88, verdict: 'APPLY', url: 'https://x.test/a1' },
      a2: { app_id: 'a2', company: 'Acme', role: 'Data Engineer', score: 71, verdict: 'APPLY' },
      a3: { app_id: 'a3', company: 'Exampleco28', role: 'Kitchen Porter', score: 50, verdict: 'MAYBE' },
      a4: { app_id: 'a4', company: 'Acme', role: 'Staff Engineer', score: 80, verdict: 'APPLY' },
    },
  }
  const agencies = [
    {
      id: 'exampleco28-lewisham', agency: 'Exampleco28', branch: 'Lewisham', desks: ['cleaning', 'facilities'],
      phone: '020 8852 7494', email: 'lewisham@bluearrow.example', checked_at: '2026-11-30',
      checked_url: 'https://www.bluearrow.example/lewisham',
      registration: { status: 'registered', account: 'MyBlue (dai@example.com)', step: 'DBS cleared', documents_asked: ['passport', 'proof of address'] },
      calls: [
        { date: '2026-11-28', answered_by: 'Sam 07700 900123', said: 'Called 020 7946 0958; no roles yet', next_step: 'ring next week' },
        { date: '2026-11-30', answered_by: null, said: 'Put me forward for kitchen role', next_step: null },
      ],
      put_forward: ['a3'],
    },
    {
      id: 'acme-london', agency: 'Acme', branch: 'London', desks: [],
      phone: '020 7946 0000', email: null, checked_at: '2026-11-29', checked_url: null,
      registration: { status: 'none', account: null, step: null, documents_asked: [] },
      calls: [], put_forward: [],
    },
  ]
  const events = {
    file: 'campaign/events/upcoming.md', exists: true,
    events: [
      {
        id: '2026-12-20-winter-fair', date: '2026-12-20', date_text: 'Sun 20 Dec 2026', time: '11:00 to 15:00',
        name: 'Winter Fair', venue: 'London', link: 'https://luma.com/winter', listing: null,
        speakers: [], sponsors: [], hiring: null, hires: null, why: 'Meet people', details: 'A fair at Beta Ltd',
        cost: 'Free', found_via: 'the watch tower', found_on: '2026-12-03', slug: 'winter-fair',
        folder: null, files: [],
      },
      {
        id: '2026-12-01-past-meetup', date: '2026-12-01', date_text: 'Tue 1 Dec 2026', time: '18:00 to 20:00',
        name: 'Past Meetup', venue: 'London', link: 'https://luma.com/past', listing: null,
        speakers: [], sponsors: [], hiring: 'No hiring stated', hires: false, why: 'A past room', details: 'A meetup',
        cost: null, found_via: 'the watch tower', found_on: '2026-11-20', slug: 'past-meetup',
        folder: null, files: [],
      },
      {
        id: '2026-12-15-acme-ai-night', date: '2026-12-15', date_text: 'Tue 15 Dec 2026', time: '18:00 to 21:00',
        name: 'Acme AI Night', venue: 'London', link: 'https://luma.com/acme-night',
        listing: 'https://allai.events/event/acme-ai-night',
        speakers: ['Ada Lovelace'], sponsors: ['Acme'], hiring: 'Acme is hiring engineers', hires: true,
        why: 'Meet Acme engineers', details: 'Talks at Acme about agents', cost: 'Free',
        found_via: 'the watch tower', found_on: '2026-12-02', slug: 'acme-ai-night',
        folder: 'campaign/events/acme-ai-night', files: [{ name: 'notes.md', title: 'Notes' }],
      },
    ],
  }
  return { people, roles, agencies, events, today: '2026-12-15' }
}

test('network constants, stage mapping, kind groups and labels match the shared contract', () => {
  assert.deepEqual(STAGES.map((s) => [s.id, s.label]), [
    ['reach', 'To reach'], ['asked', 'Asked to connect'], ['messaged', 'Messaged'], ['talking', 'Talking'], ['closed', 'Closed'],
  ])
  assert.deepEqual(WAY_STEPS.map((s) => [s.id, s.label]), [
    ['found', 'People found'], ['asked', 'Asked to connect'], ['messaged', 'Messaged'], ['talking', 'Talking'], ['referral', 'Referral or interview'],
  ])
  assert.deepEqual(KIND_FILTERS.map((f) => f.label), ['All', 'Hiring manager', 'Recruiter', 'Engineer', 'Founder'])
  assert.deepEqual(REG_LABELS, { none: 'Not registered', started: 'Registering', registered: 'Registered' })
  assert.equal(KIND_LABELS.hiring_manager, 'Hiring manager')
  assert.ok(FOUND_VIA_LABELS.event)

  assert.deepEqual(stageOf('found'), { stageKey: 'reach', stageLabel: 'To reach', wayStep: 'found' })
  assert.deepEqual(stageOf('requested'), { stageKey: 'asked', stageLabel: 'Asked to connect', wayStep: 'asked' })
  assert.deepEqual(stageOf('connected'), { stageKey: 'asked', stageLabel: 'Asked to connect', wayStep: 'asked' })
  assert.deepEqual(stageOf('messaged'), { stageKey: 'messaged', stageLabel: 'Messaged', wayStep: 'messaged' })
  assert.deepEqual(stageOf('replied'), { stageKey: 'talking', stageLabel: 'Talking', wayStep: 'talking' })
  assert.deepEqual(stageOf('led_to'), { stageKey: 'talking', stageLabel: 'Talking', wayStep: 'referral' })
  assert.deepEqual(stageOf('closed'), { stageKey: 'closed', stageLabel: 'Closed', wayStep: null })
  assert.deepEqual(stageOf('mystery'), { stageKey: 'reach', stageLabel: 'To reach', wayStep: 'found' })

  assert.equal(kindGroup('hiring_manager'), 'hiring_manager')
  assert.equal(kindGroup('in_house_recruiter'), 'recruiter')
  assert.equal(kindGroup('agency_recruiter'), 'recruiter')
  assert.equal(kindGroup('technical_lead'), 'engineer')
  assert.equal(kindGroup('senior_engineer'), 'engineer')
  assert.equal(kindGroup('founder'), 'founder')
  assert.equal(kindGroup('other'), 'other')
  assert.equal(kindGroup('whatever'), 'other')
  assert.equal(kindLabel('hiring_manager'), 'Hiring manager')
  assert.equal(kindLabel('in_house_recruiter'), 'Recruiter')
  assert.equal(kindLabel('agency_recruiter'), 'Agency recruiter')
  assert.equal(kindLabel('technical_lead'), 'Technical lead')
  assert.equal(kindLabel('senior_engineer'), 'Engineer')
  assert.equal(kindLabel('founder'), 'Founder')
  assert.equal(kindLabel('whatever'), 'Contact')
})

test('scrubText folds text to one line and keeps it whole; safeUrl, jobLabel and formatDue are display helpers', () => {
  const scrubbed = scrubText('Mail jane@acme.example or ring 07700 900123 on 2026-11-30 at https://luma.com/e/tickets-1286011839029')
  assert.match(scrubbed, /jane@acme\.example/)
  assert.match(scrubbed, /07700 900123/)
  assert.match(scrubbed, /2026-11-30/)
  assert.match(scrubbed, /https:\/\/luma\.com\/e\/tickets-1286011839029/)
  assert.equal(scrubText(null), '')
  assert.equal(scrubText('  a  b  '), 'a b')

  assert.equal(safeUrl('https://luma.com/x'), 'https://luma.com/x')
  assert.equal(safeUrl('http://example.test/x'), 'http://example.test/x')
  assert.equal(safeUrl('javascript:alert(1)'), null)
  assert.equal(safeUrl('data:text/html,hi'), null)
  assert.equal(safeUrl('not a url'), null)
  assert.equal(safeUrl(''), null)
  assert.equal(safeUrl(null), null)

  assert.equal(jobLabel({ role: 'Engineer', company: 'Acme' }), 'Engineer at Acme')
  assert.equal(jobLabel({ role: 'Engineer', company: null }), 'Engineer')
  assert.equal(jobLabel({ role: null, company: 'Acme' }), 'Acme')
  assert.equal(jobLabel({}), null)
  assert.equal(jobLabel(null), null)

  assert.deepEqual(formatDue('2026-12-09', '2026-12-15'), { label: 'Overdue: 9 Dec', overdue: true })
  assert.deepEqual(formatDue('2026-12-15', '2026-12-15'), { label: 'Due 15 Dec', overdue: false })
  assert.deepEqual(formatDue('2026-12-20', '2026-12-15'), { label: 'Due 20 Dec', overdue: false })
  assert.deepEqual(formatDue(null, '2026-12-15'), { label: '', overdue: false })
  assert.match(todayInZone(new Date('2026-12-15T12:00:00Z'), 'Europe/London'), /^\d{4}-\d{2}-\d{2}$/)
})

test('shapeNetwork joins roles, keeps unknown apps without inventing a title and maps people', () => {
  const network = shapeNetwork(fixtures())
  assert.equal(network.today, '2026-12-15')
  assert.equal(network.people.length, 7)
  assert.equal(network.peopleById.p1.name, 'Ada Lovelace')
  assert.equal(network.people[0].displayName, 'Ada Lovelace')

  const ada = network.peopleById.p1
  assert.equal(ada.role, 'Engineering Manager')
  assert.equal(ada.company, 'Acme')
  assert.equal(ada.kind, 'hiring_manager')
  assert.equal(ada.kindLabel, 'Hiring manager')
  assert.equal(ada.kindGroup, 'hiring_manager')
  assert.equal(ada.stageKey, 'asked')
  assert.equal(ada.stageLabel, 'Asked to connect')
  assert.equal(ada.wayStep, 'asked')
  assert.equal(ada.connected, false)
  assert.equal(ada.why, 'Met at Past Meetup')
  assert.equal(ada.foundVia, 'event')
  assert.equal(ada.foundViaLabel, 'An event')
  assert.equal(ada.foundOn, '2026-11-20')
  assert.deepEqual(ada.next, { action: 'wait for the acceptance', due: '2026-12-08' })
  assert.equal(ada.due, '2026-12-08')
  assert.equal(ada.overdue, true)
  assert.equal(ada.overdue, formatDue(ada.due, network.today).overdue)
  assert.deepEqual(ada.history.map((h) => [h.stageKey, h.stageLabel, h.at]), [
    ['reach', 'To reach', '2026-11-20T09:00:00Z'],
    ['asked', 'Asked to connect', '2026-11-21T09:00:00Z'],
  ])
  assert.equal(ada.messages, 0)
  assert.equal(ada.messagesWithoutReply, 0)
  assert.deepEqual(ada.appIds, ['a1', 'ghost'])
  assert.deepEqual(ada.jobs, [
    { app_id: 'a1', company: 'Acme', role: 'Backend Engineer' },
    { app_id: 'ghost', company: null, role: null },
  ])

  const recruiter = network.peopleById.p2
  assert.equal(recruiter.name, null)
  assert.equal(recruiter.displayName, 'Recruiter')
  assert.equal(recruiter.kindLabel, 'Recruiter')
  assert.equal(recruiter.kindGroup, 'recruiter')
  assert.equal(recruiter.stageKey, 'messaged')
  assert.equal(recruiter.connected, true)
  assert.equal(recruiter.messages, 2)
  assert.equal(recruiter.messagesWithoutReply, 1)
  assert.equal(recruiter.why, 'Call 020 8852 7494 or email recruiter@acme.example')
  assert.equal(recruiter.jobs[0].company, 'Acme')

  const cara = network.peopleById.p4
  assert.equal(cara.stageKey, 'closed')
  assert.equal(cara.wayStep, null)
  assert.equal(cara.next, null)
  assert.equal(cara.due, null)
  assert.equal(cara.overdue, false)
  assert.equal(network.peopleById.p3.kindLabel, 'Founder')
  assert.equal(network.peopleById.p5.kindLabel, 'Technical lead')
  assert.equal(network.peopleById.p5.kindGroup, 'engineer')
  assert.equal(network.peopleById.p6.kindLabel, 'Engineer')
})

test('shapeNetwork groups companies and links their people, jobs, events and agencies', () => {
  const network = shapeNetwork(fixtures())
  assert.deepEqual(network.companies.map((c) => c.id), ['acme', 'beta-ltd', 'delta', 'exampleco28'])
  const acme = network.companiesById.acme
  assert.equal(acme.name, 'Acme')
  assert.deepEqual(acme.people.map((p) => p.id), ['p1', 'p4', 'p5', 'p2'])
  assert.deepEqual(acme.jobs.map((j) => j.app_id), ['a1', 'a2', 'a4', 'ghost'])
  assert.deepEqual(acme.events.map((e) => e.id), ['2026-12-15-acme-ai-night'])
  assert.deepEqual(acme.agencies.map((a) => a.id), ['acme-london'])

  const blue = network.companiesById['exampleco28']
  assert.deepEqual(blue.people.map((p) => p.id), ['p7'])
  assert.deepEqual(blue.agencies.map((a) => a.id), ['exampleco28-lewisham'])
  assert.deepEqual(network.companiesById['beta-ltd'].events.map((e) => e.id), ['2026-12-20-winter-fair'])
  assert.equal(network.companiesById.delta.name, 'Delta')
})

test('shapeNetwork builds jobs from contacts and agency put_forward, ordered by next due then app id', () => {
  const network = shapeNetwork(fixtures())
  assert.deepEqual(network.jobs.map((j) => j.app_id), ['a1', 'ghost', 'a2', 'a4', 'a3'])
  assert.equal(network.jobsById.a1.company, 'Acme')
  assert.equal(network.jobsById.a1.role, 'Backend Engineer')
  assert.deepEqual(network.jobsById.a1.people.map((p) => p.id), ['p1'])
  assert.deepEqual(network.jobsById.a1.closedPeople.map((p) => p.id), ['p4'])
  assert.deepEqual(network.jobsById.a1.otherPeople.map((p) => p.id), ['p4', 'p5', 'p2'])
  assert.equal(network.jobsById.a1.stageKey, 'asked')
  assert.equal(network.jobsById.a1.stageLabel, 'Asked to connect')
  assert.equal(network.jobsById.a1.nextDue, '2026-12-08')
  assert.equal(network.jobsById.a1.focusPersonId, 'p1')
  assert.deepEqual(network.jobsById.a1.agencies.map((a) => a.id), ['acme-london'])
  assert.deepEqual(network.jobsById.a1.events.map((e) => e.id), ['2026-12-15-acme-ai-night'])

  assert.equal(network.jobsById.a2.nextDue, '2026-12-09')
  assert.equal(network.jobsById.a2.focusPersonId, 'p2')
  assert.equal(network.jobsById.a2.stageKey, 'messaged')
  assert.equal(network.jobsById.a4.nextDue, '2026-12-15')
  assert.equal(network.jobsById.a4.stageKey, 'talking')
  assert.equal(network.jobsById.a4.stageLabel, 'Talking')
  assert.deepEqual(network.jobsById.a3.people, [])
  assert.equal(network.jobsById.a3.stageKey, 'reach')
  assert.equal(network.jobsById.a3.stageLabel, 'To reach')
  assert.equal(network.jobsById.a3.nextDue, null)
  assert.equal(network.jobsById.a3.focusPersonId, null)
  assert.deepEqual(network.jobsById.a3.agencies.map((a) => a.id), ['exampleco28-lewisham'])
  assert.equal(network.jobsById.ghost.company, null)
  assert.equal(network.jobsById.ghost.role, null)
  assert.equal(network.jobsById.ghost.nextDue, '2026-12-08')
  assert.equal(network.jobsById.ghost.focusPersonId, 'p1')
  assert.equal(network.jobsById.ghost.stageKey, 'asked')
  assert.deepEqual(network.jobsById.ghost.people.map((p) => p.id), ['p1'])
})

test('shapeNetwork sorts events, splits past and upcoming and links event people and companies', () => {
  const network = shapeNetwork(fixtures())
  assert.deepEqual(network.events.map((e) => e.id), ['2026-12-01-past-meetup', '2026-12-15-acme-ai-night', '2026-12-20-winter-fair'])
  assert.deepEqual(network.eventsPast.map((e) => e.id), ['2026-12-01-past-meetup'])
  assert.deepEqual(network.eventsUpcoming.map((e) => e.id), ['2026-12-15-acme-ai-night', '2026-12-20-winter-fair'])
  assert.equal(network.eventsById['2026-12-15-acme-ai-night'].name, 'Acme AI Night')
  const night = network.eventsById['2026-12-15-acme-ai-night']
  assert.equal(night.dateText, 'Tue 15 Dec 2026')
  assert.equal(night.when, 'Tue 15 Dec 2026, 18:00 to 21:00')
  assert.equal(night.link, 'https://luma.com/acme-night')
  assert.equal(night.listing, 'https://allai.events/event/acme-ai-night')
  assert.equal(night.hiring, 'Acme is hiring engineers')
  assert.equal(night.hires, true)
  assert.equal(night.cost, 'Free')
  assert.equal(night.foundVia, 'the watch tower')
  assert.equal(night.foundOn, '2026-12-02')
  assert.equal(night.past, false)
  assert.equal(night.upcoming, true)
  assert.deepEqual(night.companyIds, ['acme'])
  assert.deepEqual(night.people.map((p) => p.id), ['p1', 'p6'], 'a named speaker is someone the person could meet there')
  assert.deepEqual(night.files, [{ name: 'notes.md', title: 'Notes' }])

  const past = network.eventsById['2026-12-01-past-meetup']
  assert.equal(past.past, true)
  assert.equal(past.upcoming, false)
  assert.equal(past.hires, false)
  assert.deepEqual(past.people.map((p) => p.id), ['p1'])
  assert.deepEqual(network.eventsById['2026-12-20-winter-fair'].companyIds, ['beta-ltd'])
})

test('shapeNetwork shapes agencies, keeping what was said on calls as written', () => {
  const network = shapeNetwork(fixtures())
  const branch = network.agencies.find((a) => a.id === 'exampleco28-lewisham')
  assert.equal(branch.agency, 'Exampleco28')
  assert.equal(branch.branch, 'Lewisham')
  assert.equal(branch.label, 'Exampleco28 Lewisham')
  assert.deepEqual(branch.desks, ['cleaning', 'facilities'])
  assert.equal(branch.checkedOn, '2026-11-30')
  assert.equal(branch.checkedUrl, 'https://www.bluearrow.example/lewisham')
  assert.deepEqual(branch.registration, { status: 'registered', statusLabel: 'Registered', step: 'DBS cleared', documents: ['passport', 'proof of address'] })
  assert.equal(branch.calls.length, 2)
  assert.equal(branch.calls[0].date, '2026-11-28')
  assert.equal(branch.calls[0].nextStep, 'ring next week')
  assert.equal(branch.calls[0].said, 'Called 020 7946 0958; no roles yet')
  assert.equal(branch.lastCall, '2026-11-30')
  assert.deepEqual(branch.putForward, [{ app_id: 'a3', company: 'Exampleco28', role: 'Kitchen Porter' }])
  assert.deepEqual(branch.companies, ['Exampleco28'])
  for (const key of ['phone', 'email', 'account']) assert.equal(key in branch, false, key)
  assert.equal('account' in branch.registration, false)
  const none = network.agencies.find((a) => a.id === 'acme-london')
  assert.equal(none.registration.statusLabel, 'Not registered')
  assert.equal(none.checkedUrl, null)
  assert.equal(none.lastCall, null)
  assert.deepEqual(none.putForward, [])
  assert.deepEqual(none.companies, [])
})

test('034 S1: shapeNetwork carries the way-ins read', () => {
  const wayins = { ways: [
    {
      app_id: '2026-12-14-beta-data-engineer', company: 'Beta', role: 'Data Engineer', state: 'open',
      track: { id: 'example-analysis', name: 'Data and analysis', agent: 'hax-track-example-analysis' },
      next: { action: 'Find the people behind the job', due: '2026-12-16' }, people: [],
      plan: { opener: 'Hi Sam, call 020 7946 0958 or sam@beta.test', opener_reason: 'wrote about agents' },
    },
    { app_id: '2026-12-14-gamma-analyst', company: 'Gamma', role: 'Analyst', state: 'binned', binned: { on: '2026-12-15', reason: 'not now', by: 'owner' }, next: null, people: [] },
  ] }
  const net = shapeNetwork({ ...fixtures(), wayins })
  assert.equal(net.ways.length, 2)
  const beta = net.waysById['2026-12-14-beta-data-engineer']
  assert.equal(beta.company, 'Beta')
  assert.equal(beta.track.name, 'Data and analysis')
  assert.equal(beta.next.action, 'Find the people behind the job')
  assert.equal(beta.plan.openerReason, 'wrote about agents')
  assert.equal(beta.plan.opener, 'Hi Sam, call 020 7946 0958 or sam@beta.test')
  assert.equal(net.waysById['2026-12-14-gamma-analyst'].state, 'binned')
  assert.ok(!JSON.stringify(net.ways).includes('\u2014'))
  assert.doesNotMatch(JSON.stringify(net.ways), /\bhold\b/i)
})

test('shapeNetwork summary counts what waits, talks and comes this week', () => {
  const network = shapeNetwork(fixtures())
  assert.deepEqual(network.summary, { toReachToday: 2, waitingOnReply: 2, talking: 1, eventsThisWeek: 2 })
})

test('shapeNetwork carries who speaks in words and copied links as written', () => {
  const fx = fixtures()
  fx.events.events[0].speakers_note = 'Data leaders from Beta Ltd'
  fx.events.events[0].link = 'https://luma.com/winter?contact=ada@acme.example'
  const network = shapeNetwork(fx)
  const fair = network.eventsById['2026-12-20-winter-fair']
  assert.equal(fair.speakersNote, 'Data leaders from Beta Ltd')
  assert.equal(fair.link, 'https://luma.com/winter?contact=ada@acme.example')
})

test('shapeNetwork output has no raw keys, score, verdict, em dash or put-aside wording', () => {
  const network = shapeNetwork(fixtures())
  const text = JSON.stringify(network)
  assert.doesNotMatch(text, /profile_url|"phone"|"email"|"account"/)
  assert.doesNotMatch(text, /"score"|"verdict"|"url":"https:\/\/x\.test/)
  assert.ok(!text.includes('\u2014'), 'no em dash in the shaped output')
  assert.doesNotMatch(text, /\bhold\b/i)
  assert.equal(network.peopleById.p1.phone, undefined)
  assert.equal(network.peopleById.p1.profile_url, undefined)
})

test('Network is one page: People first, then Events, Agencies and Communities, with the same actions as A job', () => {
  const network = src('v3/Network.jsx')
  const css = src('v3/network.css')
  const places = src('places.js')
  const entry = src('entry.jsx')
  const store = src('v3/store.js')

  assert.match(network, /title="Network"/)
  assert.match(network, /sub=\{loading \? undefined : subline\(rows, network\.eventsUpcoming, today\)\}/)
  assert.match(network, /place="people"/)
  assert.match(network, /pageClass="network-page"/)
  assert.match(network, /loadV3\(\)/)
  assert.match(network, /shapeNetwork\(/)
  assert.match(network, /shapePeople\(/)
  assert.match(network, /\? state\.networkTab : 'people'\)/, 'Network opens on People unless the hub asks for another tab')
  for (const tab of ["'People'", "'Mail'", "'Events'", "'Agencies'", "'Communities'"]) assert.ok(network.includes(tab), tab)
  const parts = src('v3/PersonParts.jsx')
  for (const o of ['person_ask', 'way_first']) assert.ok(parts.includes(`'${o}'`), o)
  assert.match(parts, /`person_\$\{name\}`/)
  assert.match(network, /import \{ PersonNext, PersonStands, PersonActions, PersonAbout, PersonOpener, CSS_PERSON \} from '\.\/PersonParts\.jsx'/, 'a person reads and acts as on A job')
  assert.match(network, /state\.errors/)
  assert.match(network, /network-read-error/)
  assert.match(network, /import CSS_NETWORK from '\.\/network\.css'/)
  assert.doesNotMatch(network, /Design [A-E]|NetworkDesignSwitch|haxjobs\.network\.design/)
  assert.doesNotMatch(css, /network-design-switch|border-left:\s*3px/)
  assert.match(css, /\.hj3 \.network-page/)
  assert.match(css, /max-width:\s*none/)
  assert.ok(!network.includes('\u2014') && !css.includes('\u2014'), 'no em dash')
  assert.doesNotMatch(network + css, /\bhold\b/i)

  assert.match(places, /\{ id: 'people', label: 'Network', icon: 'people', home: '\/people', rail: true \}/)
  assert.match(entry, /import \{ NetworkPage \} from '\.\/v3\/Network\.jsx'/)
  assert.match(entry, /place\.id === 'people' \? NetworkPage/)
  assert.match(store, /'agencies', 'events'/)
})

test('Network: a closed group opens when pressed, and a reply says its words are not kept here', () => {
  const network = readFileSync(new URL('../hj-shell/app/v3/Network.jsx', import.meta.url), 'utf8')
  assert.match(network, /setOpenFolds\(\(f\) => \(\{ \.\.\.f, \[s\.key\]: folded \}\)\)/)
  const parts = readFileSync(new URL('../hj-shell/app/v3/PersonParts.jsx', import.meta.url), 'utf8')
  assert.match(parts, /What they wrote is not saved here/)
})
