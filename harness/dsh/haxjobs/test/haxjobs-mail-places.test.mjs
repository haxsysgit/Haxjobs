// Plan 011.5 M3, 16 December 2026: mail in HaxJobs v3's places, after A job's Email, Network's Mail senders and
// Under the desk's Mail read fold were built. The shaping is pure; the source checks keep the wiring and the rules:
// no email address, no message body, no reply or delete action.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { mailKindLabel, kindsWords, mailJobRows, mailPeopleRows, mailActivityView } from '../hj-shell/app/v3/mailPlaces.js'
import { jobView } from '../hj-shell/app/v3/job.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell')
const src = (f) => readFileSync(join(DIR, 'app', f), 'utf8')

test('mail kinds and a job\'s mail: newest first, friendly kinds, name and domain only, http links only', () => {
  assert.equal(mailKindLabel('unknown'), 'Not sorted yet')
  assert.equal(mailKindLabel('interview'), 'Interview')
  assert.equal(mailKindLabel('intro_call'), 'Intro Call')
  assert.equal(kindsWords({ unknown: 20, task: 3 }), 'Task 3 · Not sorted yet 20')
  const rows = mailJobRows([
    { id: 'a', on: '2026-11-23', when: '23 Nov', kind: 'acknowledged', kind_label: 'Acknowledged', subject: 'Thanks', from: { name: 'Mitie', domain: 'mitie.com' }, attachments: 0, open_url: 'https://mail.google.com/mail/u/0/#all/thread-f:1' },
    { id: 'b', on: '2026-12-01', when: '1 Dec', kind: 'offer', kind_label: 'Offer', subject: 'Your offer', from: { name: 'Jane Smith', domain: 'mitie.com' }, attachments: 2, deadline: '2026-12-08', deadline_when: '8 Dec', open_url: 'javascript:alert(1)' },
  ])
  assert.deepEqual(rows.map((r) => r.id), ['b', 'a'], 'newest first')
  assert.equal(rows[0].kindLabel, 'Offer')
  assert.equal(rows[0].fromName, 'Jane Smith')
  assert.equal(rows[0].fromDomain, 'mitie.com')
  assert.equal(rows[0].attachments, 2)
  assert.equal(rows[0].deadlineWhen, '8 Dec')
  assert.equal(rows[0].url, null, 'a non-http link is never shown')
  assert.equal(rows[1].url, 'https://mail.google.com/mail/u/0/#all/thread-f:1')
  assert.equal(mailJobRows(null).length, 0)
})

test('A job carries its mail from the role read, so the Email section can show it', () => {
  const view = jobView({
    app_id: '2026-11-23-mitie-cleaner', company: 'Mitie', role: 'Cleaner', stage: 'sent', stage_n: 5, tab: 'sent',
    mail: [{ id: 'm1', when: '1 Dec', kind: 'offer', kind_label: 'Offer', subject: 'Your offer', from: { name: 'Jane Smith', domain: 'mitie.com' }, attachments: 0, open_url: 'https://mail.google.com/mail/u/0/#all/thread-f:1' }],
  })
  assert.equal(view.mail.length, 1)
  assert.equal(view.mail[0].kindLabel, 'Offer')
  assert.equal(view.mail[0].subject, 'Your offer')
  assert.equal(jobView({ app_id: 'x', company: 'Acme', role: 'Analyst' }).mail.length, 0)
})

test('Network mail senders: person only, initials, kinds, the jobs their mail is tied to', () => {
  const rows = mailPeopleRows([
    { id: 'p1', name: 'Rehana Begum (Our Newham)', domain: 'newham.gov.uk', messages: 23, kinds: { unknown: 20, task: 3 }, last_on: '2026-12-16', last_when: '16 Dec', last_subject: 'Bank of England programme', apps: ['2026-12-03-serco-operational-support-officer'] },
    { id: 'p2', name: 'Francesca Siniscalchi', domain: 'gitlab.com', messages: 1, kinds: { rejection: 1 }, last_on: '2026-12-16', last_when: '16 Dec', last_subject: 'Thanks', apps: [] },
  ], { roles: { '2026-12-03-serco-operational-support-officer': { company: 'Serco', role: 'Operational Support Officer' } } })
  assert.deepEqual(rows.map((r) => r.name), ['Francesca Siniscalchi', 'Rehana Begum (Our Newham)'])
  const rehana = rows[1]
  assert.equal(rehana.initials, 'RB')
  assert.equal(rehana.messages, 23)
  assert.equal(rehana.kindsText, 'Task 3 · Not sorted yet 20')
  assert.deepEqual(rehana.apps, [{ id: '2026-12-03-serco-operational-support-officer', label: 'Serco · Operational Support Officer' }])
  assert.equal(rows[0].apps.length, 0)
  assert.equal(mailPeopleRows(null).length, 0)
})

test('Under the desk mail read: totals, newest days and a one-line summary, null without a read', () => {
  assert.equal(mailActivityView(null), null)
  const view = mailActivityView({ total: { read: 859, noise: 667, tied: 85, by_timeline: 60, logged: 60, ambiguous: 13, unsorted: 83 }, days: [{ on: '2026-12-16', when: '16 Dec', read: 11, noise: 7, tied: 1, unsorted: 2 }, { on: '2026-12-15', when: '15 Dec', read: 13, noise: 8, tied: 2, unsorted: 1 }] })
  assert.equal(view.summary, '859 messages read · 85 tied to jobs · 83 to sort')
  assert.equal(view.lastDay, '2026-12-16')
  assert.equal(view.days.length, 2)
  assert.equal(view.total.noise, 667)
  assert.equal(mailActivityView({ days: [] }).summary, 'No mail read yet')
})

test('the mail places are wired: A job Email, Network Mail tab, Under the desk Mail read, watch note; no reply or delete', () => {
  const job = src('v3/Job.jsx')
  const jobShape = src('v3/job.js')
  const network = src('v3/Network.jsx')
  const desk = src('v3/Desk.jsx')
  const watch = src('v3/WatchSheet.jsx')
  const css = src('v3/mail-places.css')
  for (const word of ['Email', 'job-mail-list', 'from your inbox', 'Open in Gmail', 'view.mail']) assert.ok(job.includes(word), word)
  assert.match(jobShape, /mailJobRows\(role\.mail\)/)
  for (const word of ["'Mail'", 'mailPeople', 'mailPeopleRows', 'MailPeople']) assert.ok(network.includes(word), word)
  for (const word of ['Mail read', 'mailActivityView', 'mailp-days', 'Open Gmail connector']) assert.ok(desk.includes(word), word)
  assert.match(watch, /out\?\.mail/)
  assert.match(watch, /new message/)
  assert.ok(!job.includes('\u2014'), 'no em dashes in A job')
  assert.ok(!network.includes('\u2014'), 'no em dashes in Network')
  assert.ok(!desk.includes('\u2014'), 'no em dashes in Under the desk')
  assert.ok(!css.includes('\u2014'), 'no em dashes in the mail styles')
  assert.ok(!/mail_reply|mail_delete|mail_send/.test(job + network + desk), 'no reply, delete or send action in the mail places')
})
