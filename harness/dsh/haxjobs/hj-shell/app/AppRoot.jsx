import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { appWorkspace, chatRows, mainViewSession } from './sessions.js'
import { PlaceFrame } from './Place.jsx'
import { placeById } from './places.js'
import { homeSession, placePaths } from './store.js'
import { loadHome, noteHome } from './live.js'

/**
 * Your search's panel: one Session retained, its own SessionProvider, and the app's session-scoped seat inside it.
 * Plan 032 S1: the column lists no chats, so the Session shown is the one DSH's main view holds when there is one (the
 * sidebar's New session button puts a fresh talk with Hax there), and otherwise the folder's newest.
 */
export function AppRoot({ useSessions, useWorkspaces, useSessionStatus, useTheme, useDocumentPortal, useDocumentViewport, SessionProvider, renderSlot, retain, create, openMain, workspace, selectPanel }) {
  const list = useSessions ? useSessions((s) => s) : null
  const workspaces = useWorkspaces ? useWorkspaces((s) => s) : null
  const statuses = useSessionStatus ? useSessionStatus((s) => s) : null
  const rows = useMemo(() => chatRows({ list, workspaces, statuses, workspace }), [list, workspaces, statuses, workspace])
  const ws = appWorkspace(workspaces?.items, workspace)
  const [current, setCurrent] = useState(null)
  const [ref, setRef] = useState(null)
  const [homeReady, setHomeReady] = useState(false)
  const creating = useRef(false)
  const ready = Boolean(ws?.workspaceId)
  const main = useMemo(() => mainViewSession(list, ws), [list, ws])

  // A page load must not leave another Session behind. A retainable Session is needed for the composer, so reuse the
  // folder's own newest blank one, and failing that the newest one it lists, before creating anything.
  const blank = useMemo(() => {
    const ids = ws?.sessionIds ?? []
    for (const id of ids) if (list?.byId?.[id]?.blank) return id
    return ids.find((id) => list?.byId?.[id]) ?? null
  }, [list, ws])

  // Which Session Your search shows, kept in step with DSH's main view in both directions:
  // - DSH reveals its chat (New session) and the main view moves: Your search follows it;
  // - otherwise Your search keeps what it showed last (its panel unmounts when another place is open), and on the
  //   first load the folder's newest, and tells DSH, so the sidebar's New session opens in the app's own folder
  //   (ui-workspace starts in the main view's Workspace). DSH's quiet restore of a blank on load reveals nothing.
  const reveals = useSyncExternalStore(homeSession.subscribe, homeSession.get)
  const told = useRef(null)
  const alive = (id) => Boolean(id && list?.byId?.[id] && !(workspaces?.archivedSessionIds ?? []).includes(id))
  // Plan 033 S3: the lead talk is the session noted as home, not whichever run was newest. Read it first, then choose.
  useEffect(() => {
    let live = true
    Promise.resolve(loadHome()).then((id) => {
      if (!live) return
      if (id) homeSession.choose(id)
      setHomeReady(true)
    }).catch(() => { if (live) setHomeReady(true) })
    return () => { live = false }
  }, [])
  useEffect(() => {
    if (!ready || !homeReady) return
    const next = homeSession.follow(main)
    if (next) { told.current = next; if (current !== next) setCurrent(next); return }
    if (alive(current)) return
    const kept = homeSession.chosen()
    if (!current && alive(kept)) { setCurrent(kept); return }
    // Before any lead talk is noted, DSH's main view is a better guess than the newest session: a background run
    // created by an op can be newest, and it must not take Today away from the person's lead talk.
    if (!current && main && alive(main)) { setCurrent(main); return }
    if (rows.length) { setCurrent(rows[0].id); return }
    if (current || creating.current || list?.phase !== 'ready') return
    if (blank) { setCurrent(blank); return }
    creating.current = true
    Promise.resolve(create?.(ws.workspaceId)).then((id) => { if (id) setCurrent(id) }).catch((e) => console.warn('haxjobs: could not start a chat', e)).finally(() => { creating.current = false })
  }, [current, ready, homeReady, rows, ws, create, list, workspaces, main, reveals])
  useEffect(() => { if (current) homeSession.choose(current) }, [current])
  // The session shown in Today is the lead talk: note it as home so the morning keeper and Under the desk know it.
  useEffect(() => {
    if (!current) return
    Promise.resolve(noteHome(current)).catch((error) => console.warn('haxjobs: could not note the lead talk', error))
  }, [current])

  useEffect(() => {
    if (!ready || !current || told.current === current || !list?.byId?.[current]) return
    told.current = current
    if (current === main) return
    // A hidden search route (an open role at /t/<id>) is drawn in the search panel itself; opening the chat as the
    // main view would bounce the person out of it (Plan 032 H1 kept these routes; S2 opens a need's job here).
    const showingRoute = placePaths.get('search') !== placeById('search')?.home
    if (showingRoute) return
    try { openMain?.(current) } catch (e) { console.warn('haxjobs: could not make the chat the main view', e) }
  }, [ready, current, list])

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
    try { const id = await create?.(ws.workspaceId); if (id) setCurrent(id) } catch (e) { console.warn('haxjobs: could not start a new chat', e) }
  }

  /** Selecting a chat swaps the retained Session; the window draws its thread from DSH's assembly. */
  const selectChat = (id) => { if (id) setCurrent(id) }

  if (!ref) return <PlaceFrame place={placeById('search')} useTheme={useTheme} select={selectPanel} useDocumentPortal={useDocumentPortal} useDocumentViewport={useDocumentViewport}><div className="hx-loading"><span className="hx-pulse" /><span>Opening your search…</span></div></PlaceFrame>
  return (
    <SessionProvider session={ref}>
      {renderSlot('haxjobs.app', { currentId: current, onSelect: selectChat, onNew: newChat, workspace, renderSlot, selectPanel, useDocumentPortal, useDocumentViewport })}
    </SessionProvider>
  )
}
