// Plan 033: the Hax switch. Hax is DSH's conversation panel on the lead/home talk; New session becomes the lead talk
// when the person starts using it; an inspected run does not replace the lead talk. The keeper is pure over injected
// observers so it is tested on fixtures.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHomeKeeper } from '../hj-shell/app/home.js'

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
