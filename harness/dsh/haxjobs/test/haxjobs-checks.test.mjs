// Plan 033 check-new-jobs: the host queue, the completion probe, the watch look hook and the For you op.
import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { planChecksForLook, readChecks, readChecksSummary, activeCheckItems, pendingAsk } from '../../../../hj/lib/checks.mjs'
import { parseOp, opArgs, makeOp, makeWatchRoute, startWatchScheduler, probeCheckSession } from '../hj-data/index.js'
import { createCheckRunner, checkOutcomeOf } from '../hj-data/check-runner.mjs'

const DAY = '2026-12-17'
const NOW = new Date('2026-12-17T08:05:00Z')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hj-checkhost-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'watch', 'inbox'), { recursive: true })
  mkdirSync(join(root, 'campaign', 'applications'), { recursive: true })
  return root
}

const role = (over = {}) => ({
  app_id: null, company: 'Acme', role: 'Data Analyst', url: 'https://jobs.example/acme-1', place: 'London',
  pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:acme', ...over,
})

function inbox(root, roles) {
  writeFileSync(join(root, 'campaign', 'watch', 'inbox', `${DAY}.json`), JSON.stringify({
    day: DAY, run: 'morning', at: `${DAY}T08:00:00Z`, read: { boards: 4, sites: 0, notices: 0 }, roles, dropped: [],
  }))
}

test('033 check-new-jobs: checks_start is a no-role instant op in parseOp, opArgs and listOps', () => {
  assert.deepEqual(parseOp({ op: 'checks_start' }), { op: 'checks_start' })
  assert.deepEqual(opArgs('plan', { op: 'checks_start' }), ['op', 'plan', 'checks_start', '--json'])
  const run = opArgs('run', { op: 'checks_start' })
  assert.equal(run[2], 'checks_start')
  assert.equal(run[run.indexOf('--by') + 1], 'owner')
})

test('033 check-new-jobs: the queue starts two at a time, finishes each session and moves on', async () => {
  const root = fixture()
  inbox(root, [
    role({ company: 'Acme', url: 'https://jobs.example/1' }),
    role({ company: 'Bravo', url: 'https://jobs.example/2' }),
    role({ company: 'Charlie', url: 'https://jobs.example/3' }),
  ])
  const plan = planChecksForLook(root, { day: DAY, now: NOW, beforeKeys: new Set() })
  assert.equal(plan.queued.length, 3)
  const created = []
  const prompts = []
  const done = new Map()
  const outcomes = new Map()
  const runner = createCheckRunner({
    root,
    now: () => NOW,
    create: async ({ title, agentPreset }) => {
      const sessionId = `haxjobs-check-${created.length + 1}`
      created.push({ sessionId, title, agentPreset })
      return { sessionId, agent: { followup: (m) => prompts.push({ sessionId, text: m.content[0].text }) } }
    },
    planCheck: async (appId) => ({ title: `Checking ${appId}`, prompt: `CHECK ${appId}` }),
    probe: async ({ sessionId }) => done.get(sessionId) ?? { done: false },
    outcomeOf: (_root, appId) => outcomes.get(appId) ?? null,
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, everyMs: 50,
  })
  const first = await runner.kick()
  assert.equal(first.started, 2)
  assert.equal(first.finished, 0)
  assert.equal(created.length, 2, 'never a burst: two sessions at most')
  assert.equal(prompts.length, 2)
  assert.match(prompts[0].text, /^CHECK 2026-12-17-/)
  assert.equal(created[0].title.startsWith('Checking 2026-12-17-'), true)
  const active = activeCheckItems(root)
  assert.deepEqual(active.map((e) => e.item.state), ['running', 'running', 'queued'])
  const firstApps = active.filter((e) => e.item.state === 'running').map((e) => e.item.app_id)
  const thirdApp = active.find((e) => e.item.state === 'queued').item.app_id
  done.set(created[0].sessionId, { done: true })
  done.set(created[1].sessionId, { done: true, failed: true, reason: 'the check stopped' })
  outcomes.set(firstApps[0], { verdict: 'APPLY', outcome: 'worth applying' })
  // The second running app has no outcome: it is recorded as could not be checked.
  const second = await runner.kick()
  assert.equal(second.finished, 2)
  assert.equal(second.started, 1, 'the next queued check starts when a slot frees')
  assert.equal(created.length, 3)
  let summary = readChecksSummary(root, { now: NOW })
  assert.deepEqual([summary.today.checked, summary.today.worth_applying, summary.today.failed], [1, 1, 1])
  assert.equal(summary.active_count, 1)
  done.set(created[2].sessionId, { done: true })
  outcomes.set(thirdApp, { verdict: 'MAYBE', outcome: 'worth a look' })
  const third = await runner.kick()
  assert.equal(third.finished, 1)
  summary = readChecksSummary(root, { now: NOW })
  assert.deepEqual([summary.today.checked, summary.today.worth_applying, summary.today.worth_a_look, summary.today.failed, summary.active_count], [2, 1, 1, 1, 0])
  runner.dispose()
})

test('033 check-new-jobs: the queue uses a track preset, survives a failed start and a gone session', async () => {
  const root = fixture()
  inbox(root, [
    role({ company: 'Acme', url: 'https://jobs.example/1' }),
    role({ company: 'Bravo', url: 'https://jobs.example/2' }),
  ])
  const plan = planChecksForLook(root, { day: DAY, now: NOW, beforeKeys: new Set() })
  const [one, two] = plan.look.items
  // Pretend the first was left running by an earlier process and is not live any more.
  const state = readChecks(root)
  state.looks.at(-1).items.find((i) => i.app_id === one.app_id).state = 'running'
  state.looks.at(-1).items.find((i) => i.app_id === one.app_id).sessionId = 'gone-session'
  state.looks.at(-1).items.find((i) => i.app_id === one.app_id).started_at = '2026-12-17T08:00:00Z'
  writeFileSync(join(root, 'campaign', 'watch', 'checks.json'), JSON.stringify(state, null, 2))
  const created = []
  const runner = createCheckRunner({
    root,
    now: () => NOW,
    create: async ({ title, agentPreset }) => {
      const sessionId = `s-${created.length + 1}`
      created.push({ sessionId, title, agentPreset })
      return { sessionId, agent: { followup: () => {} } }
    },
    planCheck: async (appId) => ({ title: `Checking ${appId}`, prompt: `CHECK ${appId}` }),
    trackPreset: async (track) => `hax-track-${track.id}`,
    probe: async ({ sessionId }) => sessionId === 'gone-session' ? { done: true, failed: true, reason: 'it stopped before it finished' } : { done: false },
    outcomeOf: () => null,
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, everyMs: 50,
  })
  await runner.kick()
  const after = readChecksSummary(root, { now: NOW })
  assert.equal(after.today.failed, 1, 'the gone session is marked failed')
  assert.equal(after.active_count, 1, 'the queued check starts')
  assert.equal(after.active[two.app_id].state, 'running')
  runner.dispose()
  // A start that throws marks only that item failed and moves to the next queued one.
  const root2 = fixture()
  inbox(root2, [role({ company: 'Acme', url: 'https://jobs.example/1' }), role({ company: 'Bravo', url: 'https://jobs.example/2' })])
  planChecksForLook(root2, { day: DAY, now: NOW, beforeKeys: new Set() })
  const starts = []
  const runner2 = createCheckRunner({
    root: root2, now: () => NOW,
    create: async ({ title }) => { starts.push(title); if (starts.length === 1) throw new Error('the host could not start a session'); return { sessionId: `ok-${starts.length}`, agent: { followup: () => {} } } },
    planCheck: async (appId) => ({ title: `Checking ${appId}`, prompt: `CHECK ${appId}` }),
    probe: async () => ({ done: false }), outcomeOf: () => null,
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, everyMs: 50,
  })
  await runner2.kick()
  const summary2 = readChecksSummary(root2, { now: NOW })
  assert.equal(summary2.today.failed, 1)
  assert.equal(summary2.active_count, 1)
  runner2.dispose()
})

test('033 check-new-jobs: probeCheckSession reads turn events and the agent status without starting a cold session', async () => {
  const ev = (type, data = {}) => ({ type, data, time: 1, seq: 1 })
  const session = (events) => ({ id: 's1', readEvents: async () => events })
  const s = session([ev('session/title', { title: 'Checking Acme' })])
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: null, agents: {}, sessions: { get: () => null } }), { done: true, failed: true, reason: 'it stopped before it finished' })
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: { session: s, status: 'running' }, agents: { turnBoundaryOf: () => ({ openTurnStartSeq: null }) } }), { done: false })
  const started = session([ev('turn/start', { turn: 1 })])
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: { session: started, status: 'running' }, agents: { turnBoundaryOf: () => ({ openTurnStartSeq: 0 }) } }), { done: false })
  const done = session([ev('turn/start', { turn: 1 }), ev('turn/end', { turn: 1, reason: { kind: 'completed' } })])
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: { session: done, status: 'idle' }, agents: { turnBoundaryOf: () => ({ openTurnStartSeq: null }) } }), { done: true })
  const failed = session([ev('turn/start', { turn: 1 }), ev('turn/end', { turn: 1, reason: { kind: 'error', error: { message: 'upstream failed' } } })])
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: { session: failed, status: 'idle' }, agents: {} }), { done: true, failed: true, reason: 'upstream failed' })
  const aborted = session([ev('turn/start', { turn: 1 }), ev('turn/end', { turn: 1, reason: { kind: 'aborted', reason: { kind: 'user' } } })])
  assert.deepEqual(await probeCheckSession({ sessionId: 's1', agent: { session: aborted, status: 'idle' }, agents: {} }), { done: true, failed: true, reason: 'the check was stopped' })
})

test('033 check-new-jobs: makeOp checks_start queues the finds and wakes the check runner', async () => {
  const root = fixture()
  writeFileSync(join(root, 'campaign', 'permissions.json'), JSON.stringify({ schema: 'hax.permissions/1', values: { find: 'ask' } }))
  inbox(root, [role({ company: 'Acme', url: 'https://jobs.example/1' })])
  planChecksForLook(root, { day: DAY, now: NOW, beforeKeys: new Set() })
  assert.equal(pendingAsk(root).count, 1)
  let kicks = 0
  const { runOp } = await import('../../../../hj/lib/ops.mjs')
  const hj = async (args) => {
    if (args[1] === 'plan') return { kind: 'instant', label: 'Check them', says: 'Check the new jobs from the watch' }
    return runOp(root, args[2], {}, { by: 'owner', model: 'haxjobs-app', now: NOW })
  }
  const handler = makeOp({ port: 3199, hj, checkRunner: { kick: async () => { kicks += 1 } } })
  const req = Readable.from([Buffer.from(JSON.stringify({ op: 'checks_start' }))])
  req.method = 'POST'
  req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  let resolve
  const done = new Promise((r) => { resolve = r })
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
  await handler(req, res)
  await done
  const body = JSON.parse(res.body)
  assert.equal(res.statusCode, 200)
  assert.equal(body.ok, true)
  assert.equal(body.op, 'checks_start')
  assert.equal(kicks, 1)
  assert.equal(body.checks.queued.length, 1)
  assert.equal(readChecksSummary(root, { now: NOW }).active_count, 1)
})

test('033 check-new-jobs: the watch route plans after the sweep and hands it the inbox keys from before the look', async () => {
  const root = fixture()
  inbox(root, [role({ company: 'Old Co', url: 'https://jobs.example/old' })])
  const seen = {}
  const run = async () => {
    inbox(root, [
      role({ company: 'Old Co', url: 'https://jobs.example/old' }),
      role({ company: 'New Co', url: 'https://jobs.example/new' }),
    ])
    return { ok: true, day: DAY, boards: 4, found: 2, took_ms: 5 }
  }
  const afterLook = async (out, ctx) => {
    seen.keys = [...ctx.beforeKeys]
    seen.run = ctx.run
    seen.now = ctx.now
    return { found: 1 }
  }
  const route = makeWatchRoute({ port: 3199, root, run, afterLook, now: () => NOW })
  const req = Readable.from([Buffer.from('{}')])
  req.method = 'POST'
  req.headers = { host: '127.0.0.1:3199', origin: 'http://127.0.0.1:3199', 'sec-fetch-site': 'same-origin' }
  let resolve
  const done = new Promise((r) => { resolve = r })
  const res = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(text) { this.body = text; resolve() } }
  await route(req, res)
  await done
  const body = JSON.parse(res.body)
  assert.equal(res.statusCode, 200)
  assert.deepEqual(body.watch, { ok: true, day: DAY, boards: 4, found: 2, took_ms: 5 })
  assert.deepEqual(body.checks, { found: 1 })
  assert.ok(seen.keys.some((k) => k.includes('/old')))
  assert.equal(seen.keys.some((k) => k.includes('/new')), false, 'keys are from before the sweep')
  assert.equal(seen.run, 'run_now')
  assert.equal(seen.now.toISOString(), NOW.toISOString())
})

test('033 check-new-jobs: the scheduler plans afterwards and before the 08:00 morning build', async () => {
  const root = fixture()
  inbox(root, [role({ company: 'Old Co', url: 'https://jobs.example/old' })])
  const order = []
  const seen = []
  const stop = startWatchScheduler({
    root, watchAuto: true, now: () => new Date('2026-12-17T08:00:30Z'),
    runSweep: async () => {
      order.push('sweep')
      inbox(root, [role({ company: 'Old Co', url: 'https://jobs.example/old' }), role({ company: 'New Co', url: 'https://jobs.example/new' })])
      return { ok: true, found: 2 }
    },
    afterLook: async (out, ctx) => { order.push('afterLook'); seen.push([...ctx.beforeKeys]) },
    build: async () => { order.push('morning'); return { id: DAY } },
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, everyMs: 50, log: () => {},
  })
  await new Promise((r) => setTimeout(r, 40))
  stop()
  assert.deepEqual(order, ['sweep', 'afterLook', 'morning'])
  assert.ok(seen[0].some((k) => k.includes('/old')))
  assert.equal(seen[0].some((k) => k.includes('/new')), false)
})

test('056: the watch scheduler reads the morning slot in the saved time zone', async () => {
  const root = fixture()
  writeFileSync(join(root, 'campaign', 'settings.json'), JSON.stringify({
    schema: 'hax.settings/1',
    place: { time_zone: 'Pacific/Auckland', country: 'New Zealand', currency: 'NZD' },
    waiting: { reply_days: 3 },
    watch: { schedule: true, hours: [8, 20], checks_per_look: 1 },
  }, null, 2) + '\n')
  const order = []
  const stop = startWatchScheduler({
    root, watchAuto: true, now: () => new Date('2026-06-17T20:00:30Z'),
    runSweep: async () => { order.push('sweep'); return { ok: true, found: 0 } },
    build: async () => { order.push('morning'); return { id: '2026-06-18' } },
    setTimer: () => ({ unref() {} }), clearTimer: () => {}, everyMs: 50, log: () => {},
  })
  await new Promise((r) => setTimeout(r, 40))
  stop()
  assert.deepEqual(order, ['sweep', 'morning'], '20:00 UTC is 08:00 in Auckland in June')
})
