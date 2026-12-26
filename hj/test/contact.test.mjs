// Plan 013 slice 1: the network's records and events. Written before the code. Each person the campaign reaches is a
// file with why they were picked, each step from found to closed is one checked timeline line, the invitation and
// message caps hold from the timeline, follow-ups due are worked out, and the 10 contacts of contacts.jsonl move over
// with nothing lost.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { validate, readTimeline, roleStates } from '../lib/timeline.mjs'
import { contactId, addContact, stageContact, showContacts, dueContacts, importContacts, researchContact, reachContact } from '../lib/contact.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-contact-'))
  made.push(root)
  const m = writePerson(root)
  const events = () => readTimeline(join(root, m.paths.timeline)).events
  const record = (id) => JSON.parse(readFileSync(join(root, 'campaign', 'network', 'people', `${id}.json`), 'utf8'))
  return { root, events, record }
}
const at = (iso) => new Date(iso)
const base = { ts: '2026-11-22T10:00:00Z', app_id: '2026-11-22-example-agency-alex-example', campaign_id: 'c1', model_revision: 47, by: 'agent', model: 'claude-opus-5-5' }
const alex = { name: 'Alex Example', role: 'Business Manager, Data Science and AI (UK)', company: 'Example Agency', kind: 'agency_recruiter', foundVia: 'company_people', reason: 'leads the UK data science and AI desk', profileUrl: 'https://www.linkedin.com/in/alex-example/', by: 'agent', model: 'claude-opus-5-5' }

test('events: the contact stages are checked like every other event', () => {
  const ok = (e) => assert.deepEqual(validate({ ...base, ...e }, 'c1'), [])
  const bad = (e, re) => assert.match(validate({ ...base, ...e }, 'c1').join('; '), re)
  ok({ event: 'contact/found', contact_id: base.app_id, found_via: 'my_connection', kind: 'technical_lead', reason: 'a 1st-degree connection who leads a platform team' })
  bad({ event: 'contact/found', contact_id: base.app_id, found_via: 'scraped', kind: 'technical_lead', reason: 'x' }, /found_via must be one of/)
  bad({ event: 'contact/found', contact_id: base.app_id, found_via: 'post', kind: 'technical_lead' }, /reason is required/)
  ok({ event: 'contact/connected', contact_id: base.app_id, connected_at: '2026-11-22' })
  ok({ event: 'contact/closed', contact_id: base.app_id, reason: 'no reply after one follow-up' })
  ok({ event: 'referral/received', contact_id: base.app_id, company: 'Example Agency client', role: 'AI Engineer', received_at: '2026-11-25' })
  ok({ event: 'response/received', kind: 'reply', received_at: '2026-11-23', contact_id: base.app_id })
  ok({ event: 'outreach/sent', channel: 'linkedin', recipient_role: 'recruiter', referenced_project: 'none', message_id: 'm1', contact_id: base.app_id, kind: 'connection_request' })
  bad({ event: 'outreach/sent', channel: 'linkedin', recipient_role: 'r', referenced_project: 'none', message_id: 'm1', kind: 'poke' }, /kind must be one of/)
  bad({ event: 'contact/closed', contact_id: 'Alex', reason: 'x' }, /contact_id must look like/)
})

test('contact add: a file with why the person was picked, and one contact/found line', () => {
  const c = campaign()
  const id = contactId({ date: '2026-11-22', company: 'Example Agency', name: 'Alex Example' })
  assert.equal(id, '2026-11-22-example-agency-alex-example')
  const r = addContact(c.root, { ...alex, now: at('2026-11-22T10:00:00Z') })
  assert.equal(r.id, id)
  const rec = c.record(id)
  assert.equal(rec.name, 'Alex Example')
  assert.deepEqual(rec.found, { via: 'company_people', reason: 'leads the UK data science and AI desk', on: '2026-11-22' })
  assert.equal(rec.stage, 'found')
  assert.equal(rec.connected, false)
  const e = c.events().at(-1)
  assert.equal(e.event, 'contact/found')
  assert.equal(e.app_id, id)
  assert.equal(e.contact_id, id)
  assert.equal(e.found_via, 'company_people')
  assert.throws(() => addContact(c.root, { ...alex, now: at('2026-11-23T10:00:00Z') }), /already a contact/)
  assert.throws(() => addContact(c.root, { ...alex, profileUrl: undefined, name: 'Alex Example', now: at('2026-11-24T10:00:00Z') }), /already a contact/)
  assert.throws(() => addContact(c.root, { ...alex, name: 'Someone', kind: 'boss' }), /kind must be one of/)
})

test('contact add: a 1st-degree connection starts connected, ready for a message', () => {
  const c = campaign()
  const r = addContact(c.root, { ...alex, foundVia: 'my_connection', connected: true, now: at('2026-11-22T10:00:00Z') })
  const rec = c.record(r.id)
  assert.equal(rec.connected, true)
  assert.equal(rec.stage, 'connected')
  assert.equal(rec.next.action, 'send the first message')
})

test('contact stage: each step writes its line and moves the record; steps out of order are refused', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-11-22T09:00:00Z') })
  assert.throws(() => stageContact(c.root, id, 'replied', { by: 'owner', model: 'owner', now: at('2026-11-22T09:30:00Z') }), /cannot go from found to replied/)
  stageContact(c.root, id, 'requested', { by: 'owner', model: 'owner', note: false, now: at('2026-11-22T10:00:00Z') })
  let e = c.events().at(-1)
  assert.equal(e.event, 'outreach/sent')
  assert.equal(e.kind, 'connection_request')
  assert.equal(e.with_note, false)
  assert.equal(e.contact_id, id)
  assert.equal(c.record(id).stage, 'requested')
  stageContact(c.root, id, 'connected', { by: 'owner', model: 'owner', now: at('2026-11-23T10:00:00Z') })
  assert.equal(c.events().at(-1).event, 'contact/connected')
  stageContact(c.root, id, 'messaged', { by: 'owner', model: 'owner', referencedProject: 'achievement/example-project', messageId: 'li-1', now: at('2026-11-23T11:00:00Z') })
  e = c.events().at(-1)
  assert.equal(e.kind, 'message')
  assert.equal(e.referenced_project, 'achievement/example-project')
  stageContact(c.root, id, 'replied', { by: 'owner', model: 'owner', now: at('2026-11-24T09:00:00Z') })
  e = c.events().at(-1)
  assert.equal(e.event, 'response/received')
  assert.equal(e.kind, 'reply')
  stageContact(c.root, id, 'closed', { by: 'owner', model: 'owner', reason: 'no roles for now; keep in touch', now: at('2026-11-24T10:00:00Z') })
  assert.equal(c.events().at(-1).event, 'contact/closed')
  const rec = c.record(id)
  assert.equal(rec.stage, 'closed')
  assert.deepEqual(rec.history.map((h) => h.stage), ['found', 'requested', 'connected', 'messaged', 'replied', 'closed'])
})

test('contact stage: one follow-up, then close; a message before connecting is refused on LinkedIn', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-11-22T09:00:00Z') })
  assert.throws(() => stageContact(c.root, id, 'messaged', { by: 'owner', model: 'owner', now: at('2026-11-22T09:10:00Z') }), /not connected/)
  stageContact(c.root, id, 'messaged', { by: 'owner', model: 'owner', channel: 'email', kind: 'email', now: at('2026-11-22T09:20:00Z') })
  stageContact(c.root, id, 'messaged', { by: 'owner', model: 'owner', channel: 'email', kind: 'email', now: at('2026-11-29T09:20:00Z') })
  assert.equal(c.events().at(-1).follow_up, true)
  assert.throws(() => stageContact(c.root, id, 'messaged', { by: 'owner', model: 'owner', channel: 'email', kind: 'email', now: at('2026-12-08T09:20:00Z') }), /one follow-up/)
})

test('contact stage: the invitation caps hold from the timeline, by day and by week', () => {
  const c = campaign()
  mkdirSync(join(c.root, 'campaign', 'network'), { recursive: true })
  writeFileSync(join(c.root, 'campaign', 'network', 'network.json'), JSON.stringify({ schema: 'hax.network/1', caps: { invitations: { day: 2, week: 3 }, messages: { day: 1 } } }))
  const ids = ['A One', 'B Two', 'C Three', 'D Four'].map((name, i) => addContact(c.root, { ...alex, name, profileUrl: `https://www.linkedin.com/in/p${i}/`, now: at('2026-11-23T08:00:00Z') }).id)
  stageContact(c.root, ids[0], 'requested', { by: 'owner', model: 'owner', now: at('2026-11-23T09:00:00Z') })
  stageContact(c.root, ids[1], 'requested', { by: 'owner', model: 'owner', now: at('2026-11-23T10:00:00Z') })
  assert.throws(() => stageContact(c.root, ids[2], 'requested', { by: 'owner', model: 'owner', now: at('2026-11-23T11:00:00Z') }), /daily cap for invitations \(2\)/)
  stageContact(c.root, ids[2], 'requested', { by: 'owner', model: 'owner', now: at('2026-11-24T09:00:00Z') })
  assert.throws(() => stageContact(c.root, ids[3], 'requested', { by: 'owner', model: 'owner', now: at('2026-11-25T09:00:00Z') }), /weekly cap for invitations \(3\)/)
})

test('contact due: first messages, follow-ups after five working days, then closes', () => {
  const c = campaign()
  const a = addContact(c.root, { ...alex, name: 'Ann Connected', profileUrl: 'https://www.linkedin.com/in/a/', foundVia: 'my_connection', connected: true, now: at('2026-11-17T09:00:00Z') }).id
  const b = addContact(c.root, { ...alex, name: 'Ben Quiet', profileUrl: 'https://www.linkedin.com/in/b/', foundVia: 'my_connection', connected: true, now: at('2026-11-10T09:00:00Z') }).id
  stageContact(c.root, b, 'messaged', { by: 'owner', model: 'owner', now: at('2026-11-14T09:00:00Z') }) // a Friday
  // Plan 041 S0: a new line may no longer carry a pre-2026-11-03 timestamp, so this fixture's old clock starts after
  // the cutoff; it is still two messages and a follow-up due before 2026-11-22.
  const d = addContact(c.root, { ...alex, name: 'Dee Twice', profileUrl: 'https://www.linkedin.com/in/d/', foundVia: 'my_connection', connected: true, now: at('2026-11-04T09:00:00Z') }).id
  stageContact(c.root, d, 'messaged', { by: 'owner', model: 'owner', now: at('2026-11-06T09:00:00Z') })
  stageContact(c.root, d, 'messaged', { by: 'owner', model: 'owner', now: at('2026-11-13T09:00:00Z') })
  const e = addContact(c.root, { ...alex, name: 'Eve Recent', profileUrl: 'https://www.linkedin.com/in/e/', foundVia: 'my_connection', connected: true, now: at('2026-11-19T09:00:00Z') }).id
  stageContact(c.root, e, 'messaged', { by: 'owner', model: 'owner', now: at('2026-11-20T09:00:00Z') })
  const due = dueContacts(c.root, { now: at('2026-11-22T12:00:00Z') })
  const by = Object.fromEntries(due.map((x) => [x.id, x.action]))
  assert.equal(by[a], 'send the first message')
  assert.equal(by[b], 'follow up once') // five working days after Friday 14 Nov is Friday 21 Nov
  assert.equal(by[d], 'close: no reply after the follow-up')
  assert.equal(by[e], undefined, 'messaged two days ago: nothing due yet')
})

test('contact show: one record, or every record at a stage', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-11-22T10:00:00Z') })
  addContact(c.root, { ...alex, name: 'Other Person', profileUrl: 'https://www.linkedin.com/in/o/', foundVia: 'my_connection', connected: true, now: at('2026-11-22T10:00:00Z') })
  assert.equal(showContacts(c.root, { id }).contacts[0].name, 'Alex Example')
  assert.deepEqual(showContacts(c.root, { stage: 'connected' }).contacts.map((x) => x.name), ['Other Person'])
  assert.equal(showContacts(c.root, {}).contacts.length, 2)
})

test('contacts are people, not roles: they stay out of the role states', () => {
  const c = campaign()
  addContact(c.root, { ...alex, now: at('2026-11-22T10:00:00Z') })
  assert.deepEqual(roleStates(c.events(), at('2026-11-22T12:00:00Z')), [])
})

test('contact import: the 10 old contacts move over with nothing lost, and an outreach line already sent is linked, not repeated', () => {
  const c = campaign()
  const old = [
    { id: 'c01', name: null, public_role: 'Engineering lead, Automations team', company: 'Exampleco27', professional_url: null, relationship: 'none', source: 'https://jobs.ashbyhq.com/exampleco27/a (team named in the posting, read 2026-10-26)', find_on_linkedin: 'https://www.linkedin.com/search/results/people/?keywords=x', status: 'not_contacted' },
    { id: 'c04', name: 'Rebecca Example', public_role: 'Talent Partner, People & Talent', company: 'Example Co', professional_url: null, relationship: 'none', source: 'Named in closed Example Co AI Engineer posting (read 2026-10-26)' },
    { id: 'c08', name: null, public_role: 'Recruitment agency (AI / data / tech)', company: 'Example Agency', professional_url: 'https://www.linkedin.com/company/example-agency/', relationship: 'none', source: 'owner, 28 Oct 2026' },
  ]
  const file = join(c.root, 'campaign', 'contacts.jsonl')
  writeFileSync(file, old.map((o) => JSON.stringify(o)).join('\n') + '\n')
  const r = importContacts(c.root, file, { by: 'agent', model: 'claude-opus-5-5', now: at('2026-11-22T12:00:00Z') })
  assert.equal(r.imported.length, 3)
  const recs = readdirSync(join(c.root, 'campaign', 'network', 'people')).map((f) => JSON.parse(readFileSync(join(c.root, 'campaign', 'network', 'people', f), 'utf8')))
  for (const o of old) {
    const rec = recs.find((x) => x.migrated_from?.id === o.id)
    assert.ok(rec, `${o.id} has a record`)
    assert.deepEqual(rec.migrated_from, o, 'every old field is kept')
    assert.equal(rec.company, o.company)
  }
  assert.equal(recs.find((x) => x.migrated_from.id === 'c04').kind, 'in_house_recruiter')
  assert.equal(recs.find((x) => x.migrated_from.id === 'c08').kind, 'agency_recruiter')
  assert.equal(recs.find((x) => x.migrated_from.id === 'c01').kind, 'technical_lead')
  assert.equal(recs.find((x) => x.migrated_from.id === 'c08').found.via, 'owner')
  assert.equal(c.events().filter((e) => e.event === 'contact/found').length, 3)
  assert.throws(() => importContacts(c.root, file, { by: 'agent', model: 'claude-opus-5-5', now: at('2026-11-22T13:00:00Z') }), /already imported/)
})

test('contact stage --existing: links a line already in the timeline instead of writing a second one', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-11-22T10:00:00Z') })
  const tl = join(c.root, 'campaign', 'timeline.jsonl')
  const sent = { ...base, ts: '2026-11-17T01:50:00Z', event: 'outreach/sent', app_id: '2026-11-17-example-job-10', channel: 'linkedin_connection_note', recipient_role: 'Business Manager, Example Agency', referenced_project: 'achievement/example-project', message_id: 'x', by: 'owner', model: 'owner' }
  writeFileSync(tl, readFileSync(tl, 'utf8') + JSON.stringify(sent) + '\n')
  const n = c.events().length
  stageContact(c.root, id, 'requested', { existing: { ts: sent.ts, app_id: sent.app_id }, by: 'owner', model: 'owner', now: at('2026-11-22T11:00:00Z') })
  assert.equal(c.events().length, n, 'no new line')
  const rec = c.record(id)
  assert.equal(rec.stage, 'requested')
  assert.deepEqual(rec.history.at(-1).line, { ts: sent.ts, app_id: sent.app_id, event: 'outreach/sent' })
  assert.equal(rec.history.at(-1).at, sent.ts, 'the step happened when the line says, not when it was linked')
  assert.equal(rec.next.due, '2026-12-08', 'three weeks from 17 Nov')
  assert.throws(() => stageContact(c.root, id, 'connected', { existing: { ts: '2026-01-01T00:00:00Z', app_id: sent.app_id }, by: 'owner', model: 'owner' }), /no contact\/connected line/)
})

test('a team with no named person yet: the next step is to find the person, not to send', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, name: null, role: 'Engineering lead, Automations team', company: 'Exampleco27', kind: 'technical_lead', foundVia: 'public_source', profileUrl: null, now: at('2026-11-22T10:00:00Z') })
  assert.equal(c.record(id).next.action, 'find a named person')
  assert.throws(() => stageContact(c.root, id, 'requested', { by: 'owner', model: 'owner' }), /no named person/)
})

test('034 S2: contact research records what a person posted or built, with its source and day, and nothing else changes', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-12-15T09:00:00Z') })
  const r = researchContact(c.root, id, { what: '  Posted about running evals for agent teams.  ', url: 'https://example.test/post', on: '2026-12-14', now: at('2026-12-15T10:00:00Z'), by: 'agent' })
  assert.equal(r.entry.what, 'Posted about running evals for agent teams.')
  assert.equal(r.entry.on, '2026-12-14')
  assert.equal(r.entry.url, 'https://example.test/post')
  const rec = c.record(id)
  assert.equal(rec.research.length, 1)
  assert.equal(rec.stage, 'found')
  assert.deepEqual(rec.read_at, [{ url: 'https://example.test/post', on: '2026-12-14' }])
  // A dry run and bad input write nothing.
  const before = JSON.stringify(rec)
  assert.equal(researchContact(c.root, id, { what: 'Another note', now: at('2026-12-15T10:01:00Z'), dryRun: true }).dry_run, true)
  assert.equal(JSON.stringify(c.record(id)), before)
  assert.throws(() => researchContact(c.root, id, { what: '   ' }), /what is required/)
  assert.throws(() => researchContact(c.root, id, { what: 'x', url: 'ftp://example.test/a' }), /http\(s\) link/)
  assert.throws(() => researchContact(c.root, id, { what: 'x', on: 'yesterday' }), /YYYY-MM-DD/)
  assert.throws(() => researchContact(c.root, 'nobody', { what: 'x' }), /no contact nobody/)
})

test('034 correction: contact reach records a public work email found or marked a guess, socials and the best route', () => {
  const c = campaign()
  const { id } = addContact(c.root, { ...alex, now: at('2026-12-15T09:00:00Z') })
  const found = reachContact(c.root, id, {
    email: 'alex@example-agency.example', emailSource: 'https://example-agency.example/team', linkedin: 'https://www.linkedin.com/in/alex-example',
    github: 'https://github.com/alex', x: 'https://x.com/alex', site: 'https://alex.example', best: 'linkedin_message', why: 'Answers messages in a day.',
    now: at('2026-12-15T10:00:00Z'), by: 'agent',
  })
  assert.equal(found.reach.email.address, 'alex@example-agency.example')
  assert.equal(found.reach.email.guessed, false)
  assert.equal(found.reach.email.source, 'https://example-agency.example/team')
  assert.equal(found.reach.socials.linkedin, 'https://www.linkedin.com/in/alex-example')
  assert.equal(found.reach.socials.github, 'https://github.com/alex')
  assert.equal(found.reach.best, 'linkedin_message')
  assert.equal(found.reach.why, 'Answers messages in a day.')
  const rec = c.record(id)
  assert.equal(rec.profile_url, 'https://www.linkedin.com/in/alex-example/')
  // A pattern-derived address is marked as a guess, never presented as found; a source is still required.
  const guessed = reachContact(c.root, id, { email: 'k.ramasamy@example-agency.example', emailGuessed: true, emailSource: 'https://example-agency.example/team', now: at('2026-12-15T10:01:00Z') })
  assert.equal(guessed.reach.email.guessed, true)
  assert.equal(guessed.reach.socials.linkedin, 'https://www.linkedin.com/in/alex-example', 'other routes stay')
  assert.throws(() => reachContact(c.root, id, { email: 'x@example-agency.example' }), /needs emailSource/)
  assert.throws(() => reachContact(c.root, id, { email: 'not-an-email', emailSource: 'https://example-agency.example/team' }), /must look like an address/)
  assert.throws(() => reachContact(c.root, id, { linkedin: 'https://example.test/me' }), /linkedin\.com link/)
  assert.throws(() => reachContact(c.root, id, { best: 'carrier pigeon' }), /best must be one of/)
  assert.throws(() => reachContact(c.root, id, {}), /name at least one route/)
  const before = JSON.stringify(c.record(id))
  assert.equal(reachContact(c.root, id, { site: 'https://alex.example', now: at('2026-12-15T10:02:00Z'), dryRun: true }).dry_run, true)
  assert.equal(JSON.stringify(c.record(id)), before)
})
