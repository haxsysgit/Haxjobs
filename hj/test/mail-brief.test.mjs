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
    assert.deepEqual(b.mail.due.map((d) => [d.app_id, d.within_48h]), [['2026-11-05-acme-ai-engineer', true], ['2026-11-06-zeta-backend-engineer', false]])
    assert.equal(b.mail.to_decide, 1)
    assert.deepEqual(b.mail.accounts.map((a) => [a.label, a.stale]), [['apply', false], ['old', true]])
    const text = asBriefText(b)
    assert.ok(text.indexOf('Due from mail:') < text.indexOf('Roles in flight'))
    assert.match(text, /!! 2026-11-17 {2}2026-11-05-acme-ai-engineer {2}task/)
    assert.match(text, /old never \(STALE, run hj mail sync\)/)
    assert.match(text, /1 message waits for a decision/)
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
