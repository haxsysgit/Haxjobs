// Plan 059 slice 3: the artifact record, its versions, the trigger gate and the per-person store. Tests use made-up
// people, temporary folders and a real strategy file; no model runs, no live search and no real data.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from './helpers.mjs'
import { addStrategy, agreeStrategy, endStrategy, updateStrategy } from '../lib/strategy.mjs'
import { decideApproval, payloadHash, readApprovals, requestApproval } from '../lib/approvals.mjs'
import {
  ACTIONS, APPROVAL_TYPE_LABELS, ASK_LIMITS, KINDS, QUESTION_STATES, STORE_SCHEMA, TRIGGERS, answerQuestion,
  artifactDir, artifactId, artifactState, artifactStorePath, cancelArtifact, cancelQuestion, createQuestionRecord,
  emptyArtifactStore, gateArtifact, parseArtifactRequest, parseAskRequest, presentArtifact, questionRecordState,
  questionResult, readArtifactStore, resolveArtifact, restoreArtifact, skipQuestion, withdrawArtifact,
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
  const payload = {
    channel: 'email', account: 'apply', from: 'ada@example.test', to: ['dana@example.test'], cc: [], subject: 'Hello', body: 'Hi Dana',
    reply_to_message_id: null, replying: null, why: null, app_id: null, files: [],
  }
  const older = { ...payload, subject: 'Hi', body: 'Hi.' }
  return {
    schema: 'haxjobs.artifact/1', id: 'draft:reply-1', kind: 'draft', mode: 'persistent', owner: 'app',
    ref: { type: 'draft', id: 'reply-1' }, state: 'open', version: 2, active: true, blocking: 'none',
    cancellable: true, restorable: true, trigger: 'offer', title: 'Email to dana@example.test: Hello', links: [],
    fingerprint: payloadHash(payload), request_id: null, snapshot: { payload },
    created_at: at, updated_at: at,
    versions: [{ version: 1, at, by: 'hax', summary: 'Draft email written', snapshot: { payload: older } },
      { version: 2, at, by: 'hax', summary: 'Changed subject and wording', snapshot: { payload } }],
    audit: [{ at, by: 'hax', action: 'created', summary: 'Draft email written', version: 1 },
      { at, by: 'hax', action: 'updated', summary: 'Changed subject and wording', version: 2 }],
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
  assert.equal(draftAfterRestore.state, 'open')
  assert.equal(draftAfterRestore.versions.length, 3)
  assert.equal(draftAfterRestore.versions.at(-1).version, 3)
  assert.equal(draftAfterRestore.versions.at(-1).summary, 'Draft email restored')
  assert.equal(draftAfterRestore.versions[0].snapshot.payload.subject, 'Hi', 'the past version is unchanged')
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

function askTwo() {
  return {
    questions: [
      { id: 'when', question: 'When can you start?', options: [{ label: 'Next week' }, { label: 'Next month' }] },
      { id: 'days', question: 'Which days suit you?', options: [{ label: 'Mon to Fri' }, { label: 'Flexible' }] },
    ],
  }
}

function askOne() {
  return { question: 'When can you start?', options: [{ label: 'Next week', description: 'Straight away' }, { label: 'Next month' }] }
}

test('question contract: a question is a turn-bound app artifact, cancellable and not restorable, with four states', () => {
  assert.equal(KINDS.question.mode, 'turn')
  assert.equal(KINDS.question.owner, 'app')
  assert.equal(KINDS.question.blocking, 'turn')
  assert.equal(KINDS.question.cancellable, true)
  assert.equal(KINDS.question.restorable, false)
  assert.deepEqual([...QUESTION_STATES], ['open', 'answered', 'skipped', 'cancelled'])
  assert.equal(ASK_LIMITS.questions, 3)
  assert.equal(ASK_LIMITS.minOptions, 2)
  assert.equal(ASK_LIMITS.maxOptions, 8)
})

test('ask request shape: one to three questions with two to eight options, optional unique short ids', () => {
  const many = parseAskRequest({
    questions: [
      { id: 'when', question: '  When can you start?  ', options: [{ label: 'Next week', description: 'Straight away' }, { label: 'Next month' }] },
      { question: ' Which days suit you? ', options: [{ label: 'Mon to Fri' }, { label: 'Flexible' }] },
    ],
  })
  assert.equal(many.ok, true)
  assert.deepEqual(many.questions.map((q) => q.id), ['when', 'q2'])
  assert.equal(many.questions[0].question, 'When can you start?')
  assert.deepEqual(many.questions[0].options, [{ label: 'Next week', description: 'Straight away' }, { label: 'Next month' }])
  assert.equal(many.questions[1].question, 'Which days suit you?')
  assert.deepEqual(many.questions[1].options, [{ label: 'Mon to Fri' }, { label: 'Flexible' }])

  const single = parseAskRequest({ id: 'keen', question: 'Still interested?', options: [{ label: 'Yes' }, { label: 'No' }] })
  assert.equal(single.ok, true)
  assert.equal(single.questions.length, 1)
  assert.equal(single.questions[0].id, 'keen')

  const skipped = parseAskRequest({
    questions: [
      { question: 'First?', options: [{ label: 'A' }, { label: 'B' }] },
      { id: 'q1', question: 'Second?', options: [{ label: 'C' }, { label: 'D' }] },
    ],
  })
  assert.deepEqual(skipped.questions.map((q) => q.id), ['q2', 'q1'], 'a generated id never collides with a given one')

  const options = (count) => Array.from({ length: count }, (_, n) => ({ label: `Option ${n + 1}` }))
  const bad = [
    null, [], 'ask', {},
    { questions: [] },
    { questions: 'not a list' },
    { questions: [1, 2, 3, 4].map((n) => ({ question: `Q${n}?`, options: options(2) })) },
    { questions: [{ question: 'Q?', options: options(2) }], question: 'Q?', options: options(2) },
    { question: 'Q?', options: options(2), questions: [] },
    { questions: [{ question: '   ', options: options(2) }] },
    { questions: [{ question: 'Q?', options: options(1) }] },
    { questions: [{ question: 'Q?', options: options(9) }] },
    { questions: [{ question: 'Q?', options: [{ label: 'Yes' }, { label: 'yes' }] }] },
    { questions: [{ question: 'Q?', options: [{ label: 'A', desc: 'x' }, { label: 'B' }] }] },
    { questions: [{ question: 'Q?', options: [{ label: 'A', description: 4 }, { label: 'B' }] }] },
    { questions: [{ question: 'Q?', options: options(2), extra: true }] },
    { questions: [{ id: 'same', question: 'Q1?', options: options(2) }, { id: 'same', question: 'Q2?', options: options(2) }] },
    { questions: [{ id: 'bad id', question: 'Q?', options: options(2) }] },
    { questions: [{ question: 'Q?', options: options(2) }], id: 'top' },
    { question: 42, options: options(2) },
    { question: 'Q?', options: options(1) },
    { question: 'Q?', options: options(2), surprise: 1 },
    { question: 'x'.repeat(ASK_LIMITS.question + 1), options: options(2) },
    { question: 'Q?', options: [{ label: 'x'.repeat(ASK_LIMITS.label + 1) }, { label: 'B' }] },
    { question: 'Q?', options: [{ label: 'A', description: 'x'.repeat(ASK_LIMITS.description + 1) }, { label: 'B' }] },
  ]
  for (const input of bad) {
    const out = parseAskRequest(input)
    assert.equal(out.ok, false, `expected a refusal for ${JSON.stringify(input)}`)
    assert.equal(out.refused, true)
    assert.equal(out.code, 'shape')
    assert.ok(out.reason.length > 10)
    assert.match(out.message, /^No question was shown: /)
  }
})

test('question records: one open record per ask, real answers, history and audit, active only while open', () => {
  const r = root()
  const created = createQuestionRecord(r, askTwo(), { now: NOW, sessionId: 'session-1' })
  assert.equal(created.ok, true)
  assert.match(created.id, /^question:q_[0-9a-f]{12}$/)
  assert.deepEqual(created.questions.map((q) => q.id), ['when', 'days'])
  const store = readArtifactStore(r)
  assert.equal(store.records.length, 1, 'a question lives in artifacts.json, not a second store')
  const record = store.records[0]
  assert.equal(record.id, created.id)
  assert.equal(record.kind, 'question')
  assert.equal(record.mode, 'turn')
  assert.equal(record.owner, 'app')
  assert.equal(record.blocking, 'turn')
  assert.equal(record.cancellable, true)
  assert.equal(record.restorable, false)
  assert.equal(record.trigger, 'asked')
  assert.deepEqual(record.links, [], 'a question has no page link')
  assert.equal(record.state, 'open')
  assert.equal(record.active, true)
  assert.equal(record.session_id, 'session-1')
  assert.deepEqual(record.questions, [
    { id: 'when', question: 'When can you start?', options: [{ label: 'Next week' }, { label: 'Next month' }] },
    { id: 'days', question: 'Which days suit you?', options: [{ label: 'Mon to Fri' }, { label: 'Flexible' }] },
  ])
  assert.deepEqual(record.answers, {})
  assert.deepEqual(record.history, [])
  assert.equal(record.audit.length, 1)
  assert.equal(record.audit[0].action, 'created')
  assert.equal(record.audit[0].by, 'hax')
  assert.equal(record.created_at, NOW.toISOString())
  assert.equal(record.updated_at, NOW.toISOString())
  assert.equal(record.title, 'When can you start?')
  assert.equal(record.versions, undefined, 'questions have answer history, not versions')

  const answered = answerQuestion(r, created.id, { question_id: 'when', selected: ['Next week'], words: 'I can start on Monday.' }, { now: new Date('2027-01-02T12:01:00Z') })
  assert.equal(answered.ok, true)
  assert.equal(answered.state, 'open')
  assert.equal(answered.active, true)
  assert.equal(answered.resolved, false)
  assert.deepEqual(answered.question, { state: 'answered', selected: ['Next week'], words: 'I can start on Monday.', at: '2027-01-02T12:01:00.000Z' })
  let current = readArtifactStore(r).records[0]
  assert.equal(current.state, 'open')
  assert.equal(current.active, true)
  assert.deepEqual(Object.keys(current.answers), ['when'])
  assert.equal(current.history.length, 1)
  assert.equal(current.history[0].state, 'answered')
  assert.equal(current.history[0].question_id, 'when')
  assert.equal(current.audit.length, 2)
  assert.equal(current.audit[1].action, 'answered')
  assert.equal(questionRecordState(current), 'open')

  const second = skipQuestion(r, created.id, { question_id: 'days' }, { now: new Date('2027-01-02T12:02:00Z') })
  assert.equal(second.ok, true)
  assert.equal(second.state, 'answered')
  assert.equal(second.active, false)
  assert.equal(second.resolved, true)
  assert.deepEqual(second.answers, [
    { id: 'when', state: 'answered', selected: ['Next week'], words: 'I can start on Monday.' },
    { id: 'days', state: 'skipped', selected: [], words: '' },
  ])
  assert.deepEqual(questionResult(readArtifactStore(r).records[0]), { ok: true, answers: second.answers, resolved: true })
  current = readArtifactStore(r).records[0]
  assert.equal(current.state, 'answered')
  assert.equal(current.active, false)
  assert.equal(current.answers.days.state, 'skipped')
  assert.deepEqual(current.answers.days.selected, [])
  assert.equal(current.answers.days.words, '')
  assert.equal(current.history.length, 2, 'history is kept in order')
  assert.equal(current.history[1].state, 'skipped')
  assert.equal(current.audit.length, 3)

  const skipped = createQuestionRecord(r, askOne(), { now: NOW, sessionId: 'session-1' })
  const skippedOut = skipQuestion(r, skipped.id, {}, { now: NOW })
  assert.equal(skippedOut.state, 'skipped')
  assert.equal(skippedOut.active, false)
  assert.deepEqual(skippedOut.answers, [{ id: 'q1', state: 'skipped', selected: [], words: '' }])

  const cancelled = createQuestionRecord(r, askOne(), { now: NOW, sessionId: 'session-1' })
  const cancelOut = cancelQuestion(r, cancelled.id, { now: NOW })
  assert.equal(cancelOut.state, 'cancelled')
  assert.equal(cancelOut.active, false)
  assert.deepEqual(cancelOut.cancelled, ['q1'])
  assert.deepEqual(cancelOut.answers, [{ id: 'q1', state: 'cancelled', selected: [], words: '' }])
  assert.equal(cancelOut.trace.text, 'You put aside the question.')
  assert.equal(readArtifactStore(r).traces.at(-1).text, 'You put aside the question.')

  const state = artifactState(r, { now: NOW })
  assert.equal(state.artifacts.length, 3)
  assert.equal(state.artifacts[0].id, created.id, 'the newest resolved ask sorts first')
  assert.equal(state.artifacts.every((a) => a.kind === 'question'), true)
  assert.equal(state.artifacts.some((a) => a.active === true), false)
  assert.ok(state.artifacts.every((a) => Array.isArray(a.versions) && Array.isArray(a.history) && Array.isArray(a.audit)))
})

test('a mixed ask records each question and keeps the record open until every question is resolved', () => {
  const r = root()
  const answeredThenCancelled = createQuestionRecord(r, askTwo(), { now: NOW, sessionId: 'session-1' })
  answerQuestion(r, answeredThenCancelled.id, { question_id: 'when', selected: ['Next month'] }, { now: NOW })
  const cancelled = cancelQuestion(r, answeredThenCancelled.id, { now: NOW })
  assert.equal(cancelled.state, 'answered')
  assert.deepEqual(cancelled.answers.map((a) => a.state), ['answered', 'cancelled'])

  const skippedThenCancelled = createQuestionRecord(r, askTwo(), { now: NOW, sessionId: 'session-1' })
  skipQuestion(r, skippedThenCancelled.id, { question_id: 'when' }, { now: NOW })
  const cancelledMix = cancelQuestion(r, skippedThenCancelled.id, { now: NOW })
  assert.equal(cancelledMix.state, 'cancelled')
  assert.deepEqual(cancelledMix.answers.map((a) => a.state), ['skipped', 'cancelled'])
  assert.deepEqual(cancelledMix.cancelled, ['days'])

  const wordsOnly = createQuestionRecord(r, askOne(), { now: NOW, sessionId: 'session-1' })
  const byWords = answerQuestion(r, wordsOnly.id, { words: 'I can start on Monday.' }, { now: NOW })
  assert.equal(byWords.ok, true)
  assert.deepEqual(byWords.question, { state: 'answered', selected: [], words: 'I can start on Monday.', at: NOW.toISOString() })
  assert.equal(readArtifactStore(r).records.find((x) => x.id === wordsOnly.id).state, 'answered')
})

test('question actions refuse unknown options, empty or bad answers, wrong kinds, missing questions and closed records', () => {
  const r = root()
  const ask = createQuestionRecord(r, askTwo(), { now: NOW, sessionId: 'session-1' })
  assert.equal(answerQuestion(r, ask.id, {}, { now: NOW }).code, 'empty')
  assert.equal(answerQuestion(r, ask.id, { selected: [], words: '  ' }, { now: NOW }).code, 'empty')
  assert.equal(answerQuestion(r, ask.id, { selected: 'Next week' }, { now: NOW }).code, 'shape')
  assert.equal(answerQuestion(r, ask.id, { selected: ['Nope'] }, { now: NOW }).code, 'unknown-option')
  assert.equal(answerQuestion(r, ask.id, { selected: ['Next week', 'Next week'] }, { now: NOW }).code, 'shape')
  assert.equal(answerQuestion(r, ask.id, { words: 42 }, { now: NOW }).code, 'shape')
  assert.equal(answerQuestion(r, ask.id, { words: 'x'.repeat(ASK_LIMITS.words + 1) }, { now: NOW }).code, 'shape')
  assert.equal(answerQuestion(r, ask.id, { question_id: 'nope', selected: ['Next week'] }, { now: NOW }).code, 'missing-question')
  assert.equal(answerQuestion(r, 'question:q_000000000000', { selected: ['Next week'] }, { now: NOW }).code, 'missing')
  assert.equal(answerQuestion(r, '', { selected: ['Next week'] }, { now: NOW }).code, 'shape')
  assert.deepEqual(readArtifactStore(r).records[0].answers, {}, 'refusals write nothing')
  assert.deepEqual(readArtifactStore(r).records[0].history, [])

  const first = answerQuestion(r, ask.id, { words: 'I can start on Monday.' }, { now: NOW })
  assert.equal(first.ok, true)
  assert.equal(first.question_id, 'when', 'an omitted question_id answers the first open question')
  const second = answerQuestion(r, ask.id, { question_id: 'days', selected: ['Flexible'] }, { now: NOW })
  assert.equal(second.ok, true)
  assert.equal(second.state, 'answered')
  assert.equal(second.active, false)
  assert.equal(answerQuestion(r, ask.id, { selected: ['Next week'] }, { now: NOW }).code, 'resolved')
  assert.equal(skipQuestion(r, ask.id, {}, { now: NOW }).code, 'resolved')
  assert.equal(cancelQuestion(r, ask.id, { now: NOW }).code, 'resolved')
  assert.equal(cancelQuestion(r, 'question:q_000000000000', { now: NOW }).code, 'missing')
  assert.equal(skipQuestion(r, '', {}, { now: NOW }).code, 'shape')

  const other = root()
  seedRecords(other, draftRecord())
  assert.equal(answerQuestion(other, 'draft:reply-1', { selected: ['Next week'] }, { now: NOW }).code, 'not-question')
  assert.equal(skipQuestion(other, 'draft:reply-1', {}, { now: NOW }).code, 'not-question')
  assert.equal(cancelQuestion(other, 'draft:reply-1', { now: NOW }).code, 'not-question')
})

test('questions cannot be withdrawn or restored; generic cancel resolves an open ask; draft cancel and restore stay untouched', () => {
  const r = root()
  const ask = createQuestionRecord(r, askTwo(), { now: NOW, sessionId: 'session-1' })
  const withdrawn = withdrawArtifact(r, { kind: 'question', id: ask.id }, { now: NOW, by: 'hax' })
  assert.equal(withdrawn.ok, false)
  assert.equal(withdrawn.code, 'not-cancellable')
  assert.match(withdrawn.reason, /person's to answer, skip or cancel/)
  assert.equal(readArtifactStore(r).records[0].active, true)

  const shown = presentArtifact(r, { kind: 'question', id: ask.id, reason: 'asked' }, { now: NOW })
  assert.equal(shown.ok, false)
  assert.equal(shown.code, 'use-ask')
  assert.equal(resolveArtifact(r, 'question', ask.id).code, 'use-ask')

  const cancelled = cancelArtifact(r, ask.id, { now: NOW, by: 'person' })
  assert.equal(cancelled.ok, true)
  assert.equal(cancelled.state, 'cancelled')
  assert.equal(cancelled.active, false)
  assert.equal(cancelled.trace.text, 'You put aside the question.')
  assert.deepEqual(Object.values(readArtifactStore(r).records[0].answers).map((a) => a.state), ['cancelled', 'cancelled'])
  const restored = restoreArtifact(r, ask.id, { now: NOW, by: 'person' })
  assert.equal(restored.ok, false)
  assert.equal(restored.code, 'not-restorable')

  const d = root()
  seedRecords(d, draftRecord(), approvalRecord())
  const draftCancelled = cancelArtifact(d, 'draft:reply-1', { now: NOW, by: 'person' })
  assert.equal(draftCancelled.ok, true)
  assert.equal(readArtifactStore(d).traces.at(-1).text, 'You put aside the draft email.')
  const draftRestored = restoreArtifact(d, 'draft:reply-1', { now: NOW, by: 'person' })
  assert.equal(draftRestored.ok, true)
  assert.equal(draftRestored.version, 3)
  assert.equal(readArtifactStore(d).traces.at(-1).text, 'The draft email is back on the shelf.')
  assert.equal(cancelArtifact(d, 'approval:approval-1', { now: NOW }).code, 'not-cancellable')
})

test('approvals merge from the real ledger as ephemeral host-owned artifacts and leave when decided or expired', () => {
  assert.equal(APPROVAL_TYPE_LABELS.submit, 'Application')
  assert.equal(APPROVAL_TYPE_LABELS.mail_action, 'Mail action')
  assert.equal(APPROVAL_TYPE_LABELS.standing_rule, 'Standing rule')

  const fresh = root()
  const lone = requestApproval(fresh, { type: 'mail_action', summary: 'Send the email to Dana', payload: { title: 'Send your email to Dana?' }, now: NOW }).request
  const freshView = artifactState(fresh, { now: NOW })
  assert.equal(freshView.artifacts.length, 1)
  assert.equal(freshView.artifacts[0].id, `approval:${lone.id}`)
  assert.equal(existsSync(artifactStorePath(fresh)), false, 'approvals alone never create artifacts.json')

  const r = root()
  seedRecords(r, draftRecord())
  const mail = requestApproval(r, { type: 'mail_action', summary: 'Send the email to Dana', payload: { title: 'Send your email to Dana?' }, now: NOW }).request
  const send = requestApproval(r, { type: 'send', summary: 'Send the email to Dana', payload: { channel: 'email', to: ['dana@example.test'], subject: 'Hello', body: 'Hi Dana' }, now: NOW }).request
  const declaration = requestApproval(r, { type: 'declaration', summary: 'Confirm the declaration', payload: { quote: 'I am eligible to work here.' }, now: NOW }).request
  const plain = requestApproval(r, { type: 'send', summary: 'Send a message', payload: { to: 'dana' }, now: NOW }).request

  const view = artifactState(r, { now: NOW })
  assert.equal(view.ok, true)
  assert.equal(view.artifacts.some((a) => a.kind === 'draft'), true)
  const approvals = view.artifacts.filter((a) => a.kind === 'approval')
  assert.equal(approvals.length, 4)
  const byId = new Map(approvals.map((a) => [a.id, a]))
  const mailArtifact = byId.get(`approval:${mail.id}`)
  assert.ok(mailArtifact)
  assert.equal(mailArtifact.kind, 'approval')
  assert.equal(mailArtifact.mode, 'persistent')
  assert.equal(mailArtifact.owner, 'host')
  assert.equal(mailArtifact.state, 'pending')
  assert.equal(mailArtifact.active, true)
  assert.equal(mailArtifact.blocking, 'action')
  assert.equal(mailArtifact.cancellable, false)
  assert.equal(mailArtifact.restorable, false)
  assert.equal(mailArtifact.trigger, 'decision')
  assert.equal(mailArtifact.title, 'Send your email to Dana?')
  assert.deepEqual(mailArtifact.links, [])
  assert.equal(mailArtifact.compose, false)
  assert.deepEqual(mailArtifact.approval, mail)
  assert.deepEqual(mailArtifact.ref, { type: 'approval', id: mail.id })
  assert.equal(mailArtifact.created_at, mail.requested_at)
  assert.equal(mailArtifact.updated_at, mail.requested_at)
  assert.equal(mailArtifact.expires_at, mail.expires_at)
  assert.equal(byId.get(`approval:${send.id}`).compose, true, 'a send with a channel is a compose card')
  assert.equal(byId.get(`approval:${send.id}`).title, 'Send')
  assert.equal(byId.get(`approval:${declaration.id}`).title, 'Declaration')
  assert.equal(byId.get(`approval:${plain.id}`).compose, false)

  assert.deepEqual(readArtifactStore(r).records.map((x) => x.id), ['draft:reply-1'], 'approvals are never written to artifacts.json')
  assert.ok(!readFileSync(artifactStorePath(r), 'utf8').includes('apr_'))
  assert.equal(readApprovals(r, { now: NOW }).pending.length, 4)

  const authored = presentArtifact(r, { kind: 'approval', id: mail.id, reason: 'decision' }, { now: NOW })
  assert.equal(authored.ok, false)
  assert.equal(authored.code, 'host-only')
  assert.equal(resolveArtifact(r, 'approval', mail.id).code, 'host-only')
  const withdrawn = withdrawArtifact(r, { kind: 'approval', id: mail.id }, { now: NOW, by: 'hax' })
  assert.equal(withdrawn.ok, false)
  assert.equal(withdrawn.code, 'not-cancellable')
  assert.match(withdrawn.reason, /host-owned/)
  const cancelled = cancelArtifact(r, `approval:${mail.id}`, { now: NOW, by: 'person' })
  assert.equal(cancelled.ok, false)
  assert.equal(cancelled.code, 'not-cancellable')
  assert.equal(restoreArtifact(r, `approval:${mail.id}`, { now: NOW, by: 'person' }).code, 'not-restorable')
  assert.equal(readApprovals(r, { now: NOW }).pending.length, 4, 'no artifact action touches the approvals ledger')

  decideApproval(r, { id: send.id, decision: 'decline', now: NOW })
  const afterDecline = artifactState(r, { now: NOW })
  assert.equal(afterDecline.artifacts.filter((a) => a.kind === 'approval').length, 3)
  assert.equal(afterDecline.artifacts.some((a) => a.id === `approval:${send.id}`), false)
  const later = new Date('2027-01-02T12:16:00Z')
  const afterExpiry = artifactState(r, { now: later })
  assert.equal(afterExpiry.artifacts.filter((a) => a.kind === 'approval').length, 0)
  assert.equal(afterExpiry.artifacts.some((a) => a.kind === 'draft'), true)
  assert.equal(readApprovals(r, { now: later }).pending.length, 0)

  writeFileSync(join(r, 'campaign', 'actions', 'approvals.jsonl'), '{ not json\n')
  const closed = artifactState(r, { now: NOW })
  assert.equal(closed.ok, true)
  assert.equal(closed.artifacts.filter((a) => a.kind === 'approval').length, 0, 'a corrupt ledger shows no approval')
  assert.equal(closed.artifacts.some((a) => a.kind === 'draft'), true)
})
