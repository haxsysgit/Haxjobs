// Network (Plan 033, People renamed by the owner on 2026-12-15; design E, his pick the same day). It speaks the language
// Jobs and A job already speak. Companies: one row per company the person applied to (or one Hax reached with no job
// linked yet), with its job and its people's names, grouped by whose move it is; the chosen company on the right has
// one status sentence, the next step, the five-step way in, its people (each opening in place) and closed folds for
// agencies and events. Agencies and Events are the other two tabs, in Jobs rows. Shaping: network.js and networkView.js.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, loadV3, openJob } from './store.js'
import { shapeNetwork, safeUrl, todayInLondon } from './network.js'
import { SECTIONS, WAY_STEPS, shapeCompanies, rowWord, statusOf, wayStep, subline, personStory, initials, day } from './networkView.js'
import CSS_NETWORK from './network.css'

const NETWORK_READS = Object.freeze(['people', 'agencies', 'events', 'roles', 'wayin'])
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')

function Person({ person, open, onToggle }) {
  const story = personStory(person)
  return (
    <div className={`ne-person${open ? ' open' : ''}`}>
      <button type="button" className="ne-prow" aria-expanded={open} onClick={onToggle}>
        <span className="ne-pinit" aria-hidden="true">{initials(person.name || person.role)}</span>
        <span className="jmain">
          <span className="ne-pname">{person.name || person.role}</span>
          {person.name && person.role ? <span className="jsub">{person.role}</span> : null}
        </span>
        <span className="jstate-word">{person.stageLabel}</span>
        <span className={`ne-chev${open ? ' open' : ''}`} aria-hidden="true"><Icon name="chev" size={14} /></span>
      </button>
      {open ? (
        <div className="ne-pdetail">
          {person.why ? <p>{capital(person.why)}</p> : null}
          {person.research?.length ? person.research.map((r, i) => (
            <p key={i}>{r.what}{r.on ? <span className="ne-quiet"> · read {day(r.on)}</span> : null}</p>
          )) : null}
          {story ? <p className="ne-quiet">{story}</p> : null}
        </div>
      ) : null}
    </div>
  )
}

function Company({ row, today }) {
  const [openId, setOpenId] = useState(row.focus?.id || null)
  const status = statusOf(row, today)
  const step = wayStep(row)
  const people = [...row.active, ...row.closed]
  const plan = row.way?.plan ?? null
  const firstPerson = plan?.firstContact ? people.find((p) => p.id === plan.firstContact) : null
  const firstLabel = firstPerson ? (firstPerson.name || firstPerson.role) : ''
  return (
    <article className="ne-detail" aria-label={row.company}>
      <div className="ne-kicker">
        {row.title
          ? <>For {row.appId ? <button type="button" className="link" onClick={() => openJob(row.appId)}>{row.title}</button> : <span>{row.title}</span>}</>
          : <span>No job linked yet</span>}
      </div>
      <h2 className="ne-title">{row.company}</h2>
      <p className="ne-status">{status.head}</p>
      {status.sub ? <p className="ne-sub">{status.sub}{status.due ? <> <span className={status.late ? 'ne-late' : ''}>{status.due}</span></> : null}</p> : null}
      {row.way?.track?.name ? <p className="ne-sub">The {row.way.track.name} agent is on it.</p> : row.way ? <p className="ne-sub">Hax is on it until a track fits.</p> : null}
      {step ? (
        <div className="job-progress ne-progress" aria-label={`Step ${step} of ${WAY_STEPS.length}: ${WAY_STEPS[step - 1].label}`}>
          <div className="jp-bar" aria-hidden="true">{WAY_STEPS.map((s, i) => <span key={s.id} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''} />)}</div>
          <span className="jp-label">Step {step} of {WAY_STEPS.length} · {WAY_STEPS[step - 1].label}</span>
        </div>
      ) : null}
      {plan && (plan.opener || plan.why) ? (
        <section className="ne-sec ne-wayplan" aria-label="The way in">
          <div className="sec-head"><h3 className="h2">The way in</h3><span className="sec-note">{[firstLabel ? `${firstLabel} first` : '', plan.channelLabel].filter(Boolean).join(' · ')}</span></div>
          {plan.why ? <p className="ne-sub">Why: {plan.why}</p> : null}
          {plan.opener ? <blockquote className="ne-opener">{plan.opener}</blockquote> : null}
          {plan.openerReason && plan.openerReason !== plan.why ? <p className="ne-quiet">Why this opener: {plan.openerReason}</p> : null}
        </section>
      ) : null}
      <section className="ne-sec" aria-label="People">
        <div className="sec-head"><h3 className="h2">People</h3><span className="sec-note">{people.length} {people.length === 1 ? 'person' : 'people'}</span></div>
        <div className="ne-people">
          {people.length ? people.map((p) => <Person key={p.id} person={p} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} />) : <p className="ne-quiet ne-empty">Hax has not found anyone yet.</p>}
        </div>
      </section>
      {row.agencies.length ? (
        <details className="fold">
          <summary><span className="fold-title">Agencies</span><span className="fold-sum">{row.agencies.map((a) => a.agency).join(', ')}</span><Icon name="chev" size={14} /></summary>
          <div className="fold-body">{row.agencies.map((a) => <p key={a.id} className="fold-p">{a.agency}{a.branch ? `, ${a.branch}` : ''}{a.registration?.statusLabel ? `. ${a.registration.statusLabel}.` : ''}</p>)}</div>
        </details>
      ) : null}
      {row.events.length ? (
        <details className="fold">
          <summary><span className="fold-title">Events</span><span className="fold-sum">{row.events.length} where you could meet them</span><Icon name="chev" size={14} /></summary>
          <div className="fold-body">{row.events.map((e) => <p key={e.id} className="fold-p">{day(e.date)}, {e.name}</p>)}</div>
        </details>
      ) : null}
    </article>
  )
}

function Companies({ rows, today }) {
  const [selected, setSelected] = useState(null)
  const current = rows.find((r) => r.id === selected) || rows[0] || null
  if (!rows.length) return <p className="empty">When Hax finds the people behind a job you applied for, the company shows here with them.</p>
  return (
    <div className="ne-split">
      <nav className="ne-list" aria-label="Companies">
        {SECTIONS.map((s) => {
          const list = rows.filter((r) => r.group === s.key)
          if (!list.length) return null
          return (
            <section key={s.key}>
              <h3 className="ne-group">{s.label} <b>{list.length}</b></h3>
              {list.map((r) => {
                const names = [...r.active, ...r.closed].map((p) => p.name || p.role)
                return (
                  <button key={r.id} type="button" className={`ne-row${current?.id === r.id ? ' on' : ''}`} aria-current={current?.id === r.id} onClick={() => setSelected(r.id)}>
                    <span className="jmark" aria-hidden="true">{initials(r.company)}</span>
                    <span className="jmain">
                      <span className="ne-rtop"><span className="ne-rname">{r.company}</span><span className="ne-rword">{rowWord(r)}</span></span>
                      <span className="jsub">{r.title || 'No job linked'}</span>
                      <span className="ne-rpeople">{names.slice(0, 2).join(', ')}{names.length > 2 ? ` and ${names.length - 2} more` : ''}</span>
                    </span>
                  </button>
                )
              })}
            </section>
          )
        })}
      </nav>
      {current ? <Company key={current.id} row={current} today={today} /> : null}
    </div>
  )
}

function Agencies({ network }) {
  const list = network.agencies || []
  if (!list.length) return <p className="empty">Agencies Hax registers you with show here.</p>
  return (
    <div className="joblist ne-narrow">
      {list.map((a) => (
        <div key={a.id} className="jrow ne-static">
          <span className="jmark" aria-hidden="true">{initials(a.agency)}</span>
          <span className="jmain">
            <span className="jtitle"><b>{a.agency}{a.branch ? `, ${a.branch}` : ''}</b></span>
            <span className="jsub">{(a.desks || []).join(', ') || 'No desks recorded'}</span>
          </span>
          <span className="jstate">
            <span className="jstate-word">{a.registration?.statusLabel || 'Not registered'}</span>
            {a.putForward?.length ? <span className="jstate-word muted">Put forward for {a.putForward.length}</span> : null}
          </span>
        </div>
      ))}
    </div>
  )
}

function Events({ network }) {
  const [open, setOpen] = useState(null)
  const [past, setPast] = useState(false)
  const up = network.eventsUpcoming || []
  const done = network.eventsPast || []
  if (!up.length && !done.length) return <p className="empty">Events worth going to, found a week or two ahead, show here.</p>
  const row = (e) => {
    const link = safeUrl(e.link)
    const isOpen = open === e.id
    return (
      <div key={e.id} className="ne-event">
        <button type="button" className="jrow ne-erow" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
          <span className="jmark ne-date" aria-hidden="true">{day(e.date) || '?'}</span>
          <span className="jmain">
            <span className="jtitle"><b>{e.name}</b></span>
            <span className="jsub">{[e.time, e.venue].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="jstate"><span className="jstate-word">{e.hires ? 'They hire' : e.cost ? capital(e.cost) : ''}</span></span>
          <span className="jchev" aria-hidden="true"><Icon name={isOpen ? 'chev' : 'chevR'} size={15} /></span>
        </button>
        {isOpen ? (
          <div className="ne-edetail">
            {e.why ? <p>{e.why}</p> : null}
            {e.speakers?.length ? <p className="ne-quiet">Speaking: {e.speakers.join(', ')}.</p> : e.speakersNote ? <p className="ne-quiet">{e.speakersNote}</p> : null}
            {link ? <a className="link" href={link} target="_blank" rel="noreferrer">Open the event page</a> : null}
          </div>
        ) : null}
      </div>
    )
  }
  return (
    <div className="ne-narrow">
      {up.length ? <div className="joblist">{up.map(row)}</div> : <p className="empty">Nothing coming up yet.</p>}
      {done.length ? <button type="button" className="link ne-more" onClick={() => setPast(!past)}>{past ? 'Hide' : 'Show'} {done.length} past {done.length === 1 ? 'event' : 'events'}</button> : null}
      {past ? <div className="joblist ne-past">{done.map(row)}</div> : null}
    </div>
  )
}

export function NetworkPage() {
  const state = useV3()
  const today = todayInLondon()
  const [tab, setTab] = useState('companies')

  useEffect(() => { loadV3().catch(() => {}) }, [])

  const data = state.data
  const network = useMemo(() => shapeNetwork({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, today }),
    [data.people, data.roles, data.agencies, data.events, data.wayin, today])
  const rows = useMemo(() => shapeCompanies(network, today), [network, today])

  const loading = !state.loaded && !state.error && !network.people.length && !network.events.length && !network.companies.length
  const failedReads = NETWORK_READS.filter((key) => Boolean(state.errors?.[key]))
  const readError = failedReads.length
    ? `Could not read ${failedReads.join(', ')}. Network shows what could be read.`
    : (state.error && !state.loaded ? `Could not read the network: ${state.error}` : null)

  const tabs = [
    ['companies', 'Companies', rows.length],
    ['agencies', 'Agencies', (network.agencies || []).length],
    ['events', 'Events', (network.eventsUpcoming || []).length],
  ]

  return (
    <V3Frame title="Network" sub={loading ? undefined : subline(rows)} place="people" pageClass="network-page">
      <style>{CSS_NETWORK}</style>
      {loading ? <p className="network-loading" role="status">Reading the network…</p> : (
        <div className="ne">
          {readError ? <p className="network-read-error" role="status">{readError}</p> : null}
          <div className="jobs-bar">
            <div className="tabs" role="tablist" aria-label="Network view">
              {tabs.map(([key, label, n]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tab${tab === key ? ' on' : ''}`} onClick={() => setTab(key)}>{label} <b>{n}</b></button>
              ))}
            </div>
          </div>
          {tab === 'companies' ? <Companies rows={rows} today={today} /> : tab === 'agencies' ? <Agencies network={network} /> : <Events network={network} />}
        </div>
      )}
    </V3Frame>
  )
}

export default NetworkPage
