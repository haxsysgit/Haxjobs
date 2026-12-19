// Plan 033 S7: Hax's conversation header layer (conversation.header.frame, a HOC seat in the conversation fork).
// On the person's Hax chats it replaces DSH's coding-chat header with the calm HaxJobs header: Hax mark and title,
// For you with the v3 sheet, and the mobile places bar. Task runs keep DSH's header so the run
// header, Stop and views still work. The hero greeting reads the v3 person read and keeps the generic headline when
// reads are absent.
import React, { useEffect, useState } from 'react'
import { Icon, Mark, ICON_PATHS } from './v3/icons.jsx'
import { NeedsSidebar } from './v3/NeedsYou.jsx'
import { NotificationsSheet } from './v3/Notifications.jsx'
import { useV3, getV3, loadV3, reloadV3, rememberPlace } from './v3/store.js'
import { shapeForyou, shapeNotifications } from './foryou.js'
import { homeSession } from './store.js'
import { schemeOf } from './look.js'
import { HaxMobileNav } from './HaxMobileNav.jsx'
import { UndoHost } from './v3/undo.js'
import { isHaxConversation, heroFirstName, heroGreeting } from './hax-header.js'
import CSS_V3 from './v3/v3.css'
import CSS_INBOX from './v3/inbox.css'
import CSS_HEADER from './hax-header.css'
import CSS_MOBILE from './hax-mobile-nav.css'
import CSS_TOKENS from './hax-tokens.css'

/** `conversation.header.frame` HOC layer: Hax chats get HaxHeader, task runs get the stock DSH header. */
export function HaxHeaderLayer({ children, sessionId, useSessions, useTheme, select }) {
  const theme = schemeOf(useTheme)
  // Subscribe to the session list so a switch to a task run or a new chat re-evaluates the header choice.
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  void list
  if (!isHaxConversation(sessionId, homeSession.chosen())) return children
  return <HaxHeader theme={theme} select={select} />
}

export function HaxHeader({ theme, select = null }) {
  const state = useV3()
  const [notifications, setNotifications] = useState(false)
  const [notificationNonce, setNotificationNonce] = useState(0)
  const [needsFocus, setNeedsFocus] = useState(null)
  const [needsCollapsed, setNeedsCollapsed] = useState(false)
  const foryouShape = shapeForyou(state.data.foryou)
  const notifShape = shapeNotifications(state.data.foryou)
  const needsCount = foryouShape.needsActive.length
  const notifUnread = notifShape.notificationCounts.unread || 0
  const needsOpen = needsCount > 0 && !needsCollapsed

  useEffect(() => { loadV3().catch(() => {}) }, [])
  useEffect(() => { rememberPlace('hj-hax') }, [])

  // Keep For you's count fresh while Hax stays open: on focus and gently every twenty seconds.
  useEffect(() => {
    const refresh = () => { reloadV3(['foryou']).catch(() => {}) }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 20000)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [])

  // The mobile CSS needs to keep the DSH composer clear of the fixed places bar; only while Hax's header is mounted.
  useEffect(() => {
    const root = document.documentElement
    root.classList.add('hax-conversation')
    return () => { root.classList.remove('hax-conversation') }
  }, [])

  // chat.css relabels DSH's turn fold "What Hax did" with CSS text, which a screen reader does not hear; give the same
  // buttons that name so the fold reads as it looks, not as "What Hax didCompleted in".
  useEffect(() => {
    if (typeof MutationObserver !== 'function' || typeof document === 'undefined') return undefined
    const name = () => {
      for (const b of document.querySelectorAll('[data-chat-flow-kind="turn-process"] button[data-turn-process]')) if (b.getAttribute('aria-label') !== 'What Hax did') b.setAttribute('aria-label', 'What Hax did')
      for (const b of document.querySelectorAll('[data-step-process] > div > button')) if (b.getAttribute('aria-label') !== 'Hax worked') b.setAttribute('aria-label', 'Hax worked')
    }
    name()
    const watch = new MutationObserver(name)
    watch.observe(document.body, { childList: true, subtree: true })
    return () => watch.disconnect()
  }, [])

  // Publish the personalised greeting for the fork's hero; the generic headline stays when the person read is absent.
  useEffect(() => {
    try { globalThis.__HAXJOBS_HERO__ = heroGreeting(heroFirstName(state)) } catch { /* ignore */ }
    try { globalThis.dispatchEvent?.(new Event('haxjobs:person')) } catch { /* ignore */ }
  }, [state.loaded, state.person?.first])

  useEffect(() => {
    // UI-1, 16 December: Needs you is the temporary sidebar; the bell opens Notifications. The old board event opens
    // Needs you while anything blocks, else Notifications.
    const openNeeds = (event) => {
      const d = event?.detail && typeof event.detail === 'object' ? event.detail : {}
      if (d.view === 'all') { setNotificationNonce(Date.now()); setNotifications(true); return }
      setNeedsCollapsed(false)
      setNeedsFocus({ id: typeof d.id === 'string' && d.id ? d.id : null, nonce: Date.now() })
    }
    const openNotifications = () => { setNotificationNonce(Date.now()); setNotifications(true) }
    const openForYou = () => {
      const now = shapeForyou(getV3().data.foryou)
      if (now.needsActive.length > 0) openNeeds()
      else { setNotificationNonce(Date.now()); setNotifications(true) }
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

  return (
    <div className={`hj3 hax-shell${needsOpen ? ' has-needs' : ''}`} data-theme={state.theme || theme}>
      <style>{CSS_V3 + CSS_HEADER + CSS_MOBILE + CSS_TOKENS + CSS_INBOX}</style>
      <header className="hax-head" aria-label="Hax">
        <div className="hax-head-id">
          <span className="hax-head-mark" aria-hidden="true"><Mark size={26} /></span>
          <h1 className="hax-head-title">Hax</h1>
        </div>
        <div className="hax-head-actions">
          <button type="button" className={`foryou notif-bell${notifUnread ? ' has-unread' : ''}`} onClick={() => { setNotificationNonce(Date.now()); setNotifications(true) }}
            aria-label={`Notifications: ${notifUnread} unread ${notifUnread === 1 ? 'item' : 'items'}`}
            aria-haspopup="dialog">
            {/* UI-1: the bell is Notifications; Needs you is the temporary sidebar. */}
            <Icon name={ICON_PATHS.bell ? 'bell' : 'tray'} size={15} />
            <span>Notifications</span>
            {notifUnread ? <span className="n">{notifUnread}</span> : null}
          </button>
        </div>
      </header>
      {needsCount > 0 ? <NeedsSidebar focus={needsFocus} onCollapsedChange={setNeedsCollapsed} /> : null}
      {notifications ? <NotificationsSheet key={notificationNonce} onClose={() => setNotifications(false)} /> : null}
      <HaxMobileNav place="search" />
      <UndoHost />
    </div>
  )
}

export default HaxHeader
