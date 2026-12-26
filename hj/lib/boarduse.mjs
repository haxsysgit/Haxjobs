// Plan 048 slice 8: whether this person's search looks at job boards, and for which strategies. Nobody has a Watchtower by
// default: an agreed strategy brings one, or it was already running before strategies. The clock that keeps the times
// (strategyclock.mjs) knows nothing of boards.
import { agreedStrategies, readChanges, readStrategyRecords, stepsOf } from './strategy.mjs'
import { isLook, nextSlot, runStrategyLook } from './strategyclock.mjs'
import { daysWords } from './daywords.mjs'
import { readRecipes } from './watchrecipes.mjs'
import { watchSources } from './watchstate.mjs'
import { zoneFor } from './place.mjs'

const looksOf = (strategy) => stepsOf(strategy).filter(isLook)

/**
 * The recipes the general look reads: those saved before strategies, less any an agreed strategy took over. One taken
 * over is not handed back when its strategy is paused or ended: the person stopped it.
 */
export function generalRecipes(root) {
  const agreedOnce = new Set(readChanges(root).filter((c) => c.action === 'agree').map((c) => c.strategy_id))
  const own = new Set(readStrategyRecords(root).filter((s) => s.status === 'agreed' || agreedOnce.has(s.id)).flatMap(looksOf).flatMap((x) => x.recipes))
  return readRecipes(root).filter((r) => r.runs_for !== 'strategy' && !own.has(r.id))
}

/** The look from before strategies: 'recipes', the older 'lists', or null when this person never had one. */
export function generalLook(root) {
  const saved = readRecipes(root)
  if (generalRecipes(root).length) return 'recipes'
  if (saved.length) return null
  return Object.values(watchSources(root)).some((v) => (Array.isArray(v) ? v.length : v) > 0) ? 'lists' : null
}

/** Whether this person has a Watchtower at all, and for which strategies. A draft or paused strategy brings none. */
export function boardUse(root, { now = new Date() } = {}) {
  const zone = zoneFor(root)
  const looks = agreedStrategies(root).flatMap((s) => looksOf(s).map((x) => ({ strategy: s.id, title: s.title, step: x.id, label: x.label, at: x.starts.at, when: `${daysWords(x.starts.days)} at ${x.starts.at}`, next: nextSlot(x.starts, now, zone) })))
  const general = generalLook(root) !== null
  return { in_use: general || looks.length > 0, general, looks, next: looks.map((l) => l.next).filter(Boolean).sort()[0] ?? null }
}

/** Every strategy's boards, now: the person pressed Look now, or Hax asked. One that fails does not stop the others. */
export async function runStrategyLooks(root, options = {}) {
  const out = []
  for (const { strategy, step } of boardUse(root, options).looks) {
    try { out.push(await runStrategyLook(root, strategy, step, options)) } catch (error) { out.push({ ok: false, strategy, candidates: 0, error: String(error?.message ?? error) }) }
  }
  return out
}

/** What the agreed strategies do next at their set times, soonest first, for the person to see. */
export function nextPlanned(root, { now = new Date(), limit = 3 } = {}) {
  const agreed = agreedStrategies(root)
  const zone = zoneFor(root)
  const next = agreed.flatMap((s) => stepsOf(s).filter((x) => x.starts.on === 'time').map((x) => ({ strategy: s.id, title: s.title, label: x.label, who: x.actor === 'person' ? 'you' : 'hax', at: nextSlot(x.starts, now, zone) }))).filter((x) => x.at)
  return { agreed: agreed.map((s) => ({ id: s.id, title: s.title })), next: next.sort((a, b) => a.at.localeCompare(b.at)).slice(0, limit) }
}
