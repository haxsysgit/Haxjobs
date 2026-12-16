// Plan 033 stream B: For you, the hub. The app's front page: Hax's opening line from what changed since the last
// visit, the team now, the inbox of what the team did (newest first, with the unread split), and the ruled lines of
// where things stand. Every row and line opens its thing, carries a reference for Ask Hax, and the unread time is kept
// per person until the person leaves the page or hides the tab.
import React, { useEffect, useMemo, useState } from 'react'
import { V3Frame } from './Frame.jsx'
import { Icon, Mark } from './icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob, setJobTab, openWatch, openDeskWork, openDeskRun, setDeskTarget, openNetwork, setCameFrom, openConnector, setYouTab } from './store.js'
import { homeSession } from '../store.js'
import { shapeForyou } from '../foryou.js'
import { sessionRows, leadSessionId, teamRoster, waysFrom } from './team.js'
import { tracksFrom } from './tracks.js'
import { cleanLabel, refAttrs, jobRef, runRef, trackRef } from './ask.js'
import {
  HUB_PER_PAGE, openingLine, shapeStanding, foldItems, inboxBlocks, lastSeenLabel, rowView,
  readSeen, writeSeen, rowDestination, teamDestination, askDetail, rowRef, lineRef,
} from './hub.js'
import CSS_HUB from './hub.css'

const openNeeds = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs')) } catch { /* ignore */ } }
const sendAsk = (detail) => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:ask-hax', { detail })) } catch { /* ignore */ } }

const longDay = (ms = Date.now()) => {
  try { return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(new Date(ms)).replace(',', '') } catch { return '' }
}

function openLink(link) {
  if (!link || typeof link !== 'object') return
  try {
    if (link.type === 'job' && link.appId) { setCameFrom('hj-hub', 'For you', link.appId); openJob(link.appId); return }
    if (link.type === 'jobs') { setJobTab(link.tab || 'decide'); goPlace('hj-jobs'); return }
    if (link.type === 'needs') { openNeeds(); return }
    if (link.type === 'watch') { openWatch(); return }
    if (link.type === 'network') { openNetwork(link.tab ?? null); return }
    if (link.type === 'desk') { if (link.sessionId) openDeskRun(link.sessionId); else { setDeskTarget(null); goPlace('hj-desk') } return }
    if (link.type === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
    if (link.type === 'you') { if (link.connector) { openConnector(link.connector); return } setYouTab(link.tab || 'model'); goPlace('hj-you'); return }
  } catch (e) { console.warn('haxjobs: could not open the link', e) }
}

function openRowDest(dest) {
  if (!dest || typeof dest !== 'object') return
  try {
    if (dest.type === 'job' && dest.appId) { setCameFrom('hj-hub', 'For you', dest.appId); openJob(dest.appId); return }
    if (dest.type === 'jobs') { setJobTab(dest.tab || 'decide'); goPlace('hj-jobs'); return }
    if (dest.type === 'network') { openNetwork(dest.tab ?? null); return }
    if (dest.type === 'watch') { openWatch(); return }
    if (dest.type === 'desk') { if (dest.sessionId) openDeskRun(dest.sessionId); else { setDeskTarget(null); goPlace('hj-desk') } return }
    if (dest.type === 'hax') { setDeskTarget(null); goPlace('hj-hax'); return }
  } catch (e) { console.warn('haxjobs: could not open the row', e) }
}

function linkProps(link, label) {
  if (!link) return {}
  if (link.type === 'job') return refAttrs(jobRef(link.appId), label)
  return refAttrs(lineRef(label || 'link'), label)
}

export function HubPage({ useSessions, useWorkspaces, useSessionStatus, workspace, openSession }) {
  const state = useV3()
  const data = state.data
  const errors = state.errors || {}
  const [seen, setSeen] = useState({ ready: false, at: 0 })
  const [limit, setLimit] = useState(HUB_PER_PAGE)
  // A folded row ("3 employers said no") opens in place like an email thread: each thing in it opens on its own.
  const [openRows, setOpenRows] = useState(() => new Set())
  const toggleRow = (id) => setOpenRows((prev) => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next })
  const personId = state.person?.id || 'person'

  useEffect(() => { loadV3().catch(() => {}) }, [])

  useEffect(() => {
    const refresh = () => {
      if (typeof document !== 'undefined' && document.hidden) return
      reloadV3(['hub', 'foryou', 'watch', 'jobs', 'wayin', 'events', 'mail', 'tracks']).catch(() => {})
    }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 30000)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [])

  // Read the last visit on arrival; write the new time only when leaving the page or hiding the tab, so a reload
  // keeps the dots for what was new when the person arrived.
  useEffect(() => {
    if (!state.loaded) return undefined
    setSeen({ ready: true, at: readSeen(personId) })
    // 16 Dec: on load the app can draw the hub for a moment before it returns to the remembered place, and that counted
    // as a visit, so the person's real first look said "Nothing new". A visit counts once the hub was on screen 5 s.
    let shownAt = Date.now()
    const leave = () => { try { if (Date.now() - shownAt >= 5000) writeSeen(personId, Date.now()) } catch { /* ignore */ } }
    const onVisibility = () => {
      if (typeof document === 'undefined') return
      if (document.hidden) leave()
      else shownAt = Date.now()
    }
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)
    return () => {
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      leave()
    }
  }, [state.loaded, personId])

  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const statuses = typeof useSessionStatus === 'function' ? useSessionStatus((s) => s) : null
  const stoppedIds = useMemo(() => new Set(state.stoppedRuns ?? []), [state.stoppedRuns])
  const tr = useMemo(() => tracksFrom(data.tracks), [data.tracks])
  const sessionList = useMemo(() => sessionRows({ list, workspaces, statuses, workspace, stoppedIds, tracks: tr.tracks }),
    [list, workspaces, statuses, workspace, stoppedIds, tr.tracks])
  const leadId = useMemo(() => leadSessionId(sessionList.filter((r) => !String(r.id).startsWith('haxjobs-')), homeSession.chosen()), [sessionList])
  const ways = useMemo(() => waysFrom(data.wayin), [data.wayin])
  const roster = useMemo(() => teamRoster({ rows: sessionList, tracks: tr.forRoster, leadId, ways }), [sessionList, tr.forRoster, leadId, ways])
  const haxRuns = useMemo(() => sessionList
    .filter((r) => r.worker?.kind === 'hax' && r.id !== leadId && (r.state === 'running' || r.state === 'waiting'))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0)), [sessionList, leadId])
  const leadBusy = sessionList.some((r) => r.id === leadId && (r.state === 'running' || r.state === 'waiting'))

  const openTeamRow = (row) => {
    const dest = teamDestination(row, { leadId, haxRuns, leadBusy })
    if (dest.type === 'deskwork') { openDeskWork(dest.trackId); return }
    if (dest.type === 'desk') {
      if (dest.sessionId) {
        if (typeof openSession === 'function') { try { openSession(dest.sessionId) } catch { /* the desk still opens */ } }
        setDeskTarget(dest.sessionId)
      } else setDeskTarget(null)
      goPlace('hj-desk')
      return
    }
    setDeskTarget(null)
    goPlace('hj-hax')
  }

  const now = Date.now()
  const lastSeenAt = seen.ready ? seen.at : (state.loaded ? readSeen(personId) : 0)
  const opening = openingLine({
    // What needs the person is said once, on the line under the opening (it opens Needs you), so the opening does not repeat it.
    hub: data.hub, errors, loaded: state.loaded, foryou: null, watch: data.watch,
    lastSeen: lastSeenAt, now,
  })
  const rows = useMemo(() => foldItems(data.hub?.items ?? []), [data.hub])
  const inbox = inboxBlocks(rows, { lastSeen: lastSeenAt, now, limit })
  const standing = shapeStanding({
    jobs: data.jobs, wayin: data.wayin, events: data.events, mail: data.mail, watch: data.watch,
    tracks: data.tracks, errors, now,
  })
  const shapedForyou = useMemo(() => shapeForyou(data.foryou), [data.foryou])
  const needsCount = shapedForyou.counts.needs
  const urgent = shapedForyou.counts.urgent
  const watchNext = !errors.watch && data.watch?.next_run_when ? data.watch.next_run_when : ''

  const doingFor = (row) => {
    if (row.state === 'working') {
      return <><span className="hub-spin" aria-hidden="true" /><span>{row.doing || 'Working'}</span></>
    }
    const extra = String(row.doing ?? '').trim()
    const stateWord = row.stateText || (row.state === 'listening' ? 'Listening' : 'Quiet')
    if (!extra || (row.state === 'waiting' && /^waiting/i.test(extra))) return <span className="hub-trow-state">{stateWord}</span>
    return <><span className="hub-trow-state">{stateWord}</span><span aria-hidden="true"> · </span><span>{extra}</span></>
  }

  const askTeam = (event, row) => {
    event.preventDefault()
    event.stopPropagation()
    const isHax = row.kind === 'hax'
    const ref = isHax ? (row.sessionId ? runRef(row.sessionId) : lineRef('team-hax')) : trackRef(row.id)
    const label = isHax ? 'Track team · Hax, lead' : `Track team · Track: ${cleanLabel(row.tag || row.name || row.id, 90)}`
    const quote = `${row.name}: ${row.stateText || ''}${row.doing ? ` · ${row.doing}` : ''}`
    sendAsk({ refs: [{ ref, label }], label, quote, stay: true })
  }

  const askInbox = (event, row, view) => {
    event.preventDefault()
    event.stopPropagation()
    sendAsk(askDetail(row, view))
  }

  const teamRow = (row) => {
    const isHax = row.kind === 'hax'
    const refProps = isHax
      ? refAttrs(row.sessionId ? runRef(row.sessionId) : lineRef('team-hax'), 'Track team · Hax, lead')
      : refAttrs(trackRef(row.id), `Track team · Track: ${cleanLabel(row.tag || row.name || row.id, 90)}`)
    const aria = isHax
      ? `${row.name}: ${row.doing} (${row.stateText}). ${!leadBusy && haxRuns.length ? 'Open Under the desk.' : !leadBusy && row.state === 'listening' && row.work?.length ? 'Open the jobs that need people.' : 'Open Hax.'}`
      : `${row.name}: ${row.doing} (${row.stateText}). Open Under the desk.`
    return (
      <div key={row.key} className={`hub-trow is-${row.state}${isHax ? ' is-hax' : ''}`}>
        <button type="button" className="hub-trow-main" onClick={() => openTeamRow(row)} aria-label={aria} {...refProps}>
          <span className="hub-trow-ic" aria-hidden="true">{isHax ? <Mark size={20} /> : <Icon name={row.icon} size={16} />}</span>
          <span className="hub-trow-name">{row.name}</span>
          <span className="hub-trow-doing">{doingFor(row)}</span>
        </button>
        <button type="button" className="hub-ask" data-hj-ask-ignore="true" onClick={(e) => askTeam(e, row)} onKeyDown={(e) => e.stopPropagation()} aria-label={`Ask Hax about ${row.name}`}>Ask Hax</button>
        <span className="hub-trow-chev" aria-hidden="true"><Icon name="chevR" size={15} /></span>
      </div>
    )
  }

  const inboxRow = (block) => {
    const row = block.row
    const view = block.view
    const label = `For you · ${view.title || 'Inbox'}`
    const dest = rowDestination(row)
    const folded = (Number(row.count) || 1) > 1
    const open = folded && openRows.has(row.id)
    const parts = open ? foldItems(row.items, { windowMs: -1 }) : []
    return (
      <div key={row.id} className={`hub-row${open ? ' is-open' : ''}`} {...refAttrs(rowRef(row), label)}>
        <span className={`hub-row-dot${block.fresh ? '' : ' none'}`} aria-hidden="true" />
        <button type="button" className="hub-row-main" onClick={() => (folded ? toggleRow(row.id) : openRowDest(dest))}
          aria-expanded={folded ? open : undefined}
          aria-label={`${view.title}${view.detail ? `. ${view.detail}` : ''}. ${view.actor}. ${view.time}. ${folded ? (open ? 'Fold it.' : 'Show each.') : 'Open it.'}`}>
          <span className="hub-row-line"><span className="hub-row-title">{view.title}</span><span className="hub-row-detail">{view.detail}</span></span>
          <span className="hub-row-actor">{view.actor}</span>
        </button>
        <span className="hub-row-side">
          <span className="hub-row-time">{view.time}</span>
          <button type="button" className="hub-ask" data-hj-ask-ignore="true" onClick={(e) => askInbox(e, row, view)}
            onKeyDown={(e) => e.stopPropagation()} aria-label={`Ask Hax about ${view.title}`}>Ask Hax</button>
        </span>
        {open ? (
          <ul className="hub-row-parts">
            {parts.map((part) => {
              const pv = rowView(part)
              return (
                <li key={part.id} {...refAttrs(rowRef(part), `For you · ${pv.title}`)}>
                  <button type="button" onClick={() => openRowDest(rowDestination(part))} aria-label={`${pv.title}. ${pv.detail}. Open it.`}>
                    <span className="hub-row-title">{pv.title}</span><span className="hub-row-detail">{pv.detail}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        ) : null}
      </div>
    )
  }

  const standingRow = (line) => (
    <div key={line.key} className="hub-stand-row" {...refAttrs(lineRef(line.key), `For you · ${line.label}`)}>
      <span className="hub-stand-label">{line.label}</span>
      <span className={`hub-stand-text${line.error ? ' hub-stand-error' : ''}`}>
        {line.segments.map((s, i) => (s.link
          ? <a key={i} href="#" className="hub-link" onClick={(e) => { e.preventDefault(); openLink(s.link) }} {...linkProps(s.link, `For you · ${line.label}`)}>{s.text}</a>
          : <span key={i}>{s.text}</span>))}
      </span>
    </div>
  )

  const hubError = Boolean(errors.hub)
  const teamEmpty = roster.tracks.length === 0

  return (
    <V3Frame title="For you" sub={longDay(now)} place="hub" pageClass="hub-page">
      <style>{CSS_HUB}</style>
      <section aria-label="For you" className="hub-opening" {...refAttrs(lineRef('opening'), "For you · Hax's opening line")}>
        <h2 className="hub-open">
          {opening.sentences.map((sentence, i) => (
            <React.Fragment key={i}>
              {i ? ' ' : null}
              {sentence.map((s, j) => (s.link
                ? <a key={j} href="#" className="hub-link" onClick={(e) => { e.preventDefault(); openLink(s.link) }} {...linkProps(s.link, `For you · ${s.text}`)}>{s.text}</a>
                : <span key={j}>{s.text}</span>))}
            </React.Fragment>
          ))}
        </h2>
        <div className="hub-under">
          {errors.foryou ? <span className="hub-under-err">Could not read what needs you.</span> : (!state.loaded && !data.foryou ? <span className="hub-under-next">Reading what needs you…</span> : (
            needsCount > 0 ? (
              <button type="button" className="hub-under-needs" onClick={openNeeds}
                aria-label={`${needsCount} ${needsCount === 1 ? 'thing needs' : 'things need'} you. Open Needs you.`}>
                {urgent > 0 ? <span className="hub-dot-red" aria-hidden="true" /> : null}
                <span>{`${needsCount} ${needsCount === 1 ? 'thing needs' : 'things need'} you`}</span>
              </button>
            ) : null
          ))}
          {!errors.foryou && urgent > 0 ? <span className="hub-under-urgent">{urgent} urgent</span> : null}
          {watchNext ? <span className="hub-under-next">Next look at the boards {watchNext}</span> : (errors.watch ? <span className="hub-under-next">Could not read the watch.</span> : null)}
        </div>
      </section>

      <section aria-label="The team now">
        <div className="hub-sec-kicker">The team now</div>
        <div className="hub-team">
          {teamRow(roster.hax)}
          {roster.tracks.map(teamRow)}
        </div>
        {teamEmpty ? <p className="hub-empty">No track agents yet. Each track you agree gets its agent; Hax holds the work until then.</p> : null}
      </section>

      <section aria-label="Since you last looked">
        <div className="hub-sec-head">
          <h2>Since you last looked</h2>
          <span className="hub-sec-note">{state.loaded ? lastSeenLabel(lastSeenAt, now) : ''}</span>
        </div>
        <div className="hub-inbox">
          {hubError ? <p className="hub-read-error" role="alert">Could not read what changed.</p> : null}
          {!hubError && !state.loaded && !data.hub ? <p className="hub-empty">Reading what changed…</p> : null}
          {!hubError && state.loaded && !rows.length ? <p className="hub-empty">Nothing recorded in the last two weeks.</p> : null}
          {!hubError ? inbox.blocks.map((block, i) => {
            if (block.type === 'day') return <div className="hub-day" key={`day-${i}-${block.label}`}>{block.label}</div>
            if (block.type === 'divider') return <div className="hub-divider" key={`div-${i}`}>{block.label}</div>
            return inboxRow(block)
          }) : null}
          {!hubError && inbox.hasMore ? (
            <button type="button" className="link hub-more" onClick={() => setLimit((n) => n + HUB_PER_PAGE)}>Show earlier</button>
          ) : null}
        </div>
      </section>

      <section aria-label="Where things stand">
        <div className="hub-sec-head">
          <h2>Where things stand</h2>
        </div>
        <div className="hub-stand">{standing.map(standingRow)}</div>
      </section>
    </V3Frame>
  )
}

export default HubPage
