// Plan 033 S4, redrawn in Plan 047 (owner, 24 December: "no particular structure, so many redundancies"): A job, each thing
// said once. Top: what it is. Then one panel for where it stands, what is next and the buttons. Below, two columns: why it
// suits the person and one story that joins Hax's record with the emails; the papers and facts beside it. Hax's working
// notes (the plan, the checks, the case, the advert) wait behind one row at the foot, closed until asked for.
import { Who } from '../Bot.jsx'
import { calledName, whoHas } from '../agent-chats.js'
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, goPlace, markJobTask, markRunStopped, openDeskRun, openJob } from './store.js'
import { loadRole, loadJobs, op } from '../live.js'
import { sessionRows } from './team.js'
import { JOB_TAB_IDS, afterEvents, shapeJobs } from '../jobs.js'
import { alertWords, jobView, statusLine, checkCount, fitForReading, postingForReading, unscored } from './job.js'
import { jobStory, nextStep } from './jobs-view.js'
import { refreshJobs, runJobAction } from './job-actions.js'
import { FitReasons } from './JobDeck.jsx'
import { PaperSheet, paperTitle } from './PaperSheet.jsx'
import { CaseCard } from './JobCase.jsx'
import { JobPeople } from './JobPeople.jsx'
import { jobRef, refAttrs, slugKey } from './ask.js'
import { plainWords } from './plain.js'
import { openPlan } from '../plan.js'
import CSS_JOBS from './jobs-page.css'

const MARK = { pass: 'check', fail: 'fail', warn: 'wait', note: 'minus', skip: 'minus', todo: 'minus' }
/** How much of the story shows before Show all. */
const STORY_MOST = 6

/** What a check found, in a few words. The case against is told in full higher up the page, so here it is only counted. */
function checkWords(step) {
  const words = unscored(step.detail).replace(/^All (\d+) gates pass$/, 'It meets all $1').replace(/\s*\(\d(?:\.\d+)?\)/g, '')
  if (words === step.label) return ''
  return step.step === 'against' ? words.replace(/[,;:]? the largest.*$/i, '') : words
}

/** Hax's steps for this job, with who does each. The approval's own wording stays in the record. */
function PlanSteps({ path, agentCalled }) {
  const word = { pending: 'To do', agent: 'Under way', waiting_owner: 'Waiting on you', done: 'Done', blocked: 'Blocked', skipped: 'Not needed' }
  const by = (a) => (['owner', 'you'].includes(String(a || '').toLowerCase()) ? 'You' : agentCalled)
  return (
    <div className="jp-note">
      <ol className="jp-plan">
        {path.steps.map((s) => (
          <li key={s.id} className={`is-${s.status || 'pending'}`}>
            <span>{word[s.status] ?? word.pending}</span>
            <div><b>{plainWords(s.label)}</b> <em>{by(s.actor)}{s.approval ? ', with your yes' : ''}</em>{s.note ? <p>{plainWords(s.note)}</p> : null}</div>
          </li>
        ))}
      </ol>
      {path.contacts?.length ? <p className="job-small">People on this path: {path.contacts.map((c) => `${c.name || c.id}${c.role ? ` (${c.role})` : ''}`).join(', ')}</p> : null}
    </div>
  )
}

/** This job's place in the plan the person agreed. The plan's own page has the rest. */
function InPlan({ plan }) {
  const steps = plan.steps.filter((s) => s.status !== 'not_tracked')
  return (
    <div className="jp-note">
      <p>This job follows your plan <button type="button" className="link" onClick={() => { openPlan(plan.id); goPlace('hj-hax') }}>{plan.title}</button></p>
      <ol className="jp-plan">
        {steps.map((s) => <li key={s.id} className={`is-${s.status === 'done' ? 'done' : s.blocked_run ? 'blocked' : 'pending'}`}><span>{s.status === 'done' ? 'Done' : s.blocked_run ? 'Blocked' : 'To do'}</span><div><b>{s.label}</b> <em>{s.who === 'you' ? 'You' : 'Hax'}{s.yes ? ', with your yes' : ''}</em>{s.run ? <small> Run {s.run.id} ({s.run.status})</small> : null}{s.blocked_run ? <p>{s.blocked_run.says}</p> : null}</div></li>)}
      </ol>
    </div>
  )
}

const OWN_ACTION = { job_get_ready: 'Get it ready', job_apply: 'Apply for me', prepare_role: 'Prepare this role', check_role: 'Check this role', onboard_pack: 'Get it ready', walk_application: 'Walk me through it', prepare_interview: 'Prepare me', lead_ready: 'Get the lead ready', way_start: 'Start the way in', way_change: 'Change the way in', way_ask: 'Ask Hax about it', person_ask: 'Ask Hax about them' }

/** Plan 058: the person's own request for this one role, kept apart from the plan. */
function OwnRequests({ list }) {
  if (!list?.length) return null
  return (
    <div className="jp-note">
      <p>You asked Hax to do this for this role, outside your plans:</p>
      <ul className="checks">
        {list.map((r) => <li key={r.id}><b>{OWN_ACTION[r.action] ?? String(r.action ?? 'Work').replace(/_/g, ' ')}</b> <em>{r.status}{r.actions ? `, ${r.actions} recorded ${r.actions === 1 ? 'action' : 'actions'}` : ''}</em>{r.outcome ? <p>{r.outcome}</p> : null}</li>)}
      </ul>
    </div>
  )
}

export function JobPage({ runStop, useSessions, useWorkspaces, useSessionStatus, workspace }) {
  const state = useV3()
  const appId = state.jobAppId || ''
  const has = whoHas(state.data, appId)
  const [role, setRole] = useState(null)
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [openDispute, setOpenDispute] = useState(null)
  const [words, setWords] = useState('')
  const [gate, setGate] = useState('')
  const [paper, setPaper] = useState(null)
  const [allStory, setAllStory] = useState(false)
  const [behind, setBehind] = useState(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const closePaper = useCallback(() => setPaper(null), [])
  const timers = useRef([])
  const seq = useRef(0)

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
  const refreshGlobal = refreshJobs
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
    setRole(null); setRow(null); setError(null); setNote(null); setActionError(null); setBusy(null); setOpenDispute(null); setWords(''); setGate(''); setPaper(null); setAllStory(false); setBehind(null)
    setLoading(true)
    load()
  }, [appId, load, clearTimers, refreshKey])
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
  // Plan 037: people work is shown only where the job's strategy says people are core (or for legacy way-ins); a
  // strategy path with people_policy none/optional (cleaning, public sector, office bridge) has no People step.
  const strategyPeople = useMemo(() => {
    const list = Array.isArray(state.data.strategies?.strategies) ? state.data.strategies.strategies : []
    const id = role?.job_path?.strategy_id ?? null
    return id ? (list.find((x) => x && x.id === id)?.people_policy ?? null) : null
  }, [state.data.strategies, role])
  // Plan 058: the agreed strategy says whether people are part of this job (or an old way-in is still readable). No
  // profile-kind fallback opens people work for a job with no agreed strategy.
  const showPeople = way !== null || role?.people_work === true || strategyPeople === 'core'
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

  // Owner, 25 December: "there should've been a way to cancel these stuff". Stop what Hax is doing, or drop what it made.
  const stopWork = async () => {
    if (busy || !runSid || typeof runStop !== 'function') return
    setBusy('stop'); setActionError(null); setNote(null)
    try {
      await runStop(runSid)
      markJobTask(appId, null); markRunStopped(runSid, true)
      setNote('Stopped. What Hax had already done is kept.')
      await Promise.all([load(), refreshGlobal()])
    } catch (e) {
      setActionError('That did not stop. Try again.')
      console.warn('haxjobs: could not stop the work on this job', e)
    } finally { setBusy(null) }
  }
  const discard = async (paper = null) => {
    if (busy || running) return
    setBusy('discard'); setActionError(null); setNote(null)
    try {
      await runJobAction({ id: 'discard', op: 'prep_discard', kind: 'instant', ...(paper ? { paper: paper.name } : {}) }, appId, { after: load })
      setPaper(null)
    } catch (e) {
      setPaper(null); setActionError(String(e?.message ?? '').trim() || 'That did not finish. Try again when you can.')
      console.warn('haxjobs: could not discard', e)
    } finally { setBusy(null) }
  }
  const bringBack = async () => {
    if (busy || running) return
    setBusy('back'); setActionError(null); setNote(null)
    try { await runJobAction({ id: 'back', op: 'prep_restore', kind: 'instant' }, appId, { after: load }) } catch (e) {
      setActionError(String(e?.message ?? '').trim() || 'That did not finish. Try again when you can.')
      console.warn('haxjobs: could not bring the papers back', e)
    } finally { setBusy(null) }
  }
  const runAction = async (action) => {
    if (busy || running) return
    setBusy(action.id); setActionError(null); setNote(null)
    try {
      await runJobAction(action, appId, { runStop, after: load })
      if (action.kind === 'task') refreshSoon()
    } catch (e) {
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: job action failed', e)
    } finally { setBusy(null) }
  }

  const startDispute = (step, gateId) => {
    setOpenDispute(step.key); setWords(''); setGate(gateId || step.failed?.[0]?.id || '')
    setActionError(null); setNote(null)
    // The form lives with the checks; show them when the alert at the top starts the dispute.
    setBehind('checks')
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
  const { passed, shown: shownSteps, all: totalSteps } = checkCount(view)
  const alert = view?.checks.alert
  const alertStep = alert ? view.checks.steps.find((s) => s.result.key === 'fail' && !s.contested) : null
  // 16 Dec, used as the owner: a check that got partway and stopped (a restart, a dropped connection) left the page
  // saying "Not checked yet" beside "2 of 12 passed". Say what happened and offer to finish it.
  const stoppedPartway = Boolean(view) && !running && !alert && view.actions.some((x) => x.id === 'check') && passed > 0
  const fitRead = view ? fitForReading(view.fitText || view.assessText) : ''
  const fitPlain = view?.fit ?? { good: [], worry: [], unknown: [], shown: false }
  // Before it goes, the papers are what will be sent; once sent, what went with it.
  // A stop the alert below already names (which gate, why) is not said again as a flag.
  const standFlags = view ? view.flags.filter((f) => f.kind !== 'past_72h' && !(alert && /stop|gate/i.test(`${f.kind} ${f.label}`))) : []
  const papersHead = view && ['Sent', 'Replies'].includes(view.tabLabel) ? 'What was sent' : 'To send'
  const out = Boolean(view) && ['Sent', 'Replies'].includes(view.tabLabel)
  const next = view && !view.ended ? nextStep(view.jobPath) : null
  const story = view ? jobStory({ story: view.story, after: afterEvents(role), mail: view.mail }) : []
  // The person's own answer to an offer, noted here as in Needs you. Nothing is sent to the employer.
  const answered = view?.offerAnswer ? `You ${view.offerAnswer === 'accepted' ? 'accepted' : 'turned down'} the offer.` : story.some((e) => e.text === 'You accepted the offer') && view.stageLabel === 'Offer' ? 'You accepted the offer.' : ''
  // 037 Block 0: one status line, never a stage badge beside an equivalent sentence.
  const stateLine = answered || statusLine(view, { running, stoppedPartway, passed, totalSteps })
  const offerOpen = Boolean(view) && !view.ended && !answered && view.stageLabel === 'Offer'
  const answerOffer = async (answer) => {
    setBusy('offer'); setActionError(null)
    try { await op({ op: 'offer_answer', app_id: appId, answer }); await Promise.all([load(), refreshGlobal()]) } catch (e) { console.warn('haxjobs: the offer answer was not kept', e); setActionError('That did not finish. Try again when you can.') } finally { setBusy(null) }
  }
  const agentCalled = has ? calledName(has) : 'Hax'
  const theCase = Boolean(role?.hiring_case?.case) || Boolean(role?.lead)
  // The case leads the page of a recruiter's lead until it has gone; for any other job it is one of the notes behind it.
  const caseFirst = theCase && Boolean(view?.lead) && !out
  const planSteps = Boolean(view?.jobPlan) || view?.jobPath?.steps?.length > 0 || (view?.ownerRequests?.length ?? 0) > 0
  const notes = view ? [
    fitRead && (out || !fitPlain.shown) ? ['fit', 'Why Hax chose it'] : null,
    planSteps ? ['plan', view.jobPlan ? 'In your plan' : view.ownerRequests?.length ? 'Your request' : 'Steps'] : null,
    totalSteps || view.actions.some((a) => a.id === 'check') ? ['checks', shownSteps ? `Checks, ${passed} of ${shownSteps} passed` : 'Checks'] : null,
    theCase && !caseFirst ? ['case', 'The case'] : null,
    view.applying.cards.length || view.applying.steps.length ? ['applying', out ? 'How it was applied for' : 'How to apply'] : null,
    fitRead && fitPlain.shown && !out ? ['fit', 'In full'] : null,
    view.postingText ? ['advert', 'The advert'] : null,
  ].filter(Boolean) : []

  const onLeadReady = () => runAction({ id: 'lead_ready', op: 'lead_ready', kind: 'task', label: 'Get it ready' })
  const checksList = !view ? null : view.checks.steps.length ? (
  <ul className="checks">
    {view.checks.steps.filter((s) => s.result.key !== 'todo').map((s) => {
      const open = openDispute === s.key
      return (
        <li key={s.key} className={s.result.key === 'fail' ? 'is-fail' : undefined} {...refAttrs(askJob('check', s.step || s.key), askPart(`Check: ${s.label}`))}>
          <span className={`mk ${s.result.key === 'warn' ? 'wait' : s.result.key === 'fail' ? 'fail' : s.result.key === 'pass' ? 'pass' : s.result.key === 'note' ? 'note' : 'todo'}`} aria-hidden="true"><Icon name={MARK[s.result.key] || 'minus'} size={11} /></span>
          <span className="check-main">
            <b>{s.label}{s.result.key === 'pass' ? <span className="jp-sr"> {s.result.label}</span> : <em> {s.result.label}</em>}</b>
            {checkWords(s) ? <span>{checkWords(s)}</span> : null}
            {s.contested ? <span className="v3-contested"><b>Your words:</b> {s.contested}</span> : null}
            {s.gates.some((g) => g.result.key !== 'pass') ? (
              <ul className="v3-gates">
                {s.gates.filter((g) => g.result.key !== 'pass').map((g) => (
                  <li key={g.id} className={g.result.key === 'fail' ? 'is-fail' : undefined} {...refAttrs(askJob('gate', g.id), askPart(`Check: ${s.label} · Gate: ${g.label}`))}>
                    <span><b>{g.label}</b> · {g.result.label}{g.detail ? ` · ${g.detail}` : ''}</span>
                    {g.contested ? <span className="v3-contested"><b>Your words:</b> {g.contested}</span> : null}
                  </li>
                ))}
              </ul>
            ) : null}
            <span className="v3-check-acts">
              {canDispute(s) ? <button type="button" className="link" onClick={() => startDispute(s, s.failed[0]?.id)}>That&apos;s not right</button> : null}
              {s.record ? <details className="v3-record"><summary>Show the record</summary>{s.meta ? <p>{s.meta}</p> : null}<pre>{s.record}</pre></details> : null}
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
)

  return (
    <V3Frame title="" back={backLabel} onBack={back} place="job" pageClass="jp" about={askJobId && askContext ? { ref: askJob(), label: askContext } : null}>
      <style>{CSS_JOBS}</style>
      {error ? <div><p className="job-alert" role="alert">{error}</p><button type="button" className="btn small" onClick={() => { setLoading(true); setRefreshKey((k) => k + 1) }}>Try again</button></div> : null}
      {!error && !role && loading ? <p className="empty-line">Reading the job…</p> : null}
      {view ? (
        <>
          <header className="jp-head" {...refAttrs(askJob(), askContext)}>
            <p className="jp-co">{view.company}{has ? <Who agent={has} named /> : null}</p>
            <h1 className="job-title">{view.role}</h1>
            {view.headerFacts.length ? (
              <p className="jp-facts">
                {view.headerFacts.map((f, i) => { const key = slugKey(f.label, `fact-${i + 1}`); return <span key={`${key}-${i}`} {...refAttrs(askJob('fact', key), askPart(`Fact: ${f.label}`))}>{f.value}</span> })}
              </p>
            ) : null}
          </header>

          <section className={`jp-now${alert ? ' is-stopped' : ''}`} aria-label="Where it stands">
            <ol className="jp-track" aria-label={`Step ${view.stepOf} of ${view.track.length}: ${view.stageLabel}`}>
              {view.track.map((s) => <li key={s.id} className={`is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}><i aria-hidden="true" /><span>{s.label}</span></li>)}
            </ol>
            <div className="jp-say">
              <div {...refAttrs(askJob('verdict'), askPart('Verdict'))}>
                <h2>{alert ? alertWords(alert) : stateLine}</h2>
                {next && !running && !(next.yours && view.actions.some((a) => a.primary)) ? <p className={next.yours ? 'is-yours' : undefined}><b>{next.yours ? 'Your turn:' : 'Next:'}</b> {plainWords(next.label)}{next.yours ? '' : `. ${agentCalled} does this${next.asks ? ' and asks you first' : ''}`}.</p> : null}
                {view.checks.contested ? <p>You said: “{view.checks.contested.words}” That check no longer stops it.</p> : null}
                {standFlags.length ? <p className="jp-flags">{standFlags.map((f, i) => <span key={`${f.kind || f.label}-${i}`} className={f.hot ? 'is-hot' : undefined}>{f.label}</span>)}</p> : null}
              </div>
              <div className="jp-acts">
                {running ? (
                  <button type="button" className="v3-running" onClick={() => openDeskRun(runSid)} title="Watch it work" aria-label={`${runningLabel}… Watch it work`}><span className="jwork spin" aria-hidden="true" /> {runningLabel}…</button>
                ) : null}
                {running && runSid && typeof runStop === 'function' ? <button type="button" className="btn quiet" disabled={Boolean(busy)} onClick={stopWork}><Icon name="stop" size={12} /> {busy === 'stop' ? 'Stopping…' : 'Stop'}</button> : null}
                {view.actions.filter((a) => !(running && a.kind === 'task')).map((a) => (
                  <button key={a.id} type="button" className={`btn${a.primary ? ' primary' : a.quiet ? ' quiet' : ''}`} disabled={Boolean(busy) || running} onClick={() => runAction(a)}>
                    {busy === a.id ? (a.kind === 'task' ? 'Starting…' : 'Working…') : a.id === 'check' && stoppedPartway ? 'Check it again' : a.label}
                  </button>
                ))}
                {offerOpen ? <><button type="button" className="btn quiet" disabled={Boolean(busy)} onClick={() => answerOffer('declined')}>I turned it down</button><button type="button" className="btn primary" disabled={Boolean(busy)} onClick={() => answerOffer('accepted')}>I accepted it</button></> : null}
                {alertStep && canDispute(alertStep) ? <button type="button" className="btn quiet" onClick={() => startDispute(alertStep, alert.gate?.id)}>That&apos;s not right</button> : null}
              </div>
            </div>
            {view.linked.map((l) => <button key={l.appId} type="button" className="jp-linked" onClick={() => openJob(l.appId)} title={l.reason || undefined}>{l.words} <Icon name="arrow" size={12} /></button>)}
            {note ? <p className="job-small" role="status">{note}</p> : null}
            {actionError ? <p className="job-alert" role="alert">{actionError}</p> : null}
          </section>

          <div className="jp-cols">
            <div className="jp-main">
              {caseFirst ? <CaseCard hiringCase={role?.hiring_case} lead={role?.lead} busy={busy} running={running} onReady={onLeadReady} /> : null}
              {fitPlain.shown && !out ? (
                <section className="jb-sec" {...refAttrs(askJob('reason'), askPart('Why it fits'))}><header><h2>Is it right for you?</h2></header><FitReasons fit={fitPlain} /></section>
              ) : null}
              {!view.jobPath && showPeople && way ? <JobPeople way={way} appId={appId} runStop={runStop} /> : null}
              {story.length ? (
                <section className="jb-sec" {...refAttrs(askJob('story'), askPart('What has happened'))}>
                  <header><h2>What has happened</h2>{story.length > STORY_MOST ? <button type="button" className="link" onClick={() => setAllStory((v) => !v)}>{allStory ? 'Show less' : `Show all ${story.length}`}</button> : null}</header>
                  <ol className="jp-story">
                    {(allStory ? story : story.slice(0, STORY_MOST)).map((e) => (
                      <li key={e.key} className={e.mail ? 'is-mail' : undefined}>
                        <time>{e.when}</time>
                        <span className="jp-dot" aria-hidden="true">{e.mail ? <Icon name="mail" size={12} /> : null}</span>
                        <span className="jp-what"><b>{e.text}</b>{e.mail ? <span>{e.more}{e.from ? `, from ${e.from}` : ''}{e.deadline ? `. ${e.deadline}` : ''}</span> : null}</span>
                        {e.url ? <a className="link" href={e.url} target="_blank" rel="noreferrer noopener">Open in Gmail</a> : null}
                      </li>
                    ))}
                  </ol>
                </section>
              ) : null}
            </div>
            <aside className="jp-side" aria-label="About this job">
              {view.papers.length ? (
                <section aria-label={papersHead}>
                  <h3>{papersHead}</h3>
                  {view.papers.map((p) => <button type="button" className="jp-paper" key={p.name} onClick={() => setPaper({ ...p, title: paperTitle(p) })} {...refAttrs(askJob('paper', p.name), askPart(`Paper: ${paperTitle(p)}`))}><Icon name="file" size={14} />{paperTitle(p)}</button>)}
                  {view.discard.all && !running ? <button type="button" className="link jp-drop" disabled={Boolean(busy)} onClick={() => discard()}>{busy === 'discard' ? 'Discarding…' : 'Discard these'}</button> : null}
                </section>
              ) : null}
              {view.discard.back && !running ? <p className="jp-dropped">{view.discard.back.words} <button type="button" className="link" disabled={Boolean(busy)} onClick={bringBack}>{busy === 'back' ? 'Bringing back…' : view.discard.back.one ? 'Bring it back' : 'Bring them back'}</button></p> : null}
              <section {...refAttrs(askJob('about'), askPart('About this job'))}>
                <h3>About</h3>
                <dl>{view.aboutFacts.map((f, i) => <div key={`${slugKey(f.label, `fact-${i + 1}`)}-${i}`}><dt>{f.label}</dt><dd>{f.value}</dd></div>)}</dl>
                {view.url ? <a className="link" href={view.url} target="_blank" rel="noreferrer noopener">Open the advert <Icon name="external" size={12} /></a> : null}
              </section>
            </aside>
          </div>

          {notes.length ? (
            <section className="jp-behind" aria-label="Hax’s notes">
              <div className="jp-tabs" role="group" aria-label="Hax’s notes on this job">
                <span>Hax’s notes</span>
                {notes.map(([id, label]) => <button key={id} type="button" aria-pressed={behind === id} onClick={() => setBehind(behind === id ? null : id)}>{label}</button>)}
              </div>
              {behind === 'plan' ? <><OwnRequests list={view.ownerRequests} />{view.jobPlan ? <InPlan plan={view.jobPlan} /> : view.jobPath ? <PlanSteps path={view.jobPath} agentCalled={agentCalled} /> : null}</> : null}
              {behind === 'checks' ? <div className="jp-note" {...refAttrs(askJob('check'), askPart('Checks'))}>{checksList}</div> : null}
              {behind === 'case' ? <CaseCard hiringCase={role?.hiring_case} lead={role?.lead} busy={busy} running={running} onReady={onLeadReady} /> : null}
              {behind === 'fit' ? <div className="jp-note">{fitPlain.shown && out ? <FitReasons fit={fitPlain} /> : null}<div className="fold-md"><Markdown text={fitRead} /></div></div> : null}
              {behind === 'applying' ? (
                <div className="jp-note" {...refAttrs(askJob('apply'), askPart('Applying'))}>
                  {view.applying.cards.length ? <dl className="facts">{view.applying.cards.map((c) => <div key={c.label}><dt>{c.label}</dt><dd>{c.value}</dd></div>)}</dl> : null}
                  <ul className="checks">
                    {view.applying.steps.map((s, i) => (
                      <li key={i}>
                        <span className={`mk ${s.key === 'pass' ? 'pass' : s.key === 'wait' ? 'wait' : s.key === 'warn' ? 'running' : 'todo'}`} aria-hidden="true"><Icon name={s.key === 'pass' ? 'check' : s.key === 'warn' ? 'clock' : s.key === 'wait' ? 'wait' : 'minus'} size={11} /></span>
                        <span className="check-main"><b>{s.text}</b><span>{s.label}</span></span>
                        {s.when ? <time>{s.when}</time> : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {behind === 'advert' ? <div className="jp-note" {...refAttrs(askJob('paper', 'posting.md'), askPart('The advert'))}><div className="fold-md"><Markdown text={postingForReading(view.postingText)} /></div></div> : null}
            </section>
          ) : null}
        </>
      ) : null}
      <PaperSheet paper={paper} onClose={closePaper} busy={busy === 'discard'} onDiscard={paper && !running && view?.discard.alone.includes(paper.name) ? discard : null} attrs={paper ? refAttrs(askJob('paper', paper.name), askPart(`Paper: ${paper.title}`)) : {}} />
    </V3Frame>
  )
}

export default JobPage
