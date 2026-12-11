/**
 * HaxJobs' composer bar (Plan 018 slice 4): the default occupant of 'conversation.composer.bar' in HaxJobs' own
 * conversation plugin, in place of DSH's coding-agent InputBar. Moved here from haxjobs-shell, where it overrode DSH's
 * bar at priority -1 (017h S1, 017j).
 *
 * Enter sends, Shift+Enter starts a new line, "/" anywhere outside a field focuses the box. In an open chat it drafts
 * and submits through the session's input actions, so queueing, steering and approvals behave as DSH's do. With no
 * chat open (the empty chat), the first message starts the home chat through the app: the bar sends one
 * `haxjobs:start-chat` window event with the text and a `respond(promise)` callback; haxjobs-shell answers it (the
 * /haxjobs/answer route, in the app's workspace, with the model) and opens the chat. Nothing else crosses over.
 */
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import css from './HaxComposer.module.css'

/** Name of the window event the empty chat's first message travels on. */
export const START_CHAT_EVENT = 'haxjobs:start-chat'

/** Detail of the start-chat event: the text, and the callback the app answers with. */
export interface StartChatDetail {
  readonly text: string
  respond(result: Promise<{ sessionId?: string }>): void
}

/** A draft can be sent when it has words and the bar is neither disabled nor blocked. */
export function composerReady(text: string, state: { disabled?: boolean, blocked?: unknown } = {}): boolean {
  return Boolean(String(text ?? '').trim()) && !state.disabled && !state.blocked
}

/** Ask the app to start the home chat with this text. Rejects when nothing in the page answers. */
export function startChat(text: string, target: EventTarget = window): Promise<{ sessionId?: string }> {
  let answered: Promise<{ sessionId?: string }> | undefined
  const detail: StartChatDetail = { text, respond: (result) => { answered = result } }
  target.dispatchEvent(new CustomEvent(START_CHAT_EVENT, { detail }))
  return answered ?? Promise.reject(new Error('Open a chat with Hax first.'))
}

interface InputActionsLike {
  setDraft(text: string): void
  submit(): void
}

/** Props this bar reads; the seat passes more, which it leaves alone. */
export interface HaxComposerProps {
  readonly sessionId?: string
  readonly inputActions?: InputActionsLike
  readonly variant?: 'hero' | 'composer'
  readonly disabled?: boolean
  readonly blocked?: { reason?: string }
  /** The composer's dock seat (Plan 029 B5): the live task strip draws above the bar. */
  readonly renderSlot?: (name: 'conversation.composer.dock', props: Record<string, unknown>) => ReactNode
}

export function HaxComposer({ sessionId, inputActions, variant, disabled, blocked, renderSlot }: HaxComposerProps) {
  const [text, setText] = useState('')
  const [starting, setStarting] = useState(false)
  const [startError, setStartError] = useState<string | null>(null)
  const box = useRef<HTMLTextAreaElement | null>(null)

  useEffect(() => {
    if (typeof document === 'undefined') return undefined
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(t?.tagName ?? '') || t?.isContentEditable) return
      if (box.current) { e.preventDefault(); box.current.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const start = async () => {
    const t = text.trim()
    if (!t || starting) return
    setStarting(true); setStartError(null)
    try {
      await startChat(t)
      setText('')
    } catch (error) {
      setStartError(String((error as Error)?.message ?? error))
    } finally {
      setStarting(false)
    }
  }

  const ready = sessionId ? composerReady(text, { disabled, blocked }) : Boolean(text.trim()) && !starting
  const send = () => {
    if (!sessionId) { void start(); return }
    if (!ready || !inputActions) return
    try {
      inputActions.setDraft(text.trim())
      inputActions.submit()
      setText('')
    } catch (error) {
      console.warn('haxjobs-conversation: could not send from the composer', error)
    }
  }
  // With no chat open DSH's shell calls the bar disabled (there is no chat to send to); this bar starts one, so there
  // disabled and blocked do not apply (the owner found the box greyed out in the empty chat, 2026-12-07).
  const off = sessionId ? Boolean(disabled) : false

  return (
    <div className={variant === 'hero' ? `${css.composer} ${css.hero}` : css.composer} data-haxjobs-composer="">
      {sessionId && renderSlot ? renderSlot('conversation.composer.dock', {}) : null}
      {sessionId && blocked
        ? <p className={css.note}>{blocked.reason ?? 'Wait a moment.'}</p>
        : (
          <div className={css.row}>
            <textarea
              ref={box}
              className={css.box}
              rows={1}
              value={text}
              placeholder="Tell Hax what you need"
              aria-label="Message Hax"
              disabled={off || starting}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            />
            <button type="button" className={css.send} disabled={!ready} onClick={send}>Send</button>
          </div>
        )}
      {startError ? <p className={css.note} role="alert">{startError}</p> : null}
      <p className={css.hint}>{starting ? 'Starting the chat with Hax…' : 'Enter sends, Shift+Enter starts a new line.'}</p>
    </div>
  )
}
