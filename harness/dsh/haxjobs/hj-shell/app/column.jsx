import React, { useEffect, useState } from 'react'
import { Icon } from './proto/Icon.jsx'
import { HaxMark } from './proto/HaxMark.jsx'
import { person } from './data.js'
import { appStore, useApp } from './store.js'
import { schemeOf } from './look.js'
import { COLUMN, columnSectionOf } from './places.js'
import { appWorkspace, mainViewSession } from './sessions.js'
import { atWorkGroups, shownWorkRows, createLeadTalk } from './atwork.js'
import { noteHome } from './live.js'
import CSS_COLUMN from './column.css'

const ColumnStyle = () => <style>{CSS_COLUMN}</style>
const leadTalk = createLeadTalk()
let notedLead = null

// Plan 032 H1: what HaxJobs puts in DSH's own left column (`ui-sidebar`). The column is Hax, the At work section,
// then Jobs, Network and You. DSH draws the brand, New Session, the collapse and the foot; this occupant fills the
// `sidebar.workspaces` seat, keeping its column's row metrics and using only `--dsw-alias-*` tokens.

/** The brand: Hax's mark (artwork, in its own colours) and the name. */
export function BrandMark({ size }) {
  return <span className="hxc-mark"><HaxMark size={size ?? 24} /></span>
}

export function BrandName() {
  return <span className="hxc-name">Hax<b>Jobs</b></span>
}

function ColumnRow({ icon, label, active, wide, onClick, ariaCurrent }) {
  return (
    <button
      type="button"
      className={`hxc-row${active ? ' active' : ''}`}
      aria-label={label}
      aria-current={ariaCurrent}
      title={label}
      onClick={onClick}
    >
      <span className="hxc-row-icon" aria-hidden="true"><Icon name={icon} size={wide ? 16 : 18} /></span>
      {wide ? <span className="hxc-row-label">{label}</span> : null}
    </button>
  )
}

/** The lead talk: DSH's conversation panel, not a panel of the app's own. */
function openHax({ mainId, alive, openSession, startSession, selectPanel, workspaceId }) {
  const target = leadTalk.haxTarget({ mainId, alive })
  if (target.kind === 'open' && typeof openSession === 'function') { openSession(target.id); return }
  // Plan 032 clean sweep: a new talk starts in the person's folder, never in whichever DSH Workspace was last open.
  if (target.kind === 'new' && typeof startSession === 'function') { startSession(workspaceId); return }
  try { selectPanel?.(null) } catch (e) { console.warn('haxjobs: could not open the conversation', e) }
}

/**
 * The column (`sidebar.workspaces`, single). Hax opens DSH's conversation on the lead talk; At work lists DSH's
 * sessions grouped Now, Today and Earlier, each row opening that session exactly as DSH's own list does; then the
 * remaining places. The other places keep their routes, opened from inside Jobs and You.
 */
export function Column({
  wide = true,
  expandSidebar,
  usePanelInfo,
  useSessions,
  useWorkspaces,
  useSessionStatus,
  useTheme,
  useSectionScroller,
  workspace,
  selectPanel,
  openSession,
  startSession,
}) {
  const scheme = schemeOf(useTheme)
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const [openGroups, setOpenGroups] = useState({})
  const scroller = typeof useSectionScroller === 'function' ? useSectionScroller() : null
  const ws = appWorkspace(workspaces?.items, workspace)
  const mainId = mainViewSession(list, ws)
  useEffect(() => { if (mainId) leadTalk.observe(mainId) }, [mainId])
  // Clean sweep: DSH can restore a blank from whatever Workspace was last open (for example the code checkout on a
  // fresh profile). On the Hax place, when the main view holds no session of the person's folder, start the person's
  // Workspace blank so the composer and New Session start there; place routes are left alone.
  useEffect(() => {
    if (typeof startSession !== 'function' || !ws?.workspaceId || mainId) return
    if (typeof window !== 'undefined' && window.location?.pathname && window.location.pathname !== '/') return
    startSession(ws.workspaceId)
  }, [mainId, ws?.workspaceId])
  // Plan 032 S3: the host notes the lead talk as the morning's home session: on load and whenever it changes
  // (New Session, reopening Hax), never when inspecting a run from At work.
  useEffect(() => {
    const leadId = leadTalk.current
    if (!leadId || leadId === notedLead) return
    notedLead = leadId
    Promise.resolve(noteHome(leadId)).catch((error) => {
      if (notedLead === leadId) notedLead = null
      console.warn('haxjobs: could not note the lead talk', error)
    })
  }, [mainId])

  const alive = (id) => Boolean(id && list?.byId?.[id] && !(workspaces?.archivedSessionIds ?? []).includes(id))
  const select = (id) => { try { selectPanel?.(id) } catch (e) { console.warn('haxjobs: could not open the panel', e) } }
  const openRun = (id) => {
    leadTalk.inspect(id)
    if (typeof openSession === 'function') openSession(id)
    else select(null)
  }
  const groups = atWorkGroups({ list, workspaces, statuses, workspace })
  const section = activePanel ? columnSectionOf(activePanel) : 'hax'

  const workSection = (
    <section className="hxc-work" aria-label="At work">
      <div className="hxc-section-title">At work</div>
      {groups.every((g) => !g.rows.length) ? <p className="hxc-empty">Nothing at work yet.</p> : null}
      {groups.filter((g) => g.rows.length).map((group) => {
        const open = openGroups[group.key] === true
        const rows = shownWorkRows(group.rows, open)
        const more = group.rows.length > rows.length
        return (
          <div key={group.key} className="hxc-work-group" role="group" aria-label={group.label}>
            <div className="hxc-group-title">{group.label}</div>
            {rows.map((row) => (
              <button
                key={row.id}
                type="button"
                className={`hxc-work-row${row.current ? ' current' : ''}`}
                title={`${row.label} (${row.status})`}
                aria-current={row.current ? 'true' : undefined}
                onClick={() => openRun(row.id)}
              >
                <span className={`hxc-work-dot ${row.status}`} aria-hidden="true" />
                <span className="hxc-work-label hxc-ellipsis">{row.label}</span>
                <span className={`hxc-work-status ${row.status}`}>{row.status}</span>
              </button>
            ))}
            {more ? (
              <button
                type="button"
                className="hxc-showall"
                onClick={() => setOpenGroups((state) => ({ ...state, [group.key]: true }))}
              >
                Show all
              </button>
            ) : null}
          </div>
        )
      })}
    </section>
  )

  const ref = wide && scroller?.bindScrollerRef ? scroller.bindScrollerRef : undefined
  return (
    <div ref={ref} className={`hxc-column${wide ? '' : ' rail'}`} data-theme={scheme} data-sidebar-list-area={wide ? '' : undefined}>
      <ColumnStyle />
      {COLUMN.map((entry) => {
        if (entry.id === 'hax') {
          return (
            <ColumnRow
              key="hax"
              icon={entry.icon}
              label={entry.label}
              active={section === 'hax'}
              ariaCurrent={section === 'hax' ? 'page' : undefined}
              wide={wide}
              onClick={() => openHax({ mainId, alive, openSession, startSession, selectPanel, workspaceId: ws?.workspaceId })}
            />
          )
        }
        if (entry.id === 'atwork') {
          if (wide) return <React.Fragment key="atwork">{workSection}</React.Fragment>
          return (
            <button key="atwork" type="button" className="hxc-row" aria-label="At work" title="At work" onClick={() => expandSidebar?.()}>
              <span className="hxc-row-icon" aria-hidden="true"><Icon name={entry.icon} size={18} /></span>
            </button>
          )
        }
        const active = section === entry.id
        return (
          <ColumnRow
            key={entry.id}
            icon={entry.icon}
            label={entry.label}
            active={active}
            ariaCurrent={active ? 'page' : undefined}
            wide={wide}
            onClick={() => select(entry.key)}
          />
        )
      })}
    </div>
  )
}

/** The foot (`sidebar.settings`): the person, and light or dark, which is DSH's own theme. */
export function Foot({ wide, useTheme, setScheme, openYou }) {
  useApp()
  useEffect(() => { appStore.ensure().catch(() => {}) }, [])
  const scheme = schemeOf(useTheme)
  const first = person?.first ?? 'You'
  return (
    <div className={`hxc-foot${wide === false ? ' rail' : ''}`}>
      <ColumnStyle />
      <button type="button" className="hxc-person" onClick={() => openYou?.()} title="You">
        <span className="hxc-avatar" aria-hidden="true">{String(first)[0]}</span>
        {wide === false ? null : <span className="hxc-person-name">{first}</span>}
      </button>
      {wide === false ? null : (
        <button type="button" className="hxc-theme" onClick={() => setScheme?.(scheme === 'dark' ? 'light' : 'dark')} aria-label={scheme === 'dark' ? 'Light theme' : 'Dark theme'} title="Light or dark">
          <Icon name={scheme === 'dark' ? 'sun' : 'moon'} size={16} />
        </button>
      )}
    </div>
  )
}
