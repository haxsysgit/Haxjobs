// Plan 059 slice 3C: host approvals on the artifact shelf and in the artifact detail sheet. Real pending approvals only:
// the host route merges them from its own ledger, Hax can never author or fake one, and none can be cancelled. The
// sheet reuses ApprovalCard and ComposeCard with the same owner handlers the inline dock used; a host send approval
// stays a usable draft compose card until 3D gives drafts their own persistent artifact.
import React, { useState } from 'react'
import { approvalOwner } from '../live.js'
import { reloadV3, useV3 } from './store.js'
import { refreshArtifacts } from '../artifact-store.js'
import { showUndo } from './undo.js'
import { ApprovalCard, approvalKind, approvalView } from './ApprovalCard.jsx'
import { ComposeCard } from './ComposeCard.jsx'
import { composeView, isCompose } from './compose.js'
import { decidedWords } from './NeedsYou.jsx'
import { CardHead, useFold } from './Fold.jsx'
import { artifactLabelOf, approvalExpiryWords } from '../artifact-format.js'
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

/** The real title the detail sheet header shows for an approval artifact. */
export function approvalArtifactTitle(artifact = null) {
  const request = requestOf(artifact)
  if (!request) return String(artifact?.title ?? '')
  return isComposeArtifact(artifact, request) ? composeView(request).title : approvalView(request).title
}

/** The compact shelf card: real title, kind, waiting state and expiry, with the fold chevron. */
export function ApprovalShelfCard({ artifact = null, onOpen = null } = {}) {
  const request = requestOf(artifact)
  const [open, fold] = useFold(`artifact:${artifact?.id ?? 'approval'}`, true)
  if (!artifact?.id || !request) return null
  const compose = isComposeArtifact(artifact, request)
  const view = compose ? composeView(request) : approvalView(request)
  const kind = artifactLabelOf(artifact)
  const expiry = approvalExpiryWords(artifact.expires_at ?? request.expires_at)
  const line = compose
    ? [view.subject, view.who].filter(Boolean).join(' · ') || view.why
    : view.sub
  return (
    <article className="hjf hjf-card hjj hja-approval-card" data-hj-artifact-card={artifact.id} aria-label={view.title}>
      <CardHead over={<><span>{kind}</span><i aria-hidden="true">·</i><span>Hax</span></>}
        status={{ label: 'Waiting for you', tone: 'yours', state: 'pending' }}
        title={view.title} name={view.title} onTitle={onOpen} titleHint="Open the approval"
        open={open} onFold={fold} />
      {open ? (
        <div className="hja-approval-card-body" onClick={(event) => { if (!event.target.closest('button, a')) onOpen?.() }}>
          {line ? <p className="hja-approval-card-say">{line}</p> : null}
          <p className="hja-approval-card-meta">{[expiry || 'Single use', 'Cannot be cancelled'].join(' · ')}</p>
        </div>
      ) : null}
    </article>
  )
}

/** Words for an approval that left the host's pending list while its artifact record was still on screen. */
export function lapsedApprovalLine(listed = null) {
  if (!listed || !listed.state || listed.state === 'pending') return ''
  if (listed.state === 'expired') return `It ran out${clock(listed.expires_at) ? ` at ${clock(listed.expires_at)}` : ''}. Nothing was sent or changed.`
  if (listed.state === 'declined') return `It was declined${clock(listed.declined_at) ? ` at ${clock(listed.declined_at)}` : ''}.`
  if (listed.state === 'granted' || listed.state === 'spent' || listed.state === 'active') return 'It was already approved.'
  return 'It is no longer waiting.'
}

/** The approval in the detail sheet: the real card and its real host decision. */
export function ApprovalArtifactSheet({ artifact = null, onClose = null } = {}) {
  const state = useV3()
  const [asking, setAsking] = useState(false)
  const request = requestOf(artifact)
  if (!artifact?.id || !request) return null
  const compose = isComposeArtifact(artifact, request)
  const view = compose ? composeView(request) : approvalView(request)
  const kind = artifactLabelOf(artifact) || approvalKind(request)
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
    <article className="hja-approval-sheet" data-hj-artifact-sheet={artifact.id} data-hj-artifact-kind={kind}>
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
        <ComposeCard key={request.id} request={request} inline />
      ) : (
        <ApprovalCard key={request.id} request={request} inline
          onAllow={(req, extra) => decide(req, 'allow', extra)}
          onDecline={(req) => decide(req, 'decline')}
          onAsked={asked} />
      )}
      <p className="hja-approval-note">This came from the host and waits for your real decision. Hax cannot approve, decline or cancel it.</p>
    </article>
  )
}

export default { ApprovalShelfCard, ApprovalArtifactSheet }
