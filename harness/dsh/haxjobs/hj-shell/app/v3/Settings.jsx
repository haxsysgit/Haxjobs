// Plan 041 S1/S2: the global Settings modal. HaxJobs' own control room, not a developer settings page: warm HaxJobs
// surfaces, plain job-search words, meaningful motion that helps a setting show
// what it means (and respects reduced motion), and short copy rather than walls of explanation. Opened from the account
// menu and from You, over any place. The left rail and search come from settings.js; every section renders real reads
// and checked ops.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CSS_SETTINGS from './settings.css'
import { Icon, Mark } from './icons.jsx'
import { useV3, closeSettings, setSettingsSection, setSettingsQuery, setV3Theme, setRawTrail, setYouTab, setYouConnector, goPlace, openWatch, reloadV3 } from './store.js'
import { harnessWords, settingsNavGroups, searchSettings, settingsSection } from './settings.js'
import { op, approvalOwner, runtimeOwner, settingsOwner, appOwner, signinAllowOwner } from '../live.js'
import { showUndo } from './undo.js'
import { YouConnectors } from './Connectors.jsx'
import { CredentialsTab } from './Credentials.jsx'
import { cleanLabel, permissionRef, refAttrs } from './ask.js'
import { THEMES } from './themes.js'
import { dateFormat } from '../when.js'
import { TeamSection } from './SettingsTeam.jsx'
import { ChatSection } from './SettingsChat.jsx'
import { PartsSection } from './Parts.jsx'

const SECTION_COMPONENT = {
  person: PersonSection,
  search: SearchSection,
  notifications: NotificationsSection,
  team: TeamSection,
  permissions: PermissionsSection,
  connectors: ConnectorsSection,
  credentials: CredentialsSection,
  chat: ChatSection,
  appearance: AppearanceSection,
  privacy: PrivacySection,
  desktop: DesktopSection,
  parts: PartsSection,
  about: AboutSection,
}

const openYouTab = (tab = 'model') => { closeSettings(); setYouTab(tab); goPlace('hj-you') }
const openPlace = (key, then = null) => { closeSettings(); goPlace(key); if (then) setTimeout(then, 180) }

// The modal has one live host at a time: the rail's foot on wide layouts, or You when the rail is hidden on narrow
// screens. The first host to mount claims the modal; the other returns nothing, so only one dialog ever exists.
let activeSettingsHost = null

/** Mounted in the rail's foot (and in You for narrow layouts), so Settings opens over every place. */
export function SettingsHost() {
  const state = useV3()
  const idRef = useRef(null)
  if (!idRef.current) idRef.current = {}
  if (!activeSettingsHost) activeSettingsHost = idRef.current
  const mine = activeSettingsHost === idRef.current
  useEffect(() => {
    if (!mine) return undefined
    return () => { if (activeSettingsHost === idRef.current) activeSettingsHost = null }
  }, [mine])
  if (!state.settingsOpen || !mine || typeof document === 'undefined') return null
  // Portal to the body: the rail can be hidden on narrow layouts while still hosting the single dialog.
  return createPortal(<SettingsModal state={state} />, document.body)
}

function SettingsModal({ state }) {
  const closeRef = useRef(null)
  const modalRef = useRef(null)
  const searchRef = useRef(null)
  const contentRef = useRef(null)
  const restoreRef = useRef(null)
  const query = state.settingsQuery || ''
  const section = settingsSection(state.settingsSection)
  const results = useMemo(() => searchSettings(query), [query])
  const searching = query.trim().length > 0
  const groups = useMemo(() => settingsNavGroups(), [])
  const first = state.person.first || ''

  useEffect(() => {
    restoreRef.current = typeof document !== 'undefined' ? document.activeElement : null
    try { document.body.style.overflow = 'hidden' } catch { /* no body */ }
    const timer = setTimeout(() => { try { modalRef.current?.focus?.({ preventScroll: true }) } catch { /* ignore */ } }, 30)
    const onKey = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); closeSettings(); return }
      if (event.key !== 'Tab') return
      const root = closeRef.current?.closest?.('.hjs-modal')
      if (!root) return
      const items = [...root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((el) => !el.disabled && el.offsetParent !== null)
      if (!items.length) return
      const firstItem = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === firstItem) { event.preventDefault(); last.focus() } else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); firstItem.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', onKey)
      try { document.body.style.overflow = '' } catch { /* no body */ }
      const back = restoreRef.current
      if (back && typeof back.focus === 'function') setTimeout(() => { try { back.focus() } catch { /* gone */ } }, 20)
    }
  }, [])

  const navigate = (id, anchor = null) => {
    setSettingsSection(id)
    setSettingsQuery('')
    if (anchor) {
      setTimeout(() => {
        try {
          const el = contentRef.current?.querySelector?.(`[data-setting="${anchor}"]`)
          if (el?.scrollIntoView) el.scrollIntoView({ block: 'start', behavior: 'smooth' })
        } catch { /* content may be loading */ }
      }, 80)
    } else {
      try { contentRef.current?.scrollTo?.({ top: 0 }) } catch { /* ignore */ }
    }
  }

  const Body = SECTION_COMPONENT[section.id] || PersonSection
  return (
    <div className="hjs-scrim hj3" data-theme={state.theme} data-hj-theme={state.themeId} onMouseDown={(e) => { if (e.target === e.currentTarget) closeSettings() }}>
      <style>{CSS_SETTINGS}</style>
      <div className="hjs-modal" ref={modalRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="hjs-title">
        <aside className="hjs-side">
          <div className="hjs-brand"><span className="hjs-brand-mark" aria-hidden="true"><Mark size={20} /></span><span>HaxJobs</span></div>
          <div className="hjs-side-head">
            <h2 id="hjs-title">Settings</h2>
            <span className="hjs-context">{first ? `${first}'s search` : 'Your search'}</span>
          </div>
          <label className="hjs-search">
            <Icon name="search" size={15} />
            <input ref={searchRef} type="search" value={query} placeholder="Find a setting" aria-label="Search settings"
              onChange={(e) => setSettingsQuery(e.target.value)} autoComplete="off" spellCheck="false" />
            {query ? <button type="button" className="hjs-search-clear" onClick={() => setSettingsQuery('')} aria-label="Clear search"><Icon name="x" size={12} /></button> : null}
          </label>
          <nav className="hjs-nav" aria-label="Settings sections">
            {groups.map((g) => (
              <div className="hjs-nav-group" key={g.id}>
                <div className="hjs-group-label">{g.label}</div>
                {g.sections.map((s) => (
                  <button key={s.id} type="button" className={`hjs-nav-btn${!searching && section.id === s.id ? ' on' : ''}`}
                    aria-current={!searching && section.id === s.id ? 'page' : undefined} onClick={() => navigate(s.id)}>
                    <Icon name={s.icon} size={16} /><span>{s.label}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
          <div className="hjs-side-foot">Local only</div>
        </aside>
        <main className="hjs-main">
          <header className="hjs-head">
            <div>
              <h1>{searching ? 'Search results' : section.title}</h1>
              <p>{searching ? `Settings matching “${query.trim()}”` : section.sub}</p>
            </div>
            <button ref={closeRef} type="button" className="hjs-close" onClick={closeSettings} aria-label="Close settings"><Icon name="x" size={16} /></button>
          </header>
          <div className="hjs-content" ref={contentRef}>
            <div className="hjs-panel" key={searching ? 'search' : section.id}>
              {searching ? <SearchResults results={results} onOpen={navigate} /> : <Body state={state} navigate={navigate} />}
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}

function SearchResults({ results, onOpen }) {
  const rows = useMemo(() => {
    const seen = new Set()
    return results.rows.filter((r) => { const k = `${r.section}:${r.title}`; if (seen.has(k)) return false; seen.add(k); return true })
  }, [results])
  if (!rows.length && !results.sections.length) return <p className="hjs-empty">No settings match that. Try “password”, “Gmail” or “approvals”.</p>
  return (
    <>
      {rows.length ? (
        <div className="hjs-card">
          {rows.map((r) => {
            const s = settingsSection(r.section)
            return (
              <button key={`${r.section}:${r.title}`} type="button" className="hjs-result" onClick={() => onOpen(r.section, r.anchor)}>
                <span className="hjs-result-ic"><Icon name={s.icon} size={15} /></span>
                <span className="hjs-result-main"><b>{r.title}</b><span>{s.label}</span></span>
                <Icon name="chevR" size={13} />
              </button>
            )
          })}
        </div>
      ) : null}
      {results.sections.length ? (
        <div className="hjs-card hjs-card-gap">
          <div className="hjs-list-head">Sections</div>
          {results.sections.map((s) => (
            <button key={s.id} type="button" className="hjs-result" onClick={() => onOpen(s.id)}>
              <span className="hjs-result-ic"><Icon name={s.icon} size={15} /></span>
              <span className="hjs-result-main"><b>{s.title}</b><span>{s.sub}</span></span>
              <Icon name="chevR" size={13} />
            </button>
          ))}
        </div>
      ) : null}
    </>
  )
}

export function Row({ id, title, desc, badge, children, tag = null }) {
  return (
    <div className="hjs-row" data-setting={id}>
      <div className="hjs-row-main">
        <div className="hjs-row-title"><b>{title}</b>{badge ? <span className="hjs-badge">{badge}</span> : null}{tag}</div>
        {desc ? <p>{desc}</p> : null}
      </div>
      {children ? <div className="hjs-row-control">{children}</div> : null}
    </div>
  )
}

export function Switch({ on, onChange, label, disabled = false }) {
  return (
    <button type="button" className={`hjs-switch${on ? ' on' : ''}`} role="switch" aria-checked={on} aria-label={label} disabled={disabled}
      onClick={() => onChange(!on)}><i /></button>
  )
}

/* ---------- Person ---------- */

function PersonSection({ state, navigate }) {
  const name = state.person.fullName || 'You'
  const about = state.data.about
  const place = state.data.settings?.settings?.place ?? {}
  const [placeCountry, setPlaceCountry] = useState(place.country ?? '')
  const [placeZone, setPlaceZone] = useState(place.time_zone ?? '')
  const [placeCurrency, setPlaceCurrency] = useState(place.currency ?? '')
  const [placeErr, setPlaceErr] = useState(null)
  useEffect(() => {
    setPlaceCountry(place.country ?? '')
    setPlaceZone(place.time_zone ?? '')
    setPlaceCurrency(place.currency ?? '')
  }, [place.country, place.time_zone, place.currency])
  const savePlace = async () => {
    setPlaceErr(null)
    if (!placeCountry.trim() || !placeZone.trim() || !placeCurrency.trim()) {
      setPlaceErr('Enter a country, time zone and currency together.')
      return
    }
    try {
      await settingsOwner({ place: { country: placeCountry, time_zone: placeZone, currency: placeCurrency } })
      await reloadV3(['settings', 'watch'])
      showUndo({ text: 'Your place and money saved.' })
    } catch (e) { setPlaceErr(String(e?.message ?? e)) }
  }
  const initial = String(name).trim()[0]?.toUpperCase() || 'Y'
  return (
    <>
      <div className="hjs-person">
        <span className="hjs-avatar" aria-hidden="true">{initial}</span>
        <div><b>{name}</b></div>
      </div>
      <Row id="person-profile" title="Your profile and record" desc="Your experience, evidence and preferences.">
        <button type="button" className="hjs-btn" onClick={() => openYouTab('model')}>Open You</button>
      </Row>
      <Row id="person-data" title="Where your search lives" desc="Your record, CVs, documents, mail and decisions stay here." badge="Local only" />
      <Row id="person-place" title="Your place and money" desc="The country, time zone and currency Hax uses for dates, times, pay and right-to-work words.">
        <div className="hjs-ctlrow">
          <label className="hjs-check"><span>Country</span><input type="text" className="hjs-text" aria-label="Country" placeholder="Country" value={placeCountry} onChange={(e) => setPlaceCountry(e.target.value)} /></label>
          <label className="hjs-check"><span>Time zone</span><input type="text" className="hjs-text" aria-label="Time zone" placeholder="Your time zone" value={placeZone} onChange={(e) => setPlaceZone(e.target.value)} /></label>
          <label className="hjs-check"><span>Currency</span><input type="text" className="hjs-text" aria-label="Currency" placeholder="Three-letter code" value={placeCurrency} onChange={(e) => setPlaceCurrency(e.target.value)} /></label>
          <button type="button" className="hjs-btn" onClick={savePlace}>Save</button>
        </div>
        {placeErr ? <span className="hjs-hint" role="alert">{placeErr}</span> : null}
      </Row>
      <Row id="person-people" title="People on this computer" desc={about ? `${about.people.filter((x) => x.open).map((x) => x.name).join('') || name} is open. Switching takes effect next time HaxJobs starts.` : 'Your search lives in this person folder.'}>
        {about && about.people.length > 1 ? about.people.filter((x) => !x.open).map((x) => <button key={x.id} type="button" className="hjs-btn" onClick={async () => { try { const out = await appOwner({ action: 'switch_person', id: x.id }); if (out?.restart_required) showUndo({ text: `Next start: ${x.name}. Close and reopen HaxJobs to switch.` }); await reloadV3(['about']) } catch (e) { console.warn('haxjobs: switch person did not finish', e) } }}>Switch to {x.name}</button>) : <span className="hjs-hint">{about?.people.length === 1 ? 'One person on this computer.' : ''}</span>}
      </Row>
      <Row id="person-rules" title="Person rules" desc="How Hax speaks and acts for you.">
        <button type="button" className="hjs-btn" onClick={() => openYouTab('rules')}>Open Person rules</button>
      </Row>
      <div className="hjs-links hjs-gap-top">
        <button type="button" className="hjs-linkbtn" onClick={() => navigate('permissions')}><Icon name="shield" size={15} /><span>Permissions and approvals</span><Icon name="chevR" size={13} /></button>
        <button type="button" className="hjs-linkbtn" onClick={() => navigate('connectors')}><Icon name="plug" size={15} /><span>Connectors</span><Icon name="chevR" size={13} /></button>
        <button type="button" className="hjs-linkbtn" onClick={() => navigate('credentials')}><Icon name="key" size={15} /><span>Passwords and sign-ins</span><Icon name="chevR" size={13} /></button>
      </div>
    </>
  )
}

/* ---------- Search and watch ---------- */

function SearchSection({ state, navigate }) {
  const settings = state.data.settings?.settings
  const watch = state.data.settings?.watch
  const placeZone = settings?.place?.time_zone
  const zoneWords = placeZone ? `your time zone (${placeZone})` : 'your time zone'
  const hours = settings?.watch?.hours ?? [8, 20]
  const waitingDays = settings?.waiting?.reply_days
  const checksPerLook = settings?.watch?.checks_per_look
  const schedule = settings?.watch?.schedule !== false
  const away = state.data.permissions?.rows?.find((r) => r.id === 'away')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const spending = settings?.spending ?? { enabled: true, daily_tokens: 10000000, monthly_tokens: 200000000 }
  const [spendDaily, setSpendDaily] = useState(String(spending.daily_tokens))
  const [spendMonthly, setSpendMonthly] = useState(String(spending.monthly_tokens))
  const [waitInput, setWaitInput] = useState(waitingDays ?? '')
  const [checksInput, setChecksInput] = useState(checksPerLook ?? '')
  const allowSites = Array.isArray(state.data.approvals?.signin_allow) ? state.data.approvals.signin_allow : []
  const [allowHost, setAllowHost] = useState('')
  const allowSignIn = async (action, host) => {
    setBusy(true); setErr(null)
    try { await signinAllowOwner({ action, host: host ?? allowHost }); await reloadV3(['approvals', 'settings']); if (action === 'allow') setAllowHost(''); showUndo({ text: action === 'allow' ? 'Sign-in allowed for that site without asking again.' : 'That site asks for sign-in again.' }) }
    catch (e) { setErr(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  useEffect(() => { setSpendDaily(String(spending.daily_tokens)); setSpendMonthly(String(spending.monthly_tokens)) }, [spending.daily_tokens, spending.monthly_tokens])
  useEffect(() => { setWaitInput(waitingDays ?? ''); setChecksInput(checksPerLook ?? '') }, [waitingDays, checksPerLook])
  const save = async (patch, note) => {
    setBusy(true); setErr(null)
    try { await settingsOwner(patch); await reloadV3(['settings', 'watch']); showUndo({ text: note }) }
    catch (e) { setErr(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  const saveSpending = () => {
    const d = Number(spendDaily), m = Number(spendMonthly)
    if (!Number.isInteger(d) || !Number.isInteger(m)) { setErr('Use whole numbers of tokens for the ceiling.'); return }
    save({ spending: { daily_tokens: d, monthly_tokens: m } }, `Spending ceiling saved: ${d.toLocaleString()} tokens a day, ${m.toLocaleString()} a month.`)
  }
  const toggleHour = (h) => {
    const next = hours.includes(h) ? hours.filter((x) => x !== h) : [...hours, h].sort((a, b) => a - b)
    if (!next.length) { setErr('Keep at least one look time.'); return }
    save({ watch: { hours: next } }, `${boards ? 'Watch now looks' : 'The round now runs'} at ${next.map((x) => `${String(x).padStart(2, '0')}:00`).join(' and ')}.`)
  }
  const times = [8, 12, 18, 20]
  const sources = watch?.sources
  // Plan 048: a look at job boards belongs to a plan the person agreed. The set times still read mail and tidy up.
  const boards = watch?.in_use !== false
  const looks = watch?.looks ?? []
  const atTimes = hours.map((x) => `${String(x).padStart(2, '0')}:00`).join(' and ')
  const sourceLine = watch?.configured ? `${sources.companies} companies, ${sources.sweep_boards} boards and ${sources.sites} sites.` : looks.length ? `Your plan looks for you: ${[...new Set(looks.map((l) => l.title))].join(' and ')}.` : 'Your watch is set up.'
  const awayLine = away?.value === 'always' ? 'Hax keeps finding and preparing while you are away. Anything that leaves still asks.' : away?.value === 'never' ? 'Background work while you are away is off.' : 'Background work while you are away asks first.'
  return (
    <>
      <Row id="search-watch" title={boards ? 'Watch schedule' : 'Morning and evening round'} desc={schedule ? `${boards ? 'Hax looks and reads new mail' : 'Hax reads new mail and tidies up'} at ${atTimes}, ${zoneWords}.${boards ? '' : ' No plan of yours needs job boards, so none are read.'}` : boards ? 'Scheduled looks are off. Your watch sources stay ready.' : 'Off. New mail is read when you ask.'} badge={schedule ? 'On' : 'Off'}>
        <Switch on={schedule} label={boards ? 'Watch schedule' : 'Morning and evening round'} disabled={busy} onChange={(on) => save({ watch: { schedule: on } }, `${boards ? 'Watch schedule' : 'The morning and evening round'} is ${on ? 'on' : 'off'}.`)} />
      </Row>
      <Row id="search-watch-times" title={boards ? 'Look times' : 'Times of day'} desc={`Whole hours in ${zoneWords}. Up to four a day.`}>
        <div className="hjs-ctlrow">
          {times.map((h) => <label key={h} className="hjs-check"><input type="checkbox" checked={hours.includes(h)} disabled={busy || !schedule} onChange={() => toggleHour(h)} /><span>{String(h).padStart(2, '0')}:00</span></label>)}
        </div>
      </Row>
      <Row id="search-waiting" title="Follow up after no reply" desc={waitingDays === null || waitingDays === undefined ? 'Not set yet. Set it here, and Hax waits that many days before suggesting a follow-up.' : `Hax waits ${waitingDays} day${waitingDays === 1 ? '' : 's'} before suggesting a follow-up.`}>
        <div className="hjs-ctlrow">
          <input className="hjs-num" type="number" min="0" max="365" aria-label="Days before a follow-up" value={waitInput} disabled={busy} onChange={(e) => setWaitInput(e.target.value)} />
          <button type="button" className="hjs-btn" disabled={busy || waitInput === '' || !Number.isInteger(Number(waitInput)) || Number(waitInput) < 0 || Number(waitInput) > 365} onClick={() => save({ waiting: { reply_days: Number(waitInput) } }, 'Follow-up days saved.')}>Save</button>
        </div>
      </Row>
      <Row id="search-checks" title="Checks after each look" desc={checksPerLook === null || checksPerLook === undefined ? 'Not set yet. Set it here, and Hax checks that many new roles after each look, cheapest checks first.' : `Hax checks up to ${checksPerLook} new role${checksPerLook === 1 ? '' : 's'} after each look, cheapest checks first.`}>
        <div className="hjs-ctlrow">
          <input className="hjs-num" type="number" min="0" max="50" aria-label="Checks per look" value={checksInput} disabled={busy} onChange={(e) => setChecksInput(e.target.value)} />
          <button type="button" className="hjs-btn" disabled={busy || checksInput === '' || !Number.isInteger(Number(checksInput)) || Number(checksInput) < 0 || Number(checksInput) > 50} onClick={() => save({ watch: { checks_per_look: Number(checksInput) } }, 'Checks per look saved.')}>Save</button>
        </div>
      </Row>
      {boards ? <Row id="search-sources" title="Watch sources" desc={sourceLine}>
        <button type="button" className="hjs-btn" onClick={() => openPlace('hj-hub', openWatch)}>Open watch</button>
      </Row> : null}
      <Row id="signin-allow" title="Sign-in sites" desc={allowSites.length ? 'Sites where Hax may sign in without asking again. Sign-up and password reset still ask.' : 'Hax asks before every sign-in. Add one exact site here, or approve a sign-in card once, and later sign-ins on that site do not ask again.'} badge={allowSites.length ? `${allowSites.length} site${allowSites.length === 1 ? '' : 's'}` : 'Ask each time'}>
        <div className="hjs-signin-sites">
          {allowSites.length ? (
            <ul className="hjs-site-list" aria-label="Sign-in sites allowed">
              {allowSites.map((x) => <li key={x.host}><span>{x.host}</span><button type="button" className="hjs-btn" disabled={busy} onClick={() => allowSignIn('revoke', x.host)}>Remove</button></li>)}
            </ul>
          ) : null}
          <div className="hjs-ctlrow">
            <label className="hjs-check"><span>Site</span><input type="text" className="hjs-text hjs-site-input" aria-label="Site host for sign-in" placeholder="careers.example.com" value={allowHost} disabled={busy} onChange={(e) => setAllowHost(e.target.value)} /></label>
            <button type="button" className="hjs-btn" disabled={busy || !allowHost.trim()} onClick={() => allowSignIn('allow')}>Allow sign-in</button>
          </div>
        </div>
      </Row>
      <Row id="spend-ceiling" title="Spending ceiling" desc={spending.enabled === false ? 'Off. Background runs still have their own token and time limits. Your chats have no limit.' : `Hax starts no new background run once those runs have used ${Number(spending.daily_tokens).toLocaleString()} tokens (how much Hax reads and writes) today or ${Number(spending.monthly_tokens).toLocaleString()} this month. Your chats are not counted or stopped.`} badge={spending.enabled === false ? 'Off' : 'On'}>
        <div className="hjs-ctlrow">
          <label className="hjs-check"><span>Day</span><input className="hjs-num" type="number" min="1000" step="1000" aria-label="Daily token ceiling" value={spendDaily} disabled={busy} onChange={(e) => setSpendDaily(e.target.value)} /></label>
          <label className="hjs-check"><span>Month</span><input className="hjs-num" type="number" min="1000" step="1000" aria-label="Monthly token ceiling" value={spendMonthly} disabled={busy} onChange={(e) => setSpendMonthly(e.target.value)} /></label>
          <button type="button" className="hjs-btn" disabled={busy} onClick={saveSpending}>Save ceiling</button>
        </div>
      </Row>
      <Row id="search-away" title="Working hours and away" desc={awayLine} badge={away ? (away.value === 'always' ? 'Working' : away.value === 'ask' ? 'Ask first' : 'Off') : null}>
        <button type="button" className="hjs-btn" onClick={() => navigate('permissions')}>Permissions</button>
      </Row>
      {err ? <p className="hjs-error" role="alert">{err}</p> : null}
    </>
  )
}

/* ---------- Notifications ---------- */

function NotificationsSection({ state, navigate }) {
  const pendingApprovals = state.data.approvals?.pending?.length ?? 0
  const settings = state.data.settings?.settings
  const placeZone = settings?.place?.time_zone
  const zoneWords = placeZone ? `your time zone (${placeZone})` : 'your time zone'
  const n = settings?.notifications
  const quiet = n?.quiet_hours ?? { enabled: false, start: '22:00', end: '07:00' }
  const digest = n?.digest ?? 'morning'
  const budget = n?.daily_budget ?? 3
  const notice = state.data.mailPermissions?.tools?.find((t) => t.id === 'mail_notify')?.value ?? n?.email_notices ?? 'ask'
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const spending = settings?.spending ?? { enabled: true, daily_tokens: 10000000, monthly_tokens: 200000000 }
  const [spendDaily, setSpendDaily] = useState(String(spending.daily_tokens))
  const [spendMonthly, setSpendMonthly] = useState(String(spending.monthly_tokens))
  const allowSites = Array.isArray(state.data.approvals?.signin_allow) ? state.data.approvals.signin_allow : []
  const [allowHost, setAllowHost] = useState('')
  const allowSignIn = async (action, host) => {
    setBusy(true); setErr(null)
    try { await signinAllowOwner({ action, host: host ?? allowHost }); await reloadV3(['approvals', 'settings']); if (action === 'allow') setAllowHost(''); showUndo({ text: action === 'allow' ? 'Sign-in allowed for that site without asking again.' : 'That site asks for sign-in again.' }) }
    catch (e) { setErr(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  useEffect(() => { setSpendDaily(String(spending.daily_tokens)); setSpendMonthly(String(spending.monthly_tokens)) }, [spending.daily_tokens, spending.monthly_tokens])
  const save = async (patch, note) => {
    setBusy(true); setErr(null)
    try {
      await settingsOwner(patch); await reloadV3(['settings', 'mailPermissions']); showUndo({ text: note })
    } catch (e) { setErr(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  const openNeeds = () => openPlace('hj-hub', () => { try { globalThis.dispatchEvent(new CustomEvent('haxjobs:open-needs', { detail: {} })) } catch { /* ignore */ } })
  const openFeed = () => openPlace('hj-hub', () => { try { globalThis.dispatchEvent(new CustomEvent('haxjobs:open-notifications', { detail: {} })) } catch { /* ignore */ } })
  return (
    <>
      <Row id="notif-needs" title="Needs you" desc={pendingApprovals ? `${pendingApprovals} waiting for your yes.` : 'Approvals waiting for your yes.'}>
        {pendingApprovals
          ? <button type="button" className="hjs-btn" onClick={openNeeds}>Open Needs you</button>
          : <button type="button" className="hjs-btn" onClick={() => navigate('permissions')}>Approvals</button>}
      </Row>
      <Row id="notif-feed" title="Notifications" desc="Replies, interviews and Hax updates.">
        <button type="button" className="hjs-btn" onClick={openFeed}>Open notifications</button>
      </Row>
      <Row id="notif-quiet" title="Quiet hours" desc={quiet.enabled ? `No email notices from ${quiet.start} to ${quiet.end}, ${zoneWords}.` : 'Email notices can arrive at any hour.'} badge={quiet.enabled ? 'On' : 'Off'}>
        <div className="hjs-ctlrow">
          <Switch on={quiet.enabled} label="Quiet hours" disabled={busy} onChange={(on) => save({ notifications: { quiet_hours: { enabled: on } } }, on ? 'Quiet hours are on.' : 'Quiet hours are off.')} />
          <input className="hjs-time" type="time" aria-label="Quiet hours start" value={quiet.start} disabled={busy || !quiet.enabled} onChange={(e) => save({ notifications: { quiet_hours: { start: e.target.value } } }, 'Quiet hours saved.')} />
          <span className="hjs-to">to</span>
          <input className="hjs-time" type="time" aria-label="Quiet hours end" value={quiet.end} disabled={busy || !quiet.enabled} onChange={(e) => save({ notifications: { quiet_hours: { end: e.target.value } } }, 'Quiet hours saved.')} />
        </div>
      </Row>
      <Row id="notif-digest" title="Day list" desc="Which of the scheduled looks also writes your day list.">
        <select className="hjs-select" aria-label="Digest" value={digest} disabled={busy} onChange={(e) => save({ notifications: { digest: e.target.value } }, 'Digest saved.')}>
          <option value="morning">Morning</option>
          <option value="evening">Evening</option>
          <option value="off">Off</option>
        </select>
      </Row>
      <Row id="notif-budget" title="Daily notice budget" desc="Most email notices Hax may send you in a day.">
        <input className="hjs-num" type="number" min="0" max="19" aria-label="Daily notice budget" value={budget} disabled={busy} onChange={(e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v >= 0 && v <= 19) save({ notifications: { daily_budget: v } }, 'Daily notice budget saved.') }} />
      </Row>
      <Row id="notif-email" title="Email notices" desc="A fixed notice from your own Gmail to yourself. This is the Gmail mail_notify tool permission.">
        <div className="hjs-seg" role="group" aria-label="Email notices">
          {['always', 'ask', 'never'].map((v) => <button key={v} type="button" className={notice === v ? 'on' : ''} disabled={busy} onClick={() => save({ notifications: { email_notices: v } }, 'Email notices saved.')}>{v === 'always' ? 'Always' : v === 'ask' ? 'Ask first' : 'Never'}</button>)}
        </div>
      </Row>
      {err ? <p className="hjs-error" role="alert">{err}</p> : null}
    </>
  )
}

/* ---------- Permissions and approvals ---------- */

function PermissionsSection({ state, navigate }) {
  return (
    <>
      <RuntimeAccess state={state} />
      <WhatHaxMayDo state={state} />
      <StandingRules state={state} navigate={navigate} />
      <GmailSummary state={state} navigate={navigate} />
      <Approvals state={state} />
    </>
  )
}

function RuntimeAccess({ state }) {
  const runtime = state.data.runtime
  const err = state.errors.runtime
  const [busy, setBusy] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [ack, setAck] = useState(false)
  const [note, setNote] = useState(null)
  const [saved, setSaved] = useState('')
  const current = runtime?.defaultOptions?.find((o) => o.value === runtime.defaultPreset) || null
  useEffect(() => {
    if (!confirm) return undefined
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault(); event.stopPropagation()
      setConfirm(null); setAck(false)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [confirm])
  const apply = async (preset, confirmed = false) => {
    const before = runtime?.defaultPreset
    setBusy(preset); setNote(null)
    try {
      await runtimeOwner({ action: 'set_default', preset, ...(confirmed ? { confirm_full_access: true } : {}) })
      await reloadV3(['runtime'])
      setConfirm(null); setAck(false)
      const nextName = runtime?.defaultOptions?.find((o) => o.value === preset)?.name || preset
      setSaved(`New chats will use ${nextName}.`)
      if (before && before !== preset) {
        showUndo({ text: `New chats will use ${nextName}.`, undo: async () => { try { await runtimeOwner({ action: 'set_default', preset: before }); await reloadV3(['runtime']) } catch { /* stay on the saved choice */ } } })
      }
    } catch (e) {
      setNote(e?.message || 'That did not save. Try again when you can.')
      console.warn('haxjobs: runtime default did not save', e)
    } finally { setBusy(null) }
  }
  const choose = (option) => {
    if (!runtime || option.value === runtime.defaultPreset || busy) return
    if (option.value === 'danger-full-access') { setAck(false); setConfirm(option); return }
    void apply(option.value)
  }
  if (err) return <section data-setting="permissions-runtime"><div className="hjs-sec-head"><h2>Runtime access</h2></div><p className="hjs-error">Runtime access could not be read: {err}</p></section>
  if (!runtime) return <section data-setting="permissions-runtime"><div className="hjs-sec-head"><h2>Runtime access</h2></div><p className="hjs-empty">Reading runtime access…</p></section>
  const options = runtime.defaultOptions || runtime.options || []
  return (
    <section data-setting="permissions-runtime">
      <div className="hjs-sec-head"><h2>Runtime access</h2><p>What Hax's own tools can reach. Applications, sign-ins and mail still ask first.</p></div>
      {note ? <p className="hjs-error" role="alert">{note}</p> : null}
      <p className="hjs-sr" role="status" aria-live="polite">{saved}</p>
      <div className="hjs-rows">
        {options.map((o) => {
          const isDefault = o.value === runtime.defaultPreset
          return (
            <div className="hjs-row hjs-runtime-row" key={o.value} data-setting={`runtime-${o.value}`}>
              <div className="hjs-row-main">
                <div className="hjs-row-title"><b>{o.name}</b>{isDefault ? <span className="hjs-tag">Default</span> : null}</div>
                <p>{o.description}</p>
              </div>
              <div className="hjs-row-control">
                {isDefault ? null : <button type="button" className="hjs-btn" disabled={Boolean(busy)} onClick={() => choose(o)}>{busy === o.value ? 'Saving…' : 'Use for new chats'}</button>}
              </div>
            </div>
          )
        })}
      </div>
      <p className="hjs-note">New chats only. Switch this chat beside the message box.</p>
      {confirm ? (
        <div className="hjs-confirm-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) { setConfirm(null); setAck(false) } }}>
          <div className="hjs-confirm" role="alertdialog" aria-modal="true" aria-labelledby="hjs-full-title">
            <h3 id="hjs-full-title">Turn on Full access?</h3>
            <p>New chats can read and change anything on this computer without asking.</p>
            <p>HaxJobs still asks before applications, declarations, sign-ins and mail leave the house.</p>
            <label className="hjs-confirm-check"><input type="checkbox" checked={ack} disabled={Boolean(busy)} onChange={(e) => setAck(e.target.checked)} /><span>I understand Full access removes DSH's file and command guards for new chats.</span></label>
            {note ? <p className="hjs-error" role="alert">{note}</p> : null}
            <div className="hjs-confirm-foot">
              <button type="button" className="hjs-btn" disabled={Boolean(busy)} onClick={() => { setConfirm(null); setAck(false) }}>Cancel</button>
              <button type="button" className="hjs-btn danger" disabled={!ack || Boolean(busy)} onClick={() => void apply('danger-full-access', true)}>{busy === 'danger-full-access' ? 'Saving…' : 'Enable Full access'}</button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  )
}

function WhatHaxMayDo({ state }) {
  const [note, setNote] = useState(null)
  const [busy, setBusy] = useState(null)
  const [saved, setSaved] = useState('')
  const data = state.data.permissions
  const set = async (row, value) => {
    if (busy || row.locked || row.value === value) return
    const prev = row.value
    const picked = row.options.find((o) => o.key === value)
    setBusy(row.id); setNote(null)
    try {
      await op({ op: 'permission_set', id: row.id, value })
      await reloadV3(['permissions'])
      setSaved(`${row.label}: ${picked?.label || value}.`)
      showUndo({ text: 'Permission saved.', undo: async () => { await op({ op: 'permission_set', id: row.id, value: prev }); await reloadV3(['permissions']) } })
    } catch (e) { setNote('That did not save. Try again when you can.'); console.warn('haxjobs: permission did not save', e) } finally { setBusy(null) }
  }
  return (
    <section data-setting="permissions-what">
      <div className="hjs-sec-head"><h2>What Hax may do</h2><p>How far Hax goes without asking.</p></div>
      <p className="hjs-sr" role="status" aria-live="polite">{saved}</p>
      {note ? <p className="hjs-note hjs-error" role="alert">{note}</p> : null}
      {state.errors.permissions ? <p className="hjs-error" role="alert">{state.errors.permissions}</p> : null}
      {!data ? <p className="hjs-empty">{state.loading ? 'Reading your permissions…' : 'Your permissions could not be read.'}</p> : (
        data.valid === false || data.closed ? (
          <div className="hjs-card"><p className="hjs-error">Your permissions file cannot be trusted, so every movable row is closed and sending is still locked. Fix or remove <code>campaign/permissions.json</code>, or ask Hax to reset the permissions.</p></div>
        ) : (
          <div className="hjs-rows">
            {data.rows.map((row) => (
              <div className="hjs-row hjs-row-perm" key={row.id} data-setting={`permission-${row.id}`} {...refAttrs(permissionRef(row.id), `You · Permission: ${cleanLabel(row.label, 90)}`)}>
                <div className="hjs-row-main"><div className="hjs-row-title"><b>{row.label}</b>{row.locked ? <span className="hjs-badge"><Icon name="lock" size={11} /> Fixed</span> : null}</div><p>{row.say}</p></div>
                {row.locked ? <span className="hjs-locked"><Icon name="lock" size={11} /><span>{row.options[0]?.label || 'Only when I name it'}</span></span> : (
                  <div className="hjs-seg" role="group" aria-label={row.label}>
                    {row.options.map((o) => (
                      <button key={o.key} type="button" className={`${row.value === o.key ? 'on' : ''} hjs-opt-${o.key}`} aria-pressed={row.value === o.key} disabled={Boolean(busy)} onClick={() => set(row, o.key)}>{o.label}</button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )
      )}
    </section>
  )
}

function StandingRules({ state, navigate }) {
  const notes = state.data.permissions?.rows?.find((r) => r.id === 'notes')
  const standing = state.data.permissions?.standing
  const available = standing?.available === true && standing?.closed !== true
  const caps = standing?.caps
  const capLine = available && caps ? `At most ${caps.invitations.day} a day and ${caps.invitations.week} a week.` : 'Your limits could not be read, so none go.'
  const badge = notes?.value !== 'always' ? (notes?.value === 'ask' ? 'Ask first' : 'Off') : available ? 'Always, within your limits' : 'Closed'
  return (
    <section data-setting="permissions-standing">
      <div className="hjs-sec-head"><h2>Standing rule</h2><p>What goes by itself, and how much of it.</p></div>
      <Row id="permissions-notes" title="Connection notes" desc={`${capLine} ${notes?.value === 'never' ? 'This is off, so Hax does not send any.' : notes?.value === 'always' ? 'Hax sends these by itself. Messages, applications and posts are not included.' : 'Hax writes them and leaves them for you to send. Set Send connection notes to Always above to let them go by themselves.'}`} badge={badge}>
        <button type="button" className="hjs-btn" onClick={() => openYouTab('rules')}>Open Person rules</button>
      </Row>
    </section>
  )
}

function GmailSummary({ state, navigate }) {
  const policy = state.data.mailPermissions
  const tools = policy?.tools ?? []
  const count = (v) => tools.filter((t) => t.value === v).length
  const open = () => { setYouConnector('gmail'); navigate('connectors'); reloadV3(['mail', 'mailPermissions']).catch(() => {}) }
  return (
    <section data-setting="permissions-gmail">
      <div className="hjs-sec-head"><h2>Gmail</h2><p>What Hax may do in your mailbox.</p></div>
      <Row id="permissions-gmail-row" title="Gmail tool permissions" desc={tools.length ? `${count('always')} always, ${count('ask')} ask, ${count('never')} off.` : 'Choose tool by tool.'}>
        <button type="button" className="hjs-btn" onClick={open}>Open Gmail permissions</button>
      </Row>
    </section>
  )
}

const HISTORY_WORD = { requested: 'Requested', granted: 'Approved', declined: 'Declined', revoked: 'Revoked', spent: 'Used' }

function Approvals({ state }) {
  const data = state.data.approvals
  const err = state.errors.approvals || data?.error
  const pending = Array.isArray(data?.pending) ? data.pending : []
  const grants = Array.isArray(data?.grants) ? data.grants.filter((g) => g.state === 'active') : []
  const history = Array.isArray(data?.history) ? data.history.slice(-8).reverse() : []
  const openNeeds = () => { closeSettings(); setTimeout(() => { try { globalThis.dispatchEvent(new CustomEvent('haxjobs:open-needs', { detail: {} })) } catch { /* ignore */ } }, 120) }
  return (
    <section data-setting="permissions-approvals">
      <div className="hjs-sec-head"><h2>Approvals</h2><p>What needs your yes, and what you have allowed.</p></div>
      {err ? <p className="hjs-error" role="alert">Approvals could not be read: {err}{data?.closed ? ' Nothing is approved until the record is repaired.' : ''}</p> : null}
      {pending.length ? (
        <div className="hjs-row">
          <div className="hjs-row-main"><div className="hjs-row-title"><b>{pending.length} approval{pending.length === 1 ? '' : 's'} waiting for you</b></div><p>Answer in Hax or Needs you.</p></div>
          <div className="hjs-row-control"><button type="button" className="hjs-btn" onClick={openNeeds}>Open Needs you</button></div>
        </div>
      ) : null}
      <div className="hjs-rows">
        <div className="hjs-row" data-setting="approval-policy-applications">
          <div className="hjs-row-main"><div className="hjs-row-title"><b>Applications and declarations</b></div><p>Always ask, for the exact role, pack or wording.</p></div>
          <span className="hjs-value">Always ask</span>
        </div>
        <div className="hjs-row" data-setting="approval-policy-signin">
          <div className="hjs-row-main"><div className="hjs-row-title"><b>Sign-ins and passwords</b></div><p>Always ask. Hax never sees the password.</p></div>
          <span className="hjs-value">Always ask</span>
        </div>
        <div className="hjs-row" data-setting="approval-policy-mail">
          <div className="hjs-row-main"><div className="hjs-row-title"><b>Mail changes</b></div><p>Ask first; reading and sorting can go ahead.</p></div>
          <button type="button" className="hjs-btn" onClick={() => { setYouConnector('gmail'); navigate('connectors'); reloadV3(['mail', 'mailPermissions']).catch(() => {}) }}>Gmail permissions</button>
        </div>
      </div>
      {grants.length ? (
        <>
          <div className="hjs-list-head">Active approvals</div>
          {grants.map((g) => (
            <div className="hjs-row" key={g.grant_id || g.id} data-setting={`approval-grant-${g.grant_id || g.id}`}>
              <div className="hjs-row-main"><div className="hjs-row-title"><b>{g.summary || g.type || 'Approval'}</b></div><p>{g.type === 'submit' ? 'Submit application' : g.type === 'declaration' ? 'Declaration' : g.type === 'sign_in' ? 'Sign in' : g.type === 'standing_rule' ? 'Standing rule' : 'Mail action'} · once · {g.expires_at ? dateFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(g.expires_at)) : 'soon'}</p></div>
              <div className="hjs-row-control"><button type="button" className="hjs-btn" onClick={async () => { try { await approvalOwner({ action: 'revoke', grant_id: g.grant_id }); await reloadV3(['approvals']); showUndo({ text: 'Approval revoked.' }) } catch (e) { console.warn('haxjobs: revoke did not finish', e) } }}>Revoke</button></div>
            </div>
          ))}
        </>
      ) : null}
      {history.length ? (
        <>
          <div className="hjs-list-head">Recent decisions</div>
          <div className="hjs-history">
            {history.map((h, i) => <div className="hjs-history-row" key={`${h.at || 'x'}-${i}`}><span>{HISTORY_WORD[h.event] || h.event || 'Update'}{h.summary ? ` · ${h.summary}` : ''}</span><span>{h.at ? dateFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(h.at)) : ''}</span></div>)}
          </div>
        </>
      ) : null}
    </section>
  )
}

/* ---------- Connectors, credentials, appearance, privacy, desktop, about ---------- */

function ConnectorsSection() {
  return (
    <section data-setting="connectors-gmail" className="hjs-embed">
      <YouConnectors />
    </section>
  )
}

function CredentialsSection() {
  return (
    <section data-setting="credentials-list" className="hjs-embed">
      <CredentialsTab />
    </section>
  )
}

function AppearanceSection({ state }) {
  const themeId = state.themeId || 'hax'
  const pick = (id) => setV3Theme(id)
  const onKey = (event, index) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = THEMES[(index + step + THEMES.length) % THEMES.length]
    pick(next.id)
    setTimeout(() => { try { document.querySelector(`[data-theme-id="${next.id}"]`)?.focus?.() } catch { /* focus is optional */ } }, 0)
  }
  return (
    <>
      <div className="hjs-themes" role="radiogroup" aria-label="Theme">
        {THEMES.map((t, i) => {
          const on = themeId === t.id
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1} data-theme-id={t.id}
              className="hjs-theme-card" style={{ '--sw-bg': t.swatch.bg, '--sw-surface': t.swatch.surface, '--sw-ink': t.swatch.ink, '--sw-accent': t.swatch.accent }}
              aria-label={`${t.name}: ${t.note}`} onClick={() => pick(t.id)} onKeyDown={(e) => onKey(e, i)}>
              <span className="hjs-theme-prev" aria-hidden="true"><i /><i /><i /></span>
              <span className="hjs-theme-name">{t.name}{on ? <Icon name="check" size={13} /> : null}</span>
              <span className="hjs-theme-note">{t.note}</span>
            </button>
          )
        })}
      </div>
      <div className="hjs-rows hjs-gap-top">
        <Row id="appearance-raw" title="Raw event trail" desc="Each run's log, before HaxJobs words it.">
          <Switch on={state.rawTrail === true} onChange={(on) => setRawTrail(on)} label="Raw event trail" />
        </Row>
      </div>
    </>
  )
}

function PrivacySection({ state, navigate }) {
  const about = state.data.about
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const backup = async () => {
    setBusy(true); setErr(null)
    try { const out = await appOwner({ action: 'snapshot' }); await reloadV3(['about']); showUndo({ text: `Backup saved: ${out.backup?.files ?? 0} files, mail left out.` }) }
    catch (e) { setErr(String(e?.message ?? e)) }
    finally { setBusy(false) }
  }
  const last = about?.backups?.[0]
  return (
    <>
      <Row id="privacy-local" title="Local-only search" desc={about ? `Your search lives in ${about.person.folder} on this computer.` : 'Your search lives in your person folder on this computer.'} badge="Local only" />
      <Row id="privacy-training" title="Model training" desc={about?.privacy?.training || 'HaxJobs has no training pipeline. What you send goes to the model provider you connected.'} badge="No training" />
      <Row id="privacy-data" title="What Hax sends to the model" desc="Conversations and tool results go to the model provider you connected. Your person folder stays local." />
      <Row id="privacy-export" title="Backups and export" desc={last ? `Last backup: ${last.files ?? '?'} files, ${last.at ? dateFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(last.at)) : last.name}. Stored in ${about?.storage?.backups || 'the app home'}; mail and secrets are left out.` : 'Create a full copy of your person folder in the app home. Mail and secrets are left out.'}>
        <button type="button" className="hjs-btn" disabled={busy} onClick={backup}>{busy ? 'Saving…' : 'Create backup'}</button>
      </Row>
      <Row id="privacy-mail" title="Mail and documents" desc={about ? `${about.mail.accounts} mail account${about.mail.accounts === 1 ? '' : 's'}, ${about.mail.records} stored record${about.mail.records === 1 ? '' : 's'}. Mail stays local and is left out of snapshots. Hax never replies or deletes.` : 'Gmail access is read and sort only. Mail stays local and is left out of snapshots.'} />
      <Row id="privacy-credentials" title="Passwords and sign-ins" desc="Saved passwords sit outside the person folder. Hax never sees them.">
        <button type="button" className="hjs-btn" onClick={() => navigate('credentials')}>Open passwords</button>
      </Row>
      {err ? <p className="hjs-error" role="alert">{err}</p> : null}
    </>
  )
}

const madeOn = (v) => dateFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(v.made_at))

/** Plan 054: the numbered version in use, one that is waiting, and the one to go back to. A change restarts HaxJobs. */
function VersionRows({ version }) {
  const [going, setGoing] = useState(null)
  const [err, setErr] = useState(null)
  const { previous, newer } = version
  const failed = newer && version.did_not_start === newer.number
  const change = async (to, back) => {
    setErr(null)
    setGoing(to.number)
    try { await appOwner({ action: 'use_version', number: to.number, back, knowing: back && to.moved.length > 0 }) }
    catch (e) { setGoing(null); setErr(e.message) }
  }
  if (going) return <Row id="desktop-app" title={`Starting version ${going}`} desc="Your record is being saved. HaxJobs then opens again in a new window, and you can close this one." />
  return (
    <>
      <Row id="desktop-app" title={`Version ${version.number}`} desc={`${version.says.join(' ')} Made on ${madeOn(version)}.`} badge="In use" />
      {version.did_not_start && !failed ? <p className="hjs-error" role="status">Version {version.did_not_start} did not start, so HaxJobs went back to version {version.number}.</p> : null}
      {newer ? (
        <Row id="desktop-newer" title={failed ? `Version ${newer.number} did not start` : `Version ${newer.number} is ready`} desc={failed ? `HaxJobs went back to version ${version.number} by itself, and your record was saved. A mended version will show here with a new number.` : `${newer.says.join(' ')} Your record is saved first, then HaxJobs opens again in a new window.`}>
          <button type="button" className={failed ? 'hjs-btn' : 'hjs-btn pri'} onClick={() => change(newer, false)}>{failed ? 'Try it again' : `Use version ${newer.number}`}</button>
        </Row>
      ) : null}
      {previous ? (
        <Row id="desktop-previous" title={`Version ${previous.number}, the one before`} desc={previous.moved.length ? `Version ${version.number} saves some records in a newer form (${previous.moved.join(', ')}), and version ${previous.number} may not read them. Your record is saved first.` : `If something is wrong with version ${version.number}, go back. Your record is saved first, then HaxJobs opens again in a new window.`}>
          <button type="button" className="hjs-btn" onClick={() => change(previous, true)}>{previous.moved.length ? 'Go back anyway' : `Go back to version ${previous.number}`}</button>
        </Row>
      ) : null}
      {err ? <p className="hjs-error" role="alert">{err}.</p> : null}
    </>
  )
}

function DesktopSection({ state, navigate }) {
  const about = state.data.about
  return (
    <>
      {about?.version ? <VersionRows version={about.version} /> : <Row id="desktop-app" title="HaxJobs app" desc="This is the working copy. It has no version number, and it changes as the code is edited." badge="Working copy" />}
      {about?.harness?.version ? (
        <Row id="desktop-harness" title={`DeepSeek Harness ${about.harness.version}`} desc={harnessWords(about.harness)}>
          {about.harness.candidate?.selected && about.harness.candidate.candidates?.some((c) => c.version === about.harness.candidate.selected && c.report) ? (
            <a className="hjs-btn" href={`/haxjobs/dsh-report?version=${encodeURIComponent(about.harness.candidate.selected)}`} target="_blank" rel="noreferrer">Open DSH review</a>
          ) : null}
        </Row>
      ) : null}
      <Row id="desktop-runtime" title="Runtime access" desc="What Hax's own tools can reach.">
        <button type="button" className="hjs-btn" onClick={() => navigate('permissions')}>Runtime access</button>
      </Row>
      <Row id="desktop-updates" title="Updates and restarts" desc={about?.version ? 'A new version waits here until you choose it. Nothing changes on its own.' : about?.updates || 'Changes apply on next start; never mid-application.'} />
      <Row id="desktop-storage" title="Storage" desc={about ? `Person folder: ${about.storage.person}. Backups: ${about.storage.backups}.` : 'Your person folder and backups stay on this computer.'} />
      <Row id="desktop-logs" title="Under the desk" desc="Runs and raw events, in one place.">
        <button type="button" className="hjs-btn" onClick={() => openPlace('hj-desk')}>Open Under the desk</button>
      </Row>
    </>
  )
}

function AboutSection({ state }) {
  const about = state.data.about
  return (
    <>
      <Row id="about-help" title="Guides and help" desc="Product story, install guide and roadmap.">
        <a className="hjs-btn" href="https://github.com/haxsysgit/Haxjobs#readme" target="_blank" rel="noreferrer"><Icon name="external" size={13} /> Open README</a>
      </Row>
      <Row id="about-app" title="HaxJobs" desc={about ? `${about.version ? `Version ${about.version.number}` : 'Working copy'} · DeepSeek Harness ${about.app.dsh || 'unknown'} · ${about.person.name}, ${about.person.folder}` : 'HaxJobs, built on DeepSeek Harness.'} badge="Private preview" />
      <Row id="about-licence" title="Licence and third-party notices" desc="MIT licensed; direct components are listed.">
        <a className="hjs-btn" href="https://github.com/haxsysgit/Haxjobs/blob/main/THIRD-PARTY.md" target="_blank" rel="noreferrer"><Icon name="external" size={13} /> Open notices</a>
      </Row>
      <Row id="about-version" title="Version and diagnostics" desc={about ? `HaxJobs ${about.version ? `version ${about.version.number}` : 'working copy'} · DSH ${about.app.dsh || 'unknown'}. Logs: ${about.storage.logs}.` : 'Early development.'} />
    </>
  )
}


export default SettingsHost
