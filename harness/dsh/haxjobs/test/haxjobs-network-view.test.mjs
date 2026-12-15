// Network's view shaping (design E): companies grouped by whose move it is, and the words a row and its detail say.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { shapeNetwork } from '../hj-shell/app/v3/network.js'
import { shapeCompanies, rowWord, statusOf, wayStep, subline, personStory, titleFromAppId, dueWords, initials, day, SECTIONS } from '../hj-shell/app/v3/networkView.js'

const TODAY = '2026-12-15'
const contact = (id, over) => ({
  schema: 'hax.contact/1', id, name: 'Ann Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager',
  found: { via: 'company_people', reason: 'leads the team the job sits in', on: '2026-11-22' },
  connected: false, apps: [], stage: 'found', history: [{ stage: 'found', at: '2026-11-22T10:00:00Z' }], next: null, ...over,
})
const roles = [{ app_id: '2026-11-22-acme-product-engineer', company: 'Acme', role: 'Product Engineer' }]

function fixture() {
  const people = { contacts: [
    contact('a1', { apps: ['2026-11-22-acme-product-engineer'], stage: 'messaged', history: [{ stage: 'found', at: '2026-11-22T10:00:00Z' }, { stage: 'requested', at: '2026-11-23T10:00:00Z' }, { stage: 'requested', at: '2026-11-23T11:00:00Z' }, { stage: 'messaged', at: '2026-11-24T10:00:00Z' }], next: { action: 'follow up once if no reply', due: '2026-11-30' } }),
    contact('b1', { name: 'Ben Talker', company: 'Beta', apps: ['2026-12-01-beta-analyst'], stage: 'replied', next: { action: 'reply to Ben', due: '2026-12-20' } }),
    contact('c1', { name: 'Cat Waiting', company: 'Gamma', apps: ['2026-12-02-gamma-ai-recruiter'], stage: 'requested', next: { action: 'wait for the acceptance', due: '2026-12-20' } }),
    contact('d1', { name: 'Dee Loose', company: 'Delta', apps: [] }),
    contact('e1', { name: 'Eve Closed', company: 'Epsilon', apps: [], stage: 'closed' }),
  ] }
  return shapeNetwork({ people, roles, agencies: [], events: [], today: TODAY })
}

test('companies are grouped by whose move it is, in the section order', () => {
  const rows = shapeCompanies(fixture(), TODAY)
  const groups = Object.fromEntries(rows.map((r) => [r.company, r.group]))
  assert.deepEqual(groups, { Acme: 'due', Beta: 'talking', Gamma: 'waiting', Delta: 'nojob', Epsilon: 'closed' })
  const order = SECTIONS.map((s) => s.key)
  const seen = rows.map((r) => order.indexOf(r.group))
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b))
})

test('a row carries the job title, from the roles read or from the app id, and its people', () => {
  const rows = shapeCompanies(fixture(), TODAY)
  const acme = rows.find((r) => r.company === 'Acme')
  assert.equal(acme.title, 'Product Engineer')
  assert.equal(acme.appId, '2026-11-22-acme-product-engineer')
  const gamma = rows.find((r) => r.company === 'Gamma')
  assert.equal(gamma.title, 'AI recruiter')
  assert.equal(gamma.appId, null, 'no job page to open when the roles read lacks the job')
  assert.equal(rows.find((r) => r.company === 'Delta').title, '')
  assert.deepEqual(acme.active.map((p) => p.name), ['Ann Example'])
})

test('row words and the status sentence say where a company stands', () => {
  const rows = shapeCompanies(fixture(), TODAY)
  const by = (c) => rows.find((r) => r.company === c)
  assert.equal(rowWord(by('Acme')), 'Messaged, no reply')
  assert.equal(rowWord(by('Beta')), 'Talking to Ben')
  assert.equal(rowWord(by('Gamma')), 'Asked to connect')
  assert.equal(rowWord(by('Delta')), 'To reach')
  assert.equal(rowWord(by('Epsilon')), 'Closed')
  const s = statusOf(by('Acme'), TODAY)
  assert.equal(s.head, 'Hax messaged Ann Example on 24 Nov. No reply yet.')
  assert.equal(s.sub, 'Next step: follow up once if no reply.')
  assert.equal(s.due, 'Due 30 Nov, 15 days late.')
  assert.equal(s.late, true)
  assert.equal(statusOf(by('Epsilon'), TODAY).head, 'Closed. Hax is not reaching anyone here now.')
  assert.equal(statusOf(by('Delta'), TODAY).head, 'Hax found Dee Loose and has not reached out yet.')
})

test('the way-in step is the furthest any open contact reached', () => {
  const rows = shapeCompanies(fixture(), TODAY)
  const by = (c) => rows.find((r) => r.company === c)
  assert.equal(wayStep(by('Delta')), 1)
  assert.equal(wayStep(by('Gamma')), 2)
  assert.equal(wayStep(by('Acme')), 3)
  assert.equal(wayStep(by('Beta')), 4)
  const led = shapeCompanies(shapeNetwork({ people: { contacts: [contact('z1', { company: 'Zeta', apps: [], stage: 'led_to' })] }, roles: [], agencies: [], events: [], today: TODAY }), TODAY)
  assert.equal(wayStep(led[0]), 5, 'a referral or interview is the last step')
})

test('the subline, a person story and the small words', () => {
  const rows = shapeCompanies(fixture(), TODAY)
  assert.equal(subline(rows), '1 step Hax owes · 1 talking')
  const ann = rows.find((r) => r.company === 'Acme').active[0]
  const story = personStory(ann)
  assert.match(story, /^Found through company people on 22 Nov\./)
  assert.equal((story.match(/Asked to connect/g) || []).length, 1, 'a repeated step is told once')
  assert.equal(dueWords('2026-12-15', TODAY), 'today')
  assert.equal(dueWords('2026-12-16', TODAY), 'tomorrow')
  assert.equal(dueWords('2026-12-14', TODAY), '1 day late')
  assert.equal(dueWords('', TODAY), '')
  assert.equal(titleFromAppId('2026-11-17-brio-logic-ai-recruiter', 'Brio Logic'), 'AI recruiter')
  assert.equal(initials('Checkout.com'), 'CC')
  assert.equal(day('2026-11-23T18:59:29Z'), '23 Nov')
})

test('the shaped rows carry no contact details', () => {
  const people = { contacts: [contact('x1', { apps: ['2026-11-22-acme-product-engineer'], phone: '07700 900123', email: 'ann@example.test', profile_url: 'https://x.test/ann' })] }
  const rows = shapeCompanies(shapeNetwork({ people, roles, agencies: [], events: [], today: TODAY }), TODAY)
  const text = JSON.stringify(rows)
  assert.doesNotMatch(text, /07700|ann@example|x\.test/)
})

test('034 S1: a sent career job with no people yet is Not reached yet, with its next step and due day', () => {
  const wayins = { ways: [
    {
      app_id: '2026-12-14-beta-data-engineer', company: 'Beta', role: 'Data Engineer', state: 'open',
      track: { id: 'data-analysis', name: 'Data and analysis', agent: 'hax-track-data-analysis' },
      agent: 'hax-track-data-analysis', next: { action: 'Find the people behind the job', due: '2026-12-15' }, people: [],
    },
    {
      app_id: '2026-12-14-gamma-analyst', company: 'Gamma', role: 'Analyst', state: 'binned',
      binned: { on: '2026-12-14', reason: 'not this one', by: 'owner' }, next: { action: 'Find the people behind the job', due: '2026-12-15' }, people: [],
    },
  ] }
  const net = shapeNetwork({ people: { contacts: [] }, roles: [], agencies: [], events: [], wayins, today: TODAY })
  assert.equal(net.ways.length, 2)
  const rows = shapeCompanies(net, TODAY)
  const beta = rows.find((r) => r.company === 'Beta')
  assert.equal(beta.group, 'start')
  assert.equal(beta.appId, '2026-12-14-beta-data-engineer')
  assert.equal(beta.active.length, 0)
  assert.equal(beta.way.track.name, 'Data and analysis')
  assert.equal(rowWord(beta), 'Not reached yet')
  const s = statusOf(beta, TODAY)
  assert.equal(s.head, 'Not reached yet. Hax is finding the people behind the job.')
  assert.equal(s.sub, 'Next step: Find the people behind the job.')
  assert.equal(s.due, 'Due 15 Dec, today.')
  assert.equal(s.late, false)
  assert.equal(wayStep(beta), 0)
  const gamma = rows.find((r) => r.company === 'Gamma')
  assert.equal(gamma.group, 'closed')
  assert.equal(rowWord(gamma), 'Binned')
  assert.match(statusOf(gamma, TODAY).head, /^Binned\. Bring it back/)
})

test('034 S1: a way-in row keeps its people and its shape is scrubbed of contact details', () => {
  const wayins = { ways: [{
    app_id: '2026-11-22-acme-product-engineer', company: 'Acme', role: 'Product Engineer', state: 'open',
    plan: { channel: 'connection_request', opener: 'Hi Sam, read your post on the review agents. Mail me at sam@acme.test or 07700 900123.', opener_reason: 'wrote about review agents', next: { action: 'Send the request', due: '2026-12-16' } },
    people: ['a1'], next: { action: 'Send the request', due: '2026-12-16' },
  }] }
  const net = shapeNetwork({
    people: { contacts: [contact('a1', { apps: ['2026-11-22-acme-product-engineer'], stage: 'messaged', next: { action: 'follow up once if no reply', due: '2026-11-30' } })] },
    roles, agencies: [], events: [], wayins, today: TODAY,
  })
  const acme = shapeCompanies(net, TODAY).find((r) => r.company === 'Acme')
  assert.equal(acme.way.app_id, '2026-11-22-acme-product-engineer')
  assert.equal(acme.active[0].name, 'Ann Example')
  assert.equal(acme.group, 'due')
  assert.equal(acme.way.plan.channelLabel, 'Connection request with a note')
  assert.doesNotMatch(JSON.stringify(acme.way), /sam@acme\.test|07700/)
})

test('034 S2: a person carries what they posted or built, with the day and a safe link', () => {
  const people = { contacts: [contact('a1', {
    apps: ['2026-11-22-acme-product-engineer'], stage: 'found',
    research: [
      { on: '2026-12-14', url: 'https://example.test/post', what: 'Wrote about running review agents on real tickets.' },
      { on: '2026-12-13', url: 'javascript:alert(1)', what: 'Email sam@acme.test or 07700 900123 for the talk notes.' },
    ],
  })] }
  const net = shapeNetwork({ people, roles, agencies: [], events: [], today: TODAY })
  const p = net.peopleById.a1
  assert.equal(p.research.length, 2)
  assert.equal(p.research[0].on, '2026-12-14')
  assert.equal(p.research[0].url, 'https://example.test/post')
  assert.equal(p.research[1].url, null)
  assert.doesNotMatch(JSON.stringify(p.research), /sam@acme\.test|07700/)
})

test('034 S3: a planned company carries who goes first, the channel, the opener, its reason and the next step due day', () => {
  const wayins = { ways: [{
    app_id: '2026-11-22-acme-product-engineer', company: 'Acme', role: 'Product Engineer', state: 'open',
    plan: {
      first_contact: 'a1', channel: 'connection_request',
      opener: 'Hi Ann Example, your post on review agents stuck with me.\n\nCould I ask how you measure an answer?',
      why: 'Ann leads the team the job sits in and wrote about review agents.',
      next: { action: 'Send the connection request to Ann Example', due: '2026-12-16', owner: false },
    },
    people: ['a1'], next: { action: 'Send the connection request to Ann Example', due: '2026-12-16' },
  }] }
  const net = shapeNetwork({
    people: { contacts: [contact('a1', { apps: ['2026-11-22-acme-product-engineer'], stage: 'found' })] },
    roles, agencies: [], events: [], wayins, today: TODAY,
  })
  const acme = shapeCompanies(net, TODAY).find((r) => r.company === 'Acme')
  assert.equal(acme.way.plan.firstContact, 'a1')
  assert.equal(acme.way.plan.channelLabel, 'Connection request with a note')
  assert.match(acme.way.plan.opener, /review agents/)
  assert.equal(acme.way.plan.openerReason, 'Ann leads the team the job sits in and wrote about review agents.')
  assert.equal(acme.way.plan.next.action, 'Send the connection request to Ann Example')
  const s = statusOf(acme, TODAY)
  assert.equal(s.sub, 'Next step: Send the connection request to Ann Example.')
  assert.equal(s.due, 'Due 16 Dec, tomorrow.')
  assert.equal(s.late, false)
  // The plan's due day puts an owed step in Hax owes a step when it has passed.
  const late = shapeCompanies(shapeNetwork({
    people: { contacts: [contact('a1', { apps: ['2026-11-22-acme-product-engineer'], stage: 'found' })] },
    roles, agencies: [], events: [], wayins, today: '2026-12-17',
  }), '2026-12-17')
  assert.equal(late.find((r) => r.company === 'Acme').group, 'due')
  assert.equal(statusOf(late.find((r) => r.company === 'Acme'), '2026-12-17').late, true)
})
