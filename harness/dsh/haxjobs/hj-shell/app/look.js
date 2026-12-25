// Plan 032 S1: how the app looks. Light or dark is DSH's own theme (`useTheme`, set through the theme service), so
// the column DSH draws and our places always agree. Motion is the app's own preference, kept in the browser and shared
// by every place through this module. Colours are the chosen theme's (v3/themes.js; Plan 046 removed the old skins).
import { useSyncExternalStore } from 'react'

const MOTION_KEY = 'haxjobs.motion.v1'

const readKey = (k, d) => { try { return globalThis.localStorage?.getItem(k) ?? d } catch { return d } }
const writeKey = (k, v) => { try { globalThis.localStorage?.setItem(k, v) } catch {} }

let look = { motion: readKey(MOTION_KEY, 'Full') }
const listeners = new Set()

export const lookStore = {
  subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
  getSnapshot() { return look },
  setMotion(motion) { writeKey(MOTION_KEY, motion); look = { ...look, motion }; for (const l of [...listeners]) l() },
}

export function useLook() {
  return useSyncExternalStore(lookStore.subscribe, lookStore.getSnapshot, lookStore.getSnapshot)
}

/** Light or dark from DSH's theme snapshot; dark when the prop is missing (a test, or a page without the theme). */
export function schemeOf(useTheme) {
  const scheme = typeof useTheme === 'function' ? useTheme((s) => s?.active?.colorScheme) : null
  return scheme === 'light' ? 'light' : 'dark'
}
