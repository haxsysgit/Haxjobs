// Plan 047 S3: Needs you is the person's queue, opened by the button beside the Notifications bell on every page. It
// stays shut until opened and lies over the page: what waits for a yes first, then Now, This week and Later. The bell
// is Notifications, the general feed, in Notifications.jsx. The answer and reply helpers are shared with Hax's ask cards.
import { Who, whoRow } from '../Bot.jsx'
import { whoHas } from '../agent-chats.js'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { plainWords } from './plain.js'
import { Icon, Mark } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, getV3, runV3Op, reloadV3, goPlace, openJob, setJobTab, setYouTab, openPerson } from './store.js'
import { parseQuestionId, isPrefixReply, updateDestination, replyWithContext, goLabel, doneTitleFor, needStillWaiting } from '../foryou.js'
import { answerQuestion, sendReply, loadRole, loadHome } from '../live.js'
import { homeSession } from '../store.js'
import { showUndo } from './undo.js'
import { askAbout, sideChat } from './side.js'
import { cleanLabel, needRef, refAttrs, sendAskMessage, trimQuestion } from './ask.js'
import { needActions, needWords } from './need-actions.js'
import { approvalView } from './ApprovalCard.jsx'
import { composeView, isCompose } from './compose.js'
import { focusApproval } from './approval-focus.js'
import CSS_NEEDS from './needs.css'
import { needsWaitingCount, waitingLeads } from '../places.js'
import { queueSummary } from './needs-cards.js'
import { GoneSendCard } from './SendCards.jsx'
import { RecruiterLeads } from './LeadCards.jsx'

const KIND_LABEL = { yes: 'Approve', question: 'Answer', errand: 'Your task', note: 'Note' }
const GROUPS = [['now', 'Now'], ['week', 'This week'], ['later', 'Later']]

// Plan 047 S3 (walkthrough, 21 December): the second line says why the card matters or what it is about, once,
// instead of the same "Urgent · Jobs · Your task" on every card. The urgent colour and the date already say urgent.
export function needWhy(item = {}) {
  const words = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
  const title = words(item.title || item.work)
  if (words(item.stale)) return `Out of date: ${words(item.stale)}`
  const when = words(item.when)
  for (const v of [item.urgent_why, item.say, item.work]) {
    const w = words(v)
    if (w && w !== title && !(when && w === when) && !/^overdue \d+ days?$/i.test(w)) return plainWords(w)
  }
  return [words(item.source_word), words(item.kind_label) || KIND_LABEL[item.kind] || ''].filter(Boolean).join(', ')
}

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
  if (!(await needBeside(need, raw))) await sendReply(replyWithContext(need, raw), homeSession.chosen())
  await reloadV3(['foryou', 'today'])
  return { ok: true, sent: true }
}

/** One thing that needs the person, as Ask Hax sends it: what it says and which one it is. */
function needAsked(need) {
  const label = `Needs you · ${cleanLabel(need.title || need.say || need.id, 90)}`
  return { quote: cleanLabel([need.title, need.say && need.say !== need.title ? need.say : null].filter(Boolean).join('. ') || label, 600), refs: [{ ref: needRef(need.id), label }], context: label }
}
/** Plan 047 S4: on a page Hax answers beside it. False in Hax's own chat, where the answer comes in the chat itself. */
async function needBeside(need, question) {
  if (!sideChat.get().page) return false
  await askAbout({ ...needAsked(need), question })
  return true
}

export async function replyForYouNeed(need, text) {
  const clean = String(text ?? '').trim()
  if (!clean) return { ok: false }
  if (String(need.id).startsWith('question:')) {
    const q = parseQuestionId(need.id)
    if (!q) return { ok: false }
    await answerQuestion({ ...q, text: clean })
  } else {
    if (!(await needBeside(need, clean))) await sendReply(clean, homeSession.chosen())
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

/** Anything that opens over a page and must not count as a press outside it. */
const ON_TOP = '[role="dialog"], [role="alertdialog"], .scrim, .hjs-scrim, .v3-snack, .ny-button'

/** While `close` is given, a press outside `box`, or Escape, calls it. */
export function useClickAway(box, close) {
  const closeRef = useRef(close)
  closeRef.current = close
  const on = Boolean(close)
  useEffect(() => {
    if (!on) return undefined
    const press = (event) => { if (!box.current?.contains(event.target) && !event.target?.closest?.(ON_TOP)) closeRef.current?.() }
    const key = (event) => { if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('.scrim, .hjs-scrim')) closeRef.current?.() }
    document.addEventListener('pointerdown', press, true)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', press, true); document.removeEventListener('keydown', key) }
  }, [on, box])
}

/** The queue's open state, so the button can show it. */
let queueOpen = false
const watchers = new Set()
const setQueueOpen = (open) => { queueOpen = open; for (const w of watchers) w(open) }
function useQueueOpen() {
  const [open, setOpen] = useState(queueOpen)
  useEffect(() => { watchers.add(setOpen); setOpen(queueOpen); return () => { watchers.delete(setOpen) } }, [])
  return open
}

/** Plan 059: a pending approval is a link to the one inline card in the conversation, never a second decision surface. */
function ReviewApproval({ request, onOpen }) {
  const compose = isCompose(request)
  const view = compose ? composeView(request) : approvalView(request)
  const why = compose ? [view.subject, view.who].filter(Boolean).join(' · ') || view.why : view.sub
  const tag = compose ? 'Draft' : view.tag
  return (
    <div className="ny-card hot">
      <div className="ny-card-line">
        <span className={`ny-card-ic ${compose ? 'blue' : 'amber'}`} aria-hidden="true"><Icon name={compose ? 'mail' : 'lock'} size={14} /></span>
        <div className="ny-card-main">
          <span className="ny-card-ask">{view.title}</span>
          {why ? <span className="ny-card-why">{why}</span> : null}
        </div>
        <span className="ny-card-when amber">{tag}</span>
      </div>
      <div className="ny-card-body"><div className="ny-card-acts"><button type="button" className="btn small primary" onClick={onOpen}>Review in Hax</button></div></div>
    </div>
  )
}

/** Needs you, beside the Notifications bell on every page. */
export function NeedsButton() {
  const state = useV3()
  const open = useQueueOpen()
  const { count, urgent } = needsWaitingCount(state.data)
  const press = () => {
    // The one warning before a card runs out is a computer notification; a press is the moment to ask for it.
    const timed = (state.data.approvals?.pending ?? []).some((r) => r.type === 'submit' || r.type === 'declaration')
    if (timed && globalThis.Notification?.permission === 'default') globalThis.Notification.requestPermission?.()
    globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs', { detail: { toggle: true } }))
  }
  return (
    <button type="button" className={`ny-button${open ? ' on' : ''}`} onClick={press} aria-expanded={open}
      aria-label={`Needs you: ${count} ${count === 1 ? 'thing' : 'things'}${urgent ? `, ${urgent} urgent` : ''}`}>
      <style>{CSS_NEEDS}</style>
      <Icon name="you" size={15} /><span className="hax-header-label">Needs you</span>{count ? <b>{count}</b> : null}
    </button>
  )
}

/** The last request to open that was answered, so a page drawn again does not open Needs you a second time. */
let answered = 0

/**
 * The Needs you panel. `focus` is `{ id, nonce, toggle }` from the `haxjobs:open-needs` event. It draws nothing until
 * the person opens it; it then lies over the page and closes on a press outside it. `embedded` draws only the cards,
 * for a page whose own column holds them: the first few, with the rest one press away.
 */
export function NeedsSidebar({ focus = null, embedded = false } = {}) {
  const state = useV3()
  const approvals = state.data.approvals?.pending ?? []
  const approvalCount = approvals.length
  // Plan 042 S5: live owner approvals plus the truth-filtered owner decisions from the For you read. Hax working items
  // and settled items are not here; they live in updates or are hidden.
  const truthNeeds = Array.isArray(state.data.foryou?.truth?.needs) ? state.data.foryou.truth.needs : []
  const sourceRows = state.data.foryou?.sources && typeof state.data.foryou.sources === 'object' ? state.data.foryou.sources : {}
  const withWords = (need) => ({
    ...need,
    source_icon: need.source_icon ?? sourceRows[need.source]?.icon ?? 'bell',
    source_word: need.source_word ?? sourceRows[need.source]?.word ?? need.source ?? 'The search',
  })
  const active = truthNeeds.map(withWords)
  const awayNeeds = (Array.isArray(state.data.foryou?.needs) ? state.data.foryou.needs : []).filter((n) => n.put_away === true).map(withWords)
  // Plan 042 S5: older mail replies stay out of the list; the owner can open them here to review and decide later.
  const staleReplies = (Array.isArray(state.data.foryou?.truth?.hidden) ? state.data.foryou.truth.hidden : []).filter((h) => h && h.why === 'stale reply' && h.item).map((h) => withWords(h.item))
  // Plan 047: cards the records already settled, set aside by the one rule for Needs you, with why.
  const over = (Array.isArray(state.data.foryou?.truth?.hidden) ? state.data.foryou.truth.hidden : []).filter((h) => h && h.why === 'no longer applies' && h.item).map((h) => withWords(h.item))
  const board = { needsGroups: { now: active.filter((n) => n.group === 'now'), week: active.filter((n) => n.group === 'week'), later: active.filter((n) => n.group === 'later') }, needsPutAway: awayNeeds }
  const sends = Array.isArray(state.data.approvals?.sends) ? state.data.approvals.sends : []
  const { count } = needsWaitingCount(state.data)
  const waitingYes = approvalCount + sends.filter((c) => c.state === 'ran_out' || c.state === 'yes_ran_out').length
  const [open, setOpen] = useState(false)
  const sideRef = useRef(null)
  useClickAway(sideRef, open && !embedded ? () => setOpen(false) : null)
  const [openId, setOpenId] = useState(null)
  const [showAll, setShowAll] = useState(false)
  const [showAway, setShowAway] = useState(false)
  const [showStale, setShowStale] = useState(false)
  const [showOver, setShowOver] = useState(false)
  const [replies, setReplies] = useState({})
  const [askingId, setAskingId] = useState(null)
  const [moreId, setMoreId] = useState(null)
  const [askText, setAskText] = useState('')
  const [sentToHax, setSentToHax] = useState(() => new Set())
  const [itemNotes, setItemNotes] = useState({})
  const [note, setNote] = useState(null)
  const [paper, setPaper] = useState(null)
  const [busy, setBusy] = useState(false)
  const bodyRef = useRef(null)

  useEffect(() => { if (embedded) return undefined; setQueueOpen(open); return () => setQueueOpen(false) }, [open, embedded])

  // A hub link, a Hax ask card or a track event can ask for a need by id: expand and open it.
  useEffect(() => {
    if (!focus?.nonce || focus.nonce === answered) return
    answered = focus.nonce
    if (focus.toggle) { setOpen((was) => !was); return undefined }
    setOpen(true)
    if (focus.id) {
      setOpenId(focus.id)
      const timer = setTimeout(() => {
        try { bodyRef.current?.querySelector?.(`[data-need-id="${String(focus.id).replace(/"/g, '\\"')}"]`)?.scrollIntoView?.({ block: 'nearest' }) } catch { /* no need to scroll */ }
      }, 30)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [focus])

  const setItemNote = (id, text) => setItemNotes((prev) => ({ ...prev, [id]: text || null }))
  const clearSent = (id) => setSentToHax((prev) => { const n = new Set(prev); n.delete(id); return n })
  const markSent = (id) => setSentToHax((prev) => new Set(prev).add(id))

  const doOp = async (body) => {
    try { return await runV3Op(body) } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: Needs you op failed', e); return null }
  }

  const toggleAsk = async (item) => {
    setItemNote(item.id, null)
    if (askingId === item.id) { setAskingId(null); return }
    setAskingId(item.id)
    setAskText('')
  }

  const reloadNeeds = async () => { await reloadV3(['foryou', 'today', 'hub']) }
  const putAway = async (need) => {
    const out = await doOp({ op: 'need_put_away', id: need.id })
    if (out) { await reloadNeeds(); showUndo({ text: 'Put away for now.', undo: async () => { await doOp({ op: 'need_bring_back', id: need.id }); await reloadNeeds() } }) }
  }
  const bringBack = async (need) => {
    const out = await doOp({ op: 'need_bring_back', id: need.id })
    if (out) { await reloadNeeds(); showUndo({ text: 'Brought back.', undo: async () => { await doOp({ op: 'need_put_away', id: need.id }); await reloadNeeds() } }) }
  }
  const answerOffer = async (need, answer) => {
    const out = await doOp({ op: 'offer_answer', app_id: need.app_id, answer })
    if (out) { await reloadNeeds(); setNote(answer === 'accepted' ? 'Noted that you accepted the offer. Nothing was sent to the employer.' : 'Noted that you turned the offer down. Nothing was sent to the employer.') }
  }
  const snooze = async (need, hours = 24) => {
    const out = await doOp({ op: 'need_snooze', id: need.id, hours })
    const until = hours >= 168 ? 'next week' : 'tomorrow'
    if (out) { await reloadNeeds(); showUndo({ text: `Back ${until}.`, undo: async () => { await doOp({ op: 'need_unsnooze', id: need.id }); await reloadNeeds() } }) }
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
      if (await needBeside(item, asked)) { markSent(item.id); setAskingId(null); setAskText(''); return }
      const { quote, refs, context } = needAsked(item)
      const out = await sendAskMessage({
        quote, refs, question: asked, context,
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
    sideChat.get().page ? <p className="fy-sent ny-sent" role="status">Hax has this, beside the page.</p> : <p className="fy-sent ny-sent" role="status">Sent to Hax. <button className="link" type="button" onClick={() => goPlace('hj-hax')}>Open Hax</button></p>
  )

  const askForm = (item) => (
    <form className="reply ny-ask" onSubmit={(e) => { e.preventDefault(); askHax(item) }}>
      <input value={askText} onChange={(e) => setAskText(e.target.value)}
        placeholder="Tell Hax what you want" autoFocus aria-label={`Ask Hax about ${cleanLabel(item.title || item.id, 60)}`} />
      <button className="btn small primary" type="submit" disabled={!askText.trim() || busy}>Send</button>
    </form>
  )

  // Plan 047 (owner, 22 December): one line on why, at most two answers, a way to say something else, and the rest
  // behind More. Hax's own words and answers lead when it has worded the card.
  const needCardBody = (item) => {
    const { main, more, offer } = needActions(item)
    const { say } = needWords(item)
    const value = replies[item.id] ?? ''
    const sent = sentToHax.has(item.id)
    const err = itemNotes[item.id]
    const open = moreId === item.id
    const row = (label, onClick) => <button key={label} className="ny-more-row" type="button" disabled={busy} onClick={() => { setMoreId(null); onClick() }}>{label}</button>
    return (
      <div className="need-body">
        {say ? <p className="need-say">{plainWords(say)}</p> : null}
        {!item.framed && item.more ? <p className="need-say">{plainWords(item.more)}</p> : null}
        {!item.framed && item.meanwhile ? <p className="need-say">{plainWords(item.meanwhile)}</p> : null}
        {sent ? sentLine(item.id) : main.length ? (
          <div className="need-acts">
            {main.map((a, i) => (
              <button key={`${item.id}-a-${i}`} type="button" disabled={busy} className={`btn small ${i === 0 ? 'primary' : 'ghost'}`} onClick={() => answer(item, a)}>{a?.label ?? a?.reply ?? 'Send'}</button>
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
        {err ? <p className="need-say urgent-text" role="alert">{err}</p> : null}
        <div className="need-foot ny-foot">
          {askingId === item.id ? <span /> : <button className="link quiet" type="button" onClick={() => toggleAsk(item)}>Say something else</button>}
          <button className="link quiet" type="button" aria-expanded={open} onClick={() => setMoreId(open ? null : item.id)}>More <Icon name="chev" size={12} className={open ? 'is-up' : ''} /></button>
        </div>
        {open ? (
          <div className="ny-more" role="group" aria-label="More for this card">
            {row(goLabel(item.go), () => followGo(item))}
            {more.map((a) => row(a.menu, () => answer(item, a)))}
            {offer ? row('Note that I accepted the offer', () => answerOffer(item, 'accepted')) : null}
            {offer ? row('Note that I turned the offer down', () => answerOffer(item, 'declined')) : null}
            {row('Remind me tomorrow', () => snooze(item, 24))}
            {row('Remind me next week', () => snooze(item, 168))}
            {row('Put it away until I bring it back', () => putAway(item))}
          </div>
        ) : null}
      </div>
    )
  }

  const needCard = (item) => {
    const expanded = openId === item.id, has = whoHas(getV3().data, item.app_id)
    return (
      <div key={item.id} {...whoRow(has)} data-need-id={item.id} className={`need${expanded ? ' open' : ''}${item.urgent ? ' urgent' : ''}`} {...refAttrs(needRef(item.id), `Needs you · Need: ${cleanLabel(item.title || item.say || item.work || item.id, 90)}`)}>
        <button className="need-line" type="button" aria-expanded={expanded} onClick={() => openItem(item)}>
          <span className={`ny-ic${item.urgent ? ' is-urgent' : ''}`} aria-hidden="true">{has ? <Who agent={has} /> : <Icon name={item.source_icon} size={14} />}</span>
          <span className="need-main">
            <span className="need-ask">{plainWords(needWords(item).title)}</span>
            <span className="need-work">{needWhy(item)}</span>
          </span>
          {item.when ? <span className={`need-when${item.urgent ? ' urgent-text' : ''}`}>{item.when}</span> : null}
        </button>
        {expanded ? needCardBody(item) : null}
      </div>
    )
  }

  const leadsReading = state.data.leads == null && !state.errors?.leads
  const nothing = !approvalCount && !active.length && !sends.length && !waitingLeads(state.data).length && !leadsReading && !state.errors?.leads
  if (embedded ? nothing : !open) return null

  const sendItem = (card) => ({ id: `send:${card.request_id}`, title: `${card.employer || 'This employer'}: ${card.role || card.app_id}` })
  const sayForm = (card) => {
    const item = sendItem(card)
    return <>{askingId === item.id ? askForm(item) : null}{sentToHax.has(item.id) ? sentLine(item.id) : null}{itemNotes[item.id] ? <p className="need-say urgent-text" role="alert">{itemNotes[item.id]}</p> : null}</>
  }

  // In a page's column the most pressing few show, and the one asked for by id.
  const first = new Set([...board.needsGroups.now, ...board.needsGroups.week, ...board.needsGroups.later].slice(0, 3).map((n) => n.id).concat(openId ?? []))
  const cards = (
    <div className={embedded ? 'tm-needs fy-body' : 'needs-side-body fy-body'} ref={bodyRef}>
      <style>{CSS_NEEDS}</style>
      {note ? <p className="fy-note" role="alert">{note}</p> : null}
      {approvalCount || sends.length ? (
        <section className="ny-group ny-approvals" aria-label="Waiting for your yes">
          <h3 className="ny-group-head">Waiting for your yes</h3>
          <div className="ny-approval-list">
            {approvals.map((req) => <ReviewApproval key={req.id} request={req} onOpen={() => { if (!embedded) setOpen(false); focusApproval(req.id) }} />)}
            {sends.map((card) => <GoneSendCard key={card.request_id} card={card} onSay={(c) => toggleAsk(sendItem(c))} sayForm={sayForm} />)}
          </div>
        </section>
      ) : null}
      {nothing ? <div className="ny-nothing"><h3>Nothing needs you</h3><p>Anything that needs you will show here.</p></div> : null}
      {paper ? (
        <section className="fy-paper" aria-label={paper.title}>
          <div className="fy-paper-head"><strong>{paper.title}</strong><button type="button" className="iconbtn" aria-label="Close the paper" onClick={() => setPaper(null)}><Icon name="close" size={14} /></button></div>
          <div className="fy-paper-text fold-md"><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '')} /></div>
        </section>
      ) : null}
      <div className="ny-groups">
        {GROUPS.map(([id, label]) => {
          const list = embedded && !showAll ? (board.needsGroups[id] ?? []).filter((n) => first.has(n.id)) : board.needsGroups[id] ?? []
          if (!list.length) return null
          return (
            <section key={id} className="ny-group" aria-label={label}>
              <h3 className="ny-group-head">{label}</h3>
              <div className="fy-list">{list.map(needCard)}</div>
            </section>
          )
        })}
        {embedded && !showAll && active.length > first.size ? <button className="link" type="button" onClick={() => setShowAll(true)}>Show all {active.length}</button> : null}
        <RecruiterLeads />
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
        {over.length ? (
          <div className="ny-putaway">
            <button className="link putaway" type="button" aria-expanded={showOver} onClick={() => setShowOver((v) => !v)}>
              {showOver ? 'Hide' : 'Show'} {over.length} that no longer appl{over.length === 1 ? 'ies' : 'y'} <Icon name="chev" size={12} />
            </button>
            {showOver ? (
              <div className="fy-list">
                {over.map((need) => (
                  <div key={need.id} className="ny-away">
                    <div className="need-body ny-away-body">
                      <div className="need-main"><span className="need-ask">{plainWords(need.title || need.work)}</span><span className="need-work">{need.aside}</span></div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        {staleReplies.length ? (
          <div className="ny-putaway">
            <button className="link putaway" type="button" onClick={() => setShowStale((v) => !v)}>
              {showStale ? 'Hide' : 'Show'} {staleReplies.length} older repl{staleReplies.length === 1 ? 'y' : 'ies'} set aside <Icon name="chev" size={12} />
            </button>
            {showStale ? (
              <div className="fy-list">
                {staleReplies.map((need) => (
                  <div key={need.id} className="ny-away">
                    <div className="need-body ny-away-body">
                      <div className="need-main"><span className="need-ask">{need.title || need.work}</span><span className="need-work">{need.when ? `From ${need.when}` : 'Older reply'}</span></div>
                      <p className="need-say">Kept out of your list because it is more than two weeks old. Open the job or ask Hax if you want to act on it.</p>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  )
  if (embedded) return cards

  // The page behind is dimmed under the top bar, so the button that opened the queue stays in reach.
  const fromPageEdge = (el) => { if (el) el.style.left = `${el.closest('.hj3')?.getBoundingClientRect().left ?? 0}px` }
  return (
    <>
    <div className="needs-dim" ref={fromPageEdge} aria-hidden="true" />
    <aside className="needs-side" ref={sideRef} role="complementary" aria-label="Needs you">
      <div className="needs-side-head">
        <div className="needs-side-title">
          <span className="needs-side-mark" aria-hidden="true"><Mark size={20} /></span>
          <div>
            <h2>Needs you</h2>
            {count ? <p>{queueSummary(count, waitingYes)}</p> : null}
          </div>
        </div>
        <button className="iconbtn" type="button" onClick={() => setOpen(false)} aria-label="Close Needs you" title="Close"><Icon name="close" size={15} /></button>
      </div>
      {cards}
    </aside>
    </>
  )
}

/** What the person is told after pressing a button on a card that was approved or declined from the queue. */
export function decidedWords(req, decision, out) {
  if (decision !== 'allow') return 'Declined. Hax was told you said no.'
  if (req?.payload?.setting) return 'Changed.'
  if (out && out.told === false) return 'Yes recorded, but Hax could not be told. Ask it in the chat to carry on.'
  return out?.told ? 'Yes recorded. Hax has been told.' : 'Approved. A one-time approval was issued for this action.'
}

/** The old name, kept for imports not yet moved to NeedsSidebar. */
export const NeedsYouSheet = NeedsSidebar
export default NeedsSidebar
