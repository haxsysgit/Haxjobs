// Plan 033: select anything Hax can read (a job check, a paper, a fact, a need, a rule, a run step) and Ask Hax
// about it. A compact bar appears in the viewport while a selection sits inside at least one [data-hj-ref]; the
// sheet quotes the excerpt, names the record, takes a question, posts the envelope through the app's answer path
// and opens Hax so the answer lands in the thread. Nothing here bypasses the checked tools or permissions.
import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import CSS_ASK from './ask.css'
import { Icon } from './icons.jsx'
import { useV3, goPlace } from './store.js'
import { showUndo } from './undo.js'
import { homeSession } from '../store.js'
import { loadHome, sendReply } from '../live.js'
import {
  ASK_IGNORE_ATTR, MAX_QUESTION, MAX_QUOTE, REF_ATTR, REF_LABEL_ATTR, cleanLabel, contextLabel, describeRef,
  nearestRefs, parseRef, selectionSnapshot, sendAskMessage, trimQuestion,
} from './ask.js'

const TEXT_NODE = 3
const ELEMENT_NODE = 1
const TEXT_WALKER = 4 // NodeFilter.SHOW_TEXT

const elementOf = (node) => {
  if (!node) return null
  if (node.nodeType === ELEMENT_NODE) return node
  return node.parentElement ?? null
}

/** Where the floating bar sits for a selection range: above the first line, or below it near the top edge. */
function geometryFor(range) {
  if (!range) return null
  try {
    const rects = typeof range.getClientRects === 'function'
      ? [...range.getClientRects()].filter((rect) => rect && (rect.width > 0 || rect.height > 0))
      : []
    const fallback = typeof range.getBoundingClientRect === 'function' ? range.getBoundingClientRect() : null
    const first = rects[0] || fallback
    const last = rects[rects.length - 1] || first
    if (!first || !last) return null
    const viewport = Number(globalThis.innerWidth) || 1024
    const centre = first.left + (Math.min(first.width, 360) / 2)
    const left = Math.max(70, Math.min(viewport - 70, centre))
    const above = first.top > 68
    const top = above ? first.top - 8 : last.bottom + 8
    return { left, top, above }
  } catch { return null }
}

const insideEditable = (el) => {
  if (!el || typeof el.closest !== 'function') return false
  return Boolean(el.closest(`input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [${ASK_IGNORE_ATTR}]`))
}

export function AskHax({ rootRef }) {
  const state = useV3()
  const [bar, setBar] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [question, setQuestion] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const barDataRef = useRef(null)
  const rangeRef = useRef(null)
  const barRef = useRef(null)
  const sheetRef = useRef(null)
  const inputRef = useRef(null)
  const sheetOpenRef = useRef(false)
  const sendingRef = useRef(false)
  const timerRef = useRef(null)
  const barBusyRef = useRef(false)
  const barBusyTimerRef = useRef(null)

  /** Read the current browser selection if it is non-empty, inside our root, outside editable fields and on a ref. */
  const readSelection = useCallback(() => {
    const root = rootRef?.current
    if (!root || typeof document === 'undefined') return null
    const selection = (typeof globalThis.getSelection === 'function' ? globalThis.getSelection() : null)
      ?? (typeof document.getSelection === 'function' ? document.getSelection() : null)
    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return null
    let range
    try { range = selection.getRangeAt(0).cloneRange() } catch { return null }
    if (!range || range.collapsed) return null
    const startEl = elementOf(range.startContainer)
    const endEl = elementOf(range.endContainer)
    if (!startEl || !endEl || !root.contains(startEl) || !root.contains(endEl)) return null
    const editable = insideEditable(startEl) || insideEditable(endEl)
    if (editable) return null
    // DSH's own chat has its own Reply; never offer Ask Hax for text inside its interaction surface.
    if (startEl.closest?.('[data-text-interaction-surface], [data-text-interaction-source]')
      || endEl.closest?.('[data-text-interaction-surface], [data-text-interaction-source]')) return null

    const refOf = (node) => {
      const el = elementOf(node)
      const hit = el?.closest?.(`[${REF_ATTR}]`)
      if (!hit || !root.contains(hit)) return null
      const parsed = parseRef(hit.getAttribute(REF_ATTR))
      if (!parsed) return null
      return { ref: parsed.raw, label: cleanLabel(hit.getAttribute(REF_LABEL_ATTR)) || describeRef(parsed.raw) }
    }

    const nodes = []
    try {
      const walker = document.createTreeWalker(root, TEXT_WALKER, null)
      let node = walker.nextNode()
      while (node) {
        if (node.nodeValue && node.nodeValue.trim() && typeof range.intersectsNode === 'function') {
          try { if (range.intersectsNode(node)) nodes.push(node) } catch { /* a detached node is ignored */ }
        }
        node = walker.nextNode()
      }
    } catch { /* fall back to the range endpoints */ }
    let refs = nearestRefs(nodes, refOf)
    if (!refs.length) refs = nearestRefs([range.startContainer, range.endContainer], refOf)
    const text = typeof selection.toString === 'function' ? selection.toString() : range.toString()
    const snap = selectionSnapshot({ text, refs, editable, inRoot: true })
    if (!snap) return null
    return { ...snap, range }
  }, [rootRef])

  const applySnapshot = useCallback((snap) => {
    if (!snap) {
      barDataRef.current = null
      rangeRef.current = null
      setBar(null)
      return
    }
    const geom = geometryFor(snap.range)
    if (!geom) {
      barDataRef.current = null
      rangeRef.current = null
      setBar(null)
      return
    }
    const data = {
      quote: snap.quote,
      refs: snap.refs,
      context: contextLabel(snap.refs),
      left: geom.left,
      top: geom.top,
      above: geom.above,
    }
    barDataRef.current = data
    rangeRef.current = snap.range
    setBar(data)
  }, [])

  const refresh = useCallback((delay = 0) => {
    if (sheetOpenRef.current || barBusyRef.current) return
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
    const run = () => {
      timerRef.current = null
      if (sheetOpenRef.current || barBusyRef.current) return
      applySnapshot(readSelection())
    }
    if (delay > 0) timerRef.current = setTimeout(run, delay)
    else run()
  }, [applySnapshot, readSelection])

  const dismissBar = useCallback(() => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
    barDataRef.current = null
    rangeRef.current = null
    setBar(null)
  }, [])

  const closeSheet = useCallback(() => {
    sheetOpenRef.current = false
    sendingRef.current = false
    barBusyRef.current = false
    setSending(false)
    setSheet(null)
    setQuestion('')
    setError('')
  }, [])

  const openSheet = useCallback(() => {
    let data = barDataRef.current
    if (!data) {
      const snap = readSelection()
      if (!snap) return
      data = { quote: snap.quote, refs: snap.refs, context: contextLabel(snap.refs) }
    }
    sheetOpenRef.current = true
    barBusyRef.current = false
    setSheet({ quote: data.quote, refs: data.refs, context: data.context })
    setQuestion('')
    setError('')
    setSending(false)
    sendingRef.current = false
    setBar(null)
    barDataRef.current = null
    rangeRef.current = null
  }, [readSelection])

  // Plan 033 stream B: a hub row's Ask Hax button opens the same sheet without a text selection, and with `stay` a
  // sent question is a side question: it goes to Hax's thread while the person stays where they are.
  useEffect(() => {
    const onAsk = (event) => {
      const detail = event?.detail && typeof event.detail === 'object' ? event.detail : null
      if (!detail) return
      const refs = []
      for (const item of Array.isArray(detail.refs) ? detail.refs : []) {
        const parsed = parseRef(typeof item === 'string' ? item : item?.ref)
        if (!parsed || refs.some((r) => r.ref === parsed.raw)) continue
        const label = cleanLabel(typeof item === 'object' ? item?.label : '') || describeRef(parsed.raw)
        refs.push({ ref: parsed.raw, label })
      }
      if (!refs.length) return
      const quote = cleanLabel(detail.quote ?? detail.label ?? '', MAX_QUOTE) || cleanLabel(contextLabel(refs), MAX_QUOTE)
      if (!quote) return
      sheetOpenRef.current = true
      barBusyRef.current = false
      setSheet({ quote, refs, context: cleanLabel(detail.label) || contextLabel(refs), stay: detail.stay === true })
      setQuestion('')
      setError('')
      setSending(false)
      sendingRef.current = false
      setBar(null)
      barDataRef.current = null
      rangeRef.current = null
      try { document.getSelection?.()?.removeAllRanges?.() } catch { /* the selection may be gone */ }
    }
    globalThis.addEventListener?.('haxjobs:ask-hax', onAsk)
    return () => globalThis.removeEventListener?.('haxjobs:ask-hax', onAsk)
  }, [])

  const submit = useCallback(async (event) => {
    event?.preventDefault?.()
    if (!sheet || sendingRef.current) return
    const asked = trimQuestion(question)
    if (!asked) { setError('Type a question for Hax first.'); return }
    sendingRef.current = true
    setSending(true)
    setError('')
    try {
      const chosen = typeof homeSession?.chosen === 'function' ? homeSession.chosen() : null
      const out = await sendAskMessage({
        quote: sheet.quote,
        refs: sheet.refs,
        question: asked,
        context: sheet.context,
        chosenSession: chosen,
        loadHome,
        send: sendReply,
      })
      if (!out.ok) {
        console.warn('haxjobs: Ask Hax could not send', out.error)
        sendingRef.current = false
        setSending(false)
        setError('That did not send. Try again.')
        return
      }
      if (out.sessionId && typeof homeSession?.choose === 'function') {
        try { homeSession.choose(out.sessionId) } catch { /* the home keeper notes it again */ }
      }
      try { document.getSelection?.()?.removeAllRanges?.() } catch { /* the selection may be gone */ }
      sheetOpenRef.current = false
      sendingRef.current = false
      setSending(false)
      setSheet(null)
      setQuestion('')
      setError('')
      barDataRef.current = null
      rangeRef.current = null
      if (sheet.stay === true) {
        // A side question from the hub: the answer lands in Hax's thread but the person stays on the hub.
        showUndo({ text: 'Sent to Hax.', undo: () => goPlace('hj-hax'), undoLabel: 'Open Hax' })
      } else {
        goPlace('hj-hax')
      }
    } catch (err) {
      console.warn('haxjobs: Ask Hax could not send', err)
      sendingRef.current = false
      setSending(false)
      setError('That did not send. Try again.')
    }
  }, [sheet, question])

  // Listen for selections across our page; ignore DSH's own chat and editable fields.
  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onSelection = () => { if (!barBusyRef.current) refresh(120) }
    const onPointerUp = (event) => {
      if (barRef.current?.contains?.(event.target) || sheetRef.current?.contains?.(event.target)) return
      refresh(0)
    }
    const onPointerCancel = () => { barBusyRef.current = false }
    const onKeyUp = (event) => {
      if (event.shiftKey || ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
        refresh(0)
      }
    }
    const onPointerDown = (event) => {
      const target = event.target
      if (sheetOpenRef.current) {
        if (sheetRef.current && sheetRef.current.contains?.(target)) return
        closeSheet()
        return
      }
      if (barRef.current && barRef.current.contains?.(target)) {
        // A touch tap on the bar may collapse the selection before click; keep the captured snapshot until it opens.
        barBusyRef.current = true
        if (barBusyTimerRef.current) clearTimeout(barBusyTimerRef.current)
        barBusyTimerRef.current = setTimeout(() => { barBusyRef.current = false }, 600)
        return
      }
      dismissBar()
    }
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        if (sheetOpenRef.current) return
        if (barDataRef.current || rangeRef.current) {
          event.preventDefault()
          dismissBar()
        }
        return
      }
      if (event.key !== 'Enter' || sheetOpenRef.current || !barDataRef.current) return
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const active = typeof document.activeElement === 'object' ? document.activeElement : null
      if (barRef.current?.contains?.(active)) return
      if (active && active !== document.body
        && active.closest?.('input, textarea, select, button, a, summary, [contenteditable="true"], [role="button"], [role="textbox"], [data-hj-ask-ignore]')) return
      event.preventDefault()
      openSheet()
    }
    const onViewport = () => {
      if (sheetOpenRef.current || !rangeRef.current) return
      const geom = geometryFor(rangeRef.current)
      if (!geom) { dismissBar(); return }
      setBar((prev) => {
        if (!prev) return prev
        const next = { ...prev, left: geom.left, top: geom.top, above: geom.above }
        if (barDataRef.current) barDataRef.current = { ...barDataRef.current, left: next.left, top: next.top, above: next.above }
        return next
      })
    }
    document.addEventListener('selectionchange', onSelection)
    document.addEventListener('pointerup', onPointerUp, true)
    document.addEventListener('pointercancel', onPointerCancel, true)
    document.addEventListener('keyup', onKeyUp, true)
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    globalThis.addEventListener?.('scroll', onViewport, true)
    globalThis.addEventListener?.('resize', onViewport)
    return () => {
      document.removeEventListener('selectionchange', onSelection)
      document.removeEventListener('pointerup', onPointerUp, true)
      document.removeEventListener('pointercancel', onPointerCancel, true)
      document.removeEventListener('keyup', onKeyUp, true)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
      globalThis.removeEventListener?.('scroll', onViewport, true)
      globalThis.removeEventListener?.('resize', onViewport)
      if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null }
      if (barBusyTimerRef.current) { clearTimeout(barBusyTimerRef.current); barBusyTimerRef.current = null }
    }
  }, [refresh, dismissBar, closeSheet, openSheet])

  // The sheet is a modal dialog: focus the question, trap Tab and let Escape close it.
  useEffect(() => {
    if (!sheet || typeof document === 'undefined') return undefined
    const timer = setTimeout(() => { try { inputRef.current?.focus?.() } catch { /* ignore */ } }, 0)
    const onKey = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation?.()
        closeSheet()
        return
      }
      if (event.key !== 'Tab') return
      const box = sheetRef.current
      if (!box) return
      const focusables = [...box.querySelectorAll('button:not([disabled]), textarea:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')]
      if (!focusables.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('keydown', onKey, true)
    }
  }, [sheet, closeSheet])

  const visible = (bar && !sheet) || sheet
  const layer = visible && typeof document !== 'undefined' && document.body ? createPortal(
    <div className={`hj3 hj3-ask-layer`} data-theme={state.theme} {...{ [ASK_IGNORE_ATTR]: 'true' }}>
      {bar && !sheet ? (
        <div ref={barRef} className="hj3-ask-bar" role="toolbar" aria-label="Selection actions"
          style={{ left: `${bar.left}px`, top: `${bar.top}px`, transform: bar.above ? 'translate(-50%, -100%)' : 'translate(-50%, 0)' }}>
          <button type="button" className="hj3-ask-trigger"
            onPointerDown={(event) => { if (event.pointerType !== 'touch') event.preventDefault() }}
            onMouseDown={(event) => event.preventDefault()}
            onClick={openSheet} aria-label="Ask Hax about the selected text">
            <Icon name="quote" size={13} /><span>Ask Hax</span>
          </button>
        </div>
      ) : null}
      {sheet ? (
        <>
          <div className="hj3-ask-scrim" role="presentation" onPointerDown={(event) => { if (event.target === event.currentTarget) closeSheet() }} />
          <aside ref={sheetRef} className="hj3-ask-sheet" role="dialog" aria-modal="true" aria-labelledby="hj3-ask-title">
            <div className="hj3-ask-head">
              <div>
                <h2 id="hj3-ask-title">Ask Hax</h2>
                {sheet.context ? <p className="hj3-ask-context">{sheet.context}</p> : null}
              </div>
              <button type="button" className="iconbtn" onClick={closeSheet} aria-label="Close Ask Hax"><Icon name="close" size={14} /></button>
            </div>
            <form className="hj3-ask-form" onSubmit={submit}>
              <div className="hj3-ask-quotewrap">
                <div className="hj3-ask-label">Selected from</div>
                <blockquote className="hj3-ask-quote">{sheet.quote}</blockquote>
                <div className="hj3-ask-refs" aria-label="References">
                  {sheet.refs.map((item) => <code key={item.ref} title={item.label}>{item.ref}</code>)}
                </div>
              </div>
              <label className="hj3-ask-label" htmlFor="hj3-ask-question">Your question</label>
              <textarea id="hj3-ask-question" ref={inputRef} className="hj3-ask-input" rows={3}
                value={question} maxLength={MAX_QUESTION} disabled={sending}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); submit(event) } }}
                placeholder="What do you want Hax to check or do about this?" aria-label="Your question for Hax" />
              <p className="hj3-ask-hint">Hax reads the record behind this reference before answering.</p>
              {error ? <p className="hj3-ask-error" role="alert">{error}</p> : null}
              <div className="hj3-ask-acts">
                <button type="button" className="btn quiet" onClick={closeSheet} disabled={sending}>Cancel</button>
                <button type="submit" className="btn primary" disabled={sending || !question.trim()}>{sending ? 'Sending…' : 'Send'}</button>
              </div>
            </form>
          </aside>
        </>
      ) : null}
    </div>,
    document.body,
  ) : null

  return (
    <>
      <style>{CSS_ASK}</style>
      {layer}
    </>
  )
}

export default AskHax
