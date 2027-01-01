// Plan 059: owner approvals live inline above the conversation's message box. Needs you and the old card links bring
// that one card into view instead of opening a second modal.
import { goPlace } from './store.js'

const KEY = '__HAXJOBS_OPEN_APPROVAL__'

/** Open the conversation and select this approval if it is still waiting. */
export function focusApproval(id) {
  const value = id ? String(id) : null
  if (value) globalThis[KEY] = value
  try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-approval', { detail: { id: value } })) } catch { /* no window */ }
  try { goPlace('hj-hax') } catch { /* navigation not ready */ }
}

/** Take the approval the last link asked for, once. */
export function takeApprovalFocus() {
  const id = globalThis[KEY] ?? null
  if (id) {
    try { delete globalThis[KEY] } catch { globalThis[KEY] = null }
  }
  return id
}
