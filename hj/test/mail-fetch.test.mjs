// Plan 011 slice 3: fetch and keep, against a fake IMAP client (no real mailbox is touched in tests).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, readFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readOnly, WRITES, WriteRefused } from '../lib/mail/readonly.mjs'
import { loadAccounts, secretFor, hasSecret, listRecords, readCursor } from '../lib/mail/store.mjs'
import { fetchAccount } from '../lib/mail/fetch.mjs'
import { raw, FakeImap } from './fake-imap.mjs'
import { writePerson } from './helpers.mjs'

function mailFolder() {
  const base = mkdtempSync(join(tmpdir(), 'hj-mail-'))
  const home = join(base, 'home')
  const root = join(base, 'person')
  mkdirSync(home, { recursive: true, mode: 0o700 })
  writePerson(root)
  const mailDir = join(root, 'campaign', 'mail')
  mkdirSync(mailDir, { recursive: true })
  writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'applicant@example.com', host: 'imap.example.com' }]))
  const secrets = join(home, 'secrets', 'test')
  mkdirSync(secrets, { recursive: true, mode: 0o700 })
  writeFileSync(join(secrets, '.secrets.env'), 'MAIL_PASSWORD_APPLY=abcd efgh ijkl mnop\n')
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  return {
    base, home, root, mailDir, secrets,
    done() {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(base, { recursive: true, force: true })
    },
  }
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
  const m = mailFolder()
  try {
    assert.equal(existsSync(join(m.mailDir, '.secrets.env')), false, 'the fixture secret lives in the app secrets folder')
    assert.equal(secretFor(m.mailDir, 'apply'), 'abcdefghijklmnop')
    assert.equal(hasSecret(m.mailDir, 'other'), false)
    assert.throws(() => secretFor(m.mailDir, 'other'), (e) => /MAIL_PASSWORD_OTHER/.test(e.message) && /app secrets|secrets\//.test(e.message) && !/abcd/.test(e.message))
  } finally { m.done() }
})

test('P0-9: mail secrets load from the app secrets folder; a legacy in-folder file is only a warned fallback', () => {
  const base = mkdtempSync(join(tmpdir(), 'hj-mail-legacy-'))
  const home = join(base, 'home')
  const root = join(base, 'person')
  const previous = process.env.HAXJOBS_HOME
  try {
    mkdirSync(home, { recursive: true, mode: 0o700 })
    process.env.HAXJOBS_HOME = home
    writePerson(root)
    const mailDir = join(root, 'campaign', 'mail')
    mkdirSync(mailDir, { recursive: true })
    // Only a legacy file: read with a warning that names the move, never the value.
    writeFileSync(join(mailDir, '.secrets.env'), 'MAIL_PASSWORD_APPLY=legacysecret\n')
    const warnings = []
    assert.equal(secretFor(mailDir, 'apply', { warn: (m) => warnings.push(m) }), 'legacysecret')
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /legacy/)
    assert.match(warnings[0], /app secrets folder/)
    assert.doesNotMatch(warnings[0], /legacysecret/)
    assert.equal(hasSecret(mailDir, 'apply', { warn: () => {} }), true)
    // With the app secrets file present it wins, and the leftover legacy file is reported as ignored.
    const secrets = join(home, 'secrets', 'test')
    mkdirSync(secrets, { recursive: true, mode: 0o700 })
    writeFileSync(join(secrets, '.secrets.env'), 'MAIL_PASSWORD_APPLY=newsecret\n')
    warnings.length = 0
    assert.equal(secretFor(mailDir, 'apply', { warn: (m) => warnings.push(m) }), 'newsecret')
    assert.equal(warnings.length, 1)
    assert.match(warnings[0], /ignored/)
    assert.doesNotMatch(warnings[0], /newsecret|legacysecret/)
    // No secrets file anywhere gives a calm error naming the app secrets path and the key, never a value.
    rmSync(join(secrets, '.secrets.env'))
    writeFileSync(join(mailDir, 'secrets.env'), 'MAIL_PASSWORD_APPLY=otherlegacy\n')
    rmSync(join(mailDir, '.secrets.env'))
    assert.equal(secretFor(mailDir, 'apply', { warn: () => {} }), 'otherlegacy')
    rmSync(join(mailDir, 'secrets.env'))
    assert.throws(() => secretFor(mailDir, 'apply'), (e) => /no mail secrets file/.test(e.message) && /MAIL_PASSWORD_APPLY/.test(e.message) && /secrets\/test\/\.secrets\.env/.test(e.message))
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(base, { recursive: true, force: true })
  }
})

test('fetch: the backfill keeps every message since the start, a second run reads nothing new, and nothing is written to the mailbox', async () => {
  const m = mailFolder()
  const dir = m.mailDir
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
  } finally { m.done() }
})

test('fetch: a dry run counts and writes nothing; a changed UIDVALIDITY reads again without duplicating records', async () => {
  const m = mailFolder()
  const dir = m.mailDir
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
  } finally { m.done() }
})
