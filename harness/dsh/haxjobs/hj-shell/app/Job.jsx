import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Icon } from './proto/Icon.jsx'
import { Markdown } from './markdown.jsx'
import { useApp, go } from './store.js'
import { loadJobs, loadRole, op } from './live.js'
import { people as appPeople, lines as appLines } from './data.js'
import {
  JOB_TAB_IDS, TASK_NOTE, afterEvents, applyingCards, applyingSteps, assessSteps, assessSummary,
  canCheck, canGetReady, canMarkSent, canWalk, claimCounts, contestedWords, endedLabel, failedGates, outPapers,
  paperOf, parseSendFields, personRows, recordOf, rolePathName, safeUrl, shapeFacts, shapeJobs, stageN, stepLabel, stepMeta,
  stepResult, storyLines, trackSteps, whenText,
} from './jobs.js'

const PAGES = [
  { id: 'overview', label: 'Overview' },
  { id: 'checked', label: 'How Hax checked it' },
  { id: 'papers', label: 'What goes out' },
  { id: 'applying', label: 'Applying' },
  { id: 'after', label: 'After' },
]

const EMPTY_ROLE = {}

/**
 * Plan 032 S4: A job. One job through the whole chain, on reads alone: the header, the track, the state and four facts,
 * then Overview, How Hax checked it, What goes out, Applying and After, with People and What happened beside it.
 */
export function JobPage({ select }) {
  const { id } = useParams()
  const appId = typeof id === 'string' ? id : ''
  useApp()
  const [role, setRole] = useState(null)
  const [row, setRow] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [tab, setTab] = useState('overview')
  const [note, setNote] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [busy, setBusy] = useState(null)
  const timers = useRef([])
  const seq = useRef(0)
  const appRef = useRef(appId)
  appRef.current = appId

  const clearTimers = useCallback(() => {
    for (const timer of timers.current) clearTimeout(timer)
    timers.current = []
  }, [])
  useEffect(() => () => clearTimers(), [clearTimers])

  const load = useCallback(async () => {
    const ticket = ++seq.current
    if (!appId) {
      if (ticket === seq.current) {
        setRole(null)
        setRow(null)
        setError('No job was named.')
        setLoading(false)
      }
      return
    }
    try {
      const read = await loadRole(appId)
      if (ticket !== seq.current) return
      if (!read || typeof read !== 'object' || Array.isArray(read)) throw new Error('This job could not be read right now.')
      if (typeof read.error === 'string' && !read.app_id && !read.stage) throw new Error(read.error)
      const next = { ...read, app_id: read.app_id || appId }
      setRole(next)
      setError(null)
      // The role read carries the job row's fields. When the path or the facts are absent, look the row up in its tab.
      const hasPath = Boolean(next.path_name || next.path)
      const hasFacts = Array.isArray(next.facts) && next.facts.length > 0
      if (!hasPath || !hasFacts) {
        const tabName = typeof next.tab === 'string' && JOB_TAB_IDS.includes(next.tab) ? next.tab : 'new'
        try {
          const snap = shapeJobs(await loadJobs(tabName))
          if (ticket === seq.current) setRow(snap.rows.find((r) => r && r.app_id === appId) || null)
        } catch {
          if (ticket === seq.current) setRow(null)
        }
      } else {
        setRow(null)
      }
    } catch (e) {
      if (ticket !== seq.current) return
      setRole(null)
      setRow(null)
      setError(String(e?.message ?? e) || 'This job could not be read right now.')
    } finally {
      if (ticket === seq.current) setLoading(false)
    }
  }, [appId])

  useEffect(() => {
    clearTimers()
    seq.current += 1
    setRole(null)
    setRow(null)
    setError(null)
    setNote(null)
    setActionError(null)
    setBusy(null)
    setTab('overview')
    setLoading(true)
    load()
  }, [appId, load, clearTimers])

  const refreshSoon = useCallback(() => {
    clearTimers()
    const again = () => { load() }
    timers.current.push(setTimeout(again, 5000))
    timers.current.push(setTimeout(again, 14000))
  }, [clearTimers, load])

  const runTask = async (opName, body = {}) => {
    if (!appId || busy) return
    const startedApp = appId
    setActionError(null)
    setBusy(opName)
    try {
      await op({ op: opName, app_id: appId, ...body })
      if (appRef.current !== startedApp) return
      setNote(TASK_NOTE)
      refreshSoon()
    } catch (e) {
      if (appRef.current !== startedApp) return
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: job action failed', e)
    } finally {
      if (appRef.current === startedApp) setBusy(null)
    }
  }

  const runInstant = async (opName, body = {}, done = '') => {
    if (!appId || busy) return
    const startedApp = appId
    setActionError(null)
    setBusy(opName)
    try {
      await op({ op: opName, app_id: appId, ...body })
      if (appRef.current !== startedApp) return
      setNote(done || null)
      await load()
    } catch (e) {
      if (appRef.current !== startedApp) return
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: job action failed', e)
    } finally {
      if (appRef.current === startedApp) setBusy(null)
    }
  }

  const runContest = async (gate, words) => {
    if (!appId || busy) return false
    const startedApp = appId
    setActionError(null)
    setBusy('contest_gate')
    try {
      const out = await op({ op: 'contest_gate', app_id: appId, gate, words })
      if (appRef.current !== startedApp) return true
      if (out?.sessionId || out?.task || out?.op_kind === 'task') {
        setNote(TASK_NOTE)
        refreshSoon()
      } else {
        setNote(null)
        await load()
      }
      return true
    } catch (e) {
      if (appRef.current !== startedApp) return false
      setActionError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not contest a gate', e)
      return false
    } finally {
      if (appRef.current === startedApp) setBusy(null)
    }
  }

  const pathName = useMemo(() => rolePathName(role, row, appLines), [role, row, appLines])
  const facts = useMemo(() => shapeFacts(role, row), [role, row])
  const steps = useMemo(() => assessSteps(role), [role])
  const outList = useMemo(() => outPapers(role), [role])
  const claims = useMemo(() => claimCounts(role), [role])
  const sendPaper = useMemo(() => {
    const paper = paperOf(role, 'SEND.md')
    if (paper && typeof paper.text === 'string') return paper
    if (typeof role?.pack?.send === 'string' && role.pack.send) return { name: 'SEND.md', text: role.pack.send }
    return null
  }, [role])
  const sendFields = useMemo(() => (sendPaper ? parseSendFields(sendPaper.text) : []), [sendPaper])
  const fitPaper = useMemo(() => paperOf(role, 'fit.md'), [role])
  const assessPaper = useMemo(() => paperOf(role, 'assess.md'), [role])
  const postingPaper = useMemo(() => paperOf(role, 'posting.md'), [role])
  const applying = role?.applying && typeof role.applying === 'object' && !Array.isArray(role.applying) ? role.applying : null
  const applyingInfo = useMemo(() => applyingCards(applying), [applying])
  const applySteps = useMemo(() => applyingSteps(applying), [applying])
  const afterList = useMemo(() => afterEvents(role), [role])
  const peopleList = useMemo(() => personRows(role?.people, appPeople), [role, appPeople])
  const story = useMemo(() => storyLines(role), [role])
  const interview = useMemo(() => paperOf(role, 'interview.md'), [role])

  const backTab = typeof role?.tab === 'string' && JOB_TAB_IDS.includes(role.tab)
    ? role.tab
    : (typeof row?.tab === 'string' && JOB_TAB_IDS.includes(row.tab) ? row.tab : 'new')
  const backPath = `/roles/${backTab}`
  const viewText = (fitPaper && typeof fitPaper.text === 'string' && fitPaper.text.trim() && fitPaper.text) ||
    (assessPaper && typeof assessPaper.text === 'string' && assessPaper.text.trim() && assessPaper.text) || ''
  const foundRole = role?.stage === 'found'
  const notChecked = foundRole && steps.length === 0
  const noRecords = !foundRole && steps.length === 0
  const summary = !viewText && !notChecked && !noRecords ? assessSummary(role?.assess, steps) : ''
  const stateText = (typeof role?.state === 'string' && role.state.trim()) ||
    (typeof row?.answer === 'string' && row.answer.trim()) || ''
  const ended = role?.ended && typeof role.ended === 'object' ? role.ended : null
  const endedWords = ended ? endedLabel(ended) : ''
  const endedWhen = ended && ended.on ? whenText(ended.on) : ''
  const track = trackSteps(role || EMPTY_ROLE)
  const displayCompany = (typeof role?.company === 'string' && role.company) || (typeof row?.company === 'string' && row.company) || 'This employer'
  const displayRole = (typeof role?.role === 'string' && role.role) || (typeof row?.role === 'string' && row.role) || appId
  const tabCounts = { checked: steps.length, papers: outList.length, applying: applySteps.length, after: afterList.length }

  return (
    <div className="hx-job">
      <button type="button" className="hx-job-back" onClick={() => go(backPath, select)}>
        <Icon name="back" size={14} />
        <span>Jobs</span>
      </button>
      {error ? (
        <div className="hx-job-error">
          <p className="hx-job-alert" role="alert">{error}</p>
          <button type="button" className="btn small" onClick={() => { setLoading(true); load() }}>Try again</button>
        </div>
      ) : null}
      {!error && !role && loading ? <p className="hx-job-note" role="status">Reading the job…</p> : null}
      {!error && !role && !loading ? <p className="hx-job-note">No job was named.</p> : null}
      {role ? (
        <div className="hx-job-layout">
          <div className="hx-job-main">
            <div className="hx-job-head">
              <div className="hx-job-head-main">
                <div className="hx-job-co">
                  <span className="hx-job-co-name">{displayCompany}</span>
                  {pathName ? <><span className="hx-job-sep" aria-hidden="true">·</span><span className="hx-job-path">{pathName}</span></> : null}
                </div>
                <h2 className="hx-job-title">{displayRole}</h2>
              </div>
              {safeUrl(role.url) ? (
                <a className="hx-job-ext" href={safeUrl(role.url)} target="_blank" rel="noreferrer noopener">
                  Open the advert <Icon name="external" size={13} />
                </a>
              ) : null}
            </div>
            <ol className="hx-job-track" aria-label="Where it stands">
              {track.map((step) => (
                <li key={step.id} className={`is-${step.state}`} aria-current={step.state === 'now' ? 'step' : undefined}>{step.label}</li>
              ))}
            </ol>
            {ended ? <p className="hx-job-ended" role="status">Ended: {endedWords}{endedWhen ? ` · ${endedWhen}` : ''}</p> : null}
            <section className="hx-job-standing" aria-label="Where it stands">
              {stateText ? <p className="hx-job-state">{stateText}</p> : null}
            </section>
            {facts.length ? (
              <div className="hx-job-cards" aria-label="The facts">
                {facts.map((fact) => (
                  <div className="hx-job-fact" key={fact.label}><small>{fact.label}</small><b>{fact.value}</b></div>
                ))}
              </div>
            ) : null}
            <div className="hx-job-tabs" role="tablist" aria-label="About this job">
              {PAGES.map((page) => {
                const count = page.id === 'overview' ? 0 : (tabCounts[page.id] || 0)
                return (
                  <button
                    key={page.id}
                    type="button"
                    role="tab"
                    aria-selected={tab === page.id}
                    className={`hx-job-tab${tab === page.id ? ' on' : ''}`}
                    onClick={() => setTab(page.id)}
                  >
                    <span>{page.label}</span>
                    {count > 0 ? <span className="hx-job-tab-n">{count}</span> : null}
                  </button>
                )
              })}
            </div>
            {note ? <p className="hx-job-tasknote" role="status">{note}</p> : null}
            {actionError ? <p className="hx-job-alert" role="alert">{actionError}</p> : null}
            <div className="hx-job-pane" role="tabpanel" aria-label={PAGES.find((p) => p.id === tab)?.label || 'Overview'}>
              {tab === 'overview' ? (
                <OverviewTab role={role} viewText={viewText} summary={summary} posting={postingPaper} notChecked={notChecked} noRecords={noRecords} busy={busy} runTask={runTask} runInstant={runInstant} />
              ) : null}
              {tab === 'checked' ? (
                <CheckedTab role={role} steps={steps} notChecked={notChecked} noRecords={noRecords} busy={busy} runTask={runTask} runInstant={runInstant} runContest={runContest} />
              ) : null}
              {tab === 'papers' ? (
                <PapersTab role={role} outList={outList} claims={claims} sendFields={sendFields} busy={busy} runTask={runTask} />
              ) : null}
              {tab === 'applying' ? (
                <ApplyingTab role={role} cards={applyingInfo} steps={applySteps} busy={busy} runTask={runTask} runInstant={runInstant} />
              ) : null}
              {tab === 'after' ? (
                <AfterTab role={role} events={afterList} people={peopleList} interview={interview} select={select} />
              ) : null}
            </div>
          </div>
          <aside className="hx-job-side" aria-label="Around this job">
            <SideRail people={peopleList} story={story} select={select} />
          </aside>
        </div>
      ) : null}
    </div>
  )
}

function OverviewTab({ role, viewText, summary, posting, notChecked, noRecords, busy, runTask, runInstant }) {
  return (
    <div className="hx-job-overview">
      {notChecked ? (
        <div className="hx-job-notchecked">
          <p className="hx-job-lead">Not checked yet</p>
          <p className="hx-job-pane-note">Hax checks it against your record and your rules before anything is drafted. Nothing is sent without your say.</p>
          {canCheck(role) ? (
            <div className="hx-job-acts">
              <button type="button" className="btn primary small" disabled={Boolean(busy)} onClick={() => runTask('check_role')}>{busy === 'check_role' ? 'Checking…' : 'Check it'}</button>
              <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => runInstant('not_for_me', {}, 'Put aside.')}>Not for me</button>
            </div>
          ) : null}
        </div>
      ) : viewText ? (
        <div className="hx-job-view"><Markdown text={viewText} /></div>
      ) : summary ? (
        <div className="hx-job-summary"><p className="hx-job-summary-text">{summary}</p></div>
      ) : noRecords ? (
        <p className="hx-job-pane-note">Hax kept no check record for this job; its notes predate the assess records.</p>
      ) : (
        <p className="hx-job-pane-note">Hax has not written a view of this job yet.</p>
      )}
      {posting && typeof posting.text === 'string' && posting.text.trim() ? (
        <details className="hx-job-fold">
          <summary>The advert</summary>
          <div className="hx-job-fold-body"><Markdown text={posting.text} /></div>
        </details>
      ) : null}
    </div>
  )
}

function CheckedTab({ role, steps, notChecked, noRecords, busy, runTask, runInstant, runContest }) {
  const [openStep, setOpenStep] = useState(null)
  const [words, setWords] = useState('')
  const [gate, setGate] = useState('')

  if (notChecked) {
    return (
      <div className="hx-job-notchecked">
        <p className="hx-job-lead">Not checked yet</p>
        <p className="hx-job-pane-note">Checking runs in code: the advert saved and read into facts, a second blind reader, legitimacy, what kind of work it is, your gates, your evidence for each duty, a score, three reasons against, and a fresh review.</p>
        {canCheck(role) ? (
          <div className="hx-job-acts">
            <button type="button" className="btn primary small" disabled={Boolean(busy)} onClick={() => runTask('check_role')}>{busy === 'check_role' ? 'Checking…' : 'Check it'}</button>
            <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => runInstant('not_for_me', {}, 'Put aside.')}>Not for me</button>
          </div>
        ) : null}
      </div>
    )
  }
  if (noRecords || !steps.length) {
    return (
      <div className="hx-job-checked">
        <p className="hx-job-pane-note">Hax kept no check record for this job; its notes predate the assess records.</p>
      </div>
    )
  }

  const submit = async (failed) => {
    const chosen = failed.some((g) => g.id === gate) ? gate : (failed[0]?.id || '')
    const text = words.trim()
    if (!chosen || !text) return
    const ok = await runContest(chosen, text)
    if (ok) {
      setOpenStep(null)
      setWords('')
      setGate('')
    }
  }

  return (
    <div className="hx-job-checked">
      <p className="hx-job-checked-by">Each step is a record, and a stopped step can be corrected.</p>
      <ol className="hx-job-chain">
        {steps.map((step, index) => {
          const key = `${step.step || 'step'}-${index}`
          const res = stepResult(step)
          const gates = Array.isArray(step.gates) ? step.gates.filter((g) => g && typeof g === 'object') : []
          const failed = failedGates(step)
          const stopped = res.key === 'fail'
          const meta = stepMeta(step)
          const contested = contestedWords(step)
          const record = recordOf(step)
          const open = openStep === key
          const showContest = stopped && failed.length > 0
          return (
            <li key={key} className={`hx-job-step is-${res.key}`}>
              <span className="hx-job-symbol" aria-hidden="true">{res.glyph}</span>
              <div className="hx-job-step-body">
                <div className="hx-job-step-head">
                  <span className="hx-job-step-label">{stepLabel(step)}</span>
                  <span className="hx-job-step-res">{res.label}</span>
                </div>
                {step.detail ? <span className="hx-job-step-detail">{step.detail}</span> : null}
                {meta ? <div className="hx-job-step-meta">{meta}</div> : null}
                {contested ? <p className="hx-job-contested"><b>Your words:</b> {contested}</p> : null}
                {gates.length ? (
                  <ul className="hx-job-gates">
                    {gates.map((item, gateIndex) => {
                      const result = stepResult(item)
                      const gateWords = contestedWords(item)
                      return (
                        <li key={`${item.gate || gateIndex}`} className={`hx-job-gate${result.key === 'fail' ? ' is-fail' : ''}`}>
                          <span className="hx-job-gate-name">{item.label || item.gate || 'Gate'}</span>
                          <span className="hx-job-gate-res">{result.label}</span>
                          {item.detail ? <span className="hx-job-gate-detail">{item.detail}</span> : null}
                          {gateWords ? <span className="hx-job-contested"><b>Your words:</b> {gateWords}</span> : null}
                        </li>
                      )
                    })}
                  </ul>
                ) : null}
                {showContest || record ? (
                  <div className="hx-job-step-acts">
                    {showContest ? (
                      <button
                        type="button"
                        className="btn small"
                        disabled={Boolean(busy)}
                        onClick={() => { setOpenStep(open ? null : key); setWords(''); setGate(failed[0]?.id || '') }}
                      >That's not right</button>
                    ) : null}
                    {record ? (
                      <details className="hx-job-record">
                        <summary>Show the record</summary>
                        <pre className="hx-job-record-pre">{record}</pre>
                      </details>
                    ) : null}
                  </div>
                ) : null}
                {open && showContest ? (
                  <form className="hx-job-contest" onSubmit={(event) => { event.preventDefault(); submit(failed) }}>
                    {failed.length > 1 ? (
                      <select aria-label="Which gate is not right" value={gate} onChange={(event) => setGate(event.target.value)}>
                        {failed.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                      </select>
                    ) : null}
                    <input
                      value={words}
                      onChange={(event) => setWords(event.target.value)}
                      placeholder="In your words: what is not right?"
                      aria-label={`What is not right about ${stepLabel(step)}`}
                      maxLength={1000}
                    />
                    <button type="submit" className="btn small primary" disabled={!words.trim() || Boolean(busy)}>{busy === 'contest_gate' ? 'Sending…' : 'Send to Hax'}</button>
                    <button type="button" className="btn small quiet" onClick={() => { setOpenStep(null); setWords(''); setGate('') }}>Cancel</button>
                  </form>
                ) : null}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function PapersTab({ role, outList, claims, sendFields, busy, runTask }) {
  if (!outList.length) {
    return (
      <div className="hx-job-papers-empty">
        <p className="hx-job-pane-note">Nothing is packed yet. Get it ready, and Hax drafts the answers and any cover note from your record, tailors your CV to one page, and lists every field the form will ask, with who answers it. Nothing is sent.</p>
        {canGetReady(role) ? (
          <div className="hx-job-acts">
            <button type="button" className="btn primary small" disabled={Boolean(busy)} onClick={() => runTask('onboard_pack')}>{busy === 'onboard_pack' ? 'Getting it ready…' : 'Get it ready'}</button>
          </div>
        ) : null}
      </div>
    )
  }
  const showWho = sendFields.some((field) => field.who)
  const whoClass = (who) => (who === 'only you' ? ' is-you' : who === 'you confirm' ? ' is-confirm' : '')
  return (
    <div className="hx-job-papers">
      {outList.map((paper) => (
        <details key={paper.file} className="hx-job-paper">
          <summary>
            <span className="hx-job-paper-title">{paper.title}</span>
            <span className="hx-job-paper-file">{paper.file}</span>
          </summary>
          <div className="hx-job-paper-body">
            {paper.cut ? <p className="hx-job-hint">This paper is cut here; the rest is in its file in the pack.</p> : null}
            <Markdown text={paper.text} />
          </div>
        </details>
      ))}
      <h3 className="hx-job-sub">Where each claim comes from</h3>
      {claims.length ? (
        <>
          <p className="hx-job-pane-note">{claims.length} {claims.length === 1 ? 'source' : 'sources'} named in the claim tags of these papers.</p>
          <ul className="hx-job-claims">
            {claims.map((claim) => (
              <li key={claim.path} className="hx-job-claim"><code>{claim.path}</code><span className="hx-job-claim-n">{claim.count}</span></li>
            ))}
          </ul>
        </>
      ) : <p className="hx-job-pane-note">No claim tags in these papers.</p>}
      {sendFields.length ? (
        <>
          <h3 className="hx-job-sub">Every form field, and who answers it</h3>
          <div className="hx-job-tablewrap">
            <table className="hx-job-table">
              <thead>
                <tr><th>Field</th><th>Answer</th>{showWho ? <th>Who answers</th> : null}</tr>
              </thead>
              <tbody>
                {sendFields.map((field, index) => (
                  <tr key={`${index}-${field.field}`}>
                    <td>{field.field}</td>
                    <td>{field.answer || 'Not given'}</td>
                    {showWho ? <td className={`who${whoClass(field.who)}`}>{field.who || 'Not set'}</td> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : null}
    </div>
  )
}

function ApplyingTab({ role, cards, steps, busy, runTask, runInstant }) {
  const walk = canWalk(role)
  const sent = canMarkSent(role)
  const hasBlock = cards.length > 0 || steps.length > 0
  const emptyNote = role.ended
    ? 'This job has ended, so nothing is being filled.'
    : walk
      ? 'Nothing has been filled yet. Walk me through it, and Hax fills the form in your browser, reads every field back, and stops before Submit. Only you press it.'
      : stageN(role) < 5
        ? 'Nothing is being filled yet. Once it is packed, Hax fills the form in your browser, reads every field back, and stops before Submit. Only you press it.'
        : 'There is no fill record for this application here.'
  return (
    <div className="hx-job-applying">
      {cards.length ? (
        <div className="hx-job-cards">
          {cards.map((card) => (
            <div className="hx-job-fact" key={card.label}><small>{card.label}</small><b>{card.value}</b></div>
          ))}
        </div>
      ) : null}
      {steps.length ? (
        <ol className="hx-job-chain">
          {steps.map((step, index) => (
            <li key={`${index}-${step.text}`} className={`hx-job-step is-${step.key}`}>
              <span className="hx-job-symbol" aria-hidden="true">{step.glyph}</span>
              <div className="hx-job-step-body">
                <div className="hx-job-step-head">
                  <span className="hx-job-step-label">{step.text || 'Step'}</span>
                  <span className="hx-job-step-res">{step.label}</span>
                </div>
                {step.when ? <div className="hx-job-step-meta">{step.when}</div> : null}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {!hasBlock ? <p className="hx-job-pane-note">{emptyNote}</p> : null}
      {walk || sent ? (
        <>
          <div className="hx-job-acts">
            {walk ? <button type="button" className="btn primary small" disabled={Boolean(busy)} onClick={() => runTask('walk_application')}>{busy === 'walk_application' ? 'Starting…' : 'Walk me through it'}</button> : null}
            {sent ? <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => runInstant('mark_sent', {}, 'Marked as sent.')}>{busy === 'mark_sent' ? 'Marking…' : 'I sent it'}</button> : null}
          </div>
          <p className="hx-job-hint">
            {walk ? 'Walk me through it opens the form in your browser; Hax fills what your record knows, asks you for the rest, and reads every field back. Only you press Submit.' : ''}
            {walk && sent ? ' ' : ''}
            {sent ? 'I sent it records that you pressed Submit on the site; it does not send anything.' : ''}
          </p>
        </>
      ) : null}
    </div>
  )
}

function AfterTab({ role, events, people, interview, select }) {
  const ended = role.ended && typeof role.ended === 'object' ? role.ended : null
  const endedWords = ended ? endedLabel(ended) : ''
  const endedWhen = ended && ended.on ? whenText(ended.on) : ''
  const empty = !events.length && !people.length && !interview && !ended
  return (
    <div className="hx-job-after">
      {ended ? <p className="hx-job-ended" role="status">Ended: {endedWords}{endedWhen ? ` · ${endedWhen}` : ''}</p> : null}
      {events.length ? (
        <ul className="hx-job-after-list">
          {events.map((event, index) => (
            <li key={`${index}-${event.when}-${event.kind}`} className="hx-job-after-item">
              <span className="hx-job-after-when">{event.when}</span>
              <div className="hx-job-after-body">
                {event.kind ? <span className="hx-job-after-kind">{event.kind}</span> : null}
                {event.text ? <p className="hx-job-after-text">{event.text}</p> : null}
                {event.fields.length ? (
                  <dl className="hx-job-after-fields">
                    {event.fields.map((field) => (
                      <React.Fragment key={field.label}>
                        <dt>{field.label}</dt>
                        <dd>{field.value}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : null}
      {people.length ? <PeopleList people={people} select={select} label="People on this job" /> : null}
      {interview && typeof interview.text === 'string' && interview.text.trim() ? (
        <details className="hx-job-paper">
          <summary>
            <span className="hx-job-paper-title">Interview preparation</span>
            <span className="hx-job-paper-file">interview.md</span>
          </summary>
          <div className="hx-job-paper-body"><Markdown text={interview.text} /></div>
        </details>
      ) : null}
      {empty ? (
        <p className="hx-job-pane-note">{stageN(role) < 5 ? 'Nothing after sending yet. Once it is sent, replies, interview preparation and how it ended appear here.' : 'Nothing recorded after sending yet. Replies, interview preparation and how it ended appear here as they come in.'}</p>
      ) : null}
    </div>
  )
}

function PeopleList({ people, select, label = 'People' }) {
  return (
    <section className="hx-job-people-box" aria-label={label}>
      <h3 className="hx-job-sub">People</h3>
      <div className="hx-job-people">
        {people.map((person) => (
          <button
            key={person.id}
            type="button"
            className="hx-job-person"
            onClick={() => go(`/p/${encodeURIComponent(person.id)}`, select)}
          >
            <Icon name="person" size={15} />
            <span className="hx-job-person-text">
              <span className="hx-job-person-name">{person.name}</span>
              {person.sub ? <span className="hx-job-person-sub">{person.sub}</span> : null}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}

function SideRail({ people, story, select }) {
  return (
    <>
      {people.length ? <PeopleList people={people} select={select} /> : null}
      {story.length ? (
        <section className="hx-job-side-box" aria-label="What happened">
          <h3 className="hx-job-side-head">What happened</h3>
          <ol className="hx-job-story">
            {story.map((item, index) => (
              <li key={`${index}-${item.when}-${item.text}`} className="hx-job-story-item">
                <time className="hx-job-story-when">{item.when}</time>
                <span className="hx-job-story-text">{item.text}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
      <section className="hx-job-side-box" aria-label="Talk about it">
        <h3 className="hx-job-side-head">Talk about it</h3>
        <p className="hx-job-side-note">Talk about this job with Hax in Your search.</p>
        <button type="button" className="hx-job-side-link" onClick={() => go('/', select)}>Open Your search</button>
      </section>
    </>
  )
}
