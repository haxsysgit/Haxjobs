// Plan 059: the turn-based artifact cards for the Hax conversation. The cards a turn produced sit at the end of that
// turn, in the conversation flow. Nothing is fixed to the composer. Questions are turn cards too; one-off job and pack
// records are tool cards and are deliberately not in this renderer map.
import React, { useEffect, useRef, useState } from 'react'
import { useV3 } from './v3/store.js'
import { useArtifacts, loadArtifacts, refreshArtifacts, closeArtifact } from './artifact-store.js'
import { artifactFocusId, turnArtifacts } from './artifact-format.js'
import { homeSession } from './store.js'
import { PlanTurnCard } from './plan.jsx'
import { ApprovalTurnCard } from './v3/ApprovalArtifact.jsx'
import { LiveTurnCard } from './v3/LiveArtifact.jsx'
import { WatchTurnCard } from './v3/WatchArtifact.jsx'
import { HaxQuestionComposer } from './v3/HaxQuestion.jsx'
import { questionReceipt } from './v3/question-card.js'
import { draftPayload, draftRequest } from './v3/draft-artifact.js'
import { ComposeCard } from './v3/ComposeCard.jsx'
import CSS_TURN from './turn-artifacts.css'
import CSS_TOKENS from './hax-tokens.css'

/** The clean draft card in the turn: the real ComposeCard with fields, words, Copy and Send via Gmail. */
export function DraftTurnCard({ artifact = null } = {}) {
  const request = draftRequest(artifact)
  if (!request) return null
  const payload = draftPayload(artifact)
  const variants = Array.isArray(payload?.variants) ? payload.variants : (Array.isArray(artifact?.payload?.variants) ? artifact.payload.variants : null)
  return <ComposeCard key={request.id} request={request} inline composeKey={artifact.id} showDiscard={false} clean variants={variants} />
}

/**
 * One map from artifact kind to its clean card in the turn. Questions use their own component, so they are not in this
 * map; a kind with no entry is never shown, so a fake or unfinished card can never reach the conversation.
 * One-off job and pack records are turn-bound tool cards and are deliberately not here either.
 */
export const ARTIFACT_RENDERERS = Object.freeze({
  plan: { TurnCard: PlanTurnCard },
  approval: { TurnCard: ApprovalTurnCard },
  draft: { TurnCard: DraftTurnCard },
  live: { TurnCard: LiveTurnCard },
  watch: { TurnCard: WatchTurnCard },
})

const timeOf = (value) => {
  const at = Date.parse(value ?? '')
  return Number.isFinite(at) ? at : NaN
}

const cssValue = (value) => String(value ?? '').replace(/["\\]/g, '\\$&')

/**
 * Plan 059 turn-based cards: the artifacts a turn produced sit in that turn, in the conversation flow. A card reads its
 * real artifact record; the draft uses the clean ComposeCard, the other kinds use their clean turn card. Questions
 * appear in the turn that asked them while they wait and stay as read-only receipts when resolved.
 */
export function TurnArtifacts({ turn = null, sessionId: seat = null, runStop = null, runResume = null } = {}) {
  const v3 = useV3()
  const state = useArtifacts()
  const listRef = useRef(null)
  const litTimer = useRef(null)
  const [lit, setLit] = useState(null)
  useEffect(() => { loadArtifacts().catch(() => {}) }, [])
  useEffect(() => {
    const refresh = () => { refreshArtifacts().catch(() => {}) }
    const timer = globalThis.setInterval?.(refresh, 5000) ?? null
    globalThis.addEventListener?.('focus', refresh)
    return () => {
      if (timer !== null) globalThis.clearInterval?.(timer)
      globalThis.removeEventListener?.('focus', refresh)
    }
  }, [])
  useEffect(() => () => { if (litTimer.current) clearTimeout(litTimer.current) }, [])
  const start = Number(turn?.start?.time ?? NaN)
  const end = turn?.end?.time != null ? Number(turn.end.time) : Infinity
  const inTurn = (value) => {
    const at = timeOf(value)
    return Number.isFinite(start) && Number.isFinite(at) && at >= start - 1500 && at <= end + 1500
  }
  const questions = (state.artifacts ?? []).filter((artifact) => artifact?.kind === 'question' && inTurn(artifact.created_at ?? artifact.updated_at))
  const persistent = turnArtifacts(state.artifacts, ARTIFACT_RENDERERS).filter((artifact) => inTurn(artifact.updated_at ?? artifact.created_at))
  const items = [
    ...questions.map((artifact) => ({ kind: 'question', artifact, at: timeOf(artifact.created_at ?? artifact.updated_at) })),
    ...persistent.map((artifact) => ({ kind: artifact.kind, artifact, at: timeOf(artifact.updated_at ?? artifact.created_at) })),
  ].sort((a, b) => a.at - b.at)

  // A link such as Needs you Review in Hax sets the focus id. Bring the matching card into view once, then clear the
  // request; when no mounted turn holds the card, clear it too so the next link can open again.
  const target = artifactFocusId(state.openId, state.artifacts)
  const ids = items.map((item) => item.artifact.id).join('|')
  useEffect(() => {
    if (!target) return
    if (items.some((item) => item.artifact.id === target)) {
      const selector = `[data-hj-artifact-card="${cssValue(target)}"]`
      const node = listRef.current?.querySelector?.(selector) ?? globalThis.document?.querySelector?.(selector)
      if (node) {
        if (litTimer.current) clearTimeout(litTimer.current)
        setLit(target)
        litTimer.current = setTimeout(() => { setLit(null); litTimer.current = null }, 1800)
        try {
          const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true
          node.scrollIntoView?.({ behavior: reduce ? 'auto' : 'smooth', block: 'center' })
        } catch { /* an older window still gets the highlight */ }
        closeArtifact()
        return
      }
    }
    if (state.loaded && !state.loading && !globalThis.document?.querySelector?.(`[data-hj-artifact-card="${cssValue(target)}"]`)) closeArtifact()
  }, [target, ids, state.loaded, state.loading])

  if (!items.length) return null
  return (
    <div className="hj3 hja-turn" ref={listRef} data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifacts-turn={turn?.turn ?? ''}>
      <style>{CSS_TURN + CSS_TOKENS}</style>
      {items.map(({ kind, artifact }) => {
        if (kind === 'question' && artifact.state === 'open') {
          return (
            <div key={artifact.id} className="hja-turn-card hja-turn-question" data-hj-artifact-card={artifact.id} data-kind="question">
              <HaxQuestionComposer sessionId={artifact.session_id ?? seat ?? homeSession.chosen()} />
            </div>
          )
        }
        if (kind === 'question') {
          const rows = questionReceipt(artifact)
          if (!rows.length) return null
          return (
            <div key={artifact.id} className={`hja-turn-card hja-turn-answered${lit === artifact.id ? ' is-lit' : ''}`} data-hj-artifact-card={artifact.id} data-kind="question-answered">
              {rows.map((row) => (
                <div key={row.key} className="hja-qa-row" data-hj-qa-state={row.state || undefined}>
                  <p className="hja-qa-q">{row.question}</p>
                  <p className="hja-qa-a">{row.said}</p>
                </div>
              ))}
            </div>
          )
        }
        const TurnCard = ARTIFACT_RENDERERS[kind]?.TurnCard
        if (typeof TurnCard !== 'function') return null
        if (kind === 'draft' && !draftRequest(artifact)) return null
        return (
          <div key={artifact.id} className={`hja-turn-card hja-turn-${kind}${lit === artifact.id ? ' is-lit' : ''}`} data-hj-artifact-card={artifact.id} data-kind={kind}>
            <TurnCard artifact={artifact} runStop={runStop} runResume={runResume} />
          </div>
        )
      })}
    </div>
  )
}

export default { ARTIFACT_RENDERERS, DraftTurnCard, TurnArtifacts }
