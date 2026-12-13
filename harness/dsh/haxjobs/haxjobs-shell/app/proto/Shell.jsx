import React, { useContext, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Icon } from './Icon.jsx'
import { Thread } from './Thread.jsx'
import { HaxMark } from './HaxMark.jsx'
import { today, roleThread, personThread, dayThread, sidebar, lists } from './threads.js'
import { lines } from '../data.js'
import { person } from '../data.js'
import { ThreadRender } from './thread-context.js'

export function Shell({ theme, setTheme, chats = [], currentId = null, pinned = [], onSelect, onNew, onPin, need = 0, browser = null }) {
  const [folded, setFolded] = useState(false)
  const loc = useLocation()
  return (
    <div className={`hx-shell ${folded ? 'folded' : ''}`}>
      <motion.aside className="hx-side" animate={{ width: folded ? 0 : 268, opacity: folded ? 0 : 1 }} transition={{ duration: 0.22, ease: [0.2, 0.7, 0.2, 1] }}>
        <Sidebar chats={chats} currentId={currentId} pinned={pinned} onSelect={onSelect} onNew={onNew} onPin={onPin} need={need} />
      </motion.aside>
      <main className="hx-main">
        <header className="hx-top">
          <button className="hx-icon-btn" onClick={() => setFolded(!folded)} aria-label={folded ? 'Show the sidebar' : 'Hide the sidebar'}><Icon name="side" /></button>
          <Title />
          <ProfileLabel />
          <span className="grow" />
          {browser?.active ? <span className={`hx-browser-chip ${browser.status}`} title={`${browser.host || 'Browser'}: ${browser.action?.label || 'working'}`}><span className="dot" /><span className="hx-browser-chip-host">{browser.host || 'Browser'}</span><span className="hx-browser-chip-action">{browser.status === 'working' ? browser.action?.label : browser.status === 'waiting' ? 'Waiting for you' : browser.status === 'blocked' || browser.status === 'stopped' ? 'Stopped' : 'Idle'}</span></span> : null}
          <button className="hx-icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Light or dark"><Icon name={theme === 'dark' ? 'sun' : 'moon'} /></button>
        </header>
        <motion.div key={loc.pathname.startsWith('/you') ? '/you' : loc.pathname} className="hx-page" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }}>
          <Outlet />
        </motion.div>
      </main>
    </div>
  )
}

/**
 * The profile's own label, when the row carries one (Plan 018.5 S4). `hax-label`'s host half publishes
 * `window.__HAX_PROFILE_LABEL__` before the page boots, so HaxjobsDev can say which copy a window is; the app's
 * header is the seat now that the window draws its own header instead of DSH's conversation header.
 */
function ProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === 'string' ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : ''
  if (!label) return null
  return <span className="hx-top-label">{label}</span>
}

function Title() {
  const loc = useLocation()
  const id = loc.pathname.startsWith('/t/') ? loc.pathname.slice(3) : null
  if (loc.pathname.startsWith('/you')) return <span className="hx-top-title">You</span>
  if (loc.pathname.startsWith('/list/')) return <span className="hx-top-title">{lists[loc.pathname.slice(6)]?.title}</span>
  if (loc.pathname.startsWith('/roles')) return <span className="hx-top-title">Roles</span>
  if (loc.pathname.startsWith('/people')) return <span className="hx-top-title">People</span>
  if (loc.pathname.startsWith('/line/')) return <span className="hx-top-title">{lines.find((l) => l.id === loc.pathname.slice(6))?.name}</span>
  if (loc.pathname.startsWith('/day/')) return <span className="hx-top-title">{dayThread(loc.pathname.slice(5))?.title}</span>
  if (loc.pathname.startsWith('/p/')) return <span className="hx-top-title">{personThread(loc.pathname.slice(3))?.title}</span>
  const t = id ? roleThread(id) : today
  return <span className="hx-top-title">{t?.title ?? 'Today'}</span>
}

/** The sidebar holds places and conversations, never roles or lines of work. */
function Sidebar({ chats, currentId, pinned, onSelect, onNew, onPin, need }) {
  const nav = useNavigate()
  const loc = useLocation()
  const pinSet = new Set(pinned)
  const pinnedRows = chats.filter((c) => pinSet.has(c.id))
  const recentRows = chats.filter((c) => !pinSet.has(c.id))
  return (
    <div className="hx-side-in">
      <div className="hx-brand"><HaxMark size={26} state={need > 0 ? 'needs' : 'idle'} /><span>Hax<b>Jobs</b></span></div>
      <button type="button" className="hx-side-new" onClick={() => { onNew?.(); nav('/') }}><Icon name="plus" />Ask Hax</button>
      <button type="button" className={`hx-side-item${loc.pathname === '/' ? ' active' : ''}`} onClick={() => { onSelect?.(currentId); nav('/') }}><Icon name="sun" size={16} /><span className="grow">Today</span>{need > 0 && <span className="hx-badge">{need}</span>}</button>
      {sidebar.places.map((p) => <NavLink key={p.id} to={p.to} className="hx-side-item"><Icon name={p.icon} size={16} /><span className="grow">{p.title}</span></NavLink>)}
      <div className="hx-side-scroll">
        {pinnedRows.length > 0 && <>
          <div className="hx-side-label">Pinned</div>
          {pinnedRows.map((d) => <ChatRow key={d.id} d={d} onSelect={onSelect} onPin={onPin} pinned />)}
        </>}
        <div className="hx-side-label">Recents</div>
        {recentRows.length ? recentRows.map((d) => <ChatRow key={d.id} d={d} onSelect={onSelect} onPin={onPin} />) : <p className="hx-side-empty">No conversations yet.</p>}
      </div>
      <NavLink to="/you" className="hx-side-me"><span className="hx-avatar">{String(person.first || 'Y')[0]}</span><span className="grow">{person.first}</span></NavLink>
    </div>
  )
}

function ChatRow({ d, onSelect, onPin, pinned }) {
  const nav = useNavigate()
  return (
    <div className={`hx-side-thread${d.current ? ' active' : ''}`}>
      <button type="button" className="hx-side-thread-main" onClick={() => { onSelect?.(d.id); nav('/') }}>
        {d.state === 'running' || d.state === 'waiting' ? <span className="hx-side-state" aria-hidden="true" /> : null}
        <span className="ellipsis">{d.title}</span>
      </button>
      {onPin ? <button type="button" className="hx-side-pin" title={pinned ? 'Unpin' : 'Pin'} aria-label={pinned ? `Unpin ${d.title}` : `Pin ${d.title}`} onClick={() => onPin(d.id)}>{pinned ? '−' : '+'}</button> : null}
    </div>
  )
}

export function DayPage() {
  const { id } = useParams()
  const t = dayThread(id)
  if (!t) return <div className="hx-col"><p className="hx-say">Nothing for that day.</p></div>
  return <Thread thread={t} />
}

export function PersonPage() {
  const { id } = useParams()
  const t = personThread(id)
  if (!t) return <div className="hx-col"><p className="hx-say">No one here yet.</p></div>
  return <Thread thread={t} />
}

export function TodayPage() {
  const render = useContext(ThreadRender)
  return render ? render(today) : <Thread thread={today} />
}

export function RolePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const render = useContext(ThreadRender)
  const t = roleThread(id)
  if (!t) return <div className="hx-col"><p className="hx-say">That role isn't here any more.</p><button className="link" onClick={() => nav('/')}>Back to today</button></div>
  return render ? render(t) : <Thread thread={t} />
}
