// Plan 047 (owner, 22 and 24 December): the jobs that want a yes or no, one well-made card at a time. The card holds what
// decides it, so nobody has to open the job: where, pay, when it closes, what fits, what counts against, and the papers
// that would go. Drag it right for yes or left for later, or use the buttons. Applying always takes the button itself: a
// slip of the hand must never send anything.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion'
import { Icon } from './icons.jsx'
import { Who } from '../Bot.jsx'
import { whoHas } from '../agent-chats.js'
import { loadRole } from '../live.js'
import { getV3, openJob } from './store.js'
import { actionsOf, jobView } from './job.js'
import { LATER, runJobAction } from './job-actions.js'
import { askOf, cardFacts } from './jobs-view.js'
import { PaperSheet, paperTitle } from './PaperSheet.jsx'
import { cleanLabel, jobRef, refAttrs } from './ask.js'

const FAR = 130
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const read = new Map()

/** One job's own record, kept while the page is open: null while it is read, false when it cannot be. `again` reads it anew. */
export function useRole(appId) {
  const [view, setView] = useState(() => read.get(appId) ?? null)
  const at = useRef(appId)
  const again = useCallback(async () => {
    if (!appId) return null
    try {
      const r = await loadRole(appId)
      if (!r || typeof r !== 'object' || (r.error && !r.stage)) throw new Error(r?.error || 'not read')
      const v = jobView({ ...r, app_id: r.app_id || appId })
      read.set(appId, v)
      if (at.current === appId) setView(v)
      return v
    } catch { if (at.current === appId) setView((was) => was ?? false); return null }
  }, [appId])
  useEffect(() => {
    at.current = appId
    setView(read.get(appId) ?? null)
    // What was read before shows at once; the record is read again each time, as a check may have changed it.
    again()
    return () => { at.current = null }
  }, [appId, again])
  return [view, again]
}

/** What fits, what counts against, and what is still open: Hax's notes cut to the lines that decide it. */
export function FitReasons({ fit }) {
  const part = (kind, icon, title, lines) => lines.length ? <div className={`jd-why is-${kind}`}><h4><Icon name={icon} size={13} /> {title}</h4><ul>{lines.map((l) => <li key={l}>{l}</li>)}</ul></div> : null
  return (
    <div className="jd-whys">
      {part('good', 'check', 'What fits', fit.good)}
      {part('worry', 'wait', 'What counts against you', fit.worry)}
      {part('unknown', 'guide', 'Still to find out', fit.unknown)}
    </div>
  )
}

function Reasons({ view }) {
  if (view === null) return <div className="jd-wait" aria-label="Reading the job"><i /><i /><i /></div>
  const fit = view ? view.fit : null
  if (!fit?.shown) return <p className="jd-none">Hax kept no short reasons for this one. Open it to read the notes.</p>
  return <FitReasons fit={fit} />
}

function Card({ row, act, busy, error }) {
  const x = useMotionValue(0)
  const tilt = useTransform(x, [-300, 300], [-5, 5])
  const yesInk = useTransform(x, [30, FAR], [0, 1]), laterInk = useTransform(x, [-FAR, -30], [1, 0])
  const [view] = useRole(row.app_id)
  const [paper, setPaper] = useState(null)
  // How Hax would send it is Hax's own note, not something the employer gets.
  const papers = (view?.papers ?? []).filter((p) => p.name !== 'SEND.md')
  const actions = actionsOf(row), yes = actions.find((a) => a.primary), no = actions.find((a) => a.id === 'aside')
  const has = whoHas(getV3().data, row.app_id)
  const swipeYes = yes && yes.id !== 'apply'
  const drop = (_e, info) => { if (busy) return; if (info.offset.x > FAR && swipeYes) act(yes); else if (info.offset.x < -FAR) act(LATER) }
  return (
    <motion.article className="jd-card" style={{ x, rotate: tilt }} drag={busy ? false : 'x'} dragSnapToOrigin dragElastic={swipeYes ? 0.8 : { left: 0.8, right: 0.12 }} dragConstraints={{ left: 0, right: 0 }} onDragEnd={drop}
      initial={{ opacity: 0, scale: .97, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={(way) => ({ opacity: 0, x: way * 460, transition: { duration: .24, ease: 'easeIn' } })}
      transition={{ type: 'spring', stiffness: 380, damping: 34 }} aria-label={`${clean(row.role)} at ${clean(row.company)}`} {...refAttrs(jobRef(row.app_id), `Jobs · ${cleanLabel(row.company, 70)}, ${cleanLabel(row.role, 70)}`)}>
      {swipeYes ? <motion.span className="jd-stamp is-yes" style={{ opacity: yesInk }} aria-hidden="true">{yes.label}</motion.span> : null}
      <motion.span className="jd-stamp is-later" style={{ opacity: laterInk }} aria-hidden="true">Later</motion.span>
      <header>
        <p className="jd-co">{clean(row.company) || 'Unknown employer'}{has ? <Who agent={has} named /> : null}</p>
        <h3>{clean(row.role) || 'Role'}</h3>
        <p className="jd-facts">{cardFacts(row).map((f) => <span key={f.text} className={f.soon ? 'is-soon' : undefined}>{f.text}</span>)}</p>
      </header>
      <Reasons view={view} />
      {papers.length ? (
        <div className="jd-papers"><span>What would go</span>{papers.map((p) => <button key={p.name} type="button" className="jb-paper" onClick={() => setPaper({ ...p, title: paperTitle(p) })}><Icon name="file" size={13} />{paperTitle(p)}</button>)}</div>
      ) : null}
      {error ? <p className="jd-error" role="alert">{error}</p> : null}
      <footer>
        <p>{askOf(row)}</p>
        <span className="jd-acts">
          {no ? <button type="button" className="btn quiet" disabled={busy} onClick={() => act(no)}>{no.label}</button> : null}
          <button type="button" className="btn ghost" disabled={busy} onClick={() => act(LATER)}>Later</button>
          {yes ? <button type="button" className="btn primary" disabled={busy} onClick={() => act(yes)}>{yes.label}</button> : null}
        </span>
      </footer>
      <button type="button" className="jd-open" onClick={() => openJob(row.app_id)}>Open the job <Icon name="chevR" size={13} /></button>
      <PaperSheet paper={paper} onClose={() => setPaper(null)} />
    </motion.article>
  )
}

export function JobDeck({ rows, reload, runStop }) {
  const [front, setFront] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const way = useRef(1)
  // The page's own read says which jobs still want an answer; the deck keeps no list of its own, so an Undo brings the card back.
  const row = rows.find((r) => r.app_id === front) ?? rows[0]
  if (!row) return null
  const act = async (action) => {
    if (busy) return
    setBusy(true); setError(null)
    way.current = action.kind === 'task' ? 1 : -1
    try {
      await runJobAction(action, row.app_id, { runStop, after: reload })
      setFront(null)
    } catch (e) { console.warn('haxjobs: job action failed', e); setError('That did not finish. Try again when you can.') } finally { setBusy(false) }
  }
  const rest = rows.filter((r) => r !== row)
  return (
    <div className={`jd${rest.length ? '' : ' is-one'}`}>
      <div className="jd-stage">
        {rest.length ? <span className="jd-under" aria-hidden="true" /> : null}
        <AnimatePresence mode="popLayout" custom={way.current} initial={false}><Card key={row.app_id} row={row} act={act} busy={busy} error={error} /></AnimatePresence>
      </div>
      {rest.length ? (
        <div className="jd-next">
          <h3>After this</h3>
          <ul>{rest.slice(0, 7).map((r) => (
            <li key={r.app_id}><button type="button" onClick={() => { setError(null); setFront(r.app_id) }}><b>{clean(r.role)}</b><span>{[clean(r.company), ...cardFacts(r).slice(-1).map((f) => f.text.replace(/^Closes/, 'closes'))].filter(Boolean).join(', ')}</span></button></li>
          ))}</ul>
          {rest.length > 7 ? <p>and {rest.length - 7} more</p> : null}
        </div>
      ) : null}
    </div>
  )
}
