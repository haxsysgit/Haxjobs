// Plan 033 S3: Under the desk, two levels. Level 1 is the work: Hax first, then every run by day (time, agent, title,
// summary, state) with the runs newest first. Level 2 is one session: back to all work, Stop or Resume, In words or the
// Raw trail behind the power switch, what it was for, what it may do, what it did, messages, helpers, files, the job and
// Under the hood. Sessions, statuses and events come from DSH; nothing here invents an agent or a run.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Markdown } from '../markdown.jsx'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, goPlace, setDeskTarget, setRawTrail, markRunStopped, openJob, setYouTab, openWatch, clearDeskWork, openConnector, openSettings } from './store.js'
import { homeSession } from '../store.js'
import { showUndo } from './undo.js'
import { sessionRows, leadSessionId, teamRoster, runsByDay, eventsOf, detailOf, iconForTrack, waysFrom, wayWorkRows, watchClock } from './team.js'
import { tracksFrom } from './tracks.js'
import { mailActivityView } from './mailPlaces.js'
import CSS_MAIL from './mail-places.css'
import { cleanLabel, refAttrs, runRef } from './ask.js'
import { calledName } from '../agent-chats.js'

const STATE_DOT = { running: 'is-running', waiting: 'is-waiting', done: 'is-done', stopped: 'is-stopped' }

function runGlyph(row) {
  if (!row || row.worker?.kind === 'hax') return <Mark size={16} />
  if (row.worker?.kind === 'track') return <Icon name={iconForTrack(row.worker.trackId, row.trackName)} size={15} />
  return <Mark size={16} />
}

/** One message between Hax and an agent: the short form, and the whole of it on "Show all". */
function RunMessage({ m }) {
  const [all, setAll] = useState(false)
  return (
    <div className="ins-note">
      <span className="msg-route"><b>{m.from}</b><Icon name="arrow" size={11} /><b>{m.to}</b></span>
      {all && m.full ? <div className="ins-full fold-md"><Markdown text={m.full} /></div> : <p>{m.text}</p>}
      <time>{m.time}</time>
      {m.full ? <button type="button" className="link quiet ins-all" aria-expanded={all} onClick={() => setAll((v) => !v)}>{all ? 'Show less' : 'Show all'}</button> : null}
    </div>
  )
}

export function DeskPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession, readRunEvents, runStop, runResume }) {
  const state = useV3()
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const tr = useMemo(() => tracksFrom(state.data.tracks), [state.data.tracks])
  const rows = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds, tracks: tr.tracks }),
    [list, workspaces, statuses, workspace, stoppedIds, tr.tracks])
  // 16 Dec (Claude): a task run (haxjobs-*) is never the lead talk when no person conversation is live yet.
  const leadId = useMemo(() => leadSessionId(rows.filter((r) => !/^(?:haxjobs|agent|side)-/.test(String(r.id))), homeSession.chosen()), [rows])
  const ways = useMemo(() => waysFrom(state.data.wayin), [state.data.wayin])
  // Plan 042 S2: once saved agents exist, old track way-ins are kept out of Under the desk; live tracks remain only
  // until the owner migrates them.
  const hasSavedTeam = useMemo(() => (Array.isArray(state.data.team?.agents) ? state.data.team.agents : []).some((a) => a && a.state === 'active'), [state.data.team])
  const wayRows = useMemo(() => (hasSavedTeam ? [] : wayWorkRows(ways)), [hasSavedTeam, ways])
  const roster = useMemo(() => teamRoster({ rows, tracks: tr.forRoster, leadId, ways }), [rows, tr.forRoster, leadId, ways])
  const days = useMemo(() => runsByDay({ rows, leadId }), [rows, leadId])
  const target = state.deskTarget
  // 16 Dec: an agent's row opens its people to find here, unfolded, in view, and only that agent's jobs until "Show all".
  const workTrack = state.deskWork
  const workRef = useRef(null)
  const haxWorkKeys = useMemo(() => new Set((roster.hax?.work ?? []).map((w) => w.key)), [roster])
  const shownWays = workTrack === 'hax' ? wayRows.filter((w) => haxWorkKeys.has(w.key))
    : workTrack ? wayRows.filter((w) => w.trackId === workTrack) : wayRows
  // Plan 042 S1/S2: a job's owner comes from the one job state (owner_agent), shown as the saved agent's name when it is
  // one of the team; old track owners still name their track until the live four tracks migrate.
  const teamAgents = useMemo(() => new Map((Array.isArray(state.data.team?.agents) ? state.data.team.agents : []).filter((a) => a && a.id).map((a) => [a.id, calledName(a)])), [state.data.team])
  const jobRows = useMemo(() => (Array.isArray(state.data.jobteam?.jobs) ? state.data.jobteam.jobs : [])
    .filter((j) => j && j.app_id && j.state !== 'closed')
    .map((j) => {
      const ownerId = j.owner_agent && j.owner_agent !== 'hax' ? String(j.owner_agent) : null
      const saved = ownerId && teamAgents.has(ownerId) ? ownerId : null
      const agentName = saved ? teamAgents.get(saved) : ownerId ? (j.track?.name ? `${j.track.name} agent` : ownerId) : 'Hax'
      return { key: `job:${j.app_id}`, app_id: j.app_id, trackId: saved ?? (ownerId ? (j.track?.id ?? null) : null), company: j.company ?? '', role: j.role ?? '', state: j.state ?? 'routed', next: j.next ?? '', agentName }
    }), [state.data.jobteam, teamAgents])
  const shownJobs = workTrack === 'hax' ? jobRows.filter((j) => !j.trackId)
    : workTrack ? jobRows.filter((j) => j.trackId === workTrack) : jobRows
  const workAgent = workTrack === 'hax' ? 'Hax' : workTrack ? (shownWays[0]?.agentName ?? null) : null
  useEffect(() => {
    if (!workTrack || target) return
    const el = workRef.current
    if (el && typeof el.scrollIntoView === 'function') { try { el.scrollIntoView({ block: 'start', behavior: 'smooth' }) } catch { /* fine */ } }
  }, [workTrack, target])
  const selected = target ? rows.find((r) => r.id === target) ?? null : null
  const [events, setEvents] = useState({ id: null, list: [], loading: false, error: null })
  const [tab, setTab] = useState('words')
  const [showOutcome, setShowOutcome] = useState(false)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => { setTab('words'); setNote(null) }, [target])

  // Read the session's event window for the raw trail and the helpers/messages. Re-read when the session changes or
  // after Stop/Resume, so the trail follows the run.
  useEffect(() => {
    if (!target || typeof readRunEvents !== 'function') { setEvents({ id: null, list: [], loading: false, error: null }); return undefined }
    let live = true
    setEvents((prev) => ({ ...prev, id: target, loading: true, error: null }))
    Promise.resolve(readRunEvents(target)).then((snap) => {
      if (!live) return
      setEvents({ id: target, list: eventsOf(snap), loading: false, error: null })
    }).catch((error) => {
      if (!live) return
      setEvents({ id: target, list: [], loading: false, error: String(error?.message ?? error) })
    })
    return () => { live = false }
  }, [target, refreshKey, selected?.state, selected?.updatedAt])

  const detail = useMemo(() => detailOf({ row: selected, events: events.id === target ? events.list : [], trackName: selected?.trackName ?? null, rawTrail: state.rawTrail === true, isLead: selected?.id === leadId }), [selected, events, target, state.rawTrail, leadId])

  // Opening a run stays on Under the desk: only DSH's session list and status feed the detail; the main chat stays put.
  const openRun = (id) => { setDeskTarget(id) }
  const allWork = () => { setDeskTarget(null) }
  const openJobRun = () => { if (detail?.job) { setDeskTarget(null); openJob(detail.job) } }

  const stop = async () => {
    if (busy || !selected || typeof runStop !== 'function') return
    setBusy(true); setNote(null)
    try {
      await runStop(selected.id)
      markRunStopped(selected.id, true)
      let undone = false
      showUndo({
        text: 'Run stopped.',
        undo: async () => {
          undone = true
          await runResume?.(selected.id)
          markRunStopped(selected.id, false)
          setRefreshKey((k) => k + 1)
        },
      })
      setRefreshKey((k) => k + 1)
      // The Undo window is the only undo: nothing else changes the run back. If Undo runs, the run is resumed above.
      void undone
    } catch (error) {
      console.warn('haxjobs: could not stop this run', error)
      setNote('Could not stop this run. Try again.')
    } finally { setBusy(false) }
  }
  const resume = async () => {
    if (busy || !selected || typeof runResume !== 'function') return
    setBusy(true); setNote(null)
    try {
      await runResume(selected.id)
      markRunStopped(selected.id, false)
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.warn('haxjobs: could not resume this run', error)
      setNote('Could not resume this run. Try again.')
    } finally { setBusy(false) }
  }

  const stepMark = (status, runState) => {
    if (status === 'done') return <span className="mk pass"><Icon name="check" size={11} /></span>
    if (status === 'running') {
      if (runState === 'stopped') return <span className="mk wait"><Icon name="minus" size={11} /></span>
      return <span className="mk running"><span className="jwork spin" aria-hidden="true" /></span>
    }
    return <span className="mk todo"><Icon name="minus" size={11} /></span>
  }

  const headFor = (detail) => (
    <>
      <div className="ins-toprow">
        <button type="button" className="link ins-back" onClick={allWork}><Icon name="back" size={13} /> All work</button>
        <div className="ins-head-actions">
          {detail.canStop ? <button type="button" className="btn ghost small" disabled={busy} onClick={stop}><Icon name="stop" size={12} /> {busy ? 'Stopping…' : 'Stop'}</button> : null}
          {detail.canResume ? <button type="button" className="btn ghost small" disabled={busy} onClick={resume}><Icon name="play" size={12} /> {busy ? 'Resuming…' : 'Resume'}</button> : null}
          <span className={`state-pill is-${detail.state}`}><span className={`sdot ${STATE_DOT[detail.state] ?? 'is-stopped'}`} aria-hidden="true" />{detail.stateText}</span>
        </div>
      </div>
      {note ? <p className="need-say urgent-text" role="alert">{note}</p> : null}
      <div className="ins-who">
        <span className="ins-mark" aria-hidden="true">{detail.worker.kind === 'hax' ? <Mark size={18} /> : <Icon name={iconForTrack(detail.worker.trackId, selected?.trackName)} size={17} />}</span>
        <div><h3>{detail.title}</h3><p>{detail.kindLine}</p></div>
      </div>
    </>
  )

  const wordsPane = () => (
    <>
      {detail.canResume ? (
        <div className="ins-block ins-stopped">
          <p><Icon name="stop" size={14} /><span>{selected?.failed
            ? `This did not finish at ${selected?.time || 'this turn'}: Hax lost its connection to DeepSeek or hit an error. What it already did stays done. Resume tries again from the next step.`
            : `You stopped this at ${selected?.time || 'this turn'}. What it already did stays done. Resume sends it on from the next step.`}</span></p>
          <button type="button" className="btn ghost small" disabled={busy} onClick={resume}><Icon name="play" size={12} /> Resume</button>
        </div>
      ) : null}
      {detail.outcome ? (
        <div className="ins-block ins-outcome">
          <h4>What came of it</h4>
          <p className="ins-outcome-text">{showOutcome && detail.outcome.full ? detail.outcome.full : detail.outcome.short}</p>
          {detail.outcome.full ? <button type="button" className="link" onClick={() => setShowOutcome((v) => !v)}>{showOutcome ? 'Show less' : 'Show all'}</button> : null}
        </div>
      ) : null}
      <details className="ins-block ins-steps" open={detail.outcome ? undefined : true}>
        <summary><h4>What it did{detail.steps.length ? ` (${detail.steps.length} ${detail.steps.length === 1 ? 'step' : 'steps'})` : ''}</h4><Icon name="chev" size={13} /></summary>
        {detail.steps.length ? (
          <ol className="steps">
            {detail.steps.map((s, i) => (
              <li className={`step ${s.status}`} key={i} {...refAttrs(runRef(selected.id, i + 1), `Under the desk · Run: ${cleanLabel(detail.title, 90)} · Step ${i + 1}`)}>
                {stepMark(s.status, detail.state)}
                <span className="step-main">
                  {s.text ? <b>{s.text}</b> : null}
                  {s.actions.map((a, j) => <span key={j} className={a.failed ? 'urgent-text' : undefined}>{a.failed ? `Failed: ${a.say}` : a.say}</span>)}
                  {s.more ? <span>+{s.more} more earlier</span> : null}
                </span>
              </li>
            ))}
          </ol>
        ) : <p className="ins-subnote">{events.loading ? 'Reading what this session did…' : 'No steps recorded in this session’s log yet.'}</p>}
      </details>
      {detail.messages.length ? (
        <div className="ins-block">
          <h4>Messages between them</h4>
          <div className="ins-notes">
            {detail.messages.map((m, i) => <RunMessage key={i} m={m} />)}
          </div>
        </div>
      ) : null}
      {detail.team.length ? (
        <div className="ins-block">
          <h4>Team inside this session</h4>
          <div className="team-list">
            {detail.team.map((t, i) => <div className="team-row" key={i}><span className="team-glyph" aria-hidden="true" /><div><b>{t.name}</b><span>{t.what}</span></div></div>)}
          </div>
        </div>
      ) : null}
      {detail.files.length ? (
        <div className="ins-block">
          <h4>Files written</h4>
          <div className="ins-files">{detail.files.map((f) => <div className="v3-file" key={f}><Icon name="file" size={13} /><span>{f}</span></div>)}</div>
        </div>
      ) : null}
      {selected?.id === leadId ? null : (
        <details className="ins-fold">
          <summary>What this is for <Icon name="chev" size={13} /></summary>
          <p className="ins-intent">{detail.whatFor}</p>
        </details>
      )}
      {detail.job ? <div className="ins-joblink"><button type="button" className="btn ghost small" onClick={openJobRun}>Open the job <Icon name="arrow" size={12} /></button></div> : null}
      <details className="ins-more">
        <summary>Under the hood <Icon name="chev" size={14} /></summary>
        <div className="ins-more-body">
          <p className="ins-boundary"><b>What it may do</b> {detail.whatMay}</p>
          <dl className="facts">
            <div><dt>Session</dt><dd><code>{detail.underHood.sessionId}</code></dd></div>
            <div><dt>Agent</dt><dd>{detail.underHood.agent}</dd></div>
            <div><dt>Preset</dt><dd><code>{detail.underHood.preset}</code></dd></div>
            <div><dt>Started</dt><dd>{detail.underHood.started || 'Not recorded'}</dd></div>
            <div><dt>Steps</dt><dd>{detail.underHood.steps} steps · {detail.underHood.actions} actions</dd></div>
            {detail.underHood.tokens !== null && detail.underHood.tokens !== undefined ? <div><dt>Tokens</dt><dd>{detail.underHood.tokens}</dd></div> : null}
            <div><dt>Updated</dt><dd>{detail.underHood.updated || 'Not recorded'}</dd></div>
          </dl>
          {state.rawTrail ? (
            <p className="ins-subnote"><Icon name="eye" size={13} /> Raw event trail is on. <button type="button" className="link" onClick={() => setRawTrail(false)}>Turn it off</button> in Settings.</p>
          ) : (
            <p className="ins-subnote"><Icon name="eye" size={13} /> Raw event trail is off. Turn it on in <button type="button" className="link" onClick={() => openSettings('appearance')}>You → Settings</button> or open the Raw trail tab.</p>
          )}
        </div>
      </details>
    </>
  )

  const rawPane = () => {
    if (!state.rawTrail) {
      return (
        <div className="rawgate">
          <span className="rawgate-ic" aria-hidden="true"><Icon name="lock" size={16} /></span>
          <h3>Raw event trail is off</h3>
          <p>It is a power view: the same facts as the words here, before HaxJobs shaped them. Turn it on and every session will show its raw trail.</p>
          <button type="button" className="btn primary" onClick={() => setRawTrail(true)}>Turn on raw trail</button>
          <span className="rawgate-note">You can turn it off again in You → Settings.</span>
        </div>
      )
    }
    return (
      <>
        <div className="ins-rawhead">
          <span><Icon name="eye" size={13} /> The raw event trail for this session, before HaxJobs shaped it.</span>
          <span className="rawtag">{detail.underHood.sessionId} · {detail.underHood.preset}</span>
        </div>
        {events.loading ? <p className="ins-subnote">Reading the raw trail…</p> : null}
        {events.error ? <p className="ins-subnote urgent-text" role="alert">{events.error}</p> : null}
        {detail.raw.truncated ? <p className="ins-subnote">Showing the last {detail.raw.shownCount} of {detail.raw.lineCount} events; the rest stays in the session’s own log.</p> : null}
        {!events.loading && !events.error ? (
          detail.raw.text
            ? <pre className="rawtrail" tabIndex={0}>{detail.raw.text}</pre>
            : <p className="ins-subnote">No events recorded in this session yet.</p>
        ) : null}
      </>
    )
  }

  const overview = () => {
    const leadRow = roster.hax
    const w = state.data.watch
    const watch = w && w.in_use !== false ? { last: watchClock(w), next: w.next_run_when || '', found: Number(w.last_found) || 0 } : null
    const mail = mailActivityView(state.data.mailActivity)
    const running = rows.filter((r) => r.id !== leadId && r.state === 'running').length
    const waiting = rows.filter((r) => r.id !== leadId && r.state === 'waiting').length
    const leadRef = leadRow.sessionId ? refAttrs(runRef(leadRow.sessionId), 'Under the desk · Run: Hax, your lead') : {}
    return (
      <div className="ins-overview">
        <div className="ov-head"><h3>Your lead</h3></div>
        <div className="ov-list">
          <button type="button" className="ov-row" onClick={() => { if (leadRow.sessionId) openRun(leadRow.sessionId); else { goPlace('hj-hax') } }} {...leadRef}>
            <span className="ins-row-ic" aria-hidden="true"><Mark size={16} /></span>
            <span className="ov-main"><b>Hax</b><span>{leadRow.doing}</span></span>
            <span className="ov-state"><span className={`sdot is-${leadRow.state === 'working' ? 'working' : leadRow.state === 'waiting' ? 'waiting' : 'listening'}`} aria-hidden="true" />{leadRow.stateText}</span>
            <span className="ov-chev"><Icon name="chevR" size={14} /></span>
          </button>
          {watch ? (
            <button type="button" className="ov-row" onClick={openWatch} title={watch.next ? `Next look ${watch.next}` : undefined}>
              <span className="ins-row-ic" aria-hidden="true"><Icon name="eye" size={15} /></span>
              <span className="ov-main"><b>The watch</b><span>{watch.last ? `Last look ${watch.last}` : 'Not looked yet'}{watch.next ? ` · next ${watch.next}` : ''}</span></span>
              <span className="ov-state">{watch.found ? `${watch.found} new` : ''}</span>
              <span className="ov-chev"><Icon name="chevR" size={14} /></span>
            </button>
          ) : null}
        </div>
        <details className="ov-fold mailp-fold">
          <summary className="ov-head"><h3>Mail read</h3><span>{mail ? mail.summary : 'Reading…'}</span><Icon name="chev" size={13} /></summary>
          {mail ? (
            <>
              {mail.days.length ? (
                <div className="mailp-days">
                  {mail.days.slice(0, 14).map((d) => (
                    <div key={d.on} className="mailp-day">
                      <time>{d.when}</time>
                      <span>{d.read} read{d.tied ? ` · ${d.tied} tied to jobs` : ''}{d.unsorted ? ` · ${d.unsorted} to sort` : ''}{d.noise ? ` · ${d.noise} bulk` : ''}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="ov-empty">No mail read yet.</p>}
              <p className="ov-empty">Mail is read in the watch and morning runs; Hax never replies, deletes or marks a message. <button type="button" className="link" onClick={() => openConnector('gmail')}>Open Gmail connector</button></p>
            </>
          ) : <p className="ov-empty">{state.errors.mailActivity ? 'Could not read mail activity.' : 'No mail read yet.'}</p>}
        </details>
        {days.map((group) => {
          if (!group.rows.length && group.key !== 'today') return null
          const count = group.rows.length
          return (
            <React.Fragment key={group.key}>
              <div className="ov-head">
                <h3>{group.label}</h3>
                <span>{count}{group.key === 'today' && running ? ` · ${running} running` : ''}{group.key === 'today' && waiting ? ` · ${waiting} waiting on you` : ''}</span>
              </div>
              <div className="ov-list">
                {count ? group.rows.map((r) => (
                  <button type="button" className="ov-run" key={r.id} onClick={() => openRun(r.id)} aria-label={`${r.title}: ${r.agentName}${r.summary ? ` · ${r.summary}` : ''} (${r.stateText})`} {...refAttrs(runRef(r.id), `Under the desk · Run: ${cleanLabel(r.title, 90)}`)}>
                    <time className="ov-time">{r.state === 'running' ? 'now' : r.time}</time>
                    <span className="ins-row-ic" aria-hidden="true">{runGlyph(r)}</span>
                    <span className="ov-main"><b>{r.title}</b><span>{r.summary ? `${r.agentName} · ${r.summary}` : r.agentName}</span></span>
                    <span className="ov-state"><span className={`sdot ${STATE_DOT[r.state] ?? 'is-stopped'}`} aria-hidden="true" />{r.stateText}</span>
                    <span className="ov-chev"><Icon name="chevR" size={14} /></span>
                  </button>
                )) : <p className="ov-empty">No runs yet today.</p>}
              </div>
            </React.Fragment>
          )
        })}
        {shownJobs.length ? (
          <details className="ov-fold" ref={workRef} open={workTrack ? true : undefined} key={workTrack ? `work:${workTrack}` : 'work'}>
            <summary className="ov-head"><h3>Jobs in hand</h3><span>{shownJobs.length} job{shownJobs.length === 1 ? '' : 's'}</span><Icon name="chev" size={13} /></summary>
            {workTrack ? <p className="ov-empty">Each job has one owning agent and a researched search path. Open one to see its owner and next step.{shownJobs.length < jobRows.length ? <> <button type="button" className="link" onClick={clearDeskWork}>Show all {jobRows.length}</button></> : null}</p> : null}
            <div className="ov-list">
              {shownJobs.map((j) => (
                <button type="button" className="ov-run" key={j.key} onClick={() => openJob(j.app_id)} title={j.next ? `Next: ${j.next}` : j.state} aria-label={`${j.company}${j.role ? `, ${j.role}` : ''}: ${j.agentName}, ${j.state}${j.next ? `, next: ${j.next}` : ''}. Open the job.`}>
                  <span className="ins-row-ic" aria-hidden="true"><Icon name={j.trackId ? iconForTrack(j.trackId, j.agentName) : 'mark'} size={15} /></span>
                  <span className="ov-main"><b>{j.company}{j.role ? ` · ${j.role}` : ''}</b><span>{j.next || j.state}</span></span>
                  <span className="ov-state">{j.agentName}</span>
                  <span className="ov-chev"><Icon name="chevR" size={14} /></span>
                </button>
              ))}
            </div>
          </details>
        ) : null}
        {wayRows.length ? (
          <details className="ov-fold" ref={workRef} open={workTrack ? true : undefined} key={workTrack ? `work:${workTrack}` : 'work'}>
            <summary className="ov-head"><h3>{workAgent ? `Legacy way-ins for ${workAgent === 'Hax' ? 'Hax' : `the ${workAgent}`}` : 'Legacy way-ins'}</h3><span>{shownWays.length} job{shownWays.length === 1 ? '' : 's'}</span><Icon name="chev" size={13} /></summary>
            {workTrack ? <p className="ov-empty">Old way-ins kept for history. The team's jobs are in Jobs in hand above.{shownWays.length < wayRows.length ? <> <button type="button" className="link" onClick={clearDeskWork}>Show all {wayRows.length}</button></> : null}</p> : null}
            <div className="ov-list">
              {shownWays.map((w) => (
                <button type="button" className="ov-run" key={w.key} onClick={() => openJob(w.app_id)} title={w.due ? `Next: ${w.summary}, by ${w.due}` : `Next: ${w.summary}`} aria-label={`${w.company}${w.role ? `, ${w.role}` : ''}: ${w.agentName}, ${w.summary}. Open the job.`}>
                  <span className="ins-row-ic" aria-hidden="true"><Icon name={w.trackId ? iconForTrack(w.trackId, w.agentName) : 'eye'} size={15} /></span>
                  <span className="ov-main"><b>{w.company}{w.role ? ` · ${w.role}` : ''}</b><span>{w.summary}</span></span>
                  <span className="ov-state">{w.agentName}</span>
                  <span className="ov-chev"><Icon name="chevR" size={14} /></span>
                </button>
              ))}
            </div>
          </details>
        ) : null}
      </div>
    )
  }

  return (
    <V3Frame title="Under the desk" place="desk" pageClass="desk-page">
      <style>{CSS_MAIL}</style>
      <div className="v3-desk levels">
        <div className="inspect-body levels">
          {target ? (
            selected ? (
              <section className="inspect-detail ins-level-detail" aria-label="Selected session" {...refAttrs(runRef(selected.id), `Under the desk · Run: ${cleanLabel(detail.title, 90)}`)}>
                <div className="ins-head">{headFor(detail)}</div>
                <div className="ins-tabs" role="tablist" aria-label="View">
                  <button type="button" role="tab" aria-selected={tab === 'words'} className={tab === 'words' ? 'on' : ''} onClick={() => setTab('words')}>In words</button>
                  <button type="button" role="tab" aria-selected={tab === 'raw'} className={tab === 'raw' ? 'on' : ''} onClick={() => setTab('raw')}>Raw trail {state.rawTrail ? '' : <Icon name="lock" size={11} />}</button>
                </div>
                <div className="ins-scroll">{tab === 'raw' ? rawPane() : wordsPane()}</div>
              </section>
            ) : (
              <section className="inspect-detail ins-level-detail" aria-label="Selected session">
                <div className="ins-head">
                  <div className="ins-toprow"><button type="button" className="link ins-back" onClick={allWork}><Icon name="back" size={13} /> All work</button></div>
                  <div className="ins-who"><div><h3>That session is not here any more</h3><p>It may have been a blank session that DSH dropped, or one outside this folder.</p></div></div>
                </div>
                <div className="ins-scroll"><p className="ins-subnote">Go back to all work to see the sessions DSH holds now.</p></div>
              </section>
            )
          ) : overview()}
        </div>
      </div>
    </V3Frame>
  )
}

export default DeskPage
