// Plan 047, widened for Plan 059: the job card follows the Kimi job shape: the real topline, status, employer row,
// summary, facts, fit notes, papers and the real buttons. The words come from the job's own record through the same
// reads and rules as Jobs and A job; every press is the same app op as the button there. A card from an earlier day
// still works, because it shows the job as it is now, not as it was then.
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { CardHead, useFold } from './Fold.jsx'
import { Who } from '../Bot.jsx'
import { whoHas } from '../agent-chats.js'
import { getV3, markJobTask, openDeskRun, openJob, useV3 } from './store.js'
import { FitReasons, useRole } from './JobDeck.jsx'
import { PaperSheet, paperTitle } from './PaperSheet.jsx'
import { LATER, runJobAction } from './job-actions.js'
import { chatJob } from './chat-job.js'

/** What decides the job and the buttons. Shared by the card and an opened row of a list. */
function Body({ id, view, again }) {
  const task = useV3().jobTasks?.[id] ?? null
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [paper, setPaper] = useState(null)
  const job = chatJob(view)
  const papers = (view.papers ?? []).filter((p) => p.name !== 'SEND.md')
  const was = useRef(null)
  // While Hax works on it the card reads the job again, and lets go of the task once the job has moved.
  useEffect(() => {
    if (!task) { was.current = null; return undefined }
    was.current ??= job.mark
    const timer = setInterval(async () => {
      const next = await again()
      if (next && chatJob(next).mark !== was.current) markJobTask(id, null)
    }, 7000)
    return () => clearInterval(timer)
  }, [Boolean(task), id])
  const act = async (action) => {
    if (busy) return
    setBusy(action.id); setError(null)
    try { await runJobAction(action, id, { after: again }) } catch (e) { console.warn('haxjobs: job action failed', e); setError('That did not finish. Try again when you can.') } finally { setBusy(null) }
  }
  const { yes, no, later } = job
  return (
    <>
      {job.reasons ? <FitReasons fit={job.reasons} /> : null}
      {papers.length ? (
        <div className="hjj-papers">
          <h4>Papers in your pack</h4>
          {papers.map((p) => <button key={p.name} type="button" className="hjj-paper" onClick={() => setPaper({ ...p, title: paperTitle(p) })}><Icon name="file" size={14} /><span>{paperTitle(p)}</span><Icon name="eye" size={15} /></button>)}
        </div>
      ) : null}
      {error ? <p className="hjf-alert" role="alert">{error}</p> : null}
      {task || yes || no || later ? (
      <footer className="hjj-foot">
        {task ? <button type="button" className="hjj-run" onClick={() => openDeskRun(task.sessionId)} title="Watch it work"><span className="hjj-dot" aria-hidden="true" />{task.label}…</button> : null}
        <span className="hjj-acts">
          {!task && no ? <button type="button" className="hjf-btn quiet" disabled={Boolean(busy)} onClick={() => act(no)}>{no.label}</button> : null}
          {!task && later ? <button type="button" className="hjf-btn ghost" disabled={Boolean(busy)} onClick={() => act(LATER)}>Later</button> : null}
          {!task && yes ? <button type="button" className={`hjf-btn ${['restore', 'not_later'].includes(yes.id) ? 'ghost' : 'primary'}`} disabled={Boolean(busy)} onClick={() => act(yes)}>{busy === yes.id && yes.kind === 'task' ? 'Starting…' : yes.label}</button> : null}
          {!yes ? <button type="button" className="hjf-btn ghost" onClick={() => openJob(id)}>Open the job</button> : null}
        </span>
      </footer>
      ) : null}
      <PaperSheet paper={paper} onClose={() => setPaper(null)} />
    </>
  )
}

const Facts = ({ facts }) => facts.length ? <p className="hjj-facts">{facts.map((f) => <span key={f.text} className={f.soon ? 'is-soon' : undefined}>{f.text}</span>)}</p> : null
const initialsOf = (name = '') => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
const Employer = ({ view, where }) => <div className="hjj-employer"><span className="hjj-employer-mark" aria-hidden="true">{initialsOf(view.company) || '•'}</span><span><strong>{view.company || 'Unknown employer'}</strong>{where ? <small>{where}</small> : null}</span></div>
const Waiting = () => <div className="hjj-wait" aria-label="Reading the job"><i /><i /></div>

/** One job in the chat in the Kimi job card shape, with the real record and buttons. */
export function ChatJob({ id, kind = 'role' }) {
  const [view, again] = useRole(id)
  const [open, fold] = useFold(`job:${id}`)
  const has = whoHas(getV3().data, id)
  const job = view ? chatJob(view) : null
  if (view === false) return <div className="hjf hjf-card hjj" data-hj-live="" data-hj-fence={kind} data-hj-card={`job:${id}`}><p className="hjf-note">This job is not in your search any more.</p></div>
  return (
    <article className="hjf hjf-card hjj" data-hj-live="" data-hj-fence={kind} data-hj-card={`job:${id}`} aria-label={view ? `${view.role} at ${view.company}` : 'A job'}>
      {view ? (
        <>
          <CardHead over={<><span>Job</span><i aria-hidden="true">·</i><span>Hax</span>{has ? <Who agent={has} named /> : null}</>} status={job ? { label: job.short, tone: view.ended ? 'off' : 'quiet', state: !view.ended && /^to decide/i.test(job.short) ? 'pending' : undefined } : null} title={view.role} name={`${view.role} at ${view.company}`} onTitle={() => openJob(id)} titleHint="Open the job" open={open} onFold={fold}>
            <Employer view={view} where={job?.where} />
            {job?.summary ? <p className="hjj-sum">{job.summary}</p> : null}
            <Facts facts={job?.facts ?? []} />
          </CardHead>
          {open ? <Body id={id} view={view} again={again} /> : null}
        </>
      ) : <Waiting />}
    </article>
  )
}

function Row({ id, open, onToggle }) {
  const [view, again] = useRole(id)
  const task = useV3().jobTasks?.[id] ?? null
  if (view === false) return null
  const job = view ? chatJob(view) : null
  return (
    <li className={open ? 'is-open' : undefined}>
      <button type="button" className="hjj-row" aria-expanded={open} onClick={onToggle} disabled={!view}>
        <span>
          <b>{view ? view.role : 'Reading the job…'}</b>
          {view ? <em>{[view.company, ...job.facts.map((f) => f.text)].join(' · ')}</em> : null}
        </span>
        {task ? <i>{task.label}</i> : job && !job.ask ? <i>{job.short}</i> : null}
        <Icon name="chev" size={14} className={open ? 'is-up' : ''} />
      </button>
      {open && view ? <div className="hjj-open"><Body id={id} view={view} again={again} /></div> : null}
    </li>
  )
}

/** A few jobs Hax picked: each opens where it is and is answered there, one at a time. */
export function ChatJobs({ title, ids, kind = 'roles' }) {
  const [open, setOpen] = useState(null)
  return (
    <section className="hjf hjf-card hjj hjj-list" data-hj-live="" data-hj-fence={kind} data-hj-card={`jobs:${ids.join(',')}`} aria-label={title}>
      <h3>{title}</h3>
      <ul>{ids.map((id) => <Row key={id} id={id} open={open === id} onToggle={() => setOpen(open === id ? null : id)} />)}</ul>
    </section>
  )
}
