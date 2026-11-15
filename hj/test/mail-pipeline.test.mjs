// Plan 011 slices 4 to 6 end to end on a scratch campaign: kept records are recognised and matched, the unclear
// ones are decided through the fixed shape, the lines are proposed (nothing written), and only the approved lines
// go into the timeline, once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { writeRecord } from '../lib/mail/store.mjs'
import { mailReview, mailDecide, mailPropose, mailApply } from '../lib/mail/index.mjs'
import { readTimeline, inFlight } from '../lib/timeline.mjs'

const line = (o) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...o }) + '\n'
const rec = (id, subject, text, { domain = 'ashbyhq.com', name = '', date = '2026-11-10T09:00:00Z', links = [] } = {}) =>
  ({ id, account: 'apply', mailbox: 'INBOX', uid: 1, message_id: `<${id}@x>`, date, from: { address: `a@${domain}`, name, domain }, subject, text, links, attachments: [], own: false, bulk: false, recognised: null, match: null })

test('review, decide, propose, apply: only approved lines go in, and each message once', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(tl, line({ ts: '2026-11-05T09:00:00Z', event: 'role/scored', app_id: '2026-11-05-acme-ai-engineer', company: 'Acme', role: 'AI Engineer', url: 'https://jobs.ashbyhq.com/acme/1111', first_seen_at: '2026-11-05', verdict: 'APPLY', score: 80 }))
    appendFileSync(tl, line({ ts: '2026-11-06T09:00:00Z', event: 'application/submitted', app_id: '2026-11-05-acme-ai-engineer', submitted_at: '2026-11-06', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-05' }))
    appendFileSync(tl, line({ ts: '2026-11-05T09:00:00Z', event: 'role/scored', app_id: '2026-11-05-zeta-backend-engineer', company: 'Zeta', role: 'Backend Engineer', url: 'https://jobs.lever.co/zeta/2222', first_seen_at: '2026-11-05', verdict: 'APPLY', score: 70 }))
    const mailDir = join(root, 'campaign', 'mail')
    writeRecord(mailDir, rec('ack1', 'Thanks for applying to Acme', 'Thank you for applying for the AI Engineer role at Acme.', { name: 'Acme' }))
    writeRecord(mailDir, rec('rej1', 'Your application to Acme', 'Unfortunately we have decided not to move forward with your application.', { name: 'Acme', date: '2026-11-12T09:00:00Z' }))
    writeRecord(mailDir, rec('odd1', 'Following up', 'Can we talk on Tuesday?', { domain: 'zeta.io', name: 'Sam', date: '2026-11-13T09:00:00Z' }))
    writeRecord(mailDir, rec('alert', '20 new jobs', 'Recommended jobs for you', { domain: 'linkedin.com' }))

    const r = mailReview(root)
    assert.equal(r.counts.records, 4)
    assert.equal(r.counts.kind.acknowledged, 1)
    assert.equal(r.counts.kind.rejection, 1)
    assert.deepEqual(r.questions.map((q) => q.id), ['odd1'])

    // the fixed shape refuses anything else
    assert.throws(() => mailDecide(root, 'odd1', { kind: 'reply to them' }), /kind must be one of/)
    assert.throws(() => mailDecide(root, 'odd1', { kind: 'intro_call', app_id: '2026-11-05-nobody' }), /not in the timeline/)
    mailDecide(root, 'odd1', { kind: 'intro_call', app_id: '2026-11-05-zeta-backend-engineer', by: 'owner' })
    assert.equal(mailReview(root).questions.length, 0) // the decision is kept on a second review

    const before = readFileSync(tl, 'utf8')
    const p = mailPropose(root, { model: 'claude-opus-5-5' })
    assert.equal(readFileSync(tl, 'utf8'), before) // proposing writes nothing to the timeline
    assert.deepEqual(p.events.map((e) => [e.app_id, e.kind]), [
      ['2026-11-05-acme-ai-engineer', 'acknowledged'], ['2026-11-05-acme-ai-engineer', 'rejection'], ['2026-11-05-zeta-backend-engineer', 'intro_call']])
    assert.ok(p.events.every((e) => e.source === 'mail' && e.account === 'apply' && e.message_id && e.decided_by))
    assert.equal(p.events[2].confidence, 1)

    // the owner approves 1 and 3 only
    const a = mailApply(root, p.file, { only: [1, 3] })
    assert.deepEqual(a.added, [1, 3])
    const kinds = readTimeline(tl).events.filter((e) => e.source === 'mail').map((e) => e.kind)
    assert.deepEqual(kinds, ['acknowledged', 'intro_call'])
    // applying the same file again writes nothing new for 1 and 3
    const again = mailApply(root, p.file, { only: [1, 3] })
    assert.deepEqual(again.added, [])
    assert.equal(again.refused.length, 2)
    // the next proposal holds only the rejection
    const next = mailPropose(root, { model: 'claude-opus-5-5', write: false })
    assert.deepEqual(next.events.map((e) => e.kind), ['rejection'])
    assert.equal(inFlight(readTimeline(tl).events).find((x) => x.app_id === '2026-11-05-zeta-backend-engineer').event, 'response/received')
  } finally { rmSync(root, { recursive: true, force: true }) }
})
