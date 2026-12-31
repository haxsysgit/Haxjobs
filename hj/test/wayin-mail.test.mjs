// Plan 034 S4: mail from a contact moves the contact to replied and the company to Talking, once per message.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { addContact, showContacts } from '../lib/contact.mjs'
import { openWayIn, planWayIn, showWayIn, readWayIns } from '../lib/wayin.mjs'
import { advanceContactsFromMail } from '../lib/wayin-mail.mjs'
import { mailApply } from '../lib/mail/index.mjs'
import { writeRecord } from '../lib/mail/store.mjs'
import { foryou } from '../lib/foryou.mjs'
import { addStrategy, agreeStrategy } from '../lib/strategy.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const NOW = new Date('2026-12-15T10:00:00Z')
const APP = '2026-11-20-acme-data-engineer'
const GOOD = 'Hi Sam, your post on review agents stuck with me, especially how your team tests them against real tickets. Could I ask how you measure an agent\'s answers?'

function rootWith() {
  const root = mkdtempSync(join(tmpdir(), 'hj-waymail-'))
  made.push(root)
  const m = writePerson(root)
  const line = (event, extra = {}) => JSON.stringify({ ts: '2026-11-20T10:00:00Z', event, app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...extra })
  writeFileSync(join(root, m.paths.timeline), [
    line('role/scored', { company: 'Acme', role: 'Data Engineer', url: 'https://x.test/a', first_seen_at: '2026-11-20', verdict: 'APPLY', score: 70, class: 'career' }),
    line('application/submitted', { submitted_at: '2026-11-20', treatment: 'T1', source: 'x.test', first_seen_at: '2026-11-20' }),
  ].join('\n') + '\n')
  mkdirSync(join(root, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'surfaces', 'policy.json'), JSON.stringify({ retired_emails: [], never_reintroduce: [] }))
  mkdirSync(join(root, 'model', 'track'), { recursive: true })
  writeFileSync(join(root, 'model', 'track', 'example-analysis.json'), JSON.stringify({ id: 'track/example-analysis', values: { name: 'Data and analysis', branches: ['Data engineer'], state: 'active', agent: 'hax-track-example-analysis' }, meta: {}, history: [] }))
  const plan = {
    id: 'people-plan', title: 'Meet the people behind the job', goal: 'Get a conversation with someone who hires', tracks: ['Data and analysis'],
    why: { kind: 'research', says: 'People hire people.', confidence: 'medium', sources: [{ title: 'Guide', url: 'https://example.test/people', date: '2026-12-01', claim: 'People hire people.' }] },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'People', steps: [{ id: 'find-people', label: 'Find the people behind the job', actor: 'agent', ability: 'people', starts: { on: 'agreed' } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }
  addStrategy(root, plan, { now: NOW, by: 'hax', model: 'deepseek-flash' })
  agreeStrategy(root, plan.id, { now: NOW, by: 'person', model: null, words: 'Yes.' })
  return root
}

const mailRecord = (id, messageId, name, domain, date = '2026-12-14T09:00:00Z') => ({
  id, account: 'apply', mailbox: 'INBOX', uid: 1, message_id: messageId, date,
  from: { address: `sam@${domain}`, name, domain }, subject: 'Re: data engineer', text: 'Thanks for reaching out, happy to talk.',
  links: [], attachments: [], own: false, bulk: false, recognised: { kind: 'unknown', decided_by: 'rule:not-job-related', confidence: 0.4 }, match: null,
})

test('034 S4: mail from a contact moves the contact to replied and the company to Talking, and says so in For you', () => {
  const root = rootWith()
  const sam = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', connected: true, apps: [APP], by: 'agent', model: 'deepseek-flash', now: NOW })
  planWayIn(root, APP, { first: sam.id, channel: 'message', opener: GOOD, why: 'Sam leads the team.', due: '2026-12-16', now: NOW })
  writeRecord(join(root, 'campaign', 'mail'), mailRecord('m1', '<sam-reply@acme.test>', 'Sam Example', 'acme.test'))
  const moved = advanceContactsFromMail(root, { now: NOW, model: 'deepseek-flash' })
  assert.equal(moved.length, 1)
  assert.equal(moved[0].contact_id, sam.id)
  const contact = showContacts(root, { id: sam.id }).contacts[0]
  assert.equal(contact.stage, 'replied')
  assert.equal(contact.mail_moved.length, 1)
  const way = showWayIn(root, APP, { now: NOW })
  assert.equal(way.talking, true)
  assert.equal(way.plan.next.action, 'Answer Sam Example')
  const lines = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.filter((e) => e.event === 'response/received' && e.contact_id === sam.id)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].source, 'mail')
  assert.equal(lines[0].message_id, '<sam-reply@acme.test>')
  assert.equal(lines[0].decided_by, 'rule:contact-mail')
  assert.ok(foryou(root, { now: NOW }).updates.some((u) => /Talking to Sam Example at Acme after their reply\./.test(u.text)))
  // A second read of the same mailbox changes nothing.
  assert.deepEqual(advanceContactsFromMail(root, { now: NOW, model: 'deepseek-flash' }), [])
})

test('034 S4: a contact reply already logged on the job links that line instead of writing another', () => {
  const root = rootWith()
  const sam = addContact(root, { name: 'Sam Example', role: 'Engineering Manager', company: 'Acme', kind: 'hiring_manager', foundVia: 'company_people', reason: 'leads the data team', connected: true, apps: [APP], by: 'agent', model: 'deepseek-flash', now: NOW })
  planWayIn(root, APP, { first: sam.id, channel: 'message', opener: GOOD, why: 'Sam leads the team.', due: '2026-12-16', now: NOW })
  writeRecord(join(root, 'campaign', 'mail'), mailRecord('m1', '<sam-reply@acme.test>', 'Sam Example', 'acme.test'))
  const tl = join(root, 'campaign', 'timeline.jsonl')
  const jobLine = { ts: '2026-12-15T09:00:00Z', event: 'response/received', app_id: APP, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', kind: 'acknowledged', received_at: '2026-12-14', source: 'mail', message_id: '<sam-reply@acme.test>', account: 'apply', from_domain: 'acme.test', decided_by: 'rule:reply', confidence: 0.9 }
  writeFileSync(tl, readTimeline(tl).events.map((e) => JSON.stringify(e)).join('\n') + '\n' + JSON.stringify(jobLine) + '\n')
  const proposal = join(root, 'proposal.json')
  writeFileSync(proposal, JSON.stringify({ events: [] }))
  // mailApply runs the contact move after applying its lines.
  const out = mailApply(root, proposal, { now: NOW })
  assert.ok(Array.isArray(out.contact_mail))
  const contact = showContacts(root, { id: sam.id }).contacts[0]
  assert.equal(contact.stage, 'replied')
  assert.equal(contact.history.at(-1).line.app_id, APP, 'the contact stage links the job line')
  assert.equal(readTimeline(tl).events.filter((e) => e.message_id === '<sam-reply@acme.test>').length, 1, 'no second line for the message')
  assert.deepEqual(readWayIns(root, { now: NOW }).due.map((x) => x.app_id), [APP], 'the answer step is agent-owned and not a For you need')
})
