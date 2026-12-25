// Plan 047 (owner, 23 December): the top of the Team page. One line for each member of the team: who it is on the left,
// what it has done along the middle, and what it is doing this moment at the end. Messages and jobs passed on are drawn
// from one line to the other. Drop a job from the board on someone to give it to them.
import React, { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './icons.jsx'
import { Bot } from '../Bot.jsx'
import { toneVars } from '../bots.js'
import { goPlace } from './store.js'
import { agentPlace } from '../agent-chats.js'
import { clock, itemWords, jobShort, laneLayout, weekLine } from './team-page.js'

const ROW = 70, HEAD = 26, MARK_H = 46
/** The width of one place, chosen so a whole number of them fits, and no mark is ever cut in half at the edge. */
const placeFor = (room) => (room > 0 ? Math.floor(room / Math.max(2, Math.floor(room / 116))) : 118)
const ICONS = { check: 'search', pack: 'file', send: 'send', yes: 'mail', no: 'mail', hand: 'arrow', msg: 'quote', note: 'quote' }
export const moodOf = (row) => (row.state === 'asks' ? 'asks' : row.state === 'paused' ? 'rest' : 'open')
export const still = () => { try { return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches || document.querySelector('.reduce-motion')) } catch { return false } }

/** How long the work in hand has been going, counting up by itself. */
export function Elapsed({ since }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  const s = Math.max(0, Math.round((now - since) / 1000)), m = Math.floor(s / 60)
  return <time className="tm-time">{m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : m ? `${m}m ${String(s % 60).padStart(2, '0')}s` : `${s}s`}</time>
}

function Member({ row, on, dim, pick, drop, giving }) {
  const [over, setOver] = useState(false)
  const can = giving && row.state !== 'paused'
  const numbers = [row.jobs ? `${row.jobs} open` : '', row.waiting ? `${row.waiting} waiting` : ''].filter(Boolean).join(', ')
  return (
    <button type="button" className={`tm-member is-${row.state}${row.id === 'hax' ? ' is-lead' : ''}${on ? ' on' : ''}${dim ? ' is-dim' : ''}${can ? ' can-drop' : ''}${over && can ? ' is-over' : ''}`} style={toneVars(row)} aria-pressed={on} title={row.role} onClick={() => pick('agent', row.id)}
      onDragOver={can ? (e) => { e.preventDefault(); setOver(true) } : undefined} onDragLeave={() => setOver(false)} onDrop={can ? (e) => { e.preventDefault(); setOver(false); drop(row.id) } : undefined}>
      <Bot agent={row} size={24} mood={moodOf(row)} />
      <span>
        <b>{row.name}</b><em>{row.role}</em>
        <small>{row.state === 'rest' ? numbers || (row.id === 'hax' ? 'Ready when you are' : 'No jobs yet') : row.says}{row.helpers.length ? `, ${row.helpers.length} ${row.helpers.length === 1 ? 'helper' : 'helpers'}` : ''}</small>
      </span>
    </button>
  )
}

/** The end of a line: what is happening now, or what it is waiting for. Someone resting shows nothing. */
function Moment({ row, pick }) {
  if (row.state === 'asks') {
    const go = () => (row.need?.app_id ? globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs', { detail: { id: row.need.id ?? null } })) : goPlace(agentPlace(row.id)))
    return <button type="button" className="tm-moment is-asks" onClick={go}><Icon name="bell" size={15} /><span><b>Needs you</b><small>{row.need?.title}</small></span></button>
  }
  if (row.state === 'working') {
    const { live } = row, more = [live.steps.length > 1 ? `${live.done} of ${live.steps.length} done` : '', row.about ? jobShort(row.about) : live.detail].filter(Boolean)[0]
    return (
      <button type="button" className="tm-moment is-live" onClick={() => pick('agent', row.id)}>
        <i className="tm-spin" aria-hidden="true" />
        <span><b>{live.text}</b><small>{live.since ? <Elapsed since={live.since} /> : null}{more ? <span>{more}</span> : null}</small></span>
      </button>
    )
  }
  if (row.state === 'new') return <button type="button" className="tm-moment" onClick={() => goPlace(agentPlace(row.id))}><Icon name="mail" size={15} /><span><b>New reply for you</b><small>Open its chat</small></span></button>
  if (row.next) return <span className="tm-moment is-quiet"><Icon name="clock" size={15} /><span><b>Next look for jobs</b><small>{row.next}</small></span></span>
  return null
}

const Marks = memo(function Marks({ PLACE, layout, rows, names, read, picked, pick, lit, setLit, shown, fresh, only }) {
  return layout.marks.map(({ item, lane, at }, i) => {
    if (shown !== null && i >= shown) return null
    const w = itemWords(item, { names, read }), on = picked?.kind === 'item' && picked.id === item.id
    const near = lit && item.jobs.includes(lit), dim = only && item.from !== only && !(item.to ?? []).includes(only)
    return (
      <button key={item.id} type="button" style={{ left: at * PLACE + 4, top: HEAD + lane * ROW + (ROW - MARK_H) / 2, width: PLACE - 8, height: MARK_H, ...toneVars(rows[lane]) }}
        className={`tm-mark is-${item.kind}${on ? ' on' : ''}${near ? ' is-lit' : ''}${dim ? ' is-dim' : ''}${fresh.has(item.id) || i + 1 === shown ? ' is-new' : ''}`}
        aria-pressed={on} aria-label={`${w.says}, ${clock(item.until)}`} title={w.says} onClick={() => pick('item', item.id)}
        onMouseEnter={() => setLit(item.jobs.length === 1 ? item.jobs[0] : null)} onMouseLeave={() => setLit(null)}>
        <i aria-hidden="true"><Icon name={ICONS[item.kind]} size={12} /></i><span><b>{w.title}</b><small>{w.sub}</small></span>
      </button>
    )
  })
})

const REPLAY = 24
export function TeamLanes({ rows, read, names, picked, pick, lit, setLit, giving, drop }) {
  const box = useRef(null), atEnd = useRef(true), seen = useRef(null)
  const layout = useMemo(() => laneLayout(read?.story, rows, read?.today), [read, rows.map((r) => r.id).join()])
  const [shown, setShown] = useState(null), [PLACE, setPlace] = useState(118)
  const only = picked?.kind === 'agent' && picked.id !== 'hax' ? picked.id : null
  // Marks that were not here a moment ago arrive with a small movement; the ones the page opened with do not.
  const fresh = useMemo(() => new Set(seen.current ? layout.marks.map((m) => m.item.id).filter((id) => !seen.current.has(id)) : []), [layout])
  useEffect(() => { if (read) seen.current = new Set(layout.marks.map((m) => m.item.id)) }, [layout])
  const toEnd = () => { if (box.current && atEnd.current) box.current.scrollLeft = box.current.scrollWidth }
  const measure = () => {
    const el = box.current, crew = el?.querySelector('.tm-crew'), now = el?.querySelector('.tm-nowcol')
    if (crew && now) setPlace(placeFor(el.clientWidth - crew.offsetWidth - now.offsetWidth))
    toEnd()
  }
  useLayoutEffect(toEnd, [layout, PLACE])
  useEffect(() => {
    if (typeof ResizeObserver !== 'function' || !box.current) return undefined
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(box.current)
    return () => watch.disconnect()
  }, [])
  // Replay puts the last few things back one at a time, in the order they happened.
  useEffect(() => {
    if (shown === null) return undefined
    const mark = layout.marks[shown - 1]
    if (mark && box.current) box.current.scrollLeft = Math.max(0, (mark.at + 2) * PLACE - (box.current.clientWidth - 230))
    if (shown >= layout.marks.length) { const t = setTimeout(() => { atEnd.current = true; setShown(null) }, 700); return () => clearTimeout(t) }
    const t = setTimeout(() => setShown(shown + 1), 480)
    return () => clearTimeout(t)
  }, [shown, layout])

  const height = HEAD + rows.length * ROW, wide = layout.places * PLACE, y = (lane) => HEAD + lane * ROW + ROW / 2
  const marks = layout.marks.length
  return (
    <section className="tm-panel tm-lanes" aria-labelledby="tm-lanes">
      <header className="tm-bar">
        <h2 id="tm-lanes">What they are doing</h2><p>{weekLine(read)}</p>
        {marks > 1 && !still() ? <button type="button" className="link" onClick={() => setShown(shown === null ? Math.max(1, marks - REPLAY) : null)}><Icon name={shown === null ? 'play' : 'stop'} size={12} /> {shown === null ? 'Replay' : 'Stop'}</button> : null}
      </header>
      <div className="tm-scroll" ref={box} onScroll={(e) => { const b = e.currentTarget; atEnd.current = b.scrollWidth - b.clientWidth - b.scrollLeft < 24 }}>
        <div className="tm-grid" style={{ height }}>
          <div className="tm-crew" style={{ paddingTop: HEAD }}>
            {rows.map((r) => <Member key={r.id} row={r} on={picked?.kind === 'agent' && picked.id === r.id} dim={Boolean(only && only !== r.id)} pick={pick} giving={giving} drop={drop} />)}
          </div>
          <div className="tm-story" style={{ width: wide }}>
            {layout.days.map((d) => <div key={d.day} className={`tm-day${d.day === read?.today ? ' is-today' : ''}`} style={{ left: d.from * PLACE, width: (d.to - d.from + 1) * PLACE }}><span>{d.label}</span></div>)}
            {rows.map((r, i) => <i key={r.id} className={`tm-line${only && only !== r.id ? ' is-dim' : ''}`} style={{ top: y(i), ...toneVars(r) }} aria-hidden="true" />)}
            <svg className="tm-links" width={wide} height={height} aria-hidden="true">
              {layout.links.filter((l) => shown === null || layout.marks.findIndex((m) => m.item.id === l.item) < shown).map((l) => {
                const x = l.at * PLACE + PLACE / 2, down = l.to > l.from, from = y(l.from) + (down ? MARK_H / 2 : -MARK_H / 2), to = y(l.to) + (down ? -7 : 7)
                return <g key={l.id} className={`tm-link is-${l.kind}`} style={toneVars(rows[l.from])}><path d={`M${x} ${from}V${to}`} pathLength="1" /><path className="tip" d={`M${x - 5} ${to + (down ? -6 : 6)}L${x} ${to}L${x + 5} ${to + (down ? -6 : 6)}`} /><circle cx={x} cy={y(l.to)} r="3.5" /></g>
              })}
            </svg>
            <Marks PLACE={PLACE} layout={layout} rows={rows} names={names} read={read} picked={picked} pick={pick} lit={lit} setLit={setLit} shown={shown} fresh={fresh} only={only} />
          </div>
          <div className="tm-nowcol" style={{ paddingTop: HEAD }}>
            <div className="tm-day is-now"><span>Now</span></div>
            {rows.map((r) => <div key={r.id} className={only && only !== r.id ? 'is-dim' : ''} style={{ height: ROW, ...toneVars(r) }}>{shown === null ? <Moment row={r} pick={pick} /> : null}</div>)}
          </div>
        </div>
      </div>
    </section>
  )
}
