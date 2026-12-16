// UI-1, 16 December 2026: Needs you is a temporary docked sidebar, not a bell and not a permanent pill. It exists
// only while blocking or owner-only work waits on the person (shapeForyou().needsActive), carries those items with
// their actions in place, and unmounts the moment the last one is cleared. The bell beside it is Notifications, the
// general feed, in Notifications.jsx. The answer and reply helpers are shared with Hax's ask cards.
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Mark } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, getV3, runV3Op, reloadV3, goPlace, openJob, setJobTab, setYouTab, openPerson } from './store.js'
import { shapeForyou, parseQuestionId, isPrefixReply, updateDestination, replyWithContext, goLabel, doneTitleFor, needStillWaiting } from '../foryou.js'
import { answerQuestion, sendReply, loadRole, loadHome } from '../live.js'
import { homeSession } from '../store.js'
import { showUndo } from './undo.js'
import { cleanLabel, needRef, refAttrs, sendAskMessage, trimQuestion } from './ask.js'

const KIND_LABEL = { yes: 'Approve', question: 'Answer', errand: 'Your task', note: 'Note' }
const GROUPS = [['now', 'Now'], ['week', 'This week'], ['later', 'Later']]
const COLLAPSED_KEY = 'haxjobs.needs.collapsed.v1'

const readCollapsed = () => { try { return globalThis.localStorage?.getItem(COLLAPSED_KEY) === 'on' } catch { return false } }
const storeCollapsed = (on) => { try { globalThis.localStorage?.setItem(COLLAPSED_KEY, on ? 'on' : 'off') } catch { /* storage may be off */ } }

/** One action that answers a needs item; shared with Today's ask card so both behave the same way. */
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

/**
 * The temporary Needs you sidebar. Renders nothing when no active need waits; the caller can use
 * `shapeForyou(read).needsActive.length > 0` to know whether it is shown. `focus` is `{ id, nonce }` from the
 * `haxjobs:open-needs` event: it expands the sidebar and opens that need.
 */
export function NeedsSidebar({ focus = null, onCollapsedChange = null } = {}) {
  const state = useV3()
  const shape = useMemo(() => shapeForyou(state.data.foryou), [state.data.foryou])
  const board = shape.board
  const active = shape.needsActive
  const count = active.length
  const urgent = shape.counts.urgent || 0
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [openId, setOpenId] = useState(null)
  const [showAway, setShowAway] = useState(false)
  const [replies, setReplies] = useState({})
  const [askingId, setAskingId] = useState(null)
  const [askText, setAskText] = useState('')
  const [sentToHax, setSentToHax] = useState(() => new Set())
  const [itemNotes, setItemNotes] = useState({})
  const [note, setNote] = useState(null)
  const [paper, setPaper] = useState(null)
  const [busy, setBusy] = useState(false)
  const bodyRef = useRef(null)

  // The last need cleared closes the sidebar for good; a later needs arrival opens it fresh, not collapsed.
  useEffect(() => {
    if (count === 0) { setCollapsed(false); storeCollapsed(false); setOpenId(null); setPaper(null) }
  }, [count])

  // A hub link, a Hax ask card or a track event can ask for a need by id: expand and open it.
  useEffect(() => {
    if (!focus || !focus.nonce) return
    setCollapsed(false)
    if (focus.id && count > 0) {
      setOpenId(focus.id)
      const timer = setTimeout(() => {
        try { bodyRef.current?.querySelector?.(`[data-need-id="${String(focus.id).replace(/"/g, '\\"')}"]`)?.scrollIntoView?.({ block: 'nearest' }) } catch { /* no need to scroll */ }
      }, 30)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [focus, count])

  const setItemNote = (id, text) => setItemNotes((prev) => ({ ...prev, [id]: text || null }))
  const clearSent = (id) => setSentToHax((prev) => { const n = new Set(prev); n.delete(id); return n })
  const markSent = (id) => setSentToHax((prev) => new Set(prev).add(id))

  const collapse = () => { setCollapsed(true); storeCollapsed(true) }
  const expand = () => { setCollapsed(false); storeCollapsed(false) }

  useEffect(() => { try { onCollapsedChange?.(collapsed) } catch { /* the host may be gone */ } }, [collapsed, onCollapsedChange])

  const doOp = async (body) => {
    try { return await runV3Op(body) } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: Needs you op failed', e); return null }
  }

  const toggleAsk = async (item) => {
    setItemNote(item.id, null)
    if (askingId === item.id) { setAskingId(null); return }
    setAskingId(item.id)
    setAskText('')
  }

  const putAway = async (need) => {
    const out = await doOp({ op: 'need_put_away', id: need.id })
    if (out) showUndo({ text: 'Put away for now.', undo: () => doOp({ op: 'need_bring_back', id: need.id }) })
  }
  const bringBack = async (need) => {
    const out = await doOp({ op: 'need_bring_back', id: need.id })
    if (out) showUndo({ text: 'Brought back.', undo: () => doOp({ op: 'need_put_away', id: need.id }) })
  }

  const followGo = (item) => {
    const dest = updateDestination(item)
    if (!dest) return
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

  const openItem = (item) => {
    if (openId === item.id) { setOpenId(null); return }
    setOpenId(item.id)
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
      const ref = needRef(item.id)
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
    <p className="fy-sent ny-sent" role="status">Sent to Hax. <button className="link" type="button" onClick={() => goPlace('hj-hax')}>Open Hax</button></p>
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
          <button className="link quiet" type="button" onClick={() => putAway(item)}>Put away</button>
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
      <div key={item.id} data-need-id={item.id} className={`need${expanded ? ' open' : ''}${item.urgent ? ' urgent' : ''}`} {...refAttrs(needRef(item.id), `Needs you · Need: ${cleanLabel(item.title || item.say || item.work || item.id, 90)}`)}>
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

  if (count === 0) return null

  if (collapsed) {
    return (
      <aside className="needs-strip" aria-label="Needs you">
        <button type="button" className="needs-strip-btn" onClick={expand}
          aria-label={`Show Needs you: ${count} ${count === 1 ? 'thing needs' : 'things need'} you${urgent ? `, ${urgent} urgent` : ''}`}>
          <span className="needs-strip-mark" aria-hidden="true"><Mark size={18} /></span>
          <span className="needs-strip-n">{count}</span>
          <span className="needs-strip-word">Needs you</span>
        </button>
      </aside>
    )
  }

  return (
    <aside className="needs-side" role="complementary" aria-label="Needs you">
      <div className="needs-side-head">
        <div className="needs-side-title">
          <span className="needs-side-mark" aria-hidden="true"><Mark size={20} /></span>
          <div>
            <h2>Needs you <span className="needs-side-n">{count}</span></h2>
            <p>{urgent ? `${urgent} urgent. ` : ''}Clear these and this closes.</p>
          </div>
        </div>
        <button className="iconbtn" type="button" onClick={collapse} aria-label="Collapse Needs you" title="Collapse"><Icon name="chevR" size={15} /></button>
      </div>
      <div className="needs-side-body fy-body" ref={bodyRef}>
        {note ? <p className="fy-note" role="alert">{note}</p> : null}
        {paper ? (
          <section className="fy-paper" aria-label={paper.title}>
            <div className="fy-paper-head"><strong>{paper.title}</strong><button type="button" className="iconbtn" aria-label="Close the paper" onClick={() => setPaper(null)}><Icon name="close" size={14} /></button></div>
            <div className="fy-paper-text fold-md"><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '')} /></div>
          </section>
        ) : null}
        <div className="ny-groups">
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
      </div>
    </aside>
  )
}

/** The old name, kept for imports not yet moved to NeedsSidebar. */
export const NeedsYouSheet = NeedsSidebar
export default NeedsSidebar
