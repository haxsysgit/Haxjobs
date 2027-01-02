// Plan 047: what a job's card in the chat says, worked out from the job's own view (job.js). Pure functions.
import { alertWords, statusLine } from './job.js'
import { jobStory } from './jobs-view.js'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const BRING_BACK = Object.freeze({ id: 'not_later', label: 'Bring it back', op: 'not_later', kind: 'instant' })
const OUT = new Set(['Sent', 'Replies', 'Replied'])

/** Where, pay and closing date; the date only while it still matters. */
function factsOf(view) {
  const facts = (view.headerFacts ?? []).map((f) => ({ text: clean(f.value), soon: false }))
  const closes = (view.aboutFacts ?? []).find((f) => /^(closes?|closing|close date|deadline)$/i.test(String(f.label ?? '')))
  if (closes && !view.ended && !OUT.has(view.tabLabel)) facts.push({ text: `Closes ${clean(closes.value)}`, soon: (view.flags ?? []).some((f) => f.hot && /^clos/i.test(f.label)) })
  return facts.filter((f) => f.text)
}

/**
 * The card: `ask` is the one question when the job wants an answer, else `stands` says where it is. A job still to be decided
 * shows what decides it; one that is out shows what happened last. `mark` changes when the job has moved.
 */
export function chatJob(view) {
  const actions = view.actions ?? []
  // Kept for later, or put aside, it asks nothing more: it says so, and can be brought back.
  const kept = !view.ended && /^kept for later/i.test(clean(view.stateText))
  const yes = kept ? BRING_BACK : actions.find((a) => a.primary) ?? null
  const no = kept ? null : actions.find((a) => a.id === 'aside') ?? null
  const aside = Boolean(view.ended) && /^not for (you|me)/i.test(clean(view.ended.words))
  const alert = view.checks?.alert ? alertWords(view.checks.alert) : ''
  const asks = { apply: 'Ready to go. Shall I apply?', ready: 'Worth applying for?', check: 'I have not checked this one yet.' }
  // A job a check stopped is not put to the person as a yes: it says why it stopped, and the button is still there.
  const ask = view.ended || kept || alert ? '' : asks[yes?.id] ?? ''
  const undecided = Boolean(yes) && !view.ended && !kept
  const last = undecided || kept || aside ? [] : jobStory({ story: view.story, after: view.after, mail: view.mail }).slice(0, 2)
  const header = Array.isArray(view.headerFacts) ? view.headerFacts : []
  const where = clean((header.find((f) => /^(where|place|location)$/i.test(String(f.label ?? ''))) || {}).value)
  const facts = factsOf(view).filter((f) => f.text !== where)
  const stands = kept ? 'Kept for later' : aside ? 'Put aside' : view.ended ? [clean(view.ended.words), clean(view.ended.when)].filter(Boolean).join(', ') : alert || statusLine(view) || clean(view.stageLabel)
  const summary = last.length ? last.join(' ') : ask || stands
  return {
    yes, no, later: undecided && Boolean(no), ask,
    stands,
    short: aside ? 'Put aside' : view.ended ? 'Ended' : kept ? 'Kept for later' : alert ? 'Stopped' : clean(view.tabLabel) || clean(view.stageLabel),
    facts, where, summary,
    reasons: undecided && view.fit?.shown ? { good: view.fit.good.slice(0, 2), worry: view.fit.worry.slice(0, 2), unknown: view.fit.unknown.slice(0, 1) } : null,
    story: last,
    mark: [view.stageLabel, view.tabLabel, view.stateText, actions.map((a) => a.id).join(), (view.papers ?? []).length, view.ended ? 'ended' : ''].join('|'),
  }
}

const GROUP = { cv: /\bcv\b/i, answers: /answer/i, message: /message|note|letter|email/i }
/** The paper Hax asked the person to read first, or the first that would go. */
export function paperFor(papers, group) {
  const list = (Array.isArray(papers) ? papers : []).filter((p) => p?.name !== 'SEND.md')
  const test = GROUP[group]
  return (test ? list.find((p) => test.test(`${p.title ?? ''} ${p.name ?? ''}`)) : null) ?? list[0] ?? null
}
