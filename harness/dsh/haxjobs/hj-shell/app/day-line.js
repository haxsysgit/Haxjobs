// Plan 047 (walkthrough; owner, 21 December): a new day in the Hax conversation is a clear date line, and under today's
// line a short "since" card from what the search records (the same hub items For you reads), so the person sees what
// moved before they scroll. Pure parts; day-dividers.js places them.
import { foldItems, rowView } from './v3/hub.js'
import { plainWords } from './v3/plain.js'

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function parts(key) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key ?? ''))
  if (!m) return null
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  return { y: Number(m[1]), d, ms: d.getTime() }
}

/** "Today, Monday 21 December"; "Yesterday, Sunday 20 December"; "Friday 18 December"; another year adds it. */
export function dayLineLabel(dayKey, todayKey) {
  const p = parts(dayKey)
  if (!p) return String(dayKey ?? '')
  const t = parts(todayKey)
  const base = `${DAY_NAMES[p.d.getUTCDay()]} ${p.d.getUTCDate()} ${MONTHS[p.d.getUTCMonth()]}${t && t.y !== p.y ? ` ${p.y}` : ''}`
  if (!t) return base
  const diff = Math.round((t.ms - p.ms) / 86400000)
  if (diff === 0) return `Today, ${base}`
  if (diff === 1) return `Yesterday, ${base}`
  return base
}

/** "Since yesterday", "Since Friday", "Since 2 December": how the card names the last day the person spoke. */
export function sinceWords(prevDayKey, todayKey) {
  const p = parts(prevDayKey)
  const t = parts(todayKey)
  if (!p || !t) return 'Since we last spoke'
  const diff = Math.round((t.ms - p.ms) / 86400000)
  if (diff <= 1) return 'Since yesterday'
  if (diff < 7) return `Since ${DAY_NAMES[p.d.getUTCDay()]}`
  return `Since ${p.d.getUTCDate()} ${MONTHS[p.d.getUTCMonth()]}`
}

/**
 * The since card's lines: what the search recorded after the last day the person spoke (its whole day counts as
 * seen), newest first, at most `max` lines, then how many things wait on them. Nothing is said that the hub items or
 * the Needs you count do not hold; with no news, null.
 */
export function sinceLines({ items = [], prevDayKey = null, waiting = 0, max = 3 } = {}) {
  const p = parts(prevDayKey)
  const cut = p ? p.ms + 86400000 : 0
  const fresh = (Array.isArray(items) ? items : []).filter((i) => {
    const ms = Date.parse(String(i?.at ?? ''))
    return Number.isFinite(ms) && ms >= cut
  })
  const lines = foldItems(fresh).slice(0, max).map((row) => {
    const v = rowView(row)
    const title = plainWords(String(v?.title ?? '').trim())
    const detail = plainWords(String(v?.detail ?? '').trim())
    return title ? `${title}${detail ? `. ${detail}` : ''}` : null
  }).filter(Boolean)
  // What waits is already on the Needs you tab beside the chat; alone it is not news.
  const n = Number(waiting) || 0
  if (n > 0 && lines.length) lines.push(`${n} ${n === 1 ? 'thing waits' : 'things wait'} on you in Needs you.`)
  return lines.length ? lines : null
}
