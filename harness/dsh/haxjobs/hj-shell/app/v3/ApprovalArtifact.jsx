// Plan 059 slice 3C: host approvals as a clean card in the turn. Real pending approvals only: the host route merges
// them from its own ledger, Hax can never author or fake one, and none can be cancelled. The card reuses the real
// ApprovalCard, the submission card and ComposeCard with the same owner handlers; only the real object, the consequence and the
// real decisions show, with no eyebrow, status pill or mechanism note.
import React, { useState } from 'react'
import { approvalOwner } from '../live.js'
import { reloadV3, useV3 } from './store.js'
import { refreshArtifacts } from '../artifact-store.js'
import { showUndo } from './undo.js'
import { ApprovalCard, approvalView } from './ApprovalCard.jsx'
import { ComposeCard } from './ComposeCard.jsx'
import { composeView, isCompose } from './compose.js'
import { decidedWords } from './NeedsYou.jsx'
import { clock } from './needs-cards.js'
import CSS_SETTINGS from './settings.css'
import CSS_NEEDS from './needs.css'

const isComposeArtifact = (artifact, request) => artifact?.compose === true || isCompose(request)

const refreshAfterDecision = () => Promise.allSettled([
  reloadV3(['approvals', 'foryou', 'today', 'hub']),
  refreshArtifacts(),
])

/** The host approval behind a real pending artifact, or null when there is none. */
function requestOf(artifact) {
  const request = artifact?.approval
  return request && typeof request === 'object' && !Array.isArray(request) ? request : null
}

/** Words for an approval that left the host's pending list while its artifact record was still in the turn. */
export function lapsedApprovalLine(listed = null) {
  if (!listed || !listed.state || listed.state === 'pending') return ''
  if (listed.state === 'expired') return `It ran out${clock(listed.expires_at) ? ` at ${clock(listed.expires_at)}` : ''}. Nothing was sent or changed.`
  if (listed.state === 'declined') return `It was declined${clock(listed.declined_at) ? ` at ${clock(listed.declined_at)}` : ''}.`
  if (listed.state === 'granted' || listed.state === 'spent' || listed.state === 'active') return 'It was already approved.'
  return 'It is no longer waiting.'
}

const variantsOf = (request, artifact) => {
  const payload = request?.payload ?? artifact?.payload ?? {}
  return Array.isArray(payload?.variants) ? payload.variants : null
}

/** The real approval in the turn: the real card and its real host decision. */
export function ApprovalTurnCard({ artifact = null } = {}) {
  const state = useV3()
  const [asking, setAsking] = useState(false)
  const request = requestOf(artifact)
  if (!artifact?.id || !request) return null
  const compose = isComposeArtifact(artifact, request)
  const view = compose ? composeView(request) : approvalView(request)
  const listed = Array.isArray(state?.data?.approvals?.requests)
    ? state.data.approvals.requests.find((row) => row?.id === request.id) ?? null
    : null
  const lapsedLine = lapsedApprovalLine(listed)

  const decide = async (req, decision, extra = null) => {
    const out = await approvalOwner({ action: 'decide', request_id: req.id, decision, ...(extra || {}) })
    await refreshAfterDecision()
    showUndo({ text: decidedWords(req, decision, out) })
    return out
  }
  const asked = () => {
    showUndo({ text: 'Asked Hax to change it. A new card will follow.' })
    void refreshAfterDecision()
  }
  const askAgain = async (req) => {
    if (asking) return
    setAsking(true)
    try {
      const out = await approvalOwner({ action: 'ask_again', request_id: req.id })
      showUndo({ text: out?.told ? 'Asked Hax to check the form. A new card will follow.' : 'Hax could not be told. Ask it in the chat to check the form again.' })
    } catch (error) {
      showUndo({ text: String(error?.message ?? error) })
    } finally {
      await refreshAfterDecision()
      setAsking(false)
    }
  }

  return (
    <article className="hja-approval-card" data-hj-artifact={artifact.id} data-hj-artifact-kind="approval">
      <style>{CSS_SETTINGS + CSS_NEEDS}</style>
      {lapsedLine ? (
        <section className="hja-approval-lapsed" role="status" aria-label={view.title}>
          <h3>{view.title}</h3>
          <p>{lapsedLine}</p>
          {['submit', 'declaration'].includes(request.type) ? (
            <button type="button" className="hjf-btn ghost" disabled={asking} onClick={() => void askAgain(request)}>{asking ? 'Asking Hax…' : 'Ask Hax again'}</button>
          ) : null}
        </section>
      ) : compose ? (
        <ComposeCard key={request.id} request={request} inline composeKey={artifact.id} showDiscard={false} clean variants={variantsOf(request, artifact)} />
      ) : (
        <ApprovalCard key={request.id} request={request} inline
          onAllow={(req, extra) => decide(req, 'allow', extra)}
          onDecline={(req) => decide(req, 'decline')}
          onAsked={asked} />
      )}
    </article>
  )
}

export default { ApprovalTurnCard }
