// Plan 033 S2: one short Undo window for For you and Today actions. The write is made at once; Undo runs the reverse
// operation (every v3 op has one) and re-reads For you. The window closes by itself after 6.5 seconds.
import React, { useSyncExternalStore } from 'react'
import { reloadV3 } from './store.js'

const WINDOW_MS = 6500
let state = { snack: null, tick: 0 }
let timer = null
const listeners = new Set()
const emit = () => { state = { ...state, tick: state.tick + 1 }; for (const l of listeners) l() }
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }

export function showUndo({ text, undo, undoLabel = 'Undo' }) {
  if (timer) clearTimeout(timer)
  state = { ...state, snack: { text, undo, undoLabel } }
  emit()
  timer = setTimeout(() => { state = { ...state, snack: null }; emit(); timer = null }, WINDOW_MS)
}

export function clearUndo() {
  if (timer) { clearTimeout(timer); timer = null }
  state = { ...state, snack: null }
  emit()
}

export function useUndo() {
  useSyncExternalStore(subscribe, () => state.tick)
  return state.snack
}

/** The snackbar: the one place Undo is shown; the write already happened, Undo asks its reverse op. */
export function UndoHost() {
  const snack = useUndo()
  if (!snack) return null
  const run = async () => {
    const current = snack
    clearUndo()
    try {
      await current.undo?.()
      await reloadV3(['foryou', 'today', 'jobsNew'])
    } catch (e) {
      console.warn('haxjobs: could not undo', e)
    }
  }
  return (
    <div className="v3-snack" role="status" aria-live="polite">
      <div className="snack"><span>{snack.text}</span>{typeof snack.undo === 'function' ? <button type="button" onClick={run}>{snack.undoLabel || 'Undo'}</button> : null}</div>
    </div>
  )
}
