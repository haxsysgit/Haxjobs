// Plan 033: the v3 frame every place draws in: the top bar, the Needs you bell and sheet, and the scrolling page.
// Today, Track team and the other places each register their own `main` panel; this file is the shared shell inside
// them. Dark is the default theme (15 December); light is one switch away and the choice is stored per person.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import CSS_V3 from './v3.css'
import { Icon, Mark } from './icons.jsx'
import { useV3, setV3Theme, goPlace, rememberPlace } from './store.js'
import { forYouCount, MOBILE_PLACES, sectionOfPlace } from '../places.js'
import { NeedsYouSheet } from './NeedsYou.jsx'
import { WatchSheet } from './WatchSheet.jsx'
import { UndoHost } from './undo.js'
import { AskHax } from './AskHax.jsx'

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
  const [sheet, setSheet] = useState(false)
  const [watch, setWatch] = useState(false)
  const counts = state.data.foryou?.counts ?? {}
  const { items, urgent, unread: legacyUnread } = forYouCount(state.data.foryou)
  const unread = typeof counts.unread === 'number' ? counts.unread : legacyUnread
  const section = sectionOfPlace(place)
  const closeSheet = () => { setSheet(false); try { bellRef.current?.focus?.() } catch { /* the bell may be gone */ } }
  useEffect(() => {
    const open = () => setSheet({ view: null, id: null, nonce: Date.now() })
    // Plan 033 Needs you: other streams open the board with the window event 'haxjobs:open-needs' and an optional
    // detail { view: 'needs' | 'all', id } to land on that view with that item open; 'haxjobs:open-foryou' still opens
    // the board on the remembered view.
    const openNeeds = (event) => {
      const d = event?.detail && typeof event.detail === 'object' ? event.detail : {}
      setSheet({ view: d.view === 'all' || d.view === 'needs' ? d.view : null, id: typeof d.id === 'string' && d.id ? d.id : null, nonce: Date.now() })
    }
    globalThis.addEventListener?.('haxjobs:open-foryou', open)
    globalThis.addEventListener?.('haxjobs:open-needs', openNeeds)
    return () => {
      globalThis.removeEventListener?.('haxjobs:open-foryou', open)
      globalThis.removeEventListener?.('haxjobs:open-needs', openNeeds)
    }
  }, [])
  useEffect(() => {
    if (place && place !== 'search') rememberPlace(`hj-${place}`, place === 'job' ? state.jobAppId : null)
  }, [place, state.jobAppId])
  useEffect(() => {
    const open = () => setWatch(true)
    globalThis.addEventListener?.('haxjobs:open-watch', open)
    return () => globalThis.removeEventListener?.('haxjobs:open-watch', open)
  }, [])
  return (
    <div className={`hj3 v3-root`} data-theme={state.theme} ref={rootRef}>
      <style>{CSS_V3}</style>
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
            <button ref={bellRef} className={`foryou needs-bell${urgent ? ' urgent' : ''}`} type="button" onClick={() => setSheet({ view: null, id: null, nonce: Date.now() })}
              aria-label={`Needs you: ${items} ${items === 1 ? 'need' : 'needs'} you${urgent ? `, ${urgent} urgent` : ''}, ${unread} unread ${unread === 1 ? 'item' : 'items'}`}>
              <Icon name="bell" size={15} />
              <span>Needs you</span>
              {urgent ? <i className="fy-udot" aria-hidden="true" /> : null}
              <span className="n">{items}</span>
              {unread ? <span className="fy-unread" aria-hidden="true" /> : null}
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
      {sheet ? <NeedsYouSheet key={sheet.nonce} onClose={closeSheet} initialView={sheet.view} initialId={sheet.id} /> : null}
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
