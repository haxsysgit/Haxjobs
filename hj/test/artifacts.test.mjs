// Plan 059 slice 3: the artifact record, its versions, the trigger gate and the per-person store. Tests use made-up
// people, temporary folders and a real strategy file; no model runs, no live search and no real data.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { addStrategy, agreeStrategy, endStrategy, updateStrategy } from '../lib/strategy.mjs'
import {
  ACTIONS, KINDS, STORE_SCHEMA, TRIGGERS, artifactDir, artifactId, artifactState, artifactStorePath,
  cancelArtifact, emptyArtifactStore, gateArtifact, parseArtifactRequest, presentArtifact, readArtifactStore,
  resolveArtifact, restoreArtifact, withdrawArtifact,
} from '../lib/artifacts.mjs'

const NOW = new Date('2027-01-02T12:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const root = () => { const r = mkdtempSync(join(tmpdir(), 'hj-artifacts-')); made.push(r); writePerson(r); return r }

function plan(id = 'test-plan', over = {}) {
  return {
    id,
    title: 'Try local agencies',
    goal: 'Find a local warehouse role.',
    tracks: ['Test work'],
    why: { kind: 'trial', says: 'Try local agencies first.', confidence: 'medium', sources: [], seen: [] },
    fit: { relies_on: ['preference/location: London'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'choose', label: 'Say which agencies to try', actor: 'person', starts: { on: 'agreed' }, sends: false, depends_on: [], done: { says: 'Chosen', proof: { by: 'person' } } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-20', change_if: [], stop_if: [] },
    ...over,
  }
}

function seedRecords(r, ...records) {
  mkdirSync(artifactDir(r), { recursive: true })
  writeFileSync(artifactStorePath(r), JSON.stringify({ schema: STORE_SCHEMA, records, traces: [] }, null, 2) + '\n')
}

function draftRecord(over = {}) {
  const at = NOW.toISOString()
  return {
    schema: 'haxjobs.artifact/1', id: 'draft:reply-1', kind: 'draft', mode: 'persistent', owner: 'app',
    ref: { type: 'draft', id: 'reply-1' }, state: 'active', version: 2, active: true, blocking: 'none',
    cancellable: true, restorable: true, trigger: 'result', title: 'Draft email', links: [],
    fingerprint: 'draft-fingerprint', snapshot: { subject: 'Hello' },
    created_at: at, updated_at: at,
    versions: [{ version: 1, at, by: 'hax', trigger: 'offer', summary: 'Draft shown', snapshot: { subject: 'Hi' }, fingerprint: 'old' },
      { version: 2, at, by: 'hax', trigger: 'result', summary: 'Draft updated', snapshot: { subject: 'Hello' }, fingerprint: 'draft-fingerprint' }],
    audit: [{ at, by: 'hax', action: 'updated', summary: 'Draft updated', version: 2, trigger: 'result' }],
    ...over,
  }
}

function approvalRecord(over = {}) {
  const at = NOW.toISOString()
  return {
    schema: 'haxjobs.artifact/1', id: 'approval:approval-1', kind: 'approval', mode: 'persistent', owner: 'host',
    ref: { type: 'approval', id: 'approval-1' }, state: 'active', version: 1, active: true, blocking: 'action',
    cancellable: false, restorable: false, trigger: 'decision', title: 'Allow this action?', links: [],
    fingerprint: 'approval-fingerprint', snapshot: {},
    created_at: at, updated_at: at,
    versions: [{ version: 1, at, by: 'host', trigger: 'decision', summary: 'Approval shown', snapshot: {}, fingerprint: 'approval-fingerprint' }],
    audit: [{ at, by: 'host', action: 'created', summary: 'Approval shown', version: 1 }],
    ...over,
  }
}

test('artifact contract: kinds carry their mode, owner, blocking, cancellation and triggers', () => {
  assert.deepEqual([...TRIGGERS], ['asked', 'decision', 'result', 'offer'])
  assert.deepEqual([...ACTIONS], ['present', 'withdraw'])
  assert.equal(KINDS.plan.mode, 'persistent')
  assert.equal(KINDS.plan.blocking, 'plan')
  assert.equal(KINDS.plan.cancellable, false)
  assert.equal(KINDS.approval.owner, 'host')
  assert.equal(KINDS.approval.cancellable, false)
  assert.equal(KINDS.question.mode, 'turn')
  assert.equal(KINDS.draft.cancellable, true)
  assert.equal(KINDS.draft.restorable, true)
  assert.equal(artifactId('plan', { type: 'plan', id: 'test-plan' }), 'plan:test-plan')
  assert.equal(artifactId('live', { type: 'run', id: 'run-1' }), 'live:run:run-1')
  assert.throws(() => artifactId('plan', ''), /kind and a real id/)
})

test('request shape: a bad reason, kind, id or a Hax-authored approval or send is refused before anything is read', () => {
  assert.equal(parseArtifactRequest({ kind: 'plan', id: 'test-plan', reason: 'because' }).code, 'reason')
  assert.equal(parseArtifactRequest({ kind: 'plan', id: 'test-plan' }).code, 'reason')
  assert.equal(parseArtifactRequest({ kind: 'plan', reason: 'result' }).code, 'shape')
  assert.equal(parseArtifactRequest({ kind: 'robot', id: 'x', reason: 'result' }).code, 'kind')
  assert.equal(parseArtifactRequest({ kind: 'send', id: 'x', reason: 'result' }).code, 'host-only')
  assert.equal(parseArtifactRequest({ kind: 'plan', id: 'test-plan', reason: 'result', send: true }).code, 'host-only')
  assert.equal(parseArtifactRequest({ kind: 'plan', id: 'test-plan', reason: 'result', approve: true }).code, 'host-only')
  assert.equal(parseArtifactRequest({ kind: 'plan', id: 'test-plan', reason: 'decision', action: 'approve' }).code, 'shape')
  const ok = parseArtifactRequest({ kind: 'plan', id: 'test-plan', reason: 'result' })
  assert.equal(ok.ok, true)
  assert.equal(ok.action, 'present')
})

test('the trigger gate refuses a fake reference, a missing decision, a non-offer and an unchanged duplicate', () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const fake = presentArtifact(r, { kind: 'plan', id: 'no-such-plan', reason: 'result' }, { now: NOW })
  assert.equal(fake.ok, false)
  assert.equal(fake.code, 'missing')
  assert.equal(existsSync(artifactStorePath(r)), false, 'a refusal writes nothing')

  const approval = presentArtifact(r, { kind: 'approval', id: 'approval-1', reason: 'decision' }, { now: NOW })
  assert.equal(approval.ok, false)
  assert.equal(approval.code, 'host-only')
  assert.match(approval.reason, /host-owned/)
  assert.equal(existsSync(artifactStorePath(r)), false, 'a Hax-authored approval writes nothing')

  const notDue = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'decision' }, { now: NOW })
  assert.equal(notDue.ok, false)
  assert.equal(notDue.code, 'not-due')

  const shown = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  assert.equal(shown.ok, true)
  assert.equal(shown.outcome, 'create')
  assert.equal(shown.id, 'plan:test-plan')
  assert.equal(shown.version, 1)

  const duplicate = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.code, 'duplicate')
  const store = readArtifactStore(r)
  assert.equal(store.records.length, 1)
  assert.equal(store.records[0].versions.length, 1)

  agreeStrategy(r, 'test-plan', { now: NOW, by: 'person', words: 'Yes please.' })
  const notOffer = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  assert.equal(notOffer.ok, false)
  assert.equal(notOffer.code, 'not-offer')
})

test('one plan is one artifact: an edit updates it in place and appends an append-only version', () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const first = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  assert.equal(first.ok, true)
  updateStrategy(r, 'test-plan', { title: 'Try local agencies this week' }, { now: new Date('2027-01-02T13:00:00Z'), by: 'hax', model: 'test' })
  const second = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'result' }, { now: new Date('2027-01-02T13:00:00Z') })
  assert.equal(second.ok, true)
  assert.equal(second.outcome, 'update')
  assert.equal(second.id, first.id, 'the same artifact id')
  assert.equal(second.version, 2)
  assert.equal(second.updated, true)
  const store = readArtifactStore(r)
  assert.equal(store.records.length, 1)
  const record = store.records[0]
  assert.equal(record.id, 'plan:test-plan')
  assert.equal(record.title, 'Try local agencies this week')
  assert.equal(record.versions.length, 2)
  assert.equal(record.versions[0].snapshot.title, 'Try local agencies')
  assert.equal(record.versions[1].snapshot.title, 'Try local agencies this week')
  assert.equal(record.versions[0].version, 1)
  assert.equal(record.versions[1].version, 2)
  assert.equal(record.snapshot.title, 'Try local agencies this week')
  assert.equal(record.audit.at(-1).action, 'updated')
  assert.equal(record.audit.at(-1).by, 'hax')
})

test('a look back or a waiting change is a real decision, and an ended plan is hidden from the shelf', () => {
  const r = root()
  addStrategy(r, plan('review-plan', { review: { on: '2027-01-01', change_if: [], stop_if: [] } }), { now: NOW, by: 'hax', model: 'test' })
  agreeStrategy(r, 'review-plan', { now: NOW, by: 'person', words: 'Yes please.' })
  const later = new Date('2027-01-03T12:00:00Z')
  const resolved = resolveArtifact(r, 'plan', 'review-plan', { now: later })
  assert.equal(resolved.ok, true)
  assert.equal(resolved.decisionDue, true)
  const shown = presentArtifact(r, { kind: 'plan', id: 'review-plan', reason: 'decision' }, { now: later })
  assert.equal(shown.ok, true)
  endStrategy(r, 'review-plan', { now: later, by: 'person', why: 'The person stopped it.' })
  const state = artifactState(r, { now: later })
  assert.equal(state.artifacts.length, 1)
  assert.equal(state.artifacts[0].active, false, 'an ended plan leaves the shelf')
  assert.equal(state.artifacts[0].audit.length, 1, 'the history stays')
})

test('the store is per person and lives under that person\'s folder, with no shared records', () => {
  const a = root()
  const b = root()
  addStrategy(a, plan(), { now: NOW, by: 'hax', model: 'test' })
  assert.equal(presentArtifact(a, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW }).ok, true)
  assert.match(artifactStorePath(a), /artifacts[\\/]artifacts\.json$/)
  assert.ok(artifactDir(a).startsWith(a))
  assert.equal(readArtifactStore(b).records.length, 0)
  assert.equal(readArtifactStore(a).records.length, 1)
  assert.ok(!readFileSync(artifactStorePath(a), 'utf8').includes(b))
})

test('a corrupt store is refused, not silently reset', () => {
  const r = root()
  seedRecords(r, draftRecord())
  writeFileSync(artifactStorePath(r), '{ not json')
  assert.throws(() => readArtifactStore(r), /not valid JSON/)
  assert.equal(artifactState(r).ok, false)
})

test('cancel and restore work only for non-binding items; restoring makes a new version; plans and approvals never cancel', () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const planShown = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  seedRecords(r, readArtifactStore(r).records[0], approvalRecord())
  const planCancel = cancelArtifact(r, planShown.id, { now: NOW, by: 'person' })
  assert.equal(planCancel.ok, false)
  assert.equal(planCancel.code, 'not-cancellable')
  assert.match(planCancel.reason, /plan cannot be cancelled/)

  const approval = cancelArtifact(r, 'approval:approval-1', { now: NOW, by: 'person' })
  assert.equal(approval.ok, false)
  assert.equal(approval.code, 'not-cancellable')
  assert.match(approval.reason, /Approvals are host-owned/)

  seedRecords(r, readArtifactStore(r).records[0], readArtifactStore(r).records[1], draftRecord())
  const cancelled = cancelArtifact(r, 'draft:reply-1', { now: NOW, by: 'person' })
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.active, false)
  assert.equal(cancelled.state, 'cancelled')
  assert.equal(cancelled.trace.action, 'cancelled')
  assert.equal(cancelled.trace.by, 'person')
  let store = readArtifactStore(r)
  const draftAfterCancel = store.records.find((x) => x.id === 'draft:reply-1')
  assert.equal(draftAfterCancel.active, false)
  assert.equal(draftAfterCancel.versions.length, 2)
  assert.equal(store.traces.at(-1).text, 'You put aside the draft email.')

  const restored = restoreArtifact(r, 'draft:reply-1', { now: NOW, by: 'person' })
  assert.equal(restored.ok, true)
  assert.equal(restored.active, true)
  assert.equal(restored.version, 3)
  store = readArtifactStore(r)
  const draftAfterRestore = store.records.find((x) => x.id === 'draft:reply-1')
  assert.equal(draftAfterRestore.state, 'active')
  assert.equal(draftAfterRestore.versions.length, 3)
  assert.equal(draftAfterRestore.versions.at(-1).version, 3)
  assert.equal(draftAfterRestore.versions.at(-1).summary, 'Draft email restored')
  assert.equal(draftAfterRestore.versions[0].snapshot.subject, 'Hi', 'the past version is unchanged')
  assert.equal(store.traces.at(-1).text, 'The draft email is back on the shelf.')

  const again = restoreArtifact(r, 'draft:reply-1', { now: NOW, by: 'person' })
  assert.equal(again.ok, false)
  assert.equal(again.code, 'active')
})

test('Hax may withdraw only its own non-binding item; a plan, an approval or an empty id is refused', () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const shown = presentArtifact(r, { kind: 'plan', id: 'test-plan', reason: 'offer' }, { now: NOW })
  seedRecords(r, readArtifactStore(r).records[0], approvalRecord())
  const planWithdraw = withdrawArtifact(r, { kind: 'plan', id: 'test-plan' }, { now: NOW, by: 'hax' })
  assert.equal(planWithdraw.ok, false)
  assert.equal(planWithdraw.code, 'not-cancellable')
  const approvalWithdraw = withdrawArtifact(r, { kind: 'approval', id: 'approval-1' }, { now: NOW, by: 'hax' })
  assert.equal(approvalWithdraw.ok, false)
  assert.equal(approvalWithdraw.code, 'not-cancellable')
  assert.equal(withdrawArtifact(r, { kind: 'draft' }, { now: NOW, by: 'hax' }).code, 'shape')
  assert.equal(readArtifactStore(r).records.find((x) => x.id === shown.id).active, true)

  seedRecords(r, ...readArtifactStore(r).records, draftRecord())
  const withdrawn = withdrawArtifact(r, { kind: 'draft', id: 'reply-1' }, { now: NOW, by: 'hax' })
  assert.equal(withdrawn.ok, true)
  assert.equal(withdrawn.state, 'withdrawn')
  assert.equal(readArtifactStore(r).traces.at(-1).text, 'Hax withdrew the draft email.')
})

test('the gate itself refuses no outcome and an ended domain object', () => {
  const request = { kind: 'plan', id: 'test-plan', reason: 'result' }
  const noOutcome = gateArtifact({ request, domain: { ok: true, live: true, hasOutcome: false, fingerprint: 'a' }, now: NOW })
  assert.equal(noOutcome.code, 'no-outcome')
  const ended = gateArtifact({ request, domain: { ok: false, code: 'ended', reason: 'That plan has ended.' }, now: NOW })
  assert.equal(ended.code, 'ended')
  const host = gateArtifact({ request: { kind: 'approval', id: 'x', reason: 'decision' }, domain: { ok: true, live: true, state: 'pending', fingerprint: 'a' }, now: NOW })
  assert.equal(host.code, 'host-only')
})

test('empty store: no file until the first accepted artifact', () => {
  const r = root()
  assert.deepEqual(readArtifactStore(r), emptyArtifactStore())
  assert.equal(existsSync(artifactStorePath(r)), false)
  assert.deepEqual(artifactState(r).artifacts, [])
})
