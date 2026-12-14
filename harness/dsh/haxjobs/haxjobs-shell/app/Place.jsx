import React, { useEffect, useSyncExternalStore } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Icon } from './proto/Icon.jsx'
import { ListPage } from './proto/ListPage.jsx'
import { LinePage } from './proto/LinePage.jsx'
import { RolesPage } from './proto/RolesPage.jsx'
import { PeoplePage } from './proto/PeoplePage.jsx'
import { YouPage } from './proto/YouPage.jsx'
import { PersonPage } from './proto/Shell.jsx'
import { decisions, lines, mailNeedsReconnect } from './data.js'
import { appStore, useApp, go, placePaths } from './store.js'
import { useLook, lookStore, schemeOf } from './look.js'
import { forYouCount, ownerOf, placeById, placeSubnav } from './places.js'

import CSS_FONTS from './fonts.css'
import CSS_APP from './styles.css'
import CSS_HAX from './hax.css'
import CSS_THEMES from './themes.css'
import CSS_OWN from './app.css'
import CSS_PLACES from './places.css'
const CSS = [CSS_FONTS, CSS_APP, CSS_HAX, CSS_THEMES, CSS_OWN, CSS_PLACES].join('\n')
export function Style() { return <style>{CSS}</style> }

/**
 * Plan 032 S1: the frame every place draws inside its `main` panel: the app's look (DSH's light or dark, the app's
 * skin), the header with the place's name and For you, and the page.
 */
export function PlaceFrame({ place, useTheme, select, extra = null, crumb = null, children }) {
  const theme = schemeOf(useTheme)
  const { skin, motion } = useLook()
  useApp()
  return (
    <MotionConfig reducedMotion={motion === 'Off' ? 'always' : 'user'}>
      <div className="hx-app hx-place" data-theme={theme} data-skin={skin} data-place={place.id}>
        <Style />
        <header className="hx-top hx-place-head">
          {crumb ? (
            <nav className="hx-place-crumb" aria-label="Where you are">
              <button type="button" className="hx-place-up" onClick={() => go(place.home, select)}>{place.label}</button>
              <span aria-hidden="true">›</span>
              <h1 className="hx-place-title ellipsis">{crumb}</h1>
            </nav>
          ) : <h1 className="hx-place-title">{place.label}</h1>}
          <ProfileLabel />
          {extra}
          <span className="grow" />
          <ForYou select={select} />
        </header>
        <div className="hx-page">{children}</div>
      </div>
    </MotionConfig>
  )
}

/** For you's button (S1: the count of what waits on the person; the sheet comes in S2). It opens Your search, where
 * those cards are answered today. Warm red only when something is urgent. */
export function ForYou({ select }) {
  const { items, urgent } = forYouCount(decisions, mailNeedsReconnect())
  const title = items ? `${items} waiting on you${urgent ? `, ${urgent} urgent` : ''}` : 'Nothing waiting on you'
  return (
    <button type="button" className={`hx-foryou${urgent ? ' has-urgent' : ''}`} title={title} aria-label={`For you: ${title}`} onClick={() => go('/', select)}>
      <Icon name="tray" size={16} />
      <span>For you</span>
      {items ? <span className="hx-foryou-count">{items}</span> : null}
    </button>
  )
}

/** The profile's own label (HaxjobsDev says which copy a window is), published by `hax-label` before the page boots. */
function ProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === 'string' ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : ''
  if (!label) return null
  return <span className="hx-top-label">{label}</span>
}

/**
 * Keeps each place to its own paths: a link that belongs to another place opens that place at the link, through the
 * layout's selectPanel, and this panel goes back to where it was.
 */
export function Follow({ place, select }) {
  const loc = useLocation()
  const nav = useNavigate()
  useEffect(() => {
    const owner = ownerOf(loc.pathname)
    if (owner === place.id) { placePaths.moved(place.id, loc.pathname); return }
    go(loc.pathname, select)
    nav(-1)
  }, [loc.pathname])
  return null
}

const usePlacePath = (id) => useSyncExternalStore(placePaths.subscribe, () => `${placePaths.version(id)}|${placePaths.get(id)}`)

/** Plan 032 H1: Paths and Where Hax looks open from inside Jobs; Your brief opens from inside You. */
export function PlaceSubnav({ place, select }) {
  const links = placeSubnav(place.id)
  if (!links.length) return null
  return (
    <nav className="hx-place-subnav" aria-label="In this place">
      {links.map((link) => (
        <button
          key={link.id}
          type="button"
          className={link.active ? 'on' : ''}
          aria-current={link.active ? 'page' : undefined}
          onClick={() => go(link.path, select)}
        >
          {link.label}
        </button>
      ))}
    </nav>
  )
}

/** A place with no session: its pages, over the shared reads. */
export function PlacePanel({ place, useTheme, select, setScheme }) {
  const { data, error } = useApp()
  useEffect(() => { appStore.ensure().catch(() => {}) }, [])
  const key = usePlacePath(place.id)
  const path = key.slice(key.indexOf('|') + 1)
  const theme = schemeOf(useTheme)
  const { skin, motion } = useLook()
  const youLook = { theme, setTheme: (t) => setScheme?.(t), skin, setSkin: lookStore.setSkin, motionPref: motion, setMotionPref: lookStore.setMotion, onRefresh: () => appStore.reload(), onClose: () => select?.(null) }
  return (
    <PlaceFrame place={place} useTheme={useTheme} select={select} extra={<PlaceSubnav place={place} select={select} />}>
      {!data && error ? <p className="hx-place-note" role="alert">{error}</p> : null}
      {!data && !error ? <div className="hx-loading"><span className="hx-pulse" /><span>Reading your search…</span></div> : null}
      {data ? (
        <MemoryRouter key={key} initialEntries={[path]}>
          <Follow place={place} select={select} />
          <Routes>
            <Route path="/roles" element={<RolesPage />} />
            <Route path="/roles/:tab" element={<RolesPage />} />
            <Route path="/list/:id" element={<ListPage />} />
            <Route path="/paths" element={<PathsPage />} />
            <Route path="/line/:id" element={<LinePage />} />
            <Route path="/people" element={<PeoplePage />} />
            <Route path="/p/:id" element={<PersonPage />} />
            <Route path="/you" element={<YouPage {...youLook} />} />
            <Route path="/you/:section" element={<YouPage {...youLook} />} />
            <Route path="/looks" element={<NotYet place="looks" />} />
            <Route path="/work" element={<NotYet place="work" />} />
            <Route path="/brief" element={<BriefPage brief={data.brief} />} />
            <Route path="*" element={null} />
          </Routes>
        </MemoryRouter>
      ) : null}
    </PlaceFrame>
  )
}

const NOT_YET = {
  looks: 'Hax keeps no record of where it looks yet, so there is nothing true to show here. It comes with the sources read.',
  work: 'Hax keeps no record of its runs yet, so there is nothing true to show here. It comes with the work read.',
}

/** A place whose read is not built yet says so, and draws nothing it would have to invent. */
function NotYet({ place }) {
  return (
    <div className="hx-list">
      <div className="hx-list-head"><h1>{placeById(place)?.label}</h1></div>
      <p className="hx-place-note">{NOT_YET[place]}</p>
    </div>
  )
}

/** Paths: the lines of work the person's pack names, each with the roles worth applying to on it. */
function PathsPage() {
  const nav = useNavigate()
  return (
    <div className="hx-list">
      <div className="hx-list-head"><h1>Paths</h1><span className="hx-side-count">{lines.length}</span></div>
      {lines.length ? lines.map((l) => (
        <button key={l.id} className="hx-list-main hx-list-row" onClick={() => nav(`/line/${l.id}`)}>
          <span className="hx-tile">{String(l.name ?? l.id)[0]}</span>
          <span className="hx-side-text">
            <span className="hx-side-line ellipsis">{l.name}</span>
            <span className="hx-side-sub ellipsis">{(l.covers ?? []).slice(0, 4).join(', ')}</span>
          </span>
          <span className="hx-side-meta">{l.roles?.length ?? 0}</span>
        </button>
      )) : <p className="hx-place-note">No paths in your pack yet.</p>}
    </div>
  )
}

/** Your brief, from the `brief` read: the questions Hax has for the person and where the search stands. */
function BriefPage({ brief }) {
  const questions = (brief?.questions ?? []).filter((q) => q?.text)
  const roles = brief?.roles ?? {}
  const rows = [['Roles Hax has read', roles.total], ['With employers, waiting', roles.waiting], ['Replied', roles.replied], ['Ready for your go-ahead', roles.to_send], ['Kept for later', roles.saved]]
    .filter(([, n]) => typeof n === 'number')
  return (
    <div className="hx-list">
      <div className="hx-list-head"><h1>Your brief</h1></div>
      {rows.length ? <dl className="hx-brief-counts">{rows.map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}</dl> : null}
      <h2 className="hx-place-sub">What Hax still needs to know</h2>
      {questions.length ? <ul className="hx-brief-qs">{questions.map((q, i) => <li key={`${q.app_id}-${i}`}>{q.text}</li>)}</ul> : <p className="hx-place-note">Nothing right now.</p>}
      <p className="hx-place-note">What Hax does on its own, and the rules you have set, come here next.</p>
    </div>
  )
}
