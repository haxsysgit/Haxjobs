// Plan 059: the deterministic words for the For you brief and its billboard. No React, no DOM, no reads and no model
// call: the opening, every attention item and the section order are written from what the reads already carry.
// Missing fields stay missing and nothing is guessed.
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
 * Every item that needs the owner, in queue order: truth-filtered needs, pending approvals and waiting send cards.
 * Only fields the reads carry become facts; no pay, hours, journey or deadline is invented.
 */
export function briefDecisions({ needs = [], approvals = [], sends = [], jobs = [] } = {}) {
  const out = []
  const list = (Array.isArray(needs) ? needs : [])
    .filter((n) => n && typeof n === 'object' && n.put_away !== true && n.finished !== true && n.done !== true)
  for (const need of list) {
    const rawTitle = clean(need.title) || clean(need.work) || clean(need.say) || 'A decision is waiting for you'
    const say = clean(need.say)
    const hasStanding = Boolean(clean(need.job_next) || clean(need.urgent_why))
    const isQuestion = need.kind === 'question' || /\?$/.test(rawTitle)
    const isOffer = need.kind === 'offer' || /\boffer\b/i.test(rawTitle) || /\boffer\b/i.test(clean(need.job_next))
    // One outcome-led heading, one short sentence. A plain closing role becomes "One role closes 3 Jan" with the role
    // as the clarifying line; a question keeps its own words; an offer says what it is.
    let title = rawTitle
    let lead = say && say !== rawTitle ? say : ''
    if (isOffer && !/^an offer\b/i.test(rawTitle)) title = 'An offer with one thing to settle'
    else if (!isQuestion && !isOffer && !hasStanding && clean(need.due)) {
      title = `One role closes ${shortDay(need.due)}`
      lead = /[.!?]$/.test(rawTitle) ? rawTitle : `${rawTitle}.`
    }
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
    const closesInLead = /^(?:closes|due|starts|opens)\b/i.test(say) || (dueWords && `${title} ${lead} ${say}`.toLowerCase().includes(dueWords.toLowerCase()))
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
    out.push({
      kind: 'need',
      id: clean(need.id),
      appId: clean(need.app_id) || null,
      title,
      lead,
      facts,
      urgent: need.urgent === true,
    })
  }
  const pending = (Array.isArray(approvals) ? approvals : []).filter((a) => a && typeof a === 'object')
  for (const a of pending) {
    const employer = clean(a.employer) || clean(a.payload?.employer)
    out.push({
      kind: 'approval',
      id: clean(a.id) || clean(a.request_id),
      appId: null,
      title: employer ? `An approval for ${employer} is waiting` : 'One approval to read and decide',
      lead: employer ? `For ${employer}.` : 'Your yes is needed in Needs you.',
      facts: [],
      urgent: false,
    })
  }
  for (const send of countedSends(sends)) {
    const employer = clean(send.payload?.employer)
    const appId = clean(send.payload?.app_id) || null
    out.push({
      kind: 'send',
      id: clean(send.request_id) || clean(send.id),
      appId,
      title: employer ? `A send card for ${employer} needs your attention` : 'A send card needs your attention',
      lead: employer ? `For ${employer}.` : 'Nothing is sent without your yes.',
      facts: [],
      urgent: false,
    })
  }
  return out
}

/** The top decision for Now: the first item in the queues, or null when nothing needs the owner. */
export function briefDecision(input = {}) {
  return briefDecisions(input)[0] || null
}

/**
 * The sections For you shows, and their order, from what is actually available now. A section with nothing behind it
 * does not render. Each has a rank: Now first; live work rises when Hax is working; leads next; fresh changes rise
 * above Search while old changes sit below it; Search last. The result is a plain list of section ids.
 */
export function briefSections({ hasDecision = false, liveRuns = 0, hasLeads = false, hasSearch = false, hasActivity = false, freshActivity = false } = {}) {
  const sections = []
  if (hasDecision) sections.push({ id: 'now', rank: 100 })
  if (Number(liveRuns) > 0) sections.push({ id: 'next', rank: 90 })
  if (hasLeads) sections.push({ id: 'people', rank: 80 })
  if (hasActivity) sections.push({ id: 'moved', rank: freshActivity ? 70 : 45 })
  if (hasSearch) sections.push({ id: 'search', rank: 50 })
  return sections.sort((a, b) => b.rank - a.rank || a.id.localeCompare(b.id)).map((s) => s.id)
}
