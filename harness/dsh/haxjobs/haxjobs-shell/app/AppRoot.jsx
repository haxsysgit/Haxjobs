import React, { useEffect, useMemo, useRef, useState } from 'react'
import { HaxApp } from './HaxApp.jsx'
import { LiveThread } from './LiveThread.jsx'
import { appWorkspace, chatRows } from './sessions.js'

/**
 * The frame's main panel and the only thing it shows: one Session retained, its own SessionProvider, and the app's
 * session-scoped seat inside it. Selecting another conversation swaps the retained reference, so the whole app (and its
 * thread) follows it.
 */
export function AppRoot({ useSessions, useWorkspaces, useSessionStatus, SessionProvider, renderSlot, retain, create, openChat, workspace, selectPanel }) {
  const list = useSessions ? useSessions((s) => s) : null
  const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
  const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
  const rows = useMemo(() => chatRows({ list, workspaces, statuses, workspace }), [list, workspaces, statuses, workspace])
  const ws = appWorkspace(workspaces?.items, workspace)
  const [current, setCurrent] = useState(null)
  const [ref, setRef] = useState(null)
  const creating = useRef(false)
  const ready = Boolean(ws?.workspaceId)

  // A page load must not leave another Session behind. A retainable Session is needed for the composer, so reuse the
  // folder's own newest blank one, and failing that the newest one it lists, before creating anything.
  const blank = useMemo(() => {
    const ids = ws?.sessionIds ?? []
    for (const id of ids) if (list?.byId?.[id]?.blank) return id
    return ids.find((id) => list?.byId?.[id]) ?? null
  }, [list, ws])

  useEffect(() => {
    if (!ready) return
    if (rows.length) { if (!current || !rows.some((r) => r.id === current)) setCurrent(rows[0].id); return }
    if (current || creating.current || list?.phase !== 'ready') return
    if (blank) { setCurrent(blank); return }
    creating.current = true
    Promise.resolve(create?.(ws.workspaceId)).then((id) => { if (id) setCurrent(id) }).catch((e) => console.warn('haxjobs: could not start a chat', e)).finally(() => { creating.current = false })
  }, [current, ready, rows, ws, create, list])

  const heldRef = useRef(null)
  useEffect(() => {
    if (!current || !retain) return
    let held = null
    try { held = retain(current) } catch (e) { console.warn('haxjobs: could not retain the chat', e); return }
    const before = heldRef.current
    heldRef.current = held
    setRef(held)
    // The provider may still be rendering the old reference for one commit; release it after the new one is in place.
    if (before && before !== held) setTimeout(() => before.release?.(), 0)
  }, [current, retain])
  useEffect(() => () => { heldRef.current?.release?.() }, [])

  const newChat = async () => {
    if (!ready) return
    try { const id = await create?.(ws.workspaceId); if (id) { setCurrent(id); openChat?.(id) } } catch (e) { console.warn('haxjobs: could not start a new chat', e) }
  }

  /** A chat opens DSH's own conversation panel: that is the chat surface, and the only place its events are drawn. */
  const selectChat = (id) => {
    if (!id) return
    setCurrent(id)
    openChat?.(id)
  }

  if (!ref) return <div className="hx-boot"><span className="hx-pulse" /><span>Opening your search…</span></div>
  return (
    <SessionProvider session={ref}>
      {renderSlot('haxjobs.app', { currentId: current, onSelect: selectChat, onNew: newChat, workspace, chats: rows, renderSlot })}
    </SessionProvider>
  )
}
