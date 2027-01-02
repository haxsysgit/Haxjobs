// Plan 059 slice 3E: pure shaping for an active watch on the artifact shelf and in the detail sheet. No React, no fetch
// and no colours. The host returns this record only while the real schedule is off or the last look failed, and the
// schedule control calls the real Settings owner route. Nothing here invents a time, a schedule or a failure string;
// a failed look is shown as the real last look, last found and next look the watch host holds.
import { watchNeedsShelf } from '../artifact-format.js'

export const WATCH_KIND = 'watch'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const list = (value) => (Array.isArray(value) ? value : [])
const objectOf = (value) => (isObject(value) ? value : null)

/** The real snapshot the host sent with the watch record. */
export function watchSnapshot(artifact) {
  return objectOf(artifact?.snapshot) ?? {}
}

const scheduleOffOf = (snapshot, control) => {
  if (control === 'resume') return true
  if (control === 'retry') return false
  if (typeof snapshot.schedule === 'boolean') return !snapshot.schedule
  if (typeof snapshot.paused === 'boolean') return snapshot.paused
  const schedule = objectOf(snapshot.schedule)
  if (schedule) {
    if (schedule.on === false || schedule.enabled === false || schedule.schedule === false) return true
    if (schedule.on === true || schedule.enabled === true || schedule.schedule === true) return false
  }
  if (typeof snapshot.schedule_on === 'boolean') return !snapshot.schedule_on
  if (typeof snapshot.settings?.watch?.schedule === 'boolean') return !snapshot.settings.watch.schedule
  return null
}

/** The real control the host asked for: resume the paused schedule, or retry a failed look. Empty when neither. */
export function watchControl(artifact) {
  const given = clean(artifact?.control).toLowerCase()
  if (given === 'resume' || given === 'retry') return given
  const snapshot = watchSnapshot(artifact)
  const off = scheduleOffOf(snapshot, '')
  if (off === true) return 'resume'
  if (snapshot.last_ok === false) return 'retry'
  const title = clean(artifact?.title).toLowerCase()
  if (title.includes('pause') || title.includes('off')) return 'resume'
  if (title.includes('look')) return 'retry'
  return ''
}

/** Whether the real schedule setting is on, off, or unknown from what the host sent. Paused wins over a failed look. */
export function watchOn(artifact, control = watchControl(artifact)) {
  if (control === 'resume') return false
  if (control === 'retry') return true
  const off = scheduleOffOf(watchSnapshot(artifact), control)
  return off === true ? false : off === false ? true : null
}

/** The one real schedule control the sheet may draw, or null when the host gave no schedule state to change. */
export function watchToggle(artifact) {
  const control = watchControl(artifact)
  if (control === 'resume') return { action: 'resume', on: false, next: true, label: 'Resume schedule', busyLabel: 'Resuming…' }
  if (control === 'retry') return { action: 'pause', on: true, next: false, label: 'Pause schedule', busyLabel: 'Pausing…' }
  return null
}

/** Whether a watch record belongs on the shelf: only while the host sends the real active control. */
export function watchOnShelf(artifact) {
  return watchNeedsShelf(artifact)
}

function hourWords(value) {
  const out = []
  for (const item of list(value)) {
    if (typeof item === 'number' && Number.isFinite(item)) {
      const h = Math.trunc(item)
      if (h >= 0 && h <= 23) out.push(`${String(h).padStart(2, '0')}:00`)
    } else if (typeof item === 'string') {
      const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(item.trim())
      if (!m) continue
      const h = Number(m[1])
      if (h >= 0 && h <= 23) out.push(`${String(h).padStart(2, '0')}:${m[2] ?? '00'}`)
    }
  }
  return [...new Set(out)]
}

/** The real look times the host sent, as HH:MM words. Empty when the host sent none. */
export function watchHours(artifact) {
  const snapshot = watchSnapshot(artifact)
  const schedule = objectOf(snapshot.schedule) ?? {}
  const candidates = [
    snapshot.times, schedule.times, snapshot.hours, schedule.hours,
    snapshot.watch?.hours, snapshot.settings?.watch?.hours,
  ]
  for (const candidate of candidates) {
    const words = hourWords(candidate)
    if (words.length) return words
  }
  return []
}

const clockOf = (date) => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`

/** A real time from the host: friendly words stay as written, an ISO stamp reads as a short date and clock. */
export function watchWhenWords(value) {
  if (value === null || value === undefined) return ''
  if (typeof value === 'number' && Number.isFinite(value)) {
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '' : `${date.getDate()} ${MONTHS[date.getMonth()]} ${clockOf(date)}`
  }
  if (typeof value !== 'string') return ''
  const text = clean(value)
  if (!text) return ''
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(text)) return text
  const date = new Date(text)
  if (Number.isNaN(date.getTime())) return text
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${clockOf(date)}`
}

const firstWhen = (values) => {
  for (const value of values) {
    const words = watchWhenWords(value)
    if (words) return words
  }
  return ''
}

const lastOkOf = (snapshot) => {
  if (typeof snapshot.last_ok === 'boolean') return snapshot.last_ok
  if (typeof snapshot.schedule_state?.last_ok === 'boolean') return snapshot.schedule_state.last_ok
  if (typeof snapshot.last?.ok === 'boolean') return snapshot.last.ok
  return null
}

const joinWords = (items) => {
  if (items.length <= 1) return items[0] ?? ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`
}

const foundOf = (snapshot) => {
  const raw = snapshot.last_found ?? snapshot.found ?? snapshot.schedule_state?.found
  if (raw === null || raw === undefined || raw === '') return null
  const number = Number(raw)
  return Number.isFinite(number) ? number : null
}

/** The real title, state, schedule facts and control the shelf card and the sheet show for an active watch. */
export function watchView(artifact) {
  const snapshot = watchSnapshot(artifact)
  const control = watchControl(artifact)
  const on = watchOn(artifact, control)
  const title = clean(artifact?.title)
    || (control === 'resume' ? 'Watch paused' : control === 'retry' ? 'Watch needs a look' : 'Watch')
  const times = watchHours(artifact)
  const zone = clean(snapshot.zone ?? snapshot.schedule?.zone ?? snapshot.time_zone ?? snapshot.settings?.place?.time_zone ?? '')
  const next = firstWhen([snapshot.next_run_when, snapshot.next_look_when, snapshot.next_run, snapshot.next_look, snapshot.next])
  const last = firstWhen([snapshot.last_run_when, snapshot.last_look_when, snapshot.last_run, snapshot.last_look, snapshot.last])
  const lastOk = lastOkOf(snapshot)
  const found = foundOf(snapshot)
  const paused = control === 'resume' || on === false
  const timesLine = times.length ? `Looks at ${joinWords(times)}${zone ? ` (${zone})` : ''}` : ''
  const statusLabel = paused ? 'Paused' : 'Needs a look'
  const say = paused
    ? 'Scheduled looks are off. Resume the schedule when you want them to run again.'
    : 'The last look did not finish, so the watch needs a look. Open it to see what happened or run it again.'
  const line = paused ? 'Scheduled looks are off.' : 'The last look did not finish.'
  const metaParts = paused
    ? [timesLine || 'Schedule is off', last ? `Last look ${last}` : 'Not looked yet', next ? `Next ${next} when on` : '']
    : [last ? `Last look ${last}` : 'Not looked yet', next ? `Next look ${next}` : '', timesLine]
  const facts = []
  facts.push({
    key: 'schedule',
    label: 'Schedule',
    value: paused ? (timesLine ? `Off. ${timesLine}.` : 'Off.') : (timesLine ? `On. ${timesLine}.` : 'On.'),
  })
  facts.push({
    key: 'next',
    label: 'Next look',
    value: next
      ? (paused ? `${next}, once the schedule is back on` : next)
      : (paused ? 'No next look while the schedule is off.' : 'No next look set.'),
  })
  facts.push({
    key: 'last',
    label: 'Last look',
    value: last
      ? (lastOk === false ? `${last}, did not finish.` : last)
      : (lastOk === false ? 'Did not finish.' : 'Not looked yet.'),
  })
  if (found !== null) facts.push({ key: 'found', label: 'Found last look', value: `${found} new role${found === 1 ? '' : 's'}.` })
  return {
    title,
    control,
    scheduleOn: on,
    paused,
    statusLabel,
    tone: 'yours',
    statusState: 'pending',
    times,
    zone,
    timesLine,
    next,
    last,
    lastOk,
    found,
    say,
    line,
    meta: metaParts.filter(Boolean).join(' · '),
    facts,
    toggle: watchToggle(artifact),
  }
}

export default {
  WATCH_KIND, watchControl, watchHours, watchOn, watchOnShelf, watchSnapshot, watchToggle, watchView, watchWhenWords,
}
