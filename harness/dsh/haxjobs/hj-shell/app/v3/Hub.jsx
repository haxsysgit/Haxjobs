// Plan 033 UI-2, 16 December 2026: For you is the dashboard and front page. A hero with the jobs in orbit, a pipeline
// bento, the team at work, mail and watch cards, a visual trail of what changed and five signal tiles. Every number
// comes from a real read; every card opens its place; the long prose of the old hub is gone.
import { plainWords } from './plain.js'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import gsap from 'gsap'
import { useGSAP } from '@gsap/react'

gsap.registerPlugin(useGSAP)
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob, setJobTab, openWatch, openDeskRun, setDeskTarget, openNetwork, setCameFrom, openConnector, setYouTab, markJobTask } from './store.js'
import { homeSession } from '../store.js'
import { loadJobs, loadLeads, op } from '../live.js'
import { decisions } from './jobs-view.js'
import { showUndo } from './undo.js'
import { leadRows } from './caseView.js'
import { shapeNotifications } from '../foryou.js'
import { needsWaitingCount } from '../places.js'
import { sessionRows, leadSessionId, teamRoster, waysFrom } from './team.js'
import { tracksFrom } from './tracks.js'
import { cleanLabel, refAttrs, jobRef } from './ask.js'
import {
  HUB_PER_PAGE, foldItems, inboxBlocks, searchNews, lastSeenLabel, rowView,
  readSeen, writeSeen, rowDestination, teamDestination, rowRef, lineRef,
} from './hub.js'
import { Orbit } from './Orbit.jsx'
import { orbitOf } from './orbit.js'
import { momentOf, pipeline, mailCard, watchCard, trailVisual, heroGreeting, heroContent, comingUp, followUps, weekMovement } from './dashboard.js'
import { networkSummary, dueWords } from './networkView.js'
import CSS_HUB from './hub.css'
import { openPlan } from '../plan.js'
import { calledName, whoHas } from '../agent-chats.js'
import { Bot, Who, whoRow } from '../Bot.jsx'

const TRAIL_PAGE = Math.max(HUB_PER_PAGE, 12)
const openNeeds = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs')) } catch { /* ignore */ } }
const openNotifications = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-notifications')) } catch { /* ignore */ } }
const sendAsk = (detail) => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:ask-hax', { detail })) } catch { /* ignore */ } }

/** "Tuesday" is "Tue"; "17 December" is "17 Dec", never a bare "17". */
const shortDayName = (label) => label.replace(/^([A-Z][a-z]{2})[a-z]*/, '$1').replace(/^(\d{1,2} [A-Z][a-z]{2})[a-z]*/, '$1')

function openLink(link) {
  if (!link || typeof link !== 'object') return
  try {
    if (link.type === 'job' && link.appId) { setCameFrom('hj-hub', 'For you', link.appId); openJob(link.appId); return }
    if (link.type === 'jobs') { setJobTab(link.tab || 'decide'); goPlace('hj-jobs'); return }
    if (link.type === 'needs') { openNeeds(); return }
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

function linkProps(link, label) {
  if (!link) return {}
  if (link.type === 'job') return refAttrs(jobRef(link.appId), label)
  return refAttrs(lineRef(label || 'link'), label)
}

/** Plan 043: the first Hax conversation is visible from For you, with no fake progress and no empty dashboard. */
function ElicitationBanner({ elicitation, openHax, openLearning }) {
  if (!elicitation) return null
  const goal = elicitation.goal?.text || ''
  const open = Array.isArray(elicitation.open) ? elicitation.open.length : 0
  const has = Boolean(goal || open || (elicitation.hypotheses?.length ?? 0) > 0 || elicitation.strategy)
  if (elicitation.ready) return (
    <section className="hub-elicitation is-ready" aria-label="What Hax has so far">
      <div className="hub-elicitation-copy">
        <h2>What Hax has so far</h2>
        <p>{goal ? `“${goal}”` : 'Hax has started your picture.'}</p>
      </div>
      <button type="button" className="btn ghost hub-elicitation-act" onClick={openLearning}>See what Hax has</button>
    </section>
  )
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

export function HubPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession, runStop }) {
  const state = useV3()
  const data = state.data
  const heroRef = useRef(null)
  const errors = state.errors || {}
  const [seen, setSeen] = useState({ ready: false, at: 0 })
  const limit = TRAIL_PAGE
  // Plan 039: the recorded recruiter leads and their case readiness, read on their own so For you carries the card.
  const [leads, setLeads] = useState(null)
  const [leadsError, setLeadsError] = useState(null)
  const [leadBusyId, setLeadBusyId] = useState(null)
  const [leadNote, setLeadNote] = useState(null)
  const [leadError, setLeadError] = useState(null)
  const [leadTasks, setLeadTasks] = useState({})
  // A folded row ("3 employers said no" or "8 employers said no") opens in place: each thing opens on its own.
  const personId = state.person?.id || 'person'

  useEffect(() => { loadV3().catch(() => {}) }, [])
  // Every job with its state: the Team page's read, for the picture of who has the person's jobs now.
  useEffect(() => { reloadV3(['teamDay']).catch(() => {}) }, [])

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
    // A Hax run can finish while the person is in the conversation. Refresh on return, not only on the next tick.
    refresh()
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
  const leadId = useMemo(() => leadSessionId(sessionList.filter((r) => !/^(?:haxjobs|agent|side)-/.test(String(r.id))), homeSession.chosen()), [sessionList])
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

  // Plan 047 S1 (owner, 21 December): one row per lead in the narrow column, one clear next step.
  const leadRow = (lead) => {
    const busy = Boolean(leadBusyId && String(leadBusyId).startsWith(`${lead.appId}:`))
    const starting = leadBusyId === `${lead.appId}:ready`
    const task = leadTaskOf(lead.appId)
    const note = leadNote && leadNote.appId === lead.appId ? leadNote : null
    const err = leadError && leadError.appId === lead.appId ? leadError.text : ''
    const disabled = busy || Boolean(task)
    const title = lead.role ? `${lead.role} at ${lead.company}` : lead.company
    return (
      <div key={lead.appId} className="hub-row hub-lead" aria-label={`Recruiter lead: ${title}`}>
        <span className="hub-row-ic tone-blue" aria-hidden="true"><Icon name={lead.channelIcon || 'people'} size={15} /></span>
        <button type="button" className="hub-row-text" onClick={() => openLead(lead)} aria-label={`Open ${title}`}>
          <b>{lead.company}{lead.role ? `, ${lead.role}` : ''}</b>
          <span>{task ? 'Hax is getting it ready' : `Recruiter lead${lead.sender ? ` from ${lead.sender}` : ''}`}</span>
        </button>
        <span className="hub-row-act">
          <button type="button" className="btn primary small" disabled={disabled} onClick={() => getLeadReady(lead)} aria-label={`Get ${title} ready`}>
            {starting ? 'Starting…' : task ? 'On it' : 'Get it ready'}
          </button>
          <button type="button" className="hub-row-x" disabled={disabled} onClick={() => putLeadAside(lead)} aria-label={`Put ${title} aside`} title="Put aside"><Icon name="x" size={13} /></button>
        </span>
        {note ? (
          <p className="hub-row-note" role="status">
            {note.sessionId ? <button type="button" className="link" onClick={() => openDeskRun(note.sessionId)}>Watch Hax get it ready</button> : note.text}
          </p>
        ) : null}
        {err ? <p className="hub-read-error hub-row-note" role="alert">{err}</p> : null}
      </div>
    )
  }

  const now = Date.now()
  const lastSeenAt = seen.ready ? seen.at : (state.loaded ? readSeen(personId) : 0)
  const { news, looking } = useMemo(() => searchNews(data.hub?.items ?? []), [data.hub])
  const rows = useMemo(() => foldItems(news), [news])
  const inbox = inboxBlocks(rows, { lastSeen: lastSeenAt, now, limit })
  // Plan 042: the same count as the Needs you sidebar and header: live approvals plus truth-filtered owner needs.
  const waiting = needsWaitingCount(data)
  const needsCount = waiting.count
  // The jobs that want an answer, by the Jobs page's own rule and rows.
  const [toAnswer, setToAnswer] = useState(null)
  useEffect(() => {
    let on = true
    if (data.jobs) Promise.all([loadJobs('ready'), loadJobs('worth')]).then(([a, b]) => { if (on) setToAnswer({ ready: a?.rows ?? [], worth: b?.rows ?? [] }) }).catch(() => {})
    return () => { on = false }
  }, [data.jobs])
  const pipe = pipeline(data.jobs, toAnswer ? decisions(toAnswer, (id) => Boolean(state.jobTasks?.[id])) : null)
  const mail = mailCard(data.mail, data.mailActivity)
  const watch = watchCard(data.watch, now)
  const today = momentOf(now).dateKey
  const network = useMemo(() => networkSummary({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, holds: data.holds, today }), [data.people, data.roles, data.agencies, data.events, data.wayin, data.holds, today])
  const orbit = useMemo(() => orbitOf(data.teamDay, { seen: lastSeenAt, now: Date.now() }), [data.teamDay, lastSeenAt])

  const hubError = Boolean(errors.hub)
  // Plan 042 S2: the desk's saved agents lead the team at work. Old tracks still show only while no saved agents exist,
  // until the owner migrates the live four tracks (an owner gate); once agents exist the old track cards are gone.
  const savedAgents = useMemo(() => (Array.isArray(data.team?.agents) ? data.team.agents : [])
    .filter((agent) => agent && agent.state === 'active')
    .map((agent) => ({ key: `agent:${agent.id}`, kind: 'agent', id: agent.id, name: cleanLabel(calledName(agent), 90), tag: cleanLabel(agent.name || '', 60), doing: cleanLabel(agent.purpose || '', 120), state: 'listening', stateText: 'Active', look: agent.look, tone: agent.tone, work: [] })), [data.team])
  // Plan 047: the same agents Team shows; the old per-track list made For you say 8 agents while Team said none.
  const teamRows = savedAgents

  // Plan 047 S1: the hero speaks Hax's headline (or the top need's own words), the picture is the jobs employers have, the search is one
  // row of stages, and the page ends in what changed beside what is around the search.
  const truthNeeds = Array.isArray(data.foryou?.truth?.needs) ? data.foryou.truth.needs : []
  const firstName = state.loaded && state.person?.first && state.person.first !== 'You' ? state.person.first : ''
  const hello = heroGreeting(now, firstName, lastSeenAt)
  // Until For you's own read arrives the hero says so; it never claims nothing waits before it has looked.
  const reading = !data.foryou && !errors.foryou
  const strategy = data.elicitation?.strategy || null
  const strategyAt = Date.parse(strategy?.at || '')
  const headlineAt = Date.parse(data.foryou?.headline?.at || '')
  const strategyNew = Boolean(strategy?.id) && Number.isFinite(strategyAt) && (!Number.isFinite(headlineAt) || strategyAt > headlineAt)
  const hero = reading
    ? { source: 'app', about: 'reading', headline: 'Reading your search…', line: '', actions: [], more: 0 }
    : strategyNew
      ? { source: 'app', about: 'strategy', headline: 'Your first plan is ready.', line: 'Review it and tell Hax what to change.', actions: [{ kind: 'plan', label: 'Review the plan', target: strategy.id }], more: 0 }
      : heroContent({ foryou: data.foryou, needs: truthNeeds, approvals: waiting.approvals })
  const follow = followUps(network.rows)
  const coming = comingUp({ events: data.events, needs: truthNeeds, jobs: toAnswer ? [...toAnswer.ready, ...toAnswer.worth] : [], plan: data.hub?.plan, now })
  const stageTab = { new: 'decide', worth: 'decide', ready: 'ready', sent: 'sent', back: 'back', later: 'later', aside: 'aside' }
  const runAction = (a) => {
    if (!a) return
    if (a.kind === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
    if (a.kind === 'plan') { setDeskTarget(null); goPlace('hj-hax'); setTimeout(() => { try { openPlan(a.target || '') } catch { /* ignore */ } }, 300); return }
    if (a.kind === 'needs') { openNeeds(); return }
    if (a.kind === 'job' && a.target) { openLink({ type: 'job', appId: a.target }); return }
    if (a.kind === 'jobs') { openLink({ type: 'jobs', tab: stageTab[a.target] || 'decide' }); return }
    if (a.kind === 'need') {
      const need = [...truthNeeds, ...(Array.isArray(data.foryou?.needs) ? data.foryou.needs : [])].find((n) => n && n.id === a.target)
      if (need?.app_id) { openLink({ type: 'job', appId: need.app_id }); return }
      openNeeds()
    }
  }
  // Plan 047 S1 (owner, 21 December): what changed is a short list, six rows, one line each, and the rest lives in All activity.
  const changeRows = []
  let dayLabel = ''
  for (const block of inbox.blocks) {
    if (block.type === 'day') { dayLabel = String(block.label || ''); continue }
    if (block.type === 'divider') continue
    changeRows.push({ ...block, day: dayLabel && !/^today$/i.test(dayLabel) ? (/^yesterday$/i.test(dayLabel) ? 'Yesterday' : shortDayName(dayLabel)) : '' })
  }
  const trailRows = changeRows.slice(0, 6)
  const moreChanges = changeRows.length > trailRows.length || inbox.hasMore ? Math.max(1, changeRows.length - trailRows.length) : 0
  const trailRow = (block) => {
    const row = block.row
    const view = block.view
    const vis = trailVisual(row.kind)
    const fresh = Boolean(block.fresh && lastSeenAt > 0), dest = rowDestination(row), has = dest?.type === 'job' ? whoHas(data, dest.appId) : null
    return (
      <button key={row.id} type="button" className={`hub-row${fresh ? ' is-fresh' : ''}`} {...whoRow(has)} onClick={() => openRowDest(dest)}
        {...refAttrs(rowRef(row), `For you · ${view.title || 'Inbox'}`)} aria-label={`${view.title}${view.detail ? `. ${view.detail}` : ''}. ${view.time}. Open it.`}>
        <span className={`hub-row-ic tone-${vis.tone}`} aria-hidden="true"><Icon name={vis.icon} size={15} /></span>
        <span className="hub-row-text"><b>{plainWords(view.title)}</b>{view.detail || has ? <span>{has ? <><Who agent={has} /> </> : null}{plainWords(view.detail)}</span> : null}</span>
        <time className="hub-row-time">{/^\d/.test(block.day) ? block.day : block.day ? `${block.day} ${view.time}` : view.time}</time>
      </button>
    )
  }
  const working = [roster.hax, ...teamRows].filter((r) => r && r.state === 'working')
  const statusLine = working.length
    ? `${working.map((r) => r.name).slice(0, 2).join(' and ')} ${working.length === 1 ? 'is' : 'are'} working now.`
    : [mail.connected && mail.lastRead ? `Mail read at ${mail.lastRead}.` : '', watch.nextWhen ? `Next look at the boards ${/^\d/.test(watch.nextWhen) ? `at ${watch.nextWhen}` : `on ${watch.nextWhen.replace(' ', ' at ')}`}.` : ''].filter(Boolean).join(' ') || (data.hub?.plan?.agreed?.length ? 'Hax is following your plan.' : 'Talk to Hax to work out your way to a job.')
  const pathMax = Math.max(1, ...pipe.tiles.map((t) => Number(t.value) || 0))
  const noPipeline = Boolean(data.jobs) && pipe.tiles.every((t) => !Number(t.value))
  const move = useMemo(() => weekMovement(data.hub?.items ?? [], now), [data.hub, today])
  // What waits on the person says what it is; the other stages say how they moved this week.
  const stageGain = (tile) => (tile.id === 'answer' ? 0 : Number(move.byTile[tile.id]) || 0)

  useGSAP(() => {
    if (!heroRef.current) return
    const mm = gsap.matchMedia()
    mm.add('(prefers-reduced-motion: no-preference)', () => {
      const ctx = gsap.context(() => {
        gsap.fromTo('.hub-hello, .hub-headline, .hub-hero-line',
          { y: 10, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: .55, ease: 'power2.out', stagger: .07, clearProps: 'all' })
      }, heroRef)
      return () => ctx.revert()
    })
    return () => mm.revert()
  }, { scope: heroRef })

  return (
    <V3Frame title="For you" date={hello.day} place="hub" pageClass="hub-page">
      <style>{CSS_HUB}</style>
      <ElicitationBanner elicitation={data.elicitation} openHax={() => { setDeskTarget(null); goPlace('hj-hax') }} openLearning={() => { setDeskTarget(null); goPlace('hj-hax'); setTimeout(() => { try { globalThis.dispatchEvent(new CustomEvent('haxjobs:open-learning')) } catch { /* ignore */ } }, 300) }} />
      <section ref={heroRef} className="hub-hero" aria-label="For you">
        <div className="hub-hero-wash" aria-hidden="true" />
        <div className="hub-hero-copy">
          <p className="hub-hello">{hello.greeting}</p>
          <h1 className="hub-headline" {...refAttrs(lineRef('opening'), "For you · Hax's headline")}>{hero.headline}</h1>
          {hero.line ? <p className="hub-hero-line">{hero.line}</p> : null}
          <div className="hub-hero-acts">
            {hero.actions.map((a, i) => (
              <button key={`${a.kind}-${i}`} type="button" className={`btn ${i === 0 ? 'primary' : 'ghost'} hub-cta`} onClick={() => runAction(a)}>
                {a.kind === 'hax' ? <Mark size={16} /> : null}{a.label}
              </button>
            ))}
            {reading || hero.actions.some((a) => a.kind === 'hax') ? null : (
              <button type="button" className={`btn ${hero.actions.length ? 'ghost' : 'primary'} hub-cta`} onClick={() => { setDeskTarget(null); goPlace('hj-hax') }}><Mark size={16} /> Talk to Hax</button>
            )}
          </div>
          {errors.approvals ? <p className="hub-read-error" role="alert">Could not read approvals.</p> : null}
        </div>
        <Orbit orbit={orbit} busy={leadBusy} onJob={(appId) => openLink({ type: 'job', appId })} onTab={(tab) => openLink({ type: 'jobs', tab })} onHax={() => { setDeskTarget(null); goPlace('hj-hax') }} />
      </section>

      <section className="hub-sec hub-path-sec" aria-label="Your search">
        <div className="hub-sec-head hub-path-head">
          <div>
            <h2>Your search</h2>
            <p className="hub-pace-line">{noPipeline ? 'No roles in play yet.' : data.hub ? move.sentence : 'Reading your last two weeks…'}</p>
          </div>
          {!noPipeline ? <div className="hub-pace" role="img" aria-label={`Work done each day for the last two weeks. ${move.sentence}`}>
            {move.days.map((d, i) => (
              <span key={d.day} className={`hub-pace-day${d.thisWeek ? ' is-week' : ''}${d.today ? ' is-today' : ''}`} style={{ '--h': Math.max(0.08, d.share), '--i': i }} title={`${d.day}: ${d.work} ${d.work === 1 ? 'thing' : 'things'} done`} />
            ))}
            <span className="hub-pace-cap"><span>Last week</span><span>This week</span></span>
          </div> : null}
        </div>
        {errors.jobs ? <p className="hub-read-error" role="alert">Could not read the pipeline.</p> : null}
        {noPipeline ? null : (
        <div className="hub-path">
          {pipe.tiles.map((tile, i) => (
            <button key={tile.id} type="button" className={`hub-stage tone-${tile.tone}`} style={{ '--fill': Math.max(0.04, (Number(tile.value) || 0) / pathMax), '--i': i }} onClick={() => openLink(tile.link)}
              aria-label={`${tile.label}: ${tile.value}. ${tile.sub}. Open ${tile.label} in Jobs.`}
              {...refAttrs(lineRef(`pipe-${tile.id}`), `For you · ${tile.label}`)}>
              <span className="hub-stage-bar" aria-hidden="true"><i /></span>
              <span className="hub-stage-num">{data.jobs ? tile.value : '–'}</span>
              <span className="hub-stage-label">{tile.label}</span>
              <span className="hub-stage-sub">{!data.jobs ? '' : stageGain(tile) ? <em className="hub-stage-gain">{stageGain(tile)} {({ found: 'found', sent: 'sent', replies: stageGain(tile) === 1 ? 'reply' : 'replies' })[tile.id]} this week</em> : tile.sub}</span>
            </button>
          ))}
        </div>
        )}
      </section>

      <div className="hub-cols">
        <section className="hub-sec hub-trail-sec" aria-label="What has moved">
          <div className="hub-sec-head">
            <h2>What has moved</h2>
            <button type="button" className="link quiet" onClick={openNotifications}>All activity</button>
          </div>
          {hubError ? <p className="hub-read-error" role="alert">Could not read what changed.</p> : null}
          {!hubError && !state.loaded && !data.hub ? <p className="hub-empty">Reading what changed…</p> : null}
          {!hubError && state.loaded && !rows.length ? <p className="hub-empty">Nothing moved yet.</p> : null}
          {!hubError ? <div className="hub-list">{trailRows.map(trailRow)}</div> : null}
          {!hubError && looking ? <p className="hub-looking">{looking}</p> : null}
          {!hubError && moreChanges > 0 ? (
            <button type="button" className="link quiet hub-list-more" onClick={openNotifications}>{inbox.hasMore ? 'See earlier in All activity' : `${moreChanges} earlier in All activity`}</button>
          ) : null}
        </section>

        <section className="hub-sec hub-around" aria-label="Around your search">
          <div className="hub-sec-head"><h2>Around your search</h2></div>
          {leadsError ? <p className="hub-read-error" role="alert">Could not read the recruiter leads.</p> : null}
          <div className="hub-list">
            {coming.map((row) => (
              <button key={row.key} type="button" className="hub-row" onClick={() => openLink(row.link)}>
                <span className={`hub-row-ic tone-${row.soon ? 'amber' : 'muted'}`} aria-hidden="true"><Icon name="clock" size={15} /></span>
                <span className="hub-row-text"><b>{row.title}</b><span>{row.day}{row.detail ? `, ${row.detail}` : ''}</span></span>
                <span className="hub-row-go" aria-hidden="true"><Icon name="chevR" size={15} /></span>
              </button>
            ))}
            {visibleLeads.slice(0, 2).map(leadRow)}
            {follow.shown.map((p) => (
              <button key={p.id} type="button" className="hub-row" onClick={() => openLink({ type: 'network' })}>
                <span className="hub-row-ic tone-amber" aria-hidden="true"><Icon name="people" size={15} /></span>
                <span className="hub-row-text"><b>Follow up with {cleanLabel(p.displayName || p.name || p.id, 40)}</b><span>{[cleanLabel(p.company || '', 40), dueWords(p.due, today) || 'due now'].filter(Boolean).join(', ')}</span></span>
                <span className="hub-row-go" aria-hidden="true"><Icon name="chevR" size={15} /></span>
              </button>
            ))}
            {follow.late ? (
              <button type="button" className="hub-row" onClick={() => openLink({ type: 'network' })}>
                <span className="hub-row-ic tone-amber" aria-hidden="true"><Icon name="people" size={15} /></span>
                <span className="hub-row-text"><b>{follow.late} late {follow.late === 1 ? 'follow-up' : 'follow-ups'}</b><span>Due more than a week ago</span></span>
                <span className="hub-row-go" aria-hidden="true"><Icon name="chevR" size={15} /></span>
              </button>
            ) : null}
            {mail.connected || !data.mail ? null : (
              <div className="hub-row is-warn">
                <span className="hub-row-ic tone-amber" aria-hidden="true"><Icon name="mail" size={15} /></span>
                <span className="hub-row-text"><b>{mail.needsReconnect ? 'Mail is signed out' : 'Mail is not connected'}</b><span>Hax cannot read replies until it is.</span></span>
                <span className="hub-row-act"><button type="button" className="btn primary small" onClick={() => openLink(mail.link)}>{mail.needsReconnect ? 'Reconnect' : 'Connect'}</button></span>
              </div>
            )}
            {state.loaded && !coming.length && !visibleLeads.length && !follow.shown.length && !follow.late && (mail.connected || !data.mail) ? <p className="hub-empty">Nothing else needs a look.</p> : null}
          </div>
          <p className="hub-status">
            <button type="button" className="hub-faces" onClick={() => goPlace('hj-team')} aria-label="Open your team">
              {[roster.hax, ...teamRows].slice(0, 4).map((row) => (
                <span key={row.key} className={`hub-face${row.state === 'working' ? ' is-working' : ''}`} aria-hidden="true">
                  {row.kind === 'hax' ? <Mark size={14} /> : <Bot agent={row} size={16} />}
                </span>
              ))}
            </button>
            <span>{statusLine}</span>
          </p>
        </section>
      </div>
    </V3Frame>
  )
}

export default HubPage
