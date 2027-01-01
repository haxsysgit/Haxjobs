// Plan 047: the pure part of the stale pass, shared by hj stale and the Needs you read, so a card whose deadline has
// passed says so even before Hax settles it. No imports: it only reads the item it is given.
export const OVERDUE_DAYS = 7
const DAY = 86400000
const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 }
const WEEKDAYS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const SETTLED_STATES = new Set(['closed'])

export const cleanWords = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10)
const MONTH_WORDS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const dayWords = (key, now = new Date()) => { const [y, m, d] = key.split('-').map(Number); return `${d} ${MONTH_WORDS[m - 1]}${y !== new Date(now).getUTCFullYear() ? ` ${y}` : ''}` }

const WEEKDAY = '(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\s+)?'
const PROMISE = new RegExp(`\\b(?:by|before|until|till|due|closes?|closing|deadline|expires?|no later than)\\s+(?:the\\s+)?${WEEKDAY}`, 'i')

/**
 * The deadline dates written in a piece of text: only a date that follows deadline words ("by Friday 11 Dec",
 * "closes 2026-12-11", "until 3 January"). A date that only says when something happened ("Offer from Example, 17 Dec")
 * is not a promise and is left alone.
 */
export function datesIn(text, now = new Date()) {
  const out = []
  const s = String(text ?? '')
  const before = new RegExp(`${PROMISE.source}$`, 'i')
  const promised = (index) => before.test(s.slice(Math.max(0, index - 40), index))
  const year = new Date(now).getUTCFullYear()
  for (const m of s.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) if (promised(m.index)) out.push(`${m[1]}-${m[2]}-${m[3]}`)
  for (const m of s.matchAll(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?\b/gi)) {
    const month = MONTHS[m[2].toLowerCase()]
    let y = m[3] ? Number(m[3]) : year
    const nowMs = new Date(now).getTime()
    if (!m[3]) {
      // A weekday named beside the date can settle the year ("Closes Sun 3 Jan." read on 31 December is next year).
      const before = s.slice(Math.max(0, m.index - 24), m.index)
      const wd = /(?:^|[^a-z])(sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?\.?\s*$/i.exec(before)
      let picked = false
      if (wd) {
        const want = WEEKDAYS[wd[1].toLowerCase().slice(0, 3)]
        const candidates = [y - 1, y, y + 1].filter((yy) => {
          const d = new Date(Date.UTC(yy, month, Number(m[1])))
          return d.getUTCMonth() === month && d.getUTCDate() === Number(m[1]) && d.getUTCDay() === want
        })
        if (candidates.length) {
          candidates.sort((a, b) => Math.abs(Date.UTC(a, month, Number(m[1])) - nowMs) - Math.abs(Date.UTC(b, month, Number(m[1])) - nowMs))
          y = candidates[0]
          picked = true
        }
      }
      // With no weekday, a date more than four months ahead was written last year ("28 Dec" read in January).
      if (!picked && Date.UTC(y, month, Number(m[1])) - nowMs > 120 * DAY) y -= 1
    }
    const d = new Date(Date.UTC(y, month, Number(m[1])))
    if (d.getUTCMonth() === month && promised(m.index)) out.push(dayKey(d.getTime()))
  }
  return out
}

/** Why one Needs you item no longer holds, as plain reasons; empty when it still holds. */
export function staleReasons(n, now = new Date()) {
  if (!n || typeof n !== 'object') return []
  const nowMs = new Date(now).getTime()
  const today = dayKey(nowMs)
  const text = [n.title, n.say, n.full, n.more, n.meanwhile, n.work].map(cleanWords).filter(Boolean).join(' ')
  const reasons = []
  const dueMs = Date.parse(String(n.due ?? ''))
  const dueFuture = Number.isFinite(dueMs) && dueMs >= nowMs
  const dueDay = dueFuture ? new Date(dueMs) : null
  const passed = datesIn(text, now).filter((d) => {
    if (d >= today) return false
    // A yearless date in the words ("Closes 3 Jan.") can be read in the wrong year; when the item carries a future
    // due date on the same day and month, that due date is the authority.
    if (dueDay) {
      const [, m, day] = d.split('-').map(Number)
      if (m - 1 === dueDay.getUTCMonth() && day === dueDay.getUTCDate()) return false
    }
    return true
  })
  if (passed.length) {
    const last = passed.sort().at(-1)
    reasons.push({ kind: 'date_passed', words: `Its deadline, ${dayWords(last, now)}, has passed.` })
  }
  if (Number.isFinite(dueMs) && nowMs - dueMs > OVERDUE_DAYS * DAY) {
    const days = Math.floor((nowMs - dueMs) / DAY)
    reasons.push({ kind: 'long_overdue', words: `It was due ${days} days ago.` })
  }
  // A message still waiting for an answer is newer than what closed the role (mailNeeds drops the settled ones), so a
  // closed role does not make a fresh offer or invitation out of date.
  if (n.app_id && n.source !== 'mail' && SETTLED_STATES.has(String(n.job_state ?? ''))) reasons.push({ kind: 'role_moved_on', words: 'The role is now closed.' })
  // A card asking to prepare or send a role whose closing date has passed asks for something that can no longer happen.
  const roleAsk = (n.answers ?? []).some((a) => ['prepare_role', 'later'].includes(a?.op?.name)) || n.kind === 'go_ahead'
  if (roleAsk && n.app_id && Number.isFinite(dueMs) && dueMs < nowMs && !reasons.some((r) => r.kind === 'role_moved_on')) {
    reasons.push({ kind: 'role_closing_passed', words: 'The role it asks about stopped taking applications.' })
  }
  return reasons
}
