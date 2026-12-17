// Plan 033 S3: Track team, the roster only. Hax first (your lead and representative), then one row per active track
// agent, with the live state from DSH's session status and the task projection. A track proposed for a yes appears as a
// dashed row that opens For you; it starts no agent. The work itself is Under the desk.
import React, { useMemo } from 'react'
import { V3Frame } from './Frame.jsx'
import { op } from '../live.js'
import { reloadV3 } from './store.js'
import { showUndo } from './undo.js'
import { Icon, Mark } from './icons.jsx'
import { useV3, goPlace, setDeskTarget, setYouTab, openDeskWork } from './store.js'
import { homeSession } from '../store.js'
import { sessionRows, leadSessionId, teamRoster, waysFrom } from './team.js'
import { tracksFrom } from './tracks.js'
import { cleanLabel, refAttrs, runRef, trackRef } from './ask.js'

const openForYou = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-foryou')) } catch { /* ignore */ } }

// Plan 037 Block 2: the researched playbooks are visible to the owner, not hidden in the campaign folder. Hax maintains
// them; a track agent follows the playbook for its route. Read-only here: the owner can read the evidence, channels,
// steps, people policy and rules before agreeing (or later editing) a track.
function Playbooks({ read }) {
  const list = (Array.isArray(read?.strategies) ? read.strategies : []).filter((s) => s && s.status === 'active')
  if (!list.length) return null
  const trackName = (id) => ({ 'ai-software': 'AI and software engineering', 'office-it-bridge': 'Office and IT bridge', 'public-sector-graduate': 'Public sector and graduate schemes', 'income-hands-on': 'Hands-on and soft FM income' }[id] || id)
  return (
    <section className="playbooks" aria-label="Job search playbooks">
      <div className="sec-head"><h2 className="h2">Playbooks</h2><span className="sec-note">{list.length} active</span></div>
      <p className="playbooks-note">How people actually get hired on each route: researched sources, channels, steps and rules. Hax maintains these; each track agent works from its track's playbook.</p>
      {list.map((s) => (
        <details key={s.id} className="playbook">
          <summary>
            <span className="playbook-main"><b>{s.title}</b><span>{trackName(s.track)} · people {s.people_policy} · reviewed {s.reviewed_at}</span></span>
            <span className="playbook-more">{s.channels?.length ?? 0} channels · {s.evidence?.length ?? 0} sources</span>
          </summary>
          <div className="playbook-body">
            <p>{s.thesis}</p>
            {s.channels?.length ? <p><b>Channels, in order:</b> {s.channels.map((c, i) => `${i + 1}. ${c.label}${c.description ? ` (${c.description})` : ''}`).join(' ')}</p> : null}
            {s.steps?.length ? <p><b>Steps:</b> {s.steps.map((x) => `${x.label} [${x.actor}${x.tool ? `, ${x.tool}` : ''}${x.approval ? `; approval: ${x.approval}` : ''}]`).join(' → ')}</p> : null}
            {s.eligibility?.length ? <p><b>Eligibility:</b> {s.eligibility.join('; ')}</p> : null}
            {s.evidence?.length ? <p><b>Evidence:</b> {s.evidence.map((e) => <span key={e.url} className="playbook-source">{e.title}{e.date ? ` (${e.date})` : ''}: {e.claim} <a href={e.url} target="_blank" rel="noreferrer noopener">{e.url}</a></span>)}</p> : null}
            {s.follow_up ? <p><b>Follow-up:</b> {s.follow_up}</p> : null}
          </div>
        </details>
      ))}
    </section>
  )
}


export function TeamPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession }) {
  const state = useV3()
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const tr = useMemo(() => tracksFrom(state.data.tracks), [state.data.tracks])
  const rows = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds, tracks: tr.tracks }),
    [list, workspaces, statuses, workspace, stoppedIds, tr.tracks])
  // The lead is the person's conversation (DSH's session-*), never a task run (haxjobs-*) that DSH happens to have open.
  const leadId = useMemo(() => leadSessionId(rows.filter((r) => !String(r.id).startsWith('haxjobs-')), homeSession.chosen()), [rows])
  const ways = useMemo(() => waysFrom(state.data.wayin), [state.data.wayin])
  const jobs = useMemo(() => (Array.isArray(state.data.jobteam?.jobs) ? state.data.jobteam.jobs : []), [state.data.jobteam])
  const roster = useMemo(() => teamRoster({ rows, tracks: tr.forRoster, leadId, ways, jobs }), [rows, tr.forRoster, leadId, ways, jobs])

  // 16 Dec, the owner: "i used check it, and i cant see where the work is running, tapping hax doesnt show the running
  // work". While Hax works on a task (its lead talk quiet), its row opens that run in Under the desk; several runs open
  // the desk's list. Otherwise the row opens the conversation.
  const haxRuns = useMemo(() => rows
    .filter((r) => r.worker?.kind === 'hax' && r.id !== leadId && (r.state === 'running' || r.state === 'waiting'))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)), [rows, leadId])
  const leadBusy = rows.some((r) => r.id === leadId && (r.state === 'running' || r.state === 'waiting'))
  const openHax = () => {
    if (!leadBusy && haxRuns.length === 1) return openAgent({ sessionId: haxRuns[0].id })
    if (!leadBusy && haxRuns.length > 1) return openDesk()
    // The row reads "34 jobs need people" when Hax holds that work and is listening: open those jobs.
    const haxRow = roster.hax
    if (!leadBusy && haxRow?.state === 'listening' && Array.isArray(haxRow.work) && haxRow.work.length) return openDeskWork('hax')
    setDeskTarget(null)
    goPlace('hj-hax')
  }
  const openAgent = (row) => {
    // An agent that is not working but has jobs waiting for people opens those jobs, not an old run.
    if (row.kind === 'track' && row.state !== 'working' && row.state !== 'waiting' && Array.isArray(row.work) && row.work.length) return openDeskWork(row.tagId)
    if (row.sessionId) {
      if (typeof openSession === 'function') { try { openSession(row.sessionId) } catch { /* the desk still opens */ } }
      setDeskTarget(row.sessionId)
    } else {
      setDeskTarget(null)
    }
    goPlace('hj-desk')
  }
  const openDesk = () => { setDeskTarget(null); goPlace('hj-desk') }
  const openModel = () => { setYouTab('model'); goPlace('hj-you') }
  const trackAction = async (p, kind) => {
    try {
      if (kind === 'agree') {
        await op({ op: 'track_agree', id: p.id }); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin'])
        showUndo({ text: 'Track added.', undo: async () => { await op({ op: 'track_remove', id: p.id }); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin']) } })
      } else {
        await op({ op: 'track_decline', id: p.id }); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin'])
        showUndo({ text: 'Not now.', undo: async () => { await op({ op: 'track_reopen', id: p.id }); await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin']) } })
      }
    } catch (e) { console.warn('haxjobs: track proposal action failed', e) }
  }

  const teamRow = (row) => {
    const refProps = row.kind === 'hax'
      ? (row.sessionId ? refAttrs(runRef(row.sessionId), 'Track team · Hax, lead') : {})
      : refAttrs(trackRef(row.id), `Track team · Track: ${cleanLabel(row.tag || row.name || row.id, 90)}`)
    const content = (
      <>
        <span className="trow-ic" aria-hidden="true">{row.kind === 'hax' ? <Mark size={18} /> : <Icon name={row.icon} size={18} />}</span>
        <span className="trow-main"><b>{row.name}</b><span>{row.doing}</span></span>
        <span className="trow-state"><span className={`sdot is-${row.state}`} aria-hidden="true" />{row.stateText}</span>
        <span className="trow-chev"><Icon name="chevR" size={15} /></span>
      </>
    )
    if (row.kind === 'hax') {
      return <button key={row.key} type="button" className={`trow is-${row.state}`} onClick={openHax} aria-label={`${row.name}: ${row.doing} (${row.stateText}). ${!leadBusy && haxRuns.length ? 'Open Under the desk.' : !leadBusy && row.state === 'listening' && row.work?.length ? 'Open the jobs that need people.' : 'Open Hax.'}`} {...refProps}>{content}</button>
    }
    return <button key={row.key} type="button" className={`trow is-${row.state}`} onClick={() => openAgent(row)} aria-label={`${row.name}: ${row.doing} (${row.stateText}). Open Under the desk.`} {...refProps}>{content}</button>
  }

  return (
    <V3Frame title="Track team" place="team" pageClass="team-page">
      <div className="team-list" aria-label="The team">{teamRow(roster.hax)}{roster.tracks.map(teamRow)}</div>
      {roster.tracks.length === 0 ? (
        <p className="team-empty"><Icon name="eye" size={14} /> No track agents yet. Each track you agree gets its agent; Hax holds the work until then.</p>
      ) : null}
      {roster.proposed.map((p) => (
        <div key={p.key} className="proposal-card" {...refAttrs(trackRef(p.id), `Track team · Proposed track: ${cleanLabel(p.name, 90)}`)}>
          <div className="proposal-row">
            <span className="proposal-ic" aria-hidden="true"><Icon name="plus" size={14} /></span>
            <span className="proposal-main" title={p.note}>
              <b>{p.name}</b>
              <span>Proposed track{p.aim ? ` · ${p.aim}` : ''}{p.branches?.length ? ` · ${p.branches.join(', ')}` : ''}</span>
            </span>
            <span className="proposal-acts">
              <button type="button" className="btn small primary" onClick={() => trackAction(p, 'agree')}>Agree</button>
              <button type="button" className="btn small ghost" onClick={() => trackAction(p, 'decline')}>Not now</button>
            </span>
          </div>
          {p.how || p.why || p.rules?.length || p.sources?.length ? (
            <details className="proposal-more">
              <summary>How this track and its agent would work</summary>
              {p.why ? <p><b>Why:</b> {p.why}</p> : null}
              {p.how ? <p><b>How:</b> {p.how}</p> : null}
              {p.profiles?.length ? <p><b>Job families:</b> {p.profiles.join(', ')}</p> : null}
              {p.sources?.length ? <p><b>Sources:</b> {p.sources.join('; ')}</p> : null}
              {p.rules?.length ? <p><b>Rules it would follow:</b> {p.rules.join('; ')}</p> : null}
            </details>
          ) : null}
        </div>
      ))}
      <Playbooks read={state.data.strategies} />
      <div className="team-links">
        <button type="button" className="team-link" onClick={openDesk}>
          <span className="team-link-ic" aria-hidden="true"><Icon name="eye" size={15} /></span>
          <span className="team-link-main"><b>Under the desk</b><span>Every run, step by step</span></span>
          <Icon name="chevR" size={15} />
        </button>
        <button type="button" className="team-link" onClick={openModel}>
          <span className="team-link-ic" aria-hidden="true"><Icon name="trackAi" size={15} /></span>
          <span className="team-link-main"><b>Applicant model</b><span>Where the tracks come from</span></span>
          <Icon name="chevR" size={15} />
        </button>
      </div>
    </V3Frame>
  )
}

export default TeamPage
