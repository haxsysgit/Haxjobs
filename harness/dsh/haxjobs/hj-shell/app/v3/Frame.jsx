// Plan 033: the v3 frame every place draws in: the top bar, the Needs you bell and sheet, and the scrolling page.
// Today, Track team and the other places each register their own `main` panel; this file is the shared shell inside
// them. Dark is the default theme (15 December); light is one switch away and the choice is stored per person.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import CSS_V3 from './v3.css'
import { Icon, Mark } from './icons.jsx'
import { useV3, getV3, setV3Theme, goPlace, rememberPlace } from './store.js'
import { MOBILE_PLACES, sectionOfPlace } from '../places.js'
import { shapeForyou, shapeNotifications } from '../foryou.js'
import { NeedsSidebar } from './NeedsYou.jsx'
import { NotificationsSheet } from './Notifications.jsx'
import { WatchSheet } from './WatchSheet.jsx'
import { UndoHost } from './undo.js'
import { AskHax } from './AskHax.jsx'
import CSS_INBOX from './inbox.css'

export function V3Theme() {
  const { theme } = useV3()
  return <div className="hj3" data-theme={theme} style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }} aria-hidden="true"><style>{CSS_V3}</style></div>
}

function ThemeButton() {
  const { theme } = useV3()
  const next = theme === 'light' ? 'dark' : 'light'
  return (
    <button className="iconbtn top-theme" type="button" onClick={() => setV3Theme(next)}
      aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      <Icon name={theme === 'light' ? 'moon' : 'sun'} size={14} />
    </button>
  )
}

/**
 * One place's shell. `title` and `sub` are the top bar; `back` adds a back link to another place; `actions` are
 * extra top-bar controls; `children` is the page.
 */
export function V3Frame({ title, sub, back = null, onBack = null, actions = null, dock = null, pageClass = '', place = null, children }) {
  const state = useV3()
  const rootRef = useRef(null)
  const bellRef = useRef(null)
  const [notifications, setNotifications] = useState(false)
  const [notificationNonce, setNotificationNonce] = useState(0)
  const [needsFocus, setNeedsFocus] = useState(null)
  const [needsCollapsed, setNeedsCollapsed] = useState(false)
  const [watch, setWatch] = useState(false)
  const foryouShape = useMemo(() => shapeForyou(state.data.foryou), [state.data.foryou])
  const notifShape = useMemo(() => shapeNotifications(state.data.foryou), [state.data.foryou])
  const needsCount = foryouShape.needsActive.length
  const urgent = foryouShape.counts.urgent || 0
  const notifUnread = notifShape.notificationCounts.unread || 0
  const needsOpen = needsCount > 0 && !needsCollapsed
  const section = sectionOfPlace(place)
  const closeNotifications = () => { setNotifications(false); try { bellRef.current?.focus?.() } catch { /* the bell may be gone */ } }
  const openNotifications = () => { setNotificationNonce(Date.now()); setNotifications(true) }
  useEffect(() => {
    // UI-1, 16 December: 'haxjobs:open-needs' expands the temporary Needs you sidebar (and opens one need by id);
    // 'haxjobs:open-notifications' opens the Notifications feed. 'haxjobs:open-foryou' is the old board event: it
    // opens Needs you while anything blocks, else Notifications.
    const openNeeds = (event) => {
      const d = event?.detail && typeof event.detail === 'object' ? event.detail : {}
      if (d.view === 'all') { openNotifications(); return }
      setNeedsCollapsed(false)
      setNeedsFocus({ id: typeof d.id === 'string' && d.id ? d.id : null, nonce: Date.now() })
    }
    const openForYou = () => {
      const now = shapeForyou(getV3().data.foryou)
      if (now.needsActive.length > 0) openNeeds()
      else openNotifications()
    }
    globalThis.addEventListener?.('haxjobs:open-foryou', openForYou)
    globalThis.addEventListener?.('haxjobs:open-needs', openNeeds)
    globalThis.addEventListener?.('haxjobs:open-notifications', openNotifications)
    return () => {
      globalThis.removeEventListener?.('haxjobs:open-foryou', openForYou)
      globalThis.removeEventListener?.('haxjobs:open-needs', openNeeds)
      globalThis.removeEventListener?.('haxjobs:open-notifications', openNotifications)
    }
  }, [])
  useEffect(() => { if (needsCount === 0) setNeedsCollapsed(false) }, [needsCount])
  useEffect(() => {
    if (place && place !== 'search') rememberPlace(`hj-${place}`, place === 'job' ? state.jobAppId : null)
  }, [place, state.jobAppId])
  useEffect(() => {
    const open = () => setWatch(true)
    globalThis.addEventListener?.('haxjobs:open-watch', open)
    return () => globalThis.removeEventListener?.('haxjobs:open-watch', open)
  }, [])
  return (
    <div className={`hj3 v3-root${needsOpen ? ' has-needs' : ''}${needsCount > 0 && needsCollapsed ? ' has-needs-strip' : ''}`} data-theme={state.theme} ref={rootRef}>
      <style>{CSS_V3}</style>
      <style>{CSS_INBOX}</style>
      <div className="stage">
        <header className="top">
          <div className="top-title">
            {back ? (
              <button className="backlink" type="button" onClick={onBack}><Icon name="back" size={14} /> {back}</button>
            ) : null}
            <h1>{title}</h1>
            {sub ? <span className="top-sub">{sub}</span> : null}
          </div>
          <div className="top-actions">
            {actions}
            <ThemeButton />
            <button ref={bellRef} className={`foryou notif-bell${notifUnread ? ' has-unread' : ''}`} type="button" onClick={openNotifications}
              aria-label={`Notifications: ${notifUnread} unread ${notifUnread === 1 ? 'item' : 'items'}`} aria-haspopup="dialog">
              <Icon name="bell" size={15} />
              <span>Notifications</span>
              {notifUnread ? <span className="n">{notifUnread}</span> : null}
            </button>
          </div>
        </header>
        <div className="scroll">
          <div className={`page ${pageClass}`}>{children}</div>
        </div>
        {dock}
      </div>
      <nav className="v3-mobile-nav" aria-label="Places">
        {MOBILE_PLACES.map((p) => (
          <button key={p.id} type="button" className={section === p.id ? 'on' : ''} onClick={() => goPlace(p.key)} aria-current={section === p.id ? 'page' : undefined} aria-label={p.label}>
            {p.id === 'search' ? <Mark size={18} /> : <Icon name={p.icon} size={18} />}<span>{p.id === 'team' ? 'Team' : p.label}</span>
          </button>
        ))}
      </nav>
      {needsCount > 0 ? <NeedsSidebar focus={needsFocus} onCollapsedChange={setNeedsCollapsed} /> : null}
      {notifications ? <NotificationsSheet key={notificationNonce} onClose={closeNotifications} /> : null}
      {watch ? <WatchSheet onClose={() => setWatch(false)} /> : null}
      <UndoHost />
      <AskHax rootRef={rootRef} />
    </div>
  )
}

/** A simple placeholder while a later slice builds the place; says what it will show and draws nothing invented. */
export function V3NotYet({ title, sub, text }) {
  return (
    <V3Frame title={title} sub={sub}>
      <p className="hx-place-note">{text}</p>
    </V3Frame>
  )
}

export default V3Frame
