// Plan 042 S5: the small For you and offer state that Today, Next, Brief and Morning share. Reading the files directly
// keeps these reads free of an import loop with foryou.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { effective, jobFamilies, readTimeline } from './timeline.mjs'

/** Need ids currently snoozed and still in the future. */
export function snoozedNeedIds(root, now = new Date()) {
  const at = now instanceof Date ? now : new Date(now)
  const map = new Map()
  try {
    for (const line of readFileSync(join(root, 'campaign', 'foryou.jsonl'), 'utf8').split('\n')) {
      if (!line.trim()) continue
      let e
      try { e = JSON.parse(line) } catch { continue }
      const id = typeof e?.id === 'string' ? e.id : null
      if (!id) continue
      if (e.event === 'item/snoozed') map.set(id, typeof e.until === 'string' ? Date.parse(e.until) : null)
      else if (e.event === 'item/unsnoozed') map.delete(id)
    }
  } catch { /* no state file means nothing is snoozed */ }
  const out = new Set()
  for (const [id, until] of map) if (until !== null && Number.isFinite(until) && until > at.getTime()) out.add(id)
  return out
}

/** Role ids whose offer the person accepted: the offers file plus owner-recorded offer outcomes (accepted). */
export function acceptedOfferIds(root) {
  const out = new Set()
  // An offer answered on an earlier application of the same hiring is still answered for the current one.
  let headOf = new Map()
  let evs = []
  try {
    evs = effective(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events)
    headOf = jobFamilies(evs).headOf
  } catch { /* no timeline yet */ }
  const canonical = (id) => headOf.get(String(id)) ?? String(id)
  try {
    const doc = JSON.parse(readFileSync(join(root, 'campaign', 'actions', 'offers.json'), 'utf8'))
    for (const [id, v] of Object.entries(doc?.answers ?? {})) if (v?.answer === 'accepted') out.add(canonical(id))
  } catch { /* no offers file yet */ }
  for (const e of evs) {
    if (e?.event === 'outcome/recorded' && (e.outcome === 'accepted' || (e.outcome === 'offer' && e.by === 'owner')) && e.app_id) out.add(canonical(e.app_id))
  }
  return out
}
