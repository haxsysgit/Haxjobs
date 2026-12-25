// Plan 047 (owner, 21 December): "this is a proof of a system that allows stale records". The stale pass reads every
// waiting Needs you item and names the ones that no longer hold, in plain words, so Hax settles them before the day
// starts instead of the person meeting a promise ten days late.
//
//   staleFindings(root, { now })              what is out of date and why (a read; writes nothing)
//   settleStale(root, { id, why, by, now })    one item/retired line in campaign/foryou.jsonl; it leaves Needs you
//   unsettleStale(root, { id, by, now })       one item/unretired line; it comes back
//
// A finding is only a fact the records already hold: a date written in the item that has passed, a due date long gone,
// or a role whose record has moved on. The pass never rewrites the person's files; settling is a new line, undone by
// another, so the history stays whole.
import { foryou, appendForyouEvent, validateForyouId, FORYOU_FILE } from './foryou.mjs'
import { staleReasons, datesIn, OVERDUE_DAYS } from './stale-check.mjs'

export { datesIn, OVERDUE_DAYS }
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()

/** The Needs you items that no longer hold, with the reason in plain words. */
export function staleFindings(root, { now = new Date() } = {}) {
  const nowMs = new Date(now).getTime()
  const board = foryou(root, { now })
  const findings = []
  for (const n of board.needs) {
    if (!n || n.put_away || n.snoozed || !n.needs_you) continue
    // Approvals and questions Hax is waiting on in a live chat are never settled by a date check.
    if (String(n.id).startsWith('question:') || n.source === 'approval') continue
    const title = clean(n.title || n.work || n.id)
    const reasons = staleReasons(n, now)
    if (!reasons.length) continue
    findings.push({ id: n.id, title, app_id: n.app_id ?? null, source: n.source ?? null, reasons, say: reasons.map((r) => r.words).join(' ') })
  }
  return { at: new Date(nowMs).toISOString().replace(/\.\d{3}Z$/, 'Z'), checked: board.needs.length, findings }
}

/** Settle one item as out of date: it leaves Needs you, with the reason kept. */
export function settleStale(root, { id, why, by = 'hax', now = new Date(), dryRun = false } = {}) {
  const cleanId = validateForyouId(id, 'id')
  const reason = clean(why)
  if (!reason) throw new Error('stale settle: say why it is out of date (--why)')
  if (reason.length > 240) throw new Error('stale settle: why is at most 240 characters')
  const board = foryou(root, { now })
  const need = board.needs.find((n) => n.id === cleanId)
  if (!need) throw new Error(`stale settle: ${cleanId} is not waiting on Needs you`)
  const title = clean(need.title || need.work || cleanId).slice(0, 240)
  appendForyouEvent(root, { event: 'item/retired', id: cleanId, by, now, dryRun, extra: { title, why: reason, ...(need.also?.length ? { with: need.also } : {}) } })
  return { said: `Settled as out of date: ${title}`, id: cleanId, title, why: reason, file: FORYOU_FILE, dry_run: dryRun, wrote: !dryRun }
}

/** Bring a settled item back to Needs you. */
export function unsettleStale(root, { id, by = 'hax', now = new Date(), dryRun = false } = {}) {
  const cleanId = validateForyouId(id, 'id')
  appendForyouEvent(root, { event: 'item/unretired', id: cleanId, by, now, dryRun })
  return { said: `Brought back: ${cleanId}`, id: cleanId, file: FORYOU_FILE, dry_run: dryRun, wrote: !dryRun }
}
