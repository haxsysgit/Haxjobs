// Plan 047 (the drawing the owner picked, B): when Hax needs an answer it asks on the message box, where an answer is
// typed: the question, one or two buttons, and nothing said twice. It replaces the close box under the reply.
import React, { useEffect, useState } from 'react'
import { pageStyle } from './page-style.js'
import { ASK_STORE, nextAsk } from './ask-store.js'
import { personFolder, personKey } from './carry.js'
import { ownSession } from './sessions.js'
import { hasSessionDraft } from './rollover.js'
import { isHaxConversation } from './hax-header.js'
import { homeSession } from './store.js'
import { useHistoryReadOnly } from './history-context.js'
import { Icon } from './v3/icons.jsx'
import CSS from './ask-box.css'

const read = () => { try { return JSON.parse(globalThis.localStorage?.getItem(personKey(ASK_STORE)) ?? 'null') } catch { return null } }
const write = (v) => { try { if (v) globalThis.localStorage?.setItem(personKey(ASK_STORE), JSON.stringify(v)); else globalThis.localStorage?.removeItem(personKey(ASK_STORE)) } catch { /* storage may be off */ } }

export function AskBox({ useProjection, useSession, useSessions, useWorkspaces, sessionId: seat = null, inputActions }) {
  const plan = typeof useProjection === 'function' ? useProjection('haxjobs.plan') : undefined
  const told = typeof useSession === 'function' ? useSession((s) => s?.id ?? s?.sessionId ?? null) : null
  const sessionId = seat ?? told
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const history = useHistoryReadOnly()
  const [gone, setGone] = useState(null)
  const [note, setNote] = useState(null)
  const mine = !history && ownSession({ list, workspaces, folder: personFolder(), id: sessionId }) && isHaxConversation(sessionId, homeSession.chosen())
  const { show, keep } = mine ? nextAsk(plan, read()) : { show: null, keep: undefined }
  const kept = JSON.stringify(keep)
  useEffect(() => { if (mine && plan) write(keep ?? null) }, [mine, Boolean(plan), kept])
  useEffect(() => { setNote(null) }, [show?.key])
  if (!show || show.key === gone) return null
  pageStyle('hj-ask-css', CSS)
  const answer = (option) => {
    if (typeof inputActions?.setDraft !== 'function' || typeof inputActions.submit !== 'function') return
    // A button never throws away what the person has already typed or quoted.
    if (hasSessionDraft(globalThis.localStorage, sessionId) || document.querySelector('[data-composer-quote]')) {
      setNote('Send or clear your message first, then press the button.')
      return
    }
    setGone(show.key)
    write(null)
    inputActions.setDraft(option.reply)
    inputActions.submit()
  }
  return (
    <div className="hj-ask" role="group" aria-label="Hax asks">
      <p className="hj-ask-q">{show.question}</p>
      <div className="hj-ask-acts">
        {show.options.map((option, i) => (
          <button key={option.label} type="button" className={i === 0 ? 'is-first' : ''} onClick={() => answer(option)}>{option.label}</button>
        ))}
        <button type="button" className="hj-ask-close" aria-label="Not now" title="Not now" onClick={() => { setGone(show.key); write(null) }}><Icon name="close" size={13} /></button>
      </div>
      {note ? <p className="hj-ask-note" role="alert">{note}</p> : null}
    </div>
  )
}
