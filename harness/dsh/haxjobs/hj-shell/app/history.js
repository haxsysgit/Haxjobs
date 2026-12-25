// Plan 033: the joined thread's pure helpers. HaxJobs shows one continuous thread: today's conversation with the
// earlier sessions of the lead line above it, oldest first, each London day behind a quiet divider. Earlier sessions
// are listed by DSH's session service and loaded on demand.
import { appWorkspace } from './sessions.js'
import { dateFormat } from './when.js'

const samePath = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '')

/** One instant's calendar day in Europe/London (YYYY-MM-DD). */
export function londonDayKey(instant) {
  const date = instant instanceof Date ? instant : new Date(instant)
  if (Number.isNaN(date.getTime())) return null
  const parts = dateFormat('en-CA', {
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
  return dateFormat('en-GB', {
    day: 'numeric', month: 'short', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }),
  }).format(date).replace(/\u00a0/g, ' ')
}

/** The earlier lead sessions in DSH's session list, oldest first, excluding the current session. */
export function leadLineIds({ list = null, workspaces = null, workspace = null, currentId = null, homeId = null } = {}) {
  const byId = list?.byId ?? {}
  if (!currentId) return []
  const ws = appWorkspace(workspaces?.items, workspace)
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  // Both lists: the workspace's own can miss a session made by a rollover or a restart (found 22 December, using the
  // live app: the session just left after a refresh was not drawn), while DSH's session list still has it.
  const ids = [...(ws?.sessionIds ?? []), ...Object.values(byId).filter((s) => s && workspace && samePath(s.cwd, workspace)).map((s) => s.id)]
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
