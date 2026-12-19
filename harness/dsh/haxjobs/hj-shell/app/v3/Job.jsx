// Plan 033 S4 / 037 Block 0: A job. One job through the whole chain, on real reads only: header, state, the check alert with That's
// not right, one primary action, the nine-step progress, its people and way in, the papers, and closed folds for Why it fits, How Hax checked
// it, Applying, History and runs, and The advert. Actions are the app's job ops; sent and aside carry Undo; a task Undo
// stops the run it started.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, goPlace, markJobTask, reloadV3, openDeskRun } from './store.js'
import { loadRole, loadJobs, op } from '../live.js'
import { sessionRows } from './team.js'
import { JOB_TAB_IDS, shapeJobs } from '../jobs.js'
import { jobView, statusLine, fitForReading, postingForReading } from './job.js'
import { caseView } from './caseView.js'
import { JobPeople } from './JobPeople.jsx'
import CSS_MAIL from './mail-places.css'
import { showUndo } from './undo.js'
import { jobRef, refAttrs, slugKey } from './ask.js'

const MARK = { pass: 'check', fail: 'fail', warn: 'wait', note: 'minus', skip: 'minus', todo: 'minus' }
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')

function Prose({ text }) {
  const parts = String(text ?? '').replace(/<!--[\s\S]*?-->/g, '').split(/\n{2,}/).map((p) => p.trim()).filter(Boolean)
  return parts.map((p, i) => <p className="fold-p v3-prose" key={i}>{p}</p>)
}

function alertWords(alert) {
  const detail = String(alert.detail || '').trim()
  if (/score|worth/i.test(`${alert.step || ''} ${alert.stepLabel || ''}`)) {
    const rest = detail.replace(/^not for you[.;,]?\s*/i, '').replace(/\.$/, '')
    return `Hax judged it not worth applying for${rest ? ` (${rest})` : ''}.`
  }
  const label = String(alert.gate?.label || alert.stepLabel || 'a check').replace(/\s+check$/i, '')
  return `It stopped at ${label.toLowerCase()}: ${detail || 'Hax stopped at this check.'}`
}

// Plan 037 Block 3: the job's search path, visible to the owner: the researched strategy, each step and its state,
// blockers and outcome. It replaces the old universal "People behind this job" step for tracks whose playbook is not
// people-first (cleaning, agency, public sector).
function JobPath({ path, ownerName = null, ownerId = null }) {
  if (!path || typeof path !== 'object') return null
  const steps = Array.isArray(path.steps) ? path.steps : []
  const statusWord = (s) => ({ pending: 'to do', agent: 'the agent is on it', waiting_owner: 'waiting on you', done: 'done', blocked: 'blocked', skipped: 'skipped' }[s] || s)
  return (
    <section className="job-sec job-path" aria-label="How this job is won">
      <div className="sec-head">
        <h2 className="h2">How this job is won</h2>
        <span className="sec-note">{path.strategy_id ? `${path.strategy_id} v${path.strategy_version ?? 1}` : 'No playbook yet'}{ownerName ? (ownerId ? ` · ${ownerName} agent` : ` · ${ownerName}`) : path.owner_agent ? ` · ${path.owner_agent === 'hax' ? 'Hax' : path.owner_agent.replace(/^hax-track-/, '') + ' agent'}` : ''}</span>
      </div>
      {steps.length ? (
        <ol className="job-path-steps">
          {steps.map((s) => (
            <li key={s.id} className={`job-path-step is-${s.status || 'pending'}`}>
              <span className="jps-state">{statusWord(s.status)}</span>
              <span className="jps-main"><b>{s.label}</b>{s.actor ? <span className="jps-actor"> · {s.actor}</span> : null}{s.approval ? <span className="jps-approval"> · approval: {s.approval}</span> : null}{s.note ? <span className="jps-note"> · {s.note}</span> : null}</span>
            </li>
          ))}
        </ol>
      ) : <p className="empty-line">No path steps yet. The track agent sets them up from the researched playbook.</p>}
      {Array.isArray(path.contacts) && path.contacts.length ? <p className="job-small job-path-contacts">People on this path: {path.contacts.map((c) => `${c.name || c.id}${c.role ? ` (${c.role})` : ''}`).join(', ')}</p> : null}
      {path.blockers?.length ? <p className="job-small job-path-blockers">Waiting on: {path.blockers.map((b) => `${b.label || b.step} (${b.status || b.note || 'blocked'})`).join('; ')}</p> : null}
      {path.outcome ? <p className="job-small job-path-outcome">Outcome: {path.outcome.status}{path.outcome.note ? `, ${path.outcome.note}` : ''}</p> : null}
    </section>
  )
}

// Plan 039: the hiring case on A job. One compact dossier: readiness in words, positioning, what the employer needs
// and the evidence that answers it, sources, questions for the owner, gaps, the two checks and the draft reply.
function CaseEvidence({ item }) {
  return (
    <li>
      <span className="case-claim">{item.claim}</span>
      {item.qualifier ? <span className="case-qual">With qualifier: {item.qualifier}</span> : null}
      {item.cites.length ? (
        <span className="case-cites" aria-label="Model cites">{item.cites.map((path) => <code key={path}>{path}</code>)}</span>
      ) : null}
      {item.gap ? <span className="case-gap">Gap: {item.gap}</span> : null}
    </li>
  )
}

function CaseCard({ hiringCase, lead, busy, running, onReady }) {
  const c = useMemo(() => caseView(hiringCase, lead), [hiringCase, lead])
  if (!c) return null
  const leadLine = c.lead
    ? [c.lead.channelWord, c.lead.sender, c.lead.organisation, c.lead.receivedWhen].filter(Boolean).join(' · ')
    : ''
  const showReady = Boolean(c.lead) && !c.ready && typeof onReady === 'function'
  const drafts = [
    ['Draft reply', c.draft.reply],
    ['Draft message', c.draft.message],
    ['Draft cover note', c.draft.cover],
  ].filter(([, text]) => text)
  const auditTone = c.audit.present ? (c.audit.verdict === 'pass' && c.audit.current ? 'ok' : c.audit.stale ? 'muted' : 'warn') : 'muted'
  const criticTone = c.critic.present ? (c.critic.advance === true && c.critic.current ? 'ok' : c.critic.stale ? 'muted' : 'warn') : 'muted'
  const readyButton = showReady ? (
    <div className="case-acts">
      <button type="button" className="btn primary small" disabled={Boolean(busy) || running} onClick={onReady} aria-label={`Get ${c.role || c.employer || 'the lead'} ready`}>
        {busy === 'lead_ready' ? 'Starting…' : 'Get it ready'}
      </button>
      <span className="job-small">{c.hasCase ? 'Hax updates the case and runs whichever check is missing or stale.' : 'Hax builds the case, asks only what only you can answer, and runs the auditor and blind critic.'}</span>
    </div>
  ) : null
  return (
    <section className="job-sec job-case" aria-label="The hiring case">
      <div className="sec-head">
        <h2 className="h2">The case</h2>
        <span className={`chip case-ready tone-${c.tone}`} aria-label={`Case readiness: ${c.word}`}>{c.word}</span>
        {c.hasCase && c.meta ? <span className="sec-note">{c.meta}</span> : null}
      </div>
      <div className="case-card">
        {c.hasCase ? (
          <>
            {c.reasons.length && !c.ready ? (
              <div className="case-reasons" role="note">
                <span className="case-label">Still needed</span>
                <ul>
                  {c.reasons.slice(0, 4).map((reason, i) => <li key={i}>{reason}</li>)}
                  {c.reasons.length > 4 ? <li>and {c.reasons.length - 4} more</li> : null}
                </ul>
              </div>
            ) : null}
            {c.negativeReason ? <p className="case-negative"><b>Why not:</b> {c.negativeReason}</p> : null}
            {c.lead ? <p className="case-lead"><b>Lead:</b> {leadLine}{c.lead.messageRef ? ` · ${c.lead.messageRef}` : ''}</p> : null}
            {c.positioning ? (
              <div className="case-block">
                <h3 className="case-h">Positioning</h3>
                <p className="case-text">{c.positioning}</p>
              </div>
            ) : null}
            {c.nextStep ? (
              <div className="case-block">
                <h3 className="case-h">Next step</h3>
                <p className="case-text">{c.nextStep}</p>
              </div>
            ) : null}
            {c.questions.length ? (
              <div className="case-block case-ask">
                <h3 className="case-h">Questions for you</h3>
                <ul className="case-list">
                  {c.questions.map((q) => (
                    <li key={q.key}><b>{q.question}</b>{q.why ? <span className="case-why">{q.why}</span> : null}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {c.gaps.length ? (
              <div className="case-block">
                <h3 className="case-h">Gaps</h3>
                <ul className="case-list">
                  {c.gaps.map((g) => (
                    <li key={g.key}>
                      <span>{g.gap}</span>
                      {g.handling ? <span className="case-why">Handled: {g.handling}</span> : null}
                      {g.question ? <span className="case-why">Asked: {g.question}</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {c.needs.length ? (
              <div className="case-block">
                <h3 className="case-h">What the employer needs</h3>
                <ul className="case-needs">
                  {c.needs.map((n) => (
                    <li key={n.id} className="case-need">
                      <div className="case-need-head"><b>{n.need}</b>{n.source ? <span className="case-need-src">{n.source}</span> : null}</div>
                      {n.evidence.length ? (
                        <ul className="case-ev">
                          {n.evidence.map((e) => <CaseEvidence key={e.key} item={e} />)}
                        </ul>
                      ) : <span className="case-gap">No evidence mapped yet.</span>}
                    </li>
                  ))}
                </ul>
                {c.looseEvidence.length ? (
                  <div className="case-loose">
                    <h3 className="case-h">More evidence</h3>
                    <ul className="case-ev">{c.looseEvidence.map((e) => <CaseEvidence key={e.key} item={e} />)}</ul>
                  </div>
                ) : null}
              </div>
            ) : null}
            {c.objections.length ? (
              <div className="case-block">
                <h3 className="case-h">Objections and answers</h3>
                <ul className="case-list case-objections">
                  {c.objections.map((o) => (
                    <li key={o.key}><b>{o.objection}</b><span className="case-why">{o.response}</span></li>
                  ))}
                </ul>
              </div>
            ) : null}
            <div className="case-brain">
              <div className="case-brain-col">
                <h3 className="case-h">Evidence auditor</h3>
                <p className="case-text">
                  <span className={`chip case-brain-chip tone-${auditTone}`}>{c.audit.word}</span>
                  {c.audit.checkedWhen ? <span className="case-when"> {c.audit.checkedWhen}</span> : null}
                  {c.audit.present && c.audit.stale ? <span className="case-when"> · stale, audit again</span> : null}
                </p>
                {c.audit.issues.length ? (
                  <ul className="case-list">
                    {c.audit.issues.map((issue, i) => <li key={i}>{issue}</li>)}
                  </ul>
                ) : null}
              </div>
              <div className="case-brain-col">
                <h3 className="case-h">Blind recruiter critic</h3>
                <p className="case-text">
                  <span className={`chip case-brain-chip tone-${criticTone}`}>{c.critic.word}</span>
                  {c.critic.probabilityWord ? <span className="case-when"> · {c.critic.probabilityWord} likely</span> : null}
                  {c.critic.checkedWhen ? <span className="case-when"> · {c.critic.checkedWhen}</span> : null}
                  {c.critic.present && c.critic.stale ? <span className="case-when"> · stale, critic again</span> : null}
                </p>
                {c.critic.reasonsFor.length ? <p className="case-text case-reasons-line"><b>For:</b> {c.critic.reasonsFor.join(' ')}</p> : null}
                {c.critic.reasonsAgainst.length ? <p className="case-text case-reasons-line"><b>Against:</b> {c.critic.reasonsAgainst.join(' ')}</p> : null}
                {c.critic.improvements.length ? (
                  <details className="case-more">
                    <summary>Improvements ({c.critic.improvements.length})</summary>
                    <ul className="case-list">{c.critic.improvements.map((x, i) => <li key={i}>{x}</li>)}</ul>
                  </details>
                ) : null}
              </div>
            </div>
            {c.sources.length ? (
              <div className="case-block">
                <h3 className="case-h">Sources</h3>
                <ul className="case-sources">
                  {c.sources.map((s) => (
                    <li key={s.key}>
                      <span className="case-src-line">
                        {s.url
                          ? <a className="link" href={s.url} target="_blank" rel="noreferrer noopener">{s.title} <Icon name="external" size={11} /></a>
                          : <b>{s.title}</b>}
                        {s.readWhen ? <time dateTime={s.readAt}>{s.readWhen}</time> : null}
                      </span>
                      {s.quote ? <q className="case-quote">{s.quote}</q> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {drafts.map(([label, text]) => (
              <div className="case-block" key={label}>
                <h3 className="case-h">{label}</h3>
                <p className="case-text case-draft">{text}</p>
              </div>
            ))}
            {c.draft.cvNotes ? <p className="case-text case-cv-notes"><b>CV notes:</b> {c.draft.cvNotes}</p> : null}
            {c.narrative ? (
              <details className="case-more">
                <summary>Narrative</summary>
                <p className="case-text case-draft">{c.narrative}</p>
              </details>
            ) : null}
            {readyButton}
          </>
        ) : (
          <div className="case-none">
            <p className="job-small">No hiring case yet.{c.lead ? ' Hax builds it when you get the lead ready.' : ''}</p>
            {c.lead ? <p className="case-lead"><b>Lead:</b> {leadLine}{c.lead.messageRef ? ` · ${c.lead.messageRef}` : ''}</p> : null}
            {readyButton}
          </div>
        )}
      </div>
    </section>
  )
}

export function JobPage({ runStop, useSessions, useWorkspaces, useSessionStatus, workspace }) {
  const state = useV3()
  const appId = state.jobAppId || ''
  const [role, setRole] = useState(null)
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [noteRun, setNoteRun] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [openDispute, setOpenDispute] = useState(null)
  const [words, setWords] = useState('')
  const [gate, setGate] = useState('')
  const [paper, setPaper] = useState(null)
  const [allMail, setAllMail] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const timers = useRef([])
  const seq = useRef(0)
  const checksRef = useRef(null)

  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const allSessions = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds }), [list, workspaces, statuses, workspace, stoppedIds])
  const runningByApp = useMemo(() => {
    const map = new Map()
    for (const s of allSessions) if (s.state === 'running' && s.item && !map.has(s.item)) map.set(s.item, s)
    return map
  }, [allSessions])
  const task = state.jobTasks?.[appId] ?? null
  const taskRow = task?.sessionId ? allSessions.find((r) => r.id === task.sessionId) ?? null : null
  const taskLive = Boolean(task) && (!taskRow || taskRow.state === 'running')
  const running = appId ? runningByApp.has(appId) || taskLive : false
  const runningLabel = state.jobTasks?.[appId]?.label || (running ? 'Hax is on it' : '')
  const runSid = task?.sessionId || runningByApp.get(appId)?.id || null
  const refreshGlobal = useCallback(() => reloadV3(['foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'people', 'holds', 'roles']), [])
  const wasRunning = useRef(false)

  const clearTimers = useCallback(() => { for (const t of timers.current) clearTimeout(t); timers.current = [] }, [])
  useEffect(() => () => clearTimers(), [clearTimers])

  const load = useCallback(async () => {
    const ticket = ++seq.current
    if (!appId) { setRole(null); setRow(null); setError('No job was named.'); setLoading(false); return }
    try {
      const read = await loadRole(appId)
      if (ticket !== seq.current) return
      if (!read || typeof read !== 'object' || Array.isArray(read)) throw new Error('This job could not be read right now.')
      if (typeof read.error === 'string' && !read.app_id && !read.stage) throw new Error(read.error)
      const next = { ...read, app_id: read.app_id || appId }
      setRole(next)
      setError(null)
      const hasPath = Boolean(next.path_name || next.path)
      const hasFacts = Array.isArray(next.facts) && next.facts.length > 0
      if (!hasPath || !hasFacts) {
        const tabName = typeof next.tab === 'string' && JOB_TAB_IDS.includes(next.tab) ? next.tab : 'new'
        try {
          const snap = shapeJobs(await loadJobs(tabName))
          if (ticket === seq.current) setRow(snap.rows.find((r) => r && r.app_id === appId) || null)
        } catch { if (ticket === seq.current) setRow(null) }
      } else if (ticket === seq.current) setRow(null)
    } catch (e) {
      if (ticket !== seq.current) return
      setRole(null); setRow(null); setError(String(e?.message ?? e) || 'This job could not be read right now.')
    } finally { if (ticket === seq.current) setLoading(false) }
  }, [appId])

  useEffect(() => {
    clearTimers(); seq.current += 1
    setRole(null); setRow(null); setError(null); setNote(null); setNoteRun(null); setActionError(null); setBusy(null); setOpenDispute(null); setWords(''); setGate(''); setPaper(null); setAllMail(false)
    setLoading(true)
    load()
  }, [appId, load, clearTimers, refreshKey])
  useEffect(() => {
    if (!paper) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      setPaper(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [paper])
  useEffect(() => {
    if (task && taskRow && taskRow.state !== 'running') markJobTask(appId, null)
  }, [appId, state.jobTasks, taskRow])
  useEffect(() => {
    if (wasRunning.current && !running && appId) {
      load().catch(() => {})
      refreshGlobal().catch(() => {})
    }
    wasRunning.current = running
  }, [running, appId, load, refreshGlobal])

  const refreshSoon = useCallback(() => {
    clearTimers()
    timers.current.push(setTimeout(() => { load().catch(() => {}) }, 6000))
    timers.current.push(setTimeout(() => { load().catch(() => {}) }, 15000))
  }, [clearTimers, load])

  // While Hax works on this job, read it again every few seconds so the page moves to Getting ready when the pack lands.
  useEffect(() => {
    if (!running || !appId) return undefined
    const id = setInterval(() => { load().catch(() => {}) }, 6000)
    return () => clearInterval(id)
  }, [running, appId, load])

  const way = useMemo(() => {
    const ways = Array.isArray(state.data.wayin?.ways) ? state.data.wayin.ways : []
    return ways.find((w) => w && w.app_id === appId) || null
  }, [state.data.wayin, appId])
  // Plan 037 Block 0: a hands-on/income job has no People step (it follows a strategy path, not people-finding); career
  // jobs keep the nine-step track for now. The kind comes from the campaign's own profiles read, never a name list.
  const profileKind = useMemo(() => {
    const list = state.data.profiles?.profiles ?? (Array.isArray(state.data.profiles) ? state.data.profiles : [])
    const id = role?.path ?? role?.profile ?? row?.profile ?? null
    return list.find((p) => p && p.id === id)?.kind ?? null
  }, [state.data.profiles, role, row])
  // Plan 037: people work is shown only where the job's playbook says people are core (or for legacy way-ins); a
  // strategy path with people_policy none/optional (cleaning, public sector, office bridge) has no People step.
  const strategyPeople = useMemo(() => {
    const list = Array.isArray(state.data.strategies?.strategies) ? state.data.strategies.strategies : []
    const id = role?.job_path?.strategy_id ?? null
    return id ? (list.find((x) => x && x.id === id)?.people_policy ?? null) : null
  }, [state.data.strategies, role])
  const showPeople = way !== null || (profileKind !== 'hands_on' && profileKind !== 'operator' && (!role?.job_path || strategyPeople === 'core'))
  const view = useMemo(() => jobView(role, row, [], way, { people: showPeople }), [role, row, way, showPeople])
  const askJobId = view?.appId || appId
  const askContext = view ? `A job · ${view.company}${view.role ? `, ${view.role}` : ''}` : ''
  const askJob = (facet = null, part = null) => jobRef(askJobId, facet, part)
  const askPart = (suffix) => (suffix ? `${askContext} · ${suffix}` : askContext)

  if (!appId) {
    return (
      <V3Frame title="" back="Jobs" onBack={() => goPlace('hj-jobs')} place="job" pageClass="jobpage">
        <p className="empty">No job was named. <button type="button" className="link" onClick={() => goPlace('hj-jobs')}>Back to Jobs</button></p>
      </V3Frame>
    )
  }

  // Stream B: a job opened from the hub goes back to it. Only for this job, so one opened later from Jobs says Jobs.
  const came = state.cameFrom && state.cameFrom.appId === appId && /^hj-[a-z]+$/.test(String(state.cameFrom.key || '')) ? state.cameFrom : null
  const backLabel = came ? (String(came.label || '').trim() || 'Back') : 'Jobs'
  const back = () => { if (came) { state.cameFrom = null; goPlace(came.key) } else goPlace('hj-jobs') }

  const runAction = async (action) => {
    if (busy || running) return
    setBusy(action.id); setActionError(null); setNote(null); setNoteRun(null)
    try {
      const out = await op({ op: action.op, app_id: appId })
      if (action.kind === 'task') {
        const sid = out?.sessionId
        const leadReady = action.op === 'lead_ready'
        const taskLabel = action.id === 'check' ? 'Checking it' : action.id === 'apply' ? 'Applying for it' : leadReady ? 'Getting the lead ready' : 'Getting it ready'
        if (sid) markJobTask(appId, { sessionId: sid, label: taskLabel, at: Date.now() })
        setNote(leadReady ? 'Hax is getting the lead ready. Watch it in Under the desk.' : action.id === 'apply' ? 'The track agent is applying for it. Watch it in Under the desk.' : 'The job\'s agent is on it. Watch it in Under the desk.')
        setNoteRun(sid || null)
        showUndo({
          text: leadReady ? 'Getting the lead ready.' : action.id === 'check' ? 'Checking it.' : action.id === 'apply' ? 'Applying for it.' : 'Getting it ready.',
          undo: async () => {
            if (sid && typeof runStop === 'function') { try { await runStop(sid) } catch (e) { console.warn('haxjobs: could not stop the task', e) } }
            markJobTask(appId, null)
            await Promise.all([load(), refreshGlobal()])
          },
        })
        refreshSoon()
      } else if (action.op === 'job_sent') {
        showUndo({ text: 'Marked as sent.', undo: async () => { await op({ op: 'job_unsent', app_id: appId }); await Promise.all([load(), refreshGlobal()]) } })
        setNote('Marked as sent. It is under Sent.')
        await Promise.all([load(), refreshGlobal()])
      } else if (action.op === 'job_aside') {
        showUndo({ text: 'Put aside.', undo: async () => { await op({ op: 'job_restore', app_id: appId }); await Promise.all([load(), refreshGlobal()]) } })
        setNote('Put aside.')
        await Promise.all([load(), refreshGlobal()])
      } else if (action.op === 'job_restore') {
        showUndo({ text: 'Brought back.', undo: async () => { await op({ op: 'job_aside', app_id: appId }); await Promise.all([load(), refreshGlobal()]) } })
        setNote('Brought back into play.')
        await Promise.all([load(), refreshGlobal()])
      } else {
        await Promise.all([load(), refreshGlobal()])
      }
    } catch (e) {
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: job action failed', e)
    } finally { setBusy(null) }
  }

  const startDispute = (step, gateId) => {
    setOpenDispute(step.key); setWords(''); setGate(gateId || step.failed?.[0]?.id || '')
    setActionError(null); setNote(null)
    // The form lives inside How Hax checked it; open that fold when the alert strip (outside it) starts the dispute.
    if (checksRef.current) checksRef.current.open = true
  }
  const submitDispute = async (step, event) => {
    event?.preventDefault()
    const text = words.trim()
    const chosen = step.failed.length ? (step.failed.some((g) => g.id === gate) ? gate : step.failed[0].id) : null
    if ((!chosen && !step.step) || !text || busy) return
    setBusy('dispute'); setActionError(null)
    try {
      if (chosen) await op({ op: 'check_dispute', app_id: appId, gate: chosen, words: text })
      else await op({ op: 'check_dispute', app_id: appId, check: step.step, words: text })
      setOpenDispute(null); setWords(''); setGate('')
      setNote('Your words are recorded. Hax will look again at that check.')
      await Promise.all([load(), refreshGlobal()])
    } catch (e) {
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not record the dispute', e)
    } finally { setBusy(null) }
  }

  const canDispute = (step) => step.showDispute
  const passed = view ? view.checks.steps.filter((s) => s.result.key === 'pass').length : 0
  const totalSteps = view ? view.checks.steps.length : 0
  const alert = view?.checks.alert
  const alertStep = alert ? view.checks.steps.find((s) => s.result.key === 'fail' && !s.contested) : null
  // 16 Dec, used as the owner: a check that got partway and stopped (a restart, a dropped connection) left the page
  // saying "Not checked yet" beside "2 of 12 passed". Say what happened and offer to finish it.
  const stoppedPartway = Boolean(view) && !running && !alert && view.actions.some((x) => x.id === 'check') && passed > 0
  const checksSummary = alert ? (/score|worth/i.test(`${alert.step || ''} ${alert.stepLabel || ''}`) ? 'Not worth applying' : `Stopped: ${alert.stepLabel}`) : view?.checks.contested ? 'Your words recorded' : totalSteps ? `${passed} of ${totalSteps} passed` : ''
  const showCheckFold = Boolean(view) && (totalSteps > 0 || view.actions.some((a) => a.id === 'check'))
  const fitRead = view ? fitForReading(view.fitText || view.assessText) : ''
  const whereApply = view?.applying.cards.find((c) => c.label === 'Where')?.value || ''
  const eventCount = view ? view.story.length + view.after.length : 0
  // Before it goes, the papers are what will be sent; once sent, what went with it.
  // A stop the alert below already names (which gate, why) is not said again as a flag.
  const standFlags = view ? view.flags.filter((f) => !(alert && /stop|gate/i.test(`${f.kind} ${f.label}`))) : []
  const papersHead = view && ['Sent', 'Replies'].includes(view.tabLabel) ? 'What was sent' : 'To send'
  // 037 Block 0: one status line, never a stage badge beside an equivalent sentence. On To decide statusLine yields
  // to the alert below; it says what Hax is doing while a check runs or stopped partway.
  const stateLine = statusLine(view, { running, stoppedPartway, passed, totalSteps })

  return (
    <V3Frame title="" back={backLabel} onBack={back} place="job" pageClass="jobpage">
      <style>{CSS_MAIL}</style>
      {error ? <div className="jobhead"><p className="job-alert" role="alert">{error}</p><button type="button" className="btn small" onClick={() => { setLoading(true); setRefreshKey((k) => k + 1) }}>Try again</button></div> : null}
      {!error && !role && loading ? <p className="empty-line">Reading the job…</p> : null}
      {view ? (
        <>
          <div className="jobhead" {...refAttrs(askJob(), askContext)}>
            <div className="jobhead-top">
              <span className="jobco">{view.company}</span>
            </div>
            <h1 className="job-title">{view.role}</h1>
            {view.headerFacts.length ? (
              <p className="job-facts">
                {view.headerFacts.map((f, i) => {
                  const key = slugKey(f.label, `fact-${i + 1}`)
                  return (
                    <React.Fragment key={`${key}-${i}`}>
                      {i ? ' · ' : null}
                      <span {...refAttrs(askJob('fact', key), askPart(`Fact: ${f.label}`))}>{f.value}</span>
                    </React.Fragment>
                  )
                })}
              </p>
            ) : null}
            {stateLine || standFlags.length ? (
              <div className="job-stand">
                {stateLine ? <span className="job-state" {...refAttrs(askJob('verdict'), askPart('Verdict'))}>{stateLine}</span> : null}
                {view.owner ? <span className="job-owner">Owned by {view.owner.id ? `${view.owner.name} agent` : 'Hax'}{view.jobPath ? ` · ${view.jobPath.strategy_id}` : ''}</span> : null}
                {standFlags.length ? (
                  <span className="job-flags">
                    {standFlags.map((f, i) => <span key={`${f.kind || f.label}-${i}`} className={`job-flag${f.hot ? ' is-hot' : ''}`}>{f.label}</span>)}
                  </span>
                ) : null}
              </div>
            ) : null}
            {alert ? (
              <div className="job-alert" role="note" {...refAttrs(askJob('verdict'), askPart('Verdict'))}>
                <Icon name="fail" size={15} />
                {/* 16 Dec, used as the owner: "The worth applying check looks wrong" read as a broken check. A low score is the
                    verdict; a gate is a requirement the job did not meet. Say which, plainly. */}
                <span>{alertWords(alert)}</span>
                {alertStep && canDispute(alertStep) ? <button type="button" className="link" onClick={() => startDispute(alertStep, alert.gate?.id)}>That&apos;s not right</button> : null}
              </div>
            ) : view.checks.contested ? (
              <p className="job-small">You said: “{view.checks.contested.words}” That check no longer stops it.</p>
            ) : null}
            <div className="job-acts">
              {running ? (
                <button type="button" className="v3-running" onClick={() => openDeskRun(runSid)} title="Open Under the desk" aria-label={`${runningLabel}… Open Under the desk`}>
                  <span className="jwork spin" aria-hidden="true" /> {runningLabel}…
                </button>
              ) : null}
              {view.actions.filter((a) => !(running && a.kind === 'task')).map((a) => (
                <button key={a.id} type="button" className={`btn${a.primary ? ' primary' : a.quiet ? ' quiet' : ''}`} disabled={Boolean(busy) || running || (a.id === 'sent' && busy === 'sent')} onClick={() => runAction(a)}>
                  {busy === a.id ? (a.kind === 'task' ? 'Starting…' : 'Working…') : a.id === 'check' && stoppedPartway ? 'Check it again' : a.label}
                </button>
              ))}
              {view.url ? <a className="btn quiet" href={view.url} target="_blank" rel="noreferrer noopener"><Icon name="external" size={13} /> Open the advert</a> : null}
            </div>
            {note ? (
              <p className="job-small" role="status">
                {noteRun && note.includes('Watch it in Under the desk')
                  ? <>{note.split('Watch it in Under the desk')[0]}<button type="button" className="link" onClick={() => openDeskRun(noteRun)}>Watch it in Under the desk</button>.</>
                  : note}
              </p>
            ) : null}
            {actionError ? <p className="job-alert" role="alert">{actionError}</p> : null}
          </div>

          {view.jobPath ? <JobPath path={view.jobPath} ownerName={view.owner?.name ?? null} ownerId={view.owner?.id ?? null} /> : null}
          {!view.jobPath && showPeople && way ? <JobPeople way={way} appId={appId} runStop={runStop} /> : null}

          <CaseCard
            hiringCase={role?.hiring_case}
            lead={role?.lead}
            busy={busy}
            running={running}
            onReady={() => runAction({ id: 'lead_ready', op: 'lead_ready', kind: 'task', label: 'Get it ready' })}
          />

          {view.papers.length ? (
            <section className="job-sec job-papers" aria-label={papersHead}>
              <div className="sec-head"><h2 className="h2">{papersHead}</h2></div>
              <div className="paper-chips">
                {view.papers.map((p) => {
                  const title = p.name === 'SEND.md' ? 'How to send it' : p.title
                  return (
                    <button type="button" className="paper-chip" key={p.name} title={`${p.name}${p.cut ? ' · cut at 200 kB' : ''}`} onClick={() => setPaper({ title, name: p.name, text: p.text || '' })} {...refAttrs(askJob('paper', p.name), askPart(`Paper: ${title}`))}>
                      <Icon name="file" size={14} /><span>{title}</span>
                    </button>
                  )
                })}
              </div>
            </section>
          ) : null}

          {view.mail.length ? (
            <section className="job-sec job-mail" aria-label="Email from your inbox">
              <div className="sec-head">
                <h2 className="h2">Email</h2>
                <span className="sec-note">{view.mail.length} {view.mail.length === 1 ? 'message' : 'messages'} from your inbox</span>
              </div>
              <ul className="job-mail-list">
                {(allMail ? view.mail : view.mail.slice(0, 3)).map((m) => (
                  <li key={m.id} className="job-mail-row">
                    <span className="jm-kind" data-kind={m.kind}>{m.kindLabel}</span>
                    <span className="jm-main">
                      <b>{m.subject}</b>
                      <span>
                        {m.fromName}{m.fromDomain ? ` · ${m.fromDomain}` : ''}
                        {m.attachments ? ` · ${m.attachments} attachment${m.attachments === 1 ? '' : 's'}` : ''}
                        {m.deadline ? ` · ${m.deadlineWhen || m.deadline}` : ''}
                      </span>
                    </span>
                    <time>{m.when}</time>
                    {m.url ? <a className="link jm-open" href={m.url} target="_blank" rel="noreferrer noopener">Open in Gmail <Icon name="external" size={12} /></a> : null}
                  </li>
                ))}
              </ul>
              {view.mail.length > 3 ? (
                <button type="button" className="link job-mail-more" onClick={() => setAllMail((v) => !v)}>
                  {allMail ? 'Show fewer' : `Show all ${view.mail.length} messages`}
                </button>
              ) : null}
            </section>
          ) : null}

          <div className="folds">
            <details className="fold" open>
              <summary><span className="fold-title">About this job</span><Icon name="chev" size={16} /></summary>
              <div className="fold-body" {...refAttrs(askJob('about'), askPart('About this job'))}>
                {view.aboutFacts.length ? (
                  <dl className="facts">
                    {view.aboutFacts.map((f, i) => <div key={`${slugKey(f.label, `fact-${i + 1}`)}-${i}`}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
                  </dl>
                ) : null}
                <div className="job-about-progress">
                  <div className="job-progress" title={`Step ${view.stepOf} of ${view.track.length}`} aria-label={`Stage: ${view.stageLabel}, step ${view.stepOf} of ${view.track.length}`}>
                    <div className="jp-bar" aria-hidden="true">{view.track.map((s) => <span key={s.id} className={s.state === 'done' ? 'done' : s.state === 'now' ? 'now' : ''} />)}</div>
                    <span className="jp-label">Step {view.stepOf} of {view.track.length}: {view.stageLabel}</span>
                  </div>
                </div>
              </div>
            </details>
            {fitRead ? (
              <details className="fold">
                <summary><span className="fold-title">Why it fits</span><Icon name="chev" size={16} /></summary>
                <div className="fold-body" {...refAttrs(askJob('reason'), askPart('Why it fits'))}>
                  <div className="fold-md"><Markdown text={fitRead} /></div>
                </div>
              </details>
            ) : null}
            {showCheckFold ? (
            <details className="fold" ref={checksRef}>
              <summary><span className="fold-title">How Hax checked it</span>{checksSummary ? <span className={`fold-sum${alert ? ' urgent-text' : ''}`}>{checksSummary}</span> : null}<Icon name="chev" size={16} /></summary>
              <div className="fold-body">
                {view.checks.steps.length ? (
                  <ul className="checks">
                    {view.checks.steps.map((s) => {
                      const open = openDispute === s.key
                      return (
                        <li key={s.key} className={s.result.key === 'fail' ? 'is-fail' : undefined} {...refAttrs(askJob('check', s.step || s.key), askPart(`Check: ${s.label}`))}>
                          <span className={`mk ${s.result.key === 'warn' ? 'wait' : s.result.key === 'fail' ? 'fail' : s.result.key === 'pass' ? 'pass' : s.result.key === 'note' ? 'note' : 'todo'}`} aria-hidden="true"><Icon name={MARK[s.result.key] || 'minus'} size={11} /></span>
                          <span className="check-main">
                            <b>{s.label} <span className="v3-check-res">{s.result.label}</span></b>
                            {s.detail ? <span>{s.detail}</span> : null}
                            {s.meta ? <span className="v3-check-meta">{s.meta}</span> : null}
                            {s.contested ? <span className="v3-contested"><b>Your words:</b> {s.contested}</span> : null}
                            {s.gates.length ? (
                              <ul className="v3-gates">
                                {s.gates.map((g) => (
                                  <li key={g.id} className={g.result.key === 'fail' ? 'is-fail' : undefined} {...refAttrs(askJob('gate', g.id), askPart(`Check: ${s.label} · Gate: ${g.label}`))}>
                                    <span><b>{g.label}</b> · {g.result.label}{g.detail ? ` · ${g.detail}` : ''}</span>
                                    {g.contested ? <span className="v3-contested"><b>Your words:</b> {g.contested}</span> : null}
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                            <span className="v3-check-acts">
                              {canDispute(s) ? <button type="button" className="link" onClick={() => startDispute(s, s.failed[0]?.id)}>That&apos;s not right</button> : null}
                              {s.record ? <details className="v3-record"><summary>Show the record</summary><pre>{s.record}</pre></details> : null}
                            </span>
                            {open && canDispute(s) ? (
                              <form className="v3-dispute" onSubmit={(e) => submitDispute(s, e)}>
                                {s.failed.length > 1 ? (
                                  <select aria-label="Which check is not right" value={gate} onChange={(e) => setGate(e.target.value)}>
                                    {s.failed.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                                  </select>
                                ) : null}
                                <input value={words} onChange={(e) => setWords(e.target.value)} placeholder="In your words: what is not right?" aria-label={`What is not right about ${s.label}`} maxLength={1000} />
                                <button type="submit" className="btn small primary" disabled={!words.trim() || Boolean(busy)}>{busy === 'dispute' ? 'Sending…' : 'Send to Hax'}</button>
                                <button type="button" className="btn small quiet" onClick={() => { setOpenDispute(null); setWords(''); setGate('') }}>Cancel</button>
                              </form>
                            ) : null}
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                ) : (
                  <div>
                    <p className="fold-p">{view.notChecked ? 'Not checked yet. Hax reads the advert into facts, checks the gates, your evidence and the score before anything is drafted.' : 'Hax kept no check record for this job; its notes predate the assess records.'}</p>
                    {view.actions.some((a) => a.id === 'check') ? <div className="job-acts"><button type="button" className="btn primary small" disabled={Boolean(busy) || running} onClick={() => runAction(view.actions.find((a) => a.id === 'check'))}>{busy === 'check' ? 'Starting…' : 'Check it'}</button></div> : null}
                  </div>
                )}
              </div>
            </details>
            ) : null}
            {view.applying.cards.length || view.applying.steps.length ? (
              <details className="fold">
                <summary><span className="fold-title">Applying</span>{whereApply ? <span className="fold-sum">{whereApply}</span> : null}<Icon name="chev" size={16} /></summary>
                <div className="fold-body" {...refAttrs(askJob('apply'), askPart('Applying'))}>
                  {view.applying.cards.length ? <dl className="facts">{view.applying.cards.map((c) => <div key={c.label}><dt>{c.label}</dt><dd>{c.value}</dd></div>)}</dl> : null}
                  {view.applying.steps.length ? (
                    <ul className="checks">
                      {view.applying.steps.map((s, i) => (
                        <li key={i}>
                          <span className={`mk ${s.key === 'pass' ? 'pass' : s.key === 'wait' ? 'wait' : s.key === 'warn' ? 'running' : 'todo'}`} aria-hidden="true"><Icon name={s.key === 'pass' ? 'check' : s.key === 'warn' ? 'clock' : s.key === 'wait' ? 'wait' : 'minus'} size={11} /></span>
                          <span className="check-main"><b>{s.text}</b><span>{s.label}</span></span>
                          {s.when ? <time>{s.when}</time> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </details>
            ) : null}
            {view.story.length || view.after.length ? (
              <details className="fold">
                <summary><span className="fold-title">History and runs</span><span className="fold-sum">{eventCount} {eventCount === 1 ? 'event' : 'events'}</span><Icon name="chev" size={16} /></summary>
                <div className="fold-body" {...refAttrs(askJob('story'), askPart('History and runs'))}>
                  <ul className="checks history">
                    {view.story.map((s, i) => <li key={`s${i}`}><span className="mk note" aria-hidden="true"><Icon name="minus" size={11} /></span><span className="check-main"><b>{s.text}</b></span><time>{s.when}</time></li>)}
                    {view.after.map((a, i) => <li key={`a${i}`}><span className="mk note" aria-hidden="true"><Icon name="minus" size={11} /></span><span className="check-main"><b>{a.text || a.kind}</b></span><time>{a.when}</time></li>)}
                  </ul>
                </div>
              </details>
            ) : null}
            {view.postingText ? (
              <details className="fold">
                <summary><span className="fold-title">The advert</span><Icon name="chev" size={16} /></summary>
                <div className="fold-body" {...refAttrs(askJob('paper', 'posting.md'), askPart('The advert'))}><div className="fold-md"><Markdown text={postingForReading(view.postingText)} /></div></div>
              </details>
            ) : null}
          </div>
        </>
      ) : null}
      {paper ? (
        <div className="scrim scrim-doc anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPaper(null) }}>
          <aside className="doc-sheet anim" role="dialog" aria-modal="true" aria-label={paper.title}>
            <div className="doc-head">
              <div className="doc-head-main"><span className="doc-head-ic"><Icon name="file" size={14} /></span><div><h2>{paper.title}</h2><p>{paper.name} · this job’s folder</p></div></div>
              <div className="doc-actions"><button type="button" className="iconbtn" onClick={() => setPaper(null)} aria-label="Close the paper"><Icon name="close" size={14} /></button></div>
            </div>
            <div className="doc-body"><div className="doc-paper" {...refAttrs(askJob('paper', paper.name), askPart(`Paper: ${paper.title}`))}><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '').trim()} /></div></div>
            <div className="doc-foot"><span><Icon name="lock" size={12} /> Prepared inside your folder. Nothing is sent from here.</span></div>
          </aside>
        </div>
      ) : null}
    </V3Frame>
  )
}

export default JobPage
