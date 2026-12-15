// A person, the same wherever they show (owner, 2026-12-15: the same person and the same actions in Network and on
// A job). The status sentence and next step, the actions, the opener, about them and how to reach them, and the
// compact row that opens in place. On A job the actions are the job's own ops (way_*, with the job id); elsewhere they
// act by contact (person_*). Both move the person and any job they are tied to the same way.
import React, { useState } from 'react'
import { op } from '../live.js'
import { reloadV3 } from './store.js'
import { showUndo } from './undo.js'
import { Icon } from './icons.jsx'
import { CHANNEL_LABELS } from './network.js'
import { statusOf, personStory, rowWord, initials, day } from './networkView.js'
import CSS_PERSON from './person.css'

export { CSS_PERSON }

const RELOAD = ['wayin', 'people', 'holds', 'roles', 'jobsNew', 'jobs', 'today', 'foryou']
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
const SOCIALS = [['linkedin', 'LinkedIn'], ['github', 'GitHub'], ['x', 'X'], ['site', 'Website']]

/** How to reach someone: their email (a guess is marked), their socials and the best way in, in plain labels. */
export function Routes({ reach }) {
  if (!reach) return <p className="pp-quiet">No way to reach them recorded yet.</p>
  const { email, socials = {}, best_label: best, why } = reach
  const links = SOCIALS.filter(([key]) => socials[key])
  if (!email && !links.length && !best) return <p className="pp-quiet">No way to reach them recorded yet.</p>
  return (
    <div className="pp-routes">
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
      {best ? (
        <>
          <span className="pp-rlabel">Best way</span>
          <span>{best}{why ? `. ${capital(why)}` : ''}</span>
        </>
      ) : null}
    </div>
  )
}

/** The status sentence and, under it, the next step with its due day in words (red only when late). */
export function PersonStatus({ person, today }) {
  const s = statusOf(person, today)
  return (
    <>
      <p className="pp-status">{s.head}</p>
      {s.sub ? <p className="pp-sub">{s.sub}{s.due ? <> <span className={s.late ? 'pp-late' : ''}>{s.due}</span></> : null}</p> : null}
    </>
  )
}

/** Why they matter, what they posted or built, how they were found and the steps so far, and how to reach them. */
export function PersonAbout({ person }) {
  const story = personStory(person)
  return (
    <>
      {person.why ? <p className="pp-body">{capital(person.why)}</p> : null}
      {(person.research || []).map((r, i) => (
        <p key={i} className="pp-body">{r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}{r.on ? <span className="pp-rsrc"> · read {day(r.on)}</span> : null}</p>
      ))}
      {story ? <p className="pp-quiet">{story}</p> : null}
      <Routes reach={person.reach} />
    </>
  )
}

/** The opener for the person who goes first, with the channel and its reason. */
export function PersonOpener({ plan, forJob = '' }) {
  if (!plan || (!plan.opener && !plan.why)) return null
  const channel = CHANNEL_LABELS[plan.channel] || ''
  return (
    <>
      {forJob || channel ? <p className="pp-sub">{[forJob, channel].filter(Boolean).join(' · ')}</p> : null}
      {plan.opener ? <blockquote className="pp-opener">{plan.opener}</blockquote> : <p className="pp-quiet">No opener yet. Hax writes one before the first step.</p>}
      {plan.openerReason || plan.why ? <p className="pp-quiet">Why: {plan.openerReason || plan.why}</p> : null}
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
  const [error, setError] = useState(null)
  const id = person.id
  const onJob = Boolean(appId)
  const body = (name) => (onJob ? { op: `way_${name}`, app_id: appId, contact_id: id } : { op: `person_${name}`, contact_id: id })
  const act = async (b, undoOp = null) => {
    setBusy(b.op); setNote(null); setError(null)
    try {
      const out = await op(b)
      await reloadV3(RELOAD)
      if (b.op === 'person_ask') setNote('Hax is looking at them. Watch it in Under the desk.')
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
  const firstJob = onJob ? appId : person.wayJob?.hasPlan ? person.wayJob.appId : null
  const isFirst = onJob ? Boolean(person.wayJob?.first && person.wayJob.appId === appId) : Boolean(person.wayJob?.first)
  const bin = onJob ? ['way_bin', 'way_restore'] : ['person_bin', 'person_restore']
  return (
    <>
      <div className="pp-acts">
        {person.binned ? (
          <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ ...body('restore'), op: bin[1] }, bin[0])}>Bring back</button>
        ) : (
          <>
            {!talking && !closed ? <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => act(body('replied'))}>They replied</button> : null}
            {!talking && !closed ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act(body('talked'))}>I talked to them</button> : null}
            {firstJob && !isFirst && !closed && (onJob || person.wayJob?.hasPlan) ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_first', app_id: firstJob, contact_id: id })}>Make them first</button> : null}
            <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ ...body('bin'), op: bin[0] }, bin[1])}>Bin</button>
          </>
        )}
        <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'person_ask', contact_id: id })}>{busy === 'person_ask' ? 'Starting…' : 'Ask Hax'}</button>
      </div>
      {note ? <p className="pp-note" role="status">{note}</p> : null}
      {error ? <p className="pp-error" role="alert">{error}</p> : null}
    </>
  )
}

/** A compact person row that opens in place: status, actions, the opener when they go first, and about them. */
export function PersonItem({ person, today, appId = null, open, onToggle, tag = '' }) {
  return (
    <div className={`pp-item${person.binned ? ' binned' : ''}`}>
      <button type="button" className="pp-row" aria-expanded={open} onClick={onToggle}>
        <span className="pp-init" aria-hidden="true">{initials(person.displayName)}</span>
        <span className="jmain">
          <span className="pp-name">{person.displayName}{tag ? <span className="pp-tag">{tag}</span> : null}</span>
          <span className="jsub">{[person.name ? person.role : '', person.kindLabel].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="jstate-word">{rowWord(person)}</span>
        <span className={`pp-chev${open ? ' open' : ''}`} aria-hidden="true"><Icon name="chev" size={14} /></span>
      </button>
      {open ? (
        <div className="pp-detail">
          <PersonStatus person={person} today={today} />
          <PersonActions person={person} appId={appId} />
          <PersonAbout person={person} />
        </div>
      ) : null}
    </div>
  )
}
