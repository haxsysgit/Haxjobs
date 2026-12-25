// Plan 047 (owner, 22 December: "we need a stable definition of what should be sent to needs you and the shape"). The one
// rule for Needs you, applied to every card whatever part of the app it came from. The words are in
// harness/dsh/haxjobs/contract/needs-you.md; this is the same rule as code.
//
// A card belongs on Needs you only when all four hold:
//   1. only the person can do it: decide, approve, answer, do something by hand, or fix a connection;
//   2. it is open now: a card the records already settled is set aside, with why;
//   3. it is one matter: two parts of the app about the same thing make one card;
//   4. an answer on it moves it on: something to do always offers "I've done it"; any other card with no answer to give is
//      not shown.
// Everything else Hax does or finds is an update, never a card.
//
// Every card has: `matter` (what it is about, one card each), `wants` (which of the five), `ask` (one question or
// instruction), `say` (why, in a line), `answers`, and `due` when there is a date. Pure: it reads items, writes nothing.

export const WANTS = Object.freeze(['decide', 'approve', 'answer', 'do', 'fix'])
const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const opOf = (n) => (n?.answers ?? []).map((a) => a?.op?.name).filter(Boolean)
/** The kind of message a card is about, when it is about one. */
const replyKind = (n) => (n?.source === 'mail' ? n.mail?.kind ?? null
  : n?.source === 'today' && /^an offer from /i.test(words(n.title)) ? 'offer'
    : n?.source === 'today' && /^a task from /i.test(words(n.title)) ? 'task' : null)

/** What a card is about. Two cards with the same matter are one card. */
export function matterOf(n) {
  const kind = replyKind(n)
  if (n?.app_id && kind) return `job:${n.app_id}:${kind}`
  if (n?.app_id && opOf(n).includes('prepare_role')) return `job:${n.app_id}:prepare`
  return String(n?.id ?? '')
}

export function wantsOf(n) {
  const ops = opOf(n)
  if (String(n?.id ?? '').startsWith('question:') || n?.kind === 'question') return 'answer'
  if (ops.includes('mail_connect')) return 'fix'
  if (n?.kind === 'yes') return 'approve'
  if (ops.includes('prepare_role') || ['offer', 'interview', 'intro_call'].includes(replyKind(n))) return 'decide'
  return 'do'
}

/** One question or instruction, never a bare job name. */
export function askOf(n) {
  const title = words(n?.title)
  if (opOf(n).includes('prepare_role')) return `Prepare an application for ${title}?`
  if (n?.kind === 'yes' && n?.app_id && n.source !== 'track') return `Send your application for ${title}?`
  const offer = /^an offer from (.+)$/i.exec(title)
  if (offer) return `Answer the offer from ${offer[1]}`
  const task = /^a task from (.+)$/i.exec(title)
  if (task) return `Do the task from ${task[1]}`
  const meet = /^((?:intro call|interview)\b.*? with .+)$/i.exec(title)
  if (meet && n?.source === 'today') return `Get ready for your ${meet[1][0].toLowerCase()}${meet[1].slice(1)}`
  return title
}

// Only what can no longer happen is set aside by itself. A promise or a date that has passed stays in view, because the
// person or Hax may still owe it.
const OVER = new Set(['role_moved_on', 'role_closing_passed'])

/** Newer and richer first: Hax's own wording, then the message itself, then the record of it. */
const rank = (n) => (n.framed ? 0 : n.source === 'mail' ? 1 : 2)
const newer = (a, b) => String(b.at ?? '').localeCompare(String(a.at ?? ''))

/**
 * Apply the rule. `reasons(n)` gives why an item no longer holds ({ kind, words }). Returns the cards in the order given,
 * one per matter; a card that is over or has no answer to give carries `aside`, the reason it is not shown.
 */
export function applyNeedsRule(items, { reasons = () => [] } = {}) {
  const groups = new Map()
  for (const n of Array.isArray(items) ? items : []) {
    const matter = matterOf(n)
    if (!groups.has(matter)) groups.set(matter, [])
    groups.get(matter).push(n)
  }
  return [...groups].map(([matter, group]) => {
    const [first, ...rest] = [...group].sort((a, b) => rank(a) - rank(b) || newer(a, b))
    // Something to do by hand can always be said to be done, so it is never dropped for want of a button.
    const bare = !(first.answers ?? []).length && !first.reply_hint
    const lead = bare && wantsOf(first) === 'do' ? { ...first, answers: [{ label: "I've done it", reply: `Done: ${words(first.title)}.`, primary: true }] } : first
    const why = reasons(lead)
    const over = why.filter((r) => OVER.has(r.kind))
    const aside = over.length ? over.map((r) => r.words).join(' ') : !(lead.answers ?? []).length && !lead.reply_hint ? 'There is nothing to answer on it.' : null
    return {
      ...lead, matter, wants: wantsOf(lead), ask: askOf(lead),
      stale: why.map((r) => r.words).join(' ') || null,
      ...(rest.length ? { also: rest.map((n) => n.id) } : {}),
      ...(aside ? { aside } : {}),
    }
  })
}
