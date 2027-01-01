// Plan 047 (the drawing the owner picked, B): when Hax needs an answer it asks on the message box, where an answer is
// typed. Plan 059 gives the question the Kimi question card: topline and status, the real question, real choices,
// answer in the person's own words, and a quiet Not now.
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
  const ownWords = () => {
    setNote(null)
    if (typeof inputActions?.focus === 'function') inputActions.focus()
    else document.querySelector('[contenteditable="true"]')?.focus?.()
    setNote('Type your answer in the message box.')
  }
  return (
    <div className="hj-ask-shell">
      <section className="hj-ask" role="group" aria-label="Hax asks">
        <div className="hj-ask-top"><span>Hax's question<i aria-hidden="true">·</i>Hax</span><span className="hj-ask-status"><Icon name="wait" size={12} />Waiting for you</span></div>
        <h3 className="hj-ask-q">{show.question}</h3>
        <p className="hj-ask-sum">Choose an answer, or tell Hax in your own words.</p>
        <div className="hj-ask-choices">
          {show.options.map((option) => (
            <button key={option.label} type="button" className="hj-ask-choice" onClick={() => answer(option)}><span>{option.label}</span><Icon name="arrow" size={15} /></button>
          ))}
          <button type="button" className="hj-ask-own" onClick={ownWords}><Icon name="edit" size={15} />Answer in my own words</button>
        </div>
        <div className="hj-ask-foot"><button type="button" className="hj-ask-notnow" onClick={() => { setGone(show.key); write(null) }}>Not now</button></div>
        {note ? <p className="hj-ask-note" role="alert">{note}</p> : null}
      </section>
    </div>
  )
}
