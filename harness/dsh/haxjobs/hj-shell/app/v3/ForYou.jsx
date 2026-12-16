// Plan 033 S2: For you, the sheet over the window. Needs you and Updates from the `foryou` read; every action is a
// checked hj operation, each with its reverse behind one Undo window. Answers go through the same routes as the app's
// chat (a question through the user-questions route, a reply to the chat, an operation as the owner).
import React, { useEffect, useMemo, useState } from 'react'
import { Icon } from './icons.jsx'
import { Markdown } from '../markdown.jsx'
import { useV3, runV3Op, reloadV3, goPlace, openJob, setJobTab, setYouTab } from './store.js'
import { shapeForyou, parseQuestionId, isPrefixReply, goPath, loadFolds, saveFolds, updateDestination, replyWithContext } from '../foryou.js'
import { answerQuestion, sendReply, loadRole } from '../live.js'
import { homeSession } from '../store.js'
import { showUndo } from './undo.js'
import { cleanLabel, needRef, refAttrs, updateRef } from './ask.js'

const KIND_LABEL = { yes: 'Approve', question: 'Answer', errand: 'Your task' }
const PLACE_KEY = { search: 'hj-hax', jobs: 'hj-jobs', job: 'hj-job', people: 'hj-people', you: 'hj-you', work: 'hj-desk', team: 'hj-team' }

/** One action that answers a For you need; shared with Today's ask card so both behave the same way. */
export async function answerForYouNeed(need, answer, { setReply, openPaper } = {}) {
  if (!need || !answer) return { ok: false }
  if (answer.open) {
    if (!need.app_id || typeof openPaper !== 'function') return { ok: false }
    try {
      const role = await loadRole(need.app_id)
      const found = (role?.papers ?? []).find((p) => p?.name === answer.open)
      if (found) openPaper({ title: found.label || found.name, text: found.text || '' })
      return { ok: Boolean(found) }
    } catch { return { ok: false } }
  }
  const spec = answer.op
  if (spec && typeof spec === 'object' && typeof spec.name === 'string') {
    const { name, ...rest } = spec
    await runV3Op({ op: name, ...rest })
    // A track answer changes the track tree too, not only For you; reload it so Track team and You are current.
    if (String(name).startsWith('track_')) await reloadV3(['tracks', 'foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    else await reloadV3(['today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    return { ok: true }
  }
  if (typeof spec === 'string' && spec) {
    await runV3Op({ op: spec, ...(need.app_id ? { app_id: need.app_id } : {}) })
    await reloadV3(['today', 'jobsNew', 'jobs', 'wayin', 'watch'])
    return { ok: true }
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

export function ForYouSheet({ onClose }) {
  const state = useV3()
  const shape = useMemo(() => shapeForyou(state.data.foryou), [state.data.foryou])
  const [openId, setOpenId] = useState(null)
  const [folds, setFolds] = useState(() => loadFolds())
  const [showAway, setShowAway] = useState(false)
  const [replies, setReplies] = useState({})
  const [note, setNote] = useState(null)
  const [sent, setSent] = useState(null)
  const [paper, setPaper] = useState(null)
  const [busy, setBusy] = useState(false)

  const doOp = async (body) => {
    try { await runV3Op(body); return { ok: true } } catch (e) { setNote('That did not finish. Try again when you can.'); console.warn('haxjobs: op failed', e); return { ok: false } }
  }
  const putAway = async (need) => {
    const out = await doOp({ op: 'need_put_away', id: need.id })
    if (out.ok) showUndo({ text: 'Put away for now.', undo: () => doOp({ op: 'need_bring_back', id: need.id }) })
  }
  const bringBack = async (need) => {
    const out = await doOp({ op: 'need_bring_back', id: need.id })
    if (out.ok) showUndo({ text: 'Brought back.', undo: () => doOp({ op: 'need_put_away', id: need.id }) })
  }
  const dismiss = async (update) => {
    const out = await doOp({ op: 'update_dismiss', id: update.id })
    if (out.ok) showUndo({ text: 'Update dismissed.', undo: () => doOp({ op: 'update_restore', id: update.id }) })
  }
  const clearAll = async () => {
    const out = await doOp({ op: 'updates_clear' })
    if (out.ok) showUndo({ text: 'Updates cleared.', undo: () => doOp({ op: 'updates_restore' }) })
  }
  const toggleFold = (key) => setFolds((prev) => {
    const next = { ...prev, [key]: !prev[key] }
    return saveFolds(undefined, next)
  })
  const followUpdate = (update) => {
    const dest = updateDestination(update)
    if (!dest) return
    onClose?.()
    if (dest.type === 'job') { openJob(dest.appId); return }
    if (dest.tab) {
      const tab = dest.tab === 'new' || dest.tab === 'worth' ? 'decide' : dest.tab
      if (['decide', 'ready', 'sent', 'back', 'later', 'aside'].includes(tab)) setJobTab(tab)
    }
    if (dest.key === 'hj-you') setYouTab('model')
    goPlace(dest.key)
  }
  const readUpdate = async (update) => {
    // Reading an update marks it read with Undo, then follows its job link when it has one.
    if (update.read === true) { followUpdate(update); return }
    const out = await doOp({ op: 'update_read', id: update.id })
    if (out.ok) {
      showUndo({ text: 'Marked read.', undo: () => doOp({ op: 'update_unread', id: update.id }) })
      followUpdate(update)
    }
  }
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

  const answer = async (need, a) => {
    setNote(null); setSent(null); setBusy(true)
    try {
      const out = await answerForYouNeed(need, a, {
        setReply: (id, text) => setReplies((prev) => ({ ...prev, [id]: text })),
        openPaper: (p) => { setOpenId(need.id); setPaper(p) },
      })
      if (!out.ok) setNote(out.typed ? (need.reply_hint || 'Finish the sentence and send it.') : 'That did not finish. Try again when you can.')
      else if (out.sent) setSent('Sent to Hax. Its answer is in your conversation.')
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not answer For you', e)
    } finally { setBusy(false) }
  }
  const submitReply = async (need) => {
    const text = String(replies[need.id] ?? '').trim()
    if (!text) return
    setNote(null); setBusy(true)
    try {
      const out = await replyForYouNeed(need, text)
      if (out.ok) { setReplies((prev) => ({ ...prev, [need.id]: '' })); setSent('Sent to Hax. Its answer is in your conversation.') }
      else setNote('That did not finish. Try again when you can.')
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not send the reply', e)
    } finally { setBusy(false) }
  }

  const open = (need) => setOpenId((id) => (id === need.id ? null : need.id))
  const urgent = shape.urgent

  const needCard = (need) => {
    const expanded = openId === need.id
    const value = replies[need.id] ?? ''
    const answers = need.answers ?? []
    const path = goPath(need.go)
    const go = path && need.go?.place
    return (
      <div key={need.id} className={`need${expanded ? ' open' : ''}${need.urgent ? ' urgent' : ''}`} {...refAttrs(needRef(need.id), `For you · Need: ${cleanLabel(need.title || need.say || need.work || need.id, 90)}`)}>
        <button className="need-line" type="button" aria-expanded={expanded} onClick={() => open(need)}>
          <span className={`sdot is-${need.urgent ? 'urgent' : 'wait'}`} aria-hidden="true" />
          <span className="need-main">
            <span className="need-ask">{need.title || need.say || need.work}</span>
            <span className="need-work">{[need.kind_label || KIND_LABEL[need.kind] || 'Waiting', need.work && need.work !== need.title ? need.work : null].filter(Boolean).join(' · ')}</span>
          </span>
          {need.when ? <span className={`need-when${need.urgent ? ' urgent-text' : ''}`}>{need.when}</span> : null}
        </button>
        {expanded ? (
          <div className="need-body">
            {need.urgent && need.urgent_why && need.urgent_why !== need.when ? <p className="need-say urgent-text">{need.urgent_why}</p> : null}
            {need.full ? <p className="need-say">{need.full}</p> : need.say && need.say !== (need.title || need.work) ? <p className="need-say">{need.say}</p> : null}
            {need.more ? <p className="need-say">{need.more}</p> : null}
            {need.meanwhile ? <p className="need-say">{need.meanwhile}</p> : null}
            {answers.length || go ? (
              <div className="need-acts">
                {answers.map((a, i) => (
                  <button key={`${need.id}-a-${i}`} type="button" disabled={busy} className={`btn small ${a?.primary ? 'primary' : 'ghost'}`} onClick={() => answer(need, a)}>{a?.label ?? a?.reply ?? 'Send'}</button>
                ))}
                {go ? <button type="button" className="btn small quiet" onClick={() => { onClose?.(); if (need.go.place === 'job' && need.go.app_id) openJob(need.go.app_id); else goPlace(PLACE_KEY[need.go.place] || 'hj-jobs') }}>{need.go.place === 'job' ? 'Open the job' : 'Open'} <Icon name="arrow" size={12} /></button> : null}
              </div>
            ) : null}
            {need.reply_hint ? (
              <form className="reply" onSubmit={(e) => { e.preventDefault(); submitReply(need) }}>
                <input value={value} onChange={(e) => setReplies((prev) => ({ ...prev, [need.id]: e.target.value }))}
                  placeholder={need.reply_hint} aria-label={need.reply_hint} />
                <button className="btn small primary" type="submit" disabled={!value.trim() || busy}>Send</button>
              </form>
            ) : null}
            <div className="need-foot">
              <button className="link quiet" type="button" onClick={() => putAway(need)}>Put away for now</button>
              <button className="link quiet" type="button" onClick={() => { onClose?.(); goPlace('hj-desk') }}>See the work <Icon name="arrow" size={12} /></button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  return (
    <>
      <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }} />
      <aside className="fy-sheet anim" role="dialog" aria-modal="true" aria-label="For you">
        <div className="sheet-head">
          <div>
            <h2>For you</h2>
          </div>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close For you"><Icon name="close" size={14} /></button>
        </div>
        <div className="fy-body">
          {note ? <p className="fy-note" role="alert">{note}</p> : null}
          {sent && !note ? <p className="fy-sent" role="status">{sent}</p> : null}
          {paper ? (
            <section className="fy-paper" aria-label={paper.title} {...(openId ? refAttrs(needRef(openId), `For you · Paper: ${paper.title}`) : {})}>
              <div className="fy-paper-head"><strong>{paper.title}</strong><button type="button" className="iconbtn" aria-label="Close the paper" onClick={() => setPaper(null)}><Icon name="x" size={14} /></button></div>
              <div className="fy-paper-text fold-md"><Markdown text={String(paper.text || '').replace(/<!--[\s\S]*?-->/g, '')} /></div>
            </section>
          ) : null}
          <div className="fy-sec-head">
            <button className="fy-fold" type="button" aria-expanded={folds.needs} onClick={() => toggleFold('needs')}>
              <span className={`fy-chev${folds.needs ? ' is-open' : ''}`}><Icon name="chev" size={14} /></span>
              <span>Needs you</span><span className="fy-n">{shape.needsActive.length}</span>
              {shape.urgent ? <span className="fy-urgent">{shape.urgent} urgent</span> : null}
            </button>
          </div>
          {folds.needs ? (
            <div className="fy-list">
              {shape.needsActive.length ? shape.needsActive.map(needCard) : <p className="fy-empty">Nothing needs you. Hax will say when something does.</p>}
              {shape.needsPutAway.length ? (
                <>
                  <button className="link putaway" type="button" onClick={() => setShowAway((v) => !v)}>{showAway ? 'Hide' : 'Show'} {shape.needsPutAway.length} put away for now <Icon name="arrow" size={12} /></button>
                  {showAway ? shape.needsPutAway.map((need) => (
                    <div className="need away" key={need.id} {...refAttrs(needRef(need.id), `For you · Need: ${cleanLabel(need.title || need.work || need.id, 90)}`)}>
                      <div className="need-body" style={{ paddingTop: 10 }}>
                        <div className="need-main"><span className="need-ask">{need.title || need.work}</span><span className="need-work">{need.kind_label || KIND_LABEL[need.kind] || 'Waiting'}</span></div>
                        <div className="need-acts"><button className="btn small ghost" type="button" onClick={() => bringBack(need)}>Bring it back</button></div>
                      </div>
                    </div>
                  )) : null}
                </>
              ) : null}
            </div>
          ) : null}
          <div className="fy-sec-head second">
            <button className="fy-fold" type="button" aria-expanded={folds.updates} onClick={() => toggleFold('updates')}>
              <span className={`fy-chev${folds.updates ? ' is-open' : ''}`}><Icon name="chev" size={14} /></span>
              <span>Updates</span><span className="fy-n">{shape.unread ? `${shape.unread} new` : shape.updates.length}</span>
            </button>
            {shape.updates.length && folds.updates ? <button className="link quiet" type="button" onClick={clearAll}>Clear all</button> : null}
          </div>
          {folds.updates ? (shape.updates.length ? (
            <div className="updates">
              {shape.updates.map((u) => (
                <div className="update" key={u.id} {...refAttrs(updateRef(u.id), `For you · Update: ${cleanLabel(u.text, 90)}`)}>
                  <button className="update-main" type="button" onClick={() => readUpdate(u)}>
                    <span className={`sdot ${u.read ? 'is-read' : 'is-new'}`} aria-hidden="true" />
                    <span className="update-text">{u.text}</span>
                  </button>
                  <time>{u.when ?? ''}</time>
                  <button className="iconbtn update-x" type="button" aria-label="Dismiss update" title="Dismiss" onClick={() => dismiss(u)}><Icon name="x" size={14} /></button>
                </div>
              ))}
            </div>
          ) : <p className="fy-empty">No updates.</p>) : null}
          <p className="fy-foot-note"><Icon name="eye" size={14} /> Everything here comes from the desk's work. Answering continues the piece that asked.</p>
        </div>
      </aside>
    </>
  )
}

export default ForYouSheet
