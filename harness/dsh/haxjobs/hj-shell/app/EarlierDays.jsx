// Plan 033: one thread on screen. The Hax place renders the earlier sessions of the lead line above today's
// conversation, oldest at the top, each day behind a quiet divider. DSH's session service lists the sessions; each
// earlier day is retained and rendered read-only as the person scrolls up, not all at once.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isHaxConversation } from './hax-header.js'
import { homeSession } from './store.js'
import { leadLineIds } from './history.js'
import { isSideSession } from './sessions.js'
import { agentLineIds, agentOfSession } from './agent-chats.js'
import { HistoryPlanContext, HistoryReadOnlyContext } from './history-context.js'
import { foldPlan, initPlan } from '../../hj-turn/plan.mjs'
import { nodeDaysFromEvents, setEarlierDays, clearEarlierDays, decorateDayDividers, setLastEarlierDay } from './day-dividers.js'
import { londonDayKey } from './history.js'

export function EarlierDays({
  sessionId, useSessions, useWorkspaces, workspace = null, retain = null,
  renderSessionView = null, scopeProvider: ScopeProvider = null,
}) {
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const homeId = homeSession.chosen()
  // A side chat is about one thing on one day; the thread it was asked beside is not drawn above it.
  const hax = isHaxConversation(sessionId, homeId) && !isSideSession(sessionId)
  const allIds = useMemo(() => (hax
    ? (agentOfSession(sessionId) ? agentLineIds({ list, workspaces, workspace, currentId: sessionId }) : leadLineIds({ list, workspaces, workspace, currentId: sessionId, homeId }))
    : []), [hax, list, workspaces, workspace, sessionId, homeId])
  const idsKey = allIds.join('\u0000')
  // Plan 047: the since card under today's line needs the last earlier day even before an earlier session is loaded.
  useEffect(() => {
    // An earlier session can be touched today (the day's rollover), so take the latest day before today it was made or
    // used, not simply its last update.
    const byId = list?.byId ?? {}
    const today = londonDayKey(Date.now())
    const days = allIds.flatMap((id) => [byId[id]?.updatedAt, byId[id]?.createdAt])
      .map(Number).filter(Number.isFinite).map((t) => londonDayKey(t)).filter((d) => d && d < today).sort()
    setLastEarlierDay(days.at(-1) ?? null)
    if (typeof document !== 'undefined') { try { decorateDayDividers(document) } catch { /* the next change decorates */ } }
  }, [idsKey, list])
  // A blank new day with earlier days above it is the same thread, not a new chat: tell the conversation fork, which
  // then docks the composer instead of drawing the empty-chat greeting in the middle of the thread.
  useEffect(() => {
    const map = (globalThis.__HAXJOBS_HISTORY__ ??= {})
    const has = allIds.length > 0
    if (sessionId && map[sessionId] !== has) {
      map[sessionId] = has
      try { globalThis.dispatchEvent?.(new Event('haxjobs:history')) } catch { /* ignore */ }
    }
  }, [sessionId, idsKey])
  const canRender = hax && typeof renderSessionView === 'function' && typeof ScopeProvider === 'function' && typeof retain === 'function'

  const [loaded, setLoaded] = useState({})
  const [loading, setLoading] = useState(false)
  const refs = useRef(new Map())
  const genRef = useRef(0)
  const cursorRef = useRef(-1)
  const loadingRef = useRef(false)
  const allIdsRef = useRef([])
  const rootRef = useRef(null)
  const pendingScroll = useRef(null)
  const loadOneRef = useRef(null)
  allIdsRef.current = allIds

  const loadOne = async (prepend, gen = genRef.current) => {
    if (loadingRef.current) return
    const ids = allIdsRef.current
    const index = cursorRef.current
    if (index < 0 || index >= ids.length) return
    const id = ids[index]
    cursorRef.current = index - 1
    loadingRef.current = true
    setLoading(true)
    const scroller = rootRef.current?.closest?.('[data-conversation-scroll]') ?? null
    if (prepend && scroller) pendingScroll.current = { height: scroller.scrollHeight, top: scroller.scrollTop }
    let ref = null
    try {
      ref = retain(id)
      await ref.ready
      if (gen !== genRef.current) { try { ref.release?.() } catch { /* ignore */ } return }
      const snapshot = ref.binding?.eventSource?.getSnapshot?.()
      const events = (snapshot?.entries ?? []).filter((entry) => entry?.type === 'event').map((entry) => entry.event)
      if (gen !== genRef.current) { try { ref.release?.() } catch { /* ignore */ } return }
      const days = nodeDaysFromEvents(events)
      setEarlierDays(id, days)
      refs.current.set(id, ref)
      setLoaded((prev) => ({ ...prev, [id]: { ref, plan: events.reduce(foldPlan, initPlan()) } }))
    } catch (error) {
      if (ref) { try { ref.release?.() } catch { /* ignore */ } }
      if (gen === genRef.current) {
        cursorRef.current = index
        pendingScroll.current = null
        console.warn('haxjobs: could not load an earlier day', error)
      }
    } finally {
      if (gen === genRef.current) {
        loadingRef.current = false
        setLoading(false)
      }
    }
  }
  loadOneRef.current = loadOne

  useEffect(() => {
    const gen = ++genRef.current
    for (const [id, ref] of refs.current.entries()) {
      clearEarlierDays(id)
      try { ref.release?.() } catch { /* ignore */ }
    }
    refs.current.clear()
    pendingScroll.current = null
    loadingRef.current = false
    setLoading(false)
    setLoaded({})
    cursorRef.current = allIds.length - 1
    if (canRender && allIds.length) void loadOne(false, gen)
    return () => {
      genRef.current += 1
      for (const [id, ref] of refs.current.entries()) {
        clearEarlierDays(id)
        try { ref.release?.() } catch { /* ignore */ }
      }
      refs.current.clear()
      if (typeof document !== 'undefined') decorateDayDividers(document)
    }
    // allIds is keyed by idsKey; loadOne runs with this effect's generation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, idsKey, canRender])

  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest?.('[data-conversation-scroll]') ?? null
    const pending = pendingScroll.current
    if (scroller && pending) {
      pendingScroll.current = null
      const delta = scroller.scrollHeight - pending.height
      if (delta > 0) scroller.scrollTop = pending.top + delta
    }
    if (typeof document !== 'undefined') decorateDayDividers(document)
  }, [loaded])

  // Plan 047: after a fresh session the thread must not look empty. While it is shorter than the window, bring in
  // the session before (a few at most); older ones still come by scrolling up.
  useEffect(() => {
    const count = Object.keys(loaded).length
    if (!canRender || !count || count >= 6 || typeof setTimeout !== 'function') return undefined
    const timer = setTimeout(() => {
      const scroller = rootRef.current?.closest?.('[data-conversation-scroll]') ?? null
      if (scroller && scroller.scrollHeight <= scroller.clientHeight + 40) void loadOneRef.current?.(true)
    }, 700)
    return () => clearTimeout(timer)
  }, [loaded, canRender])

  useEffect(() => {
    if (!canRender) return undefined
    const scroller = rootRef.current?.closest?.('[data-conversation-scroll]') ?? null
    if (!scroller || typeof scroller.addEventListener !== 'function') return undefined
    let lastTop = scroller.scrollTop
    let touchY = null
    const maybe = () => {
      if (cursorRef.current < 0 || loadingRef.current) return
      if (scroller.scrollTop > 96) return
      void loadOneRef.current?.(true)
    }
    const onScroll = () => {
      const top = scroller.scrollTop
      const movedUp = top < lastTop - 1
      lastTop = top
      if (movedUp) maybe()
    }
    const onWheel = (event) => { if (Number(event?.deltaY) < 0) maybe() }
    const onTouchStart = (event) => { touchY = Number(event?.touches?.[0]?.clientY ?? NaN) }
    const onTouchMove = (event) => {
      const y = Number(event?.touches?.[0]?.clientY ?? NaN)
      if (Number.isFinite(touchY) && Number.isFinite(y) && y > touchY + 4) maybe()
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    scroller.addEventListener('wheel', onWheel, { passive: true })
    scroller.addEventListener('touchstart', onTouchStart, { passive: true })
    scroller.addEventListener('touchmove', onTouchMove, { passive: true })
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      scroller.removeEventListener('wheel', onWheel)
      scroller.removeEventListener('touchstart', onTouchStart)
      scroller.removeEventListener('touchmove', onTouchMove)
    }
  }, [canRender, sessionId])

  // Keep earlier days read-only for the keyboard as well as the pointer: controls stay focusless, text stays
  // selectable and copyable.
  useEffect(() => {
    if (!canRender) return undefined
    const root = rootRef.current
    if (!root || typeof root.querySelectorAll !== 'function') return undefined
    const mark = () => {
      for (const el of root.querySelectorAll('[data-hj-earlier-day] button, [data-hj-earlier-day] a, [data-hj-earlier-day] [role="button"], [data-hj-earlier-day] input, [data-hj-earlier-day] textarea, [data-hj-earlier-day] select')) {
        // Plan 047: quoting earlier text and opening a turn's working steps only read; they stay usable.
        // Plan 048: a strategy or record card acts on what is true now, so an evening's plan can be agreed next morning.
        if (el.closest?.('.hj-qbar, .hj-who-fold, [data-hj-live]')) continue
        if (el.getAttribute('tabindex') !== '-1') el.setAttribute('tabindex', '-1')
        if (el.getAttribute('aria-disabled') !== 'true') el.setAttribute('aria-disabled', 'true')
      }
    }
    mark()
    if (typeof MutationObserver !== 'function') return undefined
    const observer = new MutationObserver(mark)
    observer.observe(root, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [canRender, loaded])

  if (!canRender) return null
  const ordered = allIds.map((id) => (loaded[id] ? { id, ref: loaded[id].ref, plan: loaded[id].plan } : null)).filter(Boolean)
  const remaining = ordered.length < allIds.length
  return (
    <div className="hj-history" ref={rootRef} data-hj-history="" aria-label="Earlier days" aria-busy={loading ? 'true' : undefined}>
      {remaining ? <div className="hj-history-sentinel" aria-hidden="true" data-hj-history-sentinel="" /> : null}
      {ordered.map(({ id, ref, plan }) => (
        <section className="hj-earlier-day" data-hj-earlier-day={id} key={id} aria-label="Earlier days">
          <HistoryReadOnlyContext.Provider value={true}>
            <HistoryPlanContext.Provider value={plan ?? null}>
              <ScopeProvider session={ref}>
                {renderSessionView()}
              </ScopeProvider>
            </HistoryPlanContext.Provider>
          </HistoryReadOnlyContext.Provider>
        </section>
      ))}
    </div>
  )
}

export default EarlierDays
