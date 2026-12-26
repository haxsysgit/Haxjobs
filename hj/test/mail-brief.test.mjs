// Plan 011 slice 7: what mail says needs the owner comes first in the briefing; stale inboxes are flagged.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, appendFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { brief, asBriefText } from '../lib/state.mjs'
import { writeCursor, writeRecord } from '../lib/mail/store.mjs'

const line = (o) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...o }) + '\n'

test('the briefing: tasks and invitations by deadline first, 48 hours marked, inboxes and decisions counted', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    const mailFields = { source: 'mail', account: 'apply', from_domain: 'acme.com', decided_by: 'rule:x', confidence: 0.9 }
    appendFileSync(tl, line({ ts: '2026-11-15T09:00:00Z', event: 'response/received', app_id: '2026-11-05-acme-ai-engineer', kind: 'task', received_at: '2026-11-15', deadline: '2026-11-17', message_id: '<1@x>', ...mailFields }))
    appendFileSync(tl, line({ ts: '2026-11-15T10:00:00Z', event: 'response/received', app_id: '2026-11-06-zeta-backend-engineer', kind: 'intro_call', received_at: '2026-11-15', deadline: '2026-11-25', message_id: '<2@x>', ...mailFields }))
    appendFileSync(tl, line({ ts: '2026-11-15T11:00:00Z', event: 'response/received', app_id: '2026-11-07-old-role', kind: 'task', received_at: '2026-11-01', deadline: '2026-11-03', message_id: '<3@x>', ...mailFields }))
    const mail = join(root, 'campaign', 'mail')
    mkdirSync(mail, { recursive: true })
    writeFileSync(join(mail, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'a@example.com', host: 'imap.example.com' }, { label: 'old', user: 'b@example.com', host: 'imap.example.com' }]))
    writeCursor(mail, 'apply', { mailboxes: {}, synced_at: '2026-11-16T08:00:00Z' })
    writeRecord(mail, { id: 'q1', account: 'apply', date: '2026-11-15T09:00:00Z', subject: 's', from: { domain: 'x.com' }, recognised: { kind: 'unknown' }, match: { status: 'none' } })
    const b = brief(root, { now: new Date('2026-11-16T09:00:00Z') })
    // Tidy (2026-12-01): the deadlines come from hj next, the one place they are worked out, so the two never disagree
    // (Exampleco29, 2026-12-01: rejected, yet the brief still showed its task as due). Only the next 48 hours.
    assert.deepEqual(b.urgent.map((d) => d.app_id), ['2026-11-05-acme-ai-engineer'])
    assert.equal(b.mail.due, undefined)
    assert.equal(b.mail.to_decide, 1)
    assert.deepEqual(b.mail.accounts.map((a) => [a.label, a.stale]), [['apply', false], ['old', true]])
    const text = asBriefText(b)
    assert.ok(text.indexOf('Due in the next 48 hours:') < text.indexOf('Roles:'))
    assert.match(text, /2026-11-05-acme-ai-engineer: reply: a task, by 2026-11-17/)
    assert.doesNotMatch(text.split('Roles:')[0], /zeta|old-role/)
    assert.match(text, /old never \(STALE, run hj mail sync\)/)
    assert.match(text, /1 message waits for a decision/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('an employer\'s reply with a deadline comes before roles whose 72 hours run out sooner (Exampleco16, 2026-12-01)', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(tl, line({ ts: '2026-11-15T09:00:00Z', event: 'role/scored', app_id: '2026-11-14-beta-cleaner', company: 'Beta', role: 'Cleaner', url: 'https://b.example/1', first_seen_at: '2026-11-14', verdict: 'APPLY', score: 60, profile: 'cleaning', found_via: 'feed:ashby' }))
    appendFileSync(tl, line({ ts: '2026-11-15T09:00:00Z', event: 'response/received', app_id: '2026-11-05-acme-ai-engineer', kind: 'interview', received_at: '2026-11-15', deadline: '2026-11-17T11:15:00Z' }))
    const b = brief(root, { now: new Date('2026-11-16T09:00:00Z') })
    assert.deepEqual(b.urgent.map((d) => d.app_id), ['2026-11-05-acme-ai-engineer', '2026-11-14-beta-cleaner'])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a role rejected after its task is no longer due (Exampleco29, 2026-12-01)', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(tl, line({ ts: '2026-11-15T09:00:00Z', event: 'response/received', app_id: '2026-11-05-acme-ai-engineer', kind: 'task', received_at: '2026-11-15', deadline: '2026-11-17' }))
    appendFileSync(tl, line({ ts: '2026-11-16T08:00:00Z', event: 'response/received', app_id: '2026-11-05-acme-ai-engineer', kind: 'rejection', received_at: '2026-11-16' }))
    const b = brief(root, { now: new Date('2026-11-16T09:00:00Z') })
    assert.deepEqual(b.urgent, [])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('no mail folder: the briefing says mail is not set up, and nothing breaks', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const b = brief(root, { now: new Date('2026-11-16T09:00:00Z') })
    assert.equal(b.mail.configured, false)
    assert.match(asBriefText(b), /Mail: not set up yet/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
