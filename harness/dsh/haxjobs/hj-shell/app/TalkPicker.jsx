// Plan 047 (owner, 22 December): the name at the top of the conversation is also the way to another one. It lists Hax and
// the agents, the same list as under Hax in the sidebar. Plan 059 adds the Kimi menu sections with the real session,
// appearance and settings.
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './v3/icons.jsx'
import { useV3, setV3Theme, openSettings } from './v3/store.js'
import { THEMES } from './v3/themes.js'
import { agentPlace, agentRows } from './agent-chats.js'
import { Bot } from './Bot.jsx'

export function TalkPicker({ name, current = null, team = null, list = null, statuses = null, select = null }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const button = useRef(null)
  const state = useV3()
  const agents = agentRows({ team, list, statuses })
  useEffect(() => {
    if (!open) return undefined
    box.current?.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true })
    const away = (event) => { if (!box.current?.contains(event.target)) setOpen(false) }
    document.addEventListener('mousedown', away)
    const shut = () => setOpen(false)
    globalThis.addEventListener('resize', shut)
    return () => { document.removeEventListener('mousedown', away); globalThis.removeEventListener('resize', shut) }
  }, [open])
  const rows = [{ id: null, name: 'Hax', says: 'Leads your search' }, ...agents]
  const pick = (id) => { setOpen(false); button.current?.focus(); if (id !== current) select?.(id ? agentPlace(id) : 'hj-hax') }
  const onKey = (event) => {
    if (event.key === 'Escape') { event.stopPropagation(); setOpen(false); button.current?.focus(); return }
    const items = [...box.current.querySelectorAll('[role="menuitemradio"]')], at = items.indexOf(document.activeElement)
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key]
    if (to === undefined || !open) return
    event.preventDefault()
    items[(to + items.length) % items.length]?.focus()
  }
  // Fixed to the window, because the header clips what hangs below it.
  const at = open ? button.current?.getBoundingClientRect() : null
  return (
    <div className="hax-talk" ref={box} onKeyDown={onKey}>
      <h1 className="hax-head-title">
        <button type="button" ref={button} className="hax-talk-btn" aria-haspopup="menu" aria-expanded={open} aria-label={`${name} menu`} onClick={() => setOpen(!open)}>
          <span>{name}</span><Icon name="chev" size={14} />
        </button>
      </h1>
      {open ? (
        <div className="hax-talk-menu" role="menu" aria-label={`${name} menu`} style={at ? { top: at.bottom + 6, left: at.left } : undefined}>
          {agents.length ? <>
          <div className="hax-talk-label">Talk to</div>
          {rows.map((r) => (
            <button key={r.id ?? 'hax'} type="button" role="menuitemradio" aria-checked={r.id === current} tabIndex={-1} className={r.id === current ? 'on' : ''} onClick={() => pick(r.id)}>
              <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{r.id === current ? <path d="M3 8.5l3.2 3L13 4.5" /> : null}</svg>
              <Bot agent={r.id ? r : null} size={18} mood={r.state === 'asks' ? 'asks' : r.state === 'paused' ? 'rest' : 'open'} />
              <span className="who"><span>{r.name}</span><small>{r.role ?? r.says}</small></span>{r.role && r.says ? <small>{r.says}</small> : null}
            </button>
          ))}
          </> : null}
          <div className="hax-talk-sep" />
          <div className="hax-talk-label">This session</div>
          <button type="button" role="menuitemradio" aria-checked="true" className="on" onClick={() => setOpen(false)}><Icon name="quote" size={15} />This working session<Icon name="check" size={15} /></button>
          <button type="button" role="menuitem" onClick={() => { setOpen(false); if (typeof globalThis.__HAXJOBS_REFRESH__ === 'function') globalThis.__HAXJOBS_REFRESH__(current) }}><Icon name="plus" size={15} />Fresh session</button>
          <div className="hax-talk-sep" />
          <div className="hax-talk-label">Appearance</div>
          <div className="hax-talk-themes">
            {THEMES.map((t) => <button key={t.id} type="button" role="menuitemradio" aria-checked={state.themeId === t.id} className={state.themeId === t.id ? 'on' : ''} onClick={() => setV3Theme(t.id)}>{t.name}</button>)}
          </div>
          <div className="hax-talk-sep" />
          <button type="button" role="menuitem" onClick={() => { setOpen(false); openSettings('appearance') }}><Icon name="sun" size={15} />Appearance and theme settings</button>
        </div>
      ) : null}
    </div>
  )
}

/** The empty message box in an agent's chat says who the message goes to. In Hax's chat DSH's own seat stays as it is. */
export function AgentPlaceholder({ matched }) {
  const saved = (useV3().data.team?.roster?.agents ?? []).find((a) => a.id === matched)
  return `Message ${saved?.team_name ?? 'this agent'}`
}
