// Plan 059 slice 3D: one-off job and pack cards through the artifact tool, and the draft actions through the artifacts
// route. Made-up person, temporary folder and stub mailbox only; nothing is sent anywhere.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { createStubProvider } from '../../../../hj/lib/mail/providers/stub.mjs'
import { mailCompose, mailboxFor } from '../../../../hj/lib/mail/compose.mjs'
import { sendCard } from '../../../../hj/lib/outbox.mjs'
import { readApprovals } from '../../../../hj/lib/approvals.mjs'
import { readArtifactStore } from '../../../../hj/lib/artifacts.mjs'
import { artifactTool, makeArtifactsRoute, ROUTE } from '../hj-artifacts/index.js'

const NOW = new Date('2027-01-02T12:00:00Z')
const APP = '2027-01-01-acme-warehouse'
const ACCOUNT = { label: 'apply', user: 'ada@example.test', provider: 'stub' }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const r = mkdtempSync(join(tmpdir(), 'hj-oneoff-')); made.push(r)
  writePerson(r)
  return r
}

function seedTimeline(r) {
  const events = [
    { ts: '2027-01-01T09:00:00Z', event: 'role/scored', app_id: APP, campaign_id: 'c1', company: 'Acme', role: 'Warehouse assistant' },
    { ts: '2027-01-01T10:00:00Z', event: 'contact/found', app_id: 'contact-1', campaign_id: 'c1', contact_id: 'contact-1', found_via: 'owner', kind: 'other', reason: 'test' },
  ]
  writeFileSync(join(r, 'campaign', 'timeline.jsonl'), events.map((e) => JSON.stringify(e)).join('\n') + '\n')
}

function draftPerson() {
  const r = root()
  mkdirSync(join(r, 'campaign', 'mail'), { recursive: true })
  writeFileSync(join(r, 'campaign', 'mail', 'accounts.json'), JSON.stringify([ACCOUNT]))
  const mail = createStubProvider(ACCOUNT)
  return {
    root: r, mail,
    mailbox: mailboxFor(r, { provider: mail }),
    write: (args) => mailCompose(r, { provider: mail, now: NOW, ...args }),
  }
}

function call(route, { method = 'GET', body = null, headers = null, url = ROUTE } = {}) {
  return new Promise((resolve, reject) => {
    const req = body === null ? { method, headers: headers ?? { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }, url } : Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))])
    if (body !== null) {
      req.method = method
      req.url = url
      req.headers = headers ?? { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
    }
    const res = {
      statusCode: 0, headers: {},
      setHeader(k, v) { this.headers[k.toLowerCase()] = v },
      end(text) {
        try { resolve({ status: this.statusCode, headers: this.headers, body: text ? JSON.parse(text) : null }) } catch (error) { reject(error) }
      },
    }
    route(req, res).catch(reject)
  })
}

test('one-off job and pack cards: real role and pack only, stored for the turn with session and call, duplicate refused for two minutes', async () => {
  const r = root()
  seedTimeline(r)
  let now = NOW
  const tool = artifactTool({ root: r, now: () => now })
  const exec = { agent: { session: { header: { id: 'session-1' } } }, callId: 'call-1' }

  const job = await tool.execute({ kind: 'job', id: APP, reason: 'offer' }, exec)
  assert.equal(job.ok, true)
  assert.equal(job.id, `job:${APP}`)
  assert.equal(job.kind, 'job')
  assert.equal(job.active, true)
  assert.deepEqual(job.links, [{ kind: 'job', id: APP }])
  assert.match(job.message, /card is with this turn/)
  let records = readArtifactStore(r).records
  assert.equal(records.length, 1)
  let rec = records[0]
  assert.deepEqual(
    { kind: rec.kind, mode: rec.mode, owner: rec.owner, state: rec.state, active: rec.active, session_id: rec.session_id, call_id: rec.call_id, trigger: rec.trigger, title: rec.title },
    { kind: 'job', mode: 'turn', owner: 'app', state: 'open', active: true, session_id: 'session-1', call_id: 'call-1', trigger: 'offer', title: 'Warehouse assistant at Acme' },
  )
  assert.deepEqual(rec.ref, { type: 'job', id: APP })
  assert.deepEqual(rec.links, [{ kind: 'job', id: APP }])
  assert.deepEqual(rec.snapshot, { app_id: APP })
  assert.equal(rec.blocking, 'none')
  assert.equal(rec.version, 1)

  now = new Date(NOW.getTime() + 60_000)
  const duplicate = await tool.execute({ kind: 'job', id: APP, reason: 'offer' }, exec)
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.code, 'duplicate')
  assert.match(tool.output.render({}, duplicate)[0].text, /^No card was shown:/)
  assert.equal(readArtifactStore(r).records.length, 1, 'the repeat writes nothing')

  const otherExec = { agent: { session: { header: { id: 'session-2' } } }, callId: 'call-2' }
  const otherSession = await tool.execute({ kind: 'job', id: APP, reason: 'asked' }, otherExec)
  assert.equal(otherSession.ok, true)
  assert.equal(otherSession.id, job.id)
  assert.equal(otherSession.version, 2)
  rec = readArtifactStore(r).records[0]
  assert.equal(rec.session_id, 'session-2')
  assert.equal(rec.call_id, 'call-2')
  assert.equal(rec.trigger, 'asked')

  now = new Date(NOW.getTime() + 3 * 60_000)
  const later = await tool.execute({ kind: 'job', id: APP, reason: 'asked' }, otherExec)
  assert.equal(later.ok, true, 'after two minutes the same card may be shown again')
  assert.equal(later.version, 3)

  const missing = await tool.execute({ kind: 'job', id: '2027-01-01-nobody', reason: 'offer' }, exec)
  assert.equal(missing.ok, false)
  assert.equal(missing.code, 'missing')
  assert.equal((await tool.execute({ kind: 'job', id: 'contact-1', reason: 'offer' }, exec)).code, 'missing', 'a contact is not a role')
  assert.equal((await tool.execute({ kind: 'job', id: '  ', reason: 'offer' }, exec)).code, 'shape')

  const noPack = await tool.execute({ kind: 'pack', id: APP, reason: 'result' }, exec)
  assert.equal(noPack.ok, false)
  assert.equal(noPack.code, 'missing')
  assert.match(noPack.reason, /pack/)
  mkdirSync(join(r, 'campaign', 'applications', APP), { recursive: true })
  const pack = await tool.execute({ kind: 'pack', id: APP, reason: 'result' }, exec)
  assert.equal(pack.ok, true)
  assert.equal(pack.id, `pack:${APP}`)
  assert.equal(pack.kind, 'pack')
  assert.deepEqual(pack.links, [{ kind: 'job', id: APP }])
  records = readArtifactStore(r).records
  assert.equal(records.length, 2)
  const packRec = records.find((x) => x.kind === 'pack')
  assert.deepEqual({ mode: packRec.mode, session_id: packRec.session_id, call_id: packRec.call_id, snapshot: packRec.snapshot }, { mode: 'turn', session_id: 'session-1', call_id: 'call-1', snapshot: { app_id: APP } })

  assert.equal((await tool.execute({ kind: 'job', id: APP, reason: 'offer', extra: 1 }, exec)).code, 'shape')
  assert.equal((await tool.execute({ kind: 'approval', id: 'apr_x', reason: 'decision' }, exec)).code, 'host-only')
  assert.equal((await tool.execute({ kind: 'send', id: APP, reason: 'offer' }, exec)).code, 'host-only')

  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => now })
  const got = await call(route)
  assert.equal(got.status, 200)
  const oneOffs = got.body.artifacts.filter((a) => a.kind === 'job' || a.kind === 'pack')
  assert.equal(oneOffs.length, 2, 'one-off records are readable for the turn and never approval artifacts')
  assert.ok(oneOffs.every((a) => a.mode === 'turn'))
  const notDraft = await call(route, { method: 'POST', body: { action: 'restore_version', id: job.id, version: 1 } })
  assert.equal(notDraft.status, 400)
  assert.equal(notDraft.body.code, 'not-draft')
})

test('draft artifact tool: updates trigger metadata for a real draft by id, refuses missing drafts and unknown fields, and withdraw closes it like cancel', async () => {
  const p = draftPerson()
  const out = await p.write({ to: 'dana@example.test', subject: 'Thursday', body: 'Hello.' })
  const tool = artifactTool({ root: p.root, now: () => NOW })
  const asked = await tool.execute({ kind: 'draft', id: out.draft, reason: 'asked' }, { agent: { session: { header: { id: 's1' } } }, callId: 'c1' })
  assert.equal(asked.ok, true)
  assert.equal(asked.kind, 'draft')
  assert.equal(asked.id, out.draft)
  assert.equal(asked.version, 1, 'metadata updates do not add a content version')
  assert.equal(readArtifactStore(p.root).records[0].trigger, 'asked')
  assert.equal(readArtifactStore(p.root).records[0].version, 1)
  assert.equal((await tool.execute({ kind: 'draft', id: out.draft, reason: 'asked' })).code, 'duplicate')
  const result = await tool.execute({ kind: 'draft', id: out.draft, reason: 'result' })
  assert.equal(result.ok, true)
  assert.equal(readArtifactStore(p.root).records[0].trigger, 'result')
  assert.equal((await tool.execute({ kind: 'draft', id: out.draft, reason: 'offer', payload: {} })).code, 'shape')
  assert.equal((await tool.execute({ kind: 'draft', id: 'draft:000000000000', reason: 'offer' })).code, 'missing')

  const withdrawn = await tool.execute({ action: 'withdraw', kind: 'draft', id: out.draft })
  assert.equal(withdrawn.ok, true)
  assert.equal(withdrawn.state, 'withdrawn')
  assert.equal(withdrawn.trace.text, 'Hax withdrew the draft email.')
  const request = readApprovals(p.root, { now: NOW }).requests.find((r) => r.id === out.card)
  assert.equal(request.state, 'declined')
  assert.equal(request.declined_by, 'hax')
  assert.equal(request.declined_reason, 'Hax withdrew the draft')
})

test('artifacts route: cancel and restore a draft through real host requests, restore_version copies an older snapshot, and a sent draft cannot be cancelled or restored', async () => {
  const p = draftPerson()
  const out = await p.write({ to: 'dana@example.test', subject: 'One', body: 'One.' })
  const edit = await p.write({ draft_id: out.draft, body: 'Two.' })
  const route = makeArtifactsRoute({ port: 3199, root: p.root, now: () => NOW })

  let got = await call(route)
  assert.equal(got.status, 200)
  let draft = got.body.artifacts.find((a) => a.kind === 'draft')
  assert.equal(draft.active, true)
  assert.equal(draft.state, 'open')
  assert.equal(draft.approval.id, edit.card)
  assert.equal(draft.compose, true)
  assert.equal(draft.payload.body, 'Two.')
  assert.equal(draft.versions.length, 2)
  assert.equal(got.body.artifacts.filter((a) => a.kind === 'approval').length, 0, 'the pending send is attached to the draft only')
  assert.equal(got.body.traces.length, 0)

  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel', id: out.draft } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.action, 'cancel')
  assert.equal(cancelled.body.result.state, 'cancelled')
  assert.equal(cancelled.body.result.active, false)
  assert.equal(cancelled.body.traces.at(-1).text, 'You put aside the draft email.')
  draft = cancelled.body.artifacts.find((a) => a.kind === 'draft')
  assert.equal(draft.state, 'cancelled')
  assert.equal(draft.active, false)
  assert.equal(draft.approval.state, 'declined')
  const closed = readApprovals(p.root, { now: NOW }).requests.find((r) => r.id === edit.card)
  assert.equal(closed.declined_by, 'person')
  assert.equal(closed.declined_reason, 'Draft put aside')

  const restored = await call(route, { method: 'POST', body: { action: 'restore', id: out.draft } })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.result.version, 3)
  assert.equal(restored.body.result.active, true)
  draft = restored.body.artifacts.find((a) => a.kind === 'draft')
  assert.equal(draft.active, true)
  assert.equal(draft.state, 'open')
  assert.notEqual(draft.approval.id, edit.card, 'a fresh pending request is made')
  const current = draft.approval.id

  const older = await call(route, { method: 'POST', body: { action: 'restore_version', id: out.draft, version: 1 } })
  assert.equal(older.status, 200)
  assert.equal(older.body.action, 'restore_version')
  assert.equal(older.body.result.version, 4)
  assert.equal(older.body.result.restored_from, 1)
  assert.equal(older.body.result.state, 'open')
  assert.equal(older.body.result.title, 'Email to dana@example.test: One')
  draft = older.body.artifacts.find((a) => a.kind === 'draft')
  assert.equal(draft.version, 4)
  assert.equal(draft.payload.body, 'One.')
  assert.equal(draft.approval.id, older.body.result.request_id)
  assert.notEqual(draft.approval.id, current)
  assert.equal(draft.versions.at(-1).summary, 'Draft email restored to version 1')
  assert.equal(draft.versions.at(-1).snapshot.payload.body, 'One.')
  const declined = readApprovals(p.root, { now: NOW }).requests.find((r) => r.id === current)
  assert.equal(declined.declined_reason, 'Restored an older version')
  assert.equal(older.body.traces.at(-1).text, 'The draft email is back in the conversation.')
  assert.ok(Array.isArray(older.body.artifacts) && Array.isArray(older.body.traces))

  const noVersion = await call(route, { method: 'POST', body: { action: 'restore_version', id: out.draft, version: 99 } })
  assert.equal(noVersion.status, 404)
  assert.equal(noVersion.body.code, 'missing-version')
  const badVersion = await call(route, { method: 'POST', body: { action: 'restore_version', id: out.draft, version: 0 } })
  assert.equal(badVersion.status, 400)
  assert.equal(badVersion.body.code, 'shape')

  await sendCard(p.root, { id: draft.approval.id, mailbox: p.mailbox, now: NOW })
  const sentCancel = await call(route, { method: 'POST', body: { action: 'cancel', id: out.draft } })
  assert.equal(sentCancel.status, 409)
  assert.match(sentCancel.body.error, /already been sent/)
  const sentRestore = await call(route, { method: 'POST', body: { action: 'restore', id: out.draft } })
  assert.equal(sentRestore.status, 409)
  assert.equal(sentRestore.body.code, 'not-restorable')
  const after = await call(route)
  draft = after.body.artifacts.find((a) => a.kind === 'draft')
  assert.equal(draft.state, 'sent')
  assert.equal(draft.active, false)
  assert.equal(draft.approval.state, 'spent')
})
