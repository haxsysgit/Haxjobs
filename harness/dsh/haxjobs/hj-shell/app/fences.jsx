// Plan 033: HaxJobs' views for Hax's fence languages in DSH's chat markdown. Each language is registered as a layer
// on `conversation.chat.markdown.fence`; the layer omits `children`, so the raw code block never shows for our
// languages (DSH's own math, diff and patch layers keep working). The views read /haxjobs/read through the v3 store,
// open places through the v3 store, and send a choice through the app's answer route.
// Also registers one quiet style host in the composer dock: it injects the scoped v3 chat CSS and decorates the
// transcript with the turn clock and plain-code markers (read-only DOM attributes; DSH's React tree is untouched).
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from './v3/icons.jsx'
import { useV3, loadV3, reloadV3, openJob } from './v3/store.js'
import { useHistoryReadOnly } from './history-context.js'
import { nodeDaysFromChatSnapshot, setCurrentDays, clearCurrentDays, decorateDayDividers } from './day-dividers.js'
import { forYouCount } from './places.js'
import { homeSession } from './store.js'
import { sendReply } from './live.js'
import {
  FENCE_REGISTER_KEYS, FENCE_LABELS, canonicalFence, parseFence,
  scheduleItems, isPlainCodeLabel, fallbackExcerpt, knownRoleTitleFrom,
} from './fences.js'
import { shapeForyou } from './foryou.js'
import { needWhy } from './v3/NeedsYou.jsx'
import { plainWords } from './v3/plain.js'
import { LegacyPlanLine, QuestionsCard } from './plan.jsx'
import CSS_CHAT from './v3/chat.css'
import CSS_FENCES from './v3/fences.css'
import CSS_RUN from './run.css'
import CSS_PLAN from './plan.css'

const openForYou = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-foryou')) } catch { /* ignore */ } }
const openJobId = (id) => { if (id) openJob(id) }

/** The calm placeholder shown while Hax's fence is still streaming: no raw code, no jump. */
function PendingCard({ label }) {
  return (
    <div className="hjf hjf-card hjf-pending" role="status" aria-live="polite" aria-busy="true">
      <span className="hjf-pending-dot" aria-hidden="true" />
      <span>Hax is writing {label}…</span>
    </div>
  )
}

/** A safe fallback card when a settled fence has nothing a view can read: still no DSH code block. */
function FallbackCard({ lang, code }) {
  const label = FENCE_LABELS[canonicalFence(lang) ?? ''] ?? 'Hax'
  const excerpt = fallbackExcerpt(code)
  return (
    <div className="hjf hjf-card hjf-fallback" data-hj-fence-fallback={lang || undefined}>
      <div className="hjf-head">
        <span className="hjf-ic" aria-hidden="true"><Icon name="guide" size={15} /></span>
        <span className="hjf-title">This {label} block could not be read</span>
      </div>
      {excerpt ? <p className="hjf-note">{excerpt}</p> : null}
    </div>
  )
}

const QuietLine = ({ action = null, children }) => <div className="hjp-fold" data-hj-live=""><span className="hjp-said">{children}</span>{action}</div>
const QuietLink = ({ children, ...props }) => <button type="button" className="hjp-link" {...props}>{children}</button>

/**
 * Plan 059 slice 3D: an earlier job or pack block in the transcript. Jobs now live in the turn as one-off artifact cards;
 * old messages keep one quiet line naming the real job when the reads know it, with a real Open job link, never the old
 * card. It matches the quiet LegacyPlanLine shape.
 */
export function LegacyJobLine({ ids = [], title = '' }) {
  const { data, errors } = useV3()
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).map((id) => String(id ?? '').trim()).filter(Boolean))]
  if (!data.roles && !data.today && !errors.roles && !errors.today) return <QuietLine>Opening the job…</QuietLine>
  const known = list.map((id) => ({ id, label: knownRoleTitleFrom(data, id) })).filter((row) => row.label)
  const first = known[0] ?? null
  const named = first?.label || String(title ?? '').trim()
  const target = first?.id || list[0] || ''
  const more = list.length > 1 ? list.length - 1 : 0
  const open = target ? <QuietLink onClick={() => openJobId(target)}>Open job</QuietLink> : null
  if (!named) return <QuietLine action={open}>A job from earlier in our talk</QuietLine>
  return (
    <QuietLine action={open}>
      {more ? 'Jobs' : 'Job'}: <b>{named}</b>{more ? ` and ${more} more` : ''}
    </QuietLine>
  )
}

/** A fence layer must never let an error reach DSH's boundary, which would fall back to the raw code block. */
class FenceBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.warn('haxjobs: a fence view failed and fell back', error) }
  render() {
    if (this.state.failed) return <FallbackCard lang={this.props.lang} code={this.props.code} />
    return this.props.children
  }
}

function ChoiceCard({ parsed, sessionId, code }) {
  const readOnly = useHistoryReadOnly()
  const [sending, setSending] = useState(null)
  const [sent, setSent] = useState(null)
  const [error, setError] = useState(null)
  const options = parsed.options ?? []
  const send = async (option) => {
    if (sending || sent) return
    const target = typeof sessionId === 'string' && sessionId.trim() ? sessionId.trim() : homeSession.chosen()
    if (!target) { setError('The chat is not ready yet. Try again in a moment.'); return }
    setError(null); setSending(option)
    try {
      await sendReply(option, target)
      setSent(option)
    } catch (err) {
      console.warn('haxjobs: could not send the choice', err)
      setError('That did not send. Try again.')
    } finally { setSending(null) }
  }
  return (
    <div className="hjf hjf-card hjf-choice" data-hj-fence="choice">
      <div className="hjf-head">
        <span className="hjf-ic" aria-hidden="true"><Icon name="quote" size={15} /></span>
        <span className="hjf-title">{parsed.question || 'Pick one, and Hax carries on'}</span>
      </div>
      <div className="hjf-choices" role="group" aria-label={parsed.question || 'Choose a reply to send Hax'}>
        {options.map((option) => (
          <button key={option} type="button" className="hjf-btn ghost" disabled={Boolean(sending) || Boolean(sent) || readOnly}
            aria-pressed={sent === option} onClick={readOnly ? undefined : () => send(option)}>
            {sending === option ? 'Sending…' : option}
          </button>
        ))}
      </div>
      {sent ? <p className="hjf-sent" role="status">Sent: {sent}</p> : null}
      {error ? <p className="hjf-alert" role="alert">{error}</p> : null}
      {!options.length ? <p className="hjf-note">{fallbackExcerpt(code) || 'Hax sent a choice block with no answers.'}</p> : null}
    </div>
  )
}

function FenceView({ lang, code, meta, sessionId }) {
  const state = useV3()
  const data = state.data
  const parsed = useMemo(() => parseFence(lang, code, meta), [lang, code, meta])
  const kind = parsed?.kind ?? ''
  useEffect(() => { loadV3().catch(() => {}) }, [])
  useEffect(() => {
    if (['strategy', 'strategies', 'improve'].includes(kind)) reloadV3(['plan']).catch(() => {})
    if (kind === 'today' || kind === 'deck') reloadV3(['foryou', 'today']).catch(() => {})
  }, [kind])

  if (!parsed) return <FallbackCard lang={lang} code={code} />
  if (!parsed.ok && kind !== 'schedule') {
    if (kind === 'choice') return <ChoiceCard parsed={parsed} sessionId={sessionId} code={code} />
    return <FallbackCard lang={lang} code={code} />
  }

  if (kind === 'choice') return <ChoiceCard parsed={parsed} sessionId={sessionId} code={code} />
  if (kind === 'strategy') return <LegacyPlanLine id={parsed.id} />
  if (kind === 'strategies') return <LegacyPlanLine />
  if (kind === 'improve') return <QuestionsCard ids={parsed.ids} />

  if (kind === 'today' || kind === 'deck') {
    const counts = forYouCount(data.foryou)
    const all = data.foryou ? shapeForyou(data.foryou).needsActive ?? [] : []
    const chosen = parsed.ids?.length ? all.filter((n) => parsed.ids.includes(n.id) || parsed.ids.includes(n.app_id)) : []
    const needs = (chosen.length ? chosen : all).slice(0, 4)
    const more = counts.items - needs.length
    return (
      <section className="hjf hjf-card hjj hjj-list" data-hj-live="" data-hj-fence={kind} data-hj-card="needs" aria-label="What needs you">
        <h3>{data.foryou == null ? 'Reading what needs you…' : needs.length ? 'What needs you' : 'Nothing needs you right now'}</h3>
        {needs.length ? (
          <ul>{needs.map((n) => (
            <li key={n.id}><button type="button" className="hjj-row" onClick={() => (n.app_id ? openJobId(n.app_id) : openForYou())}>
              <span><b>{plainWords(n.title || n.work || '')}</b><em>{needWhy(n)}</em></span>
              {n.when ? <i className={n.urgent ? 'is-soon' : undefined}>{n.when}</i> : null}<Icon name="chevR" size={13} />
            </button></li>
          ))}</ul>
        ) : null}
        {needs.length ? <div className="hjj-foot"><p>{more > 0 ? `and ${more} more` : ''}</p><button type="button" className="hjf-btn ghost" onClick={openForYou}>Go through them</button></div> : null}
      </section>
    )
  }

  if (kind === 'schedule') {
    const days = parsed.days ?? 2
    const rows = scheduleItems(data, days)
    return (
      <div className="hjf hjf-card hjf-schedule" data-hj-fence="schedule">
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="clock" size={15} /></span>
          <span className="hjf-title">The next {days} {days === 1 ? 'day' : 'days'}</span>
        </div>
        {rows.length ? (
          <div className="hjf-list">
            {rows.map((row) => (
              <button key={row.key} type="button" className="hjf-row" onClick={() => openJobId(row.app_id)} disabled={!row.app_id}>
                <span className="hjf-row-main">
                  <span className="hjf-row-title">{row.title}</span>
                  {row.when ? <span className="hjf-row-when">{row.when}</span> : null}
                </span>
                {row.app_id ? <Icon name="chevR" size={13} /> : null}
              </button>
            ))}
          </div>
        ) : (
          <p className="hjf-note">Nothing due in the next {days} {days === 1 ? 'day' : 'days'}.</p>
        )}
      </div>
    )
  }

  // Jobs and packs now draw as one-off artifact cards in the turn. Old fences keep one quiet line with a real Open job
  // link and never draw the old card.
  if (kind === 'roles' || kind === 'role') return <LegacyJobLine ids={parsed.ids ?? []} />
  if (kind === 'preview') return <LegacyJobLine ids={[parsed.id]} />
  if (kind === 'pack') return <LegacyJobLine ids={[parsed.id]} title={parsed.title} />

  return <FallbackCard lang={lang} code={code} />
}

/** The registered layer component: streaming shows a placeholder, settled fences render a v3 card, failures fall back safely. */
export function HaxFence(props) {
  const { lang, code, meta, streaming, sessionId } = props
  const label = FENCE_LABELS[canonicalFence(lang) ?? ''] ?? 'this'
  return (
    <FenceBoundary lang={lang} code={code}>
      {streaming ? <PendingCard label={label} /> : <FenceView lang={lang} code={code} meta={meta} sessionId={sessionId} />}
    </FenceBoundary>
  )
}

/** Read-only DOM decoration for the Hax transcript: plain-code markers. */
export function decorateHaxChat(doc = document) {
  try {
    if (!doc || typeof doc.querySelectorAll !== 'function') return
    for (const wrap of doc.querySelectorAll('[data-code-wrap]')) {
      const heading = wrap.querySelector('[data-code-block-banner] [class*="language"]')
      const plain = isPlainCodeLabel(heading ? heading.textContent : '')
      if (plain && !wrap.hasAttribute('data-hj-plain')) wrap.setAttribute('data-hj-plain', '')
      else if (!plain && wrap.hasAttribute('data-hj-plain')) wrap.removeAttribute('data-hj-plain')
    }
    // DSH writes an earlier day's time as "12/23 18:25". The day already has its own line above, so only the time shows.
    for (const el of doc.querySelectorAll('[data-chat-flow] [data-clock] span')) {
      const time = /^\d{1,4}\/\d{1,2}(?:\/\d{1,2})? (\d{2}:\d{2})$/.exec(el.childElementCount ? '' : el.textContent)?.[1]
      if (time && el.getAttribute('data-hj-time') !== time) el.setAttribute('data-hj-time', time)
    }
    decorateDayDividers(doc)
  } catch (error) { console.warn('haxjobs: could not decorate the chat', error) }
}

/** The quiet style host in the composer dock: injects the scoped v3 transcript and fence CSS once per conversation. */
export function HaxChatStyle({ useChat } = {}) {
  const frame = useRef(0)
  const snapshot = typeof useChat === 'function' ? useChat((s) => s) : null
  useEffect(() => {
    setCurrentDays(nodeDaysFromChatSnapshot(snapshot))
    if (typeof document !== 'undefined') decorateDayDividers(document)
  }, [snapshot])
  useEffect(() => {
    decorateHaxChat()
    if (typeof MutationObserver !== 'function' || typeof document === 'undefined') return undefined
    const target = document.querySelector('[data-conversation-content]') || document.body
    if (!target) return undefined
    const run = () => {
      if (frame.current) return
      frame.current = requestAnimationFrame(() => { frame.current = 0; decorateHaxChat() })
    }
    const observer = new MutationObserver(run)
    observer.observe(target, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class'] })
    return () => {
      observer.disconnect()
      if (frame.current) { cancelAnimationFrame(frame.current); frame.current = 0 }
      clearCurrentDays()
    }
  }, [])
  return <style data-hj-chat-style>{CSS_CHAT + CSS_FENCES + CSS_RUN + CSS_PLAN}</style>
}

/**
 * Register Hax's fence layers and the style host on the app's ctx. The root adds one import and one call:
 *   import { registerFences } from './fences.jsx'
 *   registerFences(ctx)
 */
export function registerFences(ctx) {
  for (const lang of FENCE_REGISTER_KEYS) {
    ctx.effect(() => ctx.slots.inject('conversation.chat.markdown.fence', () => ctx.slots.register({
      name: 'conversation.chat.markdown.fence', key: lang, id: `haxjobs-fence-${lang}`,
    }, HaxFence)))
  }
  ctx.effect(() => ctx.slots.inject('conversation.input.dock', () => ctx.slots.register({
    name: 'conversation.input.dock', id: 'hj-chat-style', order: 5,
  }, HaxChatStyle)))
}

export default { registerFences, HaxFence, HaxChatStyle, decorateHaxChat }
