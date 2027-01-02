// Plan 041 S4: owner approvals happen in the app, not in Settings. Plan 059: the approval card itself now lives on the
// artifact shelf and sheet (ApprovalArtifact.jsx). This gate keeps only the read sheet for an application that was already sent: the
// answers and the send state, never a second approval surface.
import React, { useEffect, useState } from 'react'
import CSS_SETTINGS from './settings.css'
import { useV3, reloadV3 } from './store.js'
import { showUndo } from './undo.js'
import { SheetReader } from './SendSheet.jsx'
import { warnDue } from './needs-cards.js'
import { openAddress } from './SendCards.jsx'

const warned = new Set()

export function ApprovalGate() {
  const state = useV3()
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
    const openSheet = (event) => { if (event?.detail?.id) setReading(event.detail.id) }
    globalThis.addEventListener?.('haxjobs:open-sheet', openSheet)
    return () => { globalThis.removeEventListener?.('haxjobs:open-sheet', openSheet) }
  }, [])
  const leave = () => setReading(null)
  useEffect(() => {
    if (!read) return undefined
    const key = (event) => { if (event.key === 'Escape') { event.preventDefault(); leave() } }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [read])
  if (!read) return null
  const employer = read.employer ?? read.payload?.employer ?? 'this employer'
  const words = read.state === 'press_yourself'
    ? { title: `Your answers for ${employer}`, note: 'Check them, then press Submit on their site. Nothing here sends it.', actions: read.url ? [{ id: 'form', label: 'Open the form', primary: true, run: () => openAddress(read.url) }] : [] }
    : { title: `The answers for ${employer}`, note: 'What the card held.', actions: [] }
  return (
    <div className="hjs-scrim hjs-gate hj3" data-theme={state.theme} data-hj-theme={state.themeId} role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) leave() }}>
      <style>{CSS_SETTINGS}</style>
      <div className="hjs-gate-box sheet-wide"><SheetReader card={read} {...words} onClose={leave} /></div>
    </div>
  )
}

export default ApprovalGate
