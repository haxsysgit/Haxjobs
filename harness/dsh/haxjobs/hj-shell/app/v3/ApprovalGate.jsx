// Plan 041 S4: owner approvals happen in the app, not in Settings. When Hax needs a yes, one modal ApprovalCard appears
// over the current place (Hax or wherever the person is). A press outside it, or Escape, leaves it waiting in Needs you. A
// setting Hax asked to change holds nothing up, so it only ever waits there. Settings
// only carries approval rules, active grants and history. Choosing Allow calls the host owner route; the card writes
// nothing itself. An email or a message has its own card, ComposeCard. An email Hax wrote opens by itself only in the chat
// they are having about it; written while they are elsewhere, it waits in Needs you.
import React, { useEffect, useRef, useState } from 'react'
import CSS_SETTINGS from './settings.css'
import { useV3, reloadV3 } from './store.js'
import { approvalOwner } from '../live.js'
import { showUndo } from './undo.js'
import { ApprovalCard } from './ApprovalCard.jsx'
import { ComposeCard } from './ComposeCard.jsx'
import { isCompose, opensItself } from './compose.js'
import { SheetReader } from './SendSheet.jsx'
import { clock, warnDue } from './needs-cards.js'
import { openAddress } from './SendCards.jsx'
import { decidedWords } from './NeedsYou.jsx'

/** Requests the person has left for later. Kept here so another page does not open them again. */
const later = new Set()
/** Emails already opened, so one stays open while it is being read. */
const opened = new Set()
/** Cards already warned about, so each gets one warning. */
const warned = new Set()

export function ApprovalGate({ inChat = false }) {
  const state = useV3()
  const [chosen, setChosen] = useState(null)
  const [, redraw] = useState(0)
  const pending = (state.data.approvals?.pending ?? []).filter((r) => !later.has(r.id) && !r.payload?.setting && (opened.has(r.id) || opensItself(r, { inChat })))
  const request = state.settingsOpen ? null : pending.find((r) => r.id === chosen) ?? pending[0]
  if (request) opened.add(request.id)
  // A card that runs out while it is being read stays on screen and says so, with the answers still there.
  const shown = useRef(null)
  if (request) shown.current = request
  const ranOut = !request && ['submit', 'declaration'].includes(shown.current?.type) && Date.parse(shown.current?.expires_at) <= Date.now() ? shown.current : null
  const [reading, setReading] = useState(null)
  const read = reading ? (state.data.approvals?.sends ?? []).find((c) => c.request_id === reading) : null
  const sending = (state.data.approvals?.sends ?? []).some((c) => c.state === 'sending')
  // The approvals are read often enough for a card to move on by itself: sending to sent, waiting to ran out.
  useEffect(() => {
    const timer = setInterval(() => {
      reloadV3(['approvals']).catch(() => {})
      for (const due of warnDue(state.data.approvals?.pending, new Date(), warned)) {
        warned.add(due.id)
        showUndo({ text: due.text })
        try { if (globalThis.Notification?.permission === 'granted') new globalThis.Notification('HaxJobs', { body: due.text }) } catch { /* the card still says it */ }
      }
    }, sending ? 4000 : 15000)
    return () => clearInterval(timer)
  }, [sending, state.data.approvals])
  useEffect(() => {
    const open = (event) => { const id = event?.detail?.id; if (id) { later.delete(id); opened.add(id); setReading(null); setChosen(id); redraw((n) => n + 1) } }
    const openSheet = (event) => { if (event?.detail?.id) setReading(event.detail.id) }
    globalThis.addEventListener?.('haxjobs:open-card', open)
    globalThis.addEventListener?.('haxjobs:open-sheet', openSheet)
    return () => { globalThis.removeEventListener?.('haxjobs:open-card', open); globalThis.removeEventListener?.('haxjobs:open-sheet', openSheet) }
  }, [])
  const leave = () => { if (request) later.add(request.id); shown.current = null; setReading(null); redraw((n) => n + 1) }
  const up = Boolean(request || ranOut || read)
  useEffect(() => {
    if (!up) return undefined
    const key = (event) => { if (event.key === 'Escape') { event.preventDefault(); leave() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [request?.id, up])
  if (!up) return null
  const decide = async (req, decision, extra = null) => {
    const out = await approvalOwner({ action: 'decide', request_id: req.id, decision, ...(extra || {}) })
    shown.current = null
    await reloadV3(['approvals', 'foryou', 'today', 'hub'])
    showUndo({ text: decidedWords(req, decision, out) })
    // After a yes to send, the queue shows it going, with Stop.
    if (decision === 'allow' && req.type === 'submit') globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-needs'))
  }
  const askAgain = async (id) => {
    try {
      const out = await approvalOwner({ action: 'ask_again', request_id: id })
      showUndo({ text: out.told ? 'Asked Hax to check the form. A new card will follow.' : 'Hax could not be told. Ask it in the chat to check the form again.' })
    } catch (e) { showUndo({ text: String(e?.message ?? e) }) }
    leave()
    reloadV3(['approvals']).catch(() => {})
  }
  if (read || ranOut) {
    const card = read ?? ranOut
    const employer = card.employer ?? card.payload?.employer ?? 'this employer'
    const words = ranOut
      ? { title: ranOut.type === 'declaration' ? 'Nothing was ticked' : 'Nothing was sent', note: `Ran out at ${clock(ranOut.expires_at)}. You can still read the answers below.`, actions: [{ id: 'again', label: 'Ask me again', primary: true, run: () => askAgain(ranOut.id) }] }
      : read.state === 'press_yourself' ? { title: `Your answers for ${employer}`, note: 'Check them, then press Submit on their site. Nothing here sends it.', actions: read.url ? [{ id: 'form', label: 'Open the form', primary: true, run: () => openAddress(read.url) }] : [] }
        : { title: `The answers for ${employer}`, note: 'What the card held.', actions: [] }
    return (
      <div className="hjs-scrim hjs-gate hj3" data-theme={state.theme} data-hj-theme={state.themeId} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) leave() }}>
        <style>{CSS_SETTINGS}</style>
        <div className="hjs-gate-box sheet-wide"><SheetReader card={card} {...words} onClose={leave} /></div>
      </div>
    )
  }
  return (
    <div className="hjs-scrim hjs-gate hj3" data-theme={state.theme} data-hj-theme={state.themeId} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) leave() }}>
      <style>{CSS_SETTINGS}</style>
      <div className={`hjs-gate-box${isCompose(request) ? ' wide' : ''}${request.sheet ? ' sheet-wide' : ''}${['sign_in', 'signup'].includes(request.type) ? ' compact' : ''}`}>
        {pending.length > 1 ? <div className="hjs-gate-count">1 of {pending.length} waiting for you</div> : null}
        {isCompose(request) ? <ComposeCard key={request.id} request={request} onLeave={leave} />
          : <ApprovalCard key={request.id} request={request} onAsked={() => { leave(); showUndo({ text: 'Asked Hax to change it. A new card will follow.' }) }} onAllow={(r, extra) => decide(r, 'allow', extra)} onDecline={(r) => decide(r, 'decline')} />}
        {isCompose(request) ? null : <p className="hjs-gate-note">Answer later in <b>Needs you</b>. Nothing happens until you choose.</p>}
      </div>
    </div>
  )
}

export default ApprovalGate
