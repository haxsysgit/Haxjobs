// Plan 034: Hax's updates in Needs you when a contact replies or refers, and when a way-in step moves. They post
// through the one board contract in foryou-post.mjs with the way-in source; never append update/added by hand.
import { postForyouNote } from './foryou-post.mjs'

export const FORYOU_FILE = 'campaign/foryou.jsonl'

/** Post one way-in note for the person; returns the line written (or the dry-run line). */
export function appendWayUpdate(root, { text, appId = null, now = new Date(), dryRun = false } = {}) {
  if (typeof text !== 'string' || !String(text).replace(/\s+/g, ' ').trim()) return null
  const out = postForyouNote(root, {
    source: 'wayin', text, app_id: appId,
    go: appId ? { place: 'job', app_id: appId } : { place: 'people' },
    now, dryRun,
  })
  return out.line
}
