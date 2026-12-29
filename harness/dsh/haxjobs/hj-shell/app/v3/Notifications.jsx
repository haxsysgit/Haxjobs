// UI-1, 16 December 2026: Notifications is the general feed behind the bell: what the team did, replies, checks,
// watch runs and other things worth knowing, with history, read/unread, source filters, Clear and Mark all read.
// Needs you is separate (NeedsYou.jsx): a waiting need never appears here. Rows follow the Slack Activity / Linear
// Inbox anatomy: source icon, one bold line, one muted reason, time and unread dot on the right.
import { Who, whoRow } from '../Bot.jsx'
import { whoHas } from '../agent-chats.js'
import { plainWords, foldFailures } from './plain.js'
import React, { useEffect, useMemo, useState } from 'react'
import { Icon } from './icons.jsx'
import { useV3, runV3Op, goPlace, openJob, setJobTab, setYouTab, openPerson } from './store.js'
import { shapeNotifications, updateDestination } from '../foryou.js'
import { showUndo } from './undo.js'
import { cleanLabel, refAttrs, updateRef } from './ask.js'

const VIEW_KEY = 'haxjobs.notifications.view.v1'
const FILTER_KEY = 'haxjobs.notifications.filter.v1'
const readStore = (key, fallback) => { try { return globalThis.localStorage?.getItem(key) || fallback } catch { return fallback } }
const writeStore = (key, value) => { try { globalThis.localStorage?.setItem(key, value) } catch { /* storage may be off */ } }
const isUnread = (row) => row.read !== true && row.finished !== true

function follow(dest) {
  if (!dest || typeof dest !== 'object') return
  if (dest.type === 'link') {
    try { globalThis.open?.(dest.url, '_blank', 'noopener,noreferrer') } catch { /* popup may be blocked */ }
    return
  }
  if (dest.type === 'job') { openJob(dest.appId); return }
  if (dest.key === 'hj-people' && dest.personId) { openPerson(dest.personId); return }
  if (dest.tab) {
    const tab = dest.tab === 'new' || dest.tab === 'worth' ? 'decide' : dest.tab
    if (['decide', 'ready', 'sent', 'back', 'later', 'aside'].includes(tab)) setJobTab(tab)
  }
  if (dest.key === 'hj-you') setYouTab(dest.youTab || 'model')
  goPlace(dest.key)
}

export function NotificationsSheet({ onClose }) {
  const state = useV3()
  const shape = useMemo(() => shapeNotifications(state.data.foryou), [state.data.foryou])
  const board = shape.notificationBoard
  const counts = shape.notificationCounts
  const [view, setViewState] = useState(() => (readStore(VIEW_KEY, 'all') === 'unread' ? 'unread' : 'all'))
  const [filter, setFilterState] = useState(() => readStore(FILTER_KEY, 'everything'))
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(false)

  const setView = (next) => { setViewState(next); writeStore(VIEW_KEY, next) }
  const setFilter = (next) => { setFilterState(next); writeStore(FILTER_KEY, next) }

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const filterId = board.filters.some((f) => f.id === filter) ? filter : 'everything'
  const days = board.days
    .map((day) => ({
      ...day,
      rows: day.rows.filter((row) => (filterId === 'everything' || row.group === filterId) && (view === 'all' || isUnread(row))),
    }))
    .filter((day) => day.rows.length)
  const shown = days.reduce((n, day) => n + day.rows.length, 0)

  const doOp = async (body) => {
    try { return await runV3Op(body) } catch (error) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Notifications op failed', error)
      return null
    }
  }

  const openRow = async (row) => {
    if (isUnread(row)) { setNote(null); await doOp({ op: 'update_read', id: row.id }) }
    const dest = updateDestination(row)
    onClose?.()
    follow(dest)
  }

  const toggleRead = async (row) => {
    if (busy) return
    setBusy(row.id); setNote(null)
    try { await runV3Op({ op: isUnread(row) ? 'update_read' : 'update_unread', id: row.id }) } catch (error) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Notifications read toggle failed', error)
    } finally { setBusy(null) }
  }

  const clearRow = async (row) => {
    if (busy) return
    setBusy(row.id); setNote(null)
    try {
      const out = await runV3Op({ op: 'update_dismiss', id: row.id })
      if (out) showUndo({ text: 'Cleared.', undo: async () => { await runV3Op({ op: 'update_restore', id: row.id }) } })
    } catch (error) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Notifications clear row failed', error)
    } finally { setBusy(null) }
  }

  const markAllRead = async () => {
    if (busy) return
    const ids = board.items.filter(isUnread).map((row) => row.id)
    if (!ids.length) return
    setBusy('read-all'); setNote(null)
    try {
      const chunks = []
      for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200))
      for (const chunk of chunks) await runV3Op({ op: 'needs_read_all', ids: chunk })
      showUndo({
        text: 'Marked all read.',
        undo: async () => { for (const chunk of chunks) await runV3Op({ op: 'needs_unread_all', ids: chunk }) },
      })
    } catch (error) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Notifications mark all read failed', error)
    } finally { setBusy(null) }
  }

  const clearAll = async () => {
    if (busy || !counts.total) return
    setBusy('clear'); setNote(null)
    try {
      const out = await runV3Op({ op: 'updates_clear' })
      if (out) showUndo({ text: 'Notifications cleared.', undo: async () => { await runV3Op({ op: 'updates_restore' }) } })
    } catch (error) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: Notifications clear failed', error)
    } finally { setBusy(null) }
  }

  // Plan 047 (walkthrough): checks that could not run sit together as one line with what happens next, instead of a row each.
  const failGroupView = (g) => (
    <div key={g.id} className="nt-row nt-group">
      <span className="nt-dotbtn" aria-hidden="true"><span className={`nt-dot${g.rows.some(isUnread) ? ' on' : ''}`} /></span>
      <div className="nt-row-main">
        <span className="nt-ic" aria-hidden="true"><Icon name="clock" size={15} /></span>
        <span className="nt-main">
          <span className="nt-title">Hax could not check {g.rows.length} roles</span>
          <span className="nt-say">{g.names.join('; ')}. They stay on the jobs list for you to look at.</span>
        </span>
        <time className="nt-time">{g.rows[0].time}</time>
      </div>
    </div>
  )
  const rowView = (row) => {
    const unread = isUnread(row)
    const title = plainWords(row.title || row.id)
    const fullReason = plainWords(row.say || '')
    const reason = fullReason && !fullReason.startsWith(title) ? fullReason : ''
    const has = whoHas(state.data, row.go?.app_id ?? row.app_id)
    return (
      <div key={row.id} className={`nt-row${unread ? ' is-unread' : ''}${row.finished ? ' is-finished' : ''}`} {...whoRow(has)}>
        <button type="button" className="nt-dotbtn" onClick={() => toggleRead(row)} disabled={Boolean(busy)}
          aria-label={unread ? 'Mark read' : 'Mark unread'} title={unread ? 'Mark read' : 'Mark unread'}>
          <span className={`nt-dot${unread ? ' on' : ''}`} aria-hidden="true" />
        </button>
        <button type="button" className="nt-row-main" onClick={() => openRow(row)} {...refAttrs(updateRef(row.id), `Notification: ${cleanLabel(row.title || row.id, 90)}`)}>
          <span className="nt-ic">{has ? <Who agent={has} /> : <Icon name={row.source_icon} size={15} />}</span>
          <span className="nt-main">
            <span className="nt-title">{title}</span>
            {reason ? <span className="nt-say">{reason}</span> : null}
          </span>
          <time className="nt-time">{row.time}</time>
        </button>
        <button type="button" className="nt-clear" onClick={() => clearRow(row)} disabled={Boolean(busy)}
          aria-label={`Clear: ${cleanLabel(row.title || row.id, 60)}`} title="Clear"><Icon name="x" size={13} /></button>
      </div>
    )
  }

  return (
    <>
      <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }} />
      <aside className="fy-sheet notif-sheet anim" role="dialog" aria-modal="true" aria-label="Notifications">
        <div className="sheet-head">
          <div>
            <h2>Notifications</h2>
            <p>{counts.unread ? `${counts.unread} unread · ${counts.total} in all` : counts.total ? `${counts.total} in all · all read` : 'Nothing new'}</p>
          </div>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close Notifications"><Icon name="x" size={14} /></button>
        </div>
        <div className="nt-bar">
          <div className="nt-switch" role="tablist" aria-label="Notifications view">
            <button role="tab" type="button" aria-selected={view === 'all'} className={`ny-tab${view === 'all' ? ' on' : ''}`} onClick={() => setView('all')}>All <b>{counts.total}</b></button>
            <button role="tab" type="button" aria-selected={view === 'unread'} className={`ny-tab${view === 'unread' ? ' on' : ''}`} onClick={() => setView('unread')}>Unread <b>{counts.unread}</b></button>
          </div>
          <div className="nt-actions">
            <button className="link quiet nt-actlink" type="button" onClick={markAllRead} disabled={Boolean(busy) || !counts.unread}>Mark all read</button>
            <button className="btn small ghost nt-clearall" type="button" onClick={clearAll} disabled={Boolean(busy) || !counts.total}>{busy === 'clear' ? 'Clearing…' : 'Clear'}</button>
          </div>
        </div>
        <div className="ny-filters nt-filters" role="group" aria-label="Show notifications from">
          {board.filters.map((f) => (
            <button key={f.id} type="button" className={`ny-chip${filterId === f.id ? ' on' : ''}`} aria-pressed={filterId === f.id} onClick={() => setFilter(f.id)}>{f.label} <b>{f.count}</b></button>
          ))}
        </div>
        <div className="fy-body nt-body">
          {note ? <p className="fy-note" role="alert">{note}</p> : null}
          {state.errors?.foryou ? <p className="fy-empty" role="alert">Could not read Notifications.</p> : null}
          {!state.loaded && !state.data.foryou ? <p className="fy-empty">Reading notifications…</p> : null}
          {state.loaded && !days.length ? (
            <p className="fy-empty">{view === 'unread' && counts.total ? 'You are all caught up.' : 'Nothing new. Hax, the watch and your mail will post here.'}</p>
          ) : null}
          {days.map((day) => (
            <section key={day.key} className="ny-day nt-day" aria-label={day.label}>
              <h3 className="ny-day-head">{day.label}</h3>
              <div className="nt-rows">{foldFailures(day.rows).map((row) => (row.failGroup ? failGroupView(row) : rowView(row)))}</div>
            </section>
          ))}
          {shown > 0 && view === 'unread' && counts.total > shown ? <p className="nt-foot">Showing {shown} unread of {counts.total}. Switch to All for the history.</p> : null}
        </div>
      </aside>
    </>
  )
}

export default NotificationsSheet
