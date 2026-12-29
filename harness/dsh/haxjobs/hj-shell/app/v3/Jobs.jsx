// Plan 047 (owner, 24 December): Jobs answers three things in order without opening a single job. What wants my yes or no
// (JobDeck, answered in place); who has replied; and how much is out there. Everything else is a count that opens its
// list, and one box finds any job. The counts, rows and words are the `jobs` reads'; see jobs-view.js for the rules.
import { Bot, Who, whoRow } from '../Bot.jsx'
import { calledName, whoHas } from '../agent-chats.js'
import { toneVars } from '../bots.js'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, openJob, setJobTab, markJobTask, reloadV3, openDeskRun, goPlace } from './store.js'
import { loadJobs, op } from '../live.js'
import { sessionRows } from './team.js'
import { rowStatus, rowAge, shortPlace, shortPay } from './job.js'
import { watchSummary } from '../jobs.js'
import { LISTS, decisions, findRows, jobsLine, rowActions, stretches } from './jobs-view.js'
import { runJobAction } from './job-actions.js'
import { JobDeck } from './JobDeck.jsx'
import { showUndo } from './undo.js'
import { cleanLabel, jobRef, refAttrs } from './ask.js'
import CSS_JOBS from './jobs-page.css'

const TABS = ['worth', 'ready', 'back', 'sent', 'new', 'later', 'aside']
const NAMES = { worth: 'To decide', ready: 'Getting ready', back: 'Replied', sent: 'Sent', new: 'New find', later: 'Kept for later', aside: 'Put aside' }
const initials = (co) => String(co ?? '').replace(/\(.*?\)/g, ' ').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?'
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

export function JobsPage({ runStop, useSessions, useWorkspaces, useSessionStatus, workspace }) {
  const state = useV3()
  // Hax can open a list by name (screen.js); the page itself is 'decide', and 'ready' is part of it.
  const listId = LISTS[state.jobTab] ? state.jobTab : null
  const [rows, setRows] = useState({})
  const [read, setRead] = useState(null)
  const [error, setError] = useState(null)
  const [find, setFind] = useState('')
  const [who, setWho] = useState(null)
  const [checking, setChecking] = useState(false)
  const seq = useRef(0)
  const wasBusy = useRef(false)

  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const sessions = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds }), [list, workspaces, statuses, workspace, stoppedIds])
  const runningByApp = useMemo(() => new Map(sessions.filter((r) => r.state === 'running' && r.item).map((r) => [r.item, r])), [sessions])
  const waysByApp = useMemo(() => Object.fromEntries((state.data.wayin?.ways ?? []).map((w) => [w?.app_id, w]).filter(([id]) => id)), [state.data.wayin])
  const checks = state.data.watch?.checks?.active ?? {}

  const load = useCallback(async (which = ['worth', 'ready', 'back', 'sent', 'new']) => {
    const ticket = ++seq.current
    try {
      const reads = await Promise.all(which.map((id) => loadJobs(id)))
      if (ticket !== seq.current) return
      setRows((was) => ({ ...was, ...Object.fromEntries(which.map((id, i) => [id, Array.isArray(reads[i]?.rows) ? reads[i].rows : []])) }))
      setRead({ tabs: reads[0]?.tabs ?? [], watch: reads[0]?.watch ?? null })
      setError(null)
    } catch (e) { if (ticket === seq.current) setError(String(e?.message ?? e) || 'Jobs could not be read right now.') }
  }, [])
  const searching = find.trim().length > 1
  const wantAll = searching || listId === 'later' || listId === 'aside'
  const again = useCallback(() => load(wantAll ? TABS : undefined), [load, wantAll])
  useEffect(() => { again(); reloadV3(['watch']).catch(() => {}) }, [again])
  useEffect(() => { setFind('') }, [state.jobTab])

  // While Hax works on a job, read again every few seconds so it moves when the work lands.
  const busyCount = runningByApp.size + Object.keys(checks).length + Object.keys(state.jobTasks ?? {}).length
  useEffect(() => {
    // The work that just ended has landed: read once more, so its job is where it now belongs.
    if (wasBusy.current && !busyCount) again()
    wasBusy.current = busyCount > 0
    if (!busyCount) return undefined
    const id = setInterval(() => { again(); reloadV3(['watch']).catch(() => {}) }, 6000)
    return () => clearInterval(id)
  }, [busyCount, again])
  useEffect(() => {
    for (const [appId, task] of Object.entries(state.jobTasks ?? {})) {
      const row = task?.sessionId ? sessions.find((r) => r.id === task.sessionId) : null
      if (row && row.state !== 'running') markJobTask(appId, null)
    }
  }, [state.jobTasks, sessions])

  const team = (state.data.team?.agents ?? []).filter((a) => a.state !== 'removed')
  // 'hax' is every job no agent has.
  const wanted = who === 'hax' || team.some((a) => a.id === who) ? who : null
  const mine = useCallback((all) => (all ?? []).filter((r) => !wanted || (whoHas(state.data, r.app_id)?.id ?? 'hax') === wanted), [wanted, state.data])
  const count = (id) => (wanted ? mine(rows[id]).length : Number((read?.tabs ?? []).find((t) => t.id === id)?.count) || 0)
  const isBusy = (id) => runningByApp.has(id) || Boolean(state.jobTasks?.[id]) || checks[id]?.state === 'running'
  const ready = Boolean(read)
  const asks = decisions({ ready: mine(rows.ready), worth: mine(rows.worth) }, isBusy)
  const working = [...(rows.worth ?? []), ...(rows.ready ?? []), ...(rows.new ?? []), ...(rows.sent ?? [])].filter((r) => isBusy(r.app_id) && mine([r]).length)
  const watch = watchSummary(read?.watch)
  const line = jobsLine({ decide: asks.length, back: count('back'), sent: count('sent'), working: working.length })
  const noJobs = ready && !listId && !searching && !asks.length && !working.length && !count('back') && !count('sent') && !count('new') && !count('later') && !count('aside')

  const act = async (action, row) => {
    try { await runJobAction(action, row.app_id, { runStop, after: again }) } catch (e) { console.warn('haxjobs: job action failed', e); showUndo({ text: 'That did not finish. Try again when you can.' }) }
  }
  const checkThem = async () => {
    setChecking(true)
    try { await op({ op: 'checks_start' }); showUndo({ text: 'Hax is checking them.' }); await Promise.all([again(), reloadV3(['watch'])]) } catch (e) { console.warn('haxjobs: the checks did not start', e); showUndo({ text: 'The checks did not start. Try again when you can.' }) } finally { setChecking(false) }
  }

  const row = (r, which, i) => {
    const appId = clean(r.app_id)
    const running = isBusy(appId), queued = !running && checks[appId]?.state === 'queued'
    const label = state.jobTasks?.[appId]?.label || (queued ? 'Waiting to be checked' : 'Hax is on it')
    const status = rowStatus(r, { running, queued, taskLabel: label, way: waysByApp[appId] || null })
    const age = rowAge(r), has = whoHas(state.data, appId)
    const offer = r.offer_answer === 'accepted' ? 'Offer accepted' : r.offer_answer === 'declined' ? 'Offer declined' : ''
    const said = offer || (which === 'search' ? status.label || NAMES[r.tab] : status.label)
    const runId = checks[appId]?.sessionId || runningByApp.get(appId)?.id || state.jobTasks?.[appId]?.sessionId || null
    return (
      <li key={appId || i} className={`jl-row is-${status.kind}`} {...whoRow(has)} {...(appId ? refAttrs(jobRef(appId), `Jobs · ${cleanLabel(r.company, 70)}, ${cleanLabel(r.role, 70)}`) : {})}>
        <button type="button" className="jl-main" onClick={() => appId && openJob(appId)} title={status.title || undefined}>
          <span className="jmark" aria-hidden="true">{initials(r.company)}</span>
          <span className="jl-words">
            <b>{clean(r.role) || 'Role'}</b>
            <span>{has ? <><Who agent={has} /> </> : null}{[clean(r.company) || 'Unknown employer', shortPlace(r.place), shortPay(r.pay)].filter(Boolean).join(' · ')}</span>
          </span>
          {said && !running ? <span className="jl-said">{said}</span> : null}
          <span className="jl-age" title={age.title || undefined}>{age.mark}</span>
        </button>
        {running || queued ? <button type="button" className="jl-run" onClick={() => openDeskRun(runId)} title="Watch it work"><span className={`jwork ${queued ? 'queued' : 'spin'}`} aria-hidden="true" />{label}</button> : null}
        <span className="jl-acts">{rowActions(r, which).map((a) => <button key={a.id} type="button" className="btn small quiet" onClick={() => act(a, r)}>{a.label}</button>)}</span>
      </li>
    )
  }
  const block = (id, title, all, { most = 6, note = '', act: doing = null } = {}) => all.length ? (
    <section className="jb-sec" aria-label={title}>
      <header><h2>{title}</h2>{note ? <span>{note}</span> : null}{doing}{all.length > most && LISTS[id] ? <button type="button" className="link" onClick={() => setJobTab(id)}>See all {all.length}</button> : null}</header>
      <ul className="jl">{all.slice(0, most).map((r, i) => row(r, id, i))}</ul>
    </section>
  ) : null

  const findBox = (
    <>
    {team.length ? (
      <div className="who-filter" role="group" aria-label="Show jobs of">
        {[{ id: 'hax', name: 'Hax' }, ...team].map((a) => { const label = a.id === 'hax' ? 'Jobs Hax has' : `Jobs ${calledName(a)} has`; return <button key={a.id} type="button" style={toneVars(a)} aria-pressed={wanted === a.id} aria-label={label} title={label} onClick={() => setWho(wanted === a.id ? null : a.id)}><Bot agent={a} size={18} /></button> })}
      </div>
    ) : null}
    <label className="jb-find"><Icon name="search" size={14} /><input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find a job" aria-label="Find a job by employer, role or place" /></label>
    </>
  )
  const spec = listId ? LISTS[listId] : null
  const inList = spec ? findRows(mine(rows[spec.load]), find) : []
  const found = searching && !spec ? findRows(TABS.flatMap((id) => mine(rows[id])), find) : []

  return (
    <V3Frame title={spec ? '' : 'Jobs'} back={spec ? 'Jobs' : null} onBack={() => setJobTab('decide')} place="jobs" pageClass="jb" actions={findBox}>
      <style>{CSS_JOBS}</style>
      {error ? <p className="empty" role="alert">{error} <button type="button" className="link" onClick={again}>Try again</button></p> : null}
      {!ready && !error ? <p className="empty-line">Reading your jobs…</p> : null}
      {ready && !noJobs ? (
        <div className="jb-top">
          <div><h2 className="jb-line">{spec ? spec.title : line.lead}</h2><p className="jb-about">{spec ? spec.about : line.rest}</p></div>
        </div>
      ) : null}

      {noJobs ? (
        <section className="jb-empty" aria-label="No jobs yet">
          <h2>No roles here yet.</h2>
          <p>When Hax finds or checks a role, it will land here with a clear next step. Tell Hax what you are looking for, or ask it to start looking.</p>
          <button type="button" className="btn primary" onClick={() => goPlace('hj-hax')}>Talk to Hax</button>
        </section>
      ) : null}

      {ready && spec ? (
        !rows[spec.load] ? <p className="empty-line">Reading the list…</p>
          : inList.length ? stretches(inList).map((g, _i, all) => (
            <section className="jb-sec" key={g.label} aria-label={g.label}>{all.length > 1 ? <header><h2 className="is-small">{g.label}</h2><span>{g.rows.length}</span></header> : null}<ul className="jl">{g.rows.map((r, i) => row(r, listId, i))}</ul></section>
          )) : <p className="empty">{find || wanted ? 'No job here matches that.' : spec.empty}</p>
      ) : null}

      {ready && !spec && searching ? (
        found.length ? <section className="jb-sec" aria-label="Jobs found"><ul className="jl">{found.slice(0, 40).map((r, i) => row(r, 'search', i))}</ul>{found.length > 40 ? <p className="jb-about">{found.length - 40} more. Add another word to narrow it.</p> : null}</section>
          : rows.aside ? <p className="empty">No job matches “{find.trim()}”.</p> : <p className="empty-line">Looking…</p>
      ) : null}

      {ready && !spec && !searching && !noJobs ? (
        <>
          <JobDeck rows={asks} reload={again} runStop={runStop} />
          {block('working', 'Hax is working on', working, { most: 12 })}
          {block('back', 'Replies', mine(rows.back))}
          {block('sent', 'Sent', mine(rows.sent), { most: 5, note: 'newest first' })}
          <nav className="jb-more" aria-label="More jobs">
            {count('new') ? (
              <div className="jb-tile"><button type="button" onClick={() => setJobTab('found')}><b>{count('new')}</b><span>new finds, not checked yet</span></button><button type="button" className="link" disabled={checking} onClick={checkThem} title={[watch?.last, watch?.next].filter(Boolean).join(' · ') || undefined}>{checking ? 'Starting…' : 'Have Hax check them'}</button></div>
            ) : null}
            <div className="jb-tile"><button type="button" onClick={() => setJobTab('later')}><b>{count('later')}</b><span>kept for later</span></button></div>
            <div className="jb-tile"><button type="button" onClick={() => setJobTab('aside')}><b>{count('aside')}</b><span>put aside</span></button></div>
          </nav>
        </>
      ) : null}
    </V3Frame>
  )
}

export default JobsPage
