// Plan 033: the quiet rollover. Hax's DSH session is replaced by itself at the first open of a new London day or when
// Hax's instructions change; the continuation context carries its handoff, the brief and For you without a message
// from the person; the new session becomes the lead talk; a running turn or a typed draft waits.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import {
  haxInstructionsStamp, londonDayOf, rolloverDecision, buildRolloverContext, rolloverContextMessage,
  listLeadSessions, makeRolloverRoute, makeAnswer, ROLLOVER_ROUTE,
} from '../hj-data/index.js'
import {
  draftState, rolloverDecision as clientRolloverDecision, readStoredBaseline, writeStoredBaseline, hasSessionDraft,
} from '../hj-shell/app/rollover.js'
import { createHomeKeeper } from '../hj-shell/app/home.js'

const plain = (value) => JSON.parse(JSON.stringify(value))
const snap = (initial) => {
  let state = initial
  const listeners = new Set()
  return {
    getSnapshot: () => state,
    subscribe: (l) => { listeners.add(l); return () => listeners.delete(l) },
    set: (next) => { state = next; for (const l of [...listeners]) l() },
  }
}

function callRoute(handler, { method = 'GET', body = null, url = ROLLOVER_ROUTE, headers = {} } = {}, port = 3199) {
  return new Promise(async (resolve) => {
    const req = Readable.from(method === 'POST' || body != null ? [Buffer.from(JSON.stringify(body ?? {}))] : [])
    req.method = method
    req.url = url
    req.headers = { host: `127.0.0.1:${port}`, origin: `http://127.0.0.1:${port}`, 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }
    const res = {
      statusCode: 0, headers: {},
      setHeader(k, v) { this.headers[k] = v },
      end(text) { resolve({ status: this.statusCode, body: JSON.parse(text) }) },
    }
    await handler(req, res)
  })
}

test('Plan 033 rollover: the instruction stamp follows the Hax bundle persona and patch', () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-stamp-'))
  try {
    mkdirSync(join(dir, 'harness', 'dsh', 'hax'), { recursive: true })
    writeFileSync(join(dir, 'harness', 'dsh', 'hax', 'persona.md'), 'persona one\n')
    writeFileSync(join(dir, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'patch one\n')
    const first = haxInstructionsStamp(dir)
    assert.match(first, /^[a-f0-9]{16}$/)
    assert.equal(haxInstructionsStamp(dir), first, 'the same files give the same stamp')
    writeFileSync(join(dir, 'harness', 'dsh', 'hax', 'persona.md'), 'persona two\n')
    const second = haxInstructionsStamp(dir)
    assert.notEqual(second, first, 'a persona edit changes the stamp')
    writeFileSync(join(dir, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'patch two\n')
    assert.notEqual(haxInstructionsStamp(dir), second, 'a patch edit changes the stamp')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('Plan 033 rollover: a new London day or changed instructions makes it due; the same day and stamp does not', () => {
  assert.equal(londonDayOf(Date.parse('2026-12-15T23:30:00Z')), '2026-12-15')
  assert.equal(londonDayOf(Date.parse('2026-12-16T00:30:00Z')), '2026-12-16', 'London midnight is UTC 00:30 in winter')
  const session = { id: 's1', day: '2026-12-15', instructions: 'old' }
  assert.deepEqual(rolloverDecision({ today: '2026-12-15', instructions: 'old', session }), { due: false, why: [] })
  assert.deepEqual(rolloverDecision({ today: '2026-12-16', instructions: 'old', session }), { due: true, why: ['day'] })
  assert.deepEqual(rolloverDecision({ today: '2026-12-15', instructions: 'new', session }), { due: true, why: ['instructions'] })
  assert.deepEqual(rolloverDecision({ today: '2026-12-16', instructions: 'new', session }), { due: true, why: ['day', 'instructions'] })
  assert.equal(rolloverDecision({ today: '2026-12-16', instructions: 'new', session: null }).due, false)
  // A session from before rollover carried its own stamp uses the browser baseline; without one it does not guess.
  assert.equal(rolloverDecision({ today: '2026-12-15', instructions: 'new', session: { day: '2026-12-15', instructions: null } }).due, false)
  assert.deepEqual(rolloverDecision({ today: '2026-12-15', instructions: 'new', session: { day: '2026-12-15', instructions: null }, since: 'old' }), { due: true, why: ['instructions'] })
})

test('Plan 033 rollover: the continuation context carries the handoff, brief and For you, bounded and not from the person', () => {
  const text = buildRolloverContext({
    today: '2026-12-16',
    why: ['day', 'instructions'],
    handoff: {
      doing: 'Packed OCS Rapid Response Cleaner ready for the owner to submit.',
      next: 'Owner opens SEND.md and submits by hand.',
      open_questions: ['How many paid hours a week?', 'What contract is it?'],
    },
    brief: {
      roles: { total: 421, to_send: 3, overdue: 2, waiting: 77 },
      steps_waiting: 80,
      inbox: { count: 0 },
      questions: [{ text: 'The application form was not opened.' }],
    },
    foryou: {
      counts: { needs: 6, urgent: 2, updates_unread: 0 },
      needsActive: [
        { title: 'Interview with OCS Group', urgent: true, when: 'Overdue 2 days' },
        { title: 'Send the email to Maya Chen', urgent: false },
      ],
    },
  })
  assert.match(text, /Continuation for Hax/)
  assert.match(text, /The person did not send this message/)
  assert.match(text, /Packed OCS Rapid Response Cleaner ready/)
  assert.match(text, /Owner opens SEND\.md and submits by hand/)
  assert.match(text, /How many paid hours a week\?/)
  assert.match(text, /Brief: total 421, to send 3, overdue 2, waiting 77, 80 steps waiting, inbox 0/)
  assert.match(text, /For you: 6 active needs, 2 urgent, 0 unread updates/)
  assert.match(text, /\[urgent\] Interview with OCS Group \(Overdue 2 days\)/)
  assert.match(text, /Send the email to Maya Chen/)
  const huge = buildRolloverContext({ handoff: { doing: 'x'.repeat(5000) } })
  assert.ok(huge.length <= 4000, 'the continuation context is bounded')
  const message = rolloverContextMessage({ text, today: '2026-12-16', instructions: 'abc', from: 'session-old', now: new Date('2026-12-16T08:00:00Z'), id: 'm1' })
  assert.equal(message.role, 'user')
  assert.equal(message.id, 'm1')
  assert.equal(message.source.kind, 'haxjobs-rollover')
  assert.notEqual(message.source.kind, 'user', 'never a fake message from the person')
  assert.equal(message.source.day, '2026-12-16')
  assert.equal(message.source.instructions, 'abc')
  assert.equal(message.source.from, 'session-old')
})

test('Plan 033 rollover: the lead line lists only DSH-created person chats and the current home, oldest first', () => {
  const ws = '/sb/ws'
  const records = [
    { header: { id: 'session-b', cwd: ws, createdAt: 200, agentPreset: 'hax' } },
    { header: { id: 'session-a', cwd: ws, createdAt: 100, agentPreset: 'hax' } },
    { header: { id: 'haxjobs-task', cwd: ws, createdAt: 300, agentPreset: 'hax' } },
    { header: { id: 'session-track', cwd: ws, createdAt: 400, agentPreset: 'hax-track-cleaning' } },
    { header: { id: 'session-sub', cwd: ws, createdAt: 500, origin: 'subagent' } },
    { header: { id: 'session-other', cwd: '/elsewhere', createdAt: 600 } },
  ]
  const list = listLeadSessions(records, { workspace: ws, homeId: 'haxjobs-home' })
  assert.deepEqual(list.map((row) => row.id), ['session-a', 'session-b'])
  const withHome = listLeadSessions([...records, { header: { id: 'haxjobs-home', cwd: ws, createdAt: 700, agentPreset: 'hax' } }], { workspace: ws, homeId: 'haxjobs-home' })
  assert.deepEqual(withHome.map((row) => row.id), ['session-a', 'session-b', 'haxjobs-home'])
})

test('Plan 033 rollover route: GET reports the day, instruction stamp, start facts and the lead line', async () => {
  const code = mkdtempSync(join(tmpdir(), 'roll-code-'))
  try {
    mkdirSync(join(code, 'harness', 'dsh', 'hax'), { recursive: true })
    writeFileSync(join(code, 'harness', 'dsh', 'hax', 'persona.md'), 'persona\n')
    writeFileSync(join(code, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'patch\n')
    const stamp = haxInstructionsStamp(code)
    const ws = '/sb/ws'
    const headers = {
      'session-old': { id: 'session-old', cwd: ws, createdAt: Date.parse('2026-12-15T10:00:00Z'), agentPreset: 'hax' },
      'session-today': { id: 'session-today', cwd: ws, createdAt: Date.parse('2026-12-16T09:00:00Z'), agentPreset: 'hax' },
    }
    const events = {
      'session-old': [{ type: 'user/message', data: { source: { kind: 'haxjobs-rollover', day: '2026-12-15', instructions: stamp } } }],
    }
    const keeper = { homeId: 'session-old', noteHome() {}, schedule() {} }
    const handler = makeRolloverRoute({
      port: 3199, keeper, workspace: ws, code,
      now: () => new Date('2026-12-16T08:00:00Z'),
      sessions: { get: () => undefined },
      sessionQuery: {
        readSession: async (id) => {
          if (!headers[id]) throw new Error('not found')
          return { session: headers[id], events: events[id] ?? [] }
        },
        listSessions: async () => [
          { header: headers['session-old'] }, { header: headers['session-today'] },
          { header: { id: 'haxjobs-run', cwd: ws, createdAt: 50, agentPreset: 'hax' } },
        ],
      },
      agents: { get: () => undefined },
    })
    const old = await callRoute(handler, { url: `${ROLLOVER_ROUTE}?session=session-old` })
    assert.equal(old.status, 200)
    assert.equal(old.body.today, '2026-12-16')
    assert.equal(old.body.instructions, stamp)
    assert.equal(old.body.session.day, '2026-12-15')
    assert.equal(old.body.session.instructions, stamp)
    assert.equal(old.body.due, true)
    assert.deepEqual(old.body.why, ['day'])
    assert.deepEqual(old.body.sessions.map((row) => row.id), ['session-old', 'session-today'])

    const today = await callRoute(handler, { url: `${ROLLOVER_ROUTE}?session=session-today` })
    assert.equal(today.body.due, false, 'today session with current instructions is current')
    const withSince = await callRoute(handler, { url: `${ROLLOVER_ROUTE}?session=session-today&since=0000000000000000` })
    assert.equal(withSince.body.due, true)
    assert.deepEqual(withSince.body.why, ['instructions'])
    assert.equal((await callRoute(handler, { url: `${ROLLOVER_ROUTE}?session=bad%20id` })).status, 400)
    assert.equal((await callRoute(handler, { url: `${ROLLOVER_ROUTE}?session=session-old`, headers: { origin: 'http://evil.test' } })).status, 403)
  } finally {
    rmSync(code, { recursive: true, force: true })
  }
})

test('Plan 033 rollover route: POST creates a fresh session with the continuation context, notes home and waits on turns', async () => {
  const code = mkdtempSync(join(tmpdir(), 'roll-code-'))
  try {
    mkdirSync(join(code, 'harness', 'dsh', 'hax'), { recursive: true })
    writeFileSync(join(code, 'harness', 'dsh', 'hax', 'persona.md'), 'persona\n')
    writeFileSync(join(code, 'harness', 'dsh', 'hax', 'cordis.patch.yml'), 'patch\n')
    const stamp = haxInstructionsStamp(code)
    const ws = '/sb/ws'
    const oldHeader = { id: 'session-old', cwd: ws, createdAt: Date.parse('2026-12-15T10:00:00Z'), agentPreset: 'hax' }
    let running = false
    let openTurn = false
    const appended = []
    const created = []
    const noted = []
    const scheduled = []
    const keeper = { homeId: 'session-old', noteHome: (id) => { noted.push(id); keeper.homeId = id }, schedule: (why) => { scheduled.push(why) } }
    const handler = makeRolloverRoute({
      port: 3199, keeper, workspace: ws, code,
      now: () => new Date('2026-12-16T08:00:00Z'),
      sessions: { get: () => undefined, flush: async () => true },
      sessionQuery: {
        readSession: async (id) => {
          if (id !== 'session-old') throw new Error('not found')
          return { session: oldHeader, events: [{ type: 'user/message', data: { source: { kind: 'haxjobs-rollover', day: '2026-12-15', instructions: stamp } } }] }
        },
        listSessions: async () => [],
      },
      agents: { get: () => ({ status: running ? 'running' : 'idle' }) },
      create: async (opts) => {
        created.push(opts)
        return { sessionId: 'session-new', agent: { session: { append: (type, data, intent) => { appended.push({ type, data, intent }); if (type === 'turn/start') openTurn = true; if (type === 'turn/end') openTurn = false } } } }
      },
      handoff: async () => ({ doing: 'Packing the OCS application', next: 'Owner sends it by hand', open_questions: ['Hours a week?'] }),
      brief: async () => ({ roles: { total: 10, to_send: 1, overdue: 1, waiting: 2 }, steps_waiting: 3, inbox: { count: 0 }, questions: [{ text: 'A brief question' }] }),
      foryou: async () => ({ counts: { needs: 2, urgent: 1, updates_unread: 0 }, needsActive: [{ title: 'Interview with OCS Group', urgent: true, when: 'Overdue 1 day' }] }),
    })
    running = true
    const waiting = await callRoute(handler, { method: 'POST', body: { sessionId: 'session-old' } })
    assert.equal(waiting.status, 200)
    assert.equal(waiting.body.rolled, false)
    assert.equal(waiting.body.wait, 'turn')
    assert.equal(created.length, 0, 'never while a turn is running')
    running = false
    const made = await callRoute(handler, { method: 'POST', body: { sessionId: 'session-old' } })
    assert.equal(made.status, 200)
    assert.equal(made.body.rolled, true)
    assert.equal(made.body.sessionId, 'session-new')
    assert.equal(made.body.from, 'session-old')
    assert.deepEqual(made.body.why, ['day'])
    assert.deepEqual(created, [{ lead: true }])
    assert.equal(appended.length, 1)
    assert.equal(appended[0].type, 'user/message')
    assert.equal(appended[0].intent.surfaceOp, 'append')
    assert.equal(appended[0].data.source.kind, 'haxjobs-rollover')
    assert.equal(appended[0].data.source.day, '2026-12-16')
    assert.equal(appended[0].data.source.instructions, stamp)
    assert.equal(appended[0].data.source.from, 'session-old')
    assert.match(appended[0].data.content[0].text, /Packing the OCS application/)
    assert.match(appended[0].data.content[0].text, /Interview with OCS Group/)
    assert.deepEqual(noted, ['session-new'], 'the new session becomes the lead talk')
    assert.deepEqual(scheduled, ['rollover'])
    // A second session started today with the new stamp is not due.
    const fresh = { id: 'session-new', cwd: ws, createdAt: Date.parse('2026-12-16T08:00:00Z'), agentPreset: 'hax' }
    const handlerForNew = makeRolloverRoute({
      port: 3199, keeper, workspace: ws, code, now: () => new Date('2026-12-16T08:05:00Z'),
      sessionQuery: { readSession: async () => ({ session: fresh, events: [] }), listSessions: async () => [] },
      agents: { get: () => undefined }, create: async () => { throw new Error('not due') },
      handoff: async () => null, brief: async () => null, foryou: async () => null,
    })
    const same = await callRoute(handlerForNew, { method: 'POST', body: { sessionId: 'session-new' } })
    assert.equal(same.body.rolled, false)
    assert.equal(same.body.reason, 'current')
    void openTurn
  } finally {
    rmSync(code, { recursive: true, force: true })
  }
})

test('Plan 033 rollover: an answer to a question in a cold old lead session resumes it and never steals home', async () => {
  const followed = []
  const oldAgent = { session: { header: { origin: undefined } }, followup: (m) => followed.push(m) }
  const handler = makeAnswer({
    port: 3199, agents: { get: () => undefined }, create: async () => { throw new Error('not needed') },
    resolveAgent: async (id) => (id === 'session-old' ? oldAgent : undefined),
    getHomeId: () => 'session-new',
    onHome: () => { throw new Error('an old session must not become home') },
  })
  const out = await callRoute(handler, { method: 'POST', body: { sessionId: 'session-old', text: 'Yes, do it' } }, 3199)
  assert.equal(out.status, 200)
  assert.equal(out.body.sessionId, 'session-old')
  assert.equal(followed.length, 1)
  assert.equal(followed[0].content[0].text, 'Yes, do it')
})

test('Plan 033 rollover client: draft parsing and stored instruction baselines', () => {
  assert.equal(draftState(JSON.stringify({ draft: { text: 'hello', references: [] } })).has, true)
  assert.equal(draftState(JSON.stringify({ draft: { text: '', references: [{ ref: 'x' }] } })).has, true, 'a reference is a draft')
  assert.equal(draftState(JSON.stringify({ draft: { text: '  ', references: [] } })).has, false)
  assert.equal(draftState('a plain draft').has, true)
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }
  writeStoredBaseline(storage, '/p', 's1', 'h1')
  assert.deepEqual(readStoredBaseline(storage, '/p', 's1'), { instructions: 'h1' })
  assert.equal(readStoredBaseline(storage, '/p', 's2'), null)
  storage.setItem('dsh.conversation.s1', JSON.stringify({ draft: { text: 'typing' } }))
  assert.equal(hasSessionDraft(storage, 's1'), true)
  assert.equal(hasSessionDraft(storage, 's2'), false)
  assert.deepEqual(clientRolloverDecision({ today: '2026-12-16', instructions: 'h2', session: { day: '2026-12-15', instructions: 'h1' } }), { due: true, why: ['day', 'instructions'] })
  assert.deepEqual(clientRolloverDecision({ today: '2026-12-16', instructions: 'h2', session: { day: '2026-12-16', instructions: null }, stored: { instructions: 'h1' } }), { due: true, why: ['instructions'] })
})

function keeperFor({ storage, loadRollover, rollOverLead, schedule }) {
  const workspaces = snap({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['home'] }], archivedSessionIds: [] })
  const sessions = snap({ byId: { home: { id: 'home', blank: false, updatedAt: 2, retainedBy: {} } } })
  const calls = []
  const selected = []
  const notes = []
  const homeState = { id: 'home', chosen() { return this.id }, choose(id) { this.id = id } }
  const keeper = createHomeKeeper({
    workspace: '/p', sessionsList: () => sessions, workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: (id) => calls.push(['open', id]), startSession: () => {} }),
    selectConversation: () => selected.push(null), isConversationActive: () => true,
    loadHome: async () => 'home', noteHome: async (id) => { notes.push(id); return { ok: true } },
    loadRollover, rollOverLead, homeSession: homeState, storage,
    schedule: schedule ?? ((fn) => ({ fn, unref() {} })), cancelSchedule: () => {},
    restoreWaitMs: 5,
  })
  return { keeper, calls, selected, notes, homeState, sessions }
}

test('Plan 033 rollover client: a new day rolls the lead over and the new session becomes the stored and host home', async () => {
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }
  const rolled = []
  const { keeper, calls, notes, homeState } = keeperFor({
    storage,
    loadRollover: async () => ({
      today: '2026-12-16', instructions: 'h2',
      session: { id: 'home', day: '2026-12-15', instructions: 'h1', running: false, openTurn: false },
      due: true, why: ['day'],
    }),
    rollOverLead: async (id, since) => {
      rolled.push([id, since])
      return { ok: true, rolled: true, sessionId: 'session-new', today: '2026-12-16', instructions: 'h2', why: ['day'] }
    },
  })
  const result = await keeper.checkRollover('home')
  assert.equal(result.rolled, true)
  assert.deepEqual(rolled, [['home', null]])
  assert.equal(homeState.chosen(), 'session-new')
  assert.equal(store.get('haxjobs.home./p'), 'session-new', 'the browser stored home follows')
  assert.deepEqual(notes, ['session-new'], 'the host home note follows')
  assert.deepEqual(calls, [['open', 'session-new']])
  assert.deepEqual(readStoredBaseline(storage, '/p', 'session-new'), { instructions: 'h2' })
  keeper.stop()
})

test('Plan 033 rollover client: a session without a start stamp records a baseline, then rolls when instructions change', async () => {
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }
  let current = 'h1'
  let rolls = 0
  const { keeper, homeState } = keeperFor({
    storage,
    loadRollover: async () => ({
      today: '2026-12-16', instructions: current,
      session: { id: 'home', day: '2026-12-16', instructions: null, running: false, openTurn: false },
      due: false, why: [],
    }),
    rollOverLead: async () => { rolls += 1; return { ok: true, rolled: true, sessionId: 'session-new', instructions: current, why: ['instructions'] } },
  })
  const first = await keeper.checkRollover('home')
  assert.equal(first.rolled, false)
  assert.deepEqual(readStoredBaseline(storage, '/p', 'home'), { instructions: 'h1' })
  current = 'h2'
  const second = await keeper.checkRollover('home')
  assert.equal(second.rolled, true)
  assert.equal(rolls, 1)
  assert.equal(homeState.chosen(), 'session-new')
  keeper.stop()
})

test('Plan 033 rollover client: a running turn or a typed draft waits, then rolls once clear', async () => {
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }
  let rollCalls = 0
  let scheduled = 0
  const dueState = {
    today: '2026-12-16', instructions: 'h2',
    session: { id: 'home', day: '2026-12-15', instructions: 'h2', running: false, openTurn: false },
    due: true, why: ['day'],
  }
  const { keeper, homeState } = keeperFor({
    storage,
    loadRollover: async () => dueState,
    rollOverLead: async () => { rollCalls += 1; return { ok: true, rolled: true, sessionId: 'session-new', today: '2026-12-16', instructions: 'h2', why: ['day'] } },
    schedule: () => { scheduled += 1; return { unref() {} } },
  })
  storage.setItem('dsh.conversation.home', JSON.stringify({ draft: { text: 'half typed', references: [] } }))
  const draft = await keeper.checkRollover('home')
  assert.equal(draft.rolled, false)
  assert.equal(draft.wait, 'draft')
  assert.equal(rollCalls, 0)
  assert.equal(scheduled, 1, 'a retry is armed while the draft is there')
  storage.setItem('dsh.conversation.home', JSON.stringify({ draft: { text: '', references: [] } }))
  // A running turn is reported by the host facts; no rollover request is sent.
  dueState.session.running = true
  const turn = await keeper.checkRollover('home')
  assert.equal(turn.rolled, false)
  assert.equal(turn.wait, 'turn')
  assert.equal(rollCalls, 0)
  dueState.session.running = false
  const done = await keeper.checkRollover('home')
  assert.equal(done.rolled, true)
  assert.equal(rollCalls, 1)
  assert.equal(homeState.chosen(), 'session-new')
  keeper.stop()
})

test('Plan 033 rollover client: nothing happens when the day and instructions are current, or no rollover service is passed', async () => {
  const store = new Map()
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }
  let rolls = 0
  const { keeper, homeState } = keeperFor({
    storage,
    loadRollover: async () => ({ today: '2026-12-16', instructions: 'h1', session: { id: 'home', day: '2026-12-16', instructions: 'h1', running: false, openTurn: false }, due: false, why: [] }),
    rollOverLead: async () => { rolls += 1; throw new Error('not due') },
  })
  const out = await keeper.checkRollover('home')
  assert.deepEqual(out, { rolled: false, due: false })
  assert.equal(rolls, 0)
  assert.equal(homeState.chosen(), 'home')
  keeper.stop()
  // Existing test harnesses pass no rollover service; the keeper stays compatible.
  const workspaces = snap({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['home'] }], archivedSessionIds: [] })
  const sessions = snap({ byId: { home: { id: 'home', blank: false, updatedAt: 2, retainedBy: {} } } })
  const homeState2 = { id: 'home', chosen() { return this.id }, choose(id) { this.id = id } }
  const plainKeeper = createHomeKeeper({
    workspace: '/p', sessionsList: () => sessions, workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: () => {}, startSession: () => {} }),
    selectConversation: () => {}, isConversationActive: () => true,
    loadHome: async () => 'home', noteHome: async () => ({}), homeSession: homeState2,
    storage, restoreWaitMs: 5,
  })
  assert.equal(await plainKeeper.checkRollover('home'), null)
  plainKeeper.stop()
})
