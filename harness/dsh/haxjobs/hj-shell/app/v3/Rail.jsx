// Plan 033 stream B: the rail inside DSH's left column. For you, Hax, Workshop, Team, Jobs and Network; You opens from the
// profile row at the bottom (the account/settings pattern the owner asked for, like Claude Code's bottom row). DSH
// keeps the sidebar wrapper and its collapse; this fills the rows, brand and foot. Hax's key (`hj-hax`) selects DSH's
// conversation panel and opens the lead/home session through the injected selectPanel wrapper; For you (`hj-hub`) is
// the hub main panel the window opens on.
import React, { useEffect, useRef, useState } from 'react'
import { Icon, Mark } from './icons.jsx'
import { useV3, rememberPlace, openSettings, setAccountMenu } from './store.js'
import { SettingsHost } from './Settings.jsx'
import { ApprovalGate } from './ApprovalGate.jsx'
import { PartsNotice } from './Parts.jsx'
import { COLUMN, columnSectionOf, runningCount } from '../places.js'
import { agentOnScreen, agentPlace, agentRows } from '../agent-chats.js'
import { Bot } from '../Bot.jsx'

const CSS_RAIL = `
.v3-rail { display: flex; flex-direction: column; gap: 2px; padding: 8px 0 10px; }
.v3-nav-item { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 38px; padding: 0 10px; border: 0; border-radius: 8px;
  background: transparent; color: var(--v3-muted); font-family: 'Public Sans', system-ui, sans-serif; font-size: 14px; font-weight: 500;
  text-align: left; cursor: pointer; box-sizing: border-box; }
.v3-nav-item:hover { background: var(--v3-hover); color: var(--v3-ink); }
.v3-nav-item.on { background: var(--v3-on); color: var(--v3-ink); font-weight: 600; }
.v3-nav-item.on svg { color: var(--v3-accent); }
.v3-nav-n { margin-left: auto; font-size: 11px; font-weight: 600; color: var(--v3-accent-ink); letter-spacing: .01em; white-space: nowrap; }
.v3-nav-dot { margin-left: auto; width: 7px; height: 7px; border-radius: 50%; background: var(--v3-accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--v3-accent) 18%, transparent); }
/* Plan 047: the agents, under Hax. They step in by the width of Hax's mark, so the list reads as Hax's team. */
.v3-nav-agents { display: flex; flex-direction: column; gap: 1px; margin: 1px 0 5px; padding: 0; list-style: none; }
.v3-nav-fold { position: relative; }
.v3-nav-arrow { position: absolute; right: 5px; top: 5px; display: flex; align-items: center; gap: 7px; height: 28px; padding: 0 7px; border: 0; border-radius: 7px; background: transparent; color: var(--v3-muted); cursor: pointer; }
.v3-nav-arrow:hover { background: var(--v3-hover); color: var(--v3-ink); }
.v3-nav-arrow svg { transform: rotate(-90deg); transition: transform .16s ease; }
.v3-nav-arrow.open svg { transform: none; }
@media (prefers-reduced-motion: reduce) { .v3-nav-arrow svg { transition: none; } }
.v3-nav-item.agent { min-height: 34px; padding-left: 34px; font-size: 13.5px; gap: 9px; }
.v3-nav-item.agent > .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v3-nav-item.agent.paused { opacity: .62; }
.v3-nav-item .st { margin-left: auto; flex: none; font-size: 11px; font-weight: 500; color: var(--v3-muted); }
.v3-nav-item .st.asks { color: var(--v3-accent-ink); font-weight: 600; }
.v3-nav-item .v3-nav-dot { flex: none; }
.v3-nav-item .v3-nav-dot.new { box-shadow: none; }
.v3-rail.rail .v3-nav-item.agent { padding: 0; justify-content: center; }
.v3-limited { display: flex; align-items: flex-start; gap: 10px; width: 100%; margin: 0 0 8px; padding: 9px 10px; border: 0; border-radius: 8px; background: var(--amber-wash); color: var(--v3-ink); font-family: 'Public Sans', system-ui, sans-serif; text-align: left; cursor: pointer; box-sizing: border-box; }
.v3-limited svg { flex: none; margin-top: 1px; color: var(--amber); }
.v3-limited b { display: block; font-size: 13px; font-weight: 600; }
.v3-limited span span { display: block; margin-top: 2px; font-size: 12px; line-height: 1.4; }
.v3-limited:hover { background: color-mix(in srgb, var(--amber) 22%, transparent); }
.v3-rail.rail .v3-limited { justify-content: center; padding: 10px 0; }
.v3-brand-mark { display: inline-grid; place-items: center; }
.v3-brand-word { font-family: 'Archivo', 'Public Sans', system-ui, sans-serif; font-weight: 700; font-size: 20px; letter-spacing: -.02em; line-height: 1; color: var(--v3-ink); }
.v3-brand-word span { color: var(--v3-accent); }
.v3-foot { display: flex; align-items: center; gap: 8px; padding: 6px 8px; }
.v3-foot-person { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; border: 0; background: none; padding: 4px 6px; border-radius: 8px; cursor: pointer; text-align: left; color: var(--v3-ink); }
.v3-foot-person:hover { background: var(--v3-hover); }
.v3-foot-person.on { background: var(--v3-on); box-shadow: inset 0 0 0 1px var(--v3-line); }
.v3-foot-chev { margin-left: auto; display: inline-flex; align-items: center; color: var(--v3-muted); flex: none; }
.v3-foot-avatar { width: 26px; height: 26px; border-radius: 50%; background: var(--action); color: var(--on-action); display: grid; place-items: center; font-family: 'Archivo', sans-serif; font-size: 12px; font-weight: 700; flex: none; }
.v3-foot-text { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
.v3-foot-text b { font-family: 'Public Sans', sans-serif; font-size: 12px; font-weight: 600; color: var(--v3-ink); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.v3-foot-text span { font-family: 'Public Sans', sans-serif; font-size: 11px; color: var(--v3-muted); }
.v3-foot-theme { width: 30px; height: 30px; border: 0; background: transparent; color: var(--v3-muted); border-radius: 7px; display: grid; place-items: center; cursor: pointer; flex: none; }
.v3-foot-theme:hover { background: var(--v3-hover); color: var(--v3-ink); }
.v3-foot-wrap { position: relative; }
.v3-menu { position: absolute; left: 8px; right: 8px; bottom: calc(100% + 8px); z-index: 80; max-height: min(70vh, 420px); overflow-y: auto; padding: 6px; border: 1px solid var(--v3-line, var(--rule-2)); border-radius: 12px; background: var(--v3-panel, var(--paper-2)); color: var(--v3-ink, var(--ink)); box-shadow: 0 16px 40px rgba(0, 0, 0, .32); font-family: 'Public Sans', system-ui, sans-serif; animation: v3-menu-in .16s ease both; }
@keyframes v3-menu-in { from { opacity: 0; transform: translateY(5px); } }
@media (prefers-reduced-motion: reduce) { .v3-menu { animation: none; } }
.v3-menu-head { display: flex; align-items: center; gap: 9px; padding: 7px 8px 9px; border-bottom: 1px solid var(--v3-line); margin-bottom: 5px; }
.v3-menu-head .v3-foot-avatar { width: 30px; height: 30px; font-size: 13px; margin-top: 0; color: var(--on-action); }
.v3-menu-head b { display: block; font-size: 12.5px; font-weight: 600; color: var(--v3-ink); line-height: 1.25; }
.v3-menu-head div span { display: block; font-size: 11px; color: var(--v3-muted); margin-top: 1px; }
.v3-menu-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 8px; border: 0; border-radius: 8px; background: transparent; color: var(--v3-ink); text-align: left; font-size: 12.5px; font-weight: 500; }
.v3-menu-item:hover { background: var(--v3-hover); }
.v3-menu-item svg { color: var(--v3-muted); }
.v3-menu-note { padding: 8px 8px 4px; margin-top: 5px; border-top: 1px solid var(--v3-line); color: var(--v3-muted); font-size: 10.5px; line-height: 1.4; }
.v3-menu-sep { height: 1px; margin: 5px 4px; background: var(--v3-line); }
`

export function V3BrandMark({ size }) {
  return <span className="v3-brand-mark"><style>{CSS_RAIL}</style><Mark size={size ?? 24} /></span>
}

export function V3BrandName() {
  const { theme } = useV3()
  const state = useV3()
  return <span className="v3-brand-word" data-theme={theme} data-hj-theme={state.themeId}><style>{CSS_RAIL}</style>Hax<span>Jobs</span></span>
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
  const agents = agentRows({ team: state.data.team, list, statuses })
  const talking = section === 'search' ? agentOnScreen(list) : null
  const [fold, setFold] = useState(null)
  const unfolded = fold ?? Boolean(talking)
  const wasTalking = useRef(null)
  useEffect(() => { if (wasTalking.current && !talking) setFold(null); wasTalking.current = talking }, [talking])
  const openAgent = (id) => { try { selectPanel?.(agentPlace(id)) } catch (e) { console.warn('haxjobs: could not open the agent', e) } }
  const jobsRead = state.data.jobs
  const newCount = Array.isArray(jobsRead?.tabs) ? (jobsRead.tabs.find((t) => t.id === 'new')?.count ?? 0) : 0
  const select = (place) => {
    setFold(null)
    try {
      if (place.key === 'hj-hax' || place.key === 'hj-hub') rememberPlace(place.key)
      selectPanel?.(place.key)
    } catch (e) { console.warn('haxjobs: could not open the place', e) }
  }
  return (
    <nav className={`v3-rail${wide === false ? ' rail' : ''}`} data-theme={state.theme} data-hj-theme={state.themeId} aria-label="Places">
      <style>{CSS_RAIL}</style>
      <PartsNotice wide={wide} />
      {COLUMN.map((place) => {
        const on = (section === place.id && !(place.id === 'search' && talking)) || (place.id === 'jobs' && section === 'job') || (place.id === 'team' && section === 'desk')
        const badge = place.id === 'jobs' && newCount ? <span className="v3-nav-n">{newCount} new</span>
          : place.id === 'team' && running ? <span className="v3-nav-dot" aria-label="Working" /> : null
        const row = (
          <button key={place.id} type="button" className={`v3-nav-item${on ? ' on' : ''}`} onClick={() => select(place)}
            aria-current={on ? 'page' : undefined} aria-label={place.label} title={place.label}>
            {/* Plan 033 S7: Hax's row carries the Hax mark, not a generic icon. */}
            {place.id === 'search' ? <span className="v3-brand-mark" aria-hidden="true"><Mark size={17} /></span> : <Icon name={place.icon} size={17} />}
            {wide === false ? null : <span>{place.label}</span>}
            {wide === false ? null : badge}
          </button>
        )
        if (place.id !== 'search' || !agents.length) return row
        // Plan 047 (owner, 23 December): the team stays folded under Hax. The arrow unfolds it; it stays open while the
        // person is talking to one of them and folds again when they go anywhere else.
        const shown = wide === false ? agents.filter((a) => a.id === talking) : unfolded ? agents : []
        const calling = agents.find((a) => a.state === 'asks') ?? agents.find((a) => a.state === 'new') ?? agents.find((a) => a.state === 'working')
        return (
          <React.Fragment key={place.id}>
            <div className="v3-nav-fold">
              {row}
              {wide === false ? null : (
                <button type="button" className={`v3-nav-arrow${unfolded ? ' open' : ''}`} aria-expanded={unfolded} aria-controls="v3-nav-agents" onClick={() => setFold(!unfolded)}
                  aria-label={unfolded ? 'Fold your team away' : calling ? `Show your team. ${calling.name}: ${calling.says}` : 'Show your team'} title={unfolded ? 'Fold away' : 'Show your team'}>
                  {!unfolded && calling ? <span className={`v3-nav-dot ${calling.state}`} /> : null}
                  <Icon name="chev" size={13} />
                </button>
              )}
            </div>
            {shown.length ? (
              <ul className="v3-nav-agents" id="v3-nav-agents" aria-label="Your agents">
                {shown.map((a) => (
                  <li key={a.id}>
                    <button type="button" className={`v3-nav-item agent${talking === a.id ? ' on' : ''}${a.state === 'paused' ? ' paused' : ''}`} onClick={() => { setFold(true); openAgent(a.id) }}
                      aria-current={talking === a.id ? 'page' : undefined} aria-label={`${a.name}, ${a.role}${a.says ? `: ${a.says}` : ''}`} title={a.role}>
                      <Bot agent={a} size={16} mood={a.state === 'asks' ? 'asks' : a.state === 'paused' ? 'rest' : 'open'} />
                      {wide === false ? null : <span className="nm">{a.name}</span>}
                      {wide === false ? null : a.state === 'working' || a.state === 'new' ? <span className={`v3-nav-dot ${a.state}`} /> : a.state ? <span className={`st ${a.state}`}>{a.state === 'asks' ? 'Asks you' : 'Paused'}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </React.Fragment>
        )
      })}
    </nav>
  )
}

export function V3Foot({ wide = true, openYou, usePanelInfo }) {
  const state = useV3()
  const first = state.person.first || 'You'
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const inChat = !activePanel || (columnSectionOf(activePanel) ?? 'search') === 'search'
  const on = activePanel === 'hj-you' || (activePanel ? columnSectionOf(activePanel) === 'you' : false)
  const menuRef = useRef(null)
  const personRef = useRef(null)
  const open = state.accountMenuOpen === true
  // Plan 047 (owner, 21 December): the menu sits on the screen beside the avatar at its own width, so a folded rail
  // can neither squeeze nor clip it.
  const [anchor, setAnchor] = useState(null)
  useEffect(() => {
    if (!open) { setAnchor(null); return undefined }
    const place = () => {
      const r = personRef.current?.getBoundingClientRect?.()
      if (r) setAnchor({ left: Math.max(8, r.left), bottom: Math.max(8, window.innerHeight - r.top + 8) })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [open, wide])
  useEffect(() => {
    if (!open) return undefined
    const onDown = (event) => { if (!menuRef.current?.contains?.(event.target)) setAccountMenu(false) }
    const onKey = (event) => { if (event.key === 'Escape') setAccountMenu(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])
  const goYou = () => { setAccountMenu(false); openYou?.() }
  const goSettings = (section) => { setAccountMenu(false); openSettings(section) }
  return (
    <>
      <div className="v3-foot-wrap" ref={menuRef}>
        <div className={`v3-foot${wide === false ? ' rail' : ''}`} data-theme={state.theme} data-hj-theme={state.themeId}>
          <style>{CSS_RAIL}</style>
          <button type="button" ref={personRef} className={`v3-foot-person${on ? ' on' : ''}`} onClick={() => setAccountMenu(!open)}
            aria-label={`${first}, your account and settings`} aria-haspopup="menu" aria-expanded={open}
            aria-current={on ? 'page' : undefined}>
            <span className="v3-foot-avatar" aria-hidden="true">{String(first)[0]?.toUpperCase() || 'Y'}</span>
            {wide === false ? null : <span className="v3-foot-text"><b>{first}</b><span>Your search</span></span>}
            {wide === false ? null : <span className="v3-foot-chev" aria-hidden="true"><Icon name="chev" size={13} /></span>}
          </button>
          {wide === false ? null : (
            <button type="button" className="v3-foot-theme" onClick={() => openSettings('appearance')}
              aria-label="Appearance and theme" title="Appearance and theme">
              <Icon name={state.theme === 'dark' ? 'moon' : 'sun'} size={15} />
            </button>
          )}
        </div>
        {open ? (
          <div className="v3-menu" data-theme={state.theme} data-hj-theme={state.themeId} role="menu" aria-label="Account menu"
            style={anchor ? { position: 'fixed', left: `${anchor.left}px`, bottom: `${anchor.bottom}px`, right: 'auto', width: '248px' } : undefined}>
            <div className="v3-menu-head">
              <span className="v3-foot-avatar" aria-hidden="true">{String(first)[0]?.toUpperCase() || 'Y'}</span>
              <div><b>{state.person.fullName || 'You'}</b><span>One search on this computer</span></div>
            </div>
            <button type="button" className="v3-menu-item" role="menuitem" onClick={goYou}><Icon name="you" size={15} /><span>You and profile</span></button>
            <button type="button" className="v3-menu-item" role="menuitem" onClick={() => goSettings('person')}><Icon name="shield" size={15} /><span>Settings</span></button>
            <button type="button" className="v3-menu-item" role="menuitem" onClick={() => goSettings('permissions')}><Icon name="lock" size={15} /><span>Permissions and approvals</span></button>
            <div className="v3-menu-sep" />
            <button type="button" className="v3-menu-item" role="menuitem" onClick={() => goSettings('appearance')}><Icon name="sun" size={15} /><span>Appearance and theme</span></button>
            <button type="button" className="v3-menu-item" role="menuitem" onClick={() => goSettings('about')}><Icon name="guide" size={15} /><span>Help and about</span></button>
            <div className="v3-menu-note"><Icon name="lock" size={11} /> Your search stays on this computer.</div>
          </div>
        ) : null}
      </div>
      <SettingsHost />
      <ApprovalGate inChat={inChat} />
    </>
  )
}
