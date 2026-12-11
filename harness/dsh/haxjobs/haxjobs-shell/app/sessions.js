// Plan 029: the sidebar's conversations are DSH's sessions in the app's own workspace. These are the same rules the old
// column used: only that workspace's non-blank sessions, newest first, with the running and waiting states.
const same = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '')

export function appWorkspace(items, path) {
  return (items ?? []).find((w) => same(w.path, path) || same(w.folder, path) || same(w.cwd, path)) ?? null
}

export function chatRows({ list, workspaces, statuses, workspace }) {
  const ws = appWorkspace(workspaces?.items, workspace)
  if (!ws) return []
  const archived = new Set(workspaces?.archivedSessionIds ?? [])
  const byId = list?.byId ?? {}
  const get = (id) => (typeof statuses?.get === 'function' ? statuses.get(id) : statuses?.[id])
  return (ws.sessionIds ?? [])
    .map((id) => byId[id])
    .filter((s) => s && !s.blank && !archived.has(s.id))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .map((s) => {
      const st = get(s.id)
      const state = st?.pendingInteraction ? 'waiting' : (st?.running ?? s.running) ? 'running' : st?.completionUnread ? 'unread' : 'idle'
      return { id: s.id, title: (s.title ?? '').trim() || 'Untitled', state, updatedAt: s.updatedAt ?? 0, current: (s.retainedBy?.mainView ?? 0) > 0 }
    })
}

export function latestSession(rows) {
  return rows[0]?.id ?? null
}
