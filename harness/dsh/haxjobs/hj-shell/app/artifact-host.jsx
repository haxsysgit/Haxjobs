// Plan 059 slice 3A: one artifact host for the Hax conversation. One shelf entry above the composer and one detail
// sheet in the shell overlay, both driven by the artifact store and one renderer map. No plugin per artifact, no
// new client plugin and no permanent third column. Empty shelf and empty sheet render nothing at all.
import React, { useEffect, useRef } from 'react'
import { useV3, reloadV3 } from './v3/store.js'
import { useArtifacts, loadArtifacts, refreshArtifacts, closeArtifact, openArtifact } from './artifact-store.js'
import { artifactLabelOf, recentTrace, shelfArtifacts } from './artifact-format.js'
import { ownSession } from './sessions.js'
import { personFolder } from './carry.js'
import { isHaxConversation } from './hax-header.js'
import { homeSession } from './store.js'
import { agentOfSession } from './agent-chats.js'
import { Icon } from './v3/icons.jsx'
import { PlanShelfCard, PlanArtifactSheet } from './plan.jsx'
import { ApprovalShelfCard, ApprovalArtifactSheet, approvalArtifactTitle } from './v3/ApprovalArtifact.jsx'
import CSS_HOST from './artifact-host.css'
import CSS_TOKENS from './hax-tokens.css'

/**
 * One map from artifact kind to its real HaxJobs renderers. Later slices add draft and live entries here. Questions own
 * the composer above the message box rather than the shelf, so they are deliberately not in this map; a kind with no
 * entry is never shown on the shelf, so a fake or unfinished card can never reach the conversation.
 */
export const ARTIFACT_RENDERERS = Object.freeze({
  plan: { Card: PlanShelfCard, Sheet: PlanArtifactSheet },
  approval: { Card: ApprovalShelfCard, Sheet: ApprovalArtifactSheet },
})

const refreshAfterTurn = () => {
  refreshArtifacts()
    .then(() => reloadV3(['plan']).catch(() => {}))
    .catch(() => {})
}

/** The shelf above the composer. It shows only active artifacts with a real renderer, plus one quiet cancellation line. */
export function ArtifactShelf({ useSession, useSessions, useWorkspaces, useSessionStatus, sessionId: seat = null } = {}) {
  const v3 = useV3()
  const state = useArtifacts()
  const told = typeof useSession === 'function' ? useSession((s) => s?.id ?? s?.sessionId ?? null) : null
  const sessionId = seat ?? told
  const list = typeof useSessions === 'function' ? useSessions((s) => s) : null
  const workspaces = typeof useWorkspaces === 'function' ? useWorkspaces((s) => s) : null
  const running = typeof useSessionStatus === 'function'
    ? useSessionStatus((s) => {
      if (!sessionId) return false
      const st = typeof s?.get === 'function' ? s.get(sessionId) : s?.[sessionId]
      return st?.running === true
    })
    : null
  const mine = Boolean(sessionId) && ownSession({ list, workspaces, folder: personFolder(), id: sessionId }) && isHaxConversation(sessionId, homeSession.chosen()) && !agentOfSession(sessionId)
  const wasRunning = useRef(false)
  useEffect(() => {
    if (!mine) return
    loadArtifacts().catch(() => {})
  }, [mine])
  useEffect(() => {
    if (!mine) return undefined
    const refresh = () => { refreshArtifacts().catch(() => {}) }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(refresh, 15000)
    return () => { clearInterval(timer); globalThis.removeEventListener?.('focus', refresh) }
  }, [mine])
  useEffect(() => {
    if (!mine) { wasRunning.current = false; return }
    if (wasRunning.current && running === false) refreshAfterTurn()
    wasRunning.current = running === true
  }, [mine, running])

  if (!mine) return null
  const visible = shelfArtifacts(state.artifacts, ARTIFACT_RENDERERS)
  const trace = recentTrace(state.traces)
  if (!visible.length && !trace && !state.error) return null
  return (
    <div className="hj3 hja-shelf-host" data-theme={v3.theme} data-hj-theme={v3.themeId}>
      <style>{CSS_HOST + CSS_TOKENS}</style>
      <div className="hja-shelf" aria-label="Artifacts">
        {visible.map((artifact) => {
          const Card = ARTIFACT_RENDERERS[artifact.kind]?.Card
          if (typeof Card !== 'function') return null
          return <Card key={artifact.id} artifact={artifact} onOpen={() => openArtifact(artifact.id)} />
        })}
        {trace ? <p className="hja-trace" role="status">{trace.text}</p> : null}
        {state.error && !visible.length ? (
          <p className="hja-trace hja-trace-bad" role="status">Artifacts could not be read just now. <button type="button" className="hja-link" onClick={() => { refreshArtifacts().catch(() => {}) }}>Try again</button></p>
        ) : null}
      </div>
    </div>
  )
}

/** The one detail sheet in the shell overlay: 430px on the right on desktop, a bottom sheet on the phone. */
export function ArtifactSheet({ usePanelInfo } = {}) {
  const v3 = useV3()
  const state = useArtifacts()
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const record = state.openId ? state.artifacts.find((a) => a.id === state.openId) ?? null : null
  const onConversation = activePanel === null
  const closeRef = useRef(null)
  const wasOpen = useRef(false)
  const probed = useRef(null)
  useEffect(() => {
    if (!state.openId) { probed.current = null; return }
    if (record && record.active === true) { probed.current = null; return }
    if (record && record.active !== true) { closeArtifact(); return }
    // A link can open an artifact before its first read lands (Review in Hax from Needs you). Wait for the read, probe
    // once when it is missing, and close only after a fresh read still has no live record.
    if (!state.loaded || state.loading) return
    if (probed.current === state.openId) { closeArtifact(); return }
    probed.current = state.openId
    refreshArtifacts().catch(() => { closeArtifact() })
  }, [state.openId, record?.id, record?.active, state.loaded, state.loading])
  useEffect(() => {
    if (!record || !record.active || !onConversation) return undefined
    const before = globalThis.document?.activeElement ?? null
    wasOpen.current = true
    const timer = setTimeout(() => { closeRef.current?.focus?.({ preventScroll: true }) }, 0)
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      closeArtifact()
    }
    globalThis.document?.addEventListener?.('keydown', onKey)
    return () => {
      clearTimeout(timer)
      globalThis.document?.removeEventListener?.('keydown', onKey)
      wasOpen.current = false
      if (before?.isConnected) before.focus?.({ preventScroll: true })
    }
  }, [record?.id, record?.active, onConversation])
  if (!record || record.active !== true || !onConversation) return null
  const Sheet = ARTIFACT_RENDERERS[record.kind]?.Sheet
  if (typeof Sheet !== 'function') return null
  const titleId = `hja-sheet-title-${String(record.id).replace(/[^A-Za-z0-9_-]/g, '-')}`
  const title = record.kind === 'approval' ? approvalArtifactTitle(record) || record.title : record.title
  return (
    <div className="hj3 hja-overlay" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifact={record.id}>
      <style>{CSS_HOST + CSS_TOKENS}</style>
      <div className="hja-scrim" onClick={closeArtifact} aria-hidden="true" />
      <aside className="hja-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="hja-sheet-head">
          <div className="hja-sheet-title">
            <p className="hja-sheet-kind">{artifactLabelOf(record)}<i aria-hidden="true">·</i>Hax</p>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button ref={closeRef} type="button" className="hja-close" onClick={closeArtifact} aria-label="Close artifact">
            <Icon name="close" size={15} />
          </button>
        </header>
        <div className="hja-sheet-body">
          <Sheet artifact={record} onClose={closeArtifact} />
        </div>
      </aside>
    </div>
  )
}

export default { ARTIFACT_RENDERERS, ArtifactShelf, ArtifactSheet }
