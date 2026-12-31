// Plan 059: the deterministic words for the For you brief and its billboard. No React, no DOM, no reads and no model
// call: the opening, every attention item and the section order are written from what the reads already carry.
// Missing fields stay missing and nothing is guessed.
import { shortDay } from './dashboard.js'
import { countedSends } from './needs-cards.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/**
 * The headline for the billboard when there is no single attention item: reading, a failed read, a fresh plan, or a
 * clear day. Reading and failed reads never say nothing waits, and no extra line explains the state.
 */
export function briefOpening({ reading = false, failed = false, planReady = false } = {}) {
  if (failed) return { state: 'failed', headline: 'Your brief could not be read just now.' }
  if (reading) return { state: 'reading', headline: 'Reading your search…' }
  if (planReady) return { state: 'clear', headline: 'Your first plan is ready.' }
  return { state: 'clear', headline: 'Nothing needs you right now.' }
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
      lead: '',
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
      lead: '',
      facts: [],
      urgent: false,
    })
  }
  return out
}

/** The top decision for the For you card: the first item in the queues, or null when nothing needs the owner. */
export function briefDecision(input = {}) {
  return briefDecisions(input)[0] || null
}

/**
 * One quiet line for the Search section, or null when there is nothing to say. The line uses the most useful real
 * count in order: new finds, roles waiting for an answer, sent and replies, then kept or set aside, then movement.
 */
export function searchLine({ tiles = [], move = null, later = 0, aside = 0 } = {}) {
  const count = (i) => Math.max(0, Math.trunc(Number(tiles[i]?.value) || 0))
  const found = count(0), answer = count(1), sent = count(2), replies = count(3)
  if (found) return { text: `${found} new ${found === 1 ? 'find is' : 'finds are'} waiting for a look.`, link: { type: 'jobs', tab: 'new' } }
  if (answer) return { text: `${answer} ${answer === 1 ? 'role wants' : 'roles want'} your answer.`, link: { type: 'jobs', tab: 'decide' } }
  if (sent || replies) return { text: `${sent} sent, ${replies} ${replies === 1 ? 'reply' : 'replies'}.`, link: { type: 'jobs', tab: sent ? 'sent' : 'back' } }
  const kept = Math.max(0, Math.trunc(Number(later) || 0))
  if (kept) return { text: `${kept} ${kept === 1 ? 'role is' : 'roles are'} kept for later.`, link: { type: 'jobs', tab: 'later' } }
  const setAside = Math.max(0, Math.trunc(Number(aside) || 0))
  if (setAside) return { text: `${setAside} ${setAside === 1 ? 'role is' : 'roles are'} put aside.`, link: { type: 'jobs', tab: 'aside' } }
  if (move?.sentence) return { text: move.sentence, link: { type: 'jobs', tab: 'decide' } }
  return null
}

/**
 * The near dates worth showing beside For you. The card already carries the current decision, so a closing date or
 * need for that same item is left out. Everything else stays as the reads gave it.
 */
export function marginDates({ coming = [], current = null } = {}) {
  const appId = current && current.appId ? current.appId : ''
  const needId = current && current.kind === 'need' ? current.id : ''
  return (Array.isArray(coming) ? coming : []).filter((row) => {
    if (!row || typeof row !== 'object') return false
    if (appId && row.link && row.link.type === 'job' && row.link.appId === appId) return false
    if (needId && row.key === `need:${needId}`) return false
    return true
  })
}

/**
 * The sections For you shows, in one fixed order. A section with nothing behind it does not render, and a section
 * never moves another one. No rank depends on freshness or on which read arrived first.
 */
export function briefSections({ liveRuns = 0, hasActivity = false, hasSearch = false } = {}) {
  const sections = []
  if (Number(liveRuns) > 0) sections.push('next')
  if (hasActivity) sections.push('moved')
  if (hasSearch) sections.push('search')
  return sections
}
