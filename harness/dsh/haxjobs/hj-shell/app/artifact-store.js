// The window's one artifact store: GET /haxjobs/artifacts for the turn cards, plus the POST actions a card sends. A
// short-lived focus id lets a link such as Needs you Review in Hax scroll to the matching card in the turn. No local
// fake artifact and no local state that outlives a read.
import { useSyncExternalStore } from 'react'

const initial = { loaded: false, loading: false, error: null, artifacts: [], traces: [], openId: null, at: null }
let state = initial
const listeners = new Set()
const emit = () => { state = { ...state }; for (const fn of [...listeners]) { try { fn() } catch { /* a listener's failure is its own */ } } }

export function subscribeArtifacts(fn) { listeners.add(fn); return () => listeners.delete(fn) }
export function artifactSnapshot() { return state }
export function useArtifacts() { return useSyncExternalStore(subscribeArtifacts, artifactSnapshot, artifactSnapshot) }

async function readArtifacts() {
  if (typeof globalThis.fetch !== 'function') throw new Error('the page cannot read artifacts')
  const r = await globalThis.fetch('/haxjobs/artifacts', { headers: { accept: 'application/json' } })
  const body = await r.json().catch(() => null)
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the artifacts could not be read (${r.status})`)
  return body
}

function take(body) {
  return {
    loaded: true,
    loading: false,
    error: null,
    artifacts: Array.isArray(body?.artifacts) ? body.artifacts : [],
    traces: Array.isArray(body?.traces) ? body.traces : [],
    at: body?.at ?? null,
  }
}

export async function loadArtifacts({ force = false } = {}) {
  if (state.loading) return state
  if (state.loaded && !force) return state
  state = { ...state, loading: true, error: null }
  emit()
  try {
    const body = await readArtifacts()
    state = { ...state, ...take(body) }
  } catch (error) {
    state = { ...state, loading: false, error: String(error?.message ?? error) }
  }
  emit()
  return state
}

export async function refreshArtifacts() {
  if (state.loading) return state
  return loadArtifacts({ force: true })
}

/** The person's real action on a card. The host checks the rules again and returns the new artifacts and trace. */
export async function artifactAction(body) {
  if (typeof globalThis.fetch !== 'function') throw new Error('the page cannot change artifacts')
  const r = await globalThis.fetch('/haxjobs/artifacts', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  const out = await r.json().catch(() => null)
  if (!r.ok || out?.ok === false) throw new Error(out?.error || `that did not go through (${r.status})`)
  if (Array.isArray(out?.artifacts)) {
    state = { ...state, ...take(out), loaded: true }
    emit()
  } else {
    await refreshArtifacts()
  }
  return out
}

/** Ask the turn cards to bring one artifact into view; the card that shows it clears the request. */
export function openArtifact(id) {
  const value = typeof id === 'string' && id ? id : null
  if (state.openId === value) return
  state = { ...state, openId: value }
  emit()
}

/** Clear the focus request once a turn card has brought the artifact into view, or when none is mounted. */
export function closeArtifact() {
  if (state.openId === null) return
  state = { ...state, openId: null }
  emit()
}

/** Used by tests and a fresh page state; never called by the product. */
export function resetArtifactStore() { state = initial; emit() }
