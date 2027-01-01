// Plan 047 (walkthrough; owner, 21 December): a new day in the Hax conversation is a clear date line.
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
  if (diff === 0) return `Today · ${base}`
  if (diff === 1) return `Yesterday · ${base}`
  return base
}
