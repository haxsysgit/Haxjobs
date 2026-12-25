// A person, the same wherever they show (owner, 2026-12-15: the same person and the same actions in Network and on
// A job). The status sentence and next step, the actions, the opener, about them and how to reach them, and the
// compact row that opens in place. On A job the actions are the job's own ops (way_*, with the job id); elsewhere they
// act by contact (person_*). Both move the person and any job they are tied to the same way.
import React, { useState } from 'react'
import { op } from '../live.js'
import { reloadV3, openDeskRun } from './store.js'
import { showUndo } from './undo.js'
import { Icon } from './icons.jsx'
import { CHANNEL_LABELS } from './network.js'
import { statusOf, personStory, rowWord, initials, day, dueWords, whyWords, wayStep, WAY_STEPS } from './networkView.js'
import CSS_PERSON from './person.css'

export { CSS_PERSON }

const RELOAD = ['wayin', 'people', 'holds', 'roles', 'jobsNew', 'jobs', 'today', 'foryou']
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
const SOCIALS = [['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['x', 'X'], ['site', 'Website']]

/** How to reach someone: their email (a guess is marked), their socials and the best way in, in plain labels. */
export function Routes({ reach }) {
  if (!reach) return null
  const { email, socials = {}, best_label: best, why } = reach
  const links = SOCIALS.filter(([key]) => socials[key])
  if (!email && !links.length && !best) return null
  return (
    <div className="pp-routes">
      {best ? (
        <>
          <span className="pp-rlabel">Best way</span>
          <span title={why ? capital(why) : undefined}>{best}</span>
        </>
      ) : null}
      {email ? (
        <>
          <span className="pp-rlabel">Email</span>
          <span>
            <a href={`mailto:${email.address}`}>{email.address}</a>
            {email.guessed ? <span className="pp-tag" title="Worked out from the company's pattern, not found written down">a guess</span> : null}
            {email.source ? <> <a className="pp-rsrc" href={email.source} target="_blank" rel="noreferrer noopener">where it was found</a></> : null}
          </span>
        </>
      ) : null}
      {links.length ? (
        <>
          <span className="pp-rlabel">Online</span>
          <span>{links.map(([key, label], i) => <React.Fragment key={key}>{i ? ' · ' : ''}<a href={socials[key]} target="_blank" rel="noreferrer noopener">{label}</a></React.Fragment>)}</span>
        </>
      ) : null}
    </div>
  )
}

/**
 * The one line that matters now (owner, 2026-12-15: too much text at a glance): their next step and when, the due in
 * red when late. The row already says where they stand, so no sentence repeats it.
 */
export function PersonNext({ person, today }) {
  if (person.binned) return <p className="pp-next">In the bin.</p>
  if (person.stageKey === 'closed') return <p className="pp-next">Closed.</p>
  if (!person.next?.action) return null
  const when = person.due ? dueWords(person.due, today) : ''
  const action = person.next.action.charAt(0).toUpperCase() + person.next.action.slice(1)
  return (
    <p className="pp-next" title={statusOf(person, today).head}>
      <span>{action}</span>
      {when ? <span className="pp-due">{when}</span> : null}
    </p>
  )
}

/** Where the two of you stand, in one sentence. A reply is kept as a day only, so it says so and gives the way to read it. */
export function PersonStands({ person, today }) {
  if (person.binned || person.stageKey === 'closed') return null
  const linkedin = person.reach?.socials?.linkedin
  return (
    <p className="pp-stands">
      {statusOf(person, today).head}
      {person.stageKey === 'talking' ? <> What they wrote is not saved here{linkedin ? <>. <a className="link" href={linkedin} target="_blank" rel="noreferrer noopener">Open their LinkedIn</a></> : '.'}</> : null}
    </p>
  )
}

/** Why they matter, what they posted or built and how they were found, folded: read when wanted, not on arrival. */
export function PersonMore({ person }) {
  const story = personStory(person)
  const research = person.research || []
  if (!person.why && !research.length && !story) return null
  return (
    <details className="pp-more">
      <summary>More about them<Icon name="chev" size={14} /></summary>
      {whyWords(person.why) ? <p className="pp-body">{capital(whyWords(person.why))}</p> : null}
      {research.map((r, i) => (
        <p key={i} className="pp-body">{r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}{r.on ? <span className="pp-rsrc"> · {day(r.on)}</span> : null}</p>
      ))}
      {story ? <p className="pp-quiet">{story}</p> : null}
    </details>
  )
}

/** One closed fold with how to reach them, the step they are on, why they matter and their story. */
export function PersonAbout({ person, today = '' }) {
  const step = wayStep(person)
  const story = personStory(person)
  const research = person.research || []
  if (!person.reach && !person.why && !research.length && !story && !step) return null
  return (
    <details className="fold pp-about">
      <summary><span className="fold-title">About them</span><Icon name="chev" size={16} /></summary>
      <div className="fold-body">
        {step ? (
          <div className="job-progress pp-step" title={`Step ${step} of ${WAY_STEPS.length}`} aria-label={`Step ${step} of ${WAY_STEPS.length}: ${WAY_STEPS[step - 1].label}`}>
            <div className="jp-bar" aria-hidden="true">{WAY_STEPS.map((s, i) => <span key={s.id} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''} />)}</div>
            <span className="jp-label">Step {step} of {WAY_STEPS.length}: {WAY_STEPS[step - 1].label}</span>
          </div>
        ) : null}
        {person.reach ? <Routes reach={person.reach} /> : null}
        {whyWords(person.why) ? <p className="pp-body">{capital(whyWords(person.why))}</p> : null}
        {research.map((r, i) => (
          <p key={i} className="pp-body">{r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}{r.on ? <span className="pp-rsrc"> · {day(r.on)}</span> : null}</p>
        ))}
        {story ? <p className="pp-quiet">{story}</p> : null}
      </div>
    </details>
  )
}

/** The opener for the person who goes first, with the channel and its reason. */
export function PersonOpener({ plan, forJob = '' }) {
  if (!plan || (!plan.opener && !plan.why)) return null
  const channel = CHANNEL_LABELS[plan.channel] || ''
  const reason = plan.openerReason || plan.why || ''
  return (
    <>
      {forJob || channel ? <p className="pp-sub">{[forJob, channel].filter(Boolean).join(' · ')}</p> : null}
      {plan.opener ? <blockquote className="pp-opener">{plan.opener}</blockquote> : <p className="pp-quiet">No opener yet. Hax writes one before the first step.</p>}
      {reason ? (
        <details className="pp-more pp-reason">
          <summary>Why them first</summary>
          <p className="pp-quiet">{reason}</p>
        </details>
      ) : null}
    </>
  )
}

/**
 * The person's actions: they replied, I talked to them, make them first, bin or bring back, and ask Hax. With appId
 * (on A job) the job's ops act; without it the person ops do.
 */
export function PersonActions({ person, appId = null }) {
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [noteRun, setNoteRun] = useState(null)
  const [error, setError] = useState(null)
  const [more, setMore] = useState(false)
  const id = person.id
  const onJob = Boolean(appId)
  const body = (name) => (onJob ? { op: `way_${name}`, app_id: appId, contact_id: id } : { op: `person_${name}`, contact_id: id })
  const act = async (b, undoOp = null) => {
    setBusy(b.op); setNote(null); setNoteRun(null); setError(null)
    try {
      const out = await op(b)
      await reloadV3(RELOAD)
      if (b.op === 'person_ask') { setNote('Hax is looking at them. Watch it in Under the desk.'); setNoteRun(out?.sessionId || null) }
      else {
        setNote(out?.said || 'Done.')
        if (undoOp) showUndo({ text: out?.said || 'Done.', undo: async () => { await op({ ...b, op: undoOp }); await reloadV3(RELOAD) } })
      }
    } catch (e) {
      setError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not act on the person', e)
    } finally { setBusy(null) }
  }
  const talking = person.stageKey === 'talking'
  const closed = person.stageKey === 'closed'
  const firstJob = person.wayJob?.hasPlan ? person.wayJob.appId : null
  const isFirst = Boolean(person.wayJob?.first && (!onJob || person.wayJob.appId === appId))
  const bin = onJob ? ['way_bin', 'way_restore'] : ['person_bin', 'person_restore']
  // Waiting on them (asked to connect, or messaged): their reply is the likely news, so it leads; otherwise it waits under More.
  const waiting = !talking && !closed && (person.stageKey === 'asked' || person.stageKey === 'messaged')
  const canMore = !person.binned
  const stepDue = !person.binned && !closed && !waiting && Boolean(person.next?.action) && Boolean(person.due)
  return (
    <>
      <div className="pp-acts">
        {person.binned ? (
          <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ ...body('restore'), op: bin[1] }, bin[0])}>Bring back</button>
        ) : (
          <>
            {waiting ? <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act(body('replied'))}>They replied</button> : null}
          </>
        )}
        {/* Plan 047 (walkthrough): a due next step gets its own button first; Hax does the work and asks before anything is sent. */}
        <button type="button" className={`btn small ${stepDue ? 'primary' : 'quiet'}`} disabled={Boolean(busy)} onClick={() => act({ op: 'person_ask', contact_id: id })}
          title={stepDue ? `Hax starts on: ${person.next.action}. Nothing is sent without your yes.` : undefined}>
          {busy === 'person_ask' ? 'Starting…' : stepDue ? 'Do it with Hax' : 'Ask Hax'}
        </button>
        {canMore ? <button type="button" className="btn small quiet" aria-expanded={more} disabled={Boolean(busy)} onClick={() => setMore((v) => !v)}>{more ? 'Less' : 'More'}</button> : null}
      </div>
      {more && canMore ? (
        <div className="pp-acts pp-more-acts">
          {!talking && !closed && !waiting ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act(body('replied'))}>They replied</button> : null}
          {!talking && !closed ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act(body('talked'))}>I talked to them</button> : null}
          {firstJob && !isFirst && !closed ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_first', app_id: firstJob, contact_id: id })}>Make them first</button> : null}
          <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ ...body('bin'), op: bin[0] }, bin[1])}>Bin</button>
        </div>
      ) : null}
      {note ? (
        <p className="pp-note" role="status">
          {noteRun && note.includes('Watch it in Under the desk')
            ? <>{note.split('Watch it in Under the desk')[0]}<button type="button" className="link" onClick={() => openDeskRun(noteRun)}>Watch it in Under the desk</button>.</>
            : note}
        </p>
      ) : null}
      {error ? <p className="pp-error" role="alert">{error}</p> : null}
    </>
  )
}

/** A compact person row that opens in place: status, actions, the opener when they go first, and about them. */
export function PersonItem({ person, today, appId = null, open, onToggle, tag = '' }) {
  const roleLine = person.name ? person.role : ''
  const tip = [person.role, person.kindLabel].filter(Boolean).join(' · ')
  return (
    <div className={`pp-item${person.binned ? ' binned' : ''}`}>
      <button type="button" className="pp-row" aria-expanded={open} onClick={onToggle} title={tip || undefined}>
        <span className="pp-init" aria-hidden="true">{initials(person.displayName)}</span>
        <span className="jmain">
          <span className="pp-name">{person.displayName}{tag ? <span className="pp-tag">{tag}</span> : null}</span>
          <span className="jsub">{roleLine}</span>
        </span>
        <span className="jstate-word">{rowWord(person)}</span>
        <span className={`pp-chev${open ? ' open' : ''}`} aria-hidden="true"><Icon name="chev" size={14} /></span>
      </button>
      {open ? (
        <div className="pp-detail">
          <PersonNext person={person} today={today} />
          <PersonActions person={person} appId={appId} />
          <PersonAbout person={person} today={today} />
        </div>
      ) : null}
    </div>
  )
}
