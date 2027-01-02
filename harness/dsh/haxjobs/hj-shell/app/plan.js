// Plan 048 slice 7: the pure half of the strategy cards and the page beside the chat. The words come from the host
// (hj/lib/planview.mjs); here is only what the window works out: what changed since the person last looked, and dates.
import { dateFormat } from './when.js'

export const LIVE = ['agreed', 'draft', 'paused']
export const REQUIREMENT_WORD = Object.freeze({ present: 'Ready', missing: 'Not ready', gate: 'Your yes at the action' })
export const DAYS = [['mon', 'Mon'], ['tue', 'Tue'], ['wed', 'Wed'], ['thu', 'Thu'], ['fri', 'Fri'], ['sat', 'Sat'], ['sun', 'Sun']]

/** 20 January, with the year only when it is not this one. */
export function dayWords(value, now = new Date()) {
  const at = new Date(String(value ?? '').length === 10 ? `${value}T12:00:00Z` : value)
  if (!value || Number.isNaN(at.getTime())) return ''
  const year = at.getUTCFullYear() === now.getUTCFullYear() ? {} : { year: 'numeric' }
  return dateFormat('en-GB', { day: 'numeric', month: 'long', ...year }).format(at)
}

/** 2 January 2027, 13:05 for an artifact version; the full date matters when two versions sit side by side. */
export function versionWords(value, now = new Date()) {
  const at = new Date(value)
  if (!value || Number.isNaN(at.getTime())) return ''
  return dateFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(at)
}

export function expectWords(expect) {
  if (!expect) return ''
  const { min, max, per } = expect
  return `${min === max ? max : min === 0 ? `up to ${max}` : `${min} to ${max}`} a ${per}`
}

/** Several sentences as one, however Hax ended them. */
export const listWords = (items) => `${items.map((x) => String(x).trim().replace(/[.;]+$/, '')).join('; ')}.`

/** What the person has seen: the version on screen now, and the one it replaced. The new words are marked against it. */
export function seenNext(seen, strategy) {
  const v = strategy.version
  if (!seen) return { base: v, latest: v }
  if (v <= seen.latest) return seen
  const old = strategy.past?.[seen.latest]
  const moved = old && Object.keys({ ...old, ...strategy.lines }).some((k) => old[k] !== strategy.lines[k])
  return { base: moved ? seen.latest : seen.base, latest: v }
}

/**
 * Everything a waiting change would do, as one short list to read before saying yes. Nothing it would do is left out: what
 * is only reworded is named at the end, and the whole plan is one press away.
 */
export function changeList(running, change, now = new Date()) {
  const steps = (plan) => plan.parts.flatMap((p) => p.steps)
  const has = (list, id) => list.find((x) => x.id === id)
  const low = (text) => (/^[A-Z][a-z]|^A /.test(text) ? `${text[0].toLowerCase()}${text.slice(1)}` : text)
  const bare = (text) => low(String(text).trim().replace(/[.;]+$/, ''))
  const extra = (a, b) => (b ?? []).filter((x) => !(a ?? []).includes(x))
  const [old, next] = [steps(running), steps(change)]
  const [covers, uncovers] = [extra(running.tracks, change.tracks), extra(change.tracks, running.tracks)]
  // A board named after the work it is for would only say the same thing twice.
  const looks = extra(running.boards, change.boards).filter((x) => !covers.includes(x))
  const unlooks = extra(change.boards, running.boards).filter((x) => !uncovers.includes(x))
  const some = (list) => (list.length > 3 ? `${list.slice(0, 3).join(', ')} and ${list.length - 3} more` : list.join(', '))
  const options = (x) => { const list = x.choices.map(bare); return `${list.slice(0, -1).join(', ')}, or ${list.at(-1)}` }
  const chooses = next.filter((x) => x.choices?.length && String(has(old, x.id)?.choices ?? '') !== String(x.choices))
  // By step, not by wording: a step that is only renamed is still the same wait, and one that stops is said to stop.
  const held = new Map(), freed = new Map()
  const waits = (x) => x.waits_for ?? []
  for (const x of next) {
    const was = has(old, x.id)
    if (!was) continue
    for (const w of waits(x)) if (!has(waits(was), w.id)) held.set(w.id, { ...w, list: [...(held.get(w.id)?.list ?? []), bare(x.label)] })
    for (const w of waits(was)) if (!has(waits(x), w.id) && has(next, w.id)) freed.set(w.id, { label: has(next, w.id).label, list: [...(freed.get(w.id)?.list ?? []), bare(x.label)] })
  }
  const changed = next.flatMap((x) => {
    const was = has(old, x.id)
    if (!was) return []
    const small = [
      ...(was.label !== x.label ? [`Was: ${bare(was.label)}`] : []),
      ...(was.who !== x.who ? [x.who === 'you' ? 'Now yours to do' : 'Now for Hax to do'] : []),
      ...(was.yes && !x.yes ? ['No longer waits for your yes'] : !was.yes && x.yes ? ['Now waits for your yes'] : []),
      // "Five days after: send the note" repeats another step's name, so only its number of days counts as a change.
      ...(was.when.split(' after')[0] !== x.when.split(' after')[0] ? [`Was ${/^\d+ days? after/.test(was.when) || !/^(When|Once|Only)/.test(was.when) ? was.when : low(was.when)}, now ${low(x.when)}`] : []),
    ]
    return small.length ? [{ says: x.label, small: small.join('. '), ...(was.yes && !x.yes ? { warns: true } : {}) }] : []
  })
  const day = (plan) => dayWords(plan.review?.on, now)
  const reworded = [
    ['the reason', running.why.says, change.why.says], ['what could hold it back', running.unsure, change.unsure], ['what we leave out', running.not_when, change.not_when],
    ['when we would change or stop it', [running.review?.change_if, running.review?.stop_if], [change.review?.change_if, change.review?.stop_if]],
  ].filter(([, a, b]) => JSON.stringify(a ?? []) !== JSON.stringify(b ?? [])).map(([name]) => name)
  return [
    ...(running.goal !== change.goal ? [{ says: `Goes for: ${bare(change.goal)}`, small: `Was: ${bare(running.goal)}` }] : []),
    ...(covers.length ? [{ says: `Also covers: ${some(covers)}` }] : []),
    ...(uncovers.length ? [{ says: `No longer covers: ${some(uncovers)}` }] : []),
    ...(looks.length ? [{ says: `Also looks on: ${some(looks)}` }] : []),
    ...(unlooks.length ? [{ says: `No longer looks on: ${some(unlooks)}` }] : []),
    ...chooses.map((x) => ({ says: `You choose: ${options(x)}`, small: x.label })),
    ...next.filter((x) => !has(old, x.id) && !chooses.includes(x)).map((x) => ({ says: x.label, small: `New, for ${x.who === 'you' ? 'you' : 'Hax'} to do. ${x.when}` })),
    ...[...held.values()].map((w) => ({ says: `Nothing gets past this until it is done: ${bare(w.label)}`, small: `Holds up: ${w.list.join('; ')}`, warns: true })),
    ...[...freed.values()].map((w) => ({ says: `No longer waits for: ${bare(w.label)}`, small: `Goes ahead: ${w.list.join('; ')}` })),
    ...old.filter((x) => !has(next, x.id)).map((x) => ({ says: `Stops: ${bare(x.label)}`, ...(x.who === 'you' ? {} : { small: x.when }) })),
    ...changed,
    ...change.signs.filter((x) => has(running.signs, x.id)?.label !== x.label).map((x) => ({ says: `Also counts: ${bare(x.label)}` })),
    ...running.signs.filter((x) => has(change.signs, x.id)?.label !== x.label).map((x) => ({ says: `No longer counts: ${bare(x.label)}` })),
    ...(day(running) !== day(change) ? [{ says: day(change) ? `We look at it again on ${day(change)}${day(running) ? `, not ${day(running)}` : ''}` : 'No day is set to look at it again' }] : []),
    ...(reworded.length ? [{ says: `Reworded: ${reworded.join(', ')}` }] : []),
  ]
}

/** Whose turn it is on a waiting change: "ready" for the person to read, or "writing" while Hax still has work to do on it. */
export const changeStage = (s) => (!s.proposed ? null : s.proposed.waits?.for === 'hax' ? 'writing' : 'ready')

/** The plan as it would be, in the shape the page reads. It has no counts and no buttons of its own: it is not running. */
export const asChanged = (s) => ({ ...s.proposed, status: 'change', look: null, builds_on: s.builds_on, cannot_yet: [], changes: [], past: {} })
/** The lines that would read differently. The reason is left plain: a whole paragraph marked says nothing. */
export const changeMarks = (s) => Object.fromEntries(Object.keys(s.proposed.lines).filter((k) => k !== 'why' && s.proposed.lines[k] !== s.lines[k]).map((k) => [k, null]))

/** { key: the words that stood there before }, for each line that now reads differently. A new line has null. */
export function changedLines(strategy, seen) {
  const old = seen && seen.base !== strategy.version ? strategy.past?.[seen.base] : null
  if (!old || strategy.status !== 'draft') return {}
  return Object.fromEntries(Object.keys(strategy.lines).filter((k) => old[k] !== strategy.lines[k]).map((k) => [k, old[k] ?? null]))
}

/**
 * A card's steps by who does them, since that is what the person needs to know: what is theirs, what runs without them,
 * and where it stops for their yes. Hax's own list is cut short; the person's steps and their yes never are.
 */
export function stepGroups(strategy, max = 4) {
  const steps = strategy.parts.flatMap((p) => p.steps)
  const hax = steps.filter((s) => !s.yes && s.who !== 'you')
  const first = hax.length > max ? new Set([...hax.filter((s) => s.time), ...hax].slice(0, max - 1)) : new Set(hax)
  return { you: steps.filter((s) => s.who === 'you'), hax: hax.filter((s) => first.has(s)), more: hax.length - first.size, yes: steps.filter((s) => s.yes) }
}

/** What is theirs to do now: a once-only step in a running plan that has not been done. */
export const yoursNow = (s) => (s.status === 'agreed' ? s.parts.flatMap((p) => p.steps).find((x) => x.who === 'you' && x.once && x.mark && !x.done?.count) ?? null : null)

/** Where a plan stands, in a few words, and whether it is waiting for the person. */
export function standing(s, now = new Date()) {
  if (s.status === 'agreed') {
    if (s.look?.open) return { words: 'Time to decide what happens next', tone: 'yours' }
    if (changeStage(s) === 'ready') return { words: 'Hax wants to change this plan', tone: 'yours' }
    return { words: `Running since ${dayWords(s.agreed_at, now)}`, tone: 'on' }
  }
  if (s.status === 'paused') return { words: 'Paused', tone: 'off' }
  if (s.status === 'ended') return { words: endedWord(s), tone: 'off' }
  if (s.waits?.for === 'hax') return { words: 'Hax is still finishing this', tone: 'off' }
  return { words: s.waits ? 'Suggested, with something for you to do first' : 'Suggested, waiting for your yes', tone: 'yours' }
}

/** The plan the page shows in full: the one asked for. With none asked for, the page lists them all. */
export const planShown = (list, id) => list.find((s) => s.id === id) ?? null

/** A card's id may name one thing that happened: strategy:name, or strategy:name:which one. */
export function splitCardId(value) {
  const [id, name = null, ...rest] = String(value ?? '').split(':')
  return { id, name, about: rest.length ? rest.join(':') : null }
}

/** What only the person can say happened, once each: the signs first, then the steps. */
export function markList(strategy) {
  const all = [...strategy.signs, ...strategy.parts.flatMap((p) => p.steps)].filter((x) => x.mark)
  return [...new Map(all.reverse().map((x) => [x.mark, { name: x.mark, label: x.label, ...(x.choices ? { choices: x.choices } : {}) }])).values()].reverse()
}

/** One honest line on whether it is too soon to judge. */
export function judgeWords(strategy, now = new Date()) {
  const { look } = strategy
  if (look && look.verdict !== 'too_early') return `${look.title}. ${look.because}`
  const on = strategy.review?.on
  if (!on) return ''
  if (strategy.review.due) return 'It is time to look at this again.'
  const days = Math.ceil((Date.parse(`${on}T00:00:00Z`) - now.getTime()) / 864e5)
  return `Too early to judge. We look again on ${dayWords(on, now)}, in ${days} ${days === 1 ? 'day' : 'days'}.`
}

/** What the person wants changed, as their own message, with the line it is about. */
export const changeMessage = (title, line, words) => `About "${line}" in "${title}": ${words.trim()}`

// Whether the page is open, and on which strategy. Kept here so the header can come and go without closing it.
let open = null
const listeners = new Set()
export const planOpen = () => open
export const subscribePlanOpen = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }
export function openPlan(id = '') { open = String(id ?? ''); for (const fn of listeners) fn() }
export function closePlan() { open = null; for (const fn of listeners) fn() }

/** What an ended strategy is called: one that ran was stopped, one never agreed was put aside. */
export const endedWord = (s) => (s?.agreed_at ? 'Stopped' : 'Put aside')
