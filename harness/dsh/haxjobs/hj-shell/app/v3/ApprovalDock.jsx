// Plan 059: pending owner approvals and drafts sit inline above the conversation's message box. The binding action
// still waits for the host's own grant; this card is the one place to answer it. Needs you links here.
import React, { useEffect, useRef, useState } from 'react'
import CSS_SETTINGS from './settings.css'
import { useV3, reloadV3 } from './store.js'
import { approvalOwner } from '../live.js'
import { showUndo } from './undo.js'
import { ApprovalCard, approvalKind, approvalView } from './ApprovalCard.jsx'
import { ComposeCard } from './ComposeCard.jsx'
import { isCompose } from './compose.js'
import { decidedWords } from './NeedsYou.jsx'
import { takeApprovalFocus } from './approval-focus.js'
import { clock } from './needs-cards.js'
import { Icon } from './icons.jsx'

const RECENT = 60 * 60 * 1000

function ExpiredApproval({ request, onAskAgain }) {
  const view = approvalView(request)
  return (
    <section className="hjs-approval hj-approval-expired" role="region" aria-label={`Expired: ${view.title}`}>
      <div className="hjs-approval-top"><span className="hjs-approval-lead">Your approval<i aria-hidden="true">·</i>{approvalKind(request)}<i aria-hidden="true">·</i>Hax</span><span className="hjs-approval-status is-expired"><Icon name="fail" size={12} />Expired</span></div>
      <div className="hjs-approval-body">
        <h3>{view.title}</h3>
        <p className="hjs-approval-sub">Expired · nothing happened</p>
        <p className="hjs-approval-note">The card ran out at {clock(request.expires_at)}. Nothing was sent or changed.</p>
      </div>
      {['submit', 'declaration'].includes(request.type) ? (
        <div className="hjs-approval-foot"><span className="hjs-approval-sp" /><button type="button" className="hjs-btn" onClick={onAskAgain}>Ask Hax again</button></div>
      ) : null}
    </section>
  )
}

export function ApprovalDock() {
  const state = useV3()
  const [chosen, setChosen] = useState(null)
  const [, redraw] = useState(0)
  const pending = state.data.approvals?.pending ?? []
  const request = pending.find((r) => r.id === chosen) ?? pending[0] ?? null
  const requests = Array.isArray(state.data.approvals?.requests) ? state.data.approvals.requests : []
  const now = Date.now()
  const expired = !request
    ? requests
      .filter((r) => r?.state === 'expired' && Number.isFinite(Date.parse(r.expires_at)) && now - Date.parse(r.expires_at) >= 0 && now - Date.parse(r.expires_at) < RECENT)
      .sort((a, b) => Date.parse(b.expires_at) - Date.parse(a.expires_at))[0] ?? null
    : null
  useEffect(() => {
    const open = (event) => {
      const id = takeApprovalFocus() ?? event?.detail?.id
      if (id) { setChosen(String(id)); redraw((n) => n + 1) }
    }
    globalThis.addEventListener?.('haxjobs:open-approval', open)
    globalThis.addEventListener?.('haxjobs:open-card', open)
    return () => { globalThis.removeEventListener?.('haxjobs:open-approval', open); globalThis.removeEventListener?.('haxjobs:open-card', open) }
  }, [])
  useEffect(() => {
    const id = takeApprovalFocus()
    if (id) setChosen(String(id))
  }, [])
  if (!request && !expired) return null
  const decide = async (req, decision, extra = null) => {
    const out = await approvalOwner({ action: 'decide', request_id: req.id, decision, ...(extra || {}) })
    await reloadV3(['approvals', 'foryou', 'today', 'hub'])
    showUndo({ text: decidedWords(req, decision, out) })
  }
  const askAgain = async (req) => {
    try {
      const out = await approvalOwner({ action: 'ask_again', request_id: req.id })
      showUndo({ text: out.told ? 'Asked Hax to check the form. A new card will follow.' : 'Hax could not be told. Ask it in the chat to check the form again.' })
    } catch (e) { showUndo({ text: String(e?.message ?? e) }) }
    await reloadV3(['approvals']).catch(() => {})
    redraw((n) => n + 1)
  }
  const count = pending.length
  return (
    <section className="hj-approval-dock" aria-label="Waiting for your yes">
      <style>{CSS_SETTINGS}</style>
      {count > 1 ? <p className="hj-approval-count">1 of {count} waiting for you</p> : null}
      {request ? (isCompose(request)
        ? <ComposeCard key={request.id} request={request} inline />
        : <ApprovalCard key={request.id} request={request} inline onAllow={(r, extra) => decide(r, 'allow', extra)} onDecline={(r) => decide(r, 'decline')} onAsked={() => { showUndo({ text: 'Asked Hax to change it. A new card will follow.' }); setChosen(null); reloadV3(['approvals']).catch(() => {}); redraw((n) => n + 1) }} />)
        : expired ? <ExpiredApproval request={expired} onAskAgain={() => askAgain(expired)} /> : null}
    </section>
  )
}

export default ApprovalDock
