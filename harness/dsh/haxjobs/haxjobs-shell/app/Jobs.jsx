import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { Icon } from './proto/Icon.jsx'
import { useApp, go } from './store.js'
import { loadJobs, op } from './live.js'
import { JOB_TAB_IDS, TASK_NOTE, activeJobTab, rowActions, rowFlags, rowQuiet, shapeJobs, tabEmpty, watchSummary } from './jobs.js'

const EMPTY_JOBS = shapeJobs(null)

/**
 * Plan 032 S4: the Jobs place. The watch strip, the seven stage tabs with their counts and lines, a path filter, and
 * the rows. A row opens A job; its stage's answers sit on the row and call the same hj ops Hax calls.
 */
export function JobsPage({ select }) {
  const { tab } = useParams()
  const nav = useNavigate()
  const { data } = useApp()
  const [snap, setSnap] = useState(() => shapeJobs(data?.jobs))
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(null)
  const [pathFilter, setPathFilter] = useState('all')
  const timers = useRef([])
  const tabs = snap.tabs?.length ? snap.tabs : EMPTY_JOBS.tabs
  const current = activeJobTab(tab, tabs)
  const tabRef = useRef(current)
  tabRef.current = current

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer)
    timers.current = []
  }, [])
  useEffect(() => () => clearTimers(), [clearTimers])

  // The active tab is in the URL: /roles is New, and an unknown tab lands on New.
  useEffect(() => {
    if (!tab || !JOB_TAB_IDS.includes(tab)) nav(`/roles/${current}`, { replace: true })
  }, [tab, current, nav])

  const fetchTab = useCallback(async (which, { quiet = false } = {}) => {
    if (!quiet) {
      setError(null)
      setRows(null)
    }
    try {
      const read = await loadJobs(which)
      if (read && typeof read === 'object' && typeof read.error === 'string' && !Array.isArray(read.tabs)) throw new Error(read.error)
      const next = shapeJobs(read)
      setSnap((prev) => ({ ...prev, ...next, watch: next.watch ?? prev.watch }))
      setRows(next.rows)
      setError(null)
    } catch (e) {
      setError(String(e?.message ?? e) || 'Jobs could not be read right now.')
      setRows(null)
    }
  }, [])

  useEffect(() => {
    clearTimers()
    setPathFilter('all')
    setNote(null)
    setActionError(null)
    setBusy(null)
    fetchTab(current)
  }, [current, fetchTab, clearTimers])

  // A task op says Hax is on it; read again shortly and on a tab revisit, then stop.
  const refreshSoon = useCallback(() => {
    clearTimers()
    const again = () => { fetchTab(current, { quiet: true }).catch(() => {}) }
    timers.current.push(setTimeout(again, 5000))
    timers.current.push(setTimeout(again, 14000))
  }, [clearTimers, fetchTab, current])

  useEffect(() => {
    if (!note) return undefined
    const onFocus = () => { fetchTab(current, { quiet: true }).catch(() => {}) }
    globalThis.addEventListener?.('focus', onFocus)
    return () => globalThis.removeEventListener?.('focus', onFocus)
  }, [note, current, fetchTab])

  const openRow = (row) => {
    const appId = typeof row?.app_id === 'string' ? row.app_id : ''
    if (!appId) return
    go(`/t/${encodeURIComponent(appId)}`, select)
  }

  const runRowAction = async (event, row, action) => {
    event?.stopPropagation?.()
    if (action.kind === 'open') { openRow(row); return }
    if (busy) return
    const appId = typeof row?.app_id === 'string' ? row.app_id : ''
    if (!appId) return
    const startedTab = current
    setActionError(null)
    setBusy(`${appId}:${action.id}`)
    try {
      const out = await op({ op: action.op, app_id: appId })
      if (tabRef.current !== startedTab) return
      if (action.kind === 'task' || out?.sessionId) {
        setNote(TASK_NOTE)
        refreshSoon()
      } else {
        await fetchTab(current)
      }
    } catch (e) {
      if (tabRef.current !== startedTab) return
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: Jobs action failed', e)
    } finally {
      if (tabRef.current === startedTab) setBusy(null)
    }
  }

  const pathOptions = useMemo(() => {
    const found = new Map()
    for (const row of rows ?? []) {
      const id = typeof row?.path === 'string' ? row.path : ''
      if (!id) continue
      if (!found.has(id)) found.set(id, (typeof row.path_name === 'string' && row.path_name) || id)
    }
    return [...found.entries()]
  }, [rows])

  useEffect(() => {
    if (pathFilter !== 'all' && !pathOptions.some(([id]) => id === pathFilter)) setPathFilter('all')
  }, [pathFilter, pathOptions])

  const shown = (rows ?? []).filter((row) => pathFilter === 'all' || row?.path === pathFilter)
  const active = tabs.find((t) => t.id === current) || tabs[0]

  if (error) {
    return (
      <div className="hx-jobs">
        <p className="hx-jobs-alert" role="alert">{error}</p>
        <button type="button" className="btn small" onClick={() => fetchTab(current)}>Try again</button>
      </div>
    )
  }

  return (
    <div className="hx-jobs">
      <WatchStrip watch={snap.watch} select={select} />
      <div className="hx-jobs-tabs" role="tablist" aria-label="Where jobs stand">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={current === t.id}
            className={`hx-jobs-tab${current === t.id ? ' on' : ''}`}
            onClick={() => { if (current !== t.id) nav(`/roles/${t.id}`) }}
          >
            <span>{t.label}</span>
            <span className="hx-jobs-tab-count">{t.count}</span>
          </button>
        ))}
      </div>
      {active?.about ? <p className="hx-jobs-about">{active.about}</p> : null}
      {pathOptions.length > 1 ? (
        <div className="hx-jobs-paths" role="group" aria-label="Filter by path">
          <button type="button" className={`hx-jobs-pf${pathFilter === 'all' ? ' on' : ''}`} aria-pressed={pathFilter === 'all'} onClick={() => setPathFilter('all')}>All paths</button>
          {pathOptions.map(([id, name]) => (
            <button key={id} type="button" className={`hx-jobs-pf${pathFilter === id ? ' on' : ''}`} aria-pressed={pathFilter === id} onClick={() => setPathFilter(id)}>{name}</button>
          ))}
        </div>
      ) : null}
      {note ? <p className="hx-jobs-tasknote" role="status">{note}</p> : null}
      {actionError ? <p className="hx-jobs-alert" role="alert">{actionError}</p> : null}
      {rows === null ? <p className="hx-jobs-loading" role="status">Reading jobs…</p> : null}
      {rows !== null && shown.length === 0 ? (
        <p className="hx-jobs-empty" role="status">{pathFilter === 'all' ? tabEmpty(current) : 'No roles on this path.'}</p>
      ) : null}
      {rows !== null && shown.length > 0 ? (
        <div className="hx-jobs-rows" role="list">
          {shown.map((row, index) => (
            <JobRow
              key={typeof row.app_id === 'string' && row.app_id ? row.app_id : `${row.company ?? 'row'}-${index}`}
              row={row}
              tab={current}
              busy={busy}
              onOpen={() => openRow(row)}
              onAction={(event, action) => runRowAction(event, row, action)}
            />
          ))}
        </div>
      ) : null}
    </div>
  )
}

function WatchStrip({ watch, select }) {
  const parts = watchSummary(watch)
  if (!parts) return null
  const line = [parts.last, [parts.read, parts.found].filter(Boolean).join(' · ')].filter(Boolean).join(' · ')
  return (
    <section className="hx-jobs-watch" aria-label="The watch">
      <span className="hx-jobs-watch-icon" aria-hidden="true"><Icon name="clock" size={16} /></span>
      <div className="hx-jobs-watch-text">
        <strong className="hx-jobs-watch-title">The watch</strong>
        <span className="hx-jobs-watch-line">{line}</span>
      </div>
      <div className="hx-jobs-watch-side">
        <span className="hx-jobs-next">{parts.next}</span>
        <button type="button" className="hx-jobs-link" onClick={() => go('/looks', select)}>Where Hax looks</button>
      </div>
    </section>
  )
}

function JobRow({ row, tab, busy, onOpen, onAction }) {
  const appId = typeof row?.app_id === 'string' ? row.app_id : ''
  const quiet = rowQuiet(row)
  const flags = rowFlags(row)
  const answer = typeof row?.answer === 'string' ? row.answer.trim() : ''
  const actions = rowActions(tab, row)
  const rowBusy = Boolean(busy && appId && busy.startsWith(`${appId}:`))
  const busyAction = rowBusy ? busy.slice(appId.length + 1) : ''
  const names = (
    <>
      <span className="hx-jrow-co">{row.company || 'Unknown employer'}</span>
      <span className="hx-jrow-role">{row.role || 'Role'}</span>
      {quiet ? <span className="hx-jrow-quiet" title={quiet}>{quiet}</span> : null}
    </>
  )
  return (
    <div className={`hx-jrow${rowBusy ? ' is-busy' : ''}`} role="listitem" aria-busy={rowBusy ? 'true' : undefined}>
      {appId ? (
        <button type="button" className="hx-jrow-main" onClick={onOpen}>{names}</button>
      ) : (
        <div className="hx-jrow-main">{names}</div>
      )}
      <div className="hx-jrow-side">
        {flags.length ? (
          <span className="hx-jrow-flags">
            {flags.map((f, i) => <span key={`${f.kind}-${i}`} className={`hx-job-flag${f.hot ? ' is-hot' : ''}`}>{f.label}</span>)}
          </span>
        ) : null}
        {answer ? <span className="hx-jrow-answer" title={answer}>{answer}</span> : null}
      </div>
      {actions.length ? (
        <div className="hx-jrow-acts">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              className={`btn small${action.primary ? ' primary' : ''}${action.quiet ? ' quiet' : ''}`}
              disabled={Boolean(busy)}
              onClick={(event) => onAction(event, action)}
            >
              {busyAction === action.id ? 'Working…' : action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
