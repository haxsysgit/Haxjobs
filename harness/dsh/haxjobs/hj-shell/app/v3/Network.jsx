// Network (owner, 2026-12-15): everyone Hax knows or reaches for the person, connected to the rest of HaxJobs. The
// people behind their jobs (each tied to its job, the same person and the same actions as on A job) and the people
// from the networking Hax does for them: events, LinkedIn, recruiters and communities. It opens on People, a working
// view grouped by whose move it is; Events, Agencies and Communities are the other tabs. Shaping: network.js and
// networkView.js. The look is design E: Jobs rows on the left, the chosen person in A job's language on the right.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, loadV3, reloadV3, openJob } from './store.js'
import { op } from '../live.js'
import { showUndo } from './undo.js'
import { Routes } from './JobPeople.jsx'
import { shapeNetwork, safeUrl, todayInLondon, CHANNEL_LABELS } from './network.js'
import { SECTIONS, FILTERS, WAY_STEPS, shapePeople, rowWord, statusOf, wayStep, subline, personStory, companyOf, initials, day } from './networkView.js'
import CSS_NETWORK from './network.css'

const NETWORK_READS = Object.freeze(['people', 'agencies', 'events', 'roles', 'wayin', 'holds'])
const RELOAD = ['people', 'wayin', 'holds', 'foryou', 'roles']
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
const NARROW = '(max-width: 760px)'

/** True on a phone-width window: the list and the person then take turns instead of sitting side by side. */
function useNarrow() {
  const query = typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(NARROW) : null
  const [narrow, setNarrow] = useState(() => Boolean(query?.matches))
  useEffect(() => {
    if (!query) return undefined
    const on = () => setNarrow(query.matches)
    query.addEventListener?.('change', on)
    return () => query.removeEventListener?.('change', on)
  }, [])
  return narrow
}

function Actions({ person }) {
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [error, setError] = useState(null)
  const act = async (body, undoOp = null) => {
    setBusy(body.op); setNote(null); setError(null)
    try {
      const out = await op(body)
      await reloadV3(RELOAD)
      if (body.op === 'person_ask') setNote('Hax is looking at them. Watch it in Under the desk.')
      else {
        setNote(out?.said || 'Done.')
        if (undoOp) showUndo({ text: out?.said || 'Done.', undo: async () => { await op({ ...body, op: undoOp }); await reloadV3(RELOAD) } })
      }
    } catch (e) {
      setError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not act on the person', e)
    } finally { setBusy(null) }
  }
  const id = person.id
  const talking = person.stageKey === 'talking'
  const closed = person.stageKey === 'closed'
  return (
    <>
      <div className="ne-acts">
        {person.binned ? (
          <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ op: 'person_restore', contact_id: id }, 'person_bin')}>Bring back</button>
        ) : (
          <>
            {!talking && !closed ? <button type="button" className="btn small" disabled={Boolean(busy)} onClick={() => act({ op: 'person_replied', contact_id: id })}>They replied</button> : null}
            {!talking && !closed ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'person_talked', contact_id: id })}>I talked to them</button> : null}
            {person.wayJob?.hasPlan && !person.wayJob.first && !closed ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_first', app_id: person.wayJob.appId, contact_id: id })}>Make them first</button> : null}
            <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'person_bin', contact_id: id }, 'person_restore')}>Bin</button>
          </>
        )}
        <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'person_ask', contact_id: id })}>{busy === 'person_ask' ? 'Starting…' : 'Ask Hax'}</button>
      </div>
      {note ? <p className="ne-quiet" role="status">{note}</p> : null}
      {error ? <p className="network-read-error" role="alert">{error}</p> : null}
    </>
  )
}

function Person({ person, rows, network, today, onPick }) {
  const status = statusOf(person, today)
  const step = wayStep(person)
  const story = personStory(person)
  const company = companyOf(rows, person, network)
  const job = person.jobs[0] || null
  const event = !job && person.events[0] ? person.events[0] : null
  return (
    <article className="ne-detail" aria-label={person.displayName}>
      <div className="ne-kicker">
        {job ? <>For {job.known ? <button type="button" className="link" onClick={() => openJob(job.appId)}>{job.title}</button> : <span>{job.title}</span>}{job.company ? ` at ${job.company}` : ''}</>
          : event ? <span>{event.past ? 'Met at' : 'Speaking at'} {event.name}</span>
            : <span>{person.source || 'In your network'}</span>}
      </div>
      <h2 className="ne-title">{person.displayName}</h2>
      {person.name && (person.role || person.company) ? <p className="ne-role">{[person.role, person.company].filter(Boolean).join(' at ')}</p> : null}
      <p className="ne-status">{status.head}</p>
      {status.sub ? <p className="ne-sub">{status.sub}{status.due ? <> <span className={status.late ? 'ne-late' : ''}>{status.due}</span></> : null}</p> : null}
      {step ? (
        <div className="job-progress ne-progress" aria-label={`Step ${step} of ${WAY_STEPS.length}: ${WAY_STEPS[step - 1].label}`}>
          <div className="jp-bar" aria-hidden="true">{WAY_STEPS.map((s, i) => <span key={s.id} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''} />)}</div>
          <span className="jp-label">Step {step} of {WAY_STEPS.length} · {WAY_STEPS[step - 1].label}</span>
        </div>
      ) : null}
      <Actions key={person.id} person={person} />

      {person.plan && (person.plan.opener || person.plan.why) ? (
        <section className="ne-sec" aria-label="The opener">
          <div className="sec-head"><h3 className="h2">The opener</h3><span className="sec-note">{[`Goes first for ${person.wayJob.title}`, CHANNEL_LABELS[person.plan.channel] || ''].filter(Boolean).join(' · ')}</span></div>
          {person.plan.opener ? <blockquote className="ne-opener">{person.plan.opener}</blockquote> : <p className="ne-quiet">No opener yet. Hax writes one before the first step.</p>}
          {person.plan.why || person.plan.openerReason ? <p className="ne-quiet">Why: {person.plan.openerReason || person.plan.why}</p> : null}
        </section>
      ) : null}

      <section className="ne-sec" aria-label="About them">
        <div className="sec-head"><h3 className="h2">About them</h3>{person.kindLabel ? <span className="sec-note">{person.kindLabel}</span> : null}</div>
        {person.why ? <p className="ne-body">{capital(person.why)}</p> : null}
        {person.research?.length ? person.research.map((r, i) => (
          <p key={i} className="ne-body">{r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.what}</a> : r.what}{r.on ? <span className="ne-quiet"> · read {day(r.on)}</span> : null}</p>
        )) : null}
        {story ? <p className="ne-quiet">{story}</p> : null}
        {person.reach ? <Routes reach={person.reach} /> : <p className="ne-quiet">No contact routes recorded yet.</p>}
      </section>

      {company.name && (company.people.length || company.jobs.length > 1 || company.events.length) ? (
        <section className="ne-sec" aria-label={`Also at ${company.name}`}>
          <div className="sec-head"><h3 className="h2">Also at {company.name}</h3></div>
          {company.people.length ? (
            <div className="ne-people">
              {company.people.map((p) => (
                <button key={p.id} type="button" className="ne-prow" onClick={() => onPick(p.id)}>
                  <span className="ne-pinit" aria-hidden="true">{initials(p.displayName)}</span>
                  <span className="jmain"><span className="ne-pname">{p.displayName}</span>{p.name && p.role ? <span className="jsub">{p.role}</span> : null}</span>
                  <span className="jstate-word">{rowWord(p)}</span>
                  <span className="ne-chev" aria-hidden="true"><Icon name="chevR" size={14} /></span>
                </button>
              ))}
            </div>
          ) : null}
          {company.jobs.length > 1 ? <p className="ne-quiet">Jobs here: {company.jobs.map((j, i) => <React.Fragment key={j.appId}>{i ? ', ' : ''}{j.known ? <button type="button" className="link" onClick={() => openJob(j.appId)}>{j.title}</button> : j.title}</React.Fragment>)}.</p> : null}
          {company.events.length ? <p className="ne-quiet">Events: {company.events.map((e) => `${e.name}${e.date ? ` (${day(e.date)})` : ''}`).join(', ')}.</p> : null}
        </section>
      ) : null}
    </article>
  )
}

function People({ rows, network, today, initial = null }) {
  const [filter, setFilter] = useState('all')
  const [selected, setSelected] = useState(initial || null)
  const [showClosed, setShowClosed] = useState(false)
  const [opened, setOpened] = useState(Boolean(initial))
  const narrow = useNarrow()
  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, rows.filter((r) => r.filters.has(f.id)).length])), [rows])
  const list = rows.filter((r) => r.filters.has(filter))
  const current = rows.find((r) => r.id === selected) || list.find((r) => r.group !== 'closed') || list[0] || null
  if (!rows.length) return <p className="empty">The people behind your jobs and the people Hax meets for you show here.</p>
  const pick = (id) => { setSelected(id); setOpened(true) }
  if (narrow && opened && current) {
    return (
      <div className="ne-one">
        <button type="button" className="link ne-back" onClick={() => setOpened(false)}><Icon name="chevR" size={13} /> All people</button>
        <Person key={current.id} person={current} rows={rows} network={network} today={today} onPick={(id) => { setFilter('all'); pick(id) }} />
      </div>
    )
  }
  return (
    <>
      <div className="ne-filters" role="group" aria-label="Show people from">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" className={`ne-chip${filter === f.id ? ' on' : ''}`} aria-pressed={filter === f.id} disabled={!counts[f.id] && f.id !== 'all'} onClick={() => setFilter(f.id)}>{f.label} <b>{counts[f.id]}</b></button>
        ))}
      </div>
      <div className="ne-split">
        <nav className="ne-list" aria-label="People">
          {!list.length ? <p className="ne-quiet ne-empty">No one here yet.</p> : null}
          {SECTIONS.map((s) => {
            const group = list.filter((r) => r.group === s.key)
            if (!group.length) return null
            const folded = s.key === 'closed' && !showClosed
            return (
              <section key={s.key}>
                {s.key === 'closed'
                  ? <button type="button" className="ne-group ne-fold" aria-expanded={!folded} onClick={() => setShowClosed(!showClosed)}>{s.label} <b>{group.length}</b><Icon name={folded ? 'chevR' : 'chev'} size={13} /></button>
                  : <h3 className="ne-group">{s.label} <b>{group.length}</b></h3>}
                {folded ? null : group.map((r) => (
                  <button key={r.id} type="button" className={`ne-row${current?.id === r.id ? ' on' : ''}`} aria-current={current?.id === r.id} onClick={() => pick(r.id)}>
                    <span className="jmark ne-round" aria-hidden="true">{initials(r.displayName)}</span>
                    <span className="jmain">
                      <span className="ne-rtop"><span className="ne-rname">{r.displayName}</span><span className="ne-rword">{rowWord(r)}</span></span>
                      <span className="jsub">{[r.name ? r.role : '', r.company].filter(Boolean).join(' at ')}</span>
                      {r.source ? <span className="ne-rpeople">{r.source}</span> : null}
                    </span>
                  </button>
                ))}
              </section>
            )
          })}
        </nav>
        {current && !narrow ? <Person key={current.id} person={current} rows={rows} network={network} today={today} onPick={(id) => { setFilter('all'); pick(id) }} /> : null}
      </div>
    </>
  )
}

function Events({ network, rows, onPerson }) {
  const [open, setOpen] = useState(null)
  const [past, setPast] = useState(false)
  const up = network.eventsUpcoming || []
  const done = network.eventsPast || []
  if (!up.length && !done.length) return <p className="empty">Events worth going to, found a week or two ahead, show here.</p>
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]))
  const row = (e) => {
    const link = safeUrl(e.link)
    const isOpen = open === e.id
    const people = (e.people || []).map((p) => byId[p.id]).filter(Boolean)
    return (
      <div key={e.id} className="ne-event">
        <button type="button" className="jrow ne-erow" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : e.id)}>
          <span className="jmark ne-date" aria-hidden="true">{day(e.date) || '?'}</span>
          <span className="jmain">
            <span className="jtitle"><b>{e.name}</b></span>
            <span className="jsub">{[e.time, e.venue].filter(Boolean).join(' · ')}</span>
          </span>
          <span className="jstate"><span className="jstate-word">{e.hires ? 'They hire' : e.cost ? capital(e.cost) : ''}</span>{people.length ? <span className="jstate-word muted">{people.length} {people.length === 1 ? 'person' : 'people'} you know</span> : null}</span>
          <span className="jchev" aria-hidden="true"><Icon name={isOpen ? 'chev' : 'chevR'} size={15} /></span>
        </button>
        {isOpen ? (
          <div className="ne-edetail">
            {e.why ? <p>{e.why}</p> : null}
            {e.speakers?.length ? <p className="ne-quiet">Speaking: {e.speakers.join(', ')}.</p> : e.speakersNote ? <p className="ne-quiet">{e.speakersNote}</p> : null}
            {e.hiring ? <p className="ne-quiet">Hiring: {e.hiring}.</p> : null}
            {people.length ? <p className="ne-quiet">{e.past ? 'People you met' : 'People you could meet'}: {people.map((p, i) => <React.Fragment key={p.id}>{i ? ', ' : ''}<button type="button" className="link" onClick={() => onPerson(p.id)}>{p.displayName}</button></React.Fragment>)}.</p> : null}
            {link ? <a className="link" href={link} target="_blank" rel="noreferrer noopener">Open the event page</a> : null}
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

function Communities({ rows, onPerson }) {
  const people = rows.filter((r) => r.filters.has('communities'))
  if (!people.length) return <p className="empty">Meetups, Slack and Discord groups and GitHub spaces in your tracks show here, with the people you know from each, once Hax finds them.</p>
  return (
    <div className="joblist ne-narrow">
      {people.map((p) => (
        <button key={p.id} type="button" className="jrow" onClick={() => onPerson(p.id)}>
          <span className="jmark ne-round" aria-hidden="true">{initials(p.displayName)}</span>
          <span className="jmain"><span className="jtitle"><b>{p.displayName}</b></span><span className="jsub">{p.source}</span></span>
          <span className="jstate"><span className="jstate-word">{rowWord(p)}</span></span>
        </button>
      ))}
    </div>
  )
}

export function NetworkPage() {
  const state = useV3()
  const today = todayInLondon()
  const [tab, setTab] = useState('people')
  const [pick, setPick] = useState(0)

  useEffect(() => { loadV3().catch(() => {}) }, [])

  const data = state.data
  const ways = Array.isArray(data.wayin?.ways) ? data.wayin.ways : []
  const holds = Array.isArray(data.holds) ? data.holds : Array.isArray(data.holds?.holds) ? data.holds.holds : []
  const network = useMemo(() => shapeNetwork({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, today }),
    [data.people, data.roles, data.agencies, data.events, data.wayin, today])
  const rows = useMemo(() => shapePeople(network, { ways, holds, today }), [network, data.wayin, data.holds, today])

  const loading = !state.loaded && !state.error && !network.people.length && !network.events.length
  const failedReads = NETWORK_READS.filter((key) => Boolean(state.errors?.[key]))
  const readError = failedReads.length
    ? `Could not read ${failedReads.join(', ')}. Network shows what could be read.`
    : (state.error && !state.loaded ? `Could not read the network: ${state.error}` : null)

  const communities = rows.filter((r) => r.filters.has('communities')).length
  const tabs = [
    ['people', 'People', rows.length],
    ['events', 'Events', (network.eventsUpcoming || []).length],
    ['agencies', 'Agencies', (network.agencies || []).length],
    ['communities', 'Communities', communities],
  ]
  const showPerson = (id) => { setTab('people'); setPick(id) }

  return (
    <V3Frame title="Network" sub={loading ? undefined : subline(rows, network.eventsUpcoming, today)} place="people" pageClass="network-page">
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
          {tab === 'people' ? <People key={pick || 'people'} rows={rows} network={network} today={today} initial={pick} />
            : tab === 'events' ? <Events network={network} rows={rows} onPerson={showPerson} />
              : tab === 'agencies' ? <Agencies network={network} />
                : <Communities rows={rows} onPerson={showPerson} />}
        </div>
      )}
    </V3Frame>
  )
}

export default NetworkPage
