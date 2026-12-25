// Plan 032 H1: At work lists DSH's sessions in the app's folder, newest first, grouped Now (running or waiting),
// Today and Earlier. Each row has a plain label (the session title, or the haxjobs.task projection when present) and
// one of four states: running, waiting on you, done, stopped. The shapes are pure and tested in the VM loader.
import { appWorkspace, isSideSession } from './sessions.js'

export const AT_WORK_LIMIT = 8
export const AT_WORK_GROUPS = Object.freeze([
  Object.freeze({ key: 'now', label: 'Now' }),
  Object.freeze({ key: 'today', label: 'Today' }),
  Object.freeze({ key: 'earlier', label: 'Earlier' }),
])

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/** The haxjobs.task projection for one session, from its summary or its live projection store. */
export function workTaskOf(summary, list, id) {
  const fromSummary = summary?.projectionValues?.['haxjobs.task']
  if (fromSummary && typeof fromSummary === 'object' && !Array.isArray(fromSummary)) return fromSummary
  const fromStore = list?.projectionsBySession?.[id]?.values?.['haxjobs.task']
  return fromStore && typeof fromStore === 'object' && !Array.isArray(fromStore) ? fromStore : null
}

/** A plain label: the task projection's label or title when present, else the session title, else its prompt. */
export function workLabel(summary, task) {
  const t = task && typeof task === 'object' && !Array.isArray(task) ? task : null
  const taskTitle = clean(t?.label) || clean(t?.title)
  if (taskTitle) return taskTitle
  const title = clean(summary?.title)
  if (title) return title
  const display = clean(summary?.displayTitle)
  if (display && display !== summary?.id) return display
  const prompt = clean(t?.prompt)
  if (prompt) return prompt.length > 64 ? `${prompt.slice(0, 63).trimEnd()}…` : prompt
  return 'Untitled'
}

/** One of running, waiting, done, stopped, from DSH's session status and the haxjobs.task projection. */
export function workStatus(summary, status, task) {
  if (status?.pendingInteraction) return 'waiting'
  const running = status?.running ?? summary?.running ?? task?.running ?? false
  if (running === true) return 'running'
  const reason = task?.ended?.reason
  if (status?.completionFailed === true) return 'stopped'
  if (typeof reason === 'string' && reason !== '' && reason !== 'completed') return 'stopped'
  return 'done'
}

/** The sessions in the app's folder that At work lists, newest first. */
export function atWorkRows({ list, workspaces, statuses, workspace, now = Date.now() } = {}) {
  void now
  const ws = appWorkspace(workspaces?.items, workspace)
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  const byId = list?.byId ?? {}
  const ids = ws ? (ws.sessionIds ?? []) : (workspace ? [] : (list?.ids ?? Object.keys(byId)))
  const statusOf = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
  const rows = []
  for (const id of ids) {
    const summary = byId[id]
    if (!summary || summary.blank === true || archived.has(id)) continue
    if (summary.origin === 'subagent' || summary.origin === 'side' || isSideSession(id)) continue
    const task = workTaskOf(summary, list, id)
    const status = workStatus(summary, statusOf(id), task)
    const updatedAt = Number.isFinite(summary.updatedAt) ? summary.updatedAt : 0
    rows.push({
      id,
      label: workLabel(summary, task),
      status,
      updatedAt,
      item: typeof task?.item === 'string' ? task.item : null,
      current: (summary.retainedBy?.mainView ?? 0) > 0,
    })
  }
  return rows.sort((a, b) => (b.updatedAt - a.updatedAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

const sameDay = (a, b) => {
  const left = new Date(a)
  const right = new Date(b)
  return left.getFullYear() === right.getFullYear() && left.getMonth() === right.getMonth() && left.getDate() === right.getDate()
}

/** The At work groups, in order Now, Today, Earlier, each with its rows newest first. */
export function atWorkGroups(input = {}) {
  const now = input.now ?? Date.now()
  const buckets = { now: [], today: [], earlier: [] }
  for (const row of atWorkRows({ ...input, now })) {
    if (row.status === 'running' || row.status === 'waiting') buckets.now.push(row)
    else if (sameDay(row.updatedAt, now)) buckets.today.push(row)
    else buckets.earlier.push(row)
  }
  return AT_WORK_GROUPS.map((group) => ({ ...group, rows: buckets[group.key] }))
}

/** At most eight rows per group until Show all is pressed. */
export function shownWorkRows(rows = [], showAll = false, limit = AT_WORK_LIMIT) {
  const list = Array.isArray(rows) ? rows : []
  return showAll ? list : list.slice(0, limit)
}

/**
 * The conversation's remembered lead talk. Inspecting a run from At work does not replace it; New Session and any
 * other change of DSH's main view do. The Hax row opens the lead talk rather than the run last inspected.
 */
export function createLeadTalk() {
  let lead = null
  let inspected = null
  let lastMain = null
  const aliveState = (id, alive) => Boolean(id) && (typeof alive === 'function' ? alive(id) : true)
  return {
    get current() { return lead },
    observe(mainId) {
      if (!mainId || mainId === lastMain) return
      lastMain = mainId
      if (inspected !== null && mainId === inspected) { inspected = null; return }
      inspected = null
      lead = mainId
    },
    inspect(id) { inspected = id ?? null },
    haxTarget({ mainId = null, alive } = {}) {
      if (lead && lead !== mainId && aliveState(lead, alive)) return { kind: 'open', id: lead }
      if (mainId && aliveState(mainId, alive)) return { kind: 'panel' }
      if (lead && aliveState(lead, alive)) return { kind: 'open', id: lead }
      return { kind: 'new' }
    },
  }
}
