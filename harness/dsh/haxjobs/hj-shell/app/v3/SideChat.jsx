// Plan 047 S4: Hax beside the page. The real chat view (cards, questions, what Hax is doing) in a column the page makes
// room for, so the person can read, ask and carry on. It stays open from page to page and is put away in Hax's own chat.
import React, { useEffect, useRef, useState } from 'react'
import CSS_SIDE from './side.css'
import { Icon, Mark } from './icons.jsx'
import { reloadV3, useV3 } from './store.js'
import { sideChat, useSide } from './side.js'
import { holdTalkLook } from '../talk-look.js'
import CSS_TOKENS from '../hax-tokens.css'

/** Holds the open side chat's session while it is on screen, and lets it go after the next one is drawn. */
function useHeld(id, known, retain) {
  const [held, setHeld] = useState(null)
  const last = useRef(null)
  useEffect(() => {
    if (!id || !known) return
    let ref = null
    try { ref = retain(id) } catch (e) { console.warn('haxjobs: could not open the side chat', e); return }
    const before = last.current
    last.current = ref
    setHeld({ id, ref })
    if (before) setTimeout(() => before.release?.(), 0)
  }, [id, known, retain])
  useEffect(() => () => { last.current?.release?.() }, [])
  return held?.id === id ? held.ref : null
}

export function SideChat({ usePanelInfo, useSessions, SessionProvider, renderSlot, retain }) {
  const active = usePanelInfo((s) => s?.activePanelId ?? null)
  const { chat, page, loaded } = useSide()
  const here = typeof active === 'string' && active.startsWith('hj-') && active !== 'hj-hax'
  const shown = Boolean(here && chat)
  useEffect(() => { sideChat.setPage(here) }, [here])
  useEffect(() => { if (!loaded) sideChat.load().catch((e) => console.warn('haxjobs: the side chats could not be read', e)) }, [loaded])
  useEffect(() => {
    const root = document.documentElement
    if (!shown) return undefined
    root.dataset.hjSide = 'open'
    return () => { delete root.dataset.hjSide }
  }, [shown])
  return shown && page ? <SidePanel chat={chat} useSessions={useSessions} SessionProvider={SessionProvider} renderSlot={renderSlot} retain={retain} /> : null
}

function SidePanel({ chat, useSessions, SessionProvider, renderSlot, retain }) {
  const v3 = useV3(), { chats } = useSide()
  const known = useSessions((s) => Boolean(s?.byId?.[chat.sessionId]))
  const ref = useHeld(chat.sessionId, known, retain)
  useEffect(() => holdTalkLook(), [])
  // Hax may have changed what the page shows: it is read again when an answer ends.
  const running = useSessions((s) => s?.byId?.[chat.sessionId]?.running === true), was = useRef(running)
  useEffect(() => {
    if (was.current && !running) reloadV3(['you', 'plan', 'foryou', 'approvals', 'today', 'jobs', 'jobsNew', 'jobteam', 'team']).catch((e) => console.warn('haxjobs: the page could not be read again', e))
    was.current = running
  }, [running])
  return (
    <aside className="hj3 hj-side" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-ask-ignore="true" aria-label={`Hax, about ${chat.label}`}>
      <style>{CSS_SIDE + CSS_TOKENS}</style>
      <header className="hj-side-head">
        <Mark size={22} />
        <div className="hj-side-title">
          <h2>Hax</h2>
          {chats.length > 1 ? (
            <select value={chat.sessionId} aria-label="Side chats today" onChange={(e) => { const next = chats.find((c) => c.sessionId === e.target.value); if (next) sideChat.open(next) }}>
              {chats.map((c) => <option key={c.sessionId} value={c.sessionId}>{c.label}</option>)}
            </select>
          ) : <p title={chat.label}>{chat.label}</p>}
        </div>
        <button type="button" className="iconbtn" onClick={() => sideChat.close()} aria-label="Close the side chat"><Icon name="close" size={14} /></button>
      </header>
      <div className="hj-side-body">
        {ref ? <SessionProvider session={ref}>{renderSlot('hj-side.chat', {})}</SessionProvider> : <p className="hj-side-wait" role="status">Opening the chat</p>}
      </div>
    </aside>
  )
}

/** The chat itself: the same view as Hax's own, without its header. A side chat always starts with a question. */
export function SideChatView({ renderFactorySlot }) {
  return renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false, onWorkspaceSelected: () => {} }, { slots: {} })
}
