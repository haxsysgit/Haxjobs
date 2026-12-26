// Plan 042 S5: which For you needs are real owner decisions and which are Hax working state, settled, put away or
// snoozed. Pure: it reads shapes and returns lists; it never writes or changes a source file.
export const TRUTH_SCHEMA = 'hax.needsTruth/1'
export const UPDATES_SOURCES = Object.freeze(['surface'])
const DAY = 864e5

const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const timeMs = (v) => { const ms = Date.parse(String(v ?? '')); return Number.isFinite(ms) ? ms : null }

/**
 * Split For you items into the person's real decisions, Hax working state and settled or hidden items.
 * `acceptedOffers` is a list of app ids whose offer the person accepted; their needs stop asking.
 * Snoozed items stay hidden until `snoozed_until`; put-away and done items are hidden.
 * Old replies (source mail, older than staleReplyDays) stop asking.
 */
export function truthOfNeeds(items, { now = new Date(), acceptedOffers = [], staleReplyDays = null } = {}) {
  if (!Array.isArray(items)) throw new Error('needs truth: items must be a list')
  const at = now instanceof Date ? now : new Date(now)
  const nowMs = at.getTime()
  if (!Number.isFinite(nowMs)) throw new Error('needs truth: now must be a valid time')
  const days = staleReplyDays === null || staleReplyDays === undefined ? null : Number(staleReplyDays)
  if (days !== null && (!Number.isFinite(days) || days < 0)) throw new Error('needs truth: staleReplyDays must be a number of days, or null')
  const accepted = new Set((Array.isArray(acceptedOffers) ? acceptedOffers : []).map(String))
  const needs = [], updates = [], hidden = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const id = String(item.id ?? '')
    const source = clean(item.source)
    const reason = (why) => hidden.push({ item, why })
    if (item.snoozed === true) {
      const until = timeMs(item.snoozed_until)
      if (until !== null && until <= nowMs) { /* snooze passed: show again */ } else { reason('snoozed'); continue }
    }
    if (item.put_away === true) { reason('put away'); continue }
    if (item.finished === true || item.done === true) { reason('done'); continue }
    if (item.aside) { reason('no longer applies'); continue }
    if (item.app_id && accepted.has(String(item.app_id))) { reason('accepted offer'); continue }
    if (source === 'mail') {
      const when = timeMs(item.at) ?? timeMs(item.due)
      if (days !== null && when !== null && nowMs - when > days * DAY) { reason('stale reply'); continue }
    }
    if (UPDATES_SOURCES.includes(source)) { updates.push(item); continue }
    if (source === 'track') { updates.push(item); continue }
    if (item.snoozed === true && timeMs(item.snoozed_until) !== null && timeMs(item.snoozed_until) > nowMs) { reason('snoozed'); continue }
    needs.push(item)
  }
  return {
    schema: TRUTH_SCHEMA, at: at.toISOString().replace(/\.\d{3}Z$/, 'Z'), needs, updates, hidden,
    counts: { total: needs.length + updates.length + hidden.length, needs: needs.length, updates: updates.length, hidden: hidden.length, accepted_offers: accepted.size, stale_reply_days: days },
    note: 'Only owner decisions stay in needs. Hax working items go to updates; settled, put away, snoozed and stale replies are hidden.',
  }
}

/** One plain line for a needs-truth result. */
export function truthSummary(result) {
  const c = result?.counts ?? {}
  return `${c.needs ?? 0} need${c.needs === 1 ? '' : 's'} for you, ${c.updates ?? 0} Hax update${c.updates === 1 ? '' : 's'}, ${c.hidden ?? 0} settled or hidden.`
}
