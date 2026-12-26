// Plan 011 slice 5: match a message to its application, against the shapes of a synthetic campaign's roles (three
// roles at one employer at once, an agency via Indeed, Workday tenants, Greenhouse and Lever). Made-up messages.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applications, match, companyNames, postingKeys } from '../lib/mail/match.mjs'

const scored = (app_id, company, role, url, ts) => ({ ts, event: 'role/scored', app_id, company, role, url, verdict: 'APPLY', score: 80 })
const EVENTS = [
  scored('2025-10-26-northstar-applied-ai-engineer', 'Northstar', 'Applied AI Engineer', 'https://jobs.ashbyhq.com/northstar/11111111-1111-4111-8111-111111111111', '2025-10-26T09:00:00Z'),
  scored('2025-10-26-northstar-internal-ai-transformation', 'Northstar', 'Engineering - Internal AI Transformation', 'https://jobs.ashbyhq.com/northstar/22222222-2222-4222-8222-222222222222', '2025-10-26T09:00:00Z'),
  scored('2025-11-02-northstar-fullstack-backend', 'Northstar', 'Full-Stack Engineer (Backend Leaning)', 'https://jobs.ashbyhq.com/northstar/c7d59014-b918-4c15-ae33-79f5c9f2cf9f', '2025-11-02T09:00:00Z'),
  scored('2025-11-14-quantaworks-ai-engineer-evals', 'QuantaWorks', 'AI Engineer: Evals', 'https://job-boards.eu.greenhouse.io/quantaworks/jobs/5000000001', '2025-11-14T09:00:00Z'),
  scored('2025-11-05-meridian-tech-accelerate-software-engineer', 'Meridian Legal (MLG)', 'Tech Accelerate Graduate Program, Software Engineer', 'https://meridian.wd3.myworkdayjobs.com/meridian/job/Bristol-Centre/Tech-Accelerate-Graduate-Program---Software-Engineer_R246810-1', '2025-11-05T09:00:00Z'),
  scored('2025-11-01-redwood-ai-product-engineer', 'Redwood Search (client: private capital markets firm)', 'AI Product Engineer', 'https://to.indeed.com/redwood-example', '2025-11-01T09:00:00Z'),
  scored('2025-11-05-helixbio-software-engineer-agentic-systems', 'HelixBio', 'Software Engineer (Agentic Systems)', 'https://jobs.lever.co/helixbio/44444444-4444-4444-8444-444444444444', '2025-11-05T09:00:00Z'),
  { ts: '2025-11-05T10:00:00Z', event: 'role/scored', app_id: '2025-11-05-paylane-commercial-ai-solutions-specialist', company: 'Paylane', role: 'Commercial AI Solutions Specialist', url: 'https://jobs.ashbyhq.com/paylane.example/55555555-5555-4555-8555-555555555555' },
]
// every role here was sent, except one only scored, which a reply must never match
for (const e of [...EVENTS]) EVENTS.push({ ts: e.ts.replace('09:00', '12:00').replace('10:00', '12:00'), event: 'application/submitted', app_id: e.app_id })
EVENTS.push(scored('2025-11-02-loanskill-junior-data-engineer', 'Loanskill', 'Junior Data Engineer', 'https://jobs.ashbyhq.com/loanskill/zzzz', '2025-11-02T09:00:00Z'))
EVENTS.push(scored('2025-11-02-loanskill-ai-engineer', 'Loanskill', 'AI Engineer', 'https://jobs.ashbyhq.com/loanskill/a89f', '2025-11-02T09:00:00Z'), { ts: '2025-11-02T12:00:00Z', event: 'application/submitted', app_id: '2025-11-02-loanskill-ai-engineer' })
const APPS = applications(EVENTS)
const mail = (subject, text, { domain = 'ashbyhq.com', name = '', links = [], date = '2025-11-15T09:00:00Z', kind = 'acknowledged' } = {}) =>
  ({ subject, text, from: { domain, name, address: `x@${domain}` }, links, date, recognised: { kind } })

test('names and posting keys come out of the shapes the timeline holds', () => {
  assert.deepEqual(companyNames('Meridian Legal (MLG)'), ['meridian legal', 'mlg'])
  assert.deepEqual(companyNames('Redwood Search (client: private capital markets firm)'), ['redwood search'])
  assert.ok(companyNames('Paylane').includes('paylane'))
  assert.deepEqual(postingKeys('https://job-boards.eu.greenhouse.io/quantaworks/jobs/5000000001'), { host: 'job-boards.eu.greenhouse.io', board: 'quantaworks', job: '5000000001' })
  assert.equal(postingKeys('https://meridian.wd3.myworkdayjobs.com/meridian/job/Bristol-Centre/Tech-Accelerate-Graduate-Program---Software-Engineer_R246810-1').job, 'R246810')
})

test('one of three Northstar roles: the role title decides', () => {
  const r = match(mail('Thanks for applying to Northstar', 'Thanks for applying for the Full-Stack Engineer (Backend Leaning) role at Northstar.', { name: 'Northstar' }), APPS)
  assert.equal(r.status, 'matched')
  assert.equal(r.app_id, '2025-11-02-northstar-fullstack-backend')
})

test('Northstar with no role named is ambiguous, and goes to the owner', () => {
  const r = match(mail('Your application to Northstar', 'Thanks for your interest in Northstar.', { name: 'Northstar' }), APPS)
  assert.equal(r.status, 'ambiguous')
  assert.equal(r.app_id, null)
  assert.ok(r.candidates.length >= 2)
})

test('a job id in a link is enough on its own; the company domain and name match Greenhouse and Lever mail', () => {
  assert.equal(match(mail('Update', 'See https://job-boards.eu.greenhouse.io/quantaworks/jobs/5000000001', { domain: 'us.greenhouse-mail.io', links: ['https://job-boards.eu.greenhouse.io/quantaworks/jobs/5000000001'] }), APPS).app_id, '2025-11-14-quantaworks-ai-engineer-evals')
  assert.equal(match(mail('Thank you for applying', 'Thanks for applying for AI Engineer: Evals.', { domain: 'quantaworks.ai', name: 'QuantaWorks Recruiting' }), APPS).app_id, '2025-11-14-quantaworks-ai-engineer-evals')
  assert.equal(match(mail('HelixBio: your application', 'We received your application for Software Engineer (Agentic Systems).', { domain: 'hire.lever.co', name: 'HelixBio' }), APPS).app_id, '2025-11-05-helixbio-software-engineer-agentic-systems')
})

test('Workday and the short name in brackets: MLG', () => {
  const r = match(mail('Thank you for applying to MLG', 'Thank you for applying to the Tech Accelerate Graduate Program - Software Engineer (R246810).', { domain: 'myworkday.com', name: 'MLG Careers' }), APPS)
  assert.equal(r.app_id, '2025-11-05-meridian-tech-accelerate-software-engineer')
})

test('a message older than the role is not about it; noise is skipped; a stranger is none', () => {
  assert.equal(match(mail('Thanks for applying to QuantaWorks', 'AI Engineer: Evals', { domain: 'quantaworks.ai', date: '2025-11-01T09:00:00Z' }), APPS).status, 'none')
  assert.equal(match(mail('Jobs for you', 'x', { kind: 'noise' }), APPS).status, 'skipped')
  assert.equal(match(mail('Hello', 'Nothing to do with any role.', { domain: 'example.org' }), APPS).status, 'none')
})

test('Paylane is matched by its domain', () => {
  assert.equal(match(mail('Your application', 'Commercial AI Solutions Specialist', { domain: 'paylane.example', name: 'Paylane Talent' }), APPS).app_id, '2025-11-05-paylane-commercial-ai-solutions-specialist')
})

test('a reply only matches a sent application: Loanskill AI Engineer, not the Loanskill role only scored', () => {
  const r = match(mail('Thank you for your application | Loanskill', 'Just confirming we have your application for the AI Engineer role!', { name: 'Loanskill' }), APPS)
  assert.equal(r.app_id, '2025-11-02-loanskill-ai-engineer')
})

test('FutureDev: a short company name matches its domain, and the role title matches across a dash', () => {
  const evs = [scored('2025-10-27-futuredev-graduate-ai-engineer', 'FutureDev', 'Graduate AI Engineer - London', 'https://careers.futuredev.example/vacancies/3077/graduate-ai-engineer--london.html', '2025-10-28T09:00:00Z'), { ts: '2025-11-01T09:00:00Z', event: 'application/submitted', app_id: '2025-10-27-futuredev-graduate-ai-engineer' }]
  const r = match(mail('Your application for Graduate AI Engineer – London', 'Thank you for your recent application.', { domain: 'futuredev.example', date: '2025-11-01T12:00:00Z' }), applications(evs))
  assert.equal(r.app_id, '2025-10-27-futuredev-graduate-ai-engineer')
})

test('a title of short or common words still counts: "AI Engineer"', () => {
  const evs = [scored('2025-11-05-acme-ai-engineer', 'Acme', 'AI Engineer', 'https://jobs.ashbyhq.com/acme/1111', '2025-11-05T09:00:00Z'), { ts: '2025-11-06T09:00:00Z', event: 'application/submitted', app_id: '2025-11-05-acme-ai-engineer' }]
  const r = match(mail('Thanks for applying to Acme', 'Thank you for applying for the AI Engineer role at Acme.', { name: 'Acme Talent' }), applications(evs))
  assert.equal(r.points, 9)
  assert.ok(r.reasons.includes('the role title is in the message'))
})

test('the job number in the subject decides between roles of one employer: BrightClean 206910 (2025-11-24)', () => {
  const ev = []
  for (const [id, role] of [['206910', 'Cleaning and Waste Operative (North Site)'], ['206266', 'Cleaning Operative (West Site)'], ['203775', 'Cleaner (East Site)']]) {
    const app_id = `2025-11-23-brightclean-${role.split(' (')[0].toLowerCase().replace(/[^a-z]+/g, '-')}-${id}`
    ev.push(scored(app_id, 'BrightClean', role, `https://careers.brightclean.example/jobs/${id}`, '2025-11-23T09:00:00Z'), { ts: '2025-11-23T12:00:00Z', event: 'application/submitted', app_id })
  }
  const apps = applications(ev)
  const r = match(mail('RE: [EXTERNAL] Re: Interview Invitation – Cleaning and Waste Operative (206910)', 'Hi Sam, 12:00 is fine. BrightClean Ltd', { domain: 'brightclean.example', name: 'Sam', kind: 'interview', date: '2025-11-24T11:30:00Z' }), apps)
  assert.equal(r.status, 'matched')
  assert.equal(r.app_id, '2025-11-23-brightclean-cleaning-and-waste-operative-206910')
  assert.ok(r.reasons.includes('the job number is in the message'))
  // a longer number that only contains it does not count
  const s = match(mail('Your reference 2069100', 'BrightClean Ltd', { domain: 'brightclean.example', kind: 'acknowledged', date: '2025-11-24T11:30:00Z' }), apps)
  assert.notEqual(s.app_id, '2025-11-23-brightclean-cleaning-and-waste-operative-206910')
})

test('an Eploy posting URL gives the job number when the app_id has none: CityCare 29077', () => {
  const ev = [
    scored('2025-11-19-citycare-cleaning-operative-central-london', 'CityCare', 'Cleaning Operative', 'https://jobs.citycare.example/vacancies/29077/cleaning-operative.html', '2025-11-19T09:00:00Z'),
    scored('2025-11-20-citycare-cleaning-operative-se-london-29155', 'CityCare', 'Cleaning Operative', 'https://jobs.citycare.example/vacancies/29155/cleaning-operative.html', '2025-11-20T09:00:00Z'),
  ]
  for (const e of [...ev]) ev.push({ ts: e.ts.replace('09:00', '12:00'), event: 'application/submitted', app_id: e.app_id })
  const r = match(mail('Your Application Update - Cleaning Operative  29077', 'Thank you for applying to CityCare', { domain: 'citycare.example', date: '2025-11-20T15:00:00Z' }), applications(ev))
  assert.equal(r.status, 'matched')
  assert.equal(r.app_id, '2025-11-19-citycare-cleaning-operative-central-london')
})

// Many roles of one title at one employer (FleetSupport, 2025-11-20: nine "Cleaning Operative" roles sent in four
// minutes, and mail that names none of them). The message alone cannot tell them apart; when each one was sent, and
// which are still open, can.
const FLEET = ['37125', '37074', '37073', '36727']
const fleetsupport = ({ times = true, replies = [] } = {}) => {
  const ev = []
  FLEET.forEach((n, i) => {
    const app_id = `2025-11-20-fleetsupport-example-ltd-cleaning-operative-${n}`
    ev.push(scored(app_id, 'FleetSupport', 'Cleaning Operative', `https://careers.fleetsupport.example/vacancies/${n}/cleaning-operative.html`, '2025-11-20T09:00:00Z'))
    // the lines were written together at 13:53:39; the send times are 21 seconds apart from 13:50:10
    ev.push({ ts: '2025-11-20T13:53:39Z', event: 'application/submitted', app_id, ...(times ? { submitted_time: new Date(Date.parse('2025-11-20T13:50:10Z') + i * 21e3).toISOString().replace('.000', '') } : {}) })
  })
  for (const [n, kind, message_id] of replies) ev.push({ ts: '2025-11-20T16:00:00Z', event: 'response/received', app_id: `2025-11-20-fleetsupport-example-ltd-cleaning-operative-${n}`, kind, received_at: '2025-11-20', ...(message_id ? { message_id } : {}) })
  return applications(ev)
}
const ack = (date, extra = {}) => ({ ...mail('Your application for Cleaning - Cleaning Operative', 'Thank you for applying for the role of Cleaning Operative with FleetSupport.', { domain: 'fleetsupport.example', date }), ...extra })
const no = (date) => mail('Update on Your Application', 'Thank you for your recent application for the Cleaning Operative role. Unfortunately we will not be moving foredwoodrd. The FleetSupport Talent Acquisition Team', { domain: 'fleetsupport.example', date, kind: 'rejection' })

test('an acknowledgement goes to the role sent just before it, among many of one title (FleetSupport)', () => {
  const r = match(ack('2025-11-20T13:50:35Z'), fleetsupport())
  assert.equal(r.status, 'matched')
  assert.equal(r.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-37074')
  assert.equal(r.tie_break, 'sent_time')
  assert.ok(r.reasons.some((x) => /sent .* before|closest/.test(x)))
  assert.equal(r.among.length, 4)
})

test('an acknowledgement a little before the recorded send still goes to it (the clock of the log lags the click)', () => {
  const r = match(ack('2025-11-20T13:50:05Z'), fleetsupport())
  assert.equal(r.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-37125')
})

test('without send times the lines written together tie, and the acknowledgement stays with the owner', () => {
  const r = match(ack('2025-11-20T13:50:35Z'), fleetsupport({ times: false }))
  assert.equal(r.status, 'ambiguous')
  assert.equal(r.among.length, 4) // every role of the title, not the first three
  assert.equal(r.group, 'FleetSupport')
})

test('a role already acknowledged by another message is passed over; one with its own message still counts', () => {
  const apps = fleetsupport({ replies: [['37074', 'acknowledged', 'm-1']] })
  const r = match(ack('2025-11-20T13:50:35Z'), apps)
  assert.notEqual(r.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-37074')
  // the same message matched again after its own line was written keeps its role
  const same = match(ack('2025-11-20T13:50:35Z', { message_id: 'm-1' }), apps)
  assert.equal(same.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-37074')
})

test('an acknowledgement long after every send is not guessed', () => {
  const r = match(ack('2025-11-20T15:30:00Z'), fleetsupport())
  assert.equal(r.status, 'ambiguous')
})

test('a rejection goes to the one role of the title still open, and stays with the owner while several are', () => {
  const several = match(no('2025-11-20T19:38:43Z'), fleetsupport({ replies: [['37125', 'rejection']] }))
  assert.equal(several.status, 'ambiguous')
  assert.equal(several.among.length, 3) // the rejected one is not among them
  const one = match(no('2025-11-20T19:38:43Z'), fleetsupport({ replies: [['37125', 'rejection'], ['37074', 'rejection'], ['36727', 'offer']] }))
  assert.equal(one.status, 'matched')
  assert.equal(one.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-37073')
  assert.equal(one.tie_break, 'only_open')
})

test('a follow-up to an offer goes to the one role offered, not the open ones (BrightClean offer reminder)', () => {
  const offer = (extra = {}) => ({ ...mail('Offer Expiry Reminder for Cleaning Operative', 'Your offer from FleetSupport for Cleaning Operative expires soon.', { domain: 'fleetsupport.example', date: '2025-11-25T09:00:00Z', kind: 'offer' }), ...extra })
  const r = match(offer(), fleetsupport({ replies: [['36727', 'offer', 'm-offer']] }))
  assert.equal(r.status, 'matched')
  assert.equal(r.app_id, '2025-11-20-fleetsupport-example-ltd-cleaning-operative-36727')
  assert.equal(r.tie_break, 'same_stage')
  // with no role at that stage, or two, it stays with the owner
  assert.equal(match(offer(), fleetsupport()).status, 'ambiguous')
  assert.equal(match(offer(), fleetsupport({ replies: [['36727', 'offer', 'm-a'], ['37074', 'offer', 'm-b']] })).status, 'ambiguous')
})

test('roles at two employers that tie are not a group', () => {
  const apps = applications([...EVENTS])
  const r = match(mail('Thanks for applying', 'We got your application.', { domain: 'ashbyhq.com', date: '2025-11-15T09:00:00Z' }), apps)
  assert.equal(r.group ?? null, null)
})
