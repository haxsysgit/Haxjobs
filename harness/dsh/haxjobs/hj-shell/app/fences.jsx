// Plan 033: HaxJobs' views for Hax's fence languages in DSH's chat markdown. Each language is registered as a layer
// on `conversation.chat.markdown.fence`; the layer omits `children`, so the raw code block never shows for our
// languages (DSH's own math, diff and patch layers keep working). The views read /haxjobs/read through the v3 store,
// open places through the v3 store, and send a choice through the app's answer route.
// Also registers one quiet style host in the composer dock: it injects the scoped v3 chat CSS and decorates the
// transcript with the turn clock and plain-code markers (read-only DOM attributes; DSH's React tree is untouched).
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Icon, Mark } from './v3/icons.jsx'
import { useV3, loadV3, reloadV3, goPlace, openJob } from './v3/store.js'
import { useHistoryReadOnly } from './history-context.js'
import { nodeDaysFromChatSnapshot, setCurrentDays, clearCurrentDays, decorateDayDividers } from './day-dividers.js'
import { forYouCount } from './places.js'
import { homeSession } from './store.js'
import { sendReply } from './live.js'
import {
  FENCE_REGISTER_KEYS, FENCE_LABELS, canonicalFence, parseFence, roleTitleFrom, roleChipsFrom,
  scheduleItems, tailTimeFromText, isPlainCodeLabel, fallbackExcerpt,
} from './fences.js'
import CSS_CHAT from './v3/chat.css'
import CSS_FENCES from './v3/fences.css'
import CSS_RUN from './run.css'

const openForYou = () => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-foryou')) } catch { /* ignore */ } }
const openJobs = () => { goPlace('hj-jobs') }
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

function RoleRow({ id, title, chips, onOpen }) {
  return (
    <button type="button" className="hjf-row" onClick={() => onOpen(id)}>
      <span className="hjf-row-main">
        <span className="hjf-row-title">{title}</span>
        {chips.length ? <span className="hjf-row-chips">{chips.map((chip) => <span className="hjf-chip" key={chip}>{chip}</span>)}</span> : null}
      </span>
      <Icon name="chevR" size={13} />
    </button>
  )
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
    if (kind === 'today' || kind === 'deck') reloadV3(['foryou', 'today']).catch(() => {})
  }, [kind])

  if (!parsed) return <FallbackCard lang={lang} code={code} />
  if (!parsed.ok && kind !== 'schedule') {
    if (kind === 'choice') return <ChoiceCard parsed={parsed} sessionId={sessionId} code={code} />
    return <FallbackCard lang={lang} code={code} />
  }

  if (kind === 'choice') return <ChoiceCard parsed={parsed} sessionId={sessionId} code={code} />

  if (kind === 'today' || kind === 'deck') {
    const ready = data.foryou != null
    const counts = forYouCount(data.foryou)
    const title = kind === 'today' ? 'For you' : 'What needs you'
    const urgent = counts.urgent > 0 ? `, ${counts.urgent} urgent` : ''
    const unread = counts.unread > 0 ? `, ${counts.unread} unread` : ''
    const text = !ready
      ? 'Opening For you…'
      : counts.items === 0
        ? 'Nothing is waiting on you right now.'
        : `${counts.items} ${counts.items === 1 ? 'thing needs' : 'things need'} you${urgent}${unread}.`
    return (
      <div className="hjf hjf-card hjf-deck" data-hj-fence={kind}>
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="tray" size={15} /></span>
          <span className="hjf-title">{title}</span>
          {ready ? <span className={`hjf-count${counts.urgent ? ' is-urgent' : ''}`} aria-label={`${counts.items} in For you`}>{counts.items}</span> : null}
        </div>
        <p className="hjf-note">{text}</p>
        {parsed.ids?.length ? <p className="hjf-note">Hax picked {parsed.ids.length} for you.</p> : null}
        <div className="hjf-acts">
          <button type="button" className="hjf-btn primary" onClick={openForYou}>Open For you <Icon name="arrow" size={12} /></button>
          <button type="button" className="hjf-btn quiet" onClick={openJobs}>See Jobs</button>
        </div>
      </div>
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
        <p className="hjf-note">Hax will look again at the next watch, in the morning and the evening.</p>
        <div className="hjf-acts">
          <button type="button" className="hjf-btn ghost" onClick={openJobs}>See Jobs <Icon name="arrow" size={12} /></button>
        </div>
      </div>
    )
  }

  if (kind === 'roles') {
    const ids = parsed.ids ?? []
    return (
      <div className="hjf hjf-card hjf-roles" data-hj-fence="roles">
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="jobs" size={15} /></span>
          <span className="hjf-title">{parsed.title || 'Roles worth a look'}</span>
        </div>
        <div className="hjf-list">
          {ids.map((id) => (
            <RoleRow key={id} id={id} title={roleTitleFrom(data, id)} chips={roleChipsFrom(data, id)} onOpen={openJobId} />
          ))}
        </div>
        <div className="hjf-acts">
          <button type="button" className="hjf-btn quiet" onClick={openJobs}>Open Jobs</button>
        </div>
      </div>
    )
  }

  if (kind === 'role') {
    const ids = parsed.ids ?? []
    const first = ids[0] ?? ''
    const title = parsed.title || roleTitleFrom(data, first) || first
    if (ids.length > 1) {
      return (
        <div className="hjf hjf-card hjf-role" data-hj-fence="role">
          <div className="hjf-head">
            <span className="hjf-ic" aria-hidden="true"><Icon name="jobs" size={15} /></span>
            <span className="hjf-title">{parsed.title || 'Where these stand'}</span>
          </div>
          <div className="hjf-list">
            {ids.map((id) => (
              <RoleRow key={id} id={id} title={roleTitleFrom(data, id)} chips={roleChipsFrom(data, id)} onOpen={openJobId} />
            ))}
          </div>
          <div className="hjf-acts">
            <button type="button" className="hjf-btn quiet" onClick={openJobs}>Open Jobs</button>
          </div>
        </div>
      )
    }
    return (
      <div className="hjf hjf-card hjf-role" data-hj-fence="role">
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="jobs" size={15} /></span>
          <span className="hjf-title">{title}</span>
        </div>
        <p className="hjf-note">One role and where it stands. Open it for the check, the facts and the papers.</p>
        <div className="hjf-acts">
          <button type="button" className="hjf-btn primary" onClick={() => openJobId(first)}>Open the job <Icon name="arrow" size={12} /></button>
          <button type="button" className="hjf-btn quiet" onClick={openJobs}>Open Jobs</button>
        </div>
      </div>
    )
  }

  if (kind === 'preview') {
    const id = parsed.id ?? ''
    const title = roleTitleFrom(data, id) || roleTitleFrom(data, '') || id
    const group = parsed.group ? { cv: 'CV', answers: 'Answers', message: 'Message' }[parsed.group] : ''
    return (
      <div className="hjf hjf-card hjf-preview" data-hj-fence="preview">
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="eye" size={15} /></span>
          <span className="hjf-title">What would go out</span>
        </div>
        <div className="hjf-sub">{title}{group ? ` · ${group}` : ''}</div>
        <p className="hjf-note">Values only, with every line traced in A job.</p>
        <div className="hjf-acts">
          <button type="button" className="hjf-btn primary" onClick={() => openJobId(id)}>Open the job <Icon name="arrow" size={12} /></button>
          <button type="button" className="hjf-btn quiet" onClick={openJobs}>Open Jobs</button>
        </div>
      </div>
    )
  }

  if (kind === 'pack') {
    const id = parsed.id ?? ''
    const title = parsed.title || roleTitleFrom(data, id) || id
    return (
      <div className="hjf hjf-card hjf-pack" data-hj-fence="pack">
        <div className="hjf-head">
          <span className="hjf-ic" aria-hidden="true"><Icon name="shield" size={15} /></span>
          <span className="hjf-title">Checked and packed</span>
        </div>
        <div className="hjf-sub">{title}</div>
        <p className="hjf-note">The check, the score and the pieces are in A job.</p>
        <div className="hjf-acts">
          <button type="button" className="hjf-btn primary" onClick={() => openJobId(id)}>Open the job <Icon name="arrow" size={12} /></button>
          <button type="button" className="hjf-btn quiet" onClick={openJobs}>Open Jobs</button>
        </div>
      </div>
    )
  }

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

/** Read-only DOM decoration for the Hax transcript: the turn clock on Hax's replies and plain-code markers. */
export function decorateHaxChat(doc = document) {
  try {
    if (!doc || typeof doc.querySelectorAll !== 'function') return
    const replies = doc.querySelectorAll('[data-chat-flow-kind="assistant-step"][data-chat-group-part="response"]')
    for (const item of replies) {
      const turn = item.getAttribute('data-chat-turn')
      if (!turn) continue
      let tail = null
      // Turn numbers restart in each session, and the joined thread shows several sessions: look in this one's column.
      const scope = (typeof item.closest === 'function' && item.closest('[data-chat-flow]')) || doc
      try { tail = scope.querySelector(`[data-chat-flow-kind="turn-tail"][data-chat-turn="${turn.replace(/"/g, '')}"]`) } catch { tail = null }
      const clock = tail ? tail.querySelector('[data-clock="end"]') : null
      const time = tailTimeFromText(clock ? clock.textContent : '')
      if (time && item.getAttribute('data-hj-time') !== time) item.setAttribute('data-hj-time', time)
      else if (!time && item.hasAttribute('data-hj-time')) item.removeAttribute('data-hj-time')
    }
    for (const wrap of doc.querySelectorAll('[data-code-wrap]')) {
      const heading = wrap.querySelector('[data-code-block-banner] [class*="language"]')
      const plain = isPlainCodeLabel(heading ? heading.textContent : '')
      if (plain && !wrap.hasAttribute('data-hj-plain')) wrap.setAttribute('data-hj-plain', '')
      else if (!plain && wrap.hasAttribute('data-hj-plain')) wrap.removeAttribute('data-hj-plain')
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
  return <style data-hj-chat-style>{CSS_CHAT + CSS_FENCES + CSS_RUN}</style>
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
