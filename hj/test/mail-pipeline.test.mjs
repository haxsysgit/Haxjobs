// Plan 011 slices 4 to 6 end to end on a scratch campaign: kept records are recognised and matched, the unclear
// ones are decided through the fixed shape, the lines are proposed (nothing written), and only the approved lines
// go into the timeline, once.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, readFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { writeRecord, listRecords } from '../lib/mail/store.mjs'
import { paths } from '../lib/root.mjs'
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

    // Plan 035: a dry-run (and `mail review --list`) reads and classifies without writing to the mail store.
    const dry = mailReview(root, { dryRun: true })
    assert.equal(dry.counts.records, 4)
    assert.equal(dry.counts.kind.acknowledged, 1)
    assert.ok(listRecords(paths(root).mail).every((x) => !x.recognised && !x.match), 'dry-run wrote nothing')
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

test('lines the owner already logged are not proposed again: a second rejection, a task after a role closed, a task an old screen line covers', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    const sent = (app, company, role, url) => {
      appendFileSync(tl, line({ ts: '2026-11-01T09:00:00Z', event: 'role/scored', app_id: app, company, role, url, first_seen_at: '2026-11-01', verdict: 'APPLY', score: 80 }))
      appendFileSync(tl, line({ ts: '2026-11-01T10:00:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-11-01', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-01' }))
    }
    sent('2026-11-01-acme-ai-engineer', 'Acme', 'AI Engineer', 'https://jobs.ashbyhq.com/acme/1111')
    sent('2026-11-01-civic-fast-stream', 'Civic', 'Fast Stream', 'https://civic.example/apply')
    // the owner logged Acme's rejection on 2 November, and Civic's exercises as a "screen" before task existed
    appendFileSync(tl, line({ ts: '2026-11-02T12:00:00Z', event: 'response/received', app_id: '2026-11-01-acme-ai-engineer', by: 'owner', model: 'owner', kind: 'rejection', received_at: '2026-11-02' }))
    appendFileSync(tl, line({ ts: '2026-11-02T12:00:00Z', event: 'response/received', app_id: '2026-11-01-civic-fast-stream', by: 'owner', model: 'owner', kind: 'screen', received_at: '2026-11-02' }))
    const mailDir = join(root, 'campaign', 'mail')
    writeRecord(mailDir, rec('ack-before', 'Thanks for applying to Acme', 'Thank you for applying for the AI Engineer role at Acme.', { name: 'Acme', date: '2026-11-01T12:00:00Z' }))
    writeRecord(mailDir, rec('rej-again', 'Your application to Acme', 'Unfortunately we have decided not to move forward with your application for AI Engineer.', { name: 'Acme', date: '2026-11-12T09:00:00Z' }))
    writeRecord(mailDir, rec('task-after', 'Acme: next steps, online assessment', 'We would like to invite you to complete the following assessment for the AI Engineer role. Please complete it by 20 November 2026.', { name: 'Acme', date: '2026-11-05T12:00:00Z' }))
    writeRecord(mailDir, rec('task-civic', 'Civic: start your online exercises', 'Your online exercises for the Civic Fast Stream are ready. They expire on 8 November 2026.', { domain: 'civic.example', name: 'Civic', date: '2026-11-02T09:00:00Z' }))
    mailReview(root)
    const p = mailPropose(root, { model: 'claude-opus-5-5', write: false })
    // only the acknowledgement Acme sent before it said no
    assert.deepEqual(p.events.map((e) => [e.message_id, e.kind]), [['<ack-before@x>', 'acknowledged']])
    const why = Object.fromEntries(p.skipped.filter((x) => x.error).map((x) => [x.id, x.error]))
    assert.match(why['rej-again'], /second rejection/)
    assert.match(why['task-after'], /already closed/)
    assert.match(why['task-civic'], /older screen line/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the live read writes only matched lines it is sure of, and nothing at all when an unread count moves', async () => {
  const { FakeImap, raw } = await import('./fake-imap.mjs')
  const { mailLive } = await import('../lib/mail/index.mjs')
  const { writeFileSync, mkdirSync } = await import('node:fs')
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  const home = mkdtempSync(join(tmpdir(), 'hj-mail-home-'))
  const previousHome = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    writePerson(root)
    const tl = join(root, 'campaign', 'timeline.jsonl')
    appendFileSync(tl, line({ ts: '2026-11-05T09:00:00Z', event: 'role/scored', app_id: '2026-11-05-acme-ai-engineer', company: 'Acme', role: 'AI Engineer', url: 'https://jobs.ashbyhq.com/acme/1111', first_seen_at: '2026-11-05', verdict: 'APPLY', score: 80 }))
    appendFileSync(tl, line({ ts: '2026-11-06T09:00:00Z', event: 'application/submitted', app_id: '2026-11-05-acme-ai-engineer', submitted_at: '2026-11-06', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-05' }))
    const mailDir = join(root, 'campaign', 'mail')
    mkdirSync(mailDir, { recursive: true })
    writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'applicant@example.com', host: 'imap.example.com' }]))
    const secrets = join(home, 'secrets', 'test')
    mkdirSync(secrets, { recursive: true, mode: 0o700 })
    writeFileSync(join(secrets, '.secrets.env'), 'MAIL_PASSWORD_APPLY=abcd efgh ijkl mnop\n')
    const msgs = [
      { uid: 1, internalDate: new Date('2026-11-10T09:00:00Z'), source: raw({ id: 'ack', subject: 'Thanks for applying to Acme', body: 'Thank you for applying for the AI Engineer role at Acme. We will review your application.' }) },
      { uid: 2, internalDate: new Date('2026-11-11T09:00:00Z'), source: raw({ id: 'news', from: 'News <hello@shop.example>', subject: '30% off this week', body: 'Big savings. T&Cs apply.' }) },
    ]
    // an inbox whose unread count moves during the read: nothing may be written
    const moving = new FakeImap(msgs)
    let n = 0
    moving.status = async () => ({ unseen: 4 + n++ })
    const stopped = await mailLive(root, { model: 'claude-opus-5-5', makeClient: async () => moving })
    assert.match(stopped.stopped, /unread count changed/)
    assert.equal(readFileSync(tl, 'utf8').split('\n').filter(Boolean).length, 2)

    const r = await mailLive(root, { model: 'claude-opus-5-5', makeClient: async () => new FakeImap(msgs) })
    assert.equal(r.stopped, null)
    assert.deepEqual(r.written.map((e) => [e.app_id, e.kind]), [['2026-11-05-acme-ai-engineer', 'acknowledged']])
    assert.ok(r.written.every((e) => e.confidence >= 0.8))
    assert.equal(r.waiting, 0)
    // a second run reads nothing new and writes nothing
    const again = await mailLive(root, { model: 'claude-opus-5-5', makeClient: async () => new FakeImap(msgs) })
    assert.deepEqual(again.written, [])
    assert.equal(readTimeline(tl).events.filter((e) => e.source === 'mail').length, 1)
  } finally {
    if (previousHome === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previousHome
    rmSync(root, { recursive: true, force: true })
    rmSync(home, { recursive: true, force: true })
  }
})
