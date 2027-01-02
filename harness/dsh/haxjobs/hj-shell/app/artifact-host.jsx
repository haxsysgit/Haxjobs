// Plan 059 slices 3A to 3D, revised for the owner's inline direction: one artifact host for the Hax conversation. The
// live widget area is one compact expanded-in-place row above the composer, driven by the artifact store and one
// renderer map. The old stacked shelf and side sheet stay below only as retired exports for the older unit tests; the
// entry mounts ArtifactInline and nothing else. No plugin per artifact and no permanent third column.
import React, { useEffect, useRef, useState } from 'react'
import { useV3, reloadV3 } from './v3/store.js'
import { useArtifacts, loadArtifacts, refreshArtifacts, closeArtifact, openArtifact, artifactSnapshot } from './artifact-store.js'
import { artifactLabelOf, liveNeedsShelf, recentTrace, shelfArtifacts, watchNeedsShelf } from './artifact-format.js'
import { ownSession } from './sessions.js'
import { personFolder } from './carry.js'
import { isHaxConversation } from './hax-header.js'
import { homeSession } from './store.js'
import { agentOfSession } from './agent-chats.js'
import { Icon } from './v3/icons.jsx'
import { PlanShelfCard, PlanArtifactSheet } from './plan.jsx'
import { ApprovalShelfCard, ApprovalArtifactSheet, approvalArtifactTitle } from './v3/ApprovalArtifact.jsx'
import { DraftShelfCard, DraftArtifactSheet, draftArtifactTitle } from './v3/DraftArtifact.jsx'
import { LiveShelfCard, LiveArtifactSheet, liveArtifactTitle } from './v3/LiveArtifact.jsx'
import { WatchShelfCard, WatchArtifactSheet, watchArtifactTitle } from './v3/WatchArtifact.jsx'
import { liveQuestionPages } from './v3/question-card.js'
import { HaxQuestionComposer } from './v3/HaxQuestion.jsx'
import { draftView } from './v3/draft-artifact.js'
import CSS_HOST from './artifact-host.css'
import CSS_INLINE from './artifact-inline.css'
import CSS_TOKENS from './hax-tokens.css'

/**
 * One map from artifact kind to its real HaxJobs renderers. Questions use their own inline component, so they are
 * deliberately not in this map; a kind with no entry is never shown, so a fake or unfinished card can never reach the
 * conversation. One-off job and pack records are turn-bound tool cards and are deliberately not here either.
 */
export const ARTIFACT_RENDERERS = Object.freeze({
  plan: { Card: PlanShelfCard, Sheet: PlanArtifactSheet },
  approval: { Card: ApprovalShelfCard, Sheet: ApprovalArtifactSheet },
  draft: { Card: DraftShelfCard, Sheet: DraftArtifactSheet },
  live: { Card: LiveShelfCard, Sheet: LiveArtifactSheet },
  watch: { Card: WatchShelfCard, Sheet: WatchArtifactSheet },
})

const refreshAfterTurn = () => {
  refreshArtifacts()
    .then(() => reloadV3(['plan']).catch(() => {}))
    .catch(() => {})
}

/** Whether a link to `approval:<request>` is the send request a draft now owns, so it opens the draft sheet instead. */
const approvalOwnedByDraft = (draft, artifactId) => {
  const wanted = String(artifactId ?? '')
  if (draft?.kind !== 'draft' || !wanted.startsWith('approval:')) return false
  const request = wanted.slice('approval:'.length)
  return Boolean(request) && (draft.request_id === request || draft.approval?.id === request)
}

/**
 * The retired shelf above the composer, kept only for the older unit tests. The entry mounts ArtifactInline instead.
 * The live card is handed the real run controls from entry.jsx so Stop and Retry act on the session itself.
 */
export function ArtifactShelf({ useSession, useSessions, useWorkspaces, useSessionStatus, sessionId: seat = null, runStop = null, runResume = null } = {}) {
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
          return <Card key={artifact.id} artifact={artifact} onOpen={() => openArtifact(artifact.id)} runStop={runStop} runResume={runResume} />
        })}
        {trace ? <p className="hja-trace" role="status">{trace.text}</p> : null}
        {state.error && !visible.length ? (
          <p className="hja-trace hja-trace-bad" role="status">Artifacts could not be read just now. <button type="button" className="hja-link" onClick={() => { refreshArtifacts().catch(() => {}) }}>Try again</button></p>
        ) : null}
      </div>
    </div>
  )
}

/** The retired detail sheet in the shell overlay, kept only for the older unit tests; the entry no longer mounts it. */
export function ArtifactSheet({ usePanelInfo, runStop = null, runResume = null } = {}) {
  const v3 = useV3()
  const state = useArtifacts()
  const activePanel = typeof usePanelInfo === 'function' ? usePanelInfo((s) => s?.activePanelId ?? null) : null
  const record = state.openId ? state.artifacts.find((a) => a.id === state.openId) ?? null : null
  const onConversation = activePanel === null
  // A live record that is no longer running or needing attention, or a watch with no real control, never shows a ghost
  // sheet even if a stale read still calls it active; the shelf applies the same rule before drawing its card.
  const ghost = Boolean(record) && ((record.kind === 'live' && !liveNeedsShelf(record)) || (record.kind === 'watch' && !watchNeedsShelf(record)))
  // A draft that was sent or put aside leaves the shelf at once, but its sheet stays open on the honest ended state
  // until the person closes it; every other artifact closes the moment its record is no longer live.
  const shown = Boolean(record) && (record.active === true || record.kind === 'draft')
  const closeRef = useRef(null)
  const wasOpen = useRef(false)
  const probed = useRef(null)
  useEffect(() => {
    if (!state.openId) { probed.current = null; return }
    if (record && record.active === true) { probed.current = null; return }
    if (record && record.kind === 'draft') { probed.current = null; return }
    if (record && record.active !== true) { closeArtifact(); return }
    // A link can open an artifact before its first read lands (Review in Hax from Needs you). Wait for the read, probe
    // once when it is missing, and close only after a fresh read still has no live record.
    if (!state.loaded || state.loading) return
    const ownedNow = state.artifacts.find((a) => approvalOwnedByDraft(a, state.openId))
    if (ownedNow) { openArtifact(ownedNow.id); return }
    if (probed.current === state.openId) { closeArtifact(); return }
    probed.current = state.openId
    refreshArtifacts()
      .then(() => {
        const next = artifactSnapshot()
        if (next.openId !== probed.current) return
        if (next.loading) return
        const found = next.artifacts.find((a) => a.id === probed.current) ?? null
        if (found && (found.active === true || found.kind === 'draft')) return
        // A pending send request a draft now owns opens that draft sheet, never a dead approval card.
        const owned = next.artifacts.find((a) => approvalOwnedByDraft(a, probed.current))
        if (owned) openArtifact(owned.id)
        else closeArtifact()
      })
      .catch(() => { closeArtifact() })
  }, [state.openId, record?.id, record?.active, record?.kind, state.loaded, state.loading])
  useEffect(() => {
    if (!shown || !onConversation) return undefined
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
  }, [record?.id, record?.kind, shown, onConversation])
  // An ended draft is shown only while the person still looks at the conversation. Leaving closes it, so a sent or
  // put-aside draft never reopens later as a ghost sheet.
  useEffect(() => {
    if (onConversation) return
    if (!record || record.kind !== 'draft' || record.active === true) return
    closeArtifact()
  }, [onConversation, record?.id, record?.active, record?.kind])
  useEffect(() => {
    if (ghost && state.openId) closeArtifact()
  }, [ghost, state.openId])
  if (!shown || !onConversation) return null
  if (ghost) return null
  const Sheet = ARTIFACT_RENDERERS[record.kind]?.Sheet
  if (typeof Sheet !== 'function') return null
  const titleId = `hja-sheet-title-${String(record.id).replace(/[^A-Za-z0-9_-]/g, '-')}`
  const baseTitle = record.kind === 'approval'
    ? approvalArtifactTitle(record) || record.title
    : record.kind === 'draft' ? draftArtifactTitle(record) || record.title : record.title
  const title = record.kind === 'live' ? liveArtifactTitle(record) || baseTitle
    : record.kind === 'watch' ? watchArtifactTitle(record) || baseTitle
      : baseTitle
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
          <Sheet artifact={record} onClose={closeArtifact} runStop={runStop} runResume={runResume} />
        </div>
      </aside>
    </div>
  )
}

const INLINE_TABS = Object.freeze({ plan: 'Plan', approval: 'Approval', draft: 'Draft', live: 'Live', watch: 'Watch', question: 'Question' })

function inlineTitleOf(item) {
  if (item.kind === 'question') return item.question
  const a = item.artifact
  if (item.kind === 'plan') return String(a?.title ?? '').trim() || 'Plan'
  if (item.kind === 'approval') return approvalArtifactTitle(a)
  if (item.kind === 'draft') return draftArtifactTitle(a)
  if (item.kind === 'live') return liveArtifactTitle(a)
  if (item.kind === 'watch') return watchArtifactTitle(a)
  return String(a?.title ?? '').trim() || 'Artifact'
}

function inlineStatusOf(item) {
  if (item.kind === 'question') return 'Waiting for you'
  const a = item.artifact
  if (item.kind === 'approval') return 'Needs your decision'
  if (item.kind === 'plan') return a?.trigger === 'decision' ? 'Time to decide what happens next' : a?.state === 'open' ? 'Open' : 'Plan'
  if (item.kind === 'draft') return draftView(a)?.statusLabel || 'Waiting for you'
  if (item.kind === 'live') return a?.live?.running ? 'Running' : a?.live?.attention ? 'Stopped needing a look' : 'Live work'
  if (item.kind === 'watch') return a?.control === 'resume' ? 'Paused' : 'Needs a look'
  return ''
}

/**
 * The inline artifact widget area. One compact folded row sits above the composer, one artifact at a time; a small
 * tab row switches when several need the person. Expanding happens in place, in this same column: there is no shelf
 * of stacked cards and no side sheet. Questions use the same area and leave the composer free.
 */
export function ArtifactInline({ useSession, useSessions, useWorkspaces, useSessionStatus, sessionId: seat = null, runStop = null, runResume = null } = {}) {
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
  const [selectedId, setSelectedId] = useState(null)
  const [expandedId, setExpandedId] = useState(null)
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

  const questionsByRecord = new Map()
  if (mine) {
    for (const page of liveQuestionPages(state.artifacts, sessionId)) {
      if (!questionsByRecord.has(page.recordId)) questionsByRecord.set(page.recordId, { id: page.recordId, kind: 'question', question: page.question, pages: 1 })
      else questionsByRecord.get(page.recordId).pages += 1
    }
  }
  const questionItems = mine ? [...questionsByRecord.values()].map((q) => ({ ...q, id: q.id })) : []
  const artifactItems = mine ? shelfArtifacts(state.artifacts, ARTIFACT_RENDERERS).map((a) => ({ id: a.id, kind: a.kind, artifact: a })) : []
  const items = [...questionItems, ...artifactItems]
  const tabCount = {}
  for (const item of items) tabCount[item.kind] = (tabCount[item.kind] ?? 0) + 1
  const runningTabs = {}
  for (const item of items) {
    runningTabs[item.kind] = (runningTabs[item.kind] ?? 0) + 1
    item.tab = tabCount[item.kind] > 1 ? `${INLINE_TABS[item.kind] ?? 'Item'} ${runningTabs[item.kind]}` : (INLINE_TABS[item.kind] ?? 'Item')
    item.title = inlineTitleOf(item)
    item.status = inlineStatusOf(item)
  }
  const selected = items.find((item) => item.id === selectedId) ?? items[0] ?? null
  const expanded = Boolean(selected) && expandedId === selected.id

  useEffect(() => {
    if (!state.openId) return
    const item = items.find((entry) => entry.id === state.openId || entry.artifact?.id === state.openId)
    if (item) {
      setSelectedId(item.id)
      setExpandedId(item.id)
      closeArtifact()
    }
  }, [state.openId, items.length])

  if (!mine || !selected) return null
  const Sheet = selected.kind === 'question' ? null : ARTIFACT_RENDERERS[selected.kind]?.Sheet
  const choose = (item) => { setSelectedId(item.id); setExpandedId(null) }
  const toggle = () => { setSelectedId(selected.id); setExpandedId(expanded ? null : selected.id) }
  return (
    <div className="hj3 hja-inline-host" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifact-inline={selected.id}>
      <style>{CSS_INLINE + CSS_TOKENS}</style>
      <div className="hja-inline" aria-label="Artifacts">
        {items.length > 1 ? (
          <div className="hja-inline-tabs" role="tablist" aria-label="Artifacts">
            {items.map((item) => (
              <button key={item.id} type="button" role="tab" aria-selected={item.id === selected.id} className="hja-inline-tab"
                onClick={() => choose(item)}>
                {item.tab}
                {item.kind === 'question' ? <span className="hja-inline-dot" aria-hidden="true" /> : null}
              </button>
            ))}
          </div>
        ) : null}
        <section className={`hja-inline-card${expanded ? ' is-open' : ''}`} data-hj-artifact-card={selected.id} data-kind={selected.kind}>
          <button type="button" className="hja-inline-head" aria-expanded={expanded} onClick={toggle} title={expanded ? 'Fold this widget' : 'Open this widget inline'}>
            <span className="hja-inline-heading">
              <span className="hja-inline-kind">{selected.kind === 'question' ? 'Question' : (artifactLabelOf(selected.artifact) || INLINE_TABS[selected.kind] || 'Artifact')}<i aria-hidden="true">·</i>Hax</span>
              <span className="hja-inline-title">{selected.title}</span>
            </span>
            <span className="hja-inline-side">
              <span className="hja-inline-state">{selected.status}</span>
              <span className="hja-inline-chev" aria-hidden="true"><Icon name="chev" size={16} className={expanded ? 'is-up' : ''} /></span>
            </span>
          </button>
          {expanded ? (
            <div className="hja-inline-body">
              {selected.kind === 'question' ? (
                <div className="hja-inline-question" data-hj-inline-question={selected.id}>
                  <HaxQuestionComposer sessionId={sessionId} />
                </div>
              ) : Sheet ? (
                <Sheet artifact={selected.artifact} onClose={() => setExpandedId(null)} runStop={runStop} runResume={runResume} />
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  )
}

export default { ARTIFACT_RENDERERS, ArtifactShelf, ArtifactSheet, ArtifactInline }
