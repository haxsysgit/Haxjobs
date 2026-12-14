import React, { useEffect } from 'react'
import { Icon } from './proto/Icon.jsx'
import { HaxMark } from './proto/HaxMark.jsx'
import { person } from './data.js'
import { appStore, useApp } from './store.js'
import { schemeOf } from './look.js'
import { runningCount } from './places.js'
import CSS_COLUMN from './column.css'

const ColumnStyle = () => <style>{CSS_COLUMN}</style>

// Plan 032 S1: what HaxJobs puts in DSH's own left column (`ui-sidebar`). DSH draws the column, its rows, the New
// session button and the collapse; these are the occupants of its seats. They never import a DSH client package and
// style only with `--dsw-alias-*` tokens (column.css), so they read like the rest of the column in light and dark.

const PLACE_ICON = { search: 'convo', jobs: 'briefcase', paths: 'paths', people: 'people', looks: 'search', work: 'work', you: 'person', brief: 'doc' }

/** One place's icon in its `sidebar.panellist` row. DSH draws the label, the selection and the tooltip. */
export function placeIcon(place) {
  function PlaceIcon({ size }) {
    return <span className="hxc-icon" aria-hidden="true"><Icon name={PLACE_ICON[place.id] ?? 'doc'} size={size ?? 16} /></span>
  }
  PlaceIcon.displayName = `PlaceIcon(${place.id})`
  return PlaceIcon
}

/** What Hax did's trailing count: Hax's sessions running now, from DSH's session status. Nothing when none run. */
export function RunningTrailing({ useSessions, useSessionStatus }) {
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const n = runningCount(list, statuses)
  if (!n) return null
  return <span className="hxc-trailing"><span className="hxc-live" aria-hidden="true" />{n} running</span>
}

/** The brand: Hax's mark (artwork, in its own colours) and the name. */
export function BrandMark({ size }) {
  return <span className="hxc-mark"><HaxMark size={size ?? 24} /></span>
}

export function BrandName() {
  return <span className="hxc-name">Hax<b>Jobs</b></span>
}

/**
 * The column's chat list seat (`sidebar.workspaces`, single). HaxJobs lists no chats or threads (owner, 14 December:
 * Hax runs many sessions at once and a list would fill the column); talks are kept with their thing and Hax's sessions
 * are in What Hax did. This occupant outranks `ui-workspace`'s browser, which stays mounted because the sidebar's New
 * session button rides its `startSession`.
 */
export function NoChats() {
  return null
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
      <button type="button" className="hxc-person" onClick={() => openYou?.()} title="About you">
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
