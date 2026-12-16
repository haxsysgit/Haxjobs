// Plan 033 stream B: the rail inside DSH's left column. For you, Hax, Track team, Jobs and Network; You opens from the
// profile row at the bottom (the account/settings pattern the owner asked for, like Claude Code's bottom row). DSH
// keeps the sidebar wrapper and its collapse; this fills the rows, brand and foot. Hax's key (`hj-hax`) selects DSH's
// conversation panel and opens the lead/home session through the injected selectPanel wrapper; For you (`hj-hub`) is
// the hub main panel the window opens on.
import React from 'react'
import { Icon, Mark } from './icons.jsx'
import { useV3, setV3Theme, rememberPlace } from './store.js'
import { COLUMN, columnSectionOf, runningCount } from '../places.js'

const CSS_RAIL = `
.v3-rail, .v3-foot, .v3-brand-word { --v3-ink: #F3EEE4; --v3-muted: #A89E8F; --v3-on: rgba(255,255,255,.10); --v3-hover: rgba(255,255,255,.06); --v3-accent: #5BB9ED; --v3-accent-ink: #7CC9F2; }
.v3-rail[data-theme='light'], .v3-foot[data-theme='light'], .v3-brand-word[data-theme='light'] { --v3-ink: #101A20; --v3-muted: #586A72; --v3-on: rgba(15,26,32,.08); --v3-hover: rgba(15,26,32,.05); --v3-accent: #0B6EA8; --v3-accent-ink: #075B8A; }
.v3-rail { display: flex; flex-direction: column; gap: 2px; padding: 8px 0 10px; }
.v3-nav-item { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 38px; padding: 0 10px; border: 0; border-radius: 8px;
  background: transparent; color: var(--v3-muted); font-family: 'Public Sans', system-ui, sans-serif; font-size: 14px; font-weight: 500;
  text-align: left; cursor: pointer; box-sizing: border-box; }
.v3-nav-item:hover { background: var(--v3-hover); color: var(--v3-ink); }
.v3-nav-item.on { background: var(--v3-on); color: var(--v3-ink); font-weight: 600; }
.v3-nav-item.on svg { color: var(--v3-accent); }
.v3-nav-n { margin-left: auto; font-size: 11px; font-weight: 600; color: var(--v3-accent-ink); letter-spacing: .01em; white-space: nowrap; }
.v3-nav-dot { margin-left: auto; width: 7px; height: 7px; border-radius: 50%; background: var(--v3-accent); box-shadow: 0 0 0 3px rgba(28,156,229,.18); }
.v3-brand-mark { display: inline-grid; place-items: center; --mark-blue: #1C9CE5; --mark-ink: #1B1B1B; --mark-edge: #000; --mark-paper: #fff; --mark-dots: #3A3A3A; }
.v3-brand-word { font-family: 'Archivo', 'Public Sans', system-ui, sans-serif; font-weight: 700; font-size: 20px; letter-spacing: -.02em; line-height: 1; color: var(--v3-ink); }
.v3-brand-word span { color: var(--v3-accent); }
.v3-foot { display: flex; align-items: center; gap: 8px; padding: 6px 8px; }
.v3-foot-person { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; border: 0; background: none; padding: 4px 6px; border-radius: 8px; cursor: pointer; text-align: left; color: var(--v3-ink); }
.v3-foot-person:hover { background: var(--v3-hover); }
.v3-foot-person.on { background: var(--v3-on); box-shadow: inset 0 0 0 1px var(--v3-line, rgba(255,255,255,.07)); }
.v3-foot-chev { margin-left: auto; display: inline-flex; align-items: center; color: var(--v3-muted); flex: none; }
.v3-foot-avatar { width: 26px; height: 26px; border-radius: 50%; background: #1C9CE5; color: #fff; display: grid; place-items: center; font-family: 'Archivo', sans-serif; font-size: 12px; font-weight: 700; flex: none; }
.v3-foot-text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.v3-foot-text b { font-family: 'Public Sans', sans-serif; font-size: 12px; font-weight: 600; color: var(--v3-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v3-foot-text span { font-family: 'Public Sans', sans-serif; font-size: 11px; color: var(--v3-muted); }
.v3-foot-theme { width: 30px; height: 30px; border: 0; background: transparent; color: var(--v3-muted); border-radius: 7px; display: grid; place-items: center; cursor: pointer; flex: none; }
.v3-foot-theme:hover { background: var(--v3-hover); color: var(--v3-ink); }
`

export function V3BrandMark({ size }) {
  return <span className="v3-brand-mark"><style>{CSS_RAIL}</style><Mark size={size ?? 24} /></span>
}

export function V3BrandName() {
  const { theme } = useV3()
  return <span className="v3-brand-word" data-theme={theme}><style>{CSS_RAIL}</style>Hax<span>Jobs</span></span>
}

/** The rail rows (`sidebar.workspaces`). Hax opens DSH's conversation panel on the lead/home session; the other
 *  places open the app's own main panels. */
export function V3Rail({ wide = true, usePanelInfo, selectPanel, useSessions, useSessionStatus }) {
  const state = useV3()
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const section = activePanel ? (columnSectionOf(activePanel) ?? 'search') : 'search'
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const running = runningCount(list, statuses)
  const jobsRead = state.data.jobs
  const newCount = Array.isArray(jobsRead?.tabs) ? (jobsRead.tabs.find((t) => t.id === 'new')?.count ?? 0) : 0
  const select = (place) => {
    try {
      if (place.key === 'hj-hax' || place.key === 'hj-hub') rememberPlace(place.key)
      selectPanel?.(place.key)
    } catch (e) { console.warn('haxjobs: could not open the place', e) }
  }
  return (
    <nav className={`v3-rail${wide === false ? ' rail' : ''}`} data-theme={state.theme} aria-label="Places">
      <style>{CSS_RAIL}</style>
      {COLUMN.map((place) => {
        const on = section === place.id || (place.id === 'jobs' && section === 'job') || (place.id === 'team' && section === 'desk')
        const badge = place.id === 'jobs' && newCount ? <span className="v3-nav-n">{newCount} new</span>
          : place.id === 'team' && running ? <span className="v3-nav-dot" aria-label="Working" /> : null
        return (
          <button key={place.id} type="button" className={`v3-nav-item${on ? ' on' : ''}`} onClick={() => select(place)}
            aria-current={on ? 'page' : undefined} aria-label={place.label} title={place.label}>
            {/* Plan 033 S7: Hax's row carries the Hax mark, not a generic icon. */}
            {place.id === 'search' ? <span className="v3-brand-mark" aria-hidden="true"><Mark size={17} /></span> : <Icon name={place.icon} size={17} />}
            {wide === false ? null : <span>{place.label}</span>}
            {wide === false ? null : badge}
          </button>
        )
      })}
    </nav>
  )
}

export function V3Foot({ wide = true, openYou, usePanelInfo }) {
  const state = useV3()
  const first = state.person.first || 'You'
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const on = activePanel === 'hj-you' || (activePanel ? columnSectionOf(activePanel) === 'you' : false)
  return (
    <div className={`v3-foot${wide === false ? ' rail' : ''}`} data-theme={state.theme}>
      <style>{CSS_RAIL}</style>
      <button type="button" className={`v3-foot-person${on ? ' on' : ''}`} onClick={() => openYou?.()} title="You: your applicant model and settings"
        aria-label={`${first}, your search. Open You and settings`} aria-current={on ? 'page' : undefined}>
        <span className="v3-foot-avatar" aria-hidden="true">{String(first)[0]?.toUpperCase() || 'Y'}</span>
        {wide === false ? null : <span className="v3-foot-text"><b>{first}</b><span>Your search</span></span>}
        {wide === false ? null : <span className="v3-foot-chev" aria-hidden="true"><Icon name="chevR" size={13} /></span>}
      </button>
      {wide === false ? null : (
        <button type="button" className="v3-foot-theme" onClick={() => setV3Theme(state.theme === 'dark' ? 'light' : 'dark')}
          aria-label={state.theme === 'dark' ? 'Light theme' : 'Dark theme'} title="Light or dark">
          <Icon name={state.theme === 'dark' ? 'sun' : 'moon'} size={15} />
        </button>
      )}
    </div>
  )
}
