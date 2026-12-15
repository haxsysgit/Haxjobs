// Plan 033: the v3 frame every place draws in: the top bar, the For you button and sheet, and the scrolling page.
// Today, Track team and the other places each register their own `main` panel; this file is the shared shell inside
// them. Dark is the default theme (15 December); light is one switch away and the choice is stored per person.
import React, { useEffect, useMemo, useState } from 'react'
import CSS_V3 from './v3.css'
import { Icon } from './icons.jsx'
import { useV3, setV3Theme, goPlace } from './store.js'
import { shapeForyou } from '../foryou.js'
import { forYouCount, COLUMN } from '../places.js'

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

/** The For you sheet (Plan 033 S2 carries the full sheet and its writes; S1 shows the read). */
export function ForYouSheet({ shape, onClose }) {
  return (
    <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <aside className="fy-sheet anim" role="dialog" aria-modal="true" aria-label="For you">
        <div className="fy-head">
          <h2>For you</h2>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close For you"><Icon name="x" size={14} /></button>
        </div>
        <div className="fy-body">
          <section aria-label="Needs you">
            <h3>Needs you <span className="n">{shape.counts.needs}</span></h3>
            {shape.needsActive.length ? shape.needsActive.map((n) => (
              <div className="need" key={n.id}>
                <div className="need-main">
                  <b>{n.title ?? n.work ?? n.id}</b>
                  {n.say ? <span>{n.say}</span> : null}
                </div>
                {n.urgent ? <span className="need-due urgent-text">{n.when ?? n.urgent_why ?? 'Urgent'}</span> : n.when ? <span className="need-due">{n.when}</span> : null}
              </div>
            )) : <p className="empty-line">Nothing needs you right now.</p>}
          </section>
          <section aria-label="Updates">
            <h3>Updates <span className="n">{shape.counts.updates}</span></h3>
            {shape.updates.length ? shape.updates.map((u) => (
              <div className={`update${u.read === true ? '' : ' is-unread'}`} key={u.id}>
                <span className="update-dot" aria-hidden="true" />
                <b>{u.title ?? u.text ?? u.kind ?? 'Update'}</b>
                {u.say ? <span>{u.say}</span> : null}
              </div>
            )) : <p className="empty-line">No updates yet.</p>}
          </section>
        </div>
      </aside>
    </div>
  )
}

/**
 * One place's shell. `title` and `sub` are the top bar; `back` adds a back link to another place; `actions` are
 * extra top-bar controls; `children` is the page.
 */
export function V3Frame({ title, sub, back = null, onBack = null, actions = null, pageClass = '', place = null, children }) {
  const state = useV3()
  const [sheet, setSheet] = useState(false)
  const shape = useMemo(() => shapeForyou(state.data.foryou), [state.data.foryou])
  const { items, urgent, unread } = forYouCount(state.data.foryou)
  useEffect(() => {
    const open = () => setSheet(true)
    globalThis.addEventListener?.('haxjobs:open-foryou', open)
    return () => globalThis.removeEventListener?.('haxjobs:open-foryou', open)
  }, [])
  return (
    <div className={`hj3 v3-root`} data-theme={state.theme}>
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
            <button className={`foryou${urgent ? ' urgent' : ''}`} type="button" onClick={() => setSheet(true)}
              aria-label={`For you: ${items} ${items === 1 ? 'need' : 'needs'} you${urgent ? `, ${urgent} urgent` : ''}, ${unread} unread updates`}>
              <Icon name="tray" size={15} />
              <span>For you</span>
              <span className="n">{items}</span>
              {unread ? <span className="fy-unread" aria-hidden="true" /> : null}
            </button>
          </div>
        </header>
        <div className="scroll">
          <div className={`page ${pageClass}`}>{children}</div>
        </div>
      </div>
      <nav className="v3-mobile-nav" aria-label="Places">
        {COLUMN.map((p) => (
          <button key={p.id} type="button" className={place === p.id ? 'on' : ''} onClick={() => goPlace(p.key)} aria-current={place === p.id ? 'page' : undefined} aria-label={p.label}>
            <Icon name={p.icon} size={18} /><span>{p.id === 'team' ? 'Team' : p.label}</span>
          </button>
        ))}
      </nav>
      {sheet ? <ForYouSheet shape={shape} onClose={() => setSheet(false)} /> : null}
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
