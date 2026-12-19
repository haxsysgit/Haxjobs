// Plan 033 S7: on a first run with no host note or browser-stored lead talk, Hax opens the newest DSH-created
// conversation (`session-*`) in the person's workspace, never a restored task run (`haxjobs-*`) or a blank session.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHomeKeeper } from '../hj-shell/app/home.js'

const snap = (initial) => {
  let state = initial
  const listeners = new Set()
  return { getSnapshot: () => state, subscribe: (l) => { listeners.add(l); return () => listeners.delete(l) }, set: (next) => { state = next; for (const l of [...listeners]) l() } }
}

test('033 home fallback: with no note, the newest session-* conversation opens over a newer haxjobs-* task run', async () => {
  const workspaces = snap({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['session-lead', 'haxjobs-task', 'blank', 'session-old'] }], archivedSessionIds: [] })
  const sessions = snap({ byId: {
    'session-lead': { id: 'session-lead', blank: false, updatedAt: 20, retainedBy: {} },
    'haxjobs-task': { id: 'haxjobs-task', blank: false, updatedAt: 30, retainedBy: {} },
    blank: { id: 'blank', blank: true, updatedAt: 40, retainedBy: { mainView: 1 } },
    'session-old': { id: 'session-old', blank: false, updatedAt: 10, retainedBy: {} },
  } })
  const calls = []
  const homeState = { id: null, chosen() { return this.id }, choose(id) { this.id = id } }
  const keeper = createHomeKeeper({
    workspace: '/p',
    sessionsList: () => sessions,
    workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: (id) => calls.push(['open', id]), startSession: () => calls.push(['start']) }),
    selectConversation: () => {},
    isConversationActive: () => true,
    loadHome: async () => null,
    noteHome: async () => ({}),
    homeSession: homeState,
    storage: { getItem: () => null, setItem: () => {} },
    restoreWaitMs: 15,
  })
  keeper.touch()
  await new Promise((r) => setTimeout(r, 25))
  assert.equal(homeState.chosen(), 'session-lead', 'the DSH-created conversation is the lead talk, not the newer task run')
  assert.deepEqual(calls, [['open', 'session-lead']], 'the lead talk opens over the blank/restored main view')
  keeper.stop()
})

test('033 home fallback: a stored lead talk still wins over the fallback', async () => {
  const workspaces = snap({ phase: 'ready', items: [{ workspaceId: 'w1', path: '/p', sessionIds: ['session-lead', 'session-stored'] }], archivedSessionIds: [] })
  const sessions = snap({ byId: {
    'session-lead': { id: 'session-lead', blank: false, updatedAt: 20, retainedBy: {} },
    'session-stored': { id: 'session-stored', blank: false, updatedAt: 10, retainedBy: {} },
  } })
  const calls = []
  const homeState = { id: null, chosen() { return this.id }, choose(id) { this.id = id } }
  const store = new Map([['haxjobs.home./p', 'session-stored']])
  const keeper = createHomeKeeper({
    workspace: '/p', sessionsList: () => sessions, workspacesList: () => workspaces,
    uiWorkspace: () => ({ openSession: (id) => calls.push(['open', id]), startSession: () => {} }),
    selectConversation: () => {}, isConversationActive: () => true,
    loadHome: async () => null, noteHome: async () => ({}), homeSession: homeState,
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => { store.set(k, v) } }, restoreWaitMs: 15,
  })
  keeper.touch()
  await new Promise((r) => setTimeout(r, 25))
  assert.equal(homeState.chosen(), 'session-stored')
  assert.deepEqual(calls, [['open', 'session-stored']])
  keeper.stop()
})
