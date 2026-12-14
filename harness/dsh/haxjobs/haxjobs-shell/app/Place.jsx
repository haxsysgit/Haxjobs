import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { Icon } from './proto/Icon.jsx'
import { ListPage } from './proto/ListPage.jsx'
import { LinePage } from './proto/LinePage.jsx'
import { PeoplePage } from './proto/PeoplePage.jsx'
import { YouPage } from './proto/YouPage.jsx'
import { PersonPage } from './proto/Shell.jsx'
import { JobsPage } from './Jobs.jsx'
import { JobPage } from './Job.jsx'
import { lines } from './data.js'
import { appStore, useApp, go, placePaths, homeSession } from './store.js'
import { answerQuestion, op, sendReply, loadRole } from './live.js'
import { useLook, lookStore, schemeOf } from './look.js'
import { forYouCount, ownerOf, placeById, placeSubnav } from './places.js'
import { goPath, isPrefixReply, loadFolds, loadPopped, markPopped, parseQuestionId, saveFolds, shapeForyou, unseenIds, urgentPopup } from './foryou.js'

import CSS_FONTS from './fonts.css'
import CSS_APP from './styles.css'
import CSS_HAX from './hax.css'
import CSS_THEMES from './themes.css'
import CSS_OWN from './app.css'
import CSS_PLACES from './places.css'
import CSS_JOBS from './jobs.css'
import CSS_RUN from './run.css'
const CSS = [CSS_FONTS, CSS_APP, CSS_HAX, CSS_THEMES, CSS_OWN, CSS_PLACES, CSS_JOBS].join('\n')
export function Style() { return <style>{CSS}</style> }

/**
 * Plan 032 S1: the frame every place draws inside its `main` panel: the app's look (DSH's light or dark, the app's
 * skin), the header with the place's name and For you, and the page.
 */
export function PlaceFrame({ place, useTheme, select, extra = null, crumb = null, useDocumentPortal, useDocumentViewport, children }) {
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
          <ForYou select={select} theme={theme} skin={skin} useDocumentPortal={useDocumentPortal} useDocumentViewport={useDocumentViewport} />
        </header>
        <div className="hx-page">{children}</div>
      </div>
    </MotionConfig>
  )
}

const KIND_LABEL = { yes: 'Approve', question: 'Answer', errand: 'Your task' }

/**
 * For you (Plan 032 S2): the header button with its count, and the sheet over the dimmed whole window. The sheet is
 * drawn through DSH's own document portal and opened from any place; it starts closed, remembers its folds, marks new
 * items seen when opened, and only an urgent new need pops up, once.
 */
export function ForYou({ select, theme, skin, useDocumentPortal, useDocumentViewport }) {
  const usePortal = typeof useDocumentPortal === 'function' ? useDocumentPortal : () => null
  const useViewport = typeof useDocumentViewport === 'function' ? useDocumentViewport : () => null
  const Portal = usePortal()
  const viewport = useViewport()
  const { data, foryouError } = useApp()
  const shape = useMemo(() => shapeForyou(data?.foryou), [data?.foryou])
  const { items, urgent, unread } = forYouCount(data?.foryou)
  const [open, setOpen] = useState(false)
  const [folds, setFolds] = useState(() => loadFolds())
  const [openId, setOpenId] = useState(null)
  const [showAway, setShowAway] = useState(false)
  const [replies, setReplies] = useState({})
  const [note, setNote] = useState(null)
  const [popup, setPopup] = useState(null)
  const [poppedIds, setPoppedIds] = useState(() => loadPopped())
  const [focusId, setFocusId] = useState(null)
  const [paper, setPaper] = useState(null)
  const cardRefs = useRef(new Map())
  const lastSeenKey = useRef('')
  const compact = typeof viewport?.width === 'number' && viewport.width < 560

  // Gently keep For you current while its button is mounted: on mount, on focus and every twelve seconds.
  useEffect(() => {
    appStore.refreshForyou()
    const onFocus = () => { appStore.refreshForyou() }
    const timer = setInterval(() => { appStore.refreshForyou() }, 12000)
    globalThis.addEventListener?.('focus', onFocus)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', onFocus) }
  }, [])

  // Plan 032 S3: the morning's For you links open this sheet.
  useEffect(() => {
    const openNow = () => setOpen(true)
    globalThis.addEventListener?.('haxjobs:open-foryou', openNow)
    return () => globalThis.removeEventListener?.('haxjobs:open-foryou', openNow)
  }, [])

  useEffect(() => {
    if (!open) return
    appStore.refreshForyou()
  }, [open])

  // Opening the sheet marks new needs and unread updates seen, then reads For you again.
  const unseenKey = open ? unseenIds(shape).join('\u0000') : ''
  useEffect(() => {
    if (!open) { lastSeenKey.current = ''; return }
    if (!unseenKey || lastSeenKey.current === unseenKey) return
    lastSeenKey.current = unseenKey
    const ids = unseenKey.split('\u0000')
    let live = true
    const mark = async () => {
      try {
        for (let i = 0; i < ids.length; i += 200) await op({ op: 'seen_foryou', ids: ids.slice(i, i + 200) })
        if (live) await appStore.refreshForyou()
      } catch (e) {
        if (live) setNote('Could not mark For you as seen. Try again when you can.')
        console.warn('haxjobs: could not mark For you seen', e)
      }
    }
    mark()
    return () => { live = false }
  }, [open, unseenKey])

  // Only one urgent, new need pops up, once per id, and never while the sheet is open.
  useEffect(() => {
    if (open) {
      if (popup) setPopup(null)
      return
    }
    if (popup) return
    const next = urgentPopup(shape, poppedIds, false)
    if (!next) return
    setPoppedIds(markPopped(undefined, next.id, poppedIds))
    setPopup(next)
  }, [open, shape, poppedIds, popup])

  useEffect(() => {
    if (!open || !focusId) return
    setOpenId(focusId)
    const el = cardRefs.current.get(focusId)
    el?.scrollIntoView?.({ block: 'nearest' })
    setFocusId(null)
  }, [open, focusId, folds.needs])

  const refresh = async () => {
    try { await appStore.refreshForyou() } catch {}
  }
  const runOp = async (body) => {
    setNote(null)
    try {
      await op(body)
      await refresh()
      return true
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: For you action failed', e)
      return false
    }
  }
  const toggleFold = (name) => {
    setFolds((prev) => saveFolds(undefined, { ...prev, [name]: !prev[name] }))
  }
  const closeSheet = () => { setOpen(false); setPaper(null) }
  const onKeyDownCapture = (event) => {
    if (event?.key !== 'Escape') return
    if (paper) { event.stopPropagation?.(); setPaper(null); return }
    if (open) { event.stopPropagation?.(); setOpen(false); return }
    if (popup) setPopup(null)
  }
  const openGo = (item) => {
    const path = goPath(item?.go)
    if (!path) return
    try { go(path, select) } catch {}
    setOpen(false)
    setPaper(null)
  }
  const runAnswerOp = async (need, answer) => {
    const spec = answer?.op
    if (spec && typeof spec === 'object' && typeof spec.name === 'string') {
      const { name, ...rest } = spec
      return runOp({ op: name, ...rest })
    }
    if (typeof spec === 'string' && spec) {
      return runOp({ op: spec, ...(need.app_id ? { app_id: need.app_id } : {}) })
    }
    return false
  }
  const answerNeed = async (need, answer) => {
    setNote(null)
    if (answer?.open) {
      // A paper answer ("Open your prep") reads the role's paper and shows it in the sheet.
      try {
        if (!need.app_id) throw new Error('that need names no role')
        const role = await loadRole(need.app_id)
        const found = (role?.papers ?? []).find((p) => p?.name === answer.open)
        if (!found) throw new Error(`paper ${answer.open} is not there`)
        setOpenId(need.id)
        setPaper({ name: found.name, title: found.label || found.name, text: found.text || '' })
      } catch (e) {
        setNote('That paper could not be opened right now. Try again when you can.')
        console.warn('haxjobs: could not open the paper', e)
      }
      return
    }
    if (answer?.op) { await runAnswerOp(need, answer); return }
    try {
      if (String(need.id).startsWith('question:')) {
        const q = parseQuestionId(need.id)
        if (!q) throw new Error('that question id is not readable')
        // `reply` is the label the tool accepts (the recommendation marker stripped); `label` is what is shown.
        const label = typeof answer?.reply === 'string' && answer.reply
          ? answer.reply
          : (typeof answer?.label === 'string' ? answer.label : '')
        if (!label) throw new Error('there is no answer to send')
        await answerQuestion({ ...q, selected: [label] })
      } else if (isPrefixReply(answer?.reply)) {
        // "About ...: " is the start of a sentence for the person to finish, not a message to send.
        setOpenId(need.id)
        setReplies((prev) => ({ ...prev, [need.id]: answer.reply }))
      } else {
        const text = typeof answer?.reply === 'string' && answer.reply.trim()
          ? answer.reply
          : (typeof answer?.label === 'string' ? answer.label : '')
        if (!text.trim()) throw new Error('there is no answer to send')
        await sendReply(text, homeSession.chosen())
      }
      await refresh()
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not answer For you', e)
    }
  }
  const submitReply = async (need) => {
    const text = String(replies[need.id] ?? '').trim()
    if (!text) return
    setNote(null)
    try {
      if (String(need.id).startsWith('question:')) {
        const q = parseQuestionId(need.id)
        if (!q) throw new Error('that question id is not readable')
        await answerQuestion({ ...q, text })
      } else {
        await sendReply(text, homeSession.chosen())
      }
      setReplies((prev) => ({ ...prev, [need.id]: '' }))
      await refresh()
    } catch (e) {
      setNote('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not send the reply', e)
    }
  }
  const showPopupCard = (id) => {
    setPopup(null)
    setFolds((prev) => (prev.needs ? prev : saveFolds(undefined, { ...prev, needs: true })))
    setOpenId(id)
    setFocusId(id)
    setOpen(true)
  }

  const title = items
    ? `${items} waiting on you${urgent ? `, ${urgent} urgent` : ''}${unread ? `, ${unread} new from Hax` : ''}`
    : (unread ? `${unread} new from Hax` : 'Nothing waiting on you')

  const needCard = (need) => {
    const expanded = openId === need.id
    const value = replies[need.id] ?? ''
    const goTo = goPath(need.go)
    return (
      <div key={need.id}
        ref={(el) => { if (el) cardRefs.current.set(need.id, el); else cardRefs.current.delete(need.id) }}
        className={`hx-fy-card${need.urgent === true ? ' is-urgent' : ''}${expanded ? ' is-open' : ''}`}>
        <button type="button" className="hx-fy-card-main" aria-expanded={expanded} onClick={() => setOpenId(expanded ? null : need.id)}>
          <span className="hx-fy-card-meta">
            <span className="hx-fy-kind">{need.kind_label || KIND_LABEL[need.kind] || 'Waiting'}</span>
            <span className="hx-fy-work">{need.work}</span>
            {need.when ? <span className={`hx-fy-when${need.urgent === true ? ' is-urgent' : ''}`}>{need.when}</span> : null}
          </span>
          <span className="hx-fy-card-title">
            <span className="hx-fy-title-text">{need.title || need.say}</span>
            {need.new === true ? <span className="hx-fy-newtag">New</span> : null}
          </span>
        </button>
        <button type="button" className="hx-fy-x" aria-label="Put away for now" title="Put away for now"
          onClick={(event) => { event.stopPropagation(); runOp({ op: 'put_away', id: need.id }) }}>×</button>
        {expanded ? (
          <div className="hx-fy-card-more">
            {need.urgent === true && need.urgent_why ? <p className="hx-fy-urgwhy">{need.urgent_why}</p> : null}
            {need.say ? <p className="hx-fy-say">{need.say}</p> : null}
            {need.more ? <p className="hx-fy-why">{need.more}</p> : null}
            {need.meanwhile ? <p className="hx-fy-meanwhile">{need.meanwhile}</p> : null}
            {goTo ? <button type="button" className="hx-fy-link hx-fy-open" onClick={() => openGo(need)}>{need.go?.place === 'job' ? 'Open the job' : 'Open'}</button> : null}
            {(need.answers ?? []).length ? (
              <div className="hx-fy-answers">
                {need.answers.map((answer, i) => (
                  <button type="button" key={`${need.id}-a-${i}`} className={`hx-fy-btn${answer?.primary ? ' is-primary' : ''}`}
                    onClick={() => answerNeed(need, answer)}>{answer?.label ?? answer?.reply ?? 'Send'}</button>
                ))}
              </div>
            ) : null}
            <form className="hx-fy-reply" onSubmit={(event) => { event.preventDefault(); submitReply(need) }}>
              <input value={value} onChange={(event) => setReplies((prev) => ({ ...prev, [need.id]: event.target.value }))}
                placeholder={need.reply_hint || 'Or tell Hax in your words'}
                aria-label={need.reply_hint || `Reply about ${need.title || need.work || 'this'}`} />
              <button type="submit" className="hx-fy-btn is-primary" disabled={!value.trim()}>Send</button>
            </form>
          </div>
        ) : null}
      </div>
    )
  }

  const button = (
    <button type="button" className={`hx-foryou${urgent ? ' has-urgent' : ''}${unread ? ' has-unread' : ''}${open ? ' is-open' : ''}`}
      title={title} aria-label={`For you: ${title}`} aria-expanded={open} aria-haspopup="dialog"
      onClick={() => setOpen((v) => !v)}>
      <Icon name="tray" size={16} />
      <span>For you</span>
      {items ? <span className="hx-foryou-count">{items}</span> : null}
      {unread ? <span className="hx-foryou-dot" aria-label={`${unread} new from Hax`} /> : null}
    </button>
  )

  const layer = open || popup ? (
    <div className="hx-fy-layer" data-theme={theme} data-skin={skin} data-compact={compact ? 'true' : undefined}>
      {popup && !open ? (
        <div className="hx-fy-pop" role="status" aria-live="polite">
          <div className="hx-fy-pop-head">
            <span className="hx-fy-pop-tag">Urgent</span>
            <span className="hx-fy-pop-work">{popup.work}</span>
            <button type="button" className="hx-fy-x" aria-label="Dismiss" onClick={() => setPopup(null)}>×</button>
          </div>
          <p className="hx-fy-pop-title">{popup.title || popup.say}</p>
          <div className="hx-fy-pop-actions">
            <button type="button" className="hx-fy-btn is-primary" onClick={() => showPopupCard(popup.id)}>Show me</button>
            <button type="button" className="hx-fy-btn quiet" onClick={() => setPopup(null)}>Later</button>
          </div>
        </div>
      ) : null}
      {open ? (
        <>
          <div className="hx-fy-scrim" aria-hidden="true" onClick={closeSheet} />
          <aside className="hx-fy-sheet" role="dialog" aria-modal="true" aria-label="For you" onClick={(event) => event.stopPropagation()}>
            <div className="hx-fy-head">
              <h2>For you</h2>
              <button type="button" className="hx-fy-x" aria-label="Close" title="Close (Esc)" onClick={closeSheet}>✕</button>
            </div>
            <div className="hx-fy-body">
              {note ? <p className="hx-fy-note" role="alert">{note}</p> : null}
              {foryouError ? <p className="hx-fy-note" role="status">Could not refresh For you right now.</p> : null}
              {paper ? (
                <section className="hx-fy-paper" aria-label={paper.title}>
                  <div className="hx-fy-paper-head">
                    <strong>{paper.title}</strong>
                    <button type="button" className="hx-fy-x" aria-label="Close the paper" title="Close the paper" onClick={() => setPaper(null)}>✕</button>
                  </div>
                  <pre className="hx-fy-paper-text">{paper.text}</pre>
                </section>
              ) : null}
              <section className="hx-fy-sec" aria-label="Needs you">
                <div className="hx-fy-sec-head">
                  <button type="button" className="hx-fy-fold" aria-expanded={folds.needs} onClick={() => toggleFold('needs')}>
                    <span className={`hx-fy-chev${folds.needs ? ' is-open' : ''}`}><Icon name="chev" size={14} /></span>
                    <span>Needs you</span>
                    <span className="hx-fy-count">{shape.needsActive.length}</span>
                    {shape.urgent ? <span className="hx-fy-urg">{shape.urgent} urgent</span> : null}
                  </button>
                </div>
                {folds.needs ? (
                  <div className="hx-fy-list">
                    {shape.needsActive.length
                      ? shape.needsActive.map((need) => needCard(need))
                      : <p className="hx-fy-empty">Nothing is waiting on you.</p>}
                    {shape.needsPutAway.length ? (
                      <div className="hx-fy-away">
                        <button type="button" className="hx-fy-link" aria-expanded={showAway} onClick={() => setShowAway((v) => !v)}>
                          {showAway ? 'Hide' : 'Show'} {shape.needsPutAway.length} put away for now
                        </button>
                        {showAway ? shape.needsPutAway.map((need) => (
                          <div className="hx-fy-away-card" key={need.id}>
                            <span className="hx-fy-kind">{need.kind_label || KIND_LABEL[need.kind] || 'Waiting'}</span>
                            <span className="hx-fy-away-title">{need.title || need.say}</span>
                            <button type="button" className="hx-fy-link" onClick={() => runOp({ op: 'bring_back_item', id: need.id })}>Bring back</button>
                          </div>
                        )) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </section>
              <section className="hx-fy-sec" aria-label="Updates">
                <div className="hx-fy-sec-head">
                  <button type="button" className="hx-fy-fold" aria-expanded={folds.updates} onClick={() => toggleFold('updates')}>
                    <span className={`hx-fy-chev${folds.updates ? ' is-open' : ''}`}><Icon name="chev" size={14} /></span>
                    <span>Updates</span>
                    <span className="hx-fy-count">{shape.updates.length}</span>
                    {shape.unread ? <span className="hx-fy-newcount">{shape.unread} new</span> : null}
                  </button>
                  {shape.updates.length && folds.updates
                    ? <button type="button" className="hx-fy-link hx-fy-clear" onClick={() => runOp({ op: 'clear_updates' })}>Clear all</button>
                    : null}
                </div>
                {folds.updates ? (
                  <div className="hx-fy-list">
                    {shape.updates.length ? shape.updates.map((update) => {
                      const path = goPath(update.go)
                      return (
                        <div className={`hx-fy-update${update.read === true ? '' : ' is-unread'}`} key={update.id}>
                          <span className={`hx-fy-dot${update.read === true ? ' is-read' : ''}`} aria-hidden="true" />
                          {path ? (
                            <button type="button" className="hx-fy-update-main" onClick={() => openGo(update)}>
                              <span className="hx-fy-update-text">{update.text}</span>
                              <time className="hx-fy-time">{update.when ?? ''}</time>
                            </button>
                          ) : (
                            <span className="hx-fy-update-main">
                              <span className="hx-fy-update-text">{update.text}</span>
                              <time className="hx-fy-time">{update.when ?? ''}</time>
                            </span>
                          )}
                          <button type="button" className="hx-fy-x" aria-label="Dismiss" title="Dismiss"
                            onClick={() => runOp({ op: 'dismiss_update', id: update.id })}>×</button>
                        </div>
                      )
                    }) : <p className="hx-fy-empty">No updates yet.</p>}
                  </div>
                ) : null}
              </section>
            </div>
          </aside>
        </>
      ) : null}
    </div>
  ) : null
  return (
    <>
      {button}
      {layer ? (Portal
        ? <Portal onKeyDownCapture={onKeyDownCapture}>{layer}</Portal>
        : <div onKeyDownCapture={onKeyDownCapture}>{layer}</div>) : null}
    </>
  )
}

/** The profile's own label (HaxjobsDev says which copy a window is), published by `hax-label` before the page boots. */
function ProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === 'string' ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : ''
  if (!label) return null
  return <span className="hx-top-label">{label}</span>
}

// Plan 032 S2: the same profile pill hax-label draws in the conversation header, kept here because this occupant
// takes the one `conversation.header.leading` seat to show For you beside it (the seat is single).
const CONVO_LABEL_SHEEN = {
  background: [
    'linear-gradient(180deg,',
    'color-mix(in srgb, #ffffff 12%, var(--dsw-alias-bg-layer-2)) 0%,',
    'var(--dsw-alias-bg-layer-2) 55%,',
    'color-mix(in srgb, #000000 10%, var(--dsw-alias-bg-layer-2)) 100%)',
  ].join(' '),
  boxShadow: 'inset 0 1px 0 color-mix(in srgb, #ffffff 22%, transparent), inset 0 -1px 0 color-mix(in srgb, #000000 12%, transparent)',
}
const CONVO_LABEL_STYLE = {
  alignItems: 'center', background: CONVO_LABEL_SHEEN.background, border: '0.5px solid var(--dsw-alias-border-l1)',
  boxShadow: CONVO_LABEL_SHEEN.boxShadow, borderRadius: 999, color: 'var(--dsw-alias-label-secondary)', display: 'inline-flex',
  flex: 'none', fontSize: 11, fontWeight: 500, height: 20, letterSpacing: '0.04em', lineHeight: '20px', padding: '0 8px',
  pointerEvents: 'none', whiteSpace: 'nowrap',
}
function ConvoProfileLabel() {
  const label = typeof globalThis.__HAX_PROFILE_LABEL__?.label === 'string' ? globalThis.__HAX_PROFILE_LABEL__.label.trim() : ''
  if (!label) return null
  return <span data-hax-profile-label={label} style={CONVO_LABEL_STYLE}>{label}</span>
}

// Only our own prefixed rules and the few colour names they read: DSH's conversation keeps its own typography and
// controls (styles.css's body/button rules are not loaded here). Hax blue is the one brand colour, as in :root. The
// run sheet rides the same tag so the run header, tool rows and receipt share one load in DSH's conversation.
const CONVO_CSS = `
.hx-convo-head, .hx-fy-layer {
  --blue: #1c9ce5;
  --blue-text: #0b6ea8;
  --line: var(--dsw-alias-border-l1);
  --paper: var(--dsw-alias-bg-layer-1);
  --ink: var(--dsw-alias-label-primary);
  --ink-2: var(--dsw-alias-label-secondary);
  --ink-3: var(--dsw-alias-label-tertiary);
  --sunk: var(--dsw-alias-interactive-bg-hover);
  --shadow: 0 1px 2px rgba(0, 0, 0, .18), 0 8px 24px rgba(0, 0, 0, .28);
  --font: var(--dsw-font-family, "Public Sans", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
}
.hx-convo-head[data-theme='dark'], .hx-fy-layer[data-theme='dark'] { --blue-text: #6cc0f0; }
`

/**
 * For you in DSH's own conversation header (Plan 032 S2): the Hax place is DSH's conversation panel, so its header
 * carries the same For you button, sheet and one-time urgent pop-up as the other places. It takes the single leading
 * seat from hax-label (drawing the same pill itself) so the button is there on the blank New Session screen too.
 */
export function ConversationForYou({ select, useTheme, useDocumentPortal, useDocumentViewport }) {
  const theme = schemeOf(useTheme)
  const { skin } = useLook()
  return (
    <span className="hx-convo-head" data-theme={theme} data-skin={skin}>
      <style>{CSS_PLACES + CONVO_CSS + CSS_RUN}</style>
      <ConvoProfileLabel />
      <ForYou select={select} theme={theme} skin={skin} useDocumentPortal={useDocumentPortal} useDocumentViewport={useDocumentViewport} />
    </span>
  )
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
export function PlacePanel({ place, useTheme, select, setScheme, useDocumentPortal, useDocumentViewport }) {
  const { data, error } = useApp()
  useEffect(() => { appStore.ensure().catch(() => {}) }, [])
  const key = usePlacePath(place.id)
  const path = key.slice(key.indexOf('|') + 1)
  const theme = schemeOf(useTheme)
  const { skin, motion } = useLook()
  const youLook = { theme, setTheme: (t) => setScheme?.(t), skin, setSkin: lookStore.setSkin, motionPref: motion, setMotionPref: lookStore.setMotion, onRefresh: () => appStore.reload(), onClose: () => select?.(null) }
  return (
    <PlaceFrame place={place} useTheme={useTheme} select={select} extra={<PlaceSubnav place={place} select={select} />} useDocumentPortal={useDocumentPortal} useDocumentViewport={useDocumentViewport}>
      {!data && error ? <p className="hx-place-note" role="alert">{error}</p> : null}
      {!data && !error ? <div className="hx-loading"><span className="hx-pulse" /><span>Reading your search…</span></div> : null}
      {data ? (
        <MemoryRouter key={key} initialEntries={[path]}>
          <Follow place={place} select={select} />
          <Routes>
            <Route path="/roles" element={<JobsPage select={select} />} />
            <Route path="/roles/:tab" element={<JobsPage select={select} />} />
            <Route path="/t/:id" element={<JobPage select={select} />} />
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
