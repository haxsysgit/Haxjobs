// Plan 047 step 4: the right of the Team page. With nothing chosen it shows what needs the person. With something chosen it
// shows that one thing: someone on the team, a job, something that happened, or a suggestion.
import React, { useEffect, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { Bot } from '../Bot.jsx'
import { NeedsSidebar, useClickAway } from './NeedsYou.jsx'
import { openJob, openWatch, goPlace, useV3 } from './store.js'
import { agentPlace } from '../agent-chats.js'
import { londonDayKey } from '../history.js'
import { shortDay } from './dashboard.js'
import { StageBar } from './TeamBoard.jsx'
import { Elapsed, moodOf } from './TeamLanes.jsx'
import { PART_DOING, PART_WORDS, clock, dayWords, itemWords, jobLong, jobNext, jobShort, sheetLines, techWords } from './team-page.js'

const ROWS = 8

function Fold({ label, count = null, open: first = false, children }) {
  const [open, setOpen] = useState(first)
  return (
    <div className="tm-fold">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}><span>{label}{count === null ? '' : ` (${count})`}</span><Icon name="chev" size={13} className={open ? 'is-open' : ''} /></button>
      {open ? <div>{children}</div> : null}
    </div>
  )
}

/** Things that happened, newest first, each a line that opens. */
function Story({ list, names, read, pick }) {
  const [all, setAll] = useState(false)
  if (!list.length) return <p className="tm-hint">Nothing in the last 30 days.</p>
  return (
    <>
      {(all ? list : list.slice(0, ROWS)).map((item) => {
        const w = itemWords(item, { names, read })
        return <button key={item.id} type="button" className="tm-feed" onClick={() => pick('item', item.id)}><small>{dayWords(item.day, read.today)}, {clock(item.until)}</small><b>{w.says}</b>{w.text ? <span>{w.text}</span> : null}</button>
      })}
      {!all && list.length > ROWS ? <button type="button" className="link" onClick={() => setAll(true)}>Show {list.length - ROWS} more</button> : null}
    </>
  )
}

function Now({ needsCount, focus, pick, proposals, proposalTitle, onClose }) {
  const other = proposals.filter((p) => p.kind !== 'team' && p.kind !== 'add'), count = needsCount + other.length
  return (
    <>
      {onClose ? <button type="button" className="tm-close" aria-label="Close details" onClick={onClose}><Icon name="close" size={14} /></button> : null}
      <h2>{count ? `${count} ${count === 1 ? 'thing needs' : 'things need'} you` : 'Nothing needs you'}</h2>
      {other.map((p) => <button key={p.id} type="button" className="tm-feed" onClick={() => pick('proposal', p.id)}><small className="is-asks">Hax suggests a change</small><b>{proposalTitle(p)}</b></button>)}
      {needsCount ? <NeedsSidebar embedded focus={focus} /> : null}
    </>
  )
}

const CANNOT = ["Change another agent's jobs", 'Change what Hax knows about you, or the team', 'Send an application without your yes']

function AgentDetails({ row, agent, read, names, pick, busy, use, tech, actions, when, writer, extras }) {
  const [note, setNote] = useState(''), [job, setJob] = useState(''), [error, setError] = useState('')
  const boards = useV3().data.watch?.in_use !== false
  const lead = row.id === 'hax', paused = row.state === 'paused', off = Boolean(busy)
  const story = (read?.story ?? []).filter((e) => e.from === row.id || (e.to ?? []).includes(row.id)).reverse()
  const mine = (read?.jobs ?? []).filter((j) => j.agent === row.id && j.group === 'open'), others = (read?.jobs ?? []).filter((j) => j.agent !== row.id && j.group === 'open')
  const notes = Array.isArray(agent?.notes) ? agent.notes : []
  const tryIt = async (run, done) => { setError(''); const out = await run(); if (out?.ok) done(); else setError(out?.message || 'That did not finish. Try again.') }
  return (
    <>
      <div className="tm-who"><Bot agent={row} size={28} mood={moodOf(row)} /><span><h2>{row.name}</h2><small>{row.role}</small></span></div>
      {row.need ? <p className="tm-lead is-asks">{row.need.title}</p> : null}
      <div className="tm-acts">
        <button type="button" className="btn small primary" onClick={() => goPlace(lead ? 'hj-hax' : agentPlace(row.id))}>Open chat</button>
        {lead ? (boards ? <button type="button" className="btn small ghost" onClick={() => openWatch()}>The watch</button> : null) : (
          <>
            <button type="button" className="btn small ghost" disabled={off} aria-busy={busy === `state:${row.id}` || undefined} onClick={() => actions.toggle(agent)}>{paused ? 'Start again' : 'Pause'}</button>
            <button type="button" className="btn small ghost" disabled={off} onClick={() => actions.edit(agent)}>Edit</button>
          </>
        )}
      </div>
      {row.live ? (
        <>
          <h3>Doing now{row.live.since ? <Elapsed since={row.live.since} /> : null}</h3>
          {row.live.steps.length ? <ol className="tm-steps">{row.live.steps.map((s, i) => <li key={`${i}-${s.text}`} className={`is-${s.state}`}>{s.state === 'done' ? <Icon name="check" size={13} /> : <i className={s.state === 'now' ? 'tm-spin' : ''} aria-hidden="true" />}<span>{s.text}{s.state === 'now' && row.live.detail ? <small>{row.live.detail}</small> : null}</span></li>)}</ol> : <p className="tm-lead">{row.live.text}</p>}
          {row.about ? <button type="button" className="tm-feed" onClick={() => pick('job', row.about.app_id)}><small>For</small><b>{jobLong(row.about)}</b></button> : null}
        </>
      ) : null}
      {row.helpers.length ? <><h3>Its helpers</h3><ul className="tm-steps">{row.helpers.map((h) => <li key={h.id} className="is-now"><i className="tm-spin" aria-hidden="true" /><span>{h.name}<small>{h.live.text}</small></span></li>)}</ul><p className="tm-hint">They stop when the work is done, and can never do more than the agent that started them.</p></> : null}
      <h3>{mine.length ? 'Its open jobs' : 'Jobs'}</h3>
      {mine.length ? mine.slice(0, 5).map((j) => <button key={j.app_id} type="button" className="tm-feed" onClick={() => pick('job', j.app_id)}><b>{jobLong(j)}</b><small className={j.yours && !j.working ? 'is-asks' : ''}>{jobNext(j)}</small></button>) : <p className="tm-hint">No open jobs right now.</p>}
      {mine.length > 5 ? <p className="tm-hint">And {mine.length - 5} more on the board.</p> : null}
      {!lead && !paused && others.length ? (
        <div className="tm-row">
          <select aria-label={`Give ${row.name} a job`} value={job} disabled={off} onChange={(e) => setJob(e.target.value)}><option value="">Give it a job</option>{others.map((j) => <option key={j.app_id} value={j.app_id}>{jobLong(j)}</option>)}</select>
          <button type="button" className="btn small ghost" disabled={off || !job} onClick={() => tryIt(() => actions.give(job, row.id), () => setJob(''))}>Give</button>
        </div>
      ) : null}
      {error ? <p className="tm-error" role="alert">{error}</p> : null}
      {lead ? null : (
        <>
          <h3>What it does</h3><p className="tm-lead">{agent?.purpose}</p>
          <h3>What it can't do</h3><ul className="tm-plain">{CANNOT.map((c) => <li key={c}>{c}</li>)}</ul>
          <Fold label="Its instructions"><p className="tm-text">{agent?.instructions || 'No instructions saved yet.'}</p></Fold>
          <Fold label="Notes for it" count={notes.length}>
            {[...notes].reverse().map((n, i) => <p key={`${n.at}-${i}`} className="tm-note">{n.text}<small>{writer(n.who)}, {when(n.at)}{n.until ? `. ${n.until < londonDayKey(Date.now()) ? 'Ended' : 'Until'} ${shortDay(n.until)}` : ''}</small></p>)}
            <form className="tm-row" onSubmit={(e) => { e.preventDefault(); if (note.trim()) tryIt(() => actions.note(agent, note.trim()), () => setNote('')) }}>
              <textarea rows={2} maxLength={1000} value={note} disabled={off} aria-label={`A note for ${row.name}`} placeholder="Something it should know next time" onChange={(e) => setNote(e.target.value)} />
              <button type="submit" className="btn small ghost" disabled={off || !note.trim()}>Save</button>
            </form>
          </Fold>
        </>
      )}
      {tech ? <><h3>Technical details</h3><ul className="tm-plain">{techWords(use).map((t) => <li key={t}>{t}</li>)}</ul></> : null}
      <Fold label="What it has done" count={story.length} open={!row.live && !row.need}><Story list={story} names={names} read={read} pick={pick} /></Fold>
      {lead ? extras : null}
      {lead ? null : <button type="button" className="link quiet tm-remove" disabled={off} onClick={() => actions.remove(agent)}>Remove from the team</button>}
    </>
  )
}

function JobDetails({ job, read, rows, names, pick, busy, actions }) {
  const [to, setTo] = useState(''), [error, setError] = useState('')
  const story = (read?.story ?? []).filter((e) => e.jobs.includes(job.app_id)).reverse()
  const has = rows.find((r) => r.id === job.agent) ?? rows[0], lines = sheetLines(job)
  const give = async () => { setError(''); const out = await actions.give(job.app_id, to); if (out?.ok) setTo(''); else setError(out?.message || 'That did not finish. Try again.') }
  return (
    <>
      <h2>{job.role || jobShort(job)}</h2><p className="tm-lead">{job.company}</p>
      {job.stage === undefined ? null : <StageBar job={job} />}
      {job.group ? <><h3>{job.group === 'done' ? 'How it ended' : 'Next'}</h3><p className={`tm-lead${job.yours && !job.working ? ' is-asks' : ''}`}>{jobNext(job)}</p></> : null}
      <div className="tm-acts"><button type="button" className="btn small primary" onClick={() => openJob(job.app_id)}>Open the job</button></div>
      {job.group === 'open' ? <><h3>How far along it is</h3><ul className="tm-parts">{PART_WORDS.map((p, i) => <li key={p} className={lines[i] ? `is-${lines[i]}` : ''}><Icon name={lines[i] === 'done' ? 'check' : 'clock'} size={13} />{lines[i] === 'pen' ? `${PART_DOING[i]} now` : lines[i] === 'gap' ? `${p}, once you say yes` : p}</li>)}</ul></> : null}
      <h3>Who has it</h3>
      <button type="button" className="tm-feed tm-who" onClick={() => pick('agent', has.id)}><Bot agent={has} size={20} mood={moodOf(has)} /><span><b>{has.name}</b><small>{has.role}</small></span></button>
      {job.group === 'open' && rows.length > 1 ? (
        <div className="tm-row">
          <select aria-label="Give this job to" value={to} disabled={Boolean(busy)} onChange={(e) => setTo(e.target.value)}><option value="">Give it to someone else</option>{rows.filter((r) => r.id !== has.id && r.state !== 'paused').map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
          <button type="button" className="btn small ghost" disabled={Boolean(busy) || !to} onClick={give}>Give</button>
        </div>
      ) : null}
      {error ? <p className="tm-error" role="alert">{error}</p> : null}
      {job.why ? <><h3>What the check said</h3><p className="tm-lead">{job.why}</p></> : null}
      {story.length ? <><h3>What happened</h3><Story list={story} names={names} read={read} pick={pick} /></> : null}
    </>
  )
}

function ItemDetails({ item, read, rows, names, pick }) {
  const [all, setAll] = useState(false)
  const w = itemWords(item, { names, read }), from = rows.find((r) => r.id === item.from) ?? rows[0], job = (id) => read?.named?.[id] ?? null
  const jobs = item.kind === 'check' ? [...item.jobs].sort((a, b) => Number(Boolean(job(b)?.kept)) - Number(Boolean(job(a)?.kept))) : item.jobs, first = 15
  return (
    <>
      <p className="tm-hint">{dayWords(item.day, read.today)}, {clock(item.at)}{clock(item.until) !== clock(item.at) ? ` to ${clock(item.until)}` : ''}</p>
      <h2>{w.says}</h2>
      {w.text ? <p className="tm-quote">{w.text}</p> : null}
      {jobs.length ? <h3>{jobs.length === 1 ? 'The job' : 'The jobs'}</h3> : null}
      {(all ? jobs : jobs.slice(0, first)).map((id) => {
        const j = job(id)
        return <button key={id} type="button" className="tm-feed" onClick={() => pick('job', id)}>{item.kind === 'check' ? <small className={j?.kept ? 'is-kept' : ''}>{j?.kept ? 'Kept' : 'Left out'}</small> : null}<b>{jobLong(j)}</b>{item.kind === 'check' && j?.why ? <span>{j.why}</span> : null}</button>
      })}
      {!all && jobs.length > first ? <button type="button" className="link" onClick={() => setAll(true)}>Show {jobs.length - first} more</button> : null}
      <h3>Who</h3>
      <button type="button" className="tm-feed tm-who" onClick={() => pick('agent', from.id)}><Bot agent={from} size={20} mood={moodOf(from)} /><span><b>{from.name}</b><small>{from.role}</small></span></button>
      <div className="tm-acts"><button type="button" className="btn small ghost" onClick={() => goPlace(from.id === 'hax' ? 'hj-hax' : agentPlace(from.id))}>Open its chat</button></div>
    </>
  )
}

export function TeamDetails(props) {
  const { picked, pick, rows, names, read, agents, proposals, proposalCard, usage } = props
  const box = useRef(null)
  useEffect(() => { try { box.current?.scrollTo?.(0, 0) } catch { /* nothing to scroll */ } }, [picked?.kind, picked?.id])
  useClickAway(box, picked ? null : props.onClose)
  const body = (() => {
    if (!picked) return null
    const { kind, id } = picked
    if (kind === 'agent') { const row = rows.find((r) => r.id === id); return row ? <AgentDetails key={id} {...props} row={row} agent={agents.find((a) => a.id === id)} use={usage?.agents?.[id]} /> : null }
    if (kind === 'job') { const job = read?.jobs?.find((j) => j.app_id === id), named = read?.named?.[id]; return job || named ? <JobDetails key={id} {...props} job={{ ...named, ...job, app_id: id }} /> : null }
    if (kind === 'item') { const item = read?.story?.find((e) => e.id === id); return item ? <ItemDetails key={id} {...props} item={item} /> : null }
    if (kind === 'proposal') { const p = proposals.find((x) => x.id === id); return p ? proposalCard(p) : null }
    return null
  })()
  return (
    <aside className={`tm-details${body ? ' is-picked' : ''}`} aria-label="Details" ref={box}>
      {body ? <><button type="button" className="tm-close" aria-label="Close details" onClick={() => pick(null)}><Icon name="close" size={14} /></button>{body}</> : <Now {...props} />}
    </aside>
  )
}
