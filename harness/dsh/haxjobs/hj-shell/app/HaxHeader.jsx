// Plan 033 S7: Hax's conversation header layer (conversation.header.frame, a HOC seat in the conversation fork).
// On the person's Hax chats it replaces DSH's coding-chat header with the calm HaxJobs header: Hax mark and title,
// quiet New session, For you with the v3 sheet, and the mobile places bar. Task runs keep DSH's header so the run
// header, Stop and views still work. The hero greeting reads the v3 person read and keeps the generic headline when
// reads are absent.
import React, { useEffect, useState } from 'react'
import { Icon, Mark } from './v3/icons.jsx'
import { ForYouSheet } from './v3/ForYou.jsx'
import { useV3, loadV3, reloadV3, rememberPlace } from './v3/store.js'
import { forYouCount } from './places.js'
import { homeSession } from './store.js'
import { schemeOf } from './look.js'
import { HaxMobileNav } from './HaxMobileNav.jsx'
import { UndoHost } from './v3/undo.js'
import { isHaxConversation, heroFirstName, heroGreeting } from './hax-header.js'
import CSS_V3 from './v3/v3.css'
import CSS_HEADER from './hax-header.css'
import CSS_MOBILE from './hax-mobile-nav.css'
import CSS_TOKENS from './hax-tokens.css'

/** `conversation.header.frame` HOC layer: Hax chats get HaxHeader, task runs get the stock DSH header. */
export function HaxHeaderLayer({ children, sessionId, useSessions, useTheme, select, startNew }) {
  const theme = schemeOf(useTheme)
  // Subscribe to the session list so a switch to a task run or a new chat re-evaluates the header choice.
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  void list
  if (!isHaxConversation(sessionId, homeSession.chosen())) return children
  return <HaxHeader theme={theme} select={select} startNew={startNew} />
}

export function HaxHeader({ theme, select = null, startNew = null }) {
  const state = useV3()
  const [sheet, setSheet] = useState(false)
  const { items, urgent, unread } = forYouCount(state.data.foryou)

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
    const open = () => setSheet(true)
    globalThis.addEventListener?.('haxjobs:open-foryou', open)
    return () => globalThis.removeEventListener?.('haxjobs:open-foryou', open)
  }, [])

  const newSession = () => {
    try {
      const opened = startNew?.()
      if (opened === false) console.warn('haxjobs: new session is not ready yet')
    } catch (error) { console.warn('haxjobs: could not start a new session', error) }
  }

  return (
    <div className="hj3 hax-shell" data-theme={state.theme || theme}>
      <style>{CSS_V3 + CSS_HEADER + CSS_MOBILE + CSS_TOKENS}</style>
      <header className="hax-head" aria-label="Hax">
        <div className="hax-head-id">
          <span className="hax-head-mark" aria-hidden="true"><Mark size={26} /></span>
          <h1 className="hax-head-title">Hax</h1>
        </div>
        <div className="hax-head-actions">
          <button type="button" className="hax-new" onClick={newSession} aria-label="New session" title="New session">
            <Icon name="plus" size={15} />
            <span>New session</span>
          </button>
          <button type="button" className={`foryou${urgent ? ' urgent' : ''}`} onClick={() => setSheet(true)}
            aria-label={`For you: ${items} ${items === 1 ? 'need' : 'needs'} you${urgent ? `, ${urgent} urgent` : ''}, ${unread} unread updates`}
            aria-haspopup="dialog">
            <Icon name="tray" size={15} />
            <span>For you</span>
            <span className="n">{items}</span>
            {unread ? <span className="fy-unread" aria-hidden="true" /> : null}
          </button>
        </div>
      </header>
      {sheet ? <ForYouSheet onClose={() => setSheet(false)} /> : null}
      <HaxMobileNav place="search" />
      <UndoHost />
    </div>
  )
}

export default HaxHeader
