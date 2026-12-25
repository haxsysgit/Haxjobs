// Plan 047 (owner, 22 December): the Quote bar on a selection (`conversation.chat.text-interaction`, key `quote`, in
// place of DSH's "Quote text"), and the reply box drawn by the current session's dock. Quote attaches the words to
// that session's message box; the box's own send carries the reply with it (see quote-reply.js and carry.js).
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { pageStyle } from './page-style.js'
import { createPortal } from 'react-dom'
import { subscribeQuote, readQuote, setQuoteTarget, openQuoteReply, closeQuoteReply, quoteKey, getReply, setReply, dropReply, replyBoxPlace, setQuoteFrom, aroundQuote } from './quote-reply.js'
import { dayLineLabel } from './day-line.js'
import { useHistoryReadOnly } from './history-context.js'
import CSS from './quote-reply.css'

const CARD = '[data-composer-quote] [data-quote-preview]'

const ensureStyle = () => pageStyle('hj-quote-reply-css', CSS)

const windowSize = () => ({ winW: globalThis.innerWidth || 1280, winH: globalThis.innerHeight || 800 })
const cardText = (card) => card.querySelector(':scope > span:last-child')?.textContent ?? ''
const findCard = (key) => [...document.querySelectorAll(CARD)].find((c) => quoteKey(cardText(c)) === key) ?? null

function selectionRect() {
  try {
    const sel = globalThis.getSelection?.()
    if (!sel || sel.rangeCount === 0) return null
    const r = sel.getRangeAt(0).getBoundingClientRect()
    return r && (r.width || r.height) ? r : null
  } catch { return null }
}

/** Who said the selected words and when, from the message they sit in; the lines around them for an earlier session. */
function originOf(text) {
  try {
    const at = globalThis.getSelection?.()?.anchorNode
    const el = at?.nodeType === 1 ? at : at?.parentElement
    const row = el?.closest?.('[data-chat-flow-kind]')
    if (!row) return null
    const mine = ['user', 'steering'].includes(row.dataset.chatFlowKind)
    const day = row.dataset.hjDay
    const label = [mine ? 'your own message' : document.documentElement.dataset.hjTalk || 'Hax', day ? dayLineLabel(day, null) : null].filter(Boolean).join(', ')
    const body = mine ? row.querySelector('[data-message-bubble]') : row
    return { label, around: row.closest('[data-hj-earlier-day]') ? aroundQuote(body?.innerText, text) : null }
  } catch { return null }
}

/** The bar shown on a selection: one Quote button. */
export function HjQuoteAction({ dismiss, readText, clearSelection }) {
  ensureStyle()
  return (
    <div className="hj-qbar" data-selection-action-bar="">
      <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => {
        const text = typeof readText === 'function' ? readText() : null
        if (!text) { dismiss?.(); return }
        const from = originOf(text)
        const place = replyBoxPlace(selectionRect(), windowSize())
        const actions = readQuote().target?.inputActions
        clearSelection?.()
        dismiss?.()
        if (!actions || typeof actions.insertQuote !== 'function' || !actions.insertQuote(text)) return
        dropReply(quoteKey(text))
        setQuoteFrom(quoteKey(text), from)
        openQuoteReply({ text, ...place })
      }}>Quote</button>
    </div>
  )
}

const ICON = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }

function ReplyBox({ open, target }) {
  const box = useRef(null)
  const field = useRef(null)
  const reply = getReply(open.key)
  useLayoutEffect(() => {
    // The message box must never hold the cursor while this box is open, or the reply and its Enter would go there.
    const take = () => { const el = field.current; if (el && document.activeElement !== el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) } }
    take()
    const timers = [0, 60, 200].map((ms) => setTimeout(take, ms))
    return () => timers.forEach(clearTimeout)
  }, [open.key])
  useEffect(() => {
    const onDown = (e) => { if (box.current && !box.current.contains(e.target)) closeQuoteReply() }
    const onKey = (e) => { if (e.key === 'Escape') closeQuoteReply() }
    document.addEventListener('pointerdown', onDown, true)
    document.addEventListener('keydown', onKey, true)
    return () => { document.removeEventListener('pointerdown', onDown, true); document.removeEventListener('keydown', onKey, true) }
  }, [])
  // Enter, or the arrow, keeps the reply with its quote on the message box; only the message box sends. So quotes can be
  // stacked, and nothing leaves before the person sends it.
  const keep = () => {
    closeQuoteReply()
    // Through the editor: a cursor only placed on the page lets the next words typed fall on the floor.
    setTimeout(() => { target?.inputActions?.focus?.() }, 0)
  }
  const remove = () => {
    findCard(open.key)?.querySelector('button')?.click()
    dropReply(open.key)
    closeQuoteReply()
  }
  return (
    <div ref={box} className="hj-qreply" role="dialog" aria-label="Reply to a quote" style={{ top: open.top, left: open.left }}>
      <p className="hj-qreply-quote">{open.text}</p>
      <div className="hj-qreply-row">
        <textarea ref={field} rows={1} value={reply} placeholder="Reply to Hax" aria-label="Reply to Hax"
          onChange={(e) => setReply(open.key, e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); keep() } }} />
        <button type="button" className="hj-qreply-icon" aria-label="Remove quote and reply" title="Remove" onClick={remove}>
          <svg {...ICON}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
        </button>
        <button type="button" className="hj-qreply-icon" aria-label="Add to my message" title="Add to my message" onClick={keep}>
          <svg {...ICON}><path d="M12 19V5M5 12l7-7 7 7" /></svg>
        </button>
      </div>
    </div>
  )
}

/**
 * In the current session's dock: register its message box as the quote target, let a click on an attached quote open
 * its reply again, mark quotes that have a reply, and draw the reply box.
 */
export function QuoteReplyDock({ inputActions, useSession }) {
  const readOnly = useHistoryReadOnly()
  const sessionId = typeof useSession === 'function' ? useSession((s) => s?.id ?? s?.sessionId ?? null) : null
  const { open, target, version } = useSyncExternalStore(subscribeQuote, readQuote, readQuote)
  const [, redraw] = useState(0)

  useEffect(() => {
    if (readOnly || !inputActions) return undefined
    return setQuoteTarget({ inputActions, sessionId })
  }, [readOnly, inputActions, sessionId])

  useEffect(() => {
    if (readOnly || typeof document === 'undefined') return undefined
    const onClick = (e) => {
      const card = e.target?.closest?.(CARD)
      if (!card) return
      const text = cardText(card)
      if (e.target.closest('button')) { dropReply(quoteKey(text)); closeQuoteReply(); return }
      e.preventDefault()
      openQuoteReply({ text, ...replyBoxPlace(card.getBoundingClientRect(), windowSize()) })
      redraw((n) => n + 1)
    }
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [readOnly])

  useEffect(() => {
    if (readOnly || typeof document === 'undefined' || typeof MutationObserver !== 'function') return undefined
    const mark = () => {
      for (const card of document.querySelectorAll(CARD)) {
        const has = Boolean(getReply(quoteKey(cardText(card))).trim())
        if (has !== card.hasAttribute('data-hj-reply')) card.toggleAttribute('data-hj-reply', has)
        // Stacked quotes sit together: the empty spot for the cursor between two is drawn thin until typed in.
        const quote = card.closest('[data-composer-quote]')
        const gap = quote?.nextElementSibling
        if (!gap || gap.hasAttribute('data-composer-quote')) continue
        const thin = !gap.textContent.trim() && Boolean(gap.nextElementSibling?.hasAttribute('data-composer-quote'))
        if (thin !== gap.hasAttribute('data-hj-gap')) gap.toggleAttribute('data-hj-gap', thin)
      }
    }
    mark()
    const watch = new MutationObserver(mark)
    watch.observe(document.body, { childList: true, subtree: true, characterData: true })
    return () => watch.disconnect()
  }, [readOnly, version])

  if (readOnly || !open || typeof document === 'undefined') return null
  if (target && target.inputActions !== inputActions) return null
  ensureStyle()
  return createPortal(<ReplyBox key={open.key} open={open} target={target} />, document.body)
}
