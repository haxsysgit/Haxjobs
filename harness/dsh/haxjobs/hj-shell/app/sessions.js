// Plan 029: the sidebar's conversations are DSH's sessions in the app's own workspace. These are the same rules the old
// column used: only that workspace's non-blank sessions, newest first, with the running and waiting states.
const same = (a, b) => String(a ?? '').replace(/\/+$/, '') === String(b ?? '').replace(/\/+$/, '')

/** False only when the session says it was started in a folder, and that folder is not this one. */
export function inFolder(session, folder) {
  return !session?.cwd || same(session.cwd, folder)
}

/**
 * Whether a chat is this person's, for anything that shows or saves what was said in it. The browser and DSH hold every
 * person's chats, and the last one shown can be on screen for a moment while the app opens. Unknown means no.
 */
export function ownSession({ list, workspaces, folder, id } = {}) {
  const session = list?.byId?.[id]
  if (!session || !folder) return false
  if (session.cwd) return same(session.cwd, folder)
  return appWorkspace(workspaces?.items, folder)?.sessionIds?.includes(id) === true
}

/** A side chat, asked beside a page (hj-data/side-chat.mjs). It is Hax, but never Hax's own chat or a piece of work. */
export const isSideSession = (id) => String(id ?? '').startsWith('side-')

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
    .filter((s) => s && !s.blank && !archived.has(s.id) && !isSideSession(s.id))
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

/**
 * Plan 032 S1: the Session DSH's main view holds, when it is in the app's folder. The sidebar's New session button
 * (ui-workspace's startSession) retains its fresh Session as the main view, so Your search follows it, blank or not.
 */
export function mainViewSession(list, ws) {
  const ids = new Set(ws?.sessionIds ?? [])
  const byId = list?.byId ?? {}
  const folder = ws?.path ?? ws?.folder ?? ws?.cwd
  let best = null
  for (const s of Object.values(byId)) {
    if (!s || (s.retainedBy?.mainView ?? 0) <= 0) continue
    // DSH restores whatever this browser showed last, which may be another person's session; a folder with no
    // sessions yet has no ids to tell it apart, so the session's own folder is checked first.
    if (!inFolder(s, folder)) continue
    if (ids.size && !ids.has(s.id)) continue
    if (!best || (s.updatedAt ?? 0) > (best.updatedAt ?? 0)) best = s
  }
  return best?.id ?? null
}
