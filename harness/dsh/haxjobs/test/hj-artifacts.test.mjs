// Plan 059 slice 3: the hj-artifacts host plugin, its bundle rows, Hax's artifact and ask tools, the question
// actions, host approvals merged from the real ledger, and the read/action route.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { addStrategy, updateStrategy } from '../../../../hj/lib/strategy.mjs'
import { artifactDir, artifactStorePath, createQuestionRecord, readArtifactStore } from '../../../../hj/lib/artifacts.mjs'
import { decideApproval, readApprovals, requestApproval } from '../../../../hj/lib/approvals.mjs'
import { setUserSettings } from '../../../../hj/lib/user-settings.mjs'
import { writeScheduleState } from '../../../../hj/lib/watchstate.mjs'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { apply, artifactTool, askTool, createLiveResolver, createQuestionWaiters, foldLiveEvents, guard, makeArtifactsRoute, ROUTE } from '../hj-artifacts/index.js'

const HERE = import.meta.dirname
const REPO = join(HERE, '..', '..', '..', '..')
const NOW = new Date('2027-01-02T12:00:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function root() {
  const r = mkdtempSync(join(tmpdir(), 'hj-artifacts-plugin-'))
  made.push(r)
  writePerson(r)
  return r
}

function plan(id = 'test-plan', over = {}) {
  return {
    id, title: 'Try local agencies', goal: 'Find a local warehouse role.', tracks: ['Test work'],
    why: { kind: 'trial', says: 'Try local agencies first.', confidence: 'medium', sources: [], seen: [] },
    fit: { relies_on: ['preference/location: London'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'choose', label: 'Say which agencies to try', actor: 'person', starts: { on: 'agreed' }, sends: false, depends_on: [], done: { says: 'Chosen', proof: { by: 'person' } } }] }],
    signs: [{ id: 'talks', label: 'Conversations', rung: 'talk', proof: { by: 'person' } }],
    review: { on: '2027-01-20', change_if: [], stop_if: [] },
    ...over,
  }
}

function recordingCtx() {
  const tools = []
  const routes = []
  const cleanups = []
  return {
    tools: { register: (tool) => { tools.push(tool); return () => {} } },
    webServer: { port: 3199, register: (row) => { routes.push(row); return () => {} } },
    effect: (fn) => { cleanups.push(fn()) },
    logger: { info: () => {} },
    toolsList: tools, routes, cleanups,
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

const tick = () => new Promise((resolve) => setTimeout(resolve, 20))

test('3A rows: the bundle loads hj-artifacts, the part list watches it and the authority row makes it a candidate', () => {
  const patch = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'cordis.patch.yml'), 'utf8')
  assert.match(patch, /- id: hj-artifacts\n\s+name: \.\/hj-artifacts\/index\.js\n\s+config:\n\s+root: !!js/)
  const dev = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'dev.patch.yml'), 'utf8')
  assert.match(dev, /- id: hj-artifacts\n\s+config:\n\s+root: !!js/)
  const pkg = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json'), 'utf8'))
  assert.ok(pkg.files.includes('hj-artifacts'), 'the bundle files list carries the plugin folder')
  const surfaces = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'surfaces.json'), 'utf8'))
  const row = surfaces.rows.find((r) => r.id === 'hj-artifacts')
  assert.ok(row, 'surfaces has the part')
  assert.equal(row.kind, 'machinery')
  assert.equal(row.name, 'harness/dsh/haxjobs/hj-artifacts/index.js')
  assert.ok(row.why && row.label && row.without)
  const authority = JSON.parse(readFileSync(join(REPO, 'harness', 'dsh', 'creator-authority.json'), 'utf8'))
  assert.equal(authority.parts['hj-artifacts'], 'candidate')
})

test('3A plugin: apply registers the artifact and ask tools and one read/action route, with no UI pixels', () => {
  const r = root()
  const ctx = recordingCtx()
  apply(ctx, { root: r, now: NOW })
  assert.deepEqual(ctx.toolsList.map((tool) => tool.name), ['artifact', 'ask'])
  assert.equal(ctx.routes.length, 1)
  assert.equal(ctx.routes[0].kind, 'exact')
  assert.equal(ctx.routes[0].path, '/haxjobs/artifacts')
  assert.equal(ctx.routes[0].handler.length, 2)
  assert.equal(ctx.cleanups.length, 2)
  for (const tool of ctx.toolsList) {
    assert.equal(typeof tool.execute, 'function')
    assert.equal(typeof tool.output.render, 'function')
    assert.equal(typeof tool.presentCall, 'function')
  }
  assert.throws(() => apply(recordingCtx(), {}), /config\.root is required/)
})

test('3A tool: it shows a real plan, refuses a bad reason, a fake approval and an unchanged duplicate, and updates in place', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  const first = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  assert.equal(first.ok, true)
  assert.equal(first.id, 'plan:test-plan')
  assert.equal(first.version, 1)
  assert.match(tool.output.render({}, first)[0].text, /now shown in the conversation/)

  const fake = await tool.execute({ kind: 'plan', id: 'no-such-plan', reason: 'result' })
  assert.equal(fake.ok, false)
  assert.equal(fake.code, 'missing')
  assert.match(tool.output.render({}, fake)[0].text, /^No card was shown:/)

  const badReason = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'because' })
  assert.equal(badReason.ok, false)
  assert.equal(badReason.code, 'reason')
  const approval = await tool.execute({ kind: 'approval', id: 'approval-1', reason: 'decision' })
  assert.equal(approval.ok, false)
  assert.equal(approval.code, 'host-only')
  assert.match(approval.reason, /host-owned/)
  const send = await tool.execute({ kind: 'send', id: 'anything', reason: 'result' })
  assert.equal(send.ok, false)
  assert.equal(send.code, 'host-only')
  const duplicate = await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.code, 'duplicate')

  updateStrategy(r, 'test-plan', { title: 'Try local agencies this week' }, { now: new Date('2027-01-02T13:00:00Z'), by: 'hax', model: 'test' })
  const updatedTool = artifactTool({ root: r, now: () => new Date('2027-01-02T13:00:00Z') })
  const updated = await updatedTool.execute({ kind: 'plan', id: 'test-plan', reason: 'result' })
  assert.equal(updated.ok, true)
  assert.equal(updated.updated, true)
  assert.equal(updated.id, first.id)
  assert.equal(updated.version, 2)
  assert.match(updatedTool.output.render({}, updated)[0].text, /Updated the plan in the conversation/)

  const store = JSON.parse(readFileSync(artifactStorePath(r), 'utf8'))
  assert.equal(store.records.length, 1)
  assert.equal(store.records[0].versions.length, 2)
})

test('3A tool: withdraw is refused for a plan and allowed only for Hax\'s own non-binding item', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  const refused = await tool.execute({ action: 'withdraw', kind: 'plan', id: 'test-plan' })
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'not-cancellable')
  assert.match(refused.reason, /not Hax's to withdraw/)
})

test('3A route: same-origin only, GET returns the artifacts and history, and plan cancel is refused', async () => {
  const r = root()
  addStrategy(r, plan(), { now: NOW, by: 'hax', model: 'test' })
  const tool = artifactTool({ root: r, now: () => NOW })
  await tool.execute({ kind: 'plan', id: 'test-plan', reason: 'offer' })
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })

  const foreign = await call(route, { headers: { host: 'evil.example:3199' } })
  assert.equal(foreign.status, 403)
  const otherSite = await call(route, { body: { action: 'cancel', id: 'plan:test-plan' }, headers: { host: '127.0.0.1:3199', origin: 'http://other.example', 'sec-fetch-site': 'cross-site' } })
  assert.equal(otherSite.status, 403)
  assert.equal(guard({ headers: { get: (k) => ({ host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' })[k] ?? null } }, { port: 3199 }), null)

  const got = await call(route)
  assert.equal(got.status, 200)
  assert.equal(got.body.ok, true)
  assert.equal(got.body.artifacts.length, 1)
  assert.equal(got.body.artifacts[0].id, 'plan:test-plan')
  assert.equal(got.body.artifacts[0].active, true)
  assert.equal(got.body.artifacts[0].versions.length, 1)
  assert.equal(got.body.at, NOW.toISOString())

  const cancelPlan = await call(route, { method: 'POST', body: { action: 'cancel', id: 'plan:test-plan' } })
  assert.equal(cancelPlan.status, 409)
  assert.equal(cancelPlan.body.ok, false)
  assert.match(cancelPlan.body.error, /plan cannot be cancelled/)

  const badMethod = await call(route, { method: 'PUT', body: { action: 'cancel', id: 'x' } })
  assert.equal(badMethod.status, 405)
  const badAction = await call(route, { method: 'POST', body: { action: 'approve', id: 'plan:test-plan' } })
  assert.equal(badAction.status, 400)
  const badJson = await call(route, { method: 'POST', body: '{not json' })
  assert.equal(badJson.status, 400)
})

test('3A route: cancel and restore work for a seeded non-binding draft and return one trace line', async () => {
  const r = root()
  mkdirSync(artifactDir(r), { recursive: true })
  const at = NOW.toISOString()
  const payload = {
    channel: 'email', account: 'apply', from: 'ada@example.test', to: ['dana@example.test'], cc: [], subject: 'Hello', body: 'Hi Dana',
    reply_to_message_id: null, replying: null, why: null, app_id: null, files: [],
  }
  const record = {
    schema: 'haxjobs.artifact/1', id: 'draft:reply-1', kind: 'draft', mode: 'persistent', owner: 'app',
    ref: { type: 'draft', id: 'reply-1' }, state: 'open', version: 1, active: true, blocking: 'none',
    cancellable: true, restorable: true, trigger: 'offer', title: 'Email to dana@example.test: Hello', links: [],
    fingerprint: null, request_id: null, snapshot: { payload }, created_at: at, updated_at: at,
    versions: [{ version: 1, at, by: 'hax', summary: 'Draft email written', snapshot: { payload } }],
    audit: [{ at, by: 'hax', action: 'created', summary: 'Draft email written', version: 1 }],
  }
  writeFileSync(artifactStorePath(r), JSON.stringify({ schema: 'haxjobs.artifacts/1', records: [record], traces: [] }, null, 2) + '\n')
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel', id: 'draft:reply-1' } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.ok, true)
  assert.equal(cancelled.body.result.active, false)
  assert.equal(cancelled.body.artifacts.find((x) => x.id === 'draft:reply-1').active, false)
  assert.equal(cancelled.body.traces.at(-1).text, 'You put aside the draft email.')
  const restored = await call(route, { method: 'POST', body: { action: 'restore', id: 'draft:reply-1' } })
  assert.equal(restored.status, 200)
  assert.equal(restored.body.result.version, 2)
  assert.equal(restored.body.artifacts.find((x) => x.id === 'draft:reply-1').active, true)
  assert.equal(restored.body.traces.at(-1).text, 'The draft email is back in the conversation.')
})

test('3C ask tool: validates the shape with a clear reason and needs a live session', async () => {
  const r = root()
  const tool = askTool({ root: r, now: () => NOW })
  const exec = { agent: { session: { header: { id: 'session-1' } } } }
  const options = [{ label: 'A' }, { label: 'B' }]
  const badShapes = [
    {},
    { questions: [] },
    { questions: [{ question: 'Q?', options: [{ label: 'Only one' }] }] },
    { questions: ['not an object'] },
    { questions: [1, 2, 3, 4].map((n) => ({ question: `Q${n}?`, options })) },
    { questions: [{ question: 'Q?', options }], question: 'Q?', options },
    { questions: [{ question: 'Q?', options: [{ label: 'A' }, { label: 'B' }], extra: true }] },
    { questions: [{ question: 'Q?', options: [{ label: 'A' }, { label: 'A' }] }] },
  ]
  for (const args of badShapes) {
    const out = await tool.execute(args, exec)
    assert.equal(out.ok, false, `expected a refusal for ${JSON.stringify(args)}`)
    assert.equal(out.refused, true)
    assert.equal(out.code, 'shape')
    assert.match(out.message, /^No question was shown: /)
    assert.match(tool.output.render(args, out)[0].text, /^No question was shown: /)
  }
  assert.equal(readArtifactStore(r).records.length, 0, 'a refusal writes nothing')

  const noSession = await tool.execute({ question: 'Still interested?', options: [{ label: 'Yes' }, { label: 'No' }] }, {})
  assert.equal(noSession.ok, false)
  assert.equal(noSession.refused, true)
  assert.equal(noSession.code, 'session')
  assert.match(noSession.reason, /live Hax conversation session/)
  assert.match(tool.output.render({}, noSession)[0].text, /^No question was shown: /)
  assert.equal(readArtifactStore(r).records.length, 0)
})

test('3C apply: the registered ask tool returns at once and its question card answers through the route', async () => {
  const r = root()
  const ctx = recordingCtx()
  apply(ctx, { root: r, now: NOW })
  const ask = ctx.toolsList.find((tool) => tool.name === 'ask')
  const route = ctx.routes[0].handler
  const result = await ask.execute({ question: 'Ready to send?', options: [{ label: 'Yes' }, { label: 'No' }] }, { agent: { session: { id: 'session-apply' } } })
  assert.equal(result.ok, true)
  assert.equal(result.waiting, true)
  assert.match(result.record_id, /^question:q_[0-9a-f]{12}$/)
  const got = await call(route)
  assert.equal(got.status, 200)
  const open = got.body.artifacts[0]
  assert.equal(open.state, 'open')
  assert.equal(open.waiting, true, 'an open question waits for the person')
  assert.equal(open.session_id, 'session-apply')
  const answered = await call(route, { method: 'POST', body: { action: 'answer_question', id: open.id, selected: ['Yes'] } })
  assert.equal(answered.status, 200)
  assert.equal(answered.body.artifacts[0].state, 'answered')
  assert.equal(answered.body.artifacts[0].waiting, false, 'an answered question no longer waits')
  for (const cleanup of ctx.cleanups) cleanup?.()
})

test('3C ask tool: blocks with no timeout until the route answers, then returns everything to Hax', async () => {
  const r = root()
  const tool = askTool({ root: r, now: () => NOW })
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const exec = { agent: { session: { header: { id: 'session-1' } } } }
  const args = {
    questions: [
      { id: 'when', question: 'When can you start?', options: [{ label: 'Next week', description: 'Straight away' }, { label: 'Next month' }] },
      { question: 'Which days suit you?', options: [{ label: 'Mon to Fri' }, { label: 'Flexible' }] },
    ],
  }
  let settled = false
  const pending = tool.execute(args, exec).then((value) => { settled = true; return value })
  await tick()
  assert.equal(settled, false, 'the ask tool has no timeout and does not continue on its own')

  const got = await call(route)
  assert.equal(got.status, 200)
  const question = got.body.artifacts.find((a) => a.kind === 'question')
  assert.ok(question)
  assert.match(question.id, /^question:q_[0-9a-f]{12}$/)
  assert.equal(question.state, 'open')
  assert.equal(question.active, true)
  assert.equal(question.waiting, true)
  assert.equal(question.session_id, 'session-1')
  assert.deepEqual(question.links, [], 'a question has no page link')
  assert.equal(got.body.artifacts.some((a) => a.kind === 'approval'), false)

  const first = await call(route, { method: 'POST', body: { action: 'answer_question', id: question.id, question_id: 'when', selected: ['Next week'], words: 'After my notice period.' } })
  assert.equal(first.status, 200)
  assert.equal(first.body.action, 'answer_question')
  assert.equal(first.body.result.state, 'open')
  assert.equal(first.body.result.active, true)
  assert.equal(first.body.result.resolved, false)
  assert.equal(first.body.result.record, undefined, 'the route does not repeat the record in result')
  assert.equal(first.body.artifacts.find((a) => a.id === question.id).state, 'open')
  assert.equal(first.body.artifacts.find((a) => a.id === question.id).waiting, true)
  assert.equal(settled, false, 'one answer does not finish a two-question ask')

  const second = await call(route, { method: 'POST', body: { action: 'skip_question', id: question.id, question_id: 'q2' } })
  assert.equal(second.status, 200)
  assert.equal(second.body.result.state, 'answered')
  assert.equal(second.body.result.active, false)
  assert.equal(second.body.result.resolved, true)
  const closed = second.body.artifacts.find((a) => a.id === question.id)
  assert.equal(closed.state, 'answered')
  assert.equal(closed.active, false)
  assert.equal(closed.waiting, false)
  assert.equal(closed.answers.when.selected[0], 'Next week')
  assert.equal(closed.answers.when.words, 'After my notice period.')
  assert.equal(closed.answers.q2.state, 'skipped')
  assert.deepEqual(closed.answers.q2.selected, [])
  assert.equal(closed.answers.q2.words, '')
  assert.equal(closed.history.length, 2, 'answer history stays in the app')
  assert.equal(closed.audit.length, 3)

  const value = await pending
  assert.equal(settled, true)
  assert.deepEqual(value, {
    ok: true,
    answers: [
      { id: 'when', state: 'answered', selected: ['Next week'], words: 'After my notice period.' },
      { id: 'q2', state: 'skipped', selected: [], words: '' },
    ],
    resolved: true,
  })
  const words = tool.output.render(args, value)[0].text
  assert.match(words, /When can you start\?/)
  assert.match(words, /answered/)
  assert.match(words, /Next week/)
  assert.match(words, /After my notice period\./)
  assert.match(words, /Which days suit you\?/)
  assert.match(words, /skipped/)
  assert.match(words, /no answer was given/)

  const after = await call(route)
  assert.equal(after.body.artifacts.find((a) => a.id === question.id).waiting, false, 'a closed question is no longer waiting')
  assert.equal(readArtifactStore(r).records.length, 1, 'one ask call makes one question record')
})

test('3C ask tool: skip and cancel resolve with no invented answer and return it to Hax', async () => {
  const r = root()
  const tool = askTool({ root: r, now: () => NOW })
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const exec = { agent: { session: { header: { id: 'session-2' } } } }

  const skipArgs = { question: 'Still interested?', options: [{ label: 'Yes', description: 'Keep going' }, { label: 'No' }] }
  const skipping = tool.execute(skipArgs, exec)
  await tick()
  let got = await call(route)
  const skipRecord = got.body.artifacts.find((a) => a.kind === 'question' && a.state === 'open')
  assert.equal(skipRecord.waiting, true)
  const skipped = await call(route, { method: 'POST', body: { action: 'skip_question', id: skipRecord.id } })
  assert.equal(skipped.status, 200)
  assert.equal(skipped.body.result.state, 'skipped')
  assert.equal(skipped.body.result.active, false)
  assert.equal(skipped.body.result.resolved, true)
  const skipClosed = skipped.body.artifacts.find((a) => a.id === skipRecord.id)
  assert.deepEqual(skipClosed.answers, { q1: { state: 'skipped', selected: [], words: '', at: NOW.toISOString() } })
  assert.equal(skipClosed.history.length, 1)
  assert.equal(skipClosed.history[0].state, 'skipped')
  assert.equal(skipped.body.traces.length, 0, 'a skip is not a cancellation trace')
  const skipValue = await skipping
  assert.deepEqual(skipValue, { ok: true, answers: [{ id: 'q1', state: 'skipped', selected: [], words: '' }], resolved: true })
  const skipWords = tool.output.render(skipArgs, skipValue)[0].text
  assert.match(skipWords, /Still interested\?/)
  assert.match(skipWords, /skipped/)
  assert.match(skipWords, /no answer was given/)

  const cancelArgs = {
    questions: [
      { id: 'site', question: 'Which site?', options: [{ label: 'One' }, { label: 'Two' }] },
      { id: 'day', question: 'Which day?', options: [{ label: 'Monday' }, { label: 'Tuesday' }] },
    ],
  }
  const cancelling = tool.execute(cancelArgs, exec)
  await tick()
  got = await call(route)
  const cancelRecord = got.body.artifacts.find((a) => a.kind === 'question' && a.state === 'open')
  const answered = await call(route, { method: 'POST', body: { action: 'answer_question', id: cancelRecord.id, selected: ['One'] } })
  assert.equal(answered.status, 200, 'an omitted question_id answers the first open question')
  assert.equal(answered.body.result.question_id, 'site')
  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel_question', id: cancelRecord.id } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.result.state, 'answered')
  assert.deepEqual(cancelled.body.result.cancelled, ['day'])
  assert.equal(cancelled.body.result.active, false)
  assert.equal(cancelled.body.traces.at(-1).text, 'You put aside the question.')
  const cancelClosed = cancelled.body.artifacts.find((a) => a.id === cancelRecord.id)
  assert.equal(cancelClosed.answers.site.state, 'answered')
  assert.equal(cancelClosed.answers.day.state, 'cancelled')
  assert.deepEqual(cancelClosed.answers.day.selected, [])
  assert.equal(cancelClosed.answers.day.words, '')
  assert.equal(cancelClosed.history.length, 2)
  const cancelValue = await cancelling
  assert.deepEqual(cancelValue, {
    ok: true,
    answers: [
      { id: 'site', state: 'answered', selected: ['One'], words: '' },
      { id: 'day', state: 'cancelled', selected: [], words: '' },
    ],
    resolved: true,
  })
  const cancelWords = tool.output.render(cancelArgs, cancelValue)[0].text
  assert.match(cancelWords, /Which site\?/)
  assert.match(cancelWords, /answered/)
  assert.match(cancelWords, /One/)
  assert.match(cancelWords, /Which day\?/)
  assert.match(cancelWords, /cancelled/)
  assert.match(cancelWords, /no answer was given/)
})

test('3C route question actions: 400, 404 and 409 statuses, same-origin guard and an open question reads as waiting', async () => {
  const r = root()
  const created = createQuestionRecord(r, {
    questions: [
      { id: 'when', question: 'When can you start?', options: [{ label: 'Next week' }, { label: 'Next month' }] },
      { id: 'days', question: 'Which days?', options: [{ label: 'Mon to Fri' }, { label: 'Flexible' }] },
    ],
  }, { now: NOW, sessionId: 'session-1' })
  const at = NOW.toISOString()
  const draft = {
    schema: 'haxjobs.artifact/1', id: 'draft:reply-1', kind: 'draft', mode: 'persistent', owner: 'app',
    ref: { type: 'draft', id: 'reply-1' }, state: 'active', version: 1, active: true, blocking: 'none',
    cancellable: true, restorable: true, trigger: 'result', title: 'Draft email', links: [],
    fingerprint: 'draft-fingerprint', snapshot: {}, created_at: at, updated_at: at, versions: [], audit: [],
  }
  writeFileSync(artifactStorePath(r), JSON.stringify({ schema: 'haxjobs.artifacts/1', records: [...readArtifactStore(r).records, draft], traces: [] }, null, 2) + '\n')
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })

  const got = await call(route)
  assert.equal(got.status, 200)
  const open = got.body.artifacts.find((a) => a.id === created.id)
  assert.equal(open.state, 'open')
  assert.equal(open.active, true)
  assert.equal(open.waiting, true, 'an open question waits for the person, with or without a tool wait')
  assert.equal(got.body.artifacts.some((a) => a.kind === 'draft'), true)

  const foreign = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, selected: ['Next week'] }, headers: { host: 'evil.example:3199' } })
  assert.equal(foreign.status, 403)
  const crossSite = await call(route, { method: 'POST', body: { action: 'skip_question', id: created.id }, headers: { host: '127.0.0.1:3199', origin: 'http://other.example', 'sec-fetch-site': 'cross-site' } })
  assert.equal(crossSite.status, 403)

  const noId = await call(route, { method: 'POST', body: { action: 'answer_question' } })
  assert.equal(noId.status, 400)
  const badAction = await call(route, { method: 'POST', body: { action: 'approve', id: created.id } })
  assert.equal(badAction.status, 400)
  const unknownOption = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'when', selected: ['Sometime'] } })
  assert.equal(unknownOption.status, 400)
  assert.equal(unknownOption.body.code, 'unknown-option')
  const emptyAnswer = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'when', selected: [], words: '  ' } })
  assert.equal(emptyAnswer.status, 400)
  assert.equal(emptyAnswer.body.code, 'empty')
  const badSelected = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'when', selected: 'Next week' } })
  assert.equal(badSelected.status, 400)
  assert.equal(badSelected.body.code, 'shape')
  const missingRecord = await call(route, { method: 'POST', body: { action: 'answer_question', id: 'question:q_000000000000', selected: ['Next week'] } })
  assert.equal(missingRecord.status, 404)
  assert.equal(missingRecord.body.code, 'missing')
  const missingQuestion = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'nope', selected: ['Next week'] } })
  assert.equal(missingQuestion.status, 404)
  assert.equal(missingQuestion.body.code, 'missing-question')
  const wrongKind = await call(route, { method: 'POST', body: { action: 'answer_question', id: 'draft:reply-1', selected: ['Next week'] } })
  assert.equal(wrongKind.status, 400)
  assert.equal(wrongKind.body.code, 'not-question')

  const first = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'when', selected: ['Next month'] } })
  assert.equal(first.status, 200)
  const again = await call(route, { method: 'POST', body: { action: 'answer_question', id: created.id, question_id: 'when', selected: ['Next week'] } })
  assert.equal(again.status, 409)
  assert.equal(again.body.code, 'resolved')
  const skipAgain = await call(route, { method: 'POST', body: { action: 'skip_question', id: created.id, question_id: 'when' } })
  assert.equal(skipAgain.status, 409)
  const cancelRemaining = await call(route, { method: 'POST', body: { action: 'cancel_question', id: created.id } })
  assert.equal(cancelRemaining.status, 200, 'the second question is still open')
  const cancelClosed = await call(route, { method: 'POST', body: { action: 'cancel_question', id: created.id } })
  assert.equal(cancelClosed.status, 409)
  assert.equal(cancelClosed.body.code, 'resolved')
  const restored = await call(route, { method: 'POST', body: { action: 'restore', id: created.id } })
  assert.equal(restored.status, 409)
  assert.equal(restored.body.code, 'not-restorable')
  const after = await call(route)
  assert.equal(after.body.artifacts.find((a) => a.id === created.id).answers.days.state, 'cancelled')
  assert.equal(after.body.artifacts.find((a) => a.id === created.id).active, false)
})

test('3C route: the generic cancel action also resolves a waiting ask and its trace stays', async () => {
  const r = root()
  const tool = askTool({ root: r, now: () => NOW })
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const pending = tool.execute({ question: 'Still interested?', options: [{ label: 'Yes' }, { label: 'No' }] }, { agent: { session: { header: { id: 'session-6' } } } })
  await tick()
  const got = await call(route)
  const open = got.body.artifacts[0]
  assert.equal(open.waiting, true)
  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel', id: open.id } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.action, 'cancel')
  assert.equal(cancelled.body.artifacts[0].state, 'cancelled')
  assert.equal(cancelled.body.artifacts[0].active, false)
  assert.equal(cancelled.body.traces.at(-1).text, 'You put aside the question.')
  assert.deepEqual(await pending, { ok: true, answers: [{ id: 'q1', state: 'cancelled', selected: [], words: '' }], resolved: true })
})

test('3C ask tool: a stopped or restarted wait leaves the open question waiting for the person', async () => {
  const r = root()
  const controller = new AbortController()
  const tool = askTool({ root: r, now: () => NOW })
  const exec = { agent: { session: { header: { id: 'session-4' } } }, signal: controller.signal }
  const pending = tool.execute({ question: 'Still interested?', options: [{ label: 'Yes' }, { label: 'No' }] }, exec)
  await tick()
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  let got = await call(route)
  assert.equal(got.body.artifacts[0].waiting, true)
  controller.abort()
  await assert.rejects(pending, (error) => error?.name === 'AbortError' && /stopped before the person answered/.test(error.message))
  got = await call(route)
  assert.equal(got.body.artifacts[0].state, 'open')
  assert.equal(got.body.artifacts[0].active, true)
  assert.equal(got.body.artifacts[0].waiting, true, 'the question stays open, so the person still has it waiting')
  assert.deepEqual(got.body.artifacts[0].answers, {})
  assert.equal(got.body.artifacts[0].history.length, 0)
  const cancelled = await call(route, { method: 'POST', body: { action: 'cancel_question', id: got.body.artifacts[0].id } })
  assert.equal(cancelled.status, 200)
  assert.equal(cancelled.body.artifacts[0].state, 'cancelled')
  assert.equal(cancelled.body.artifacts[0].waiting, false)

  // A fresh waiters set is what a restarted server holds: an ask that is still waiting in the old server
  // leaves the open question waiting for the person through the new route.
  const other = root()
  const sharedTool = askTool({ root: other, now: () => NOW })
  const restartedRoute = makeArtifactsRoute({ port: 3199, root: other, now: () => NOW, waiters: createQuestionWaiters() })
  const controller2 = new AbortController()
  const waiting = sharedTool.execute({ question: 'Still there?', options: [{ label: 'Yes' }, { label: 'No' }] }, { agent: { session: { header: { id: 'session-5' } } }, signal: controller2.signal })
  await tick()
  const stale = await call(restartedRoute)
  assert.equal(stale.body.artifacts.length, 1)
  assert.equal(stale.body.artifacts[0].state, 'open')
  assert.equal(stale.body.artifacts[0].waiting, true)
  await call(restartedRoute, { method: 'POST', body: { action: 'cancel_question', id: stale.body.artifacts[0].id } })
  controller2.abort()
  await assert.rejects(waiting, (error) => error?.name === 'AbortError')
})

test('3C approvals: GET merges real pending host approvals as host-owned artifacts and Hax can never author or cancel one', async () => {
  const r = root()
  const route = makeArtifactsRoute({ port: 3199, root: r, now: () => NOW })
  const mail = requestApproval(r, { type: 'mail_action', summary: 'Send the email to Dana', payload: { title: 'Send your email to Dana?' }, now: NOW }).request
  const send = requestApproval(r, { type: 'send', summary: 'Send the email to Dana', payload: { channel: 'email', to: ['dana@example.test'], subject: 'Hello', body: 'Hi Dana' }, now: NOW }).request
  const declaration = requestApproval(r, { type: 'declaration', summary: 'Confirm the declaration', payload: { quote: 'I am eligible to work here.' }, now: NOW }).request

  let got = await call(route)
  assert.equal(got.status, 200)
  assert.equal(got.body.ok, true)
  assert.equal(got.body.traces.length, 0)
  const approvals = got.body.artifacts.filter((a) => a.kind === 'approval')
  assert.equal(approvals.length, 3)
  const byId = new Map(approvals.map((a) => [a.id, a]))
  const mailArtifact = byId.get(`approval:${mail.id}`)
  assert.ok(mailArtifact)
  assert.equal(mailArtifact.mode, 'persistent')
  assert.equal(mailArtifact.owner, 'host')
  assert.equal(mailArtifact.state, 'pending')
  assert.equal(mailArtifact.active, true)
  assert.equal(mailArtifact.blocking, 'action')
  assert.equal(mailArtifact.cancellable, false)
  assert.equal(mailArtifact.restorable, false)
  assert.equal(mailArtifact.trigger, 'decision')
  assert.equal(mailArtifact.title, 'Send your email to Dana?')
  assert.equal(mailArtifact.compose, false)
  assert.equal(mailArtifact.expires_at, mail.expires_at)
  assert.deepEqual(mailArtifact.links, [])
  assert.deepEqual(mailArtifact.approval, mail)
  assert.equal(byId.get(`approval:${send.id}`).compose, true)
  assert.equal(byId.get(`approval:${send.id}`).title, 'Send')
  assert.equal(byId.get(`approval:${declaration.id}`).title, 'Declaration')
  assert.equal(existsSync(artifactStorePath(r)), false, 'real approvals are not copied into artifacts.json')
  assert.equal(readApprovals(r, { now: NOW }).pending.length, 3)

  const tool = artifactTool({ root: r, now: () => NOW })
  const fake = await tool.execute({ kind: 'approval', id: mail.id, reason: 'decision' })
  assert.equal(fake.ok, false)
  assert.equal(fake.code, 'host-only')
  assert.match(tool.output.render({}, fake)[0].text, /^No card was shown:/)
  const withdraw = await tool.execute({ action: 'withdraw', kind: 'approval', id: mail.id })
  assert.equal(withdraw.ok, false)
  assert.equal(withdraw.code, 'not-cancellable')
  const cancel = await call(route, { method: 'POST', body: { action: 'cancel', id: `approval:${mail.id}` } })
  assert.equal(cancel.status, 409)
  assert.equal(cancel.body.ok, false)
  assert.equal(cancel.body.code, 'not-cancellable')
  const restore = await call(route, { method: 'POST', body: { action: 'restore', id: `approval:${mail.id}` } })
  assert.equal(restore.status, 409)
  assert.equal(restore.body.code, 'not-restorable')
  assert.equal(readApprovals(r, { now: NOW }).pending.length, 3, 'no route action cancels or changes a host approval')
  assert.equal(existsSync(artifactStorePath(r)), false, 'the refused actions still write nothing')

  decideApproval(r, { id: send.id, decision: 'decline', now: NOW })
  got = await call(route)
  assert.equal(got.body.artifacts.filter((a) => a.kind === 'approval').length, 2)
  assert.equal(got.body.artifacts.some((a) => a.id === `approval:${send.id}`), false)
  const later = new Date('2027-01-02T12:16:00Z')
  const expiredRoute = makeArtifactsRoute({ port: 3199, root: r, now: () => later })
  got = await call(expiredRoute)
  assert.equal(got.body.artifacts.filter((a) => a.kind === 'approval').length, 0)
})

function liveSession(id, { cwd, preset = 'hax', origin, running = false, events = [], title = '' } = {}) {
  return {
    id, running, title,
    header: { id, cwd, agentPreset: preset, createdAt: 1, ...(origin ? { origin } : {}) },
    readEvents: async () => events,
  }
}

function liveHost(r, { sessions = {}, cold = {}, running = [], tasks = {}, titles = {} } = {}) {
  const ctx = recordingCtx()
  const live = { ...sessions }
  const coldSessions = { ...cold }
  const runningIds = new Set(running)
  const sessionsService = { get: (id) => live[id] ?? undefined, list: () => Object.values(live) }
  const query = { readSession: async (id) => (coldSessions[id] ? { session: coldSessions[id].header, events: coldSessions[id].events ?? [] } : null) }
  const projections = { getProjections: (session) => ({ values: { 'haxjobs.task': tasks[session.id] ?? null } }) }
  const sessionTitle = { get: (session) => ({ title: titles[session.id] ?? session?.title ?? '' }) }
  const agents = { get: (id) => ({ status: runningIds.has(id) ? 'running' : 'idle' }) }
  ctx.get = (name) => ({ sessions: sessionsService, sessionQuery: query, sessionProjections: projections, sessionTitle, agents }[name] ?? null)
  return { ctx, live, coldSessions, runningIds, tasks, titles }
}

test('3E live: the tool shows this run, the route reads real running state, ending clears the live card and a decision stays for a look', async () => {
  const r = root()
  const events = [{ type: 'turn/start', data: { turn: 1 } }, { type: 'user/message', data: { content: 'Plan the week' } }]
  const host = liveHost(r, {
    sessions: { 'run-1': liveSession('run-1', { cwd: r, events, title: 'Plan the week' }) },
    running: ['run-1'],
  })
  apply(host.ctx, { root: r, now: NOW, workspace: r })
  const tool = host.ctx.toolsList.find((t) => t.name === 'artifact')
  const route = host.ctx.routes[0].handler
  const exec = { agent: { session: { header: { id: 'run-1' } } } }

  const out = await tool.execute({ kind: 'live', reason: 'asked' }, exec)
  assert.equal(out.ok, true)
  assert.equal(out.id, 'live:run-1')
  assert.equal(out.version, 1)
  assert.equal(out.active, true)
  assert.equal(out.trigger, 'asked')
  assert.equal(out.run_id, 'run-1')
  assert.equal(out.session_id, 'run-1')
  assert.equal(out.live.running, true)
  assert.equal(out.live.state, 'running')
  assert.equal(out.live.status, 'running')
  assert.equal(out.live.title, 'Plan the week')
  assert.equal(out.live.available, true)
  assert.deepEqual(out.links, [{ kind: 'run', id: 'run-1' }])
  assert.match(tool.output.render({}, out)[0].text, /live work is now shown in the conversation/)

  let got = await call(route)
  assert.equal(got.status, 200)
  let live = got.body.artifacts.find((a) => a.id === 'live:run-1')
  assert.ok(live)
  assert.equal(live.active, true)
  assert.equal(live.state, 'open')
  assert.equal(live.live.running, true)
  assert.equal(live.live.title, 'Plan the week')
  assert.deepEqual(live.links, [{ kind: 'run', id: 'run-1' }])
  assert.equal(live.live.waiting, false)

  // id "current" updates the same record when the run has moved, and one run stays one record.
  host.tasks['run-1'] = { title: 'Plan the week', running: true, steps: [{ text: 'Read the first posting', status: 'in_progress' }, { text: 'Send the note', status: 'pending' }], ended: null }
  const moved = await tool.execute({ kind: 'live', id: 'current', reason: 'asked' }, exec)
  assert.equal(moved.ok, true)
  assert.equal(moved.outcome, 'update')
  assert.equal(moved.id, 'live:run-1')
  assert.equal(moved.version, 2)
  assert.equal(moved.live.current, 'Read the first posting')
  assert.deepEqual(moved.live.steps, [{ text: 'Read the first posting', status: 'in_progress' }, { text: 'Send the note', status: 'pending' }])
  assert.equal(readArtifactStore(r).records.filter((x) => x.id === 'live:run-1').length, 1)

  // The run stops with an error: an asked run leaves the conversation with no ghost.
  host.runningIds.delete('run-1')
  host.tasks['run-1'] = { title: 'Plan the week', running: false, steps: [], ended: { reason: 'error' } }
  host.live['run-1'].readEvents = async () => [{ type: 'turn/start', data: { turn: 1 } }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'error' } } }]
  got = await call(route)
  live = got.body.artifacts.find((a) => a.id === 'live:run-1')
  assert.equal(live.active, false, 'an asked run that stopped leaves the conversation')
  assert.equal(live.live.running, false)
  assert.equal(live.live.state, 'stopped')
  assert.equal(live.live.attention, true)
  assert.equal(live.live.ended.reason, 'error')

  // A decision card stays in the conversation while the stopped run needs a look.
  const decided = await tool.execute({ kind: 'live', reason: 'decision' }, exec)
  assert.equal(decided.ok, true)
  assert.equal(decided.outcome, 'update')
  assert.equal(decided.version, 3)
  assert.equal(decided.active, true)
  assert.equal(decided.live.attention, true)
  assert.equal(decided.live.running, false)
  got = await call(route)
  live = got.body.artifacts.find((a) => a.id === 'live:run-1')
  assert.equal(live.active, true)
  assert.equal(live.state, 'open')
  assert.equal(live.trigger, 'decision')

  // Retried and completed normally: it leaves the conversation.
  host.tasks['run-1'] = { title: 'Plan the week', running: false, steps: [], ended: { reason: 'completed' } }
  host.live['run-1'].readEvents = async () => [{ type: 'turn/start', data: { turn: 1 } }, { type: 'turn/end', data: { turn: 1, reason: { kind: 'completed' } } }]
  got = await call(route)
  live = got.body.artifacts.find((a) => a.id === 'live:run-1')
  assert.equal(live.active, false)
  assert.equal(live.live.attention, false)

  const cancel = await call(route, { method: 'POST', body: { action: 'cancel', id: 'live:run-1' } })
  assert.equal(cancel.status, 409)
  assert.equal(cancel.body.code, 'not-cancellable')
  const restore = await call(route, { method: 'POST', body: { action: 'restore', id: 'live:run-1' } })
  assert.equal(restore.status, 409)
  assert.equal(restore.body.code, 'not-restorable')
  const restoreVersion = await call(route, { method: 'POST', body: { action: 'restore_version', id: 'live:run-1', version: 1 } })
  assert.equal(restoreVersion.status, 409)
  assert.equal(restoreVersion.body.code, 'not-restorable')
  assert.equal(readArtifactStore(r).traces.length, 0, 'live actions add no cancellation trace')
  for (const cleanup of host.ctx.cleanups) cleanup?.()
})

test('3E live resolver: root Hax in this workspace only, cold runs resolve for a look, and missing services refuse explicit ids', async () => {
  const r = root()
  const events = [
    { type: 'turn/start', data: { turn: 1 } },
    { type: 'user/message', data: { content: 'Sweep the boards' } },
    { type: 'todo/write', data: { todos: [{ content: 'Read boards', status: 'in_progress' }] } },
    { type: 'turn/end', data: { turn: 1, reason: { kind: 'error' } } },
  ]
  const host = liveHost(r, {
    sessions: {
      'run-1': liveSession('run-1', { cwd: r, title: 'Live run' }),
      'sub-1': liveSession('sub-1', { cwd: r, origin: 'subagent' }),
      'side-1': liveSession('side-1', { cwd: r, origin: 'side' }),
      'track-1': liveSession('track-1', { cwd: r, preset: 'hax-track-ai' }),
      'other-1': liveSession('other-1', { cwd: '/tmp/somewhere-else' }),
    },
    cold: { 'cold-1': { header: { id: 'cold-1', cwd: r, agentPreset: 'hax', createdAt: 1 }, events } },
    tasks: { 'run-1': { title: 'Projected title', running: true, steps: [{ text: 'Read boards', status: 'in_progress' }, { text: 'Send a note', status: 'pending' }], ended: null } },
    running: ['run-1'],
    titles: { 'run-1': 'Service title' },
  })
  const resolver = createLiveResolver({ ctx: host.ctx, root: r, workspace: r })
  const live = await resolver('run-1')
  assert.equal(live.ok, true)
  assert.equal(live.title, 'Service title')
  assert.equal(live.running, true)
  assert.equal(live.state, 'running')
  assert.equal(live.exists, true)
  assert.equal(live.attention, false)
  assert.equal(live.current, 'Read boards')
  assert.deepEqual(live.steps, [{ text: 'Read boards', status: 'in_progress' }, { text: 'Send a note', status: 'pending' }])

  const cold = await resolver('cold-1')
  assert.equal(cold.ok, true)
  assert.equal(cold.sessionId, 'cold-1')
  assert.equal(cold.title, 'Sweep the boards')
  assert.equal(cold.running, false)
  assert.equal(cold.exists, true)
  assert.equal(cold.attention, true)
  assert.equal(cold.state, 'stopped')
  assert.equal(cold.ended.reason, 'error')
  assert.deepEqual(cold.steps, [{ text: 'Read boards', status: 'in_progress' }])

  assert.equal((await resolver('sub-1')).code, 'not-hax')
  assert.equal((await resolver('side-1')).code, 'not-hax')
  assert.equal((await resolver('track-1')).code, 'not-hax', 'a track agent run is never a root Hax run')
  assert.equal((await resolver('other-1')).code, 'foreign')
  assert.equal((await resolver('run-9')).code, 'missing')
  assert.equal((await resolver('bad id')).code, 'invalid')
  const noServices = createLiveResolver({ ctx: {}, root: r, workspace: r })
  assert.equal((await noServices('run-1')).code, 'unavailable')
  assert.deepEqual(foldLiveEvents(events), { openTurn: false, endedReason: 'error', steps: [{ text: 'Read boards', status: 'in_progress' }], firstUser: 'Sweep the boards' })
  assert.equal(foldLiveEvents([{ type: 'turn/start', data: { turn: 1 } }]).openTurn, true)

  const refusedHost = liveHost(r, { sessions: { 'sub-1': liveSession('sub-1', { cwd: r, origin: 'subagent' }) } })
  apply(refusedHost.ctx, { root: r, now: NOW, workspace: r })
  const refusedTool = refusedHost.ctx.toolsList.find((t) => t.name === 'artifact')
  const exec = { agent: { session: { header: { id: 'hax-1' } } } }
  const sub = await refusedTool.execute({ kind: 'live', id: 'sub-1', reason: 'asked' }, exec)
  assert.equal(sub.ok, false)
  assert.equal(sub.code, 'not-hax')
  assert.match(refusedTool.output.render({}, sub)[0].text, /^No card was shown:/)
  const absent = await refusedTool.execute({ kind: 'live', id: 'run-9', reason: 'asked' }, exec)
  assert.equal(absent.ok, false)
  assert.equal(absent.code, 'missing')
  assert.equal(existsSync(artifactStorePath(r)), false, 'refused live runs write nothing')

  // A host without the sessions service refuses an explicit run but still lets this run show itself.
  const bare = recordingCtx()
  apply(bare, { root: r, now: NOW, workspace: r })
  const bareTool = bare.toolsList.find((t) => t.name === 'artifact')
  const explicit = await bareTool.execute({ kind: 'live', id: 'run-1', reason: 'asked' }, exec)
  assert.equal(explicit.ok, false)
  assert.equal(explicit.code, 'unavailable')
  const current = await bareTool.execute({ kind: 'live', reason: 'asked' }, exec)
  assert.equal(current.ok, true)
  assert.equal(current.id, 'live:hax-1')
  assert.equal(current.live.running, true)
  assert.equal(current.live.available, false)
  for (const cleanup of refusedHost.ctx.cleanups) cleanup?.()
  for (const cleanup of bare.cleanups) cleanup?.()
})

test('3E watch and start: one real watch control shows only while needed, refused when fine, and start stays refused', async () => {
  const r = root()
  const ctx = recordingCtx()
  apply(ctx, { root: r, now: NOW })
  const tool = ctx.toolsList.find((t) => t.name === 'artifact')
  const route = ctx.routes[0].handler
  const exec = { agent: { session: { header: { id: 'hax-1' } } } }

  let got = await call(route)
  assert.equal(got.status, 200)
  assert.equal(got.body.artifacts.some((a) => a.kind === 'watch'), false)
  const refused = await tool.execute({ kind: 'watch', reason: 'asked' }, exec)
  assert.equal(refused.ok, false)
  assert.equal(refused.code, 'no-control')
  assert.match(refused.reason, /open the watch/i)
  assert.match(tool.output.render({}, refused)[0].text, /^No card was shown:/)

  const start = await tool.execute({ kind: 'start', reason: 'asked' }, exec)
  assert.equal(start.ok, false)
  assert.equal(start.code, 'not-artifact')
  assert.match(start.message, /Start is the empty conversation card, not an artifact/)
  assert.match(tool.output.render({}, start)[0].text, /^No card was shown:/)

  setUserSettings(r, { watch: { schedule: false } }, { now: NOW, by: 'owner' })
  got = await call(route)
  let watch = got.body.artifacts.find((a) => a.kind === 'watch')
  assert.ok(watch)
  assert.equal(watch.id, 'watch:active')
  assert.equal(watch.title, 'Watch paused')
  assert.equal(watch.control, 'resume')
  assert.equal(watch.active, true)
  assert.equal(watch.snapshot.schedule, false)
  assert.equal(watch.snapshot.paused, true)
  assert.deepEqual(watch.snapshot.hours, [8, 20])
  assert.deepEqual(watch.snapshot.times, ['08:00', '20:00'])
  assert.equal(watch.snapshot.zone, 'Europe/London')
  assert.deepEqual(watch.links, [{ kind: 'watch', id: 'active' }])
  assert.equal(existsSync(artifactStorePath(r)), false, 'the watch is never stored')

  const shown = await tool.execute({ kind: 'watch', reason: 'asked' }, exec)
  assert.equal(shown.ok, true)
  assert.equal(shown.id, 'watch:active')
  assert.equal(shown.title, 'Watch paused')
  assert.equal(shown.control, 'resume')
  assert.equal(shown.active, true)
  assert.match(shown.message, /Watch paused is shown in the conversation/)
  const cancel = await call(route, { method: 'POST', body: { action: 'cancel', id: 'watch:active' } })
  assert.equal(cancel.status, 409)
  assert.equal(cancel.body.code, 'not-cancellable')
  const restore = await call(route, { method: 'POST', body: { action: 'restore', id: 'watch:active' } })
  assert.equal(restore.status, 409)
  assert.equal(restore.body.code, 'not-restorable')

  setUserSettings(r, { watch: { schedule: true } }, { now: NOW, by: 'owner' })
  writeScheduleState(r, { last_slot: '2027-01-02T08', last_at: '2027-01-02T08:00:00Z', last_ok: false, found: null, morning_id: null })
  got = await call(route)
  watch = got.body.artifacts.find((a) => a.kind === 'watch')
  assert.ok(watch)
  assert.equal(watch.title, 'Watch needs a look')
  assert.equal(watch.control, 'retry')
  assert.equal(watch.snapshot.last_ok, false)
  assert.equal(watch.snapshot.last_run, '2027-01-02T08:00:00Z')
  const retry = await tool.execute({ kind: 'watch', reason: 'decision' }, exec)
  assert.equal(retry.ok, true)
  assert.equal(retry.control, 'retry')
  assert.match(retry.message, /open the watch and retry/)

  writeScheduleState(r, { last_slot: '2027-01-02T20', last_at: '2027-01-02T20:00:00Z', last_ok: true, found: 1, morning_id: null })
  got = await call(route)
  assert.equal(got.body.artifacts.some((a) => a.kind === 'watch'), false, 'no watch ghost once the watch is fine')
  assert.equal((await tool.execute({ kind: 'watch', reason: 'asked' }, exec)).code, 'no-control')
  assert.equal(existsSync(artifactStorePath(r)), false)
  for (const cleanup of ctx.cleanups) cleanup?.()
})
