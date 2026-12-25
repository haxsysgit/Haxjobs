// Plan 047 (owner, 23 December): the bottom of the Team page. Every live job as a card, in the column for how far along it
// is, with the face of whoever has it. An open job can be dragged onto someone above. Then the agents Hax suggests.
import { sameWords } from '../agent-chats.js'
import React, { memo, useState } from 'react'
import { Bot } from '../Bot.jsx'
import { toneVars } from '../bots.js'
import { boardOf, jobLong, jobNext, jobShort, suggested, STAGES } from './team-page.js'

const FIRST = 12
const Card = memo(function Card({ job, row, on, lit, pick, setLit, setGiving }) {
  const open = job.group === 'open', yours = job.yours && !job.working
  return (
    <button type="button" className={`tm-job${on ? ' on' : ''}${lit ? ' is-lit' : ''}${yours ? ' is-yours' : ''}${job.working ? ' is-live' : ''}`} style={toneVars(row)} aria-pressed={on} title={`${jobLong(job)}, with ${row.name}${open ? '. Drag it onto someone to give it to them' : ''}`}
      draggable={open || undefined} onDragStart={open ? (e) => { e.dataTransfer.setData('text/plain', jobLong(job)); e.dataTransfer.effectAllowed = 'move'; setGiving(job.app_id) } : undefined} onDragEnd={open ? () => setGiving(null) : undefined}
      onClick={() => pick('job', job.app_id)} onMouseEnter={() => setLit(job.app_id)} onMouseLeave={() => setLit(null)}>
      <b>{jobShort(job)}</b>{job.role && job.company ? <em>{job.role}</em> : null}
      <span className="tm-job-foot"><small>{jobNext(job)}</small><Bot agent={row} size={16} /></span>
    </button>
  )
})

function Column({ column, rowOf, picked, pick, lit, setLit, setGiving }) {
  const [all, setAll] = useState(false), n = column.jobs.length
  return (
    <div className={`tm-column${n ? '' : ' is-empty'}`} role="group" aria-label={`${column.label}, ${n}`}>
      <h3>{column.label}{n ? <span>{n}</span> : null}</h3>
      <div>
        {(all ? column.jobs : column.jobs.slice(0, FIRST)).map((j) => <Card key={j.app_id} job={j} row={rowOf(j.agent)} on={picked?.kind === 'job' && picked.id === j.app_id} lit={lit === j.app_id} pick={pick} setLit={setLit} setGiving={setGiving} />)}
        {!all && n > FIRST ? <button type="button" className="link" onClick={() => setAll(true)}>{n - FIRST} more</button> : null}
      </div>
    </div>
  )
}

export function TeamJobs({ read, rows, picked, pick, lit, setLit, setGiving }) {
  const only = picked?.kind === 'agent' && picked.id !== 'hax' ? picked.id : null
  const jobs = (read?.jobs ?? []).filter((j) => !only || j.agent === only), rowOf = (id) => rows.find((r) => r.id === id) ?? rows[0]
  return (
    <section className="tm-panel tm-board" aria-labelledby="tm-jobs">
      <header className="tm-bar">
        <h2 id="tm-jobs">{only ? `${rowOf(only).name}'s jobs` : 'Where every job is'}</h2>
        <p>{only ? '' : rows.length > 2 && jobs.some((j) => j.group === 'open') ? 'Drag an open job onto someone above to give it to them' : ''}</p>
        {only ? <button type="button" className="link" onClick={() => pick(null)}>Show everyone's</button> : null}
      </header>
      {read?.jobs?.length ? <div className="tm-columns">{boardOf(jobs).map((c) => <Column key={`${c.id}-${only ?? ''}`} column={c} rowOf={rowOf} picked={picked} pick={pick} lit={lit} setLit={setLit} setGiving={setGiving} />)}</div>
        : <p className="tm-none">No jobs yet. They show here as soon as one is found.</p>}
    </section>
  )
}

/** How far along one job is, for its details. */
export function StageBar({ job }) {
  return <span className="tm-stage"><span aria-hidden="true">{STAGES.map((s, i) => <i key={s} className={i <= job.stage ? 'on' : ''} />)}</span><small>{STAGES[job.stage]}</small></span>
}

/** Agents Hax suggests, each with its face and name, to take or leave one by one. With no team yet, how to start one. */
export function TeamOffers({ alone, proposals, picked, pick, busy, onAdd, onLater, onAskHax }) {
  const offers = suggested(proposals)
  if (!offers.length && !alone) return null
  if (!offers.length) return (
    <section className="tm-panel tm-empty">
      <h2>It's just you and Hax for now.</h2>
      <p>An agent looks after one kind of job, with its own chat. Hax suggests one when your search needs it, and you say yes or no.</p>
      <div className="tm-acts"><button type="button" className="btn primary" onClick={onAskHax}>Talk to Hax</button></div>
    </section>
  )
  return (
    <section className="tm-panel tm-offers" aria-labelledby="tm-offers">
      <header className="tm-bar"><h2 id="tm-offers">{alone ? 'Hax suggests starting with' : 'Hax suggests adding'}</h2><p /></header>
      <div>
        {offers.map((item) => {
          const { proposal, agent } = item, adding = busy === `suggest:${agent.id}`
          return (
            <div key={`${proposal.id}-${agent.id}`} className={`tm-offer${picked?.kind === 'proposal' && picked.id === proposal.id ? ' on' : ''}`}>
              <Bot agent={agent} size={24} />
              <span><b>{agent.team_name || agent.name}</b><em>{sameWords(agent.team_name, agent.name) ? agent.purpose : agent.name}</em></span>
              <div className="tm-acts">
                <button type="button" className="btn small primary" disabled={Boolean(busy)} aria-busy={adding || undefined} onClick={() => onAdd(item)}>{adding ? 'Adding…' : 'Add to my team'}</button>
                <button type="button" className="btn small ghost" disabled={Boolean(busy)} onClick={() => onLater(item)}>Not now</button>
                <button type="button" className="link" onClick={() => pick('proposal', proposal.id)}>Read more</button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
