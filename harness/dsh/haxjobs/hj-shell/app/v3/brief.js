// Plan 059: the deterministic words for the For you brief. No React, no DOM, no reads and no model call: the opening
// and the next decision are written from what the reads already carry. Missing fields stay missing; nothing is
// guessed, and the Hax card keeps Hax's own headline.
import { shortDay } from './dashboard.js'
import { countedSends } from './needs-cards.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const NUMBER_WORDS = ['Zero', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve']

/** "Two" for the small counts, the number itself for a long list. */
export function countWord(value) {
  const n = Math.max(0, Math.trunc(Number(value) || 0))
  return NUMBER_WORDS[n] ?? String(n)
}

/**
 * The opening line under the live Hax card. `count` is the real waiting count (approvals, sends and truth-filtered
 * needs). Reading and failed reads never say nothing waits.
 */
export function briefOpening({ count = 0, reading = false, failed = false } = {}) {
  if (failed) return { state: 'failed', lead: 'Your brief could not be read just now.', tail: 'Nothing here is being guessed.' }
  if (reading) return { state: 'reading', lead: 'Reading your search…', tail: '' }
  const n = Math.max(0, Math.trunc(Number(count) || 0))
  if (!n) return { state: 'clear', lead: 'Nothing is waiting on you.', tail: 'Here is where your search stands.' }
  if (n === 1) return { state: 'one', lead: 'One thing needs you today.', tail: 'The rest can wait until you have read it.' }
  return { state: 'many', lead: `${countWord(n)} things need you today.`, tail: 'The rest can wait until you have read it.' }
}

/**
 * The one decision for the Now section: the first truth-filtered need, else the first pending approval. Only fields
 * the need carries become facts; no pay, hours, journey or deadline is invented.
 */
export function briefDecision({ needs = [], approvals = [], sends = [], jobs = [] } = {}) {
  const list = (Array.isArray(needs) ? needs : [])
    .filter((n) => n && typeof n === 'object' && n.put_away !== true && n.finished !== true && n.done !== true)
  const need = list[0]
  if (need) {
    const title = clean(need.title) || clean(need.work) || clean(need.say) || 'A decision is waiting for you'
    const lead = clean(need.say) && clean(need.say) !== title ? clean(need.say) : ''
    const facts = []
    const seen = new Set([title, lead].filter(Boolean))
    const add = (label, value) => {
      const text = clean(value)
      if (!text || seen.has(text) || facts.length >= 3) return
      seen.add(text)
      facts.push({ label, value: text })
    }
    if (clean(need.job_next)) add('Where it stands', clean(need.job_next))
    if (clean(need.urgent_why)) add('Why now', clean(need.urgent_why))
    const dueWords = clean(need.due) ? shortDay(need.due) : ''
    const closesInLead = /^(?:closes|due|starts|opens)\b/i.test(lead) || (dueWords && lead.toLowerCase().includes(dueWords.toLowerCase()))
    if (clean(need.due)) { if (!closesInLead) add('Due', shortDay(need.due)) }
    else if (clean(need.when) && !closesInLead) add('When', clean(need.when))
    // The Jobs read carries the role's own place, pay and finding day; those fill the ledger when the need has fewer
    // than three facts of its own. Nothing is added unless the row for this app id is already read.
    const job = need.app_id && Array.isArray(jobs) ? jobs.find((j) => j && j.app_id === need.app_id) : null
    if (job) {
      add('Where', job.place)
      add('Pay', job.pay)
      const found = clean(job.found?.when)
      if (found) add('Found', job.found?.via_label ? `${found}, ${String(job.found.via_label).toLowerCase()}` : found)
    }
    return {
      kind: 'need',
      id: clean(need.id),
      appId: clean(need.app_id) || null,
      title,
      lead,
      facts,
      urgent: need.urgent === true,
    }
  }
  const pending = (Array.isArray(approvals) ? approvals : []).filter((a) => a && typeof a === 'object')
  if (pending.length) {
    const a = pending[0]
    return {
      kind: 'approval',
      id: clean(a.id) || clean(a.request_id),
      appId: null,
      title: 'One approval to read and decide',
      lead: 'Open Needs you to read it and decide.',
      facts: [],
      urgent: false,
    }
  }
  const send = countedSends(sends)[0]
  if (send) {
    return {
      kind: 'send',
      id: clean(send.request_id) || clean(send.id),
      appId: null,
      title: 'A send card needs your attention',
      lead: 'Open Needs you to read it and decide.',
      facts: [],
      urgent: false,
    }
  }
  return null
}
