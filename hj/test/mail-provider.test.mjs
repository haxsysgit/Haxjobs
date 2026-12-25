// Plan 011.5 M0: recorded Gmail API v1 fixtures, the stub provider, the IMAP adapter, the provider factory, the
// mail switches and the mail_* tools. These tests prove the M0 guarantees on temp folders and the recorded sandbox
// inbox only: a run reads only new mail, each message is written once, read runs make zero provider mutations, no
// mailbox state changes unless its switch is on, and a switched-on write makes only its own allowed mutation.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { requestApproval, decideApproval, readApprovals } from '../lib/approvals.mjs'
import { mailApprovalSpec } from '../lib/mail/tool-permissions.mjs'
import { payloadHash } from '../lib/approvals.mjs'
import { FakeImap, raw as imapRaw } from './fake-imap.mjs'
import { loadAccounts, listRecords, readCursor, writeCursor, recordId } from '../lib/mail/store.mjs'
import { recognise } from '../lib/mail/recognise.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { createStubProvider, buildGmailMessage, DEFAULT_FIXTURE } from '../lib/mail/providers/stub.mjs'
import { createImapProvider } from '../lib/mail/providers/imap.mjs'
import { getProvider, accountStatus, MailUnsupported, gmailMessageToRecord } from '../lib/mail/provider.mjs'
import { mailSwitches, isSwitchOn, requireSwitch, SWITCH_KEYS, SWITCH_DEFAULTS } from '../lib/mail/switches.mjs'
import { mailAccounts, mailSync, mailLive, mailReview, mailApply } from '../lib/mail/index.mjs'
import {
  mailSearch, mailThread, mailMessage, mailAttachment, mailLabels, mailLabelCreate, mailFile, mailDraft,
} from '../lib/mail/tools.mjs'
import * as toolsModule from '../lib/mail/tools.mjs'
import * as providerModule from '../lib/mail/provider.mjs'
import * as switchesModule from '../lib/mail/switches.mjs'
import * as indexModule from '../lib/mail/index.mjs'

const STUB_USER = 'applicant@example.test'
const STUB_ACCOUNT = { label: 'apply', user: STUB_USER, provider: 'stub' }
const SWITCHES = (opts) => JSON.stringify(opts) + '\n'
const line = (o) => JSON.stringify({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...o }) + '\n'

// The sandbox roles that the fixture's mail replies to (company, role title and posting URL make match work unchanged).
const ROLES = [
  ['2026-11-05-northwind-junior-data-engineer', 'Northwind', 'Junior Data Engineer', 'https://job-boards.eu.greenhouse.io/northwind/jobs/101', '2026-11-05', '2026-11-06'],
  ['2026-11-06-helio-backend-engineer', 'Helio Systems', 'Backend Engineer', 'https://helio.example/careers/backend-engineer', '2026-11-06', '2026-11-07'],
  ['2026-11-07-meridian-data-scientist', 'Meridian Labs', 'Data Scientist', 'https://meridian.example/careers/data-scientist', '2026-11-07', '2026-11-08'],
  ['2026-11-08-oakfield-software-engineer', 'Oakfield', 'Software Engineer', 'https://jobs.lever.co/oakfield/2222', '2026-11-08', '2026-11-09'],
  ['2026-11-05-acme-ai-engineer', 'Acme', 'AI Engineer', 'https://jobs.ashbyhq.com/acme/1111', '2026-11-05', '2026-11-06'],
]

function writeRoles(root) {
  const tl = join(root, 'campaign', 'timeline.jsonl')
  for (const [app_id, company, role, url, seen, sent] of ROLES) {
    writeFileSync(tl, line({ ts: `${seen}T09:00:00Z`, event: 'role/scored', app_id, company, role, url, first_seen_at: seen, verdict: 'APPLY', score: 80 }), { flag: 'a' })
    writeFileSync(tl, line({ ts: `${sent}T09:00:00Z`, event: 'application/submitted', app_id, submitted_at: sent, treatment: 'T1', source: 'ashby', first_seen_at: seen }), { flag: 'a' })
  }
}

function writePermissions(mailDir, tools) {
  writeFileSync(join(mailDir, 'tool-permissions.json'), JSON.stringify({ schema: 'hax.mail-tool-permissions/1', tools }))
}

/** A throwaway campaign with a temp home (so no test ever touches ~/.haxjobs or the real search). */
function setup({ accounts = [STUB_ACCOUNT], switches = null, permissions = null, roles = true, secret = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-provider-'))
  const home = mkdtempSync(join(tmpdir(), 'hj-mail-home-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  writePerson(root)
  if (roles) writeRoles(root)
  const mailDir = join(root, 'campaign', 'mail')
  mkdirSync(mailDir, { recursive: true })
  writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify(accounts, null, 2) + '\n')
  const secrets = join(home, 'secrets', 'test')
  if (secret) {
    mkdirSync(secrets, { recursive: true, mode: 0o700 })
    writeFileSync(join(secrets, '.secrets.env'), secret)
  }
  if (switches) writeFileSync(join(mailDir, 'switches.json'), SWITCHES(switches))
  // Older tests name the switches; the same write calls are allowed through the tool permissions those switches
  // stood for. A test that names permissions writes them directly.
  const fromSwitches = switches ? {
    ...(switches.filing === 'on' ? { mail_file: 'always', mail_label_create: 'always' } : {}),
    ...(switches.drafts === 'on' ? { mail_draft: 'always' } : {}),
    ...(switches.notify === 'on' ? { mail_notify: 'always' } : {}),
  } : {}
  if (permissions || Object.keys(fromSwitches).length) writePermissions(mailDir, { ...fromSwitches, ...(permissions ?? {}) })
  return {
    root,
    home,
    mailDir,
    secrets,
    done() {
      if (previous === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = previous
      rmSync(root, { recursive: true, force: true })
      rmSync(home, { recursive: true, force: true })
    },
  }
}

const makeStub = (account = STUB_ACCOUNT) => createStubProvider({ ...account, provider: 'stub' })
const timelineEvents = (root) => readTimeline(join(root, 'campaign', 'timeline.jsonl')).events
const mailLines = (root) => timelineEvents(root).filter((e) => e.source === 'mail')

test('fixtures: sandbox.json is a recorded Gmail API v1 inbox with every reply kind, alert, adviser and a multi-message thread', () => {
  const f = JSON.parse(readFileSync(DEFAULT_FIXTURE, 'utf8'))
  assert.equal(f.schema, 'hax.gmail-fixture/1')
  assert.equal(f.profile.emailAddress, STUB_USER)
  assert.equal(f.profile.historyId, '1004')
  assert.equal(f.baselineHistoryId, '1000')
  assert.equal(Object.keys(f.messages).length, 12)
  assert.equal(f.profile.messagesTotal, 12)
  assert.equal(f.profile.threadsTotal, 9)
  // Addresses are invented: no real mail provider's mailbox is recorded here.
  assert.doesNotMatch(JSON.stringify(f), /@(gmail|googlemail|outlook|hotmail|yahoo)\./i)

  // Labels: system labels plus the two HaxJobs filing labels.
  const labelIds = f.labels.map((l) => l.id)
  for (const id of ['INBOX', 'SENT', 'DRAFT', 'SPAM', 'TRASH', 'UNREAD', 'Label_1', 'Label_2']) assert.ok(labelIds.includes(id), id)
  assert.deepEqual(f.labels.find((l) => l.id === 'Label_1'), { id: 'Label_1', name: 'HaxJobs/Applied', type: 'user', messageListVisibility: 'show', labelListVisibility: 'labelShow' })

  // Recorded history after baseline 1000: the four Acme thread messages added at 1001..1004.
  assert.deepEqual(f.history.map((h) => h.id), ['1001', '1002', '1003', '1004'])
  assert.deepEqual(f.history.map((h) => h.messagesAdded[0].message.id), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'])
  assert.ok(f.history.every((h) => h.messagesAdded.length === 1 && h.messages.length === 1))

  // Gmail resource shape: ids, labels, base64url body, headers, attachment part and attachment bytes.
  for (const [id, m] of Object.entries(f.messages)) {
    assert.equal(m.id, id)
    assert.ok(Array.isArray(m.labelIds) && m.labelIds.length > 0, id)
    assert.ok(m.threadId, id)
    assert.equal(typeof m.internalDate, 'string', id)
    assert.ok(!Number.isNaN(Number(m.internalDate)), id)
    assert.ok(Array.isArray(m.payload.headers), id)
    const names = m.payload.headers.map((h) => h.name.toLowerCase())
    for (const need of ['from', 'to', 'subject', 'date', 'message-id']) assert.ok(names.includes(need), `${id} ${need}`)
  }
  const helio = f.messages['msg-helio-task']
  const textPart = helio.payload.parts.find((p) => p.mimeType === 'text/plain')
  assert.match(Buffer.from(textPart.body.data, 'base64url').toString('utf8'), /complete the following assessment/)
  const attachPart = helio.payload.parts.find((p) => p.mimeType === 'application/pdf')
  assert.equal(attachPart.filename, 'helio-assessment-instructions.pdf')
  assert.equal(attachPart.body.attachmentId, 'att-helio-1')
  assert.equal(f.attachments['att-helio-1'].attachmentId, 'att-helio-1')
  assert.equal(f.attachments['att-helio-1'].size, Buffer.byteLength(Buffer.from(f.attachments['att-helio-1'].data, 'base64url')))
  assert.match(Buffer.from(f.attachments['att-helio-1'].data, 'base64url').toString('utf8'), /^%PDF-1\.4/)
  assert.equal(Object.keys(f.attachments).length, 2)
  assert.ok(f.attachments['att-acme-2'])

  // The four-message Acme thread carries acknowledgement, task, interview and rejection in order.
  const acme = ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'].map((id) => f.messages[id])
  assert.ok(acme.every((m) => m.threadId === 't-acme-ai-engineer'))
  const converted = Object.fromEntries(Object.entries(f.messages).map(([id, m]) => [id, gmailMessageToRecord(m, { account: { label: 'apply', user: STUB_USER }, now: new Date('2026-12-14T00:00:00Z') })]))
  assert.deepEqual(['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'].map((id) => recognise(converted[id]).kind), ['acknowledged', 'task', 'interview', 'rejection'])
  assert.deepEqual(acme.map((m) => recognise(converted[m.id]).kind), ['acknowledged', 'task', 'interview', 'rejection'])
  assert.equal(recognise(converted['msg-northwind-ack']).kind, 'acknowledged')
  assert.equal(recognise(converted['msg-helio-task']).kind, 'task')
  assert.equal(recognise(converted['msg-helio-task']).deadline, '2026-11-20')
  assert.equal(recognise(converted['msg-meridian-interview']).kind, 'interview')
  assert.equal(recognise(converted['msg-oakfield-rejection']).kind, 'rejection')
  assert.equal(recognise(converted['msg-linkedin-alert']).kind, 'noise')
  assert.equal(recognise(converted['msg-adviser-lead']).kind, 'lead')
  assert.equal(recognise(converted['msg-acme-2']).deadline, '2026-11-20')
  // SPAM and TRASH are recorded but never in INBOX.
  assert.deepEqual(f.messages['msg-spam-1'].labelIds, ['SPAM', 'UNREAD'])
  assert.deepEqual(f.messages['msg-trash-1'].labelIds, ['TRASH', 'UNREAD'])
  const inbox = Object.values(f.messages).filter((m) => m.labelIds.includes('INBOX'))
  assert.equal(inbox.length, 10)
  assert.ok(inbox.every((m) => !m.labelIds.includes('SPAM') && !m.labelIds.includes('TRASH')))
})

test('stub provider reads: Gmail-style search, threads, messages, attachments and labels make zero mutations', async () => {
  const stub = makeStub()
  assert.equal(stub.name, 'stub')
  // search: operator and free-text queries, newest thread first, max respected
  const byFromPage = await stub.search({ q: 'from:ashbyhq.com' })
  assert.equal(byFromPage.next_page_token, null)
  assert.equal(byFromPage.result_count_estimate, 1)
  const byFrom = byFromPage.threads
  assert.equal(byFrom.length, 1)
  assert.deepEqual(Object.keys(byFrom[0]).sort(), ['date', 'from', 'id', 'labels', 'message_count', 'messages', 'snippet', 'subject', 'view_url'])
  assert.deepEqual(byFrom[0].labels, ['INBOX', 'UNREAD'])
  assert.deepEqual(byFrom[0].messages.map((m) => m.id), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'])
  assert.deepEqual(Object.keys(byFrom[0].messages[0]).sort(), ['cc', 'date', 'from', 'id', 'labels', 'to', 'view_url'])
  assert.match(byFrom[0].view_url, /^https:\/\/mail\.google\.com\/mail\/\?authuser=/)
  assert.equal(byFrom[0].id, 't-acme-ai-engineer')
  assert.equal(byFrom[0].subject, 'Your application to Acme - AI Engineer')
  assert.equal(byFrom[0].from, 'Acme Talent <no-reply@ashbyhq.com>')
  assert.equal(byFrom[0].date, '2026-11-25T09:00:00.000Z')
  assert.equal(byFrom[0].message_count, 4)
  assert.match(byFrom[0].snippet, /decided not to move forward/)

  assert.deepEqual((await stub.search({ q: 'subject:assessment' })).threads.map((t) => t.id), ['t-helio-task'])
  assert.deepEqual((await stub.search({ q: 'is:unread' })).threads.map((t) => t.id), ['t-acme-ai-engineer', 't-adviser-lead', 't-meridian-interview', 't-helio-task'])
  assert.deepEqual((await stub.search({ q: 'label:HaxJobs/Applied' })).threads.map((t) => t.id), [])
  assert.equal((await stub.search({ q: 'label:inbox' })).threads.length, 7)
  assert.deepEqual((await stub.search({ q: 'has:attachment' })).threads.map((t) => t.id).sort(), ['t-acme-ai-engineer', 't-helio-task'])
  assert.deepEqual((await stub.search({ q: 'in:spam' })).threads.map((t) => t.id), ['t-spam-1'])
  assert.deepEqual((await stub.search({ q: 'from:spam.example' })).threads.map((t) => t.id), []) // spam is not searched by default
  assert.deepEqual((await stub.search({ q: 'from:spam.example in:anywhere' })).threads.map((t) => t.id), ['t-spam-1'])
  assert.deepEqual((await stub.search({ q: 'after:2026/11/20' })).threads.map((t) => t.id), ['t-acme-ai-engineer', 't-oakfield-rejection'])
  assert.deepEqual((await stub.search({ q: '"Junior Data Engineer"' })).threads.map((t) => t.id), ['t-northwind-ack'])
  const page1 = await stub.search({ q: '', max: 2 })
  assert.deepEqual(page1.threads.map((t) => t.id), ['t-acme-ai-engineer', 't-oakfield-rejection'])
  assert.equal(page1.next_page_token, '2')
  const page2 = await stub.search({ q: '', max: 2, page_token: page1.next_page_token })
  assert.equal(page2.threads.some((t) => page1.threads.some((x) => x.id === t.id)), false)
  assert.equal(page2.result_count_estimate, page1.result_count_estimate)

  // thread: four messages in date order, each as a message view
  const thread = await stub.getThread('t-acme-ai-engineer')
  assert.equal(thread.id, 't-acme-ai-engineer')
  assert.equal(thread.subject, 'Your application to Acme - AI Engineer')
  assert.deepEqual(thread.messages.map((m) => m.id), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'])
  assert.deepEqual(thread.messages.map((m) => m.date), ['2026-11-10T09:30:00.000Z', '2026-11-12T08:00:00.000Z', '2026-11-17T10:00:00.000Z', '2026-11-25T09:00:00.000Z'])
  assert.equal(thread.messages[1].attachments[0].filename, 'acme-assessment-brief.pdf')
  assert.deepEqual(thread.messages[2].labels, ['INBOX', 'UNREAD'])
  assert.equal(thread.messages[0].own, false)

  // message
  const msg = await stub.getMessage('msg-helio-task')
  assert.deepEqual(Object.keys(msg).sort(), ['attachments', 'cc', 'date', 'from', 'id', 'labels', 'links', 'message_id', 'own', 'reply_to', 'snippet', 'subject', 'text', 'text_cut', 'thread_id', 'to', 'view_url'])
  // formats: metadata drops the body, full adds the html
  const meta = await stub.getMessage('msg-helio-task', { format: 'metadata' })
  for (const k of ['text', 'text_cut', 'links', 'attachments']) assert.equal(k in meta, false)
  assert.equal(meta.subject, 'Next steps: online assessment for Backend Engineer')
  const full = await stub.getMessage('msg-helio-task', { format: 'full' })
  assert.equal(typeof full.html, 'string')
  assert.equal(full.html_cut, false)
  await assert.rejects(() => stub.getMessage('msg-helio-task', { format: 'raw' }), /format must be one of/)
  assert.equal((await stub.getThread('t-acme-ai-engineer', { format: 'metadata' })).messages.every((m) => !('text' in m)), true)
  assert.equal(msg.id, 'msg-helio-task')
  assert.equal(msg.thread_id, 't-helio-task')
  assert.equal(msg.message_id, '<helio-task-1@helio.example>')
  assert.deepEqual(msg.from, { address: 'careers@helio.example', name: 'Helio Systems Careers', domain: 'helio.example' })
  assert.deepEqual(msg.to, [STUB_USER])
  assert.equal(msg.reply_to, null)
  assert.equal(msg.subject, 'Next steps: online assessment for Backend Engineer')
  assert.match(msg.text, /complete the following assessment/)
  assert.equal(msg.text_cut, false)
  assert.deepEqual(msg.links, ['https://app.codility.com/c/abc123'])
  assert.deepEqual(msg.attachments, [{ id: 'att-helio-1', filename: 'helio-assessment-instructions.pdf', mime_type: 'application/pdf', size: 125 }])
  assert.deepEqual(msg.labels, ['INBOX', 'UNREAD'])

  // attachment bytes
  const att = await stub.getAttachment({ message_id: 'msg-helio-task', attachment_id: 'att-helio-1' })
  assert.equal(att.message_id, 'msg-helio-task')
  assert.equal(att.attachment_id, 'att-helio-1')
  assert.equal(att.filename, 'helio-assessment-instructions.pdf')
  assert.equal(att.mime_type, 'application/pdf')
  assert.equal(att.size, 125)
  assert.match(Buffer.from(att.data_base64url, 'base64url').toString('utf8'), /^%PDF-1\.4/)
  // by filename, as Claude's download_gmail_attachment names it, and by index
  const byName = await stub.getAttachment({ message_id: 'msg-helio-task', filename: 'helio-assessment-instructions.pdf' })
  assert.equal(byName.attachment_id, 'att-helio-1')
  assert.equal((await stub.getAttachment({ message_id: 'msg-helio-task', index: 0 })).attachment_id, 'att-helio-1')
  await assert.rejects(() => stub.getAttachment({ message_id: 'msg-helio-task', filename: 'nope.pdf' }), /no attachment named "nope\.pdf"; attachments: 0: helio-assessment-instructions\.pdf/)
  await assert.rejects(() => stub.getAttachment({ message_id: 'msg-helio-task', index: 3 }), /no attachment number 3/)

  // labels
  const labels = await stub.listLabels()
  assert.equal(labels.length, 11)
  assert.ok(labels.some((l) => l.id === 'Label_2' && l.name === 'HaxJobs/Interviews'))

  // unknown ids fail clearly
  await assert.rejects(() => stub.getThread('t-nope'), /no thread t-nope/)
  await assert.rejects(() => stub.getMessage('msg-nope'), /no message msg-nope/)
  await assert.rejects(() => stub.getAttachment({ message_id: 'msg-helio-task', attachment_id: 'att-nope' }), /no attachment att-nope/)
  await assert.rejects(() => stub.getAttachment({ message_id: 'msg-nope', attachment_id: 'att-helio-1' }), /no message msg-nope/)

  // reads only: no mutation was logged and no label changed
  assert.equal(stub.mutations.length, 0)
  assert.deepEqual([...new Set(stub.calls.map((c) => c.method))].sort(), ['getAttachment', 'getMessage', 'getThread', 'listLabels', 'search'])
  assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)
})

test('stub provider: addMessage appends history; writes log one mutation each and refuse forbidden work', async () => {
  const stub = makeStub()
  const added = buildGmailMessage({ from: 'Lumen Careers <careers@lumen.example>', subject: 'Application received: Platform Engineer', text: 'Thank you for applying for the Platform Engineer role at Lumen.', date: '2026-11-26T09:00:00Z' })
  assert.equal(added.snippet, 'Thank you for applying for the Platform Engineer role at Lumen.')
  const stored = stub.addMessage(added, { labels: ['INBOX', 'UNREAD'] })
  assert.match(stored.id, /^msg-added-/)
  assert.equal(stored.historyId, '1005')
  assert.equal(stub.state.profile.historyId, '1005')
  assert.equal(stub.state.profile.messagesTotal, 13)
  assert.equal(stub.state.history.at(-1).messagesAdded[0].message.id, stored.id)
  assert.throws(() => stub.addMessage({ ...added, id: stored.id }), /already has a message/)
  assert.equal(stub.calls.length, 0) // adding mail is not a provider call

  // createLabel
  const label = await stub.createLabel({ name: 'HaxJobs/Filed' })
  assert.deepEqual({ id: label.id, name: label.name, type: label.type }, { id: 'Label_3', name: 'HaxJobs/Filed', type: 'user' })
  assert.equal(stub.mutations.length, 1)
  assert.deepEqual(stub.mutations[0], { method: 'createLabel', args: { name: 'HaxJobs/Filed' } })
  assert.ok(stub.state.labels.some((l) => l.id === 'Label_3'))
  await assert.rejects(() => stub.createLabel({ name: 'HaxJobs/Filed' }), /already exists/)
  await assert.rejects(() => stub.createLabel({ name: 'INBOX' }), /reserved/)
  await assert.rejects(() => stub.createLabel({ name: '  ' }), /non-empty/)
  assert.equal(stub.mutations.length, 1)

  // file: one message, then a whole thread
  const one = await stub.file({ message_id: 'msg-northwind-ack', add_label_ids: ['Label_3'] })
  assert.deepEqual(one, { thread_id: null, message_id: 'msg-northwind-ack', added: ['Label_3'], removed: [] })
  assert.deepEqual(stub.state.messages['msg-northwind-ack'].labelIds, ['INBOX', 'Label_3'])
  assert.equal(stub.mutations.length, 2)
  assert.equal(stub.mutations[1].method, 'file')
  const threaded = await stub.file({ thread_id: 't-acme-ai-engineer', remove_label_ids: ['INBOX'] })
  assert.deepEqual(threaded, { thread_id: 't-acme-ai-engineer', message_id: null, added: [], removed: ['INBOX'] })
  assert.equal(stub.mutations.length, 3)
  for (const id of ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4']) assert.ok(!stub.state.messages[id].labelIds.includes('INBOX'))
  assert.ok(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD')) // never marks read

  // file refuses UNREAD, SPAM, TRASH in either direction, bad arguments, unknown labels and overlaps
  for (const bad of ['UNREAD', 'SPAM', 'TRASH']) {
    await assert.rejects(() => stub.file({ message_id: 'msg-helio-task', add_label_ids: [bad] }), /refuses/, `add ${bad}`)
    await assert.rejects(() => stub.file({ message_id: 'msg-helio-task', remove_label_ids: [bad] }), /refuses/, `remove ${bad}`)
  }
  await assert.rejects(() => stub.file({}), /exactly one/)
  await assert.rejects(() => stub.file({ thread_id: 't-acme-ai-engineer', message_id: 'msg-acme-1' }), /exactly one/)
  await assert.rejects(() => stub.file({ message_id: 'msg-helio-task', add_label_ids: ['Label_99'] }), /unknown label id/)
  await assert.rejects(() => stub.file({ message_id: 'msg-helio-task', add_label_ids: ['Label_1'], remove_label_ids: ['Label_1'] }), /both added and removed/)
  await assert.rejects(() => stub.file({ message_id: 'msg-nope', add_label_ids: ['Label_1'] }), /no message msg-nope/)
  assert.equal(stub.mutations.length, 3)
  assert.equal(stub.state.messages['msg-helio-task'].labelIds.includes('UNREAD'), true)

  // createDraft: stored, not sent
  const draft = await stub.createDraft({ thread_id: 't-acme-ai-engineer', to: 'Acme Talent <no-reply@ashbyhq.com>', subject: 'Re: Interview', body: 'Thank you, I am available on Tuesday.' })
  assert.deepEqual({ id: draft.id, thread_id: draft.thread_id, message_id: draft.message_id, to: draft.to, subject: draft.subject }, { id: 'draft-1', thread_id: 't-acme-ai-engineer', message_id: 'draft-msg-1', to: 'no-reply@ashbyhq.com', subject: 'Re: Interview' })
  assert.equal(stub.state.drafts['draft-1'].body, 'Thank you, I am available on Tuesday.')
  assert.equal(stub.state.sent.length, 0)
  assert.equal(stub.mutations.length, 4)
  assert.equal(stub.mutations[3].method, 'createDraft')
  await assert.rejects(() => stub.createDraft({ to: 'not-an-address', subject: 'x', body: 'y' }), /valid recipient/)
  await assert.rejects(() => stub.createDraft({ thread_id: 't-nope', to: 'a@b.example', subject: 'x', body: 'y' }), /no thread/)
  assert.equal(stub.mutations.length, 4)

  // sendFixed: only to the signed-in address
  await assert.rejects(() => stub.sendFixed({ to: 'other@example.test', subject: 'HaxJobs: your morning', text: 'Hello' }), /recipient|address|signed-in/i)
  await assert.rejects(() => stub.sendFixed({ to: `${STUB_USER}, other@example.test`, subject: 'HaxJobs: your morning', text: 'Hello' }), /recipient|address|signed-in/i)
  assert.equal(stub.mutations.length, 4)
  assert.equal(stub.state.sent.length, 0)
  const sent = await stub.sendFixed({ to: STUB_USER.toUpperCase(), subject: 'HaxJobs: your morning', text: 'Good morning.' })
  assert.equal(sent.to, STUB_USER)
  assert.equal(sent.message_id, '<sent-1@haxjobs.example>')
  assert.equal(stub.state.sent.length, 1)
  assert.equal(stub.state.sent[0].subject, 'HaxJobs: your morning')
  assert.equal(stub.mutations.length, 5)
  assert.equal(stub.mutations[4].method, 'sendFixed')
})

test('provider factory: getProvider dispatches on provider; the IMAP adapter keeps read-only fetch and refuses other methods', async () => {
  // stub through getProvider (with the fixture resolved from the module path)
  {
    const p = setup()
    try {
      const acct = loadAccounts(p.mailDir)[0]
      const prov = await getProvider(p.root, acct)
      assert.equal(prov.name, 'stub')
      assert.equal(typeof prov.listNew, 'function')
      assert.equal((await getProvider(p.root, 'apply')).name, 'stub')
      const summary = await prov.listNew({ now: new Date('2026-12-14T13:00:00Z') })
      assert.equal(summary.provider, 'stub')
      assert.equal(summary.new_records, 10)
      assert.equal(readCursor(p.mailDir, 'apply').synced_at, '2026-12-14T13:00:00Z')
      const custom = await getProvider(p.root, acct, { options: { fixture: DEFAULT_FIXTURE } })
      assert.equal(custom.name, 'stub')
      await assert.rejects(() => getProvider(p.root, { label: 'x', user: STUB_USER, provider: 'nope' }), /unknown provider/)
      await assert.rejects(() => getProvider(p.root, 'nope'), /no account labelled/)
      await assert.rejects(() => getProvider(p.root, { provider: 'stub' }), /needs an account/)
      // fixture path is resolved from the module, so loading does not depend on cwd; the default export is usable
      assert.ok(existsSync(DEFAULT_FIXTURE))
      assert.equal(createStubProvider(acct).name, 'stub')
    } finally { p.done() }
  }
  // IMAP adapter: listNew wraps fetchAccount unchanged; every other method throws MailUnsupported
  {
    const p = setup({ accounts: [{ label: 'apply', user: STUB_USER, host: 'imap.example.com' }], secret: 'MAIL_PASSWORD_APPLY=abcd efgh ijkl mnop\n' })
    try {
      const msgs = [
        { uid: 1, internalDate: new Date('2026-11-10T09:00:00Z'), source: imapRaw({ id: 'ack', subject: 'Thanks for applying to Acme', body: 'Thank you for applying for the AI Engineer role at Acme.' }) },
      ]
      const fake = new FakeImap(msgs)
      const acct = loadAccounts(p.mailDir)[0]
      assert.equal(acct.provider, 'imap')
      const imap = await getProvider(p.root, acct, { options: { makeClient: async () => fake } })
      assert.equal(imap.name, 'imap')
      const summary = await imap.listNew({ now: new Date('2026-12-14T13:00:00Z') })
      assert.equal(summary.provider, 'imap')
      assert.equal(summary.account, 'apply')
      assert.equal(summary.fetched, 1)
      assert.equal(summary.new_records, 1)
      assert.equal(summary.mailboxes[0].unread_unchanged, true)
      assert.ok(!fake.calls.includes('WRITE'))
      assert.ok(fake.opened.every((o) => o.opts.readOnly === true))
      const rec = listRecords(p.mailDir, 'apply')[0]
      assert.equal(rec.message_id, '<ack@mail.example>')
      assert.equal(rec.id, recordId('<ack@mail.example>', 'apply|INBOX|7|1'))
      for (const method of ['search', 'getThread', 'getMessage', 'getAttachment', 'listLabels', 'createLabel', 'file', 'createDraft', 'sendFixed']) {
        await assert.rejects(() => imap[method]({}), (err) => err instanceof MailUnsupported && /imap provider has no/.test(err.message), method)
      }
      // mailSync keeps the IMAP path (makeClient) working through the adapter, reading only the new message
      const msgs2 = [...msgs, { uid: 2, internalDate: new Date('2026-11-11T09:00:00Z'), source: imapRaw({ id: 'rej', subject: 'Your application to Acme', body: 'Unfortunately we have decided not to move forward with your application.' }) }]
      const sync = await mailSync(p.root, { makeClient: async () => new FakeImap(msgs2) })
      assert.equal(sync.results[0].provider, 'imap')
      assert.equal(sync.results[0].fetched, 1)
      assert.equal(sync.results[0].new_records, 1)
      assert.equal(listRecords(p.mailDir, 'apply').length, 2)
      // the bare factory is also usable with a mailDir option
      const direct = createImapProvider(acct, { mailDir: p.mailDir, options: { makeClient: async () => new FakeImap(msgs2) } })
      assert.equal((await direct.listNew({})).provider, 'imap')
    } finally { p.done() }
  }
})

test('mailSync (stub): reads only new mail, writes each message once, changes no mailbox state, zero mutations', async () => {
  const p = setup()
  try {
    const stub = makeStub()
    const first = await mailSync(p.root, { provider: stub, now: new Date('2026-12-14T13:00:00Z') })
    assert.equal(first.results.length, 1)
    const r = first.results[0]
    assert.equal(r.account, 'apply')
    assert.equal(r.provider, 'stub')
    assert.equal(r.fetched, 10)
    assert.equal(r.new_records, 10)
    assert.equal(r.already_kept, 0)
    assert.equal(r.dry_run, false)
    assert.deepEqual(r.mailboxes, [{ mailbox: 'INBOX', messages: 10, from_scratch: true, mode: 'backfill', unseen_before: 4, unseen_after: 4, unread_unchanged: true, history_id: '1004' }])
    const cursor = readCursor(p.mailDir, 'apply')
    assert.deepEqual(cursor, { gmail: { history_id: '1004' }, synced_at: '2026-12-14T13:00:00Z' })
    const recs = listRecords(p.mailDir, 'apply')
    assert.equal(recs.length, 10)
    assert.deepEqual(recs.map((x) => x.gmail_id).sort(), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4', 'msg-adviser-lead', 'msg-helio-task', 'msg-linkedin-alert', 'msg-meridian-interview', 'msg-northwind-ack', 'msg-oakfield-rejection'])
    for (const rec of recs) {
      assert.equal(rec.account, 'apply')
      assert.equal(rec.mailbox, 'INBOX')
      assert.equal(rec.uid, null)
      assert.equal(rec.uid_validity, null)
      assert.ok(rec.thread_id && rec.gmail_id && rec.message_id && rec.id)
      assert.equal(rec.recognised, null)
      assert.equal(rec.match, null)
      assert.equal(typeof rec.fetched_at, 'string')
    }
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual(stub.calls.map((c) => c.method), ['listNew'])
    assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)
    assert.equal(stub.state.messages['msg-helio-task'].labelIds.includes('UNREAD'), true)
    assert.equal(stub.state.messages['msg-northwind-ack'].labelIds.includes('UNREAD'), false)

    // a second run reads nothing new
    const second = await mailSync(p.root, { provider: stub })
    assert.equal(second.results[0].fetched, 0)
    assert.equal(second.results[0].new_records, 0)
    assert.equal(second.results[0].already_kept, 0)
    assert.equal(listRecords(p.mailDir, 'apply').length, 10)
    assert.equal(readCursor(p.mailDir, 'apply').gmail.history_id, '1004')

    // new mail arrives between runs: only that message is read and written
    const added = stub.addMessage({
      from: 'Lumen Careers <careers@lumen.example>', to: STUB_USER,
      subject: 'Application received: Platform Engineer',
      text: 'Hello,\n\nThank you for applying for the Platform Engineer role at Lumen. We have received your application.\n\nLumen Careers\n',
      date: '2026-11-26T09:00:00Z',
    }, { labels: ['INBOX', 'UNREAD'] })
    assert.match(added.id, /^msg-added-/)
    assert.equal(added.historyId, '1005')
    assert.equal(stub.state.profile.historyId, '1005')
    const third = await mailSync(p.root, { provider: stub, now: new Date('2026-12-14T13:05:00Z') })
    assert.equal(third.results[0].fetched, 1)
    assert.equal(third.results[0].new_records, 1)
    assert.equal(third.results[0].already_kept, 0)
    assert.equal(third.results[0].mailboxes[0].from_scratch, false)
    assert.equal(third.results[0].mailboxes[0].mode, 'history')
    assert.equal(third.results[0].mailboxes[0].messages, 1)
    assert.equal(third.results[0].mailboxes[0].unseen_before, 5)
    assert.equal(third.results[0].mailboxes[0].unseen_after, 5)
    assert.equal(readCursor(p.mailDir, 'apply').gmail.history_id, '1005')
    let all = listRecords(p.mailDir, 'apply')
    assert.equal(all.length, 11)
    assert.equal(new Set(all.map((x) => x.id)).size, 11)
    assert.equal(all.filter((x) => x.gmail_id === added.id).length, 1)
    assert.equal(all.find((x) => x.gmail_id === added.id).thread_id, added.threadId)

    // a fourth run still reads nothing new
    const fourth = await mailSync(p.root, { provider: stub })
    assert.equal(fourth.results[0].fetched, 0)
    assert.equal(fourth.results[0].new_records, 0)
    assert.equal(fourth.results[0].already_kept, 0)
    assert.equal(listRecords(p.mailDir, 'apply').length, 11)

    // rewinding the cursor replays history: the same messages are read but writeRecord keeps each once
    writeCursor(p.mailDir, 'apply', { gmail: { history_id: '1000' }, synced_at: '2026-11-25T00:00:00Z' })
    const replay = await mailSync(p.root, { provider: stub })
    assert.equal(replay.results[0].fetched, 5) // the four Acme messages plus the one added later
    assert.equal(replay.results[0].new_records, 0)
    assert.equal(replay.results[0].already_kept, 5)
    all = listRecords(p.mailDir, 'apply')
    assert.equal(all.length, 11)
    assert.equal(new Set(all.map((x) => x.id)).size, 11)
    assert.equal(readCursor(p.mailDir, 'apply').gmail.history_id, '1005')

    // the whole sequence made no provider mutation and never marked anything read
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual([...new Set(stub.calls.map((c) => c.method))], ['listNew'])
    assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)
    assert.equal(stub.state.messages['msg-added-1'].labelIds.includes('UNREAD'), true)
    assert.equal(stub.state.messages['msg-helio-task'].labelIds.length, 2)
  } finally { p.done() }
})

test('mailSync: dry runs and since write nothing; a history cursor reads only newer mail; errors scrub addresses', async () => {
  // dry run, then a since backfill on the same root
  {
    const p = setup()
    try {
      const stub = makeStub()
      const dry = await mailSync(p.root, { provider: stub, dryRun: true })
      assert.equal(dry.results[0].dry_run, true)
      assert.equal(dry.results[0].fetched, 10)
      assert.equal(dry.results[0].new_records, 0)
      assert.equal(dry.results[0].already_kept, 0)
      assert.equal(listRecords(p.mailDir, 'apply').length, 0)
      assert.equal(readCursor(p.mailDir, 'apply'), null)
      assert.equal(existsSync(join(p.mailDir, 'apply')), false)
      assert.equal(stub.mutations.length, 0)
      assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)

      const since = await mailSync(p.root, { provider: stub, since: '2026-11-20' })
      assert.equal(since.results[0].fetched, 2) // Oakfield's rejection and Acme's rejection
      assert.equal(since.results[0].new_records, 2)
      assert.equal(since.results[0].mailboxes[0].from_scratch, true)
      assert.equal(since.results[0].mailboxes[0].mode, 'backfill')
      assert.deepEqual(listRecords(p.mailDir, 'apply').map((r) => r.gmail_id).sort(), ['msg-acme-4', 'msg-oakfield-rejection'])
      assert.equal(readCursor(p.mailDir, 'apply').gmail.history_id, '1004')
      assert.equal(stub.mutations.length, 0)
    } finally { p.done() }
  }
  // history catch-up: with cursor 1000 only the four Acme messages added after it are read
  {
    const p = setup()
    try {
      writeCursor(p.mailDir, 'apply', { gmail: { history_id: '1000' } })
      const stub = makeStub()
      const out = await mailSync(p.root, { provider: stub })
      assert.equal(out.results[0].fetched, 4)
      assert.equal(out.results[0].new_records, 4)
      assert.equal(out.results[0].mailboxes[0].mode, 'history')
      assert.deepEqual(listRecords(p.mailDir, 'apply').map((r) => r.gmail_id).sort(), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'])
      assert.equal(readCursor(p.mailDir, 'apply').gmail.history_id, '1004')
      assert.equal(stub.mutations.length, 0)
    } finally { p.done() }
  }
  // providerFactory is accepted, gets (account, { mailDir }), and reads the same way
  {
    const p = setup()
    try {
      const stub = makeStub()
      const seen = []
      const out = await mailSync(p.root, { providerFactory: (a, opts) => { seen.push([a.label, opts?.mailDir]); return stub } })
      assert.deepEqual(seen, [['apply', p.mailDir]])
      assert.equal(out.results[0].new_records, 10)
    } finally { p.done() }
  }
  // a provider error stops that account at once and never leaks an address
  {
    const p = setup()
    try {
      const failing = { async listNew() { throw new Error('auth failed for someone@example.com') } }
      const out = await mailSync(p.root, { provider: failing })
      assert.equal(out.results[0].stopped, true)
      assert.equal(out.results[0].error, 'auth failed for <address>')
      assert.doesNotMatch(out.results[0].error, /someone@/)
      assert.equal(listRecords(p.mailDir, 'apply').length, 0)
      await assert.rejects(() => mailSync(p.root, { account: 'missing' }), /no account labelled "missing"/)
    } finally { p.done() }
  }
})

test('mailLive with the stub provider: 8 sure lines written once from the recorded inbox, zero mutations, second run writes nothing', async () => {
  const p = setup()
  try {
    const stub = makeStub()
    const live = await mailLive(p.root, { model: 'deepseek-flash', provider: stub })
    assert.equal(live.stopped, null)
    assert.deepEqual(live.reads, [{ account: 'apply', error: null, new_records: 10, unread_unchanged: true }])
    assert.deepEqual(live.written.map((e) => [e.app_id, e.kind]), [
      ['2026-11-05-northwind-junior-data-engineer', 'acknowledged'],
      ['2026-11-05-acme-ai-engineer', 'acknowledged'],
      ['2026-11-05-acme-ai-engineer', 'task'],
      ['2026-11-06-helio-backend-engineer', 'task'],
      ['2026-11-07-meridian-data-scientist', 'interview'],
      ['2026-11-05-acme-ai-engineer', 'interview'],
      ['2026-11-08-oakfield-software-engineer', 'rejection'],
      ['2026-11-05-acme-ai-engineer', 'rejection'],
    ])
    assert.equal(live.waiting, 0)
    assert.equal(live.to_decide, 0)
    assert.deepEqual(live.refused, [])
    const written = mailLines(p.root)
    assert.equal(written.length, 8)
    assert.ok(written.every((e) => e.account === 'apply' && e.message_id && e.decided_by && e.source === 'mail'))
    // the task line carries the fixture deadline; the whole run made no mailbox mutation
    const task = written.find((e) => e.kind === 'task' && e.app_id === '2026-11-05-acme-ai-engineer')
    assert.equal(task.deadline, '2026-11-20')
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual([...new Set(stub.calls.map((c) => c.method))], ['listNew'])
    assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)

    // a second run reads nothing new, writes nothing and still mutates nothing
    const again = await mailLive(p.root, { model: 'deepseek-flash', provider: stub })
    assert.equal(again.stopped, null)
    assert.equal(again.reads[0].new_records, 0)
    assert.deepEqual(again.written, [])
    assert.equal(mailLines(p.root).length, 8)
    assert.equal(stub.mutations.length, 0)
  } finally { p.done() }
  // a provider failure (for example a lapsed sign-in) stops the live run before any timeline write
  {
    const p = setup()
    try {
      const failing = { async listNew() { throw new Error('reconnect needed for someone@example.com') } }
      const live = await mailLive(p.root, { model: 'deepseek-flash', provider: failing })
      assert.match(live.stopped, /reconnect needed for <address>/)
      assert.deepEqual(live.written, [])
      assert.equal(mailLines(p.root).length, 0)
    } finally { p.done() }
  }
})

test('fixture records run through recognise and match unchanged: reply kinds, deadlines, links and company matches', async () => {
  const p = setup()
  try {
    const stub = makeStub()
    await mailSync(p.root, { provider: stub })
    const before = Object.fromEntries(listRecords(p.mailDir, 'apply').map((x) => [x.gmail_id, x]))
    const task = before['msg-helio-task']
    assert.equal(task.account, 'apply')
    assert.equal(task.mailbox, 'INBOX')
    assert.equal(task.message_id, '<helio-task-1@helio.example>')
    assert.equal(task.thread_id, 't-helio-task')
    assert.equal(task.gmail_id, 'msg-helio-task')
    assert.equal(task.date, '2026-11-12T10:00:00.000Z')
    assert.deepEqual(task.from, { address: 'careers@helio.example', name: 'Helio Systems Careers', domain: 'helio.example' })
    assert.deepEqual(task.to, [STUB_USER])
    assert.equal(task.reply_to, null)
    assert.equal(task.subject, 'Next steps: online assessment for Backend Engineer')
    assert.match(task.text, /complete the following assessment/)
    assert.equal(task.text_cut, false)
    assert.deepEqual(task.links, ['https://app.codility.com/c/abc123'])
    assert.deepEqual(task.attachments, ['helio-assessment-instructions.pdf'])
    assert.equal(task.own, false)
    assert.equal(task.bulk, false)
    assert.equal(task.uid, null)
    assert.equal(task.uid_validity, null)
    assert.equal(task.recognised, null)
    assert.equal(task.match, null)

    const review = mailReview(p.root)
    assert.equal(review.counts.records, 10)
    assert.deepEqual(review.counts.kind, { acknowledged: 2, task: 2, interview: 2, rejection: 2, lead: 1, noise: 1 })
    assert.deepEqual(review.counts.match, { matched: 8, skipped: 1, none: 1 })
    assert.deepEqual(review.questions, [])

    const after = Object.fromEntries(listRecords(p.mailDir, 'apply').map((x) => [x.gmail_id, x]))
    const expected = {
      'msg-northwind-ack': ['acknowledged', '2026-11-05-northwind-junior-data-engineer', null],
      'msg-helio-task': ['task', '2026-11-06-helio-backend-engineer', '2026-11-20'],
      'msg-meridian-interview': ['interview', '2026-11-07-meridian-data-scientist', null],
      'msg-oakfield-rejection': ['rejection', '2026-11-08-oakfield-software-engineer', null],
      'msg-linkedin-alert': ['noise', null, null],
      'msg-adviser-lead': ['lead', null, null],
      'msg-acme-1': ['acknowledged', '2026-11-05-acme-ai-engineer', null],
      'msg-acme-2': ['task', '2026-11-05-acme-ai-engineer', '2026-11-20'],
      'msg-acme-3': ['interview', '2026-11-05-acme-ai-engineer', null],
      'msg-acme-4': ['rejection', '2026-11-05-acme-ai-engineer', null],
    }
    for (const [gid, [kind, app, deadline]] of Object.entries(expected)) {
      const rec = after[gid]
      assert.equal(rec.recognised.kind, kind, gid)
      assert.equal(rec.match.app_id ?? null, app, gid)
      assert.equal(rec.recognised.deadline ?? null, deadline, gid)
      assert.match(rec.recognised.decided_by, /^rule:/, gid)
    }
    assert.equal(after['msg-helio-task'].recognised.link, 'https://app.codility.com/c/abc123')
    assert.equal(after['msg-acme-2'].recognised.link, 'https://app.codility.com/c/acme456')
    assert.equal(after['msg-meridian-interview'].recognised.link, 'https://calendly.com/meridian-labs/interview')
    assert.equal(after['msg-acme-3'].recognised.link, 'https://calendly.com/acme-talent/ai-engineer-interview')
    assert.equal(after['msg-linkedin-alert'].match.status, 'skipped')
    assert.equal(after['msg-adviser-lead'].match.status, 'none')
    assert.equal(stub.mutations.length, 0)
  } finally { p.done() }
})

test('read tools: search, thread, message, attachment and labels return mail as data and make zero mutations', async () => {
  const p = setup()
  try {
    const stub = makeStub()
    const found = await mailSearch(p.root, { q: 'from:ashbyhq.com', provider: stub })
    assert.equal(found.account, 'apply')
    assert.equal(found.query, 'from:ashbyhq.com')
    assert.deepEqual(found.threads.map((x) => x.id), ['t-acme-ai-engineer'])
    assert.equal(found.next_page_token, null)
    assert.equal(found.result_count_estimate, 1)
    assert.deepEqual(found.threads[0], {
      id: 't-acme-ai-engineer',
      subject: 'Your application to Acme - AI Engineer',
      from: 'Acme Talent <no-reply@ashbyhq.com>',
      date: '2026-11-25T09:00:00.000Z',
      snippet: found.threads[0].snippet,
      message_count: 4,
      labels: ['INBOX', 'UNREAD'],
      view_url: found.threads[0].view_url,
      messages: found.threads[0].messages,
    })
    assert.equal(found.threads[0].messages.length, 4)
    const paged = await mailSearch(p.root, { q: '', max: 3, provider: stub })
    assert.equal(paged.threads.length, 3)
    const next = await mailSearch(p.root, { q: '', max: 3, page_token: paged.next_page_token, provider: stub })
    assert.equal(next.threads.some((t) => paged.threads.some((x) => x.id === t.id)), false)
    await assert.rejects(() => mailSearch(p.root, { q: '', page_token: 5, provider: stub }), /page_token must be text/)
    assert.match(found.threads[0].snippet, /decided not to move forward/)
    // provider option may be a factory; getProvider default works for a stub account too
    const viaFactory = await mailSearch(p.root, { q: 'subject:assessment', provider: (acct) => { assert.equal(acct.label, 'apply'); return stub } })
    assert.deepEqual(viaFactory.threads.map((x) => x.id), ['t-helio-task'])
    const viaDefault = await mailSearch(p.root, { q: 'subject:assessment' })
    assert.deepEqual(viaDefault.threads.map((x) => x.id), ['t-helio-task'])

    const thread = await mailThread(p.root, { thread_id: 't-acme-ai-engineer', provider: stub })
    assert.equal(thread.account, 'apply')
    assert.equal(thread.thread.id, 't-acme-ai-engineer')
    assert.equal(thread.thread.subject, 'Your application to Acme - AI Engineer')
    assert.deepEqual(thread.thread.messages.map((m) => m.id), ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4'])
    assert.equal(thread.thread.messages[1].attachments[0].id, 'att-acme-2')
    assert.equal(thread.thread.messages[2].labels.includes('UNREAD'), true)

    const message = await mailMessage(p.root, { message_id: 'msg-helio-task', provider: stub })
    assert.equal(message.account, 'apply')
    assert.equal(message.message.id, 'msg-helio-task')
    assert.equal(message.message.thread_id, 't-helio-task')
    assert.equal(message.message.message_id, '<helio-task-1@helio.example>')
    assert.deepEqual(message.message.from, { address: 'careers@helio.example', name: 'Helio Systems Careers', domain: 'helio.example' })
    assert.deepEqual(message.message.to, [STUB_USER])
    assert.equal(message.message.subject, 'Next steps: online assessment for Backend Engineer')
    assert.match(message.message.text, /complete the following assessment/)
    assert.deepEqual(message.message.links, ['https://app.codility.com/c/abc123'])
    assert.deepEqual(message.message.attachments, [{ id: 'att-helio-1', filename: 'helio-assessment-instructions.pdf', mime_type: 'application/pdf', size: 125 }])
    assert.deepEqual(message.message.labels, ['INBOX', 'UNREAD'])
    assert.equal(message.message.own, false)

    const labels = await mailLabels(p.root, { provider: stub })
    assert.equal(labels.account, 'apply')
    assert.equal(labels.labels.length, 11)
    assert.ok(labels.labels.some((l) => l.id === 'Label_1' && l.name === 'HaxJobs/Applied'))
    assert.ok(labels.labels.some((l) => l.id === 'INBOX' && l.type === 'system'))

    const att = await mailAttachment(p.root, { message_id: 'msg-helio-task', attachment_id: 'att-helio-1', provider: stub })
    assert.equal(att.account, 'apply')
    assert.equal(att.message_id, 'msg-helio-task')
    assert.equal(att.attachment_id, 'att-helio-1')
    assert.equal(att.filename, 'helio-assessment-instructions.pdf')
    assert.equal(att.mime_type, 'application/pdf')
    assert.equal(att.size, 125)
    assert.equal(att.path, join(p.mailDir, 'attachments', 'msg-helio-task', 'helio-assessment-instructions.pdf'))
    assert.equal(readFileSync(att.path, 'utf8').startsWith('%PDF-1.4'), true)
    // default provider (fresh stub from getProvider) downloads too, including from a thread message
    const att2 = await mailAttachment(p.root, { message_id: 'msg-acme-2', filename: 'acme-assessment-brief.pdf' })
    assert.equal(att2.attachment_id, 'att-acme-2')
    assert.equal(att2.filename, 'acme-assessment-brief.pdf')
    assert.equal(readFileSync(att2.path, 'utf8').includes('Acme assessment brief'), true)

    await assert.rejects(() => mailThread(p.root, { thread_id: 't-nope', provider: stub }), /no thread t-nope/)
    await assert.rejects(() => mailMessage(p.root, { message_id: 'msg-nope', provider: stub }), /no message msg-nope/)
    await assert.rejects(() => mailMessage(p.root, { message_id: '', provider: stub }), /non-empty string/)
    await assert.rejects(() => mailSearch(p.root, { q: 'x', max: 0, provider: stub }), /max must be/)
    await assert.rejects(() => mailAttachment(p.root, { message_id: 'msg-helio-task', attachment_id: 'att-nope', provider: stub }), /no attachment att-nope/)
    await assert.rejects(() => mailAttachment(p.root, { message_id: 'msg-helio-task', provider: stub }), /give filename/)
    const metaMsg = await mailMessage(p.root, { message_id: 'msg-helio-task', format: 'metadata', provider: stub })
    assert.equal('text' in metaMsg.message, false)
    await assert.rejects(() => mailThread(p.root, { thread_id: 't-acme-ai-engineer', format: 'html', provider: stub }), /format must be one of/)

    assert.equal(stub.mutations.length, 0)
    assert.deepEqual([...new Set(stub.calls.map((c) => c.method))].sort(), ['getAttachment', 'getMessage', 'getThread', 'listLabels', 'search'])
    assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)
  } finally { p.done() }
})

test('switches: all write switches default off; write tools refuse before calling the provider; only exact "on" enables', async () => {
  const p = setup()
  try {
    assert.deepEqual(mailSwitches(p.root), { filing: 'off', drafts: 'off', notify: 'off' })
    assert.deepEqual(SWITCH_DEFAULTS, { filing: 'off', drafts: 'off', notify: 'off' })
    assert.deepEqual(SWITCH_KEYS, ['filing', 'drafts', 'notify'])
    for (const k of SWITCH_KEYS) assert.equal(isSwitchOn(p.root, k), false)
    assert.equal(isSwitchOn(p.root, 'unknown'), false)
    assert.throws(() => requireSwitch(p.root, 'filing', 'file mail'), /switch|off/i)
    const stub = makeStub()
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], provider: stub }), /switch|off|not on/i)
    await assert.rejects(() => mailFile(p.root, { thread_id: 't-acme-ai-engineer', archive: true, provider: stub }), /switch|off|not on/i)
    await assert.rejects(() => mailLabelCreate(p.root, { name: 'HaxJobs/Filed', provider: stub }), /switch|off|not on/i)
    await assert.rejects(() => mailDraft(p.root, { to: 'recruiter@example.test', subject: 'Hi', body: 'Hello', provider: stub }), /switch|off|not on/i)
    assert.equal(stub.calls.length, 0)
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual(stub.state.messages['msg-acme-1'].labelIds, ['INBOX'])
    assert.equal(stub.state.labels.some((l) => l.id === 'Label_3'), false)
    assert.deepEqual(stub.state.drafts, {})
    // reads still work while every write tool waits for approval
    assert.equal((await mailSearch(p.root, { q: 'subject:assessment', provider: stub })).threads.length, 1)
    assert.equal(stub.mutations.length, 0)

    // a malformed switches file refuses writes instead of guessing
    writeFileSync(join(p.mailDir, 'switches.json'), '{broken')
    assert.throws(() => mailSwitches(p.root), /not valid JSON/)
    assert.throws(() => requireSwitch(p.root, 'filing', 'x'), /not valid JSON/)
    // only the exact string "on" turns a switch on; other values and unknown keys stay off
    writeFileSync(join(p.mailDir, 'switches.json'), JSON.stringify({ filing: true, drafts: 'ON', notify: 'yes', other: 'on' }))
    assert.deepEqual(mailSwitches(p.root), { filing: 'off', drafts: 'off', notify: 'off' })
    writeFileSync(join(p.mailDir, 'switches.json'), JSON.stringify({ filing: 'on' }))
    assert.deepEqual(mailSwitches(p.root), { filing: 'on', drafts: 'off', notify: 'off' })
    assert.equal(isSwitchOn(p.root, 'filing'), true)
    assert.doesNotThrow(() => requireSwitch(p.root, 'filing', 'x'))
  } finally { p.done() }
})

test('filing switch: mail_file and mail_label_create make only their own mutation; mail_draft stays refused', async () => {
  const p = setup({ switches: { filing: 'on' } })
  try {
    assert.deepEqual(mailSwitches(p.root), { filing: 'on', drafts: 'off', notify: 'off' })
    const stub = makeStub()
    // label create
    const created = await mailLabelCreate(p.root, { name: 'HaxJobs/Filed', provider: stub })
    assert.equal(created.account, 'apply')
    assert.deepEqual({ id: created.label.id, name: created.label.name, type: created.label.type }, { id: 'Label_3', name: 'HaxJobs/Filed', type: 'user' })
    assert.equal(stub.mutations.length, 1)
    assert.equal(stub.mutations[0].method, 'createLabel')
    assert.ok(stub.state.labels.some((l) => l.id === 'Label_3' && l.name === 'HaxJobs/Filed'))
    await assert.rejects(() => mailLabelCreate(p.root, { name: 'HaxJobs/Filed', provider: stub }), /already exists/)
    await assert.rejects(() => mailLabelCreate(p.root, { name: 'INBOX', provider: stub }), /reserved/)
    await assert.rejects(() => mailLabelCreate(p.root, { name: '   ', provider: stub }), /non-empty/)
    assert.equal(stub.mutations.length, 1)

    // drafts still off
    await assert.rejects(() => mailDraft(p.root, { to: 'recruiter@example.test', subject: 'Hi', body: 'Hello', provider: stub }), /switch|off|not on/i)
    assert.equal(stub.mutations.length, 1)

    // file: add a user label by name to one message
    const filed = await mailFile(p.root, { message_id: 'msg-northwind-ack', add_labels: ['HaxJobs/Filed'], provider: stub })
    assert.deepEqual(filed, { account: 'apply', thread_id: null, message_id: 'msg-northwind-ack', added: ['Label_3'], removed: [] })
    assert.deepEqual(stub.state.messages['msg-northwind-ack'].labelIds, ['INBOX', 'Label_3'])
    assert.equal(stub.mutations.length, 2)
    assert.equal(stub.mutations[1].method, 'file')
    assert.deepEqual(stub.mutations[1].args, { thread_id: null, message_id: 'msg-northwind-ack', add_label_ids: ['Label_3'], remove_label_ids: [] })

    // archive: removes INBOX only; UNREAD is never touched
    const archived = await mailFile(p.root, { message_id: 'msg-helio-task', archive: true, provider: stub })
    assert.deepEqual(archived, { account: 'apply', thread_id: null, message_id: 'msg-helio-task', added: [], removed: ['INBOX'] })
    assert.deepEqual(stub.state.messages['msg-helio-task'].labelIds, ['UNREAD'])
    assert.equal(stub.mutations.length, 3)

    // thread-level file: one mutation for all four messages; adds a label and archives
    const threaded = await mailFile(p.root, { thread_id: 't-acme-ai-engineer', add_labels: ['HaxJobs/Interviews'], archive: true, provider: stub })
    assert.deepEqual(threaded, { account: 'apply', thread_id: 't-acme-ai-engineer', message_id: null, added: ['Label_2'], removed: ['INBOX'] })
    assert.equal(stub.mutations.length, 4)
    for (const id of ['msg-acme-1', 'msg-acme-2', 'msg-acme-3', 'msg-acme-4']) {
      const labels = stub.state.messages[id].labelIds
      assert.ok(labels.includes('Label_2'), id)
      assert.ok(!labels.includes('INBOX'), id)
    }
    assert.ok(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD')) // never marked read

    // adding a label already present changes nothing; still only the one file call
    const again = await mailFile(p.root, { message_id: 'msg-northwind-ack', add_labels: ['Label_3'], provider: stub })
    assert.deepEqual(again.added, [])
    assert.equal(stub.mutations.length, 5)
    // no send, reply, delete or draft happened
    assert.equal(stub.state.sent.length, 0)
    assert.deepEqual(stub.state.drafts, {})
    assert.deepEqual([...new Set(stub.mutations.map((m) => m.method))].sort(), ['createLabel', 'file'])
  } finally { p.done() }
})

test('mail_file refuses UNREAD, SPAM and TRASH in both lists, bad ids, unknown labels and conflicts without mutating', async () => {
  const p = setup({ switches: { filing: 'on' } })
  try {
    const stub = makeStub()
    const before = structuredClone(stub.state)
    const refused = [
      [{ message_id: 'msg-acme-1', add_labels: ['UNREAD'] }, /refuses.*UNREAD/],
      [{ message_id: 'msg-acme-1', add_labels: ['SPAM'] }, /refuses.*SPAM/],
      [{ message_id: 'msg-acme-1', add_labels: ['TRASH'] }, /refuses.*TRASH/],
      [{ message_id: 'msg-acme-1', remove_labels: ['UNREAD'] }, /refuses.*UNREAD/],
      [{ message_id: 'msg-acme-1', remove_labels: ['SPAM'] }, /refuses.*SPAM/],
      [{ message_id: 'msg-acme-1', remove_labels: ['TRASH'] }, /refuses.*TRASH/],
      [{ message_id: 'msg-acme-3', remove_labels: ['unread'] }, /refuses.*UNREAD/i],
      [{ message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied', 'SPAM'] }, /refuses.*SPAM/],
      [{ message_id: 'msg-acme-1', archive: true, add_labels: ['INBOX'] }, /cannot archive/],
      [{}, /exactly one/],
      [{ thread_id: 't-acme-ai-engineer', message_id: 'msg-acme-1' }, /exactly one/],
    ]
    for (const [args, re] of refused) {
      await assert.rejects(() => mailFile(p.root, { ...args, provider: stub }), re, JSON.stringify(args))
    }
    assert.equal(stub.mutations.length, 0)
    assert.equal(stub.calls.length, 0) // raw checks happen before any provider call

    // unknown label: listLabels read only, no mutation and no label change
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Missing'], provider: stub }), /unknown label/)
    assert.equal(stub.mutations.length, 0)
    assert.equal(stub.calls.every((c) => c.method === 'listLabels'), true)

    // the same label added and removed (name against id)
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], remove_labels: ['Label_1'], provider: stub }), /both added and removed/)
    assert.equal(stub.mutations.length, 0)

    // the provider itself refuses the same forbidden labels and IDs
    for (const bad of ['UNREAD', 'SPAM', 'TRASH']) {
      await assert.rejects(() => stub.file({ message_id: 'msg-acme-1', add_label_ids: [bad] }), /refuses/)
      await assert.rejects(() => stub.file({ message_id: 'msg-acme-1', remove_label_ids: [bad] }), /refuses/)
    }
    await assert.rejects(() => stub.file({}), /exactly one/)
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual(stub.state.messages, before.messages)
    assert.deepEqual(stub.state.labels, before.labels)
    assert.equal(stub.state.messages['msg-acme-3'].labelIds.includes('UNREAD'), true)
  } finally { p.done() }
})

test('drafts switch: mail_draft creates only a draft, never sends; mail_file and mail_label_create stay refused', async () => {
  const p = setup({ switches: { drafts: 'on' } })
  try {
    const stub = makeStub()
    const out = await mailDraft(p.root, { thread_id: 't-acme-ai-engineer', to: 'Acme Talent <no-reply@ashbyhq.com>', subject: 'Re: Your application to Acme - AI Engineer', body: 'Hello,\n\nThank you for the invitation. I am available on Tuesday.\n', provider: stub })
    assert.equal(out.account, 'apply')
    assert.deepEqual({ id: out.draft.id, thread_id: out.draft.thread_id, message_id: out.draft.message_id, to: out.draft.to, subject: out.draft.subject }, { id: 'draft-1', thread_id: 't-acme-ai-engineer', message_id: 'draft-msg-1', to: 'no-reply@ashbyhq.com', subject: 'Re: Your application to Acme - AI Engineer' })
    assert.equal(stub.mutations.length, 1)
    assert.equal(stub.mutations[0].method, 'createDraft')
    assert.equal(stub.state.drafts['draft-1'].body, 'Hello,\n\nThank you for the invitation. I am available on Tuesday.\n')
    assert.equal(stub.state.sent.length, 0)
    assert.deepEqual([...new Set(stub.calls.map((c) => c.method))], ['createDraft'])

    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], provider: stub }), /switch|off|not on/i)
    await assert.rejects(() => mailLabelCreate(p.root, { name: 'HaxJobs/Filed', provider: stub }), /switch|off|not on/i)
    assert.equal(stub.mutations.length, 1)

    // invalid drafts are refused before the provider (except an unknown thread, which the provider rejects)
    const callsBefore = stub.calls.length
    await assert.rejects(() => mailDraft(p.root, { subject: 'Hi', body: 'Body', provider: stub }), /to must be/)
    await assert.rejects(() => mailDraft(p.root, { to: 'not-an-address', subject: 'Hi', body: 'Body', provider: stub }), /to must be/)
    await assert.rejects(() => mailDraft(p.root, { to: 'a@b.example', subject: 'Hi\nInjected: yes', body: 'Body', provider: stub }), /subject must be/)
    await assert.rejects(() => mailDraft(p.root, { to: 'a@b.example', subject: 'Hi', body: '', provider: stub }), /body must be/)
    assert.equal(stub.calls.length, callsBefore)
    await assert.rejects(() => mailDraft(p.root, { thread_id: 't-nope', to: 'a@b.example', subject: 'Hi', body: 'Body', provider: stub }), /no thread/)
    assert.equal(stub.mutations.length, 1)
    assert.equal(stub.calls.length, callsBefore + 1)
    assert.equal(stub.state.sent.length, 0)

    // a reply, as Claude's create_draft with replyToMessageId: its thread, its sender, Re: its subject, threaded
    const reply = await mailDraft(p.root, { reply_to_message_id: 'msg-helio-task', cc: 'Me Too <me@example.test>', body: 'Thanks, I will do it by Friday.', provider: stub })
    assert.equal(reply.draft.thread_id, 't-helio-task')
    assert.equal(reply.draft.to, 'careers@helio.example')
    assert.equal(reply.draft.cc, 'me@example.test')
    assert.equal(reply.draft.subject, 'Re: Next steps: online assessment for Backend Engineer')
    assert.equal(stub.state.drafts[reply.draft.id].in_reply_to, '<helio-task-1@helio.example>')
    assert.equal(stub.mutations.length, 2)
    assert.equal(stub.state.sent.length, 0)
    await assert.rejects(() => mailDraft(p.root, { reply_to_message_id: 'msg-helio-task', thread_id: 't-acme-ai-engineer', body: 'x', provider: stub }), /different threads/)
    await assert.rejects(() => mailDraft(p.root, { reply_to_message_id: 'msg-helio-task', cc: 'nobody', body: 'x', provider: stub }), /cc must be/)
    assert.equal(stub.mutations.length, 2)
  } finally { p.done() }
})

test('dry runs: write tools validate switches, inputs and labels, mutate nothing and report what would happen', async () => {
  const p = setup({ switches: { filing: 'on', drafts: 'on' } })
  try {
    const stub = makeStub()
    const before = structuredClone(stub.state)
    // label create
    const l = await mailLabelCreate(p.root, { name: 'HaxJobs/Dry', provider: stub, dryRun: true })
    assert.deepEqual(l, { account: 'apply', dry_run: true, would: { label: { name: 'HaxJobs/Dry' } } })
    assert.equal(stub.mutations.length, 0)
    // snake_case dry_run is accepted too (MCP passes dry_run)
    const l2 = await mailLabelCreate(p.root, { name: 'HaxJobs/Dry', provider: stub, dry_run: true })
    assert.deepEqual(l2, l)
    // file: resolved label ids and archive handling
    const f = await mailFile(p.root, { message_id: 'msg-northwind-ack', add_labels: ['HaxJobs/Applied'], archive: true, provider: stub, dryRun: true })
    assert.deepEqual(f, { account: 'apply', dry_run: true, would: { thread_id: null, message_id: 'msg-northwind-ack', add_label_ids: ['Label_1'], remove_label_ids: ['INBOX'], archive: true } })
    assert.equal(stub.mutations.length, 0)
    // dry run still refuses forbidden labels, conflicts and missing ids
    const callsBefore = stub.calls.length
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-northwind-ack', add_labels: ['UNREAD'], provider: stub, dryRun: true }), /refuses.*UNREAD/)
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-northwind-ack', remove_labels: ['TRASH'], provider: stub, dryRun: true }), /refuses.*TRASH/)
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-northwind-ack', archive: true, add_labels: ['INBOX'], provider: stub, dryRun: true }), /cannot archive/)
    await assert.rejects(() => mailFile(p.root, { provider: stub, dryRun: true }), /exactly one/)
    assert.equal(stub.calls.length, callsBefore)
    assert.equal(stub.mutations.length, 0)
    // draft: no provider call and nothing created
    const callsForDraft = stub.calls.length
    const d = await mailDraft(p.root, { to: 'Recruiter <recruiter@example.test>', subject: 'Hello', body: 'Body text', provider: stub, dryRun: true })
    assert.deepEqual(d, { account: 'apply', dry_run: true, would: { draft: { thread_id: null, reply_to_message_id: null, to: 'recruiter@example.test', cc: null, subject: 'Hello' } } })
    assert.equal(stub.calls.length, callsForDraft)
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual(stub.state, before)
    assert.equal(existsSync(join(p.mailDir, 'attachments')), false)

    // a tool set to Needs approval still refuses a dry run
    writePermissions(p.mailDir, { mail_label_create: 'ask', mail_file: 'ask', mail_draft: 'ask' })
    await assert.rejects(() => mailLabelCreate(p.root, { name: 'HaxJobs/Dry', provider: stub, dryRun: true }), /switch|off|not on/i)
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-northwind-ack', archive: true, provider: stub, dryRun: true }), /switch|off|not on/i)
    await assert.rejects(() => mailDraft(p.root, { to: 'a@b.example', subject: 'Hi', body: 'Body', provider: stub, dryRun: true }), /switch|off|not on/i)
    assert.equal(stub.mutations.length, 0)
    assert.deepEqual(stub.state, before)
  } finally { p.done() }
})

test('tools: account selection prefers the first Gmail account, accepts labels and objects, and needs an account', async () => {
  const p = setup({
    accounts: [
      { label: 'work', user: 'worker@example.test', host: 'imap.example.com' },
      { label: 'apply', user: STUB_USER, provider: 'gmail' },
    ],
  })
  try {
    const stub = makeStub({ label: 'apply', user: STUB_USER, provider: 'gmail' })
    const seen = []
    const factory = (acct) => { seen.push(acct.label); return stub }
    const byDefault = await mailSearch(p.root, { q: 'from:ashbyhq.com', provider: factory })
    assert.equal(byDefault.account, 'apply')
    assert.deepEqual(seen, ['apply'])
    const byLabel = await mailLabels(p.root, { account: 'work', provider: factory })
    assert.equal(byLabel.account, 'work')
    assert.deepEqual(seen, ['apply', 'work'])
    const byObject = await mailMessage(p.root, { message_id: 'msg-helio-task', account: { label: 'custom', user: STUB_USER, provider: 'gmail' }, provider: stub })
    assert.equal(byObject.account, 'custom')
    await assert.rejects(() => mailLabels(p.root, { account: 'nope', provider: stub }), /no account labelled "nope"/)
    assert.equal(stub.mutations.length, 0)
  } finally { p.done() }
  const empty = setup({ accounts: [] })
  try {
    await assert.rejects(() => mailLabels(empty.root), /no accounts/)
  } finally { empty.done() }
})

test('mailAccounts and accountStatus: provider-aware, reconnect state from safe token metadata only, no addresses or secrets', async () => {
  const p = setup({
    accounts: [
      { label: 'work', user: 'worker@example.test', host: 'imap.example.com' },
      { label: 'apply', user: STUB_USER, provider: 'gmail' },
      { label: 'sandbox', user: STUB_USER, provider: 'stub' },
    ],
    secret: 'MAIL_PASSWORD_WORK=abcd efgh ijkl mnop\n',
  })
  try {
    const accts = loadAccounts(p.mailDir)
    const byLabel = Object.fromEntries(accts.map((a) => [a.label, a]))
    const assertNoSecrets = (value, extra = []) => {
      const s = JSON.stringify(value)
      for (const bad of ['worker@example.test', STUB_USER, 'abcd efgh ijkl mnop', 'SECRET-ACCESS-TOKEN', 'SECRET-REFRESH-TOKEN', 'refresh_token', 'access_token', 'dummy-client-id', 'dummy-client-secret', ...extra]) {
        assert.equal(s.includes(bad), false, `output leaked ${bad}`)
      }
      assert.doesNotMatch(s, /"user"|"email"|"tokens"/)
    }

    // no Gmail client or token yet
    const first = mailAccounts(p.root)
    assert.equal(first.mail_folder, p.mailDir)
    assert.equal(first.client_ready, false)
    assert.equal(first.gmail_client_ready, false)
    assert.equal(first.note, undefined)
    const firstByLabel = Object.fromEntries(first.accounts.map((a) => [a.label, a]))
    assert.deepEqual(firstByLabel.work, { label: 'work', provider: 'imap', host: 'imap.example.com', mailboxes: ['INBOX'], password_set: true, connected: true, needs_reconnect: false, reconnect_reason: null, client_ready: true, synced_at: null, records: 0 })
    assert.deepEqual(firstByLabel.sandbox, { label: 'sandbox', provider: 'stub', host: null, mailboxes: ['INBOX'], password_set: false, connected: true, needs_reconnect: false, reconnect_reason: null, client_ready: true, synced_at: null, records: 0 })
    assert.deepEqual(firstByLabel.apply, { label: 'apply', provider: 'gmail', host: null, mailboxes: ['INBOX'], password_set: false, connected: false, needs_reconnect: true, reconnect_reason: 'sign-in needed', client_ready: false, synced_at: null, records: 0 })
    assertNoSecrets(first)
    assert.deepEqual(accountStatus(p.root, byLabel.work), { provider: 'imap', connected: true, needs_reconnect: false, reconnect_reason: null, password_set: true, client_ready: true })
    assert.deepEqual(accountStatus(p.root, byLabel.sandbox), { provider: 'stub', connected: true, needs_reconnect: false, reconnect_reason: null, password_set: false, client_ready: true })
    assert.deepEqual(accountStatus(p.root, byLabel.apply), { provider: 'gmail', connected: false, needs_reconnect: true, reconnect_reason: 'sign-in needed', password_set: false, client_ready: false })
    assert.deepEqual(accountStatus(p.root, 'apply'), accountStatus(p.root, byLabel.apply))
    assert.throws(() => accountStatus(p.root, 'nope'), /no account labelled "nope"/)

    // the OAuth client file: presence only, never its contents
    mkdirSync(p.secrets, { recursive: true, mode: 0o700 })
    writeFileSync(join(p.secrets, 'gmail-client.json'), JSON.stringify({ installed: { client_id: 'dummy-client-id', client_secret: 'dummy-client-secret' } }))
    const withClient = mailAccounts(p.root)
    assert.equal(withClient.client_ready, true)
    assert.equal(withClient.gmail_client_ready, true)
    assert.equal(withClient.accounts.find((a) => a.label === 'apply').client_ready, true)
    assert.equal(withClient.accounts.find((a) => a.label === 'apply').connected, false)
    assert.equal(withClient.accounts.find((a) => a.label === 'apply').reconnect_reason, 'sign-in needed')
    assertNoSecrets(withClient)

    // a connected token record: only safe metadata is reported
    const tokenFile = join(p.secrets, 'gmail-token-apply.json')
    const connectedToken = {
      email: STUB_USER, scopes: ['gmail.readonly'], connected_at: '2026-12-14T08:00:00Z', updated_at: '2026-12-14T08:00:00Z',
      needs_reconnect: false, reconnect_reason: null,
      tokens: { access_token: 'SECRET-ACCESS-TOKEN', refresh_token: 'SECRET-REFRESH-TOKEN', expiry_date: 9999999999999 },
    }
    writeFileSync(tokenFile, JSON.stringify(connectedToken))
    const signedIn = mailAccounts(p.root)
    assert.deepEqual(signedIn.accounts.find((a) => a.label === 'apply'), { label: 'apply', provider: 'gmail', host: null, mailboxes: ['INBOX'], password_set: false, connected: true, needs_reconnect: false, reconnect_reason: null, client_ready: true, synced_at: null, records: 0 })
    assertNoSecrets(signedIn)
    assert.deepEqual(accountStatus(p.root, byLabel.apply), { provider: 'gmail', connected: true, needs_reconnect: false, reconnect_reason: null, password_set: false, client_ready: true })

    // a lapsed token carries its reconnect reason, but never a token
    writeFileSync(tokenFile, JSON.stringify({ ...connectedToken, needs_reconnect: true, reconnect_reason: 'Google sign-in expired (testing mode)' }))
    const lapsed = mailAccounts(p.root).accounts.find((a) => a.label === 'apply')
    assert.equal(lapsed.connected, false)
    assert.equal(lapsed.needs_reconnect, true)
    assert.equal(lapsed.reconnect_reason, 'Google sign-in expired (testing mode)')
    assertNoSecrets(mailAccounts(p.root))

    // a corrupt token file or one without tokens is a calm reconnect, not a crash
    writeFileSync(tokenFile, '{not json SECRET-ACCESS-TOKEN')
    const corrupt = mailAccounts(p.root)
    assert.equal(corrupt.accounts.find((a) => a.label === 'apply').connected, false)
    assert.equal(corrupt.accounts.find((a) => a.label === 'apply').needs_reconnect, true)
    assert.equal(corrupt.accounts.find((a) => a.label === 'apply').reconnect_reason, 'sign-in needed')
    assertNoSecrets(corrupt, ['{not json'])
    writeFileSync(tokenFile, JSON.stringify({ email: STUB_USER, tokens: {}, needs_reconnect: false }))
    assert.equal(mailAccounts(p.root).accounts.find((a) => a.label === 'apply').connected, false)

    // records and synced_at come from the mail folder; sync the stub account only
    const stub = makeStub({ label: 'sandbox', user: STUB_USER, provider: 'stub' })
    const synced = await mailSync(p.root, { account: 'sandbox', provider: stub, now: new Date('2026-12-14T13:00:00Z') })
    assert.equal(synced.results[0].new_records, 10)
    const after = Object.fromEntries(mailAccounts(p.root).accounts.map((a) => [a.label, a]))
    assert.equal(after.sandbox.records, 10)
    assert.equal(after.sandbox.synced_at, '2026-12-14T13:00:00Z')
    assert.equal(after.work.records, 0)
    assert.equal(after.work.synced_at, null)
    assert.equal(after.apply.records, 0)
    assertNoSecrets(mailAccounts(p.root))
  } finally { p.done() }
})

test('exports: tools.mjs exports exactly the eight async mail_* functions; the provider, switches and index match the contract', () => {
  assert.deepEqual(Object.keys(toolsModule).sort(), ['mailAttachment', 'mailDraft', 'mailFile', 'mailLabelCreate', 'mailLabels', 'mailMessage', 'mailSearch', 'mailThread'])
  for (const [name, fn] of Object.entries(toolsModule)) assert.equal(fn.constructor.name, 'AsyncFunction', name)
  const toolNames = Object.keys(toolsModule).join(' ')
  for (const bad of ['delete', 'trash', 'reply', 'markread', 'notify', 'send']) assert.doesNotMatch(toolNames, new RegExp(bad, 'i'))
  const toolsSource = readFileSync(new URL('../lib/mail/tools.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(toolsSource, /sendFixed|mailNotify|notify\.mjs/)

  assert.equal(typeof providerModule.getProvider, 'function')
  assert.equal(typeof providerModule.accountStatus, 'function')
  assert.equal(typeof providerModule.MailUnsupported, 'function')
  assert.equal(typeof providerModule.gmailMessageToRecord, 'function')
  assert.equal(typeof switchesModule.mailSwitches, 'function')
  assert.equal(typeof switchesModule.isSwitchOn, 'function')
  assert.equal(typeof switchesModule.requireSwitch, 'function')
  for (const name of ['mailAccounts', 'mailSync', 'mailLive', 'mailReview', 'mailDecide', 'mailPropose', 'mailApply', 'REPLY_KINDS', 'mailSearch', 'mailThread', 'mailMessage', 'mailAttachment', 'mailLabels', 'mailLabelCreate', 'mailFile', 'mailDraft']) {
    assert.ok(name in indexModule, `index.mjs exports ${name}`)
  }
  const readPathSource = readFileSync(new URL('../lib/mail/index.mjs', import.meta.url), 'utf8') + readFileSync(new URL('../lib/mail/tools.mjs', import.meta.url), 'utf8')
  assert.doesNotMatch(readPathSource, /notify\.mjs|mailNotify|sendFixed/)

  // a provider has read, file and draft methods, one fixed send, and no delete, trash, reply or mark-read method
  const stub = makeStub()
  for (const method of ['listNew', 'search', 'getThread', 'getMessage', 'getAttachment', 'listLabels', 'createLabel', 'file', 'createDraft', 'sendFixed']) {
    assert.equal(typeof stub[method], 'function', method)
  }
  for (const bad of ['delete', 'trash', 'untrash', 'reply', 'forward', 'markRead', 'markAsRead', 'markUnread', 'messageDelete', 'truncate', 'modify']) {
    assert.equal(stub[bad], undefined, bad)
  }
  for (const method of ['listNew', 'search', 'getThread', 'getMessage', 'getAttachment', 'listLabels', 'createLabel', 'file', 'createDraft', 'sendFixed']) {
    assert.equal(typeof createImapProvider({ label: 'x', user: STUB_USER }, { mailDir: '/tmp' })[method], 'function', `imap ${method}`)
  }
})

test('tool permissions: write tools wait for a host grant by default, run with a mail_action grant or Always allow, and Never blocks', async () => {
  const p = setup()
  try {
    const stub = makeStub()
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], provider: stub }), /Needs approval|off/i)
    assert.equal(stub.mutations.length, 0)
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], provider: stub, ownerApproved: true }), /Needs approval|off/i, 'no model-supplied approval flag runs the tool')
    const spec = mailApprovalSpec('mail_file', { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'] })
    const pending = readApprovals(p.root).pending.find((r) => r.type === 'mail_action' && r.payload_hash === payloadHash(spec.payload))
    const req = pending ?? requestApproval(p.root, { ...spec, ...spec.bindings }).request
    assert.equal(decideApproval(p.root, { id: req.id, decision: 'allow', by: 'owner' }).ok, true)
    const ok = await mailFile(p.root, { message_id: 'msg-acme-1', add_labels: ['HaxJobs/Applied'], provider: stub })
    assert.ok(ok.added.includes('Label_1'))
    assert.equal(stub.mutations.length, 1)
    const { setMailToolPermission } = await import('../lib/mail/tool-permissions.mjs')
    setMailToolPermission(p.root, { tool: 'mail_draft', value: 'always' })
    const draft = await mailDraft(p.root, { to: 'recruiter@example.test', subject: 'Hi', body: 'Hello', provider: stub })
    assert.equal(draft.draft.id, 'draft-1')
    assert.equal(stub.mutations.length, 2)
    setMailToolPermission(p.root, { tool: 'mail_file', value: 'never' })
    await assert.rejects(() => mailFile(p.root, { message_id: 'msg-acme-1', remove_labels: ['Label_1'], provider: stub }), /Never/)
    assert.equal(stub.mutations.length, 2)
    setMailToolPermission(p.root, { tool: 'mail_search', value: 'never' })
    const callsBefore = stub.calls.length
    await assert.rejects(() => mailSearch(p.root, { q: 'Acme', provider: stub }), /Never/)
    assert.equal(stub.calls.length, callsBefore, 'no provider call was made for a Never read')
  } finally { p.done() }
})

test('tool permissions: mail_live waits for its own permission, and its internal match log still runs when mail_apply is Needs approval', async () => {
  const p = setup({ permissions: { mail_live: 'never' } })
  try {
    const stub = makeStub()
    await assert.rejects(() => mailLive(p.root, { model: 'deepseek-flash', provider: stub }), /Never/)
    assert.equal(stub.calls.length, 0)
    const { setMailToolPermission } = await import('../lib/mail/tool-permissions.mjs')
    setMailToolPermission(p.root, { tool: 'mail_live', value: 'always' })
    setMailToolPermission(p.root, { tool: 'mail_apply', value: 'ask' })
    const out = await mailLive(p.root, { model: 'deepseek-flash', provider: stub })
    assert.equal(out.stopped, null)
    assert.ok(Array.isArray(out.written))
    assert.throws(() => mailApply(p.root, 'some-file.json', {}), /Needs approval|off|no proposals file/)
  } finally { p.done() }
})

// Owner, 23 Dec 2026 ("Fix the email tool"): a search returns a thread's id and its Gmail link. The link holds the same id
// as a plain number, Hax sent that number and Gmail refused it. Either form must reach Gmail as the id it accepts.
const HEX = '1a2311c0d86cb3f1', NUMBER = '1883368589133394929'

test('gmailId: the number from a Gmail link becomes the id Gmail accepts, and every other id is left as it is', () => {
  const { gmailId, gmailViewUrl } = providerModule
  assert.equal(gmailId(NUMBER), HEX)
  assert.equal(gmailId(`thread-f:${NUMBER}`), HEX)
  assert.equal(gmailId(`msg-f:${NUMBER}`), HEX)
  assert.equal(gmailId(gmailViewUrl(HEX).match(/thread-f:(\d+)/)[1]), HEX, 'the two are each other\'s reverse')
  for (const id of [HEX, '1234567890123456', 'm1', 't-acme-ai-engineer', 'msg-a:r123', '99999999999999999999']) assert.equal(gmailId(id), id)
})

test('every mail tool that takes a Gmail id sends Gmail the form it accepts, whichever one it was given', async () => {
  const p = setup({ switches: { filing: 'on', drafts: 'on' } })
  try {
    const seen = []
    const mail = {
      name: 'fake',
      getThread: async (id) => { seen.push(id); return { id, messages: [] } },
      getMessage: async (id) => { seen.push(id); return { id, from: {} } },
      getAttachment: async ({ message_id }) => { seen.push(message_id); return { attachment_id: 'a', filename: 'a.txt', data_base64url: 'aGk' } },
      listLabels: async () => [{ id: 'INBOX', name: 'INBOX', type: 'system' }],
      file: async (t) => { seen.push(t.thread_id ?? t.message_id); return {} },
      createDraft: async (d) => { seen.push(d.thread_id, d.reply_to_message_id); return { id: 'd' } },
    }
    await mailThread(p.root, { thread_id: NUMBER, provider: mail })
    await mailMessage(p.root, { message_id: NUMBER, provider: mail })
    const got = await mailAttachment(p.root, { message_id: NUMBER, filename: 'a.txt', provider: mail })
    await mailFile(p.root, { thread_id: NUMBER, archive: true, provider: mail })
    await mailFile(p.root, { message_id: NUMBER, archive: true, provider: mail })
    await mailDraft(p.root, { thread_id: NUMBER, reply_to_message_id: NUMBER, body: 'Hello.', provider: mail })
    assert.deepEqual(seen, Array(7).fill(HEX))
    assert.ok(JSON.stringify(got).includes(HEX), 'the attachment is filed under the one id')
  } finally { p.done() }
})
