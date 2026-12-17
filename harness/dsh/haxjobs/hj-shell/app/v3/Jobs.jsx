// Plan 033 S4: Jobs by stage and track. The v3 tabs (To decide, Getting ready, Sent, Replies, and More: Later, Put
// aside), a track filter from the rows' own path names, and rows that open A job. A row shows a spinner while Hax is
// checking or getting it ready, red for a deadline or stopped check, and needs-you words with a blue dot. Nothing is
// invented: counts, watch line, rows and status words are the `jobs` read's.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, openJob, setJobTab, goPlace, markJobTask, reloadV3, openDeskRun } from './store.js'
import { loadJobs } from '../live.js'
import { appWorkspace } from '../sessions.js'
import { sessionRows } from './team.js'
import { V3_TABS, V3_MORE, v3Tab, countFor, rowsFor, rowStatus, rowAge, shortPlace, shortPay, groupRowsByAge } from './job.js'
import { watchSummary } from '../jobs.js'
import { cleanLabel, jobRef, refAttrs } from './ask.js'

const EMPTY = { ready: 'Nothing is being got ready right now.', sent: 'Nothing sent yet.', back: 'No replies or interviews yet.', later: 'Nothing kept for later.', aside: 'Nothing put aside.', decide: 'Nothing to decide right now.' }
const initials = (co) => String(co ?? '').replace(/\(.*?\)/g, ' ').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export function JobsPage({ useSessions, useWorkspaces, useSessionStatus, workspace }) {
  const state = useV3()
  const tab = state.jobTab && V3_TABS.some((t) => t.id === state.jobTab) ? state.jobTab : 'decide'
  const [read, setRead] = useState(null)
  const [rowsByReal, setRowsByReal] = useState({})
  const [track, setTrack] = useState('all')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const timers = useRef([])
  const seq = useRef(0)
  const spec = v3Tab(tab)

  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const allSessions = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds }), [list, workspaces, statuses, workspace, stoppedIds])
  const sessions = useMemo(() => allSessions.filter((r) => r.state === 'running' && r.item), [allSessions])
  const sessionsById = useMemo(() => new Map(allSessions.map((r) => [r.id, r])), [allSessions])
  const runningByApp = useMemo(() => {
    const map = new Map()
    for (const s of sessions) if (s.item && !map.has(s.item)) map.set(s.item, s)
    return map
  }, [sessions])
  const waysByApp = useMemo(() => {
    const list = Array.isArray(state.data.wayin?.ways) ? state.data.wayin.ways : []
    return Object.fromEntries(list.map((w) => [w && w.app_id, w]).filter(([id]) => id))
  }, [state.data.wayin])
  const activeChecks = state.data.watch?.checks?.active ?? {}
  const activeCheckCount = Object.keys(activeChecks).length

  const clearTimers = useCallback(() => { for (const t of timers.current) clearTimeout(t); timers.current = [] }, [])
  useEffect(() => () => clearTimers(), [clearTimers])

  const load = useCallback(async (which, { quiet = false } = {}) => {
    const ticket = ++seq.current
    if (!quiet) { setLoading(true); setError(null) }
    try {
      const reads = await Promise.all(which.loads.map((id) => loadJobs(id)))
      if (ticket !== seq.current) return
      const first = reads[0]
      const by = {}
      which.loads.forEach((id, i) => { by[id] = Array.isArray(reads[i]?.rows) ? reads[i].rows : [] })
      setRowsByReal(by)
      setRead({ tabs: Array.isArray(first?.tabs) ? first.tabs : [], watch: first?.watch ?? null })
      setError(null)
    } catch (e) {
      if (ticket !== seq.current) return
      setError(String(e?.message ?? e) || 'Jobs could not be read right now.')
    } finally {
      if (ticket === seq.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    clearTimers()
    setTrack('all')
    load(spec)
    reloadV3(['watch']).catch(() => {})
  }, [tab, load, clearTimers, spec])

  // A started task shows a spinner; read again shortly in case the read has rounded a corner, then stop.
  useEffect(() => {
    if (!state.jobTasks || Object.keys(state.jobTasks).length === 0) return undefined
    const again = () => { load(spec, { quiet: true }).catch(() => {}) }
    timers.current.push(setTimeout(again, 6000))
    timers.current.push(setTimeout(again, 15000))
    return () => clearTimers()
  }, [state.jobTasks, spec, load, clearTimers])

  // While a check runs or waits its turn, read the tab and the check state again so the row moves when the work lands.
  useEffect(() => {
    if (runningByApp.size === 0 && activeCheckCount === 0) return undefined
    const id = setInterval(() => {
      load(spec, { quiet: true }).catch(() => {})
      reloadV3(['watch']).catch(() => {})
    }, 6000)
    return () => clearInterval(id)
  }, [runningByApp.size, activeCheckCount, spec, load])
  // A task the app started is no longer running once its session row is done or stopped: drop its spinner.
  useEffect(() => {
    for (const [appId, task] of Object.entries(state.jobTasks ?? {})) {
      if (!task?.sessionId) continue
      const row = sessionsById.get(task.sessionId)
      if (row && row.state !== 'running') markJobTask(appId, null)
    }
  }, [state.jobTasks, sessionsById])
  const wasRunning = useRef(false)
  useEffect(() => {
    const runningNow = runningByApp.size > 0
    if (wasRunning.current && !runningNow) load(spec, { quiet: true }).catch(() => {})
    wasRunning.current = runningNow
  }, [runningByApp, spec, load])

  const rows = rowsFor(tab, rowsByReal)
  const tracks = useMemo(() => {
    const found = new Map()
    for (const r of rows) { const id = clean(r.path); if (id && !found.has(id)) found.set(id, clean(r.path_name) || id) }
    return [...found.entries()]
  }, [rows])
  // Roles with no track stay reachable: a "No track" choice shows them, so a track filter never hides a role silently.
  const untracked = rows.filter((r) => !clean(r.path)).length
  useEffect(() => { if (track !== 'all' && !(track === 'none' ? untracked : tracks.some(([id]) => id === track))) setTrack('all') }, [track, tracks, untracked])
  const shown = rows.filter((r) => track === 'all' || (track === 'none' ? !clean(r.path) : clean(r.path) === track))
  const tabs = read?.tabs ?? []
  const watch = watchSummary(read?.watch)
  const grouped = groupRowsByAge(shown)
  const runningLabel = (appId) => {
    const task = state.jobTasks?.[appId]
    if (task?.label) return task.label
    if (activeChecks[appId]?.state === 'queued') return 'Waiting to check'
    return 'Checking'
  }

  const row = (r, i) => {
    const appId = clean(r.app_id)
    const check = activeChecks[appId] || null
    const runningNow = runningByApp.has(appId) || Boolean(state.jobTasks?.[appId])
    const queued = !runningNow && check?.state === 'queued'
    const running = runningNow || check?.state === 'running'
    const runId = check?.sessionId || runningByApp.get(appId)?.id || state.jobTasks?.[appId]?.sessionId || null
    const status = rowStatus(r, { running, queued, taskLabel: runningLabel(appId), way: waysByApp[appId] || null })
    // Company and place; the track is the filter above, so the row does not repeat it.
    const quietLine = [shortPlace(r.place), shortPay(r.pay)].filter(Boolean).join(' · ')
    const age = rowAge(r)
    const open = () => { if (appId) openJob(appId) }
    const refProps = appId ? refAttrs(jobRef(appId), `Jobs · ${cleanLabel(r.company, 70) || 'Unknown employer'}, ${cleanLabel(r.role, 70) || 'Role'}`) : {}
    return (
      <div key={appId || `row-${i}`} className={`jrow click${status.kind === 'urgent' ? ' urgent' : ''}${status.kind === 'running' || status.kind === 'queued' ? ' is-working' : ''}`} role="button" tabIndex={0}
        onClick={open} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}
        title={status.title || undefined}
        aria-label={`${clean(r.company) || 'Unknown employer'}, ${clean(r.role) || 'Role'}${status.title ? `. ${status.title}` : ''}${age.title ? `. ${age.title}` : ''}. Open the job.`} {...refProps}>
        <span className="jmark" aria-hidden="true">{initials(r.company)}</span>
        <span className="jmain">
          <span className="jtitle"><b>{clean(r.role) || 'Role'}</b></span>
          <span className="jsub">{clean(r.company) || 'Unknown employer'}{quietLine ? <> · {quietLine}</> : null}</span>
        </span>
        <span className="jstate">
          {status.kind === 'running' ? <button type="button" className="jwork spin" aria-label={`${status.title}. Open Under the desk`} title={`${status.title}. Open Under the desk`} onClick={(e) => { e.stopPropagation(); openDeskRun(runId) }} onKeyDown={(e) => e.stopPropagation()} /> : null}
          {status.kind === 'queued' ? <button type="button" className="jwork queued" aria-label={`${status.title}. Open Under the desk`} title={`${status.title}. Open Under the desk`} onClick={(e) => { e.stopPropagation(); openDeskRun(null) }} onKeyDown={(e) => e.stopPropagation()} /> : null}
          {status.kind === 'urgent' ? <span className="jstate-word is-urgent"><span className="sdot is-urgent" aria-hidden="true" />{status.label}</span> : null}
          {status.kind === 'needs' ? <span className="jstate-word is-needs"><span className="sdot is-new" aria-hidden="true" />{status.label}</span> : null}
          {status.kind === 'word' ? <span className="jstate-word">{status.label}</span> : null}
          {status.kind === 'quiet' ? <span className="jstate-word muted">{status.label}</span> : null}
        </span>
        <span className="jage" title={age.title || undefined}>{age.mark}</span>
        <span className="jchev" aria-hidden="true"><Icon name="chevR" size={15} /></span>
      </div>
    )
  }

  return (
    <V3Frame title="Jobs" place="jobs" pageClass="jobs-page"
      >
      <div className="jobs-bar">
        <div className="tabs" role="tablist" aria-label="Stage">
          {V3_TABS.filter((t) => t.main).map((t) => {
            const watchTitle = t.id === 'decide' ? [watch?.last, watch?.next].filter(Boolean).join(' · ') : ''
            return (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' on' : ''}`}
                title={watchTitle || undefined} aria-label={watchTitle ? `${t.label}, ${countFor(t.id, tabs)}. ${watchTitle}` : undefined}
                onClick={() => setJobTab(t.id)}>{t.label} <b>{countFor(t.id, tabs)}</b></button>
            )
          })}
          <select className="plain moretab" aria-label="More stages" value={V3_MORE.some((t) => t.id === tab) ? tab : ''}
            onChange={(e) => { if (e.target.value) setJobTab(e.target.value) }}>
            <option value="">More</option>
            {V3_MORE.map((t) => <option key={t.id} value={t.id}>{t.label} ({countFor(t.id, tabs)})</option>)}
          </select>
        </div>
        {tracks.length > 1 || (tracks.length && untracked) ? (
          <select className="plain trackselect" aria-label="Job family" value={track} onChange={(e) => setTrack(e.target.value)}>
            <option value="all">All job families</option>
            {tracks.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            {untracked ? <option value="none">No job family ({untracked})</option> : null}
          </select>
        ) : null}
      </div>
      {error ? <p className="empty" role="alert">{error} <button type="button" className="link" onClick={() => load(spec)}>Try again</button></p> : null}
      {loading && !error ? <p className="empty-line">Reading jobs…</p> : null}
      {!loading && !error && shown.length === 0 ? <p className="empty">{EMPTY[tab] || 'Nothing here right now.'}{track !== 'all' ? <> <button type="button" className="link" onClick={() => setTrack('all')}>Show all job families</button></> : null}</p> : null}
      {!loading && !error && shown.length > 0 ? (
        grouped ? (
          <div className="joblist">
            {grouped.map((group) => (
              <section key={group.key} aria-label={group.label}>
                <h3 className="job-group-head">{group.label}</h3>
                {group.rows.map(row)}
              </section>
            ))}
          </div>
        ) : <div className="joblist">{shown.map(row)}</div>
      ) : null}
    </V3Frame>
  )
}

export default JobsPage
