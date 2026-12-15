// Plan 032 S1: how the app looks. Light or dark is DSH's own theme (`useTheme`, set through the theme service), so
// the column DSH draws and our places always agree. The skin and motion are the app's own preferences, kept in the
// browser as before (Plan 029), and shared by every place through this module.
import { useSyncExternalStore } from 'react'

const SKIN_KEY = 'haxjobs.skin.v1'
const MOTION_KEY = 'haxjobs.motion.v1'
const SKINS = new Set(['hax', 'paper', 'slate', 'moss', 'contrast'])

const readKey = (k, d) => { try { return globalThis.localStorage?.getItem(k) ?? d } catch { return d } }
const writeKey = (k, v) => { try { globalThis.localStorage?.setItem(k, v) } catch {} }
const querySkin = () => { try { return new URLSearchParams(globalThis.location?.search).get('hjskin') } catch { return null } }

let look = { skin: SKINS.has(querySkin()) ? querySkin() : (SKINS.has(readKey(SKIN_KEY, 'hax')) ? readKey(SKIN_KEY, 'hax') : 'hax'), motion: readKey(MOTION_KEY, 'Full') }
const listeners = new Set()

export const lookStore = {
  subscribe(l) { listeners.add(l); return () => listeners.delete(l) },
  getSnapshot() { return look },
  setSkin(skin) { if (!SKINS.has(skin)) return; writeKey(SKIN_KEY, skin); look = { ...look, skin }; for (const l of [...listeners]) l() },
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
