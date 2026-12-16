// Plan 033 Needs you: the app's notification board, a right-hand sheet over the window. Two views share one contract:
// Needs you (only what waits on the person, grouped Now / This week / Later, each answered or acted on in place) and
// All (every notification from around the app, grouped by day, newest first, read and unread, with source filters).
// Every action is a checked hj operation with Undo; Ask Hax sends the item's reference through the Ask Hax envelope.
import React, { useEffect, useMemo, useState } from 'react'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, getV3, runV3Op, reloadV3, goPlace, openJob, setJobTab, setYouTab, openPerson } from './store.js'
import {
  shapeForyou, parseQuestionId, isPrefixReply, loadNeedsView, saveNeedsView, updateDestination, replyWithContext,
  goLabel, doneTitleFor, needStillWaiting, ALL_ROWS_LIMIT,
} from '../foryou.js'
import { answerQuestion, sendReply, loadRole, loadHome } from '../live.js'
import { homeSession } from '../store.js'
import { showUndo } from './undo.js'
import { cleanLabel, needRef, refAttrs, updateRef, sendAskMessage, trimQuestion } from './ask.js'

const KIND_LABEL = { yes: 'Approve', question: 'Answer', errand: 'Your task', note: 'Note' }
const PLACE_KEY = { search: 'hj-hax', jobs: 'hj-jobs', job: 'hj-job', people: 'hj-people', you: 'hj-you', work: 'hj-desk', team: 'hj-team' }
const GROUPS = [['now', 'Now'], ['week', 'This week'], ['later', 'Later']]

/** One action that answers a Needs you need; shared with Today's ask card so both behave the same way. */
export async function answerForYouNeed(need, answer, { setReply, openPaper } = {}) {
  if (!need || !answer) return { ok: false }
  if (answer.open) {
    if (/^https?:\/\//i.test(String(answer.open))) {
      try { globalThis.open?.(String(answer.open), '_blank', 'noopener,noreferrer') } catch { /* popup may be blocked */ }
      return { ok: true, opened: true }
    }
    if (!need.app_id || typeof openPaper !== 'function') return { ok: false }
    try {
      const role = await loadRole(need.app_id)
      const found = (role?.papers ?? []).find((p) => p?.name === answer.open)
      if (found) openPaper({ title: found.label || found.name, text: found.text || '' })
      return { ok: Boolean(found), opened: true }
    } catch { return { ok: false } }
  }
  const spec = answer.op
  if (spec && typeof spec === 'object' && typeof spec.name === 'string') {
    const { name, ...rest } = spec
    const result = await runV3Op({ op: name, ...rest })
    // A track answer changes the track tree too, so reload it and let Track team and You stay current.
    if (String(name).startsWith('track_')) await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    else await reloadV3(['today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    return { ok: true, result }
  }
  if (typeof spec === 'string' && spec) {
    const result = await runV3Op({ op: spec, ...(need.app_id ? { app_id: need.app_id } : {}) })
    await reloadV3(['today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    return { ok: true, result }
  }
  if (String(need.id).startsWith('question:')) {
    const q = parseQuestionId(need.id)
    if (!q) return { ok: false }
    const label = typeof answer.reply === 'string' && answer.reply ? answer.reply : (typeof answer.label === 'string' ? answer.label : '')
    if (!label) return { ok: false }
    await answerQuestion({ ...q, selected: [label] })
    await reloadV3(['foryou', 'today'])
    return { ok: true }
  }
  if (isPrefixReply(answer.reply)) {
    setReply?.(need.id, answer.reply)
    return { ok: true, typed: true }
  }
  const raw = typeof answer.reply === 'string' && answer.reply.trim() ? answer.reply : (typeof answer.label === 'string' ? answer.label : '')
  if (!raw.trim()) return { ok: false }
  await sendReply(replyWithContext(need, raw), homeSession.chosen())
  await reloadV3(['foryou', 'today'])
  return { ok: true, sent: true }
}

export async function replyForYouNeed(need, text) {
  const clean = String(text ?? '').trim()
  if (!clean) return { ok: false }
  if (String(need.id).startsWith('question:')) {
    const q = parseQuestionId(need.id)
    if (!q) return { ok: false }
    await answerQuestion({ ...q, text: clean })
  } else {
    await sendReply(clean, homeSession.chosen())
  }
  await reloadV3(['foryou', 'today'])
  return { ok: true }
}

function undoArgs(need, answer, result) {
  const args = {}
  const spec = answer?.op
  if (spec && typeof spec === 'object') {
    if (spec.app_id) args.app_id = spec.app_id
    if (spec.id) args.id = spec.id
    if (spec.contact_id) args.contact_id = spec.contact_id
  }
  if (result?.app_id) args.app_id = result.app_id
  if (result?.id) args.id = result.id
  if (result?.contact_id) args.contact_id = result.contact_id
  if (result?.track?.id) args.id = result.track.id
  if (need?.app_id && !args.app_id && !args.id && !args.contact_id) args.app_id = need.app_id
  return args
}

export function NeedsYouSheet({ onClose, initialView = null, initialId = null }) {
  const state = useV3()
  const shape = useMemo(() => shapeForyou(state.data.foryou), [state.data.foryou])
  const board = shape.board
  const [view, setView] = useState(() => (initialView === 'all' || initialView === 'needs' ? initialView : loadNeedsView()))
  const [openId, setOpenId] = useState(initialId || null)
  const [showAway, setShowAway] = useState(false)
  const [filter, setFilter] = useState('everything')
  const [limit, setLimit] = useState(ALL_ROWS_LIMIT)
  const [replies, setReplies] = useState({})
  const [askingId, setAskingId] = useState(null)
  const [askText, setAskText] = useState('')
  const [sentToHax, setSentToHax] = useState(() => new Set())
  const [itemNotes, setItemNotes] = useState({})
  const [note, setNote] = useState(null)
  const [paper, setPaper] = useState(null)
  const [busy, setBusy] = useState(false)

  // A later window event may ask for the other view or another item while the sheet is already open.
  useEffect(() => { if (initialView === 'all' || initialView === 'needs') setView(initialView) }, [initialView])
  useEffect(() => { if (initialId) setOpenId(initialId) }, [initialId])

  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      if (paper) setPaper(null)
      else onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [paper, onClose])

  const setItemNote = (id, text) => setItemNotes((prev) => ({ ...prev, [id]: text || null }))
  const clearSent = (id) => setSentToHax((prev) => { const n = new Set(prev); n.delete(id); return n })
  const markSent = (id) => setSentToHax((prev) => new Set(prev).add(id))

  const doOp = async (body) => {
    try { return await runV3Op(body) } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: Needs you op failed', e); return null }
  }

  const markRead = async (item) => {
    if (!item || item.read === true) return true
    // Reading is quiet: opening an item marks it read without a toast; All's Mark all read keeps its Undo.
    const out = await doOp({ op: 'update_read', id: item.id })
    return Boolean(out)
  }

  const toggleAsk = async (item) => {
    setItemNote(item.id, null)
    if (askingId === item.id) { setAskingId(null); return }
    setAskingId(item.id)
    setAskText('')
    if (item.read !== true) await markRead(item)
  }

  const putAway = async (need) => {
    const out = await doOp({ op: 'need_put_away', id: need.id })
    if (out) showUndo({ text: 'Put away for now.', undo: () => doOp({ op: 'need_bring_back', id: need.id }) })
  }
  const bringBack = async (need) => {
    const out = await doOp({ op: 'need_bring_back', id: need.id })
    if (out) showUndo({ text: 'Brought back.', undo: () => doOp({ op: 'need_put_away', id: need.id }) })
  }

  const markAllRead = async () => {
    const ids = board.items.filter((i) => i.read !== true && i.finished !== true).map((i) => i.id)
    if (!ids.length) return
    const chunks = []
    for (let i = 0; i < ids.length; i += 200) chunks.push(ids.slice(i, i + 200))
    let ok = true
    for (const chunk of chunks) { if (!(await doOp({ op: 'needs_read_all', ids: chunk }))) { ok = false; break } }
    if (ok) showUndo({
      text: 'Marked all read.',
      undo: async () => { for (const chunk of chunks) await doOp({ op: 'needs_unread_all', ids: chunk }) },
    })
  }

  const switchView = (next) => {
    setView(next)
    saveNeedsView(undefined, next)
  }

  const followGo = (item) => {
    const dest = updateDestination(item)
    if (!dest) return
    onClose?.()
    if (dest.type === 'link') {
      try { globalThis.open?.(dest.url, '_blank', 'noopener,noreferrer') } catch { /* popup may be blocked */ }
      return
    }
    if (dest.type === 'job') { openJob(dest.appId); return }
    if (dest.key === 'hj-people' && dest.personId) { openPerson(dest.personId); return }
    if (dest.tab) {
      const tab = dest.tab === 'new' || dest.tab === 'worth' ? 'decide' : dest.tab
      if (['decide', 'ready', 'sent', 'back', 'later', 'aside'].includes(tab)) setJobTab(tab)
    }
    if (dest.key === 'hj-you') setYouTab(dest.youTab || 'model')
    goPlace(dest.key)
  }

  const openItem = async (item) => {
    if (openId === item.id) { setOpenId(null); return }
    setOpenId(item.id)
    if (item.read !== true) await markRead(item)
  }

  const tapNote = async (item) => {
    if (item.read !== true) {
      const ok = await markRead(item)
      if (!ok) return
    }
    followGo(item)
  }

  const answer = async (need, a) => {
    setNote(null); setItemNote(need.id, null); clearSent(need.id); setBusy(true)
    try {
      const out = await answerForYouNeed(need, a, {
        setReply: (id, text) => setReplies((prev) => ({ ...prev, [id]: text })),
        openPaper: (p) => { setOpenId(need.id); setPaper(p) },
      })
      if (!out.ok) setItemNote(need.id, out.typed ? (need.reply_hint || 'Finish the sentence and send it.') : 'That did not finish. Try again when you can.')
      else if (out.typed) setItemNote(need.id, need.reply_hint || 'Finish the sentence and send it.')
      else if (out.sent) { markSent(need.id) }
      else {
        let doneInfo = null
        if (!out.opened) {
          const cur = getV3().data.foryou
          if (!needStillWaiting(cur, need.id)) {
            const title = doneTitleFor(need, a)
            const doneOut = await doOp({
              op: 'need_done', id: need.id, title,
              ...(need.source ? { source: need.source } : {}),
              ...(need.go ? { go: need.go } : {}),
            })
            if (doneOut) doneInfo = { title }
          }
        }
        const result = out.result
        const undoName = result?.undo
        const actionUndo = typeof undoName === 'string' && undoName
          ? async () => { await doOp({ op: undoName, ...undoArgs(need, a, result) }) }
          : null
        if (doneInfo && actionUndo) {
          showUndo({
            text: `Done: ${doneInfo.title}`,
            undo: async () => { await doOp({ op: 'need_undone', id: need.id }); await actionUndo(); await reloadV3(['foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'watch']) },
          })
        } else if (doneInfo) {
          showUndo({
            text: `Done: ${doneInfo.title}`,
            undo: async () => { await doOp({ op: 'need_undone', id: need.id }); await reloadV3(['foryou', 'today']) },
          })
        } else if (actionUndo) {
          showUndo({
            text: 'Done.',
            undo: async () => { await actionUndo(); await reloadV3(['foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'watch']) },
          })
        }
      }
    } catch (e) {
      setItemNote(need.id, 'That did not finish. Try again when you can.')
      console.warn('haxjobs: could not answer Needs you', e)
    } finally { setBusy(false) }
  }

  const submitReply = async (need) => {
    const text = String(replies[need.id] ?? '').trim()
    if (!text) return
    setNote(null); setItemNote(need.id, null); setBusy(true)
    try {
      const out = await replyForYouNeed(need, text)
      if (out.ok) { setReplies((prev) => ({ ...prev, [need.id]: '' })); markSent(need.id) }
      else setItemNote(need.id, 'That did not finish. Try again when you can.')
    } catch (e) {
      setItemNote(need.id, 'That did not finish. Try again when you can.')
      console.warn('haxjobs: could not send the reply', e)
    } finally { setBusy(false) }
  }

  const askHax = async (item) => {
    const asked = trimQuestion(askText)
    if (!asked) return
    setBusy(true); setItemNote(item.id, null)
    try {
      const ref = item.needs_you && item.finished !== true ? needRef(item.id) : updateRef(item.id)
      const label = `Needs you · ${cleanLabel(item.title || item.say || item.id, 90)}`
      const quote = cleanLabel([item.title, item.say && item.say !== item.title ? item.say : null].filter(Boolean).join('. '), 600)
      const out = await sendAskMessage({
        quote, refs: [{ ref, label }], question: asked, context: label,
        chosenSession: typeof homeSession?.chosen === 'function' ? homeSession.chosen() : null,
        loadHome, send: sendReply,
      })
      if (!out.ok) {
        setItemNote(item.id, 'That did not send. Try again.')
        console.warn('haxjobs: Ask Hax could not send', out.error)
        return
      }
      if (out.sessionId && typeof homeSession?.choose === 'function') {
        try { homeSession.choose(out.sessionId) } catch { /* the home keeper notes it again */ }
      }
      markSent(item.id)
      setAskingId(null)
      setAskText('')
    } catch (e) {
      setItemNote(item.id, 'That did not send. Try again.')
      console.warn('haxjobs: Ask Hax could not send', e)
    } finally { setBusy(false) }
  }

  const sentLine = (id) => (
    <p className="fy-sent ny-sent" role="status">Sent to Hax. <button className="link" type="button" onClick={() => { onClose?.(); goPlace('hj-hax') }}>Open Hax</button></p>
  )

  const askForm = (item) => (
    <form className="reply ny-ask" onSubmit={(e) => { e.preventDefault(); askHax(item) }}>
      <input value={askText} onChange={(e) => setAskText(e.target.value)}
        placeholder="Ask Hax about this" aria-label={`Ask Hax about ${cleanLabel(item.title || item.id, 60)}`} />
      <button className="btn small primary" type="submit" disabled={!askText.trim() || busy}>Send</button>
    </form>
  )

  const needCardBody = (item) => {
    const answers = (item.answers ?? []).slice().sort((a, b) => Number(b?.primary === true) - Number(a?.primary === true))
    const value = replies[item.id] ?? ''
    const sent = sentToHax.has(item.id)
    const err = itemNotes[item.id]
    return (
      <div className="need-body">
        {item.urgent && item.urgent_why && !(item.when && String(item.urgent_why).includes(item.when)) ? <p className="need-say urgent-text">{item.urgent_why}</p> : null}
        {item.full ? <p className="need-say">{item.full}</p> : item.say && item.say !== (item.title || item.work) ? <p className="need-say">{item.say}</p> : null}
        {item.more ? <p className="need-say">{item.more}</p> : null}
        {item.meanwhile ? <p className="need-say">{item.meanwhile}</p> : null}
        {answers.length ? (
          <div className="need-acts">
            {answers.map((a, i) => (
              <button key={`${item.id}-a-${i}`} type="button" disabled={busy} className={`btn small ${a?.primary ? 'primary' : 'ghost'}`} onClick={() => answer(item, a)}>{a?.label ?? a?.reply ?? 'Send'}</button>
            ))}
          </div>
        ) : null}
        {item.reply_hint ? (
          <form className="reply" onSubmit={(e) => { e.preventDefault(); submitReply(item) }}>
            <input value={value} onChange={(e) => setReplies((prev) => ({ ...prev, [item.id]: e.target.value }))}
              placeholder={item.reply_hint} aria-label={item.reply_hint} />
            <button className="btn small primary" type="submit" disabled={!value.trim() || busy}>Send</button>
          </form>
        ) : null}
        {askingId === item.id ? askForm(item) : null}
        {sent ? sentLine(item.id) : null}
        {err ? <p className="need-say urgent-text" role="alert">{err}</p> : null}
        <div className="need-foot ny-foot">
          {item.needs_you && item.finished !== true ? <button className="link quiet" type="button" onClick={() => putAway(item)}>Put away</button> : <span />}
          <span className="ny-foot-acts">
            <button className="link quiet" type="button" onClick={() => toggleAsk(item)}>Ask Hax</button>
            <button className="link quiet" type="button" onClick={() => followGo(item)}>{goLabel(item.go)} <Icon name="arrow" size={12} /></button>
          </span>
        </div>
      </div>
    )
  }

  const needCard = (item) => {
    const expanded = openId === item.id
    return (
      <div key={item.id} className={`need${expanded ? ' open' : ''}${item.urgent ? ' urgent' : ''}`} {...refAttrs(needRef(item.id), `Needs you · Need: ${cleanLabel(item.title || item.say || item.work || item.id, 90)}`)}>
        <button className="need-line" type="button" aria-expanded={expanded} onClick={() => openItem(item)}>
          <span className={`ny-ic${item.urgent ? ' is-urgent' : ''}`} aria-hidden="true"><Icon name={item.source_icon} size={14} /></span>
          <span className="need-main">
            <span className="need-ask">{item.title || item.say || item.work}</span>
            <span className="need-work">{[item.urgent ? 'Urgent' : null, item.source_word, item.kind_label || KIND_LABEL[item.kind] || 'Waiting'].filter(Boolean).join(' · ')}</span>
          </span>
          {item.when ? <span className={`need-when${item.urgent ? ' urgent-text' : ''}`}>{item.when}</span> : null}
        </button>
        {expanded ? needCardBody(item) : null}
      </div>
    )
  }

  const allRow = (row) => {
    const unread = row.read !== true && row.finished !== true
    const expandedNeed = openId === row.id && row.waiting
    if (expandedNeed) return <div className="ny-open" key={row.id}>{needCard(row)}</div>
    const line = row.title || row.say || row.id
    const status = row.waiting ? (row.put_away === true ? 'Put away' : 'Waits on you') : row.finished ? 'Done' : null
    const ref = row.waiting ? needRef(row.id) : updateRef(row.id)
    const label = `Needs you · ${row.waiting ? 'Need' : 'Update'}: ${cleanLabel(row.title || row.id, 90)}`
    return (
      <div className="ny-entry" key={row.id}>
        <div className="ny-row">
          <button type="button" className="ny-row-main" {...refAttrs(ref, label)}
            onClick={() => {
              if (row.waiting) { openItem(row); return }
              tapNote(row)
            }}>
            <span className={`sdot ${unread ? 'is-new' : 'is-read'}`} aria-hidden="true" />
            <span className="ny-ric" aria-hidden="true"><Icon name={row.source_icon} size={14} /></span>
            <span className="ny-rmain">
              <span className="ny-rtext">{line}</span>
              <span className="ny-rmeta">
                {status ? <span className={`ny-rst ${row.finished ? 'is-done' : row.put_away === true ? 'is-away' : 'is-wait'}`}>{status}</span> : null}
                {status ? ' · ' : null}{row.source_word}
              </span>
            </span>
            <time className="ny-rtime">{row.time}</time>
          </button>
          <button type="button" className="ny-ask-mini" aria-label={`Ask Hax about ${cleanLabel(row.title || row.id, 60)}`} onClick={() => toggleAsk(row)}>Ask Hax</button>
        </div>
        {askingId === row.id ? <div className="ny-ask-inline">{askForm(row)}</div> : null}
        {sentToHax.has(row.id) ? <div className="ny-ask-inline">{sentLine(row.id)}</div> : null}
        {itemNotes[row.id] ? <div className="ny-ask-inline"><p className="need-say urgent-text" role="alert">{itemNotes[row.id]}</p></div> : null}
      </div>
    )
  }

  const needsView = (
    <div className="ny-groups">
      {shape.counts.needs === 0 ? (
        <div className="fy-empty ny-empty">
          <p>Nothing waits on you right now. This is where things will arrive when they need you, and you can answer them right here.</p>
          <button className="btn small ghost" type="button" onClick={() => { onClose?.(); goPlace('hj-hax') }}>Ask Hax</button>
        </div>
      ) : null}
      {GROUPS.map(([id, label]) => {
        const list = board.needsGroups[id] ?? []
        if (!list.length) return null
        return (
          <section key={id} className="ny-group" aria-label={label}>
            <h3 className="ny-group-head">{label}</h3>
            <div className="fy-list">{list.map(needCard)}</div>
          </section>
        )
      })}
      {board.needsPutAway.length ? (
        <div className="ny-putaway">
          <button className="link putaway" type="button" onClick={() => setShowAway((v) => !v)}>
            {showAway ? 'Hide' : 'Show'} {board.needsPutAway.length} put away for now <Icon name="chev" size={12} />
          </button>
          {showAway ? board.needsPutAway.map((need) => (
            <div className="need away" key={need.id} {...refAttrs(needRef(need.id), `Needs you · Put away: ${cleanLabel(need.title || need.work || need.id, 90)}`)}>
              <div className="need-body ny-away-body">
                <div className="need-main"><span className="need-ask">{need.title || need.work}</span><span className="need-work">{[need.source_word, need.kind_label || KIND_LABEL[need.kind] || 'Waiting'].filter(Boolean).join(' · ')}</span></div>
                <div className="need-acts">
                  <button className="btn small ghost" type="button" onClick={() => bringBack(need)}>Bring it back</button>
                  <button className="link quiet" type="button" onClick={() => toggleAsk(need)}>Ask Hax</button>
                </div>
                {askingId === need.id ? askForm(need) : null}
                {sentToHax.has(need.id) ? sentLine(need.id) : null}
                {itemNotes[need.id] ? <p className="need-say urgent-text" role="alert">{itemNotes[need.id]}</p> : null}
              </div>
            </div>
          )) : null}
        </div>
      ) : null}
    </div>
  )

  const filterId = board.filters.some((f) => f.id === filter) ? filter : 'everything'
  const filtered = board.days.map((day) => ({ ...day, rows: day.rows.filter((r) => filterId === 'everything' || r.group === filterId) })).filter((d) => d.rows.length)
  const totalFiltered = filtered.reduce((n, d) => n + d.rows.length, 0)
  const shownDays = []
  let budget = limit
  for (const day of filtered) {
    if (budget <= 0) break
    const rows = day.rows.slice(0, budget)
    if (!rows.length) continue
    shownDays.push({ ...day, rows })
    budget -= rows.length
  }
  const shownCount = shownDays.reduce((n, d) => n + d.rows.length, 0)

  const allView = (
    <div className="ny-all">
      <div className="ny-filters" role="group" aria-label="Show notifications from">
        {board.filters.map((f) => (
          <button key={f.id} type="button" className={`ny-chip${filterId === f.id ? ' on' : ''}`} aria-pressed={filterId === f.id}
            onClick={() => { setFilter(f.id); setLimit(ALL_ROWS_LIMIT) }}>{f.label} <b>{f.count}</b></button>
        ))}
        <button className="link ny-mark" type="button" onClick={markAllRead} disabled={!board.unread}>Mark all read</button>
      </div>
      {!totalFiltered ? <p className="fy-empty">{board.total ? 'Nothing here yet.' : 'No notifications yet. The watch, mail and Hax will post here.'}</p> : null}
      {shownDays.map((day) => (
        <section key={day.key} className="ny-day" aria-label={day.label}>
          <h3 className="ny-day-head">{day.label}</h3>
          <div className="ny-rows">{day.rows.map((row) => allRow(row))}</div>
        </section>
      ))}
      {totalFiltered > shownCount ? <button className="btn small ghost ny-older" type="button" onClick={() => setLimit((n) => n + ALL_ROWS_LIMIT)}>Show older</button> : null}
    </div>
  )

  return (
    <>
      <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }} />
      <aside className="fy-sheet anim" role="dialog" aria-modal="true" aria-label="Needs you">
        <div className="sheet-head">
          <div>
            <h2>Needs you</h2>
          </div>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close Needs you"><Icon name="close" size={14} /></button>
        </div>
        <div className="ny-switch" role="tablist" aria-label="Needs you or All">
          <button role="tab" type="button" aria-selected={view === 'needs'} className={`ny-tab${view === 'needs' ? ' on' : ''}`} onClick={() => switchView('needs')}>
            Needs you <span className="fy-n">{shape.counts.needs}</span>
          </button>
          <button role="tab" type="button" aria-selected={view === 'all'} className={`ny-tab${view === 'all' ? ' on' : ''}`} onClick={() => switchView('all')}>
            All {board.unread ? <span className="fy-n">{board.unread} new</span> : null}
          </button>
        </div>
        <div className="fy-body">
          {note ? <p className="fy-note" role="alert">{note}</p> : null}
          {paper ? (
            <section className="fy-paper" aria-label={paper.title} {...(openId ? refAttrs(needRef(openId), `Needs you · Paper: ${paper.title}`) : {})}>
              <div className="fy-paper-head"><strong>{paper.title}</strong><button type="button" className="iconbtn" aria-label="Close the paper" onClick={() => setPaper(null)}><Icon name="x" size={14} /></button></div>
              <div className="fy-paper-text fold-md"><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '')} /></div>
            </section>
          ) : null}
          {view === 'needs' ? needsView : allView}
        </div>
      </aside>
    </>
  )
}

export const ForYouSheet = NeedsYouSheet
export default NeedsYouSheet
