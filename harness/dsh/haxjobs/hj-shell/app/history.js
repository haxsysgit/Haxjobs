// Plan 033: the joined thread's pure helpers. HaxJobs shows one continuous thread: today's conversation with the
// earlier sessions of the lead line above it, oldest first, each London day behind a quiet divider. Earlier sessions
// are listed by DSH's session service and loaded on demand.
import { appWorkspace } from './sessions.js'

const samePath = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '')

/** One instant's calendar day in Europe/London (YYYY-MM-DD). */
export function londonDayKey(instant) {
  const date = instant instanceof Date ? instant : new Date(instant)
  if (Number.isNaN(date.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(date)
  const part = (type) => parts.find((p) => p.type === type)?.value ?? ''
  const year = part('year'), month = part('month'), day = part('day')
  return year && month && day ? `${year}-${month}-${day}` : null
}

/** The calendar day before a YYYY-MM-DD key. */
export function previousDayKey(dayKey) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dayKey ?? ''))
  if (!m) return null
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1))
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

/** The quiet divider label: Today, Yesterday, 14 Dec, or 14 Dec 2025 in another year. */
export function quietDayLabel(dayKey, todayKey) {
  if (!dayKey) return ''
  if (!todayKey) return dayKey
  if (dayKey === todayKey) return 'Today'
  if (dayKey === previousDayKey(todayKey)) return 'Yesterday'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayKey)
  if (!m) return dayKey
  const date = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const sameYear = m[1] === String(todayKey).slice(0, 4)
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date).replace(/\u00a0/g, ' ')
}

/** The earlier lead sessions in DSH's session list, oldest first, excluding the current session. */
export function leadLineIds({ list = null, workspaces = null, workspace = null, currentId = null, homeId = null } = {}) {
  const byId = list?.byId ?? {}
  if (!currentId) return []
  const ws = appWorkspace(workspaces?.items, workspace)
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  const ids = ws?.sessionIds?.length
    ? ws.sessionIds
    : Object.values(byId).filter((s) => s && workspace && samePath(s.cwd, workspace)).map((s) => s.id)
  const seen = new Set()
  return ids
    .map((id) => byId[id])
    .filter((s) => s && s.id !== currentId && !seen.has(s.id) && seen.add(s.id))
    .filter((s) => s.blank !== true && !archived.has(s.id) && s.origin !== 'subagent' && s.origin !== 'side')
    .filter((s) => String(s.id).startsWith('session-') || s.id === homeId || s.title === 'Today')
    .filter((s) => !workspace || !s.cwd || samePath(s.cwd, workspace))
    .sort((a, b) => (Number(a.updatedAt) || 0) - (Number(b.updatedAt) || 0) || String(a.id).localeCompare(String(b.id)))
    .map((s) => s.id)
}

/** Group ordered loaded sessions by their London day, preserving order and merging same-day sessions. */
export function earlierDayGroups(items = []) {
  const out = []
  for (const item of Array.isArray(items) ? items : []) {
    if (!item) continue
    const last = out.at(-1)
    if (item.day && last && last.day === item.day) last.items.push(item)
    else if (!item.day && last && last.day === null) last.items.push(item)
    else out.push({ day: item.day ?? null, items: [item] })
  }
  return out
}
