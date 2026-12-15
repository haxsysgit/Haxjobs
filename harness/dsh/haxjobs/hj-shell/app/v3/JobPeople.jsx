// Plan 034: the people behind a job, on A job. Shows who was found, why they matter, their research, how to reach
// each (a public work email found or marked a guess, socials, best route), the way in and the drafted opener, and
// lets the person act through hj ops: I talked to them, They replied, They go first, Bin, Bring back, Ask Hax.
import React, { useState } from 'react'
import { op } from '../live.js'
import { reloadV3 } from './store.js'
import { showUndo } from './undo.js'
import { Icon } from './icons.jsx'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const initials = (s) => String(s || '?').replace(/[^A-Za-z0-9 ]/g, ' ').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
const STAGE_WORD = { found: 'Found', requested: 'Asked to connect', connected: 'Connected', messaged: 'Messaged', replied: 'Talking', led_to: 'Talking', closed: 'Closed' }
const CHANNEL_WORD = { connection_request: 'connection request with a note', message: 'message to a connection', email: 'email', event: 'an event where they will be' }
const SOCIAL_WORD = { linkedin: 'LinkedIn', github: 'GitHub', x: 'X', site: 'Website' }

const reload = () => reloadV3(['wayin', 'people', 'roles', 'jobsNew', 'foryou'])

export function Routes({ reach }) {
  if (!reach) return null
  const { email, socials = {}, best_label: best, why } = reach
  const socialsList = Object.entries(SOCIAL_WORD).filter(([key]) => socials[key])
  const none = !email && !socialsList.length && !best
  if (none) return <p className="job-small">No contact routes recorded yet.</p>
  return (
    <div className="job-reach">
      {email ? (
        <p className="job-rline">
          <span className="job-rlabel">Public work email</span>
          <a href={`mailto:${email.address}`}>{email.address}</a>
          {email.guessed ? <span className="job-tag" title="Derived from a pattern, not written down in a public source">guess</span> : null}
          {email.source ? <a className="job-rsrc" href={email.source} target="_blank" rel="noreferrer noopener">source</a> : null}
        </p>
      ) : null}
      {socialsList.length ? (
        <p className="job-rline">
          <span className="job-rlabel">Socials</span>
          {socialsList.map(([key, label], i) => (
            <React.Fragment key={key}>
              {i ? <span className="job-sep" aria-hidden="true">·</span> : null}
              <a href={socials[key]} target="_blank" rel="noreferrer noopener">{label} <Icon name="external" size={11} /></a>
            </React.Fragment>
          ))}
        </p>
      ) : null}
      {best ? <p className="job-rline"><span className="job-rlabel">Best route</span><span>{best}{why ? ` · ${why}` : ''}</span></p> : null}
    </div>
  )
}

function Person({ person, first, hasPlan, binned, busy, act }) {
  const [open, setOpen] = useState(false)
  const name = clean(person.name) || clean(person.role) || 'Unnamed person'
  const stageWord = person.stage === 'replied' || person.stage === 'led_to' ? 'Talking' : (STAGE_WORD[person.stage] || person.stage)
  const talking = person.stage === 'replied' || person.stage === 'led_to'
  return (
    <div className={`job-person${open ? ' open' : ''}${person.binned ? ' binned' : ''}`}>
      <button type="button" className="job-prow" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span className="job-pinit" aria-hidden="true">{initials(name)}</span>
        <span className="jmain">
          <span className="job-pname">{name}{first ? <span className="job-tag">first</span> : null}{person.binned ? <span className="job-tag muted">binned</span> : null}</span>
          <span className="jsub">{[clean(person.role), clean(person.kind_label)].filter(Boolean).join(' · ')}</span>
        </span>
        <span className="jstate-word">{person.binned ? 'Binned' : stageWord}</span>
        <span className={`job-pchev${open ? ' open' : ''}`} aria-hidden="true"><Icon name="chev" size={14} /></span>
      </button>
      {open ? (
        <div className="job-pdetail">
          {person.why ? <p><span className="job-rlabel">Why them</span> {person.why}</p> : null}
          {person.found_via ? <p className="job-small">Found through {clean(person.found_via).replace(/_/g, ' ')}{person.found_on ? ` on ${person.found_on}` : ''}.</p> : null}
          {person.research?.length ? (
            <div className="job-research">
              <span className="job-rlabel">What they posted or built</span>
              {person.research.map((r, i) => (
                <p key={i}>{r.url ? <a href={r.url} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}{r.on ? <span className="job-small"> · read {r.on}</span> : null}</p>
              ))}
            </div>
          ) : null}
          <Routes reach={person.reach} />
          {binned ? (
            <div className="job-pacts">
              <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => act({ op: 'way_restore', app_id: person.app_id, contact_id: person.id }, { undoOp: 'way_bin' })}>Bring back</button>
            </div>
          ) : (
            <div className="job-pacts">
              {hasPlan && !first ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_first', app_id: person.app_id, contact_id: person.id })}>They go first</button> : null}
              {!talking ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_talked', app_id: person.app_id, contact_id: person.id })}>I talked to them</button> : null}
              {!talking ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_replied', app_id: person.app_id, contact_id: person.id })}>They replied</button> : null}
              <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_bin', app_id: person.app_id, contact_id: person.id }, { undoOp: 'way_restore' })}>Bin</button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  )
}

export function JobPeople({ way, appId, runStop }) {
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [error, setError] = useState(null)
  if (!way || typeof way !== 'object') return null
  const people = (Array.isArray(way.people) ? way.people : []).map((p) => ({ ...p, app_id: appId }))
  const active = people.filter((p) => !p.binned)
  const binned = people.filter((p) => p.binned)
  const plan = way.plan && typeof way.plan === 'object' ? way.plan : null
  const first = plan?.first_contact ? people.find((p) => p.id === plan.first_contact) : null

  const act = async (body, { undoOp = null } = {}) => {
    setBusy(body.op); setError(null); setNote(null)
    try {
      const out = await op(body)
      await reload()
      if (body.op === 'way_start' || body.op === 'way_ask') {
        setNote('Hax is on it. Watch it in Under the desk.')
        if (out?.sessionId) {
          showUndo({
            text: body.op === 'way_start' ? 'Hax is finding the people.' : 'Hax is looking at the people.',
            undo: async () => { if (typeof runStop === 'function') { try { await runStop(out.sessionId) } catch (e) { console.warn('haxjobs: could not stop the task', e) } } await reload() },
          })
        }
      } else {
        setNote(out?.said || 'Done.')
        if (undoOp) {
          const reverse = { op: undoOp, app_id: appId, ...(body.contact_id ? { contact_id: body.contact_id } : {}) }
          showUndo({ text: out?.said || 'Done.', undo: async () => { await op(reverse); await reload() } })
        }
      }
    } catch (e) {
      setError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not act on the job people', e)
    } finally { setBusy(null) }
  }

  const headNote = way.state === 'binned' ? 'Binned' : active.length ? `${active.length} ${active.length === 1 ? 'person' : 'people'}` : 'No one found yet'

  return (
    <section className="job-sec job-people" aria-label="People behind this job">
      <div className="sec-head"><h2 className="h2">People behind this job</h2><span className="sec-note">{headNote}</span></div>
      {way.state === 'binned' ? (
        <>
          <p className="job-small">Binned. Bring it back when you want to see the people and the way in again.</p>
          <div className="job-acts">
            <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ op: 'way_restore', app_id: appId }, { undoOp: 'way_bin' })}>Bring back</button>
          </div>
        </>
      ) : (
        <>
          {active.length === 0 ? <p className="job-small">Hax has not found the people behind this job yet. Hax finds the hiring manager, the recruiter and someone on the team when the job is packed.</p> : null}
          {plan ? (
            <div className="job-wayin">
              <p className="job-state job-wayin-head">{first ? `${clean(first.name) || clean(first.role)} goes first` : 'Who goes first is not set'}{plan.channel ? <span className="job-wayin-ch"> · {CHANNEL_WORD[plan.channel] || clean(plan.channel).replace(/_/g, ' ')}</span> : null}</p>
              {plan.why ? <p className="job-small">Why: {plan.why}</p> : null}
              {plan.opener ? <blockquote className="job-opener">{plan.opener}</blockquote> : <p className="job-small">No opener yet. Hax writes one for the person who goes first.</p>}
              {way.next?.action ? <p className="job-small">Next step: {way.next.action}{way.next.due ? ` · due ${way.next.due}` : ''}{way.next.owner ? ' · yours' : ' · Hax'}{way.overdue ? <span className="job-late"> · overdue</span> : null}</p> : null}
            </div>
          ) : null}
          <div className="job-acts">
            {active.length === 0 ? <button type="button" className="btn primary small" disabled={Boolean(busy)} onClick={() => act({ op: 'way_start', app_id: appId })}>{busy === 'way_start' ? 'Starting…' : 'Find the people'}</button> : null}
            <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_ask', app_id: appId })}>{busy === 'way_ask' ? 'Starting…' : 'Ask Hax about it'}</button>
            {active.length ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_bin', app_id: appId }, { undoOp: 'way_restore' })}>Bin the people</button> : null}
          </div>
          {note ? <p className="job-small" role="status">{note}</p> : null}
          {error ? <p className="job-alert" role="alert">{error}</p> : null}
          {active.length || binned.length ? (
            <div className="job-people-list">
              {active.map((p) => <Person key={p.id} person={p} first={plan?.first_contact === p.id} hasPlan={Boolean(plan)} busy={busy} act={act} />)}
              {binned.map((p) => <Person key={p.id} person={p} first={false} hasPlan={Boolean(plan)} binned busy={busy} act={act} />)}
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

export default JobPeople
