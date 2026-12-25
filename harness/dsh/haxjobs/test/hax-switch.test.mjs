// Plan 033: the Hax switch. Hax is DSH's conversation panel on the lead/home talk; the folded report sits at the top
// of Hax from existing reads only; New session becomes the lead talk when the person starts using it; an inspected
// run does not replace the lead talk. The keeper is pure over injected observers so it is tested on fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHomeKeeper } from '../hj-shell/app/home.js'
import { shapeReport } from '../hj-shell/app/report.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

function snapshot(initial) {
  let state = initial
  const listeners = new Set()
  return {
    getSnapshot: () => state,
    subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener) },
    set: (next) => { state = next; for (const listener of [...listeners]) listener() },
  }
}

function keeperFor({ main = 'run', home = 'home', notes = [], storage = undefined } = {}) {
  const workspaces = snapshot({
    phase: 'ready',
    items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['home', 'blank', 'run'] }],
    archivedSessionIds: [],
  })
  const sessions = snapshot({
    byId: {
      home: { id: 'home', blank: false, updatedAt: 5 },
      blank: { id: 'blank', blank: true, updatedAt: 4 },
      run: { id: 'run', blank: false, updatedAt: 3 },
    },
  })
  const mark = (mainId, byId) => {
    const next = {}
    for (const [id, summary] of Object.entries(byId ?? sessions.getSnapshot().byId)) {
      next[id] = { ...summary, retainedBy: id === mainId ? { mainView: 1 } : {} }
    }
    sessions.set({ byId: next })
  }
  mark(main)
  const calls = []
  const selected = []
  const homeState = { id: null, chosen() { return this.id }, choose(id) { this.id = id } }
  const keeper = createHomeKeeper({
    workspace: '/p',
    sessionsList: () => sessions,
    workspacesList: () => workspaces,
    uiWorkspace: () => ({
      openSession: (id) => { calls.push(['open', id]); mark(id) },
      startSession: (id) => { calls.push(['start', id]) },
    }),
    selectConversation: () => selected.push(null),
    isConversationActive: () => true,
    loadHome: async () => home,
    noteHome: async (id) => { notes.push(id); return {} },
    homeSession: homeState,
    ...(storage ? { storage } : {}),
    restoreWaitMs: 20,
  })
  return { keeper, sessions, workspaces, calls, selected, homeState, notes, mark }
}

test('033 Hax switch: on load the noted home opens over a restored run, and the inspected run keeps the lead talk', async () => {
  const { keeper, calls, selected, homeState, mark } = keeperFor()
  keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.deepEqual(calls, [['open', 'home']], 'the home session is opened over the run DSH restored')
  assert.equal(homeState.chosen(), 'home')
  assert.deepEqual(selected, [], 'boot does not steal the conversation panel from another place')

  // Inspecting a run from Track team or Under the desk changes DSH's main view, not the lead talk.
  mark('run')
  calls.length = 0
  await keeper.openHax()
  assert.deepEqual(calls, [['open', 'home']], 'clicking Hax returns to the lead talk')
  keeper.stop()
})

test('033 Hax switch: a lost host note falls back to the lead talk kept in this browser', async () => {
  const store = new Map()
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => { store.set(key, value) } }
  // First visit: the host notes the lead talk; the browser keeps it too, per person folder.
  const first = keeperFor({ main: 'home', home: 'home', storage })
  first.keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.equal(store.get('haxjobs.home./p'), 'home', 'the lead talk is stored per person folder')
  first.keeper.stop()
  // A restarted server has forgotten its in-memory note; the browser still knows the lead talk and opens it over the run.
  const second = keeperFor({ home: null, storage })
  second.keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.deepEqual(second.calls, [['open', 'home']], 'the stored lead talk opens over the restored run')
  assert.equal(second.homeState.chosen(), 'home')
  second.keeper.stop()
})

test('033 Hax switch: clicking Hax while the home is already main only reveals the conversation; New session becomes home when used', async () => {
  const { keeper, sessions, calls, selected, homeState, notes, mark } = keeperFor({ main: 'home' })
  keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.deepEqual(calls, [], 'no extra openSession when the home is already the main view')
  assert.equal(homeState.chosen(), 'home')

  calls.length = 0
  await keeper.openHax()
  assert.deepEqual(selected, [null], 'Hax selects DSH\'s conversation panel')
  assert.deepEqual(calls, [], 'already on the home session, so no session open is needed')

  // DSH's New session starts a blank main view; opening it does not replace the lead talk until the person sends.
  mark('blank')
  assert.equal(homeState.chosen(), 'home')
  const byId = sessions.getSnapshot().byId
  mark('blank', { ...byId, blank: { ...byId.blank, blank: false, updatedAt: 9 } })
  await new Promise((resolve) => setTimeout(resolve, 5))
  assert.equal(homeState.chosen(), 'blank', 'the used New session becomes the lead talk')
  assert.deepEqual(notes, ['blank'], 'and is noted to the host as home')
  keeper.stop()
})

test('033 Hax switch: with no home note the restored Hax session is chosen and noted; a dead note is replaced, never opened', async () => {
  const { keeper, calls, homeState, notes } = keeperFor({ main: 'run', home: null })
  keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.deepEqual(calls, [], 'no home to open')
  assert.equal(homeState.chosen(), 'run', 'the restored session becomes the lead talk')
  assert.deepEqual(notes, ['run'], 'and is noted')
  keeper.stop()
  const dead = keeperFor({ main: 'run', home: 'gone' })
  dead.keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 15))
  assert.deepEqual(dead.calls, [], 'a dead home is never opened')
  assert.equal(dead.homeState.chosen(), 'run')
  dead.keeper.stop()
})

test('Plan 033 one Hax: boot waits for the session list to be ready, then opens the noted home over a restored blank', async () => {
  const workspaces = snapshot({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['blank', 'haxjobs-home'] }], archivedSessionIds: [] })
  const sessions = snapshot({
    phase: 'pending',
    byId: { blank: { id: 'blank', blank: true, updatedAt: 9, retainedBy: { mainView: 1 } } },
  })
  const calls = []
  const homeState = { id: null, chosen() { return this.id }, choose(id) { this.id = id } }
  const keeper = createHomeKeeper({
    workspace: '/p', sessionsList: () => sessions, workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: (id) => calls.push(['open', id]), startSession: (workspaceId) => calls.push(['start', workspaceId]) }),
    selectConversation: () => {}, isConversationActive: () => true,
    loadHome: async () => 'haxjobs-home', noteHome: async () => ({}), homeSession: homeState,
    restoreWaitMs: 500,
  })
  keeper.touch()
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(calls, [], 'no blank chat started while the list is still arriving')
  assert.equal(homeState.chosen(), null)
  sessions.set({
    phase: 'ready',
    byId: {
      blank: { id: 'blank', blank: true, updatedAt: 9, retainedBy: { mainView: 1 } },
      'haxjobs-home': { id: 'haxjobs-home', blank: false, updatedAt: 5, cwd: '/p', retainedBy: {} },
    },
  })
  await new Promise((resolve) => setTimeout(resolve, 20))
  assert.deepEqual(calls, [['open', 'haxjobs-home']], 'the noted home opens once the list is ready')
  assert.equal(homeState.chosen(), 'haxjobs-home')
  keeper.stop()
})

test('Plan 033 one Hax: a noted home in the person folder is alive before the workspace item lists it', () => {
  const workspaces = snapshot({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: [] }], archivedSessionIds: [] })
  const sessions = snapshot({ phase: 'ready', byId: { 'haxjobs-home': { id: 'haxjobs-home', blank: false, cwd: '/p', updatedAt: 3, retainedBy: {} } } })
  const keeper = createHomeKeeper({
    workspace: '/p', sessionsList: () => sessions, workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: () => {}, startSession: () => {} }),
    selectConversation: () => {}, isConversationActive: () => true,
    loadHome: async () => null, noteHome: async () => ({}),
    homeSession: { id: null, chosen() { return this.id }, choose(id) { this.id = id } },
  })
  assert.equal(keeper.alive('haxjobs-home'), true, 'the home note names a lead session in this folder even before the workspace row catches up')
  assert.equal(keeper.alive('gone'), false)
  keeper.stop()
})

test('033 Hax switch: the morning moved to the hub; the old folded report seat is gone and report.js keeps its pure shaper', () => {
  const entry = src('entry.jsx')
  const report = src('Report.jsx')
  const shape = src('report.js')
  const css = src('report.css')
  assert.doesNotMatch(entry, /conversation\.hero\.frame|ReportFrame/, 'the report seat is no longer registered in Hax')
  assert.match(src('v3/Hub.jsx'), /heroContent\(/, 'Plan 047: the hero speaks the headline Hax writes, or the top need')
  assert.match(src('v3/hub.js'), /export function openingLine/)
  assert.match(report, /export function ReportFrame\(\{ hero = false, children \}\)/)
  assert.match(report, /<ReportLine hero=\{hero\} \/>/)
  assert.match(report, /\{children\}/)
  assert.match(report, /<details className="hj-report">/)
  assert.ok(!/<details className="hj-report"[^>]*\bopen\b/.test(report), 'the report starts folded')
  assert.match(report, /useV3\(\)/)
  assert.match(report, /loadV3\(\)/)
  assert.match(report, /reloadV3\(\['watch', 'foryou', 'today', 'jobsNew', 'wayin'\]\)/)
  assert.match(report, /shapeReport\(\{/)
  assert.match(report, /state\.data\.watch/)
  assert.match(report, /state\.data\.foryou/)
  assert.match(report, /state\.data\.today/)
  assert.match(report, /state\.data\.jobsNew/)
  assert.match(report, /state\.data\.wayin/)
  assert.match(shape, /import \{ shapeForyou \} from '\.\/foryou\.js'/)
  for (const read of ['watch', 'foryou', 'today', 'jobsNew']) assert.ok(shape.includes(read), `report reads ${read}`)
  assert.match(shape, /network/)
  assert.match(report, /wayin/)
  assert.ok(!/morning_build|Build today's morning|Watch tower|morning dashboard/i.test(report), 'no morning dashboard or build card')
  assert.ok(!report.includes('\u2014') && !shape.includes('\u2014') && !css.includes('\u2014'), 'no em dashes in the report seat')
  assert.match(css, /--dsw-alias-/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colours in report.css')
  const bare = report.replace(/^\s*\/\/.*$/gm, '') + css.replace(/\/\*[\s\S]*?\*\//g, '')
  assert.ok(!/card|dashboard/i.test(bare), 'no card or dashboard')
})

test('033 Hax switch: shapeReport keeps the three zero states distinct and invents no numbers', () => {
  const loading = shapeReport({ loaded: false })
  assert.equal(loading.state, 'loading')
  assert.equal(loading.summary, 'reading…')
  assert.equal(loading.lines.length, 0)

  const none = shapeReport({ loaded: true })
  assert.equal(none.state, 'not_yet')
  assert.equal(none.summary, 'no report yet')
  assert.equal(none.lines.length, 0)
  assert.equal(none.found, null)
  assert.equal(none.needs, 0)

  const lookedNothing = shapeReport({
    watch: { last_day: '2026-12-15', last_run_when: '08:00', last_found: 0, today: { record: { found: 0, read: { boards: 2 } } } },
    foryou: { needs: [], updates: [], counts: { needs: 0, urgent: 0, updates_unread: 0 } },
    loaded: true,
  })
  assert.equal(lookedNothing.state, 'quiet')
  assert.equal(lookedNothing.summary, 'nothing new since the last look')
  assert.equal(lookedNothing.lines[0].label, 'The watch today')
  assert.match(lookedNothing.lines[0].text, /^0 new roles in today's inbox from 2 boards$/)

  const waiting = shapeReport({
    watch: { today: { record: { found: 3, read: { boards: 12 } } } },
    foryou: { needs: [{ id: 'a', urgent: true }, { id: 'b' }], updates: [{ id: 'u', read: false }], counts: { needs: 2, urgent: 1, updates_unread: 1 } },
    today: { report: { roles: { found: 2, fit: ['Acme (Analyst)'], maybe: 1, passed: 0 }, replies: { total: 1, interviews: ['Beta'], rejections: [], acknowledged: [] }, sent: ['Gamma'] } },
    jobsNew: { rows: [{ company: 'Acme', role: 'Analyst' }] },
    loaded: true,
  })
  assert.equal(waiting.state, 'waiting')
  assert.match(waiting.summary, /3 new roles/)
  assert.match(waiting.summary, /2 things need you/)
  assert.ok(waiting.lines.some((line) => line.key === 'needs' && line.text === '2 things, 1 urgent'))
  assert.ok(waiting.lines.some((line) => line.key === 'replies' && /interviews: Beta/.test(line.text)))
  assert.ok(waiting.lines.some((line) => line.key === 'sent' && /Gamma/.test(line.text)))
  assert.ok(waiting.lines.some((line) => line.key === 'jobs' && /1 new role: Acme \(Analyst\)/.test(line.text)))
})

test('034 S4: shapeReport says who Network is talking to and which way-ins are overdue', () => {
  const r = shapeReport({
    network: { ways: [
      { app_id: 'a', company: 'Acme', state: 'open', talking: true, talking_names: ['Ada Example'], overdue: false },
      { app_id: 'b', company: 'Beta', state: 'open', talking: false, overdue: true },
      { app_id: 'c', company: 'Gamma', state: 'binned', overdue: false },
    ] },
    loaded: true,
  })
  const line = r.lines.find((x) => x.key === 'jobpeople')
  assert.ok(line, 'a Network line')
  assert.equal(line.label, 'Job people')
  assert.match(line.text, /talking to Ada Example at Acme/)
  assert.match(line.text, /1 job with people to find/)
  assert.match(r.summary, /1 company talking/)
  assert.equal(r.state, 'changed')
})

test('033 check-new-jobs: Hax\'s report says how many jobs were checked from the watch and what came of it', () => {
  const r = shapeReport({
    watch: {
      today: { record: { found: 5, read: { boards: 8 } } },
      checks: {
        limit: 3, concurrency: 2, active_count: 1,
        active: { a: { state: 'running' } },
        today: { day: '2026-12-17', found: 5, checked: 3, worth_applying: 1, worth_a_look: 1, not_for_you: 1, failed: 0, put_aside_cheap: 1, left: 1, queued: 0, running: 0, waiting_ask: 0 },
        last: null,
      },
    },
    loaded: true,
  })
  const line = r.lines.find((x) => x.key === 'checks')
  assert.ok(line)
  assert.equal(line.label, 'Roles checked')
  assert.equal(line.text, '3 roles checked: 1 role worth applying, 1 role worth a look, 1 role not for you; 1 role put aside without a check; 1 role left to check; 1 role checking now')
  assert.match(r.summary, /3 roles checked/)
  const failed = shapeReport({
    watch: { checks: { last: { checked: 0, failed: 2, put_aside_cheap: 0 } } },
    loaded: true,
  })
  assert.match(failed.lines.find((x) => x.key === 'checks').text, /2 roles could not be checked/)
  const none = shapeReport({ watch: { checks: { today: null, last: null, active_count: 0 } }, loaded: true })
  assert.equal(none.lines.some((x) => x.key === 'checks'), false)
})

test('033 distill: the closed report line says at most two changes and what waits on you', async () => {
  const { shapeReport } = await import('../hj-shell/app/report.js')
  const r = shapeReport({
    today: { report: { roles: { found: 5 }, replies: { total: 2 }, sent: ['Acme'] } },
    jobsNew: { rows: [{ app_id: 'a' }, { app_id: 'b' }] },
    foryou: { needs: [{ id: 'n1', text: 'Answer this' }], updates: [{ id: 'u1', text: 'x', read: false }] },
    loaded: true,
  })
  assert.ok(r.summary.split(' · ').length <= 3, r.summary)
  assert.doesNotMatch(r.summary, /update/)
})
