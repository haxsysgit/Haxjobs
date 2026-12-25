// Plan 011.5 M3: mail in its places. The reads over kept mail records and the timeline, on a temporary person folder:
// a job's mail, For you needs from mail, People from mail and what Hax did with mail. No network, no real mailbox.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { paths } from '../lib/root.mjs'
import { writeRecord } from '../lib/mail/store.mjs'
import { messageDate } from '../lib/mail/provider.mjs'
import { loadMail, resolveJob, mailForJob, mailNeeds, mailPeople, mailActivity, fromPerson, openUrl } from '../lib/mail/places.mjs'
import { foryou } from '../lib/foryou.mjs'

const NOW = new Date('2026-12-15T09:00:00Z')
const APP = '2026-12-01-acme-cleaner-101'
const APP2 = '2026-12-01-acme-cleaner-102'
const APP3 = '2026-12-01-beta-data-analyst'

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-places-'))
  writePerson(root)
  const p = paths(root)
  const line = (e) => appendFileSync(p.timeline, `${JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'test', ...e })}\n`)
  const rec = (id, o = {}) => {
    const r = {
      id, account: 'apply', mailbox: 'INBOX', message_id: `<${id}@x.example>`, thread_id: o.thread_id ?? `1a2b3c4d5e6f70${id.slice(-2).padStart(2, '0')}`,
      gmail_id: o.gmail_id === undefined ? `1a2b3c4d5e6f71${id.slice(-2).padStart(2, '0')}` : o.gmail_id,
      date: o.date ?? '2026-12-10T10:00:00.000Z', fetched_at: o.fetched_at ?? '2026-12-14T14:30:00Z',
      from: { address: o.address ?? 'jane.doe@acme.example', name: o.name ?? 'Jane Doe', domain: o.domain ?? 'acme.example' },
      reply_to: null, to: ['me@example.test'], subject: o.subject ?? 'About your application', text: 'SECRET BODY TEXT https://secret.example/link',
      text_cut: false, links: ['https://secret.example/link'], attachments: o.attachments ?? [], own: o.own ?? false, bulk: o.bulk ?? false,
      recognised: { kind: o.kind ?? 'acknowledged', confidence: 0.9, deadline: o.deadline ?? null },
      match: o.match ?? { status: 'none', app_id: null },
    }
    writeRecord(p.mail, r)
    return r
  }
  return { root, p, line, rec, done: () => rmSync(root, { recursive: true, force: true }) }
}

test('resolveJob: the timeline line for a message names its job before the matcher; then matched or decided; else ambiguous or none', () => {
  const logged = new Map([['<a@x>', { app_id: APP, event: 'response/received' }]])
  assert.deepEqual(resolveJob({ message_id: '<a@x>', match: { status: 'ambiguous', among: [APP, APP2] } }, logged).app_id, APP)
  assert.equal(resolveJob({ message_id: '<a@x>', match: { status: 'ambiguous' } }, logged).how, 'timeline')
  assert.deepEqual(resolveJob({ message_id: '<b@x>', match: { status: 'matched', app_id: APP2 } }, logged), { app_id: APP2, how: 'matched', line: null, among: [] })
  assert.equal(resolveJob({ match: { status: 'decided', app_id: APP3 } }, logged).how, 'decided')
  assert.deepEqual(resolveJob({ match: { status: 'ambiguous', among: [APP, APP2] } }, logged).among, [APP, APP2])
  assert.equal(resolveJob({ match: { status: 'none' } }, logged).how, 'none')
})

test('mailForJob: a job\'s mail in date order, with no address, body or message link; noise left out', () => {
  const t = setup()
  try {
    t.line({ ts: '2026-12-02T09:00:00Z', event: 'response/received', app_id: APP, kind: 'acknowledged', message_id: '<r01@x.example>', source: 'mail' })
    t.rec('r01', { date: '2026-12-02T08:59:00.000Z', match: { status: 'ambiguous', among: [APP, APP2] } })
    t.rec('r02', { date: '2026-12-05T10:00:00.000Z', kind: 'task', deadline: '2026-12-20', subject: 'Your assessment', match: { status: 'matched', app_id: APP }, attachments: ['brief.pdf'] })
    t.rec('r03', { date: '2026-12-06T10:00:00.000Z', kind: 'noise', match: { status: 'skipped', app_id: null } })
    t.rec('r04', { date: '2026-12-07T10:00:00.000Z', kind: 'rejection', match: { status: 'matched', app_id: APP3 } })
    const rows = mailForJob(t.root, APP)
    assert.deepEqual(rows.map((r) => [r.id, r.kind, r.how, r.logged]), [['r01', 'acknowledged', 'timeline', true], ['r02', 'task', 'matched', false]])
    const task = rows[1]
    assert.equal(task.kind_label, 'Task')
    assert.equal(task.when, '5 Dec')
    assert.equal(task.deadline_when, '20 Dec')
    assert.equal(task.attachments, 1)
    assert.deepEqual(task.from, { name: 'Jane Doe', domain: 'acme.example' })
    assert.match(task.open_url, /^https:\/\/mail\.google\.com\/mail\/u\/0\/#all\/thread-f:\d+$/)
    const text = JSON.stringify(rows)
    for (const leak of ['jane.doe@', 'SECRET BODY', 'secret.example', 'me@example.test']) assert.equal(text.includes(leak), false, leak)
    assert.deepEqual(mailForJob(t.root, '2026-12-01-nobody-here'), [])
  } finally { t.done() }
})

test('openUrl: Gmail records get the thread link without an address; IMAP records get none', () => {
  assert.equal(openUrl({ gmail_id: 'x', thread_id: '1a274ee5e0785265' }), 'https://mail.google.com/mail/u/0/#all/thread-f:1884561718298301029')
  assert.equal(openUrl({ gmail_id: null, thread_id: null }), null)
})

test('mailNeeds: an unanswered invitation, offer or task tied to a job is raised once; logged, settled, old, unplaced and own mail are not', () => {
  const t = setup()
  try {
    // raised: an interview matched to APP, not in the timeline
    t.rec('n01', { date: '2026-12-12T10:00:00.000Z', kind: 'interview', subject: 'Interview invitation', match: { status: 'matched', app_id: APP } })
    // raised: an offer that could be APP2 or APP3, nothing later for either
    t.rec('n02', { date: '2026-12-13T10:00:00.000Z', kind: 'offer', name: 'Acme Resourcing', match: { status: 'ambiguous', among: [APP2, APP3] } })
    // raised, with its deadline: a task
    t.rec('n03', { date: '2026-12-13T11:00:00.000Z', kind: 'task', deadline: '2026-12-18', subject: 'Assessment', match: { status: 'matched', app_id: APP3 } })
    // not raised: logged (today's consultations show it), settled by a later outcome, too old, unplaced, own
    t.line({ ts: '2026-12-12T12:00:00Z', event: 'response/received', app_id: APP2, kind: 'interview', message_id: '<n04@x.example>', source: 'mail' })
    t.rec('n04', { date: '2026-12-12T11:00:00.000Z', kind: 'interview', match: { status: 'matched', app_id: APP2 } })
    t.rec('n05', { date: '2026-12-10T10:00:00.000Z', kind: 'offer', match: { status: 'matched', app_id: '2026-11-01-gamma-porter' } })
    t.line({ ts: '2026-12-11T09:00:00Z', event: 'outcome/recorded', app_id: '2026-11-01-gamma-porter', outcome: 'offer' })
    t.rec('n06', { date: '2026-11-20T10:00:00.000Z', kind: 'interview', match: { status: 'matched', app_id: APP } })
    t.rec('n07', { date: '2026-12-13T10:00:00.000Z', kind: 'task', match: { status: 'none' } })
    t.rec('n08', { date: '2026-12-13T10:00:00.000Z', kind: 'interview', own: true, match: { status: 'matched', app_id: APP } })
    t.rec('n09', { date: '2026-12-12T10:00:00.000Z', kind: 'task', deadline: '2026-12-14', match: { status: 'matched', app_id: APP } })
    const needs = mailNeeds(t.root, { now: NOW })
    assert.deepEqual(needs.map((n) => n.id).sort(), ['mail:n01', 'mail:n02', 'mail:n03'])
    const inv = needs.find((n) => n.id === 'mail:n01')
    assert.equal(inv.title, 'Answer the interview invitation from Jane Doe')
    assert.equal(inv.app_id, APP)
    assert.deepEqual(inv.go, { place: 'job', app_id: APP })
    assert.deepEqual(inv.answers.map((a) => a.label), ['Help me reply', 'Open the email', 'Done'])
    assert.match(inv.answers[0].reply, /Send nothing/)
    assert.match(inv.answers[1].open, /^https:\/\/mail\.google\.com\/mail\/u\/0\//)
    assert.equal(inv.urgentReplyKind, 'interview')
    const offer = needs.find((n) => n.id === 'mail:n02')
    assert.equal(offer.app_id, null)
    assert.match(offer.say, /could be one of 2 jobs/)
    assert.equal(needs.find((n) => n.id === 'mail:n03').due, '2026-12-18T23:59:00Z')
    assert.equal(JSON.stringify(needs).includes('jane.doe@'), false)

    // For you carries them, once each, with the mail marker; an interview not answered is urgent
    const fy = foryou(t.root, { now: NOW })
    const fromMail = fy.needs.filter((n) => n.mail)
    assert.deepEqual(fromMail.map((n) => n.id).sort(), ['mail:n01', 'mail:n02', 'mail:n03'])
    const fyInv = fromMail.find((n) => n.id === 'mail:n01')
    assert.equal(fyInv.urgent, true)
    assert.equal(fyInv.urgent_why, 'Interview invitation not answered')
    assert.equal(fyInv.answers[1].open, inv.answers[1].open)
  } finally { t.done() }
})

test('mailPeople: only people writing in person, grouped by name and domain, with their kinds and jobs', () => {
  const t = setup()
  try {
    t.rec('p01', { date: '2026-12-05T10:00:00.000Z', kind: 'interview', match: { status: 'matched', app_id: APP } })
    t.rec('p02', { date: '2026-12-08T10:00:00.000Z', kind: 'rejection', subject: 'Update', match: { status: 'matched', app_id: APP2 } })
    t.rec('p03', { address: 'noreply@acme.example', name: 'Acme Careers' })
    t.rec('p04', { address: 'sam@lists.example', name: 'Sam Smith', bulk: true })
    t.rec('p05', { address: 'me@example.test', name: 'Me Myself', own: true })
    t.rec('p06', { address: 'talent@beta.example', name: 'Beta Talent Team', domain: 'beta.example' })
    t.rec('p07', { address: 'r.begum@council.example', name: 'Rehana Begum (Our Council)', domain: 'council.example', kind: 'lead', date: '2026-12-09T10:00:00.000Z' })
    const people = mailPeople(t.root)
    assert.deepEqual(people.map((p) => p.name), ['Rehana Begum (Our Council)', 'Jane Doe'])
    const jane = people.find((p) => p.name === 'Jane Doe')
    assert.equal(jane.messages, 2)
    assert.deepEqual(jane.kinds, { interview: 1, rejection: 1 })
    assert.deepEqual(jane.apps, [APP, APP2])
    assert.equal(jane.last_when, '8 Dec')
    assert.equal(jane.last_subject, 'Update')
    assert.equal(JSON.stringify(people).includes('@'), false)
    assert.equal(fromPerson({ from: { address: 'no-reply@x.example', name: 'Jo Bloggs' } }), false)
    assert.equal(fromPerson({ from: { address: 'jo@x.example', name: 'Jo' } }), false)
  } finally { t.done() }
})

test('mailActivity: by day, noise counted apart, tied and unclear mail counted, since respected', () => {
  const t = setup()
  try {
    t.line({ ts: '2026-12-02T09:00:00Z', event: 'response/received', app_id: APP, kind: 'acknowledged', message_id: '<a01@x.example>' })
    t.rec('a01', { date: '2026-12-02T08:59:00.000Z' })
    t.rec('a02', { date: '2026-12-02T10:00:00.000Z', kind: 'noise', match: { status: 'skipped' } })
    t.rec('a03', { date: '2026-12-03T10:00:00.000Z', kind: 'unknown', match: { status: 'ambiguous', among: [APP, APP2] } })
    const all = mailActivity(t.root)
    assert.deepEqual(all.total, { read: 3, noise: 1, tied: 1, by_timeline: 1, logged: 1, ambiguous: 1, unsorted: 1, unmatched_replies: 1, suspicious: 0, to_decide: 2 })
    assert.deepEqual(all.days.map((d) => d.on), ['2026-12-03', '2026-12-02'])
    assert.equal(mailActivity(t.root, { since: '2026-12-03' }).total.read, 1)
  } finally { t.done() }
})

test('dates: a wrong Date header gives way to Gmail\'s receive time, and a record kept with one shows under its fetch day', () => {
  const received = Date.parse('2026-12-13T10:00:00Z')
  assert.equal(messageDate('Mon, 19 Jan 2612 13:02:00 +0000', String(received)).toISOString(), '2026-12-13T10:00:00.000Z')
  assert.equal(messageDate('Sat, 13 Dec 2026 09:00:00 +0000', String(received)).toISOString(), '2026-12-13T09:00:00.000Z')
  assert.equal(messageDate('not a date', String(received)).toISOString(), '2026-12-13T10:00:00.000Z')
  assert.equal(messageDate('Sat, 13 Dec 2026 09:00:00 +0000', undefined).toISOString(), '2026-12-13T09:00:00.000Z')
  const t = setup()
  try {
    t.rec('d01', { date: '2612-01-19T13:02:00.000Z', fetched_at: '2026-12-14T14:30:00Z', kind: 'unknown', match: { status: 'matched', app_id: APP } })
    assert.equal(mailForJob(t.root, APP)[0].on, '2026-12-14')
    assert.deepEqual(mailActivity(t.root).days.map((d) => d.on), ['2026-12-14'])
    assert.equal(loadMail(t.root).records.length, 1)
  } finally { t.done() }
})
