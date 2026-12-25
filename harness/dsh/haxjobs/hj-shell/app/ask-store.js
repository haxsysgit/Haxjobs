// Plan 047 (owner, 22 December: "and the question on the message box"): which question of Hax's is waiting. It is the
// latest turn's close; it goes as soon as the person says anything, and it stays through a fresh session, which has no
// turn of its own yet. Pure.
import { closeKeyOf } from './turn-plan.js'

// v3: v2 could hold a question copied from another person's chat while the app was opening.
export const ASK_STORE = 'haxjobs.ask.v3'
const KEEP_MS = 48 * 3600 * 1000
const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()

/** The question in a close, with up to two answers; null when it asks nothing. */
export function askOf(close, at = 0) {
  const question = words(close?.question)
  const options = (Array.isArray(close?.options) ? close.options : [])
    .map((o) => ({ label: words(o?.label ?? o?.reply), reply: String(o?.reply ?? o?.label ?? '').trim() }))
    .filter((o) => o.label && o.reply).slice(0, 2)
  return question && options.length ? { key: closeKeyOf(close), question, options, at } : null
}

/** What to show and what to keep, given the open session's plan and what was kept before. */
export function nextAsk(plan, stored, now = Date.now()) {
  const kept = stored && now - (stored.at || 0) < KEEP_MS ? stored : null
  if (!plan) return { show: null, keep: kept }
  if (plan.running) return { show: null, keep: null }
  if (Number(plan.turn) > 0) {
    const ask = askOf(plan.close, kept && kept.key === closeKeyOf(plan.close) ? kept.at : now)
    return { show: ask, keep: ask }
  }
  return { show: kept, keep: kept }
}
