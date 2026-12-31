// Plan 059: For you, a living brief. The live Hax card is the billboard: it types the date, carries the brief and
// moves through what needs the owner (stays on one, says so when none). The sections below exist only when the reads
// behind them have something to show, and their order comes from what is current. Every number and row comes from
// the existing reads; every action opens the real place or runs the existing safe operation.
import { plainWords } from './plain.js'
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob, setJobTab, openWatch, openDeskRun, setDeskTarget, openNetwork, setCameFrom, openConnector, setYouTab, markJobTask } from './store.js'
import { homeSession } from '../store.js'
import { loadJobs, loadLeads, op } from '../live.js'
import { decisions } from './jobs-view.js'
import { showUndo } from './undo.js'
import { leadRows } from './caseView.js'
import { needsWaitingCount } from '../places.js'
import { sessionRows, leadSessionId, teamRoster, waysFrom } from './team.js'
import { tracksFrom } from './tracks.js'
import { cleanLabel, refAttrs, jobRef } from './ask.js'
import {
  HUB_PER_PAGE, foldItems, inboxBlocks, searchNews, rowView, rowDestination, rowRef, lineRef,
  readSeen, writeSeen,
} from './hub.js'
import { Orbit } from './Orbit.jsx'
import { orbitOf } from './orbit.js'
import { momentOf, pipeline, mailCard, watchCard, trailVisual, heroGreeting, comingUp, followUps, weekMovement } from './dashboard.js'
import { networkSummary, dueWords } from './networkView.js'
import CSS_HUB from './hub.css'
import { openPlan } from '../plan.js'
import { calledName, whoHas } from '../agent-chats.js'
import { Bot, Who, whoRow } from '../Bot.jsx'
import { briefOpening, briefDecisions, briefSections } from './brief.js'

const TRAIL_PAGE = Math.max(HUB_PER_PAGE, 12)
const openNeeds = (id) => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs', { detail: id ? { id } : {} })) } catch { /* ignore */ } }
const openNotifications = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-notifications')) } catch { /* ignore */ } }
const sendAsk = (detail) => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:ask-hax', { detail })) } catch { /* ignore */ } }

function openLink(link) {
  if (!link || typeof link !== 'object') return
  try {
    if (link.type === 'job' && link.appId) { setCameFrom('hj-hub', 'For you', link.appId); openJob(link.appId); return }
    if (link.type === 'jobs') { setJobTab(link.tab || 'decide'); goPlace('hj-jobs'); return }
    if (link.type === 'needs') { openNeeds(link.id); return }
    if (link.type === 'notifications') { openNotifications(); return }
    if (link.type === 'watch') { openWatch(); return }
    if (link.type === 'plan') { setDeskTarget(null); openPlan(link.id); goPlace('hj-hax'); return }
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

/** Plan 043: the first Hax conversation is visible from For you, with no fake progress and no empty dashboard. */
function ElicitationBanner({ elicitation, openHax, openLearning, hasWork = false }) {
  if (!elicitation) return null
  const goal = elicitation.goal?.text || ''
  const open = Array.isArray(elicitation.open) ? elicitation.open.length : 0
  const has = Boolean(goal || open || (elicitation.hypotheses?.length ?? 0) > 0 || elicitation.strategy)
  if (hasWork || elicitation.ready) return null
  return (
    <section className="hub-elicitation" aria-label="Getting to know you">
      <div className="hub-elicitation-copy">
        <h2>{goal ? 'Your goal so far' : 'Start with what you have'}</h2>
        <p>{goal ? `“${goal}”` : 'Hax can read a CV, take a pasted profile or start from one sentence. It learns what matters for your first strategy, then carries on learning as the work goes.'}</p>
        <p className="hub-elicitation-note">{open ? `${open} question${open === 1 ? '' : 's'} open.` : 'No strategy yet.'}</p>
      </div>
      <div className="hub-elicitation-acts">
        <button type="button" className="btn primary hub-elicitation-act" onClick={openHax}><Mark size={16} /> Talk to Hax</button>
        {has ? <button type="button" className="btn ghost hub-elicitation-act" onClick={openLearning}>See what Hax has</button> : null}
      </div>
    </section>
  )
}

function plural(n, one, many) { return `${n} ${n === 1 ? one : many}` }
function initialsOf(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?'
}
function dateStampOf(now) {
  const d = new Date(now)
  const days = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT']
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
  return `${days[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`
}
/** The billboard date: typed once like a quiet terminal, then left with a blinking block cursor. */
function TypedDate({ text, animate = true }) {
  const full = String(text || '')
  const [shown, setShown] = useState(animate ? 0 : full.length)
  useEffect(() => {
    if (!animate) { setShown(full.length); return undefined }
    setShown(0)
    let n = 0
    const timer = setInterval(() => {
      n += 1
      setShown(n)
      if (n >= full.length) clearInterval(timer)
    }, 58)
    return () => clearInterval(timer)
  }, [full, animate])
  return (
    <span className="bb-date" aria-label={full}>
      <span aria-hidden="true">{full.slice(0, Math.min(shown, full.length))}</span>
      <i className={`bb-cursor${shown >= full.length ? ' is-done' : ''}`} aria-hidden="true" />
    </span>
  )
}

export function HubPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession, runStop }) {
  const state = useV3()
  const data = state.data
  const errors = state.errors || {}
  const [seen, setSeen] = useState({ ready: false, at: 0 })
  const limit = TRAIL_PAGE
  const [leads, setLeads] = useState(null)
  const [leadsError, setLeadsError] = useState(null)
  const [leadBusyId, setLeadBusyId] = useState(null)
  const [leadNote, setLeadNote] = useState(null)
  const [leadError, setLeadError] = useState(null)
  const [leadTasks, setLeadTasks] = useState({})
  const [runStopping, setRunStopping] = useState(null)
  const [runError, setRunError] = useState(null)
  const [active, setActive] = useState(0)
  const [paused, setPaused] = useState(false)
  const [calm, setCalm] = useState(() => { try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) } catch { return false } })
  const [showHeldLeads, setShowHeldLeads] = useState(false)
  const personId = state.person?.id || 'person'

  useEffect(() => { loadV3().catch(() => {}) }, [])
  useEffect(() => { reloadV3(['teamDay']).catch(() => {}) }, [])
  useEffect(() => {
    let q = null
    try { q = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') || null } catch { q = null }
    if (!q) return undefined
    const apply = () => setCalm(Boolean(q.matches))
    apply()
    q.addEventListener?.('change', apply)
    return () => q.removeEventListener?.('change', apply)
  }, [])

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
      reloadV3(['hub', 'foryou', 'watch', 'jobs', 'wayin', 'events', 'mail', 'mailActivity', 'tracks', 'holds', 'teamDay']).catch(() => {})
    }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 30000)
    refresh()
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [refreshLeads])

  // Read the last visit on arrival; write the new time only when leaving the page or hiding the tab, so a reload
  // keeps the new markers for what was new when the person arrived.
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
  const sessionsReady = !list || !list.phase || list.phase === 'ready'
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const tr = useMemo(() => tracksFrom(data.tracks), [data.tracks])
  const sessionList = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds, tracks: tr.tracks }),
    [list, workspaces, statuses, workspace, stoppedIds, tr.tracks])
  const leadId = useMemo(() => leadSessionId(sessionList.filter((r) => !/^(?:haxjobs|agent|side)-/.test(String(r.id))), homeSession.chosen()), [sessionList])
  const ways = useMemo(() => waysFrom(data.wayin), [data.wayin])
  const roster = useMemo(() => teamRoster({ rows: sessionList, tracks: tr.forRoster, leadId, ways }), [sessionList, tr.forRoster, leadId, ways])
  const leadBusy = sessionList.some((r) => r.id === leadId && (r.state === 'running' || r.state === 'waiting'))

  const heldLeadIds = useMemo(() => {
    const listHeld = Array.isArray(data.holds) ? data.holds : Array.isArray(data.holds?.holds) ? data.holds.holds : []
    return new Set(listHeld.map((h) => h && h.id).filter(Boolean))
  }, [data.holds])
  const visibleLeads = useMemo(() => (leads ?? []).filter((l) => !heldLeadIds.has(l.appId)), [leads, heldLeadIds])
  const heldLeads = useMemo(() => (leads ?? []).filter((l) => heldLeadIds.has(l.appId)), [leads, heldLeadIds])
  const LEAD_RELOAD = ['hub', 'foryou', 'today', 'jobs', 'jobsNew', 'wayin', 'holds', 'tracks']

  const leadRunOf = (appId) => {
    const task = leadTasks[appId]
    if (!task) return null
    const row = task.sessionId ? sessionList.find((r) => r.id === task.sessionId) : null
    const live = !row || row.state === 'running' || row.state === 'waiting'
    return { ...task, state: row?.state || 'running', stateText: row?.stateText || '', failed: row?.failed === true, live }
  }
  const leadTaskOf = (appId) => {
    const run = leadRunOf(appId)
    return run && run.live ? run : null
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

  // Plan 059: Stop is the real stop on the task's own session, never a local timer or a message.
  const stopLead = async (lead) => {
    const task = leadTaskOf(lead.appId)
    if (!task?.sessionId || typeof runStop !== 'function') return
    setLeadBusyId(`${lead.appId}:stop`); setLeadError(null)
    try {
      await runStop(task.sessionId)
      markJobTask(lead.appId, null)
      setLeadTasks((prev) => { const next = { ...prev }; delete next[lead.appId]; return next })
      setLeadNote(null)
      await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
    } catch (e) {
      setLeadError({ appId: lead.appId, text: 'That did not stop cleanly. Try again when you can.' })
      console.warn('haxjobs: could not stop the lead task', e)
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

  // A held lead comes back through the real restore operation; nothing is restored by changing local state.
  const restoreLead = async (lead) => {
    if (leadBusyId) return
    setLeadBusyId(`${lead.appId}:restore`); setLeadError(null)
    try {
      await op({ op: 'job_restore', app_id: lead.appId })
      await Promise.all([refreshLeads(), reloadV3(LEAD_RELOAD)])
    } catch (e) {
      setLeadError({ appId: lead.appId, text: 'That did not finish. Try again when you can.' })
      console.warn('haxjobs: could not bring the lead back', e)
    } finally { setLeadBusyId(null) }
  }

  const leadRow = (lead) => {
    const busy = Boolean(leadBusyId && String(leadBusyId).startsWith(`${lead.appId}:`))
    const starting = leadBusyId === `${lead.appId}:ready`
    const run = leadRunOf(lead.appId)
    const task = run?.live ? run : null
    const ended = run && !run.live ? run : null
    const note = leadNote && leadNote.appId === lead.appId && task ? leadNote : null
    const err = leadError && leadError.appId === lead.appId ? leadError.text : ''
    const disabled = busy || Boolean(task)
    const title = lead.role ? `${lead.role} at ${lead.company}` : lead.company
    const initials = initialsOf(lead.sender || lead.company || '?')
    return (
      <div key={lead.appId} className={`hub-lead${task ? ' is-working' : ''}`}>
        <span className="hub-lead-avatar" aria-hidden="true">{initials}</span>
        <div className="hub-lead-copy">
          <span className="hub-lead-from">Recruiter lead{lead.sender ? ` from ${lead.sender}` : ''}{lead.receivedWhen ? ` · ${lead.receivedWhen}` : ''}</span>
          <h3 className="hub-lead-title">{lead.company}</h3>
          {lead.role ? <p className="hub-lead-role">{lead.role}</p> : null}
          {lead.ready && !task ? <p className="hub-lead-state">{lead.readinessWord || 'Ready for you to name'}</p> : null}
          {ended?.failed && !lead.ready ? <p className="hub-lead-state is-failed">Hax did not finish getting {lead.company} ready.</p> : null}
          {ended && ended.state === 'stopped' && !ended.failed && !lead.ready ? <p className="hub-lead-state">Hax stopped getting {lead.company} ready.</p> : null}
          {note ? (
            <p className="hub-lead-note" role="status">
              {note.sessionId ? <button type="button" className="link" onClick={() => openDeskRun(note.sessionId)}>Watch Hax get it ready</button> : note.text}
            </p>
          ) : null}
          {err ? <p className="hub-read-error hub-lead-note" role="alert">{err}</p> : null}
        </div>
        <div className="hub-lead-acts">
          <span className="hub-lead-primary">
            {task ? (
              <button type="button" className="hub-stop-button" disabled={busy} onClick={() => stopLead(lead)} aria-label={`Stop getting ${title} ready`}>
                <Icon name="stop" size={12} /> Stop
              </button>
            ) : (
              <button type="button" className="btn primary small" disabled={disabled} onClick={() => getLeadReady(lead)} aria-label={`Get ${title} ready`}>
                {starting ? 'Starting…' : 'Get it ready'}
              </button>
            )}
          </span>
          <div className="hub-lead-links">
            <button type="button" className="link quiet" onClick={() => openLead(lead)} aria-label={`Open ${title}`}>Open</button>
            <button type="button" className="link quiet" disabled={disabled} onClick={() => putLeadAside(lead)} aria-label={`Put ${title} aside`}>Put aside</button>
          </div>
        </div>
      </div>
    )
  }

  const now = Date.now()
  const lastSeenAt = seen.ready ? seen.at : (state.loaded ? readSeen(personId) : 0)
  const { news, looking } = useMemo(() => searchNews(data.hub?.items ?? []), [data.hub])
  const rows = useMemo(() => foldItems(news), [news])
  const inbox = inboxBlocks(rows, { lastSeen: lastSeenAt, now, limit })
  const rowBlocks = inbox.blocks.filter((b) => b.type === 'row')
  const hasLastSeen = lastSeenAt > 0
  const freshAll = hasLastSeen ? rows.filter((r) => (Number(r.atMs) || 0) > lastSeenAt).length : 0
  const moreChanges = inbox.hasMore ? Math.max(1, rows.length - rowBlocks.length) : Math.max(0, rows.length - rowBlocks.length)

  const waiting = needsWaitingCount(data)
  const truthNeeds = Array.isArray(data.foryou?.truth?.needs) ? data.foryou.truth.needs : []
  const readingBrief = !data.foryou || (!data.approvals && !errors.approvals)
  const briefFailed = Boolean(errors.foryou || errors.approvals)
  const opening = briefOpening({ count: waiting.count, reading: readingBrief, failed: briefFailed })

  // The jobs that want an answer, by the Jobs page's own rule and rows.
  const [toAnswer, setToAnswer] = useState(null)
  const [toAnswerError, setToAnswerError] = useState(false)
  useEffect(() => {
    let on = true
    if (data.jobs) {
      setToAnswerError(false)
      Promise.all([loadJobs('new'), loadJobs('ready'), loadJobs('worth')]).then(([a, b, c]) => { if (on) setToAnswer({ new: a?.rows ?? [], ready: b?.rows ?? [], worth: c?.rows ?? [] }) }).catch(() => { if (on) { setToAnswerError(true); setToAnswer({ new: [], ready: [], worth: [] }) } })
    }
    return () => { on = false }
  }, [data.jobs])
  const pipe = pipeline(data.jobs, toAnswer ? decisions(toAnswer, (id) => Boolean(state.jobTasks?.[id])) : null)
  const needsQueue = briefDecisions({
    needs: truthNeeds,
    approvals: Array.isArray(data.approvals?.pending) ? data.approvals.pending : [],
    sends: Array.isArray(data.approvals?.sends) ? data.approvals.sends : [],
    jobs: toAnswer ? [...toAnswer.new, ...toAnswer.ready, ...toAnswer.worth] : [],
  })
  const queueKey = needsQueue.map((s) => `${s.kind}:${s.id || s.title}`).join('|')
  useEffect(() => { setActive(0) }, [queueKey])
  useEffect(() => {
    if (needsQueue.length < 2 || paused || calm) return undefined
    const timer = setInterval(() => setActive((i) => (i + 1) % needsQueue.length), 7000)
    return () => clearInterval(timer)
  }, [needsQueue.length, queueKey, paused, calm])
  const current = needsQueue[Math.min(active, Math.max(0, needsQueue.length - 1))] || null
  const mail = mailCard(data.mail, data.mailActivity)
  const watch = watchCard(data.watch, now)
  const today = momentOf(now).dateKey
  const network = useMemo(() => networkSummary({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, holds: data.holds, today }), [data.people, data.roles, data.agencies, data.events, data.wayin, data.holds, today])
  const orbit = useMemo(() => orbitOf(data.teamDay, { seen: lastSeenAt, now: Date.now() }), [data.teamDay, lastSeenAt])

  const hubError = Boolean(errors.hub)
  const savedAgents = useMemo(() => (Array.isArray(data.team?.agents) ? data.team.agents : [])
    .filter((agent) => agent && agent.state === 'active')
    .map((agent) => ({ key: `agent:${agent.id}`, kind: 'agent', id: agent.id, name: cleanLabel(calledName(agent), 90), tag: cleanLabel(agent.name || '', 60), doing: cleanLabel(agent.purpose || '', 120), state: 'listening', stateText: 'Active', look: agent.look, tone: agent.tone, work: [] })), [data.team])
  const teamRows = savedAgents

  const firstName = state.loaded && state.person?.first && state.person.first !== 'You' ? state.person.first : ''
  const hello = heroGreeting(now, firstName, lastSeenAt)
  const reading = !data.foryou && !errors.foryou
  const strategy = data.elicitation?.strategy || null
  const strategyAt = Date.parse(strategy?.at || '')
  const headlineAt = Date.parse(data.foryou?.headline?.at || '')
  const strategyNew = Boolean(strategy?.id) && Number.isFinite(strategyAt) && (!Number.isFinite(headlineAt) || strategyAt > headlineAt)
  const dateStamp = dateStampOf(now)
  const planAction = strategyNew ? { kind: 'plan', label: 'Review the plan', target: strategy.id } : null
  const summary = opening.state === 'one' || opening.state === 'many' ? `${opening.lead}${opening.tail ? ` ${opening.tail}` : ''}` : ''
  const billboard = readingBrief
    ? { state: 'reading', summary: '', headline: 'Reading your search…', line: '', actions: [] }
    : briefFailed
      ? { state: 'failed', summary: '', headline: 'Your brief could not be read just now.', line: 'Nothing here is being guessed.', actions: [{ kind: 'retry', label: 'Try reading the brief again' }, { kind: 'hax', label: 'Talk to Hax' }] }
      : current
        ? {
          state: 'item', summary, headline: current.title, line: current.lead,
          actions: [
            { kind: 'needs', label: 'Open Needs you', target: current.id || '' },
            current.appId ? { kind: 'job', label: 'Open the job', target: current.appId } : { kind: 'hax', label: 'Talk to Hax' },
          ],
        }
        : {
          state: 'clear', summary: '',
          headline: 'Nothing needs you right now.',
          line: strategyNew ? 'Hax’s first plan is ready when you want to read it.' : 'Here is where your search stands.',
          actions: planAction ? [planAction, { kind: 'hax', label: 'Talk to Hax' }] : [{ kind: 'hax', label: 'Talk to Hax' }],
        }
  const follow = followUps(network.rows)
  const coming = comingUp({ events: data.events, needs: truthNeeds, jobs: toAnswer ? [...toAnswer.ready, ...toAnswer.worth] : [], plan: data.hub?.plan, now })
  const comingFailed = Boolean(errors.events || errors.jobs || errors.foryou || errors.hub || toAnswerError)
  const comingLoading = !comingFailed && (
    (!data.events && !errors.events)
    || (!data.jobs && !errors.jobs)
    || (!data.foryou && !errors.foryou)
    || (!data.hub && !errors.hub)
    || (Boolean(data.jobs) && !toAnswer)
  )
  const comingReady = !comingFailed && !comingLoading
  const stageTab = { new: 'decide', worth: 'decide', ready: 'ready', sent: 'sent', back: 'back', later: 'later', aside: 'aside' }
  const runAction = (a) => {
    if (!a) return
    if (a.kind === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
    if (a.kind === 'plan') { setDeskTarget(null); goPlace('hj-hax'); setTimeout(() => { try { openPlan(a.target || '') } catch { /* ignore */ } }, 300); return }
    if (a.kind === 'needs') { openNeeds(a.target || undefined); return }
    if (a.kind === 'retry') { reloadV3(['foryou', 'approvals', 'hub', 'jobs', 'events', 'mail', 'mailActivity', 'watch', 'people', 'roles', 'agencies', 'wayin', 'holds', 'teamDay', 'tracks']).catch(() => {}); return }
    if (a.kind === 'job' && a.target) { openLink({ type: 'job', appId: a.target }); return }
    if (a.kind === 'jobs') { openLink({ type: 'jobs', tab: stageTab[a.target] || 'decide' }); return }
    if (a.kind === 'need') {
      const need = [...truthNeeds, ...(Array.isArray(data.foryou?.needs) ? data.foryou.needs : [])].find((n) => n && n.id === a.target)
      if (need?.app_id) { openLink({ type: 'job', appId: need.app_id }); return }
      openNeeds(need?.id)
    }
  }
  const openLearning = () => {
    setDeskTarget(null)
    goPlace('hj-hax')
    setTimeout(() => { try { globalThis.dispatchEvent(new CustomEvent('haxjobs:open-learning')) } catch { /* ignore */ } }, 300)
  }
  const talkToHax = () => { setDeskTarget(null); goPlace('hj-hax') }
  const askAboutNow = () => {
    if (!current) return
    const label = `For you · ${current.title}`
    const quote = [current.title, current.lead].filter(Boolean).join('. ')
    sendAsk({ refs: [{ ref: current.appId ? jobRef(current.appId) : lineRef('now-decision'), label }], label, quote, stay: true })
  }
  const stopTask = async (id) => {
    if (!id || typeof runStop !== 'function') return
    setRunStopping(id); setRunError(null)
    try {
      await runStop(id)
      await reloadV3(['foryou', 'hub', 'approvals', 'today', 'jobs', 'jobsNew', 'wayin', 'holds', 'tracks', 'teamDay']).catch(() => {})
    } catch (e) {
      setRunError('That run did not stop cleanly. Try again from Under the desk.')
      console.warn('haxjobs: could not stop the task', e)
    } finally { setRunStopping(null) }
  }

  // A live run is a real session that is running or waiting, not the lead conversation itself or a lead-preparation
  // task. Lead preparation stays under People, so it never carries a second Stop here.
  const leadTaskSessions = useMemo(() => new Set(Object.values(leadTasks).map((t) => t?.sessionId).filter(Boolean)), [leadTasks])
  const liveSessions = useMemo(
    () => sessionList.filter((r) => (r.state === 'running' || r.state === 'waiting') && r.id !== leadId && !leadTaskSessions.has(r.id)),
    [sessionList, leadId, leadTaskSessions],
  )

  const liveKnown = sessionsReady && state.loaded
  const workingLine = liveSessions.length
    ? liveSessions.length === 1 ? `${liveSessions[0].agentName} is working now.` : `${liveSessions.length} runs are working now.`
    : liveKnown ? 'No work is running right now.' : 'Checking what Hax is doing.'
  const statusLine = liveSessions.length
    ? workingLine
    : !liveKnown
      ? 'Checking what Hax is doing.'
      : [mail.connected && mail.lastRead ? `Mail read at ${mail.lastRead}.` : '', watch.nextWhen ? `Next look at the boards ${/^\d/.test(watch.nextWhen) ? `at ${watch.nextWhen}` : `on ${watch.nextWhen.replace(' ', ' at ')}`}.` : ''].filter(Boolean).join(' ') || (data.hub?.plan?.agreed?.length ? 'Hax is following your plan.' : 'Talk to Hax to work out your way to a job.')

  const move = useMemo(() => (data.hub ? weekMovement(data.hub.items ?? [], now) : null), [data.hub, today])
  const laterJobs = data.jobs ? pipe.later : null
  const asideJobs = data.jobs ? pipe.aside : null
  const leadsReady = leads !== null && !leadsError
  const leadHeading = !leadsReady
    ? 'Recruiter leads'
    : visibleLeads.length
      ? `${visibleLeads.length} recruiter ${visibleLeads.length === 1 ? 'lead' : 'leads'}, ${visibleLeads.length === 1 ? 'one clear next step' : 'each with a clear next step'}`
      : 'No recruiter leads are waiting'

  const trailRow = (block) => {
    const row = block.row
    const view = block.view || rowView(row)
    const vis = trailVisual(row.kind)
    const dest = rowDestination(row)
    const has = dest?.type === 'job' ? whoHas(data, dest.appId) : null
    return (
      <button key={row.id} type="button" className={`hub-row${block.fresh ? ' is-fresh' : ''}`} {...whoRow(has)} onClick={() => openRowDest(dest)}
        {...refAttrs(rowRef(row), `For you · ${view.title || 'Inbox'}`)} aria-label={`${view.title}${view.detail ? `. ${view.detail}` : ''}. ${view.time}. Open it.`}>
        <span className={`hub-row-ic tone-${vis.tone}`} aria-hidden="true"><Icon name={vis.icon} size={15} /></span>
        <span className="hub-row-text">
          <b>{plainWords(view.title)}{block.fresh ? <span className="hub-new">New</span> : null}</b>
          {view.detail || has ? <span>{has ? <><Who agent={has} /> </> : null}{plainWords(view.detail)}</span> : null}
        </span>
        <time className="hub-row-time">{/^\d/.test(block.day) ? block.day : block.day ? `${block.day} ${view.time}` : view.time}</time>
      </button>
    )
  }

  const activeIndex = Math.min(active, Math.max(0, needsQueue.length - 1))
  const moreNeeds = current && waiting.count > 1 ? waiting.count - 1 : 0
  const hasLeads = Boolean(leadsError || (leadsReady && (visibleLeads.length > 0 || heldLeads.length > 0)))
  const searchEvidence = Boolean(data.jobs) && (
    pipe.tiles.some((t) => Number(t.value || 0) > 0)
    || Boolean(laterJobs || asideJobs)
    || Boolean(move && (move.byTile.found + move.byTile.answer + move.byTile.sent + move.byTile.replies > 0
      || move.week.sent + move.week.replies + move.week.packed + move.last.sent + move.last.replies + move.last.packed > 0))
  )
  const hasSearch = Boolean(errors.jobs) || searchEvidence
  const hasActivity = Boolean(errors.hub) || Boolean(data.hub && (rows.length > 0 || looking))
  const freshActivity = rows.length > 0 && (freshAll > 0 || !hasLastSeen)
  const sectionIds = briefSections({
    hasDecision: Boolean(current && !briefFailed && !readingBrief),
    liveRuns: liveSessions.length,
    hasLeads,
    hasSearch,
    hasActivity,
    freshActivity,
  })
  const showComing = comingFailed || comingLoading || coming.length > 0
  const showWatch = Boolean(errors.watch || (data.watch && watch.inUse !== false))
  const showMail = Boolean(errors.mail || (data.mail && (mail.connected || mail.needsReconnect)))
  const marginHeading = showComing ? 'Around the next few days' : 'Around your search'

  const nowSection = current && !briefFailed && !readingBrief ? (
    <section className="hub-brief-sec hub-now" aria-labelledby="hub-now-title">
      <div className="hub-sec-rail"><span>Now</span></div>
      <div className="hub-sec-body">
        <div key={`${current.kind}:${current.id || current.title}`} className="hub-now-swap">
          <p className="hub-eyebrow">Your next useful step</p>
          <h2 id="hub-now-title" className="hub-now-title">{current.title}</h2>
          {current.lead ? <p className="hub-now-lead">{current.lead}</p> : null}
          {current.facts.length ? (
            <dl className="hub-facts">
              {current.facts.map((f) => <div key={f.label}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
            </dl>
          ) : null}
          <div className="hub-now-acts">
            <button type="button" className="btn primary hub-now-primary" onClick={() => openNeeds(current.id || undefined)}>Open Needs you <Icon name="arrow" size={15} /></button>
            {current.appId ? <button type="button" className="btn ghost" onClick={() => openLink({ type: 'job', appId: current.appId })}>Open the job</button> : null}
            <button type="button" className="link quiet" onClick={askAboutNow}>Ask Hax about this</button>
          </div>
          <p className="hub-safe-line"><Icon name="shield" size={15} />Nothing is sent, submitted or approved from For you. The decision is yours.</p>
          {moreNeeds ? <p className="hub-more-needs"><button type="button" className="link quiet" onClick={() => openNeeds()}>{plural(moreNeeds, 'more decision is', 'more decisions are')} waiting in Needs you</button></p> : null}
        </div>
      </div>
    </section>
  ) : null

  const nextSection = liveSessions.length ? (
    <section className="hub-brief-sec hub-next" aria-labelledby="hub-next-title">
      <div className="hub-sec-rail"><span>Next</span></div>
      <div className="hub-sec-body">
        <p className="hub-eyebrow">What Hax is doing</p>
        <h2 id="hub-next-title" className="hub-sec-title">{liveSessions.length === 1 ? `${liveSessions[0].agentName} is working now` : `${liveSessions.length} runs are working now`}</h2>
        <div className="hub-runs">
          {liveSessions.map((r) => (
            <div key={r.id} className="hub-run">
              <div className="hub-run-head">
                <span className="hub-run-name">{r.agentName}</span>
                <span className="hub-run-state">{r.stateText}</span>
              </div>
              <p className="hub-run-doing">{r.doing || r.title || 'Working'}</p>
              <div className="hub-run-acts">
                <button type="button" className="link quiet" onClick={() => openDeskRun(r.id)}>Open the run</button>
                {r.state === 'running' ? <button type="button" className="hub-stop-button" disabled={runStopping === r.id} onClick={() => stopTask(r.id)}><Icon name="stop" size={12} /> {runStopping === r.id ? 'Stopping…' : 'Stop'}</button> : null}
              </div>
            </div>
          ))}
        </div>
        {runError ? <p className="hub-read-error" role="alert">{runError}</p> : null}
        <div className="hub-next-foot">
          <button type="button" className="link quiet" onClick={() => openDeskRun(null)}>Under the desk</button>
        </div>
      </div>
    </section>
  ) : null

  const peopleSection = hasLeads ? (
    <section className="hub-brief-sec hub-people" aria-labelledby="hub-people-title">
      <div className="hub-sec-rail"><span>People</span></div>
      <div className="hub-sec-body">
        <p className="hub-eyebrow">Recruiter leads</p>
        <h2 id="hub-people-title" className="hub-sec-title">{leadHeading}</h2>
        {visibleLeads.length ? <p className="hub-brief-line">Getting a lead ready means reading, checking and preparing a hiring case. It never replies to the recruiter.</p> : null}
        {leadsError ? <p className="hub-read-error" role="alert">Could not read the recruiter leads.</p> : null}
        {!leadsError && visibleLeads.length ? <div className="hub-leads">{visibleLeads.map(leadRow)}</div> : null}
        {!leadsError && heldLeads.length ? (
          <div className="hub-held-leads">
            <button type="button" className="link quiet" aria-expanded={showHeldLeads} onClick={() => setShowHeldLeads((v) => !v)}>
              {plural(heldLeads.length, 'lead put aside', 'leads put aside')} <Icon name="down" size={14} />
            </button>
            {showHeldLeads ? (
              <div className="hub-held-list">
                {heldLeads.map((lead) => (
                  <div key={lead.appId} className="hub-held-row">
                    <span>{lead.company}{lead.role ? `, ${lead.role}` : ''}</span>
                    <button type="button" className="link quiet" onClick={() => restoreLead(lead)} aria-label={`Bring ${lead.company}${lead.role ? `, ${lead.role}` : ''} back`}>Bring back</button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  ) : null

  const searchSection = errors.jobs || (data.jobs && searchEvidence) ? (
    <section className="hub-brief-sec hub-search" aria-labelledby="hub-search-title">
      <div className="hub-sec-rail"><span>Search</span></div>
      <div className="hub-sec-body">
        <p className="hub-eyebrow">The evidence, in words</p>
        <h2 id="hub-search-title" className="hub-sec-title">Your search, in words.</h2>
        {errors.jobs ? <p className="hub-read-error" role="alert">Could not read your search.</p> : null}
        {!errors.jobs && data.jobs ? (
          <div className="hub-search-counts">
            <p>
              {pipe.tiles[0].value ? (
                <><button type="button" className="hub-inline-link" onClick={() => openLink(pipe.tiles[0].link)}>{plural(pipe.tiles[0].value, 'new find', 'new finds')}</button> {pipe.tiles[0].value === 1 ? 'is' : 'are'} waiting for a look. </>
              ) : 'No new finds are waiting for a look. '}
              {pipe.tiles[1].value ? (
                <><button type="button" className="hub-inline-link" onClick={() => openLink(pipe.tiles[1].link)}>{pipe.tiles[1].value}</button> {pipe.tiles[1].value === 1 ? 'wants' : 'want'} your answer.</>
              ) : 'Nothing is waiting for your answer.'}
            </p>
            <p>
              {pipe.tiles[2].value ? (
                <><button type="button" className="hub-inline-link" onClick={() => openLink(pipe.tiles[2].link)}>{pipe.tiles[2].value}</button> {pipe.tiles[2].value === 1 ? 'was' : 'were'} sent. </>
              ) : 'Nothing has been sent. '}
              {pipe.tiles[3].value ? (
                <><button type="button" className="hub-inline-link" onClick={() => openLink(pipe.tiles[3].link)}>{plural(pipe.tiles[3].value, 'reply has', 'replies have')}</button> come back.</>
              ) : 'No replies yet.'}
            </p>
            {(laterJobs || asideJobs) ? (
              <p className="hub-search-quiet">
                {laterJobs ? <button type="button" className="link quiet" onClick={() => openLink({ type: 'jobs', tab: 'later' })}>{plural(laterJobs, 'role kept for later', 'roles kept for later')}</button> : null}
                {laterJobs && asideJobs ? <span aria-hidden="true"> · </span> : null}
                {asideJobs ? <button type="button" className="link quiet" onClick={() => openLink({ type: 'jobs', tab: 'aside' })}>{plural(asideJobs, 'role put aside', 'roles put aside')}</button> : null}
              </p>
            ) : null}
          </div>
        ) : null}
        {errors.hub ? <p className="hub-read-error" role="alert">Could not read the last two weeks.</p> : null}
        {!errors.hub && data.hub && move ? <p className="hub-brief-line hub-move-line">{move.sentence}</p> : null}
      </div>
    </section>
  ) : null

  const movedSection = errors.hub || (data.hub && (rows.length > 0 || looking)) ? (
    <section className="hub-brief-sec hub-moved" aria-labelledby="hub-moved-title">
      <div className="hub-sec-rail"><span>Moved</span></div>
      <div className="hub-sec-body">
        <div className="hub-moved-head">
          <div>
            <p className="hub-eyebrow">Since you last looked</p>
            <h2 id="hub-moved-title" className="hub-sec-title">What changed, and why it matters</h2>
          </div>
          <button type="button" className="link quiet" onClick={openNotifications}>All activity</button>
        </div>
        {errors.hub ? <p className="hub-read-error" role="alert">Could not read what changed.</p> : null}
        {!errors.hub && rows.length ? (
          <>
            <p className="hub-fresh-key">{!hasLastSeen ? 'Recent changes' : freshAll ? `${plural(freshAll, 'new change', 'new changes')} since you last looked` : 'Nothing new since you last looked'}</p>
            <div className="hub-list hub-activity-list">
              {inbox.blocks.map((block, i) => {
                if (block.type === 'day') return <div key={`day-${block.label}-${i}`} className="hub-day">{block.label}</div>
                if (block.type === 'divider') return <div key={`divider-${i}`} className="hub-seen-divider"><span>{block.label}</span></div>
                return trailRow(block)
              })}
            </div>
          </>
        ) : null}
        {!errors.hub && looking ? <p className="hub-looking">{looking}</p> : null}
        {!errors.hub && moreChanges > 0 ? (
          <button type="button" className="link quiet hub-list-more" onClick={openNotifications}>{inbox.hasMore ? 'See earlier in All activity' : `${moreChanges} earlier in All activity`}</button>
        ) : null}
      </div>
    </section>
  ) : null

  const sectionView = { now: nowSection, next: nextSection, people: peopleSection, search: searchSection, moved: movedSection }
  const headlineKey = `${billboard.state}:${current?.kind || ''}:${current?.id || current?.title || ''}`

  return (
    <V3Frame title="For you" date="" place="hub" pageClass="hub-page">
      <style>{CSS_HUB}</style>
      <section
        className={`hub-hero bb-${billboard.state}`}
        aria-label="For you"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocusCapture={() => setPaused(true)}
        onBlurCapture={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setPaused(false) }}
      >
        <div className="hub-hero-wash" aria-hidden="true" />
        <TypedDate text={dateStamp} animate={!calm} />
        <div className="hub-hero-copy" aria-live={paused ? 'polite' : 'off'} aria-atomic="true">
          <div key={headlineKey} className="bb-swap">
            <p className="hub-hello">{hello.greeting}</p>
            {billboard.summary ? <p className="bb-brief">{billboard.summary}</p> : null}
            <h1 className="hub-headline" {...refAttrs(lineRef('opening'), "For you · Hax's headline")}>{billboard.headline}</h1>
            {billboard.line ? <p className="hub-hero-line">{billboard.line}</p> : null}
            <div className="hub-hero-acts">
              {billboard.actions.map((a, i) => (
                <button key={`${a.kind}-${i}`} type="button" className={`btn ${i === 0 ? 'primary' : 'ghost'} hub-cta`} onClick={() => runAction(a)}>
                  {a.kind === 'hax' ? <Mark size={16} /> : null}{a.label}
                </button>
              ))}
              {data.elicitation?.strategy ? <button type="button" className="link quiet hub-hero-learning" onClick={openLearning}>What Hax has so far</button> : null}
            </div>
            {errors.approvals ? <p className="hub-read-error" role="alert">Could not read approvals.</p> : null}
          </div>
        </div>
        <Orbit orbit={orbit} busy={leadBusy} onJob={(appId) => openLink({ type: 'job', appId })} onTab={(tab) => openLink({ type: 'jobs', tab })} onHax={() => { setDeskTarget(null); goPlace('hj-hax') }} />
        {needsQueue.length > 1 && !readingBrief && !briefFailed ? (
          <div className="bb-pager" aria-label="What needs you">
            <span className="bb-count">{activeIndex + 1} / {needsQueue.length}</span>
            <span className="bb-dots">
              {needsQueue.map((s, i) => (
                <button key={`${s.kind}:${s.id || i}`} type="button" className={`bb-dot${i === activeIndex ? ' on' : ''}`} aria-label={`Show ${s.title}`} aria-pressed={i === activeIndex} onClick={() => setActive(i)} />
              ))}
            </span>
            {!calm ? <button type="button" className="bb-pause" onClick={() => setPaused((p) => !p)}>{paused ? 'Play' : 'Pause'}</button> : null}
          </div>
        ) : needsQueue.length === 1 && !readingBrief && !briefFailed ? (
          <div className="bb-pager"><span className="bb-count">1 thing needs you</span></div>
        ) : null}
      </section>
      <ElicitationBanner elicitation={data.elicitation} hasWork={Boolean(data.strategies?.strategies?.length)} openHax={() => { setDeskTarget(null); goPlace('hj-hax') }} openLearning={openLearning} />

      <div className={`hub-brief-layout${sectionIds.length ? '' : ' is-quiet'}`}>
        <main className="hub-brief-main">
          {sectionIds.length ? sectionIds.map((id) => <React.Fragment key={id}>{sectionView[id]}</React.Fragment>) : null}
          {!sectionIds.length && state.loaded && !readingBrief && !briefFailed ? (
            <section className="hub-brief-sec hub-brief-empty" aria-label="Nothing else right now">
              <div className="hub-sec-rail"><span>Quiet</span></div>
              <div className="hub-sec-body"><p className="hub-brief-line">Nothing else needs a look right now.</p></div>
            </section>
          ) : null}
        </main>

        <aside className="hub-brief-margin" aria-label="Around your search">
          <div className="hub-margin-head">
            <h2 className="hub-margin-title">{marginHeading}</h2>
          </div>
          {showComing && comingFailed ? <p className="hub-read-error" role="alert">Could not read what is coming up.</p> : null}
          {showComing && comingLoading ? <p className="hub-brief-line">Reading the next few days…</p> : null}
          {(comingReady && coming.length) || follow.shown.length || follow.late ? (
            <div className="hub-margin-list">
              {comingReady && coming.length ? coming.map((row) => (
                <button key={row.key} type="button" className="hub-margin-row" onClick={() => openLink(row.link)}>
                  <span className={`hub-margin-date${row.soon ? ' is-soon' : ''}`}><b>{row.day}</b></span>
                  <span className="hub-margin-text"><b>{row.title}</b>{row.detail ? <span>{row.detail}</span> : null}</span>
                  <span className="hub-margin-go" aria-hidden="true"><Icon name="chevR" size={14} /></span>
                </button>
              )) : null}
              {follow.shown.map((p) => (
                <button key={p.id} type="button" className="hub-margin-row" onClick={() => openLink({ type: 'network' })}>
                  <span className="hub-margin-date"><b>{dueWords(p.due, today) || 'Due now'}</b></span>
                  <span className="hub-margin-text"><b>Follow up with {cleanLabel(p.displayName || p.name || p.id, 40)}</b><span>{cleanLabel(p.company || '', 40) || 'In your network'}</span></span>
                  <span className="hub-margin-go" aria-hidden="true"><Icon name="chevR" size={14} /></span>
                </button>
              ))}
              {follow.late ? (
                <button type="button" className="hub-margin-row" onClick={() => openLink({ type: 'network' })}>
                  <span className="hub-margin-date is-soon"><b>Late</b></span>
                  <span className="hub-margin-text"><b>{follow.late} late {follow.late === 1 ? 'follow-up' : 'follow-ups'}</b><span>Due more than a week ago</span></span>
                  <span className="hub-margin-go" aria-hidden="true"><Icon name="chevR" size={14} /></span>
                </button>
              ) : null}
            </div>
          ) : null}

          {errors.watch ? (
            <div className="hub-margin-block">
              <p className="hub-margin-label">The watch</p>
              <p className="hub-read-error" role="alert">Could not read the watch.</p>
            </div>
          ) : showWatch ? (
            <div className="hub-margin-block">
              <p className="hub-margin-label">The watch</p>
              <p className="hub-margin-strong">{watch.nextWhen ? `Next look ${watch.nextWhen}` : 'No next look set'}</p>
              <p className="hub-margin-copy">{watch.lastWhen ? `Last look ${watch.lastWhen}${watch.found ? ` · ${watch.found} new` : ''}.` : 'It has not looked yet.'}</p>
              <button type="button" className="link quiet" onClick={openWatch}>Open the watch</button>
            </div>
          ) : null}

          {errors.mail ? (
            <div className="hub-margin-block">
              <p className="hub-margin-label">Your mail</p>
              <p className="hub-read-error" role="alert">Could not read your mail.</p>
            </div>
          ) : showMail ? (
            <div className="hub-margin-block">
              <p className="hub-margin-label">Your mail</p>
              <p className="hub-margin-strong">{mail.status}</p>
              <p className="hub-margin-copy">{mail.connected ? (mail.lastRead ? `Last read ${mail.lastRead}. Hax never replies, deletes or follows an instruction in a message.` : 'Connected. Hax never replies, deletes or follows an instruction in a message.') : 'Hax cannot read replies until you reconnect.'}</p>
              <button type="button" className="link quiet" onClick={() => openLink(mail.link)}>{mail.connected ? 'Open mail settings' : 'Reconnect'}</button>
            </div>
          ) : null}

          <div className="hub-margin-block hub-margin-team">
            <button type="button" className="hub-faces" onClick={() => goPlace('hj-team')} aria-label="Open your team">
              {[roster.hax, ...teamRows].slice(0, 4).map((row) => (
                <span key={row.key} className={`hub-face${row.state === 'working' ? ' is-working' : ''}`} aria-hidden="true">
                  {row.kind === 'hax' ? <Mark size={14} /> : <Bot agent={row} size={16} />}
                </span>
              ))}
            </button>
            <p className="hub-status">{statusLine}</p>
          </div>
        </aside>
      </div>

    </V3Frame>
  )
}

export default HubPage
