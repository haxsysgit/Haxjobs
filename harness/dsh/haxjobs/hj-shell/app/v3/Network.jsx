// Network (owner, 2026-12-15): everyone Hax knows or reaches for the person, connected to the rest of HaxJobs. The
// people behind their jobs (each tied to its job, the same person and the same actions as on A job) and the people
// from the networking Hax does for them: events, LinkedIn, recruiters and communities. It opens on People, a working
// view grouped by whose move it is; Events, Agencies and Communities are the other tabs. Shaping: network.js and
// networkView.js. The look is design E: Jobs rows on the left, the chosen person in A job's language on the right.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon } from './icons.jsx'
import { useV3, loadV3, openJob } from './store.js'
import { PersonNext, PersonStands, PersonActions, PersonAbout, PersonOpener, CSS_PERSON } from './PersonParts.jsx'
import { shapeNetwork, safeUrl, todayInZone } from './network.js'
import { timeZone } from '../place.js'
import { SECTIONS, filterOptions, shapePeople, rowWord, subline, companyOf, initials, day, currentPerson, dueMark, rowSecondLine } from './networkView.js'
import { mailPeopleRows } from './mailPlaces.js'
import CSS_NETWORK from './network.css'
import CSS_MAIL from './mail-places.css'
// Stream A's openPerson(id) (store.js) leaves a contact to open; read through the namespace so this builds before it lands.
import * as v3store from './store.js'

const NETWORK_READS = Object.freeze(['people', 'mailPeople', 'agencies', 'events', 'roles', 'wayin', 'holds'])
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '')
const NARROW = '(max-width: 760px)'

/** A calm empty state for the Network tabs: icon, one heading and one short line, never invented numbers. */
function NetworkEmpty({ icon = 'people', title, children }) {
  return (
    <div className="ne-empty-card" role="status">
      <span className="ne-empty-ic" aria-hidden="true"><Icon name={icon} size={22} /></span>
      <b>{title}</b>
      <p>{children}</p>
    </div>
  )
}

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

function Person({ person, rows, network, today, onPick }) {
  const company = companyOf(rows, person, network)
  const job = person.jobs[0] || null
  const event = !job && person.events[0] ? person.events[0] : null
  return (
    <article className="ne-detail" aria-label={person.displayName} tabIndex={-1}>
      <h2 className="ne-title">{person.displayName}</h2>
      <p className="ne-role">
        {person.name && person.role ? <span>{person.role}{person.company ? ` at ${person.company}` : ''}</span> : null}
        {job ? <span className="ne-from">For {job.known ? <button type="button" className="link" onClick={() => openJob(job.appId)}>{job.title}</button> : job.title}</span>
          : event ? <span className="ne-from">{event.past ? 'Met at' : 'Speaking at'} {event.name}</span>
            : person.source ? <span className="ne-from">{person.source}</span> : null}
      </p>
      <PersonStands person={person} today={today} />
      <PersonNext person={person} today={today} />
      <PersonActions key={person.id} person={person} />

      {person.plan && (person.plan.opener || person.plan.why) && person.stageKey !== 'talking' ? (
        <section className="ne-sec" aria-label="The opener">
          <div className="sec-head"><h3 className="h2">The opener</h3><span className="sec-note">{person.plan.channelLabel || ''}</span></div>
          <PersonOpener plan={person.plan} />
        </section>
      ) : null}

      <PersonAbout person={person} today={today} />

      {company.name && (company.people.length || company.jobs.length > 1 || company.events.length) ? (
        <section className="ne-sec" aria-label={`Also at ${company.name}`}>
          <div className="sec-head"><h3 className="h2">Also at {company.name}</h3></div>
          {company.people.length ? (
            <p className="pp-quiet ne-also">
              {company.people.map((p, i) => (
                <React.Fragment key={p.id}>{i ? ', ' : ''}<button type="button" className="link" onClick={() => onPick(p.id)}>{p.displayName}</button></React.Fragment>
              ))}.
            </p>
          ) : null}
          {company.jobs.length > 1 ? <p className="pp-quiet">Jobs here: {company.jobs.map((j, i) => <React.Fragment key={j.appId}>{i ? ', ' : ''}{j.known ? <button type="button" className="link" onClick={() => openJob(j.appId)}>{j.title}</button> : j.title}</React.Fragment>)}.</p> : null}
          {company.events.length ? <p className="pp-quiet">Events: {company.events.map((e) => `${e.name}${e.date ? ` (${day(e.date)})` : ''}`).join(', ')}.</p> : null}
        </section>
      ) : null}
    </article>
  )
}

function People({ rows, network, today, initial = null, filter = 'all', onFilter = () => {} }) {
  const [selected, setSelected] = useState(initial || null)
  const [openFolds, setOpenFolds] = useState({})
  const [opened, setOpened] = useState(Boolean(initial))
  const narrow = useNarrow()
  const list = rows.filter((r) => r.filters.has(filter))
  const current = currentPerson(list, selected)
  // When the list and the person stack (narrow window or a narrow column), bringing the person in view is the real
  // result of tapping a row; otherwise the detail sits below the fold and nothing seems to happen.
  useEffect(() => {
    if (!selected) return undefined
    const timer = setTimeout(() => {
      const el = document.querySelector('.ne-split .ne-detail')
      if (!el) return
      const rect = el.getBoundingClientRect()
      if (rect.top > window.innerHeight * 0.5 || rect.top < 0) {
        const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true
        el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
        try { el.focus?.({ preventScroll: true }) } catch { /* focus is optional */ }
      }
    }, 80)
    return () => clearTimeout(timer)
  }, [selected, list.length])
  if (!rows.length) return <NetworkEmpty icon="people" title="No one in your network yet">The people behind your jobs and the people Hax meets for you show here.</NetworkEmpty>
  const pick = (id) => { setSelected(id); setOpened(true) }
  if (narrow && opened && current) {
    return (
      <div className="ne-one">
        <button type="button" className="link ne-back" onClick={() => setOpened(false)}><Icon name="chevR" size={13} /> All people</button>
        <Person key={current.id} person={current} rows={rows} network={network} today={today} onPick={(id) => { onFilter('all'); pick(id) }} />
      </div>
    )
  }
  return (
    <>
      <div className="ne-split">
        <nav className="ne-list" aria-label="People">
          {!list.length ? <p className="pp-quiet ne-empty">No one here yet.</p> : null}
          {SECTIONS.map((s) => {
            const group = list.filter((r) => r.group === s.key)
            if (!group.length) return null
            const foldable = s.key === 'closed' || s.folded === true
            const folded = foldable && !openFolds[s.key] && !group.some((r) => r.id === current?.id)
            return (
              <section key={s.key}>
                {foldable
                  ? <button type="button" className="ne-group ne-fold" aria-expanded={!folded} onClick={() => setOpenFolds((f) => ({ ...f, [s.key]: folded }))}>{s.label} <b>{group.length}</b><Icon name={folded ? 'chevR' : 'chev'} size={13} /></button>
                  : <h3 className="ne-group">{s.label} <b>{group.length}</b></h3>}
                {folded ? null : group.map((r) => (
                  <button key={r.id} type="button" className={`ne-row${current?.id === r.id ? ' on' : ''}`} aria-current={current?.id === r.id} onClick={() => pick(r.id)}>
                    <span className="jmark ne-round" aria-hidden="true">{initials(r.displayName)}</span>
                    <span className="jmain" title={[rowWord(r), r.name ? r.role : '', r.source].filter(Boolean).join(' · ')}>
                      <span className="ne-rtop">
                        <span className="ne-rname">{r.displayName}</span>
                        {r.due && !r.binned && r.stageKey !== 'closed' ? <span className="ne-rdue">{dueMark(r.due, today)}</span> : null}
                      </span>
                      <span className="jsub">{[rowSecondLine(r), s.key === 'stale' ? r.next?.action : ''].filter(Boolean).join(', ')}</span>
                    </span>
                  </button>
                ))}
              </section>
            )
          })}
        </nav>
        {current && !narrow ? <Person key={current.id} person={current} rows={rows} network={network} today={today} onPick={(id) => { onFilter('all'); pick(id) }} /> : null}
      </div>
    </>
  )
}

function Events({ network, rows, onPerson }) {
  const [open, setOpen] = useState(null)
  const [past, setPast] = useState(false)
  const up = network.eventsUpcoming || []
  const done = network.eventsPast || []
  if (!up.length && !done.length) return <NetworkEmpty icon="clock" title="No events yet">Events worth going to, found a week or two ahead, show here.</NetworkEmpty>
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
            {e.speakers?.length ? <p className="pp-quiet">Speaking: {e.speakers.join(', ')}.</p> : e.speakersNote ? <p className="pp-quiet">{e.speakersNote}</p> : null}
            {e.hiring ? <p className="pp-quiet">Hiring: {e.hiring}.</p> : null}
            {people.length ? <p className="pp-quiet">{e.past ? 'People you met' : 'People you could meet'}: {people.map((p, i) => <React.Fragment key={p.id}>{i ? ', ' : ''}<button type="button" className="link" onClick={() => onPerson(p.id)}>{p.displayName}</button></React.Fragment>)}.</p> : null}
            {link ? <a className="link" href={link} target="_blank" rel="noreferrer noopener">Open the event page</a> : null}
          </div>
        ) : null}
      </div>
    )
  }
  return (
    <div className="ne-narrow">
      {up.length ? <div className="joblist">{up.map(row)}</div> : <NetworkEmpty icon="clock" title="Nothing coming up yet">Events worth going to, found a week or two ahead, show here.</NetworkEmpty>}
      {done.length ? <button type="button" className="link ne-more" onClick={() => setPast(!past)}>{past ? 'Hide' : 'Show'} {done.length} past {done.length === 1 ? 'event' : 'events'}</button> : null}
      {past ? <div className="joblist ne-past">{done.map(row)}</div> : null}
    </div>
  )
}

function Agencies({ network }) {
  const list = network.agencies || []
  if (!list.length) return <NetworkEmpty icon="work" title="No agencies yet">Agencies Hax registers you with show here.</NetworkEmpty>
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
  if (!people.length) return <NetworkEmpty icon="people" title="No communities yet">Meetups, Slack and Discord groups and GitHub spaces in your tracks show here, with the people you know from each, once Hax finds them.</NetworkEmpty>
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

function MailPeople({ rows }) {
  if (!rows.length) {
    return <NetworkEmpty icon="mail" title="No personal mail yet">No one has written to you personally yet. Notices and bulk mail stay out of this list.</NetworkEmpty>
  }
  return (
    <div className="mailp-wrap ne-narrow">
      <p className="mailp-lead">People who wrote to you themselves, not bulk mail or no-reply addresses. The jobs their mail is tied to open from here.</p>
      <div className="mailp-list">
        {rows.map((p) => (
          <article key={p.id} className="mailp-row">
            <span className="jmark ne-round" aria-hidden="true">{p.initials}</span>
            <div className="mailp-main">
              <div className="mailp-top">
                <b>{p.name}</b>
                {p.domain ? <span className="mailp-domain">{p.domain}</span> : null}
                <time>{p.lastWhen}</time>
              </div>
              {p.lastSubject ? <p className="mailp-sub">{p.lastSubject}</p> : null}
              <p className="mailp-meta">{p.messages} {p.messages === 1 ? 'message' : 'messages'}{p.kindsText ? ` · ${p.kindsText}` : ''}</p>
              {p.apps.length ? (
                <div className="mailp-apps">
                  {p.apps.map((a) => <button key={a.id} type="button" className="link mailp-app" onClick={() => openJob(a.id)}>{a.label}</button>)}
                </div>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

export function NetworkPage() {
  const state = useV3()
  const today = todayInZone(new Date(), timeZone() || undefined)
  // Stream B's openNetwork(tab) leaves v3.networkTab (the hub's Events line asks for 'events'); start on it, then clear it.
  const NETWORK_TABS = ['people', 'mail', 'events', 'agencies', 'communities']
  const [tab, setTab] = useState(() => (NETWORK_TABS.includes(state.networkTab) ? state.networkTab : 'people'))
  const [pick, setPick] = useState(0)
  const [peopleFilter, setPeopleFilter] = useState('all')

  useEffect(() => { loadV3().catch(() => {}) }, [])
  // Read once and cleared, so the next visit opens on People; a request made while Network is open moves the tab too.
  useEffect(() => {
    if (state.networkTab == null) return
    if (NETWORK_TABS.includes(state.networkTab)) setTab(state.networkTab)
    state.networkTab = null
  }, [state.networkTab])
  // Needs you can open one person here: a pick left before Network mounted, and the event while it is open.
  useEffect(() => {
    const show = (id) => { if (typeof id === 'string' && id) { setPeopleFilter('all'); setTab('people'); setPick(id) } }
    show(typeof v3store.takePeoplePick === 'function' ? v3store.takePeoplePick() : null)
    const on = (e) => { show(e?.detail?.id); if (typeof v3store.takePeoplePick === 'function') v3store.takePeoplePick() }
    window.addEventListener('haxjobs:open-person', on)
    return () => window.removeEventListener('haxjobs:open-person', on)
  }, [])

  const data = state.data
  const ways = Array.isArray(data.wayin?.ways) ? data.wayin.ways : []
  const holds = Array.isArray(data.holds) ? data.holds : Array.isArray(data.holds?.holds) ? data.holds.holds : []
  const network = useMemo(() => shapeNetwork({ people: data.people, roles: data.roles, agencies: data.agencies, events: data.events, wayins: data.wayin, today }),
    [data.people, data.roles, data.agencies, data.events, data.wayin, today])
  const rows = useMemo(() => shapePeople(network, { ways, holds, today }), [network, data.wayin, data.holds, today])
  const peopleFilters = useMemo(() => filterOptions(rows), [rows])
  const mailPeople = useMemo(() => mailPeopleRows(data.mailPeople?.people, data.roles), [data.mailPeople, data.roles])

  useEffect(() => {
    if (peopleFilter !== 'all' && !peopleFilters.some((f) => f.id === peopleFilter)) setPeopleFilter('all')
  }, [peopleFilter, peopleFilters])

  const loading = !state.loaded && !state.error && !network.people.length && !network.events.length
  const failedReads = NETWORK_READS.filter((key) => Boolean(state.errors?.[key]))
  const readError = failedReads.length
    ? `Could not read ${failedReads.join(', ')}. Network shows what could be read.`
    : (state.error && !state.loaded ? `Could not read the network: ${state.error}` : null)

  const communities = rows.filter((r) => r.filters.has('communities')).length
  const tabs = [
    ['people', 'People', rows.length],
    ['mail', 'Mail', mailPeople.length],
    ['events', 'Events', (network.eventsUpcoming || []).length],
    ['agencies', 'Agencies', (network.agencies || []).length],
    ['communities', 'Communities', communities],
  ]
  const showPerson = (id) => { setPeopleFilter('all'); setTab('people'); setPick(id) }

  return (
    <V3Frame title="Network" sub={loading ? undefined : subline(rows, network.eventsUpcoming, today)} place="people" pageClass="network-page">
      <style>{CSS_NETWORK}</style>
      <style>{CSS_PERSON}</style>
      <style>{CSS_MAIL}</style>
      {loading ? <p className="network-loading" role="status">Reading the network…</p> : (
        <div className="ne">
          {readError ? <p className="network-read-error" role="status">{readError}</p> : null}
          <div className="jobs-bar">
            <div className="tabs" role="tablist" aria-label="Network view">
              {tabs.map(([key, label, n]) => (
                <button key={key} type="button" role="tab" aria-selected={tab === key} className={`tab${tab === key ? ' on' : ''}`} onClick={() => setTab(key)}>{label} <b>{n}</b></button>
              ))}
            </div>
            {tab === 'people' && rows.length ? (
              <select className="plain trackselect ne-source" aria-label="Show people from" value={peopleFilter} onChange={(e) => setPeopleFilter(e.target.value)}>
                {peopleFilters.map((f) => <option key={f.id} value={f.id}>{f.label} ({f.count})</option>)}
              </select>
            ) : null}
          </div>
          {tab === 'people' ? <People key={pick || 'people'} rows={rows} network={network} today={today} initial={pick} filter={peopleFilter} onFilter={setPeopleFilter} />
            : tab === 'mail' ? <MailPeople rows={mailPeople} />
              : tab === 'events' ? <Events network={network} rows={rows} onPerson={showPerson} />
                : tab === 'agencies' ? <Agencies network={network} />
                  : <Communities rows={rows} onPerson={showPerson} />}
        </div>
      )}
    </V3Frame>
  )
}

export default NetworkPage
