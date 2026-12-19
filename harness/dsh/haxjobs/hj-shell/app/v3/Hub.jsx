// Plan 033 UI-2, 16 December 2026: For you is the dashboard and front page. A hero with the search radar, a pipeline
// bento, the team at work, mail and watch cards, a visual trail of what changed and five signal tiles. Every number
// comes from a real read; every card opens its place; the long prose of the old hub is gone.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob, setJobTab, openWatch, openDeskWork, openDeskRun, setDeskTarget, openNetwork, setCameFrom, openConnector, setYouTab, markJobTask } from './store.js'
import { homeSession } from '../store.js'
import { loadLeads, op } from '../live.js'
import { showUndo } from './undo.js'
import { leadRows } from './caseView.js'
import { shapeForyou, shapeNotifications } from '../foryou.js'
import { sessionRows, leadSessionId, teamRoster, waysFrom } from './team.js'
import { tracksFrom } from './tracks.js'
import { cleanLabel, refAttrs, jobRef, runRef, trackRef } from './ask.js'
import {
  HUB_PER_PAGE, openingLine, foldItems, inboxBlocks, lastSeenLabel, rowView,
  readSeen, writeSeen, rowDestination, teamDestination, askDetail, rowRef, lineRef,
} from './hub.js'
import { RadarArt } from './RadarArt.jsx'
import { greetingLine, londonMoment, pipeline, mailCard, watchCard, signalTiles, radarTokens, trailVisual } from './dashboard.js'
import { networkSummary } from './networkView.js'
import CSS_HUB from './hub.css'

const TRAIL_PAGE = Math.min(HUB_PER_PAGE, 8)
const openNeeds = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs')) } catch { /* ignore */ } }
const openNotifications = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-notifications')) } catch { /* ignore */ } }
const sendAsk = (detail) => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:ask-hax', { detail })) } catch { /* ignore */ } }

function openLink(link) {
  if (!link || typeof link !== 'object') return
  try {
    if (link.type === 'job' && link.appId) { setCameFrom('hj-hub', 'For you', link.appId); openJob(link.appId); return }
    if (link.type === 'jobs') { setJobTab(link.tab || 'decide'); goPlace('hj-jobs'); return }
    if (link.type === 'needs') { openNeeds(); return }
    if (link.type === 'notifications') { openNotifications(); return }
    if (link.type === 'watch') { openWatch(); return }
    if (link.type === 'network') { openNetwork(link.tab ?? null); return }
    if (link.type === 'desk') { if (link.sessionId) openDeskRun(link.sessionId); else { setDeskTarget(null); goPlace('hj-desk') } return }
    if (link.type === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
    if (link.type === 'you') { if (link.connector) { openConnector(link.connector); return } setYouTab(link.tab || 'model'); goPlace('hj-you'); return }
  } catch (e) { console.warn('haxjobs: could not open the link', e) }
}

function openRowDest(dest) {
  if (!dest || typeof dest !== 'object') return
  try {
    if (dest.type === 'job' && dest.appId) { setCameFrom('hj-hub', 'For you', dest.appId); openJob(dest.appId); return }
    if (dest.type === 'jobs') { setJobTab(dest.tab || 'decide'); goPlace('hj-jobs'); return }
    if (dest.type === 'network') { openNetwork(dest.tab ?? null); return }
    if (dest.type === 'watch') { openWatch(); return }
    if (dest.type === 'desk') { if (dest.sessionId) openDeskRun(dest.sessionId); else { setDeskTarget(null); goPlace('hj-desk') } return }
    if (dest.type === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
  } catch (e) { console.warn('haxjobs: could not open the row', e) }
}

function linkProps(link, label) {
  if (!link) return {}
  if (link.type === 'job') return refAttrs(jobRef(link.appId), label)
  return refAttrs(lineRef(label || 'link'), label)
}

function Ring({ share = 0, tone = 'blue', size = 52 }) {
  const r = 20
  const c = 2 * Math.PI * r
  const clamped = Math.max(0, Math.min(1, Number(share) || 0))
  return (
    <svg className={`hub-ring tone-${tone}`} width={size} height={size} viewBox="0 0 52 52" aria-hidden="true">
      <circle cx="26" cy="26" r={r} className="hub-ring-track" />
      <circle cx="26" cy="26" r={r} className="hub-ring-fill" strokeDasharray={c} strokeDashoffset={c * (1 - clamped)} />
    </svg>
  )
}

function Donut({ segments = [], total = 0 }) {
  const r = 34
  const c = 2 * Math.PI * r
  const sum = segments.reduce((n, s) => n + (Number(s.value) || 0), 0)
  let offset = 0
  return (
    <div className="hub-donut">
      <svg width="112" height="112" viewBox="0 0 96 96" aria-hidden="true">
        <circle cx="48" cy="48" r={r} className="hub-donut-track" />
        {sum > 0 ? segments.map((s) => {
          const len = (Number(s.value) / sum) * c
          const at = offset
          offset += len
          return <circle key={s.key} cx="48" cy="48" r={r} className={`hub-donut-seg tone-${s.tone}`} strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-at} />
        }) : null}
      </svg>
      <div className="hub-donut-centre"><b>{total}</b><span>read</span></div>
    </div>
  )
}

export function HubPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession, runStop }) {
  const state = useV3()
  const data = state.data
  const errors = state.errors || {}
  const [seen, setSeen] = useState({ ready: false, at: 0 })
  const [limit, setLimit] = useState(TRAIL_PAGE)
  // Plan 039: the recorded recruiter leads and their case readiness, read on their own so For you carries the card.
  const [leads, setLeads] = useState(null)
  const [leadsError, setLeadsError] = useState(null)
  const [leadBusyId, setLeadBusyId] = useState(null)
  const [leadNote, setLeadNote] = useState(null)
  const [leadError, setLeadError] = useState(null)
  const [leadTasks, setLeadTasks] = useState({})
  // A folded row ("3 employers said no" or "8 employers said no") opens in place: each thing opens on its own.
  const [openRows, setOpenRows] = useState(() => new Set())
  const toggleRow = (id) => setOpenRows((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const personId = state.person?.id || 'person'

  useEffect(() => { loadV3().catch(() => {}) }, [])

  const refreshLeads = useCallback(async () => {
    try {
      const read = await loadLeads()
      setLeads(leadRows(read))
      setLeadsError(null)
    } catch (e) {
      setLeadsError(String(e?.message ?? e) || 'Could not read the recruiter leads.')
    }
  }, [])
  useEffect(() => { refreshLeads() }, [refreshLeads])

  useEffect(() => {
    const refresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      refreshLeads()
      reloadV3(['hub', 'foryou', 'watch', 'jobs', 'wayin', 'events', 'mail', 'mailActivity', 'tracks', 'holds']).catch(() => {})
    }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 30000)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [refreshLeads])

  // Read the last visit on arrival; write the new time only when leaving the page or hiding the tab, so a reload
  // keeps the dots for what was new when the person arrived.
  useEffect(() => {
    if (!state.loaded) return undefined
    setSeen({ ready: true, at: readSeen(personId) })
    let shownAt = Date.now()
    const leave = () => { try { if (Date.now() - shownAt >= 5000) writeSeen(personId, Date.now()) } catch { /* ignore */ } }
    const onVisibility = () => {
      if (typeof document === 'undefined') return
      if (document.hidden) leave()
      else shownAt = Date.now()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    return () => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      leave()
    }
  }, [state.loaded, personId])

  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const tr = useMemo(() => tracksFrom(data.tracks), [data.tracks])
  const sessionList = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds, tracks: tr.tracks }),
    [list, workspaces, statuses, workspace, stoppedIds, tr.tracks])
  const leadId = useMemo(() => leadSessionId(sessionList.filter((r) => !String(r.id).startsWith('haxjobs-')), homeSession.chosen()), [sessionList])
  const ways = useMemo(() => waysFrom(data.wayin), [data.wayin])
  const roster = useMemo(() => teamRoster({ rows: sessionList, tracks: tr.forRoster, leadId, ways }), [sessionList, tr.forRoster, leadId, ways])
  const haxRuns = useMemo(() => sessionList
    .filter((r) => r.worker?.kind === 'hax' && r.id !== leadId && (r.state === 'running' || r.state === 'waiting'))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)), [sessionList, leadId])
  const leadBusy = sessionList.some((r) => r.id === leadId && (r.state === 'running' || r.state === 'waiting'))

  // Plan 039: recruiter leads sit in the job ledger; a held lead leaves the card and comes back with Undo.
  const heldLeadIds = useMemo(() => {
    const list = Array.isArray(data.holds) ? data.holds : Array.isArray(data.holds?.holds) ? data.holds.holds : []
    return new Set(list.map((h) => h && h.id).filter(Boolean))
  }, [data.holds])
  const visibleLeads = useMemo(() => (leads ?? []).filter((l) => !heldLeadIds.has(l.appId)), [leads, heldLeadIds])
  const LEAD_RELOAD = ['hub', 'foryou', 'today', 'jobs', 'jobsNew', 'wayin', 'holds', 'tracks']

  const leadTaskOf = (appId) => {
    const task = leadTasks[appId]
    if (!task) return null
    const row = task.sessionId ? sessionList.find((r) => r.id === task.sessionId) : null
    const live = !row || row.state === 'running' || row.state === 'waiting'
    return live ? { ...task, state: row?.state || 'running' } : null
  }

  const openLead = (lead) => {
    setCameFrom('hj-hub', 'For you', lead.appId)
    openJob(lead.appId)
  }

  const getLeadReady = async (lead) => {
    if (leadBusyId) return
    setLeadBusyId(`${lead.appId}:ready`); setLeadError(null)
    try {
      const out = await op({ op: 'lead_ready', app_id: lead.appId })
      const sid = out?.sessionId || null
      if (sid) {
        markJobTask(lead.appId, { sessionId: sid, label: 'Getting the lead ready', at: Date.now() })
        setLeadTasks((prev) => ({ ...prev, [lead.appId]: { sessionId: sid, at: Date.now() } }))
      }
      setLeadNote(sid
        ? { appId: lead.appId, sessionId: sid, text: `Hax is getting ${lead.company} ready. Watch it in Under the desk.` }
        : { appId: lead.appId, sessionId: null, text: `Hax is getting ${lead.company} ready.` })
      showUndo({
        text: 'Getting the lead ready.',
        undo: async () => {
          if (sid && typeof runStop === 'function') { try { await runStop(sid) } catch (e) { console.warn('haxjobs: could not stop the lead task', e) } }
          markJobTask(lead.appId, null)
          setLeadTasks((prev) => { const next = { ...prev }; delete next[lead.appId]; return next })
          setLeadNote(null)
          await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
        },
      })
      await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
    } catch (e) {
      setLeadError({ appId: lead.appId, text: 'That did not finish. Try again when you can.' })
      console.warn('haxjobs: could not start the lead workflow', e)
    } finally { setLeadBusyId(null) }
  }

  const putLeadAside = async (lead) => {
    if (leadBusyId) return
    setLeadBusyId(`${lead.appId}:aside`); setLeadError(null)
    try {
      await op({ op: 'job_aside', app_id: lead.appId, reason: 'Not this one (the owner, from For you)' })
      setLeadNote(null)
      showUndo({
        text: 'Put aside.',
        undo: async () => {
          await op({ op: 'job_restore', app_id: lead.appId })
          await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
        },
      })
      await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
    } catch (e) {
      setLeadError({ appId: lead.appId, text: 'That did not finish. Try again when you can.' })
      console.warn('haxjobs: could not put the lead aside', e)
    } finally { setLeadBusyId(null) }
  }

  const leadCard = (lead) => {
    const busy = Boolean(leadBusyId && String(leadBusyId).startsWith(`${lead.appId}:`))
    const starting = leadBusyId === `${lead.appId}:ready`
    const asideBusy = leadBusyId === `${lead.appId}:aside`
    const task = leadTaskOf(lead.appId)
    const note = leadNote && leadNote.appId === lead.appId ? leadNote : null
    const err = leadError && leadError.appId === lead.appId ? leadError.text : ''
    const disabled = busy || Boolean(task)
    const title = lead.role ? `${lead.role} at ${lead.company}` : lead.company
    const fromLine = [lead.sender ? `From ${lead.sender}` : '', lead.organisation && lead.organisation !== lead.company ? lead.organisation : ''].filter(Boolean).join(' · ')
    const readinessLabel = lead.readinessWord
      ? `Case readiness: ${lead.readinessWord}${lead.reasons.length ? `. ${lead.reasons.slice(0, 2).join('; ')}` : ''}`
      : 'Case readiness not recorded'
    return (
      <article key={lead.appId} className="hub-lead" aria-label={`Recruiter lead: ${title}`}>
        <div className="hub-lead-head">
          <span className="hub-lead-ic" aria-hidden="true"><Icon name={lead.channelIcon} size={16} /></span>
          <div className="hub-lead-main">
            <h3 className="hub-lead-company">{lead.company}</h3>
            {lead.role ? <p className="hub-lead-role">{lead.role}</p> : null}
          </div>
          <div className="hub-lead-chips">
            {lead.channelWord ? <span className="hub-chip tone-muted">{lead.channelWord}</span> : null}
            {lead.readinessWord ? <span className={`hub-ready tone-${lead.readinessTone}`} aria-label={readinessLabel} title={lead.reasons.length ? lead.reasons.slice(0, 2).join('; ') : undefined}>{lead.readinessWord}</span> : null}
          </div>
        </div>
        {(fromLine || lead.receivedWhen || lead.messageRef) ? (
          <p className="hub-lead-from">
            {fromLine ? <span>{fromLine}</span> : null}
            {lead.receivedWhen ? <time dateTime={lead.receivedAt}>{lead.receivedWhen}</time> : null}
            {lead.messageRef ? <span className="hub-lead-ref">{lead.messageRef}</span> : null}
          </p>
        ) : null}
        {lead.jobStateWord && !['routed', 'unassigned'].includes(lead.jobState) ? <p className="hub-lead-state">Job: {lead.jobStateWord}</p> : null}
        {task ? <p className="hub-lead-state"><span className="hub-spin" aria-hidden="true" /> Hax is getting the lead ready.</p> : null}
        {note ? (
          <p className="hub-lead-note" role="status">
            {note.sessionId
              ? <>{note.text.split('Watch it in Under the desk')[0]}<button type="button" className="link" onClick={() => openDeskRun(note.sessionId)}>Watch it in Under the desk</button>.</>
              : note.text}
          </p>
        ) : null}
        {err ? <p className="hub-read-error" role="alert">{err}</p> : null}
        <div className="hub-lead-acts">
          <button type="button" className="btn primary small" disabled={disabled} onClick={() => getLeadReady(lead)} aria-label={`Get ${title} ready`}>
            {starting ? 'Starting…' : task ? 'Hax is on it' : 'Get it ready'}
          </button>
          <button type="button" className="btn small ghost" onClick={() => openLead(lead)} aria-label={`Open ${title}`}>Open</button>
          <button type="button" className="btn small quiet" disabled={disabled} onClick={() => putLeadAside(lead)} aria-label={`Put ${title} aside`}>
            {asideBusy ? 'Putting aside…' : 'Put aside'}
          </button>
        </div>
      </article>
    )
  }

  const openTeamRow = (row) => {
    const dest = teamDestination(row, { leadId, haxRuns, leadBusy })
    if (dest.type === 'deskwork') { openDeskWork(dest.trackId); return }
    if (dest.type === 'desk') {
      if (dest.sessionId) {
        if (typeof openSession === 'function') { try { openSession(dest.sessionId) } catch { /* the desk still opens */ } }
        setDeskTarget(dest.sessionId)
      } else setDeskTarget(null)
      goPlace('hj-desk')
      return
    }
    setDeskTarget(null)
    goPlace('hj-hax')
  }

  const now = Date.now()
  const lastSeenAt = seen.ready ? seen.at : (state.loaded ? readSeen(personId) : 0)
  const opening = openingLine({
    hub: data.hub, errors, loaded: state.loaded, foryou: null, watch: data.watch,
    lastSeen: lastSeenAt, now,
  })
  const heroSentences = opening.sentences.slice(0, 2)
  const rows = useMemo(() => foldItems(data.hub?.items ?? []), [data.hub])
  const inbox = inboxBlocks(rows, { lastSeen: lastSeenAt, now, limit })
  const shapedForyou = useMemo(() => shapeForyou(data.foryou), [data.foryou])
  const shapedNotif = useMemo(() => shapeNotifications(data.foryou), [data.foryou])
  const needsCount = shapedForyou.needsActive.length
  const urgent = shapedForyou.counts.urgent || 0
  const notifUnread = shapedNotif.notificationCounts.unread || 0
  const greet = greetingLine(now, state.person?.first || '')
  const pipe = pipeline(data.jobs)
  const mail = mailCard(data.mail, data.mailActivity)
  const watch = watchCard(data.watch, now)
  const contacts = Array.isArray(data.people?.contacts) ? data.people.contacts.length : 0
  const today = londonMoment(now).dateKey
  const network = useMemo(() => networkSummary({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, holds: data.holds, today }), [data.people, data.roles, data.agencies, data.events, data.wayin, data.holds, today])
  const signals = signalTiles({ jobs: data.jobs, network: network.counts, wayin: data.wayin, events: data.events, mail: data.mail, watch: data.watch, contacts, now })
  const tokens = radarTokens({ hubItems: data.hub?.items ?? [], foryou: data.foryou, notifUnread, mail: data.mail, activity: data.mailActivity, watch: data.watch, contacts })

  const agentWord = (row) => {
    if (row.state === 'working') return 'Working'
    if (row.state === 'waiting') return 'Waiting on you'
    if (row.state === 'listening') return 'Listening'
    return row.stateText || 'Quiet'
  }
  const agentDoing = (row) => {
    const extra = String(row.doing ?? '').trim()
    if (!extra || (row.state === 'waiting' && /^waiting/i.test(extra))) return ''
    return extra
  }

  const askTeam = (event, row) => {
    event.preventDefault()
    event.stopPropagation()
    const isHax = row.kind === 'hax'
    const ref = isHax ? (row.sessionId ? runRef(row.sessionId) : lineRef('team-hax')) : trackRef(row.id)
    const label = isHax ? 'Track team · Hax, lead' : `Track team · Track: ${cleanLabel(row.tag || row.name || row.id, 90)}`
    const quote = `${row.name}: ${row.stateText || ''}${row.doing ? ` · ${row.doing}` : ''}`
    sendAsk({ refs: [{ ref, label }], label, quote, stay: true })
  }

  const askInbox = (event, row, view) => {
    event.preventDefault()
    event.stopPropagation()
    sendAsk(askDetail(row, view))
  }

  const agentCard = (row) => {
    const isHax = row.kind === 'hax'
    const refProps = isHax
      ? refAttrs(row.sessionId ? runRef(row.sessionId) : lineRef('team-hax'), 'Track team · Hax, lead')
      : refAttrs(trackRef(row.id), `Track team · Track: ${cleanLabel(row.tag || row.name || row.id, 90)}`)
    const stateWord = agentWord(row)
    const doing = agentDoing(row)
    const aria = isHax
      ? `${row.name}: ${row.doing} (${stateWord}). ${!leadBusy && haxRuns.length ? 'Open Under the desk.' : !leadBusy && row.state === 'listening' && row.work?.length ? 'Open the jobs that need people.' : 'Open Hax.'}`
      : `${row.name}: ${row.doing} (${stateWord}). Open Under the desk.`
    return (
      <div key={row.key} className={`hub-agent is-${row.state}${isHax ? ' is-hax' : ''}`}>
        <button type="button" className="hub-agent-main" onClick={() => openTeamRow(row)} aria-label={aria} {...refProps}>
          <span className="hub-agent-top">
            <span className="hub-agent-ic" aria-hidden="true">{isHax ? <Mark size={24} /> : <Icon name={row.icon} size={17} />}</span>
            <span className="hub-agent-state"><span className={`sdot is-${row.state === 'working' ? 'working' : row.state === 'waiting' ? 'waiting' : row.state === 'listening' ? 'listening' : 'quiet'}`} aria-hidden="true" />{stateWord}</span>
          </span>
          <span className="hub-agent-name">{row.name}</span>
          <span className="hub-agent-doing">{doing || (row.state === 'working' ? 'On it' : 'Nothing running now')}</span>
        </button>
        <button type="button" className="hub-ask" data-hj-ask-ignore="true" onClick={(e) => askTeam(e, row)} onKeyDown={(e) => e.stopPropagation()} aria-label={`Ask Hax about ${row.name}`}>Ask Hax</button>
      </div>
    )
  }

  const trailCard = (block) => {
    const row = block.row
    const view = block.view
    const vis = trailVisual(row.kind)
    const dest = rowDestination(row)
    const folded = (Number(row.count) || 1) > 1
    const open = folded && openRows.has(row.id)
    const parts = open ? foldItems(row.items, { windowMs: -1 }) : []
    const fresh = Boolean(block.fresh && lastSeenAt > 0)
    return (
      <article key={row.id} className={`trail-card${fresh ? ' is-fresh' : ''}${open ? ' is-open' : ''}`} {...refAttrs(rowRef(row), `For you · ${view.title || 'Inbox'}`)}>
        <button type="button" className="trail-main" onClick={() => (folded ? toggleRow(row.id) : openRowDest(dest))}
          aria-expanded={folded ? open : undefined}
          aria-label={`${view.title}${view.detail ? `. ${view.detail}` : ''}. ${view.actor}. ${view.time}. ${folded ? (open ? 'Fold it.' : 'Show each.') : 'Open it.'}`}>
          <span className={`trail-ic tone-${vis.tone}`} aria-hidden="true"><Icon name={vis.icon} size={15} /></span>
          <span className="trail-copy">
            <b className="trail-title">{view.title}</b>
            {view.detail ? <span className="trail-detail">{view.detail}</span> : null}
            <span className="trail-foot">
              {view.actor ? <span>{view.actor}</span> : null}
              <time>{view.time}</time>
              {fresh ? <span className="trail-new">New</span> : null}
            </span>
          </span>
          <span className="trail-chev" aria-hidden="true"><Icon name={open ? 'chev' : 'chevR'} size={15} /></span>
        </button>
        <button type="button" className="hub-ask trail-ask" data-hj-ask-ignore="true" onClick={(e) => askInbox(e, row, view)} onKeyDown={(e) => e.stopPropagation()} aria-label={`Ask Hax about ${view.title}`}>Ask Hax</button>
        {open ? (
          <ul className="trail-parts">
            {parts.map((part) => {
              const pv = rowView(part)
              return (
                <li key={part.id} {...refAttrs(rowRef(part), `For you · ${pv.title}`)}>
                  <button type="button" onClick={() => openRowDest(rowDestination(part))} aria-label={`${pv.title}. ${pv.detail}. Open it.`}>
                    <span><b>{pv.title}</b>{pv.detail ? <em>{pv.detail}</em> : null}</span>
                    <Icon name="chevR" size={13} />
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </article>
    )
  }

  const hubError = Boolean(errors.hub)
  const teamEmpty = roster.tracks.length === 0
  const leadWord = agentWord(roster.hax)

  return (
    <V3Frame title="For you" place="hub" pageClass="hub-page">
      <style>{CSS_HUB}</style>
      <section className="hub-hero" aria-label="For you">
        <div className="hub-hero-wash" aria-hidden="true" />
        <div className="hub-hero-copy">
          <div className="hub-kicker"><span className="hub-kicker-dot" aria-hidden="true" />{greet.day}</div>
          <h1 className="hub-hello">{greet.greeting}</h1>
          <p className="hub-hero-line" {...refAttrs(lineRef('opening'), "For you · Hax's opening line")}>
            {heroSentences.map((sentence, i) => (
              <React.Fragment key={i}>
                {i ? ' ' : null}
                {sentence.map((s, j) => (s.link
                  ? <a key={j} href="#" className="hub-link" onClick={(e) => { e.preventDefault(); openLink(s.link) }} {...linkProps(s.link, `For you · ${s.text}`)}>{s.text}</a>
                  : <span key={j}>{s.text}</span>))}
              </React.Fragment>
            ))}
          </p>
          <div className="hub-hero-acts">
            <button type="button" className="btn primary hub-cta" onClick={() => { setDeskTarget(null); goPlace('hj-hax') }}><Mark size={16} /> Talk to Hax</button>
            {needsCount > 0 ? (
              <button type="button" className="btn ghost hub-cta hub-cta-needs" onClick={openNeeds}>
                <span className="hub-dot-red" aria-hidden="true" />Open Needs you
              </button>
            ) : (
              <button type="button" className="btn ghost hub-cta" onClick={openNotifications}>
                <Icon name="bell" size={14} /> Notifications{notifUnread ? ` · ${notifUnread} new` : ''}
              </button>
            )}
          </div>
          {errors.foryou ? <p className="hub-read-error" role="alert">Could not read what needs you.</p> : null}
        </div>
        <RadarArt tokens={tokens} needsCount={needsCount} urgent={urgent} onOpen={openLink} onNeeds={openNeeds} onNotifications={openNotifications} />
      </section>

      {(visibleLeads.length || leadsError) ? (
        <section className="hub-sec hub-leads" aria-label="Recruiter leads">
          <div className="hub-sec-head">
            <div>
              <div className="hub-eyebrow">Recruiter leads</div>
              <h2>Leads to get ready</h2>
            </div>
            {visibleLeads.length ? <span className="hub-sec-note">{visibleLeads.length} {visibleLeads.length === 1 ? 'lead' : 'leads'}</span> : null}
          </div>
          {leadsError ? <p className="hub-read-error" role="alert">Could not read the recruiter leads.</p> : null}
          {visibleLeads.length ? <div className="hub-lead-list">{visibleLeads.map(leadCard)}</div> : null}
        </section>
      ) : null}

      <section className="hub-sec hub-pipe" aria-label="Your search">
        <div className="hub-sec-head">
          <div>
            <div className="hub-eyebrow">Your search</div>
            <h2>Where it stands</h2>
          </div>
          <div className="hub-pipe-extra">
            <button type="button" className="link quiet" onClick={() => openLink({ type: 'jobs', tab: 'later' })}>Later <b>{pipe.later}</b></button>
            <span aria-hidden="true">·</span>
            <button type="button" className="link quiet" onClick={() => openLink({ type: 'jobs', tab: 'aside' })}>Put aside <b>{pipe.aside}</b></button>
          </div>
        </div>
        {errors.jobs ? <p className="hub-read-error" role="alert">Could not read the pipeline.</p> : null}
        <div className="hub-pipeline">
          {pipe.tiles.map((tile) => (
            <button key={tile.id} type="button" className={`hub-stat tone-${tile.tone}`} onClick={() => openLink(tile.link)}
              aria-label={`${tile.label}: ${tile.value}. ${tile.sub}. Open ${tile.label} in Jobs.`}
              {...refAttrs(lineRef(`pipe-${tile.id}`), `For you · ${tile.label}`)}>
              <span className="hub-stat-top"><span className="hub-stat-ic" aria-hidden="true"><Icon name={tile.icon} size={15} /></span><span className="hub-stat-label">{tile.label}</span></span>
              <span className="hub-stat-mid"><span className="hub-stat-num">{tile.value}</span><Ring share={tile.share} tone={tile.tone} /></span>
              <span className="hub-stat-sub">{tile.sub}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="hub-sec" aria-label="Running now">
        <div className="hub-sec-head">
          <div>
            <div className="hub-eyebrow">Running now</div>
            <h2>The team at work</h2>
          </div>
          <span className="hub-sec-note"><span className={`sdot is-${roster.hax.state === 'working' ? 'working' : roster.hax.state === 'waiting' ? 'waiting' : 'listening'}`} aria-hidden="true" />{leadWord === 'Listening' ? 'Hax is listening' : leadWord === 'Working' ? 'Hax is working' : leadWord === 'Waiting on you' ? 'Hax is waiting on you' : 'Hax is here'}</span>
        </div>
        <div className="hub-agents">
          {agentCard(roster.hax)}
          {roster.tracks.map(agentCard)}
        </div>
        {teamEmpty ? <p className="hub-empty">No track agents yet. Each track you agree gets its agent; Hax holds the work until then.</p> : null}
      </section>

      <section className="hub-duo" aria-label="Mail and the watch">
        <article className="hub-card hub-mail">
          <div className="hub-card-head">
            <span className="hub-card-ic" aria-hidden="true"><Icon name="mail" size={16} /></span>
            <h3>Mail</h3>
            <span className={`hub-chip tone-${mail.connected ? 'ok' : mail.needsReconnect ? 'warn' : 'muted'}`}>{mail.status}</span>
            <button type="button" className="link hub-card-link" onClick={() => openLink(mail.link)}>{mail.connected ? 'Open Gmail' : mail.gmailReady ? 'Connect Gmail' : 'Set up Gmail'} <Icon name="arrow" size={12} /></button>
          </div>
          {mail.read > 0 ? (
            <div className="hub-mail-main">
              <Donut segments={mail.segments} total={mail.read} />
              <dl className="hub-mail-stats">
                <div><dt>Read</dt><dd>{mail.read}</dd></div>
                <div><dt>Tied to jobs</dt><dd>{mail.tied}</dd></div>
                <div><dt>To sort</dt><dd>{mail.unsorted}</dd></div>
              </dl>
            </div>
          ) : (
            <p className="hub-card-empty">{mail.connected ? 'Connected. No mail read yet; the watch reads it on its next look.' : mail.gmailReady ? 'Connect Gmail and Hax will read replies, interview invites and job alerts.' : 'Google sign-in is not set up on this computer yet.'}</p>
          )}
          <div className="hub-card-foot">
            <span>{mail.connected && mail.lastRead ? `Last read ${mail.lastRead}` : mail.connected ? 'Connected, nothing read yet' : 'Never read yet'}</span>
            {mail.read > 0 ? <span className="hub-legend"><i className="tone-blue" aria-hidden="true" />{mail.tied} tied <i className="tone-amber" aria-hidden="true" />{mail.unsorted} to sort <i className="tone-muted" aria-hidden="true" />{mail.bulk} bulk</span> : null}
          </div>
        </article>
        <article className="hub-card hub-watch">
          <div className="hub-card-head">
            <span className="hub-card-ic" aria-hidden="true"><Icon name="eye" size={16} /></span>
            <h3>The watch</h3>
            <span className={`hub-chip tone-${watch.nextWhen ? 'ok' : 'muted'}`}>{watch.nextWhen ? `Next ${watch.nextWhen}` : 'No next look'}</span>
            <button type="button" className="link hub-card-link" onClick={openWatch}>Look now <Icon name="arrow" size={12} /></button>
          </div>
          <div className="hub-watch-main">
            <div className="hub-watch-big"><b>{watch.nextWhen || 'None'}</b><span>next look at the boards</span></div>
            <dl className="hub-watch-stats">
              <div><dt>Last look</dt><dd>{watch.lastWhen || 'Not yet'}</dd></div>
              <div><dt>Boards read</dt><dd>{watch.boards}</dd></div>
              <div><dt>New then</dt><dd>{watch.found}</dd></div>
            </dl>
          </div>
          <div className="hub-card-foot"><span>{watch.configured ? 'Watching your employer boards and careers sites.' : 'Not configured yet.'}</span><span>{watch.found ? `${watch.found} new role${watch.found === 1 ? '' : 's'} last look` : 'Nothing new last look'}</span></div>
        </article>
      </section>

      <section className="hub-sec hub-trail-sec" aria-label="Since you last looked">
        <div className="hub-sec-head">
          <div>
            <div className="hub-eyebrow">Since you last looked</div>
            <h2>What changed</h2>
          </div>
          <div className="hub-trail-tools">
            <span className="hub-sec-note">{state.loaded ? lastSeenLabel(lastSeenAt, now) : ''}</span>
            <button type="button" className="link quiet" onClick={openNotifications}>All activity <Icon name="arrow" size={12} /></button>
          </div>
        </div>
        {hubError ? <p className="hub-read-error" role="alert">Could not read what changed.</p> : null}
        {!hubError && !state.loaded && !data.hub ? <p className="hub-empty">Reading what changed…</p> : null}
        {!hubError && state.loaded && !rows.length ? <p className="hub-empty">Nothing recorded in the last two weeks.</p> : null}
        {!hubError ? (
          <div className="hub-trail">
            {inbox.blocks.map((block, i) => {
              if (block.type === 'day') return <div className="hub-trail-day" key={`day-${i}-${block.label}`}><span>{block.label}</span></div>
              if (block.type === 'divider') return <div className="hub-trail-divider" key={`div-${i}`}><span>{block.label}</span></div>
              return trailCard(block)
            })}
          </div>
        ) : null}
        {!hubError && inbox.hasMore ? (
          <button type="button" className="btn small ghost hub-more" onClick={() => setLimit((n) => n + TRAIL_PAGE)}>Show earlier</button>
        ) : null}
      </section>

      <section className="hub-sec hub-signals-sec" aria-label="Where things stand">
        <div className="hub-sec-head">
          <div>
            <div className="hub-eyebrow">Where things stand</div>
            <h2>At a glance</h2>
          </div>
        </div>
        <div className="hub-signals">
          {signals.map((tile) => (
            <button key={tile.key} type="button" className={`hub-signal tone-${tile.tone}`} onClick={() => openLink(tile.link)}
              aria-label={`${tile.label}: ${tile.value}. ${tile.sub}. Open.`} {...refAttrs(lineRef(`signal-${tile.key}`), `For you · ${tile.label}`)}>
              <span className="hub-signal-top"><span className="hub-signal-ic" aria-hidden="true"><Icon name={tile.icon} size={15} /></span><span className="hub-signal-label">{tile.label}</span><Icon name="chevR" size={13} /></span>
              <b className="hub-signal-value">{tile.value}</b>
              <span className="hub-signal-sub">{tile.sub}</span>
            </button>
          ))}
        </div>
      </section>
    </V3Frame>
  )
}

export default HubPage
