// Plan 033: one thread on screen. The Hax place renders the earlier sessions of the lead line above today's
// conversation, oldest at the top, each day behind a quiet divider. DSH's session service lists the sessions; each
// earlier day is retained and rendered read-only as the person scrolls up, not all at once.
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { isHaxConversation } from './hax-header.js'
import { homeSession } from './store.js'
import { londonDayKey, quietDayLabel, leadLineIds, earlierDayGroups } from './history.js'
import { HistoryReadOnlyContext } from './history-context.js'

export function EarlierDays({
  sessionId, useSessions, useWorkspaces, workspace = null, retain = null,
  renderSessionView = null, scopeProvider: ScopeProvider = null,
}) {
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const homeId = homeSession.chosen()
  const hax = isHaxConversation(sessionId, homeId)
  const allIds = useMemo(() => (hax
    ? leadLineIds({ list, workspaces, workspace, currentId: sessionId, homeId })
    : []), [hax, list, workspaces, workspace, sessionId, homeId])
  const idsKey = allIds.join('\u0000')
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
      let firstTime = null
      for (const event of events) {
        const time = Number(event?.time)
        if (Number.isFinite(time) && (firstTime === null || time < firstTime)) firstTime = time
      }
      const fallback = Number(list?.byId?.[id]?.updatedAt)
      const day = londonDayKey(firstTime ?? (Number.isFinite(fallback) ? fallback : Date.now()))
      if (gen !== genRef.current) { try { ref.release?.() } catch { /* ignore */ } return }
      refs.current.set(id, ref)
      setLoaded((prev) => ({ ...prev, [id]: { ref, day } }))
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
    for (const ref of refs.current.values()) { try { ref.release?.() } catch { /* ignore */ } }
    refs.current.clear()
    pendingScroll.current = null
    loadingRef.current = false
    setLoading(false)
    setLoaded({})
    cursorRef.current = allIds.length - 1
    if (canRender && allIds.length) void loadOne(false, gen)
    return () => {
      genRef.current += 1
      for (const ref of refs.current.values()) { try { ref.release?.() } catch { /* ignore */ } }
      refs.current.clear()
    }
    // allIds is keyed by idsKey; loadOne runs with this effect's generation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, idsKey, canRender])

  useLayoutEffect(() => {
    const scroller = rootRef.current?.closest?.('[data-conversation-scroll]') ?? null
    const pending = pendingScroll.current
    if (!scroller || !pending) return
    pendingScroll.current = null
    const delta = scroller.scrollHeight - pending.height
    if (delta > 0) scroller.scrollTop = pending.top + delta
  }, [loaded])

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
  const todayKey = londonDayKey(Date.now())
  const ordered = allIds.map((id) => (loaded[id] ? { id, ...loaded[id] } : null)).filter(Boolean)
  const groups = earlierDayGroups(ordered)
  const remaining = ordered.length < allIds.length
  return (
    <div className="hj-history" ref={rootRef} data-hj-history="" aria-label="Earlier days with Hax" aria-busy={loading ? 'true' : undefined}>
      {remaining ? <div className="hj-history-sentinel" aria-hidden="true" data-hj-history-sentinel="" /> : null}
      {groups.map((group) => {
        const label = group.day ? quietDayLabel(group.day, todayKey) : ''
        return (
          <div className="hj-history-day" key={group.day ?? group.items[0]?.id}>
            {label ? <div className="hj-day-divider" role="separator" aria-label={label}><span>{label}</span></div> : null}
            {group.items.map(({ id, ref }) => (
              <section className="hj-earlier-day" data-hj-earlier-day={id} key={id} aria-label={`${label || 'Earlier'} with Hax`}>
                <HistoryReadOnlyContext.Provider value={true}>
                  <ScopeProvider session={ref}>
                    {renderSessionView()}
                  </ScopeProvider>
                </HistoryReadOnlyContext.Provider>
              </section>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export default EarlierDays
