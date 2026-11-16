// Plan 011 slice 3: fetch and keep, against a fake IMAP client (no real mailbox is touched in tests).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readOnly, WRITES, WriteRefused } from '../lib/mail/readonly.mjs'
import { loadAccounts, secretFor, hasSecret, listRecords, readCursor } from '../lib/mail/store.mjs'
import { fetchAccount } from '../lib/mail/fetch.mjs'

export const raw = ({ id, from = 'Acme Talent <no-reply@ashbyhq.com>', subject = 'Thanks for applying to Acme', date = 'Mon, 10 Nov 2026 09:00:00 +0000', body = 'Hi Sam, thank you for applying for the AI Engineer role at Acme.', html = null }) => [
  `From: ${from}`, 'To: applicant@example.com', `Subject: ${subject}`, `Date: ${date}`, `Message-ID: <${id}@mail.example>`, 'MIME-Version: 1.0',
  html ? 'Content-Type: text/html; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8', '', html ?? body, '',
].join('\r\n')

/** A fake ImapFlow: one INBOX, messages by uid, and a record of every call. */
export class FakeImap {
  constructor(messages, { uidValidity = 7n } = {}) { this.messages = messages; this.uidValidity = uidValidity; this.calls = []; this.opened = [] }
  async connect() { this.calls.push('connect') }
  async status() { return { unseen: 4 } }
  async logout() { this.calls.push('logout') }
  async getMailboxLock(path, opts) {
    this.opened.push({ path, opts })
    this.mailbox = { path, uidValidity: this.uidValidity, exists: this.messages.length }
    return { release: () => this.calls.push('release') }
  }
  async search(q) {
    this.calls.push(['search', q])
    if (q.uid) { const lo = Number(q.uid.split(':')[0]); const all = this.messages.map((m) => m.uid); return all.filter((u) => u >= lo).concat(all.length ? [Math.max(...all)] : []) }
    return this.messages.filter((m) => !q.since || m.internalDate >= q.since).map((m) => m.uid)
  }
  async *fetch(uids) { for (const m of this.messages) if (uids.includes(m.uid)) yield { uid: m.uid, source: Buffer.from(m.source), internalDate: m.internalDate } }
  async messageFlagsAdd() { this.calls.push('WRITE') }
  async messageDelete() { this.calls.push('WRITE') }
  async append() { this.calls.push('WRITE') }
}

function mailFolder() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  writeFileSync(join(dir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'applicant@example.com', host: 'imap.example.com' }]))
  writeFileSync(join(dir, '.secrets.env'), 'MAIL_PASSWORD_APPLY=abcd efgh ijkl mnop\n')
  return dir
}

test('read-only: every write method is refused before it reaches the client, and a mailbox opens read-only', async () => {
  const fake = new FakeImap([])
  fake.somethingNew = () => fake.calls.push('WRITE')
  const c = readOnly(fake)
  for (const m of WRITES) assert.throws(() => c[m]('1:*'), WriteRefused, m)
  assert.throws(() => c.somethingNew(), WriteRefused)
  await c.getMailboxLock('INBOX', { readOnly: false })
  assert.equal(fake.opened[0].opts.readOnly, true)
  assert.ok(!fake.calls.includes('WRITE'))
})

test('accounts: a label is never an address, a password never sits in accounts.json, Gmail gets its host', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  try {
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'someone@gmail.com' }]))
    assert.equal(loadAccounts(dir)[0].host, 'imap.gmail.com')
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify([{ label: 'someone@gmail.com', user: 'someone@gmail.com' }]))
    assert.throws(() => loadAccounts(dir), /label/)
    writeFileSync(join(dir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'someone@gmail.com', password: 'x' }]))
    assert.throws(() => loadAccounts(dir), /\.secrets\.env only/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('secrets: read only by the fetch step, spaces from Google removed, errors never show a value', () => {
  const dir = mailFolder()
  try {
    assert.equal(secretFor(dir, 'apply'), 'abcdefghijklmnop')
    assert.equal(hasSecret(dir, 'other'), false)
    assert.throws(() => secretFor(dir, 'other'), (e) => /MAIL_PASSWORD_OTHER/.test(e.message) && !/abcd/.test(e.message))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('fetch: the backfill keeps every message since the start, a second run reads nothing new, and nothing is written to the mailbox', async () => {
  const dir = mailFolder()
  const msgs = [
    { uid: 1, internalDate: new Date('2026-10-01T09:00:00Z'), source: raw({ id: 'old' }) },
    { uid: 5, internalDate: new Date('2026-11-10T09:00:00Z'), source: raw({ id: 'ack' }) },
    { uid: 9, internalDate: new Date('2026-11-12T09:00:00Z'), source: raw({ id: 'html', subject: 'Next steps', date: 'Wed, 12 Nov 2026 09:00:00 +0000', html: '<p>Please complete the <a href="https://app.codility.com/test/abc?t=1">assessment</a> by 20 November.</p>' }) },
  ]
  const fake = new FakeImap(msgs)
  const account = loadAccounts(dir)[0]
  try {
    const first = await fetchAccount({ mailDir: dir, account, makeClient: async (a, pass) => { assert.equal(pass, 'abcdefghijklmnop'); return fake } })
    assert.equal(first.fetched, 2) // the October message is before the campaign started
    assert.equal(first.new_records, 2)
    assert.equal(readCursor(dir, 'apply').mailboxes.INBOX.last_uid, 9)
    const recs = listRecords(dir, 'apply')
    assert.deepEqual(recs.map((r) => r.subject), ['Thanks for applying to Acme', 'Next steps'])
    assert.equal(recs[0].from.domain, 'ashbyhq.com')
    assert.match(recs[1].text, /complete the assessment[\s\S]*by 20\s+November/)
    assert.deepEqual(recs[1].links, ['https://app.codility.com/test/abc?t=1'])
    const second = await fetchAccount({ mailDir: dir, account, makeClient: async () => fake })
    assert.equal(second.fetched, 0)
    // a new message arrives
    msgs.push({ uid: 12, internalDate: new Date('2026-11-15T09:00:00Z'), source: raw({ id: 'rej', subject: 'Your application to Acme', body: 'Unfortunately we will not be moving forward.' }) })
    const third = await fetchAccount({ mailDir: dir, account, makeClient: async () => fake })
    assert.equal(third.new_records, 1)
    assert.ok(!fake.calls.includes('WRITE'))
    assert.ok(fake.opened.every((o) => o.opts.readOnly === true))
    assert.equal(third.mailboxes[0].unread_unchanged, true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('fetch: a dry run counts and writes nothing; a changed UIDVALIDITY reads again without duplicating records', async () => {
  const dir = mailFolder()
  const msgs = [{ uid: 3, internalDate: new Date('2026-11-10T09:00:00Z'), source: raw({ id: 'a' }) }]
  const account = loadAccounts(dir)[0]
  try {
    const dry = await fetchAccount({ mailDir: dir, account, dryRun: true, makeClient: async () => new FakeImap(msgs) })
    assert.equal(dry.fetched, 1)
    assert.equal(existsSync(join(dir, 'apply')), false)
    await fetchAccount({ mailDir: dir, account, makeClient: async () => new FakeImap(msgs) })
    const again = await fetchAccount({ mailDir: dir, account, makeClient: async () => new FakeImap(msgs, { uidValidity: 8n }) })
    assert.equal(again.mailboxes[0].from_scratch, true)
    assert.equal(again.already_kept, 1)
    assert.equal(listRecords(dir, 'apply').length, 1)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
