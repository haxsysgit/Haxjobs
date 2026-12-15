// Plan 032 S1: what every place shares. Each place is its own `main` panel, mounted only while it is open, so the reads
// live here once: one load, kept in the module bindings `fill()` writes, and a version every panel subscribes to. The
// store holds no state of its own beyond the reads; a reload reads again.
import { useSyncExternalStore } from 'react'
import { fill } from './data.js'
import { loadApp, loadForyou } from './live.js'
import { ownerOf, placeById } from './places.js'

let state = { data: null, error: null, foryouError: null, version: 0 }
let pending = null
let foryouPending = null
const listeners = new Set()
const emit = () => { for (const l of [...listeners]) l() }
const set = (next) => { state = { ...state, ...next, version: state.version + 1 }; emit() }

export const appStore = {
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener) },
  getSnapshot() { return state },
  /** Read everything again. Concurrent callers share one read. */
  reload() {
    if (pending) return pending
    pending = loadApp()
      .then((data) => { fill(data); set({ data, error: null }); return data })
      .catch((e) => { set({ error: String(e?.message ?? e) }); throw e })
      .finally(() => { pending = null })
    return pending
  },
  /** The first read, once. */
  ensure() { return state.data ? Promise.resolve(state.data) : appStore.reload() },
  /** One part changed (the mail read after connecting): fill it in without reading the rest again. */
  patch(part) {
    if (!state.data) return
    const data = { ...state.data, ...part }
    fill(data)
    set({ data })
  },
  /** Read For you again alone, so a background question and an answered item show without reading everything. */
  refreshForyou() {
    if (foryouPending) return foryouPending
    foryouPending = loadForyou()
      .then((foryou) => {
        if (state.data) {
          const data = { ...state.data, foryou }
          fill(data)
          set({ data, foryouError: null })
        } else {
          set({ foryouError: null })
        }
        return foryou
      })
      .catch((e) => {
        set({ foryouError: String(e?.message ?? e) })
        return null
      })
      .finally(() => { foryouPending = null })
    return foryouPending
  },
}

export function useApp() {
  return useSyncExternalStore(appStore.subscribe, appStore.getSnapshot, appStore.getSnapshot)
}

// Where each place was left, so a link followed in one panel opens the owning place at that path.
// A place's version counts the times it was sent somewhere from outside, so its router starts again at that path; a
// link inside the place moves its own router and changes nothing here.
const paths = new Map()
const versions = new Map()
const here = new Map()
const pathListeners = new Set()

export const placePaths = {
  get(id) { return paths.get(id) ?? placeById(id)?.home ?? '/' },
  version(id) { return versions.get(id) ?? 0 },
  set(id, path) { paths.set(id, path); here.set(id, path); versions.set(id, (versions.get(id) ?? 0) + 1); for (const l of [...pathListeners]) l() },
  /** Where the place's own router is now (a link inside it), for its header; starts nothing again. */
  here(id) { return here.get(id) ?? placePaths.get(id) },
  moved(id, path) { if (here.get(id) === path) return; here.set(id, path); for (const l of [...pathListeners]) l() },
  subscribe(listener) { pathListeners.add(listener); return () => pathListeners.delete(listener) },
}

/**
 * Open the place that owns `path`, at that path. `select` is the layout's `selectPanel`, given by the registration's
 * inject face, so no component holds `ctx`.
 */
export function go(path, select) {
  const id = ownerOf(path)
  placePaths.set(id, path)
  select?.(placeById(id).key)
  return id
}

// Plan 032 S1: which Session Your search shows, kept here because its panel unmounts whenever another place is open.
// DSH reveals its chat panel only on a navigation the person made (New session, opening a Session); its quiet restore
// of a blank Session on load does not. A reveal is noted with the Session shown before it, and Your search follows
// DSH's main view only when, within a few seconds of a reveal, the main view has moved to another Session.
const REVEAL_WINDOW = 4000
let home = { chosen: null, revealAt: 0, revealFrom: null, reveals: 0 }
const homeListeners = new Set()
export const homeSession = {
  subscribe(l) { homeListeners.add(l); return () => homeListeners.delete(l) },
  get() { return home.reveals },
  chosen() { return home.chosen },
  choose(id) { home = { ...home, chosen: id } },
  noteReveal(now = Date.now()) { home = { ...home, revealAt: now, revealFrom: home.chosen, reveals: home.reveals + 1 }; for (const l of [...homeListeners]) l() },
  /** The Session to follow after a reveal: the main view, when it moved off what was shown. */
  follow(main, now = Date.now()) {
    if (!home.revealAt || now - home.revealAt > REVEAL_WINDOW || !main || main === home.revealFrom) return null
    home = { ...home, revealAt: 0 }
    return main
  },
}
