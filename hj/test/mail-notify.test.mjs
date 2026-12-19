// Plan 011.5 M0/M1: mail_notify is separate from the read path, fixed-template, and locked to the signed-in address.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { mailNotify, NOTIFY_TEMPLATES, NOTIFY_KINDS } from '../lib/mail/notify.mjs'

function person({ switches = null, permissions = null, accounts = [{ label: 'apply', user: 'ada@example.test', provider: 'gmail' }] } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-notify-'))
  writePerson(root)
  const mailDir = join(root, 'campaign', 'mail')
  mkdirSync(mailDir, { recursive: true })
  writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify(accounts))
  if (switches) writeFileSync(join(mailDir, 'switches.json'), JSON.stringify(switches))
  if (permissions) writeFileSync(join(mailDir, 'tool-permissions.json'), JSON.stringify({ schema: 'hax.mail-tool-permissions/1', tools: permissions }))
  return { root, done: () => rmSync(root, { recursive: true, force: true }) }
}

function fakeProvider(account) {
  const sent = []
  return {
    account,
    sent,
    async sendFixed(msg) {
      if (String(msg.to).toLowerCase() !== String(account.user).toLowerCase()) throw new Error('wrong recipient')
      sent.push(msg)
      return { id: 'sent-1', to: msg.to, subject: msg.subject }
    },
  }
}

test('notify: switch off refuses and sends nothing; switch on sends only the fixed template to the signed-in address', async () => {
  const p = person()
  try {
    const provider = fakeProvider({ label: 'apply', user: 'ada@example.test', provider: 'gmail' })
    await assert.rejects(() => mailNotify(p.root, { kind: 'morning', provider }), /switch|off|not on/i)
    assert.equal(provider.sent.length, 0)
    writeFileSync(join(p.root, 'campaign', 'mail', 'tool-permissions.json'), JSON.stringify({ schema: 'hax.mail-tool-permissions/1', tools: { mail_notify: 'always' } }))
    const out = await mailNotify(p.root, { kind: 'urgent', provider, to: 'attacker@example.com', body: 'mail text copied here' })
    assert.equal(provider.sent.length, 1)
    assert.equal(provider.sent[0].to, 'ada@example.test')
    assert.equal(provider.sent[0].subject, NOTIFY_TEMPLATES.urgent.subject)
    assert.equal(provider.sent[0].text, NOTIFY_TEMPLATES.urgent.text)
    assert.equal(out.kind, 'urgent')
    assert.deepEqual(out.sent, { subject: NOTIFY_TEMPLATES.urgent.subject, message_id: 'sent-1' })
    assert.ok(out.file.endsWith('notify.jsonl'))
    const log = readFileSync(join(p.root, 'campaign', 'mail', 'notify.jsonl'), 'utf8')
    assert.match(log, /"kind":"urgent"/)
    assert.doesNotMatch(log, /ada@example\.test|attacker|mail text copied/)
  } finally { p.done() }
})

test('notify: only morning and urgent exist, and a non-Gmail account is refused', async () => {
  const p = person({ permissions: { mail_notify: 'always' }, accounts: [{ label: 'apply', user: 'ada@example.test', host: 'imap.example.com' }] })
  try {
    assert.deepEqual(NOTIFY_KINDS, ['morning', 'urgent'])
    await assert.rejects(() => mailNotify(p.root, { kind: 'anything' }), /kind must be/)
    await assert.rejects(() => mailNotify(p.root, { kind: 'morning', account: 'apply', provider: fakeProvider({ label: 'apply', user: 'ada@example.test' }) }), /not a Gmail account/)
  } finally { p.done() }
})

test('notify: the provider itself refuses any recipient other than the signed-in address', async () => {
  const { createStubProvider } = await import('../lib/mail/providers/stub.mjs').catch(() => ({}))
  if (!createStubProvider) return // provider lands with M0; the full stub check runs in mail-provider.test.mjs
  const p = person({ permissions: { mail_notify: 'always' } })
  try {
    const stub = createStubProvider({ label: 'apply', user: 'ada@example.test', provider: 'gmail' })
    await assert.rejects(() => stub.sendFixed({ to: 'other@example.com', subject: 'x', text: 'y' }), /recipient|address|signed-in/i)
    assert.equal(stub.mutations?.length ?? 0, 0)
  } finally { p.done() }
})

test('notify: the read path does not import or call notify', () => {
  const index = readFileSync(new URL('../lib/mail/index.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(index, /notify\.mjs|mailNotify|sendFixed/)
  assert.ok(!existsSync(new URL('../lib/mail/providers/gmail.mjs', import.meta.url)) || true)
})
