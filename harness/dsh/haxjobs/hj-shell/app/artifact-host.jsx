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
import { draftPayload, draftRequest, draftView } from './v3/draft-artifact.js'
import { ComposeCard } from './v3/ComposeCard.jsx'
import CSS_HOST from './artifact-host.css'
import CSS_INLINE from './artifact-inline.css'
import CSS_TURN from './turn-artifacts.css'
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

const timeOf = (value) => {
  const at = Date.parse(value ?? '')
  return Number.isFinite(at) ? at : NaN
}

export const ARTIFACT_CALL_KIND = 'haxjobs-artifact-call'
export const ASK_CALL_KIND = 'haxjobs-ask-call'

const eventCallId = (data = {}) => String(data?.subCallId ?? data?.callId ?? data?.id ?? '')
const isCallStart = (type) => type === 'tool/ptc-dispatch-start' || type === 'tool/call'
const isCallResult = (type) => type === 'tool/ptc-dispatch' || type === 'tool/result'

const callDefinition = (kind, tool) => ({
  kind,
  target: 'chat',
  match(event) {
    const data = event?.data
    if (!data || data.name !== tool) return null
    const id = eventCallId(data)
    if (!id) return null
    if (isCallStart(event.type)) return { id, role: 'start' }
    if (isCallResult(event.type)) return { id, role: 'update' }
    return null
  },
  start(_context, match) {
    const data = match.event.data
    return { id: eventCallId(data), args: data.arguments && typeof data.arguments === 'object' ? data.arguments : {}, at: Number(match.event.time ?? 0), result: null }
  },
  update(context, match) {
    const data = match.event.data
    return {
      ...(context.state ?? {}),
      args: data.arguments && typeof data.arguments === 'object' ? data.arguments : context.state?.args ?? {},
      result: data.content ?? data.result ?? context.state?.result ?? null,
    }
  },
  buildViewNode(context) {
    const state = context.state
    if (!state) return null
    const first = context.start ?? context.matches?.[0] ?? null
    const location = first?.location ?? { kind: 'unresolved' }
    return {
      key: context.key,
      kind,
      id: context.id,
      target: 'chat',
      anchorSeq: first?.event?.seq ?? 0,
      location,
      visibility: 'visible',
      data: { args: state.args ?? {}, at: state.at ?? 0, result: state.result ?? null },
    }
  },
})

/** Custom conversation rows for the artifact and ask tool calls, so widgets render in the turn where Hax calls them. */
export const artifactCallDefinition = callDefinition(ARTIFACT_CALL_KIND, 'artifact')
export const askCallDefinition = callDefinition(ASK_CALL_KIND, 'ask')

const resultText = (result) => {
  if (typeof result === 'string') return result
  if (Array.isArray(result)) return result.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('')
  if (result && typeof result === 'object' && typeof result.text === 'string') return result.text
  return ''
}

const resultIdOf = (result) => {
  try {
    const text = resultText(result)
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end <= start) return ''
    const value = JSON.parse(text.slice(start, end + 1))
    return typeof value?.id === 'string' ? value.id : ''
  } catch { return '' }
}

function useArtifactRefresh(intervalMs = 5000) {
  const state = useArtifacts()
  useEffect(() => { loadArtifacts().catch(() => {}) }, [])
  useEffect(() => {
    const refresh = () => { refreshArtifacts().catch(() => {}) }
    const timer = globalThis.setInterval?.(refresh, intervalMs) ?? null
    globalThis.addEventListener?.('focus', refresh)
    return () => {
      if (timer !== null) globalThis.clearInterval?.(timer)
      globalThis.removeEventListener?.('focus', refresh)
    }
  }, [intervalMs])
  return state
}

/** One artifact widget at the turn position where Hax called the artifact tool. */
export function ArtifactCallNode({ node = null, sessionId: seat = null, runStop = null, runResume = null } = {}) {
  const v3 = useV3()
  const state = useArtifactRefresh(5000)
  const args = node?.data?.args ?? {}
  const at = Number(node?.data?.at ?? 0)
  const kind = args.kind ?? ''
  const wanted = typeof args.id === 'string' && args.id.trim() && args.id !== 'current' && args.id !== 'active' ? args.id.trim() : resultIdOf(node?.data?.result)
  const near = (artifact) => {
    if (!at) return true
    const when = timeOf(artifact?.updated_at ?? artifact?.created_at)
    return Number.isFinite(when) && Math.abs(when - at) <= 120000
  }
  let artifact = wanted ? (state.artifacts ?? []).find((item) => item?.id === wanted) ?? null : null
  if (!artifact && (kind === 'live' || kind === 'watch' || kind === 'plan' || kind === 'draft')) {
    artifact = shelfArtifacts(state.artifacts, ARTIFACT_RENDERERS).find((item) => item.kind === kind && near(item)) ?? null
  }
  if (!artifact || !near(artifact)) return null
  if (artifact.kind === 'draft') {
    const request = draftRequest(artifact)
    if (!request) return null
    const payload = draftPayload(artifact)
    const variants = Array.isArray(payload?.variants) ? payload.variants : (Array.isArray(artifact?.payload?.variants) ? artifact.payload.variants : null)
    return (
      <div className="hj3 hja-turn" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifacts-turn={node?.location?.turn?.turn ?? ''} data-hj-artifact-call={node?.id ?? ''}>
        <style>{CSS_TURN + CSS_TOKENS}</style>
        <div className="hja-turn-card hja-turn-draft" data-hj-artifact-card={artifact.id} data-kind="draft">
          <ComposeCard key={request.id} request={request} inline composeKey={artifact.id} showDiscard={false} clean variants={variants} />
        </div>
      </div>
    )
  }
  const Sheet = ARTIFACT_RENDERERS[artifact.kind]?.Sheet
  if (typeof Sheet !== 'function') return null
  return (
    <div className="hj3 hja-turn" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifacts-turn={node?.location?.turn?.turn ?? ''} data-hj-artifact-call={node?.id ?? ''}>
      <style>{CSS_TURN + CSS_TOKENS}</style>
      <div className={`hja-turn-card hja-turn-${artifact.kind}`} data-hj-artifact-card={artifact.id} data-kind={artifact.kind}>
        <Sheet artifact={artifact} onClose={() => {}} runStop={runStop} runResume={runResume} />
      </div>
    </div>
  )
}

/** The question widget at the turn position of Hax's ask call, while the question waits. The composer stays free. */
export function AskCallNode({ node = null, sessionId: seat = null } = {}) {
  const v3 = useV3()
  const state = useArtifactRefresh(2000)
  const session = seat ?? homeSession.chosen()
  const open = (state.artifacts ?? []).some((artifact) => artifact?.kind === 'question' && artifact.state === 'open' && artifact.waiting === true && artifact.session_id === session)
  if (!open) return null
  return (
    <div className="hj3 hja-turn" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-ask-call={node?.id ?? ''}>
      <style>{CSS_TURN + CSS_TOKENS}</style>
      <div className="hja-turn-card hja-turn-question" data-kind="question">
        <HaxQuestionComposer sessionId={session} />
      </div>
    </div>
  )
}

/** The live question widget while Hax waits: inline above the composer, never taking the composer or the page. */
export function LiveQuestionDock({ useSession } = {}) {
  const v3 = useV3()
  const state = useArtifactRefresh(1500)
  const told = typeof useSession === 'function' ? useSession((s) => s?.id ?? s?.sessionId ?? null) : null
  const session = told ?? homeSession.chosen()
  const open = (state.artifacts ?? []).some((artifact) => artifact?.kind === 'question' && artifact.state === 'open' && artifact.waiting === true && artifact.session_id === session)
  if (!open) return null
  return (
    <div className="hj3 hja-question-dock" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-question-dock>
      <style>{CSS_TURN + CSS_TOKENS}</style>
      <HaxQuestionComposer sessionId={session} />
    </div>
  )
}

/**
 * Plan 059 turn-based widgets: the artifacts a turn produced sit in that turn, in the conversation flow, like the
 * clean draft widget in the Claude reference. Not fixed to the composer, no shelf, no side sheet. A widget reads its
 * real artifact record; the draft uses the clean ComposeCard, the other kinds use their real sheet body with no
 * outer card shell. Questions appear in the turn that asked them while they wait.
 */
export function TurnArtifacts({ turn = null, sessionId: seat = null, runStop = null, runResume = null } = {}) {
  const v3 = useV3()
  const state = useArtifacts()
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
  const start = Number(turn?.start?.time ?? NaN)
  const end = turn?.end?.time != null ? Number(turn.end.time) : Infinity
  const inTurn = (value) => {
    const at = timeOf(value)
    return Number.isFinite(start) && Number.isFinite(at) && at >= start - 1500 && at <= end + 1500
  }
  const questions = (state.artifacts ?? []).filter((artifact) => artifact?.kind === 'question' && inTurn(artifact.created_at ?? artifact.updated_at))
  const persistent = shelfArtifacts(state.artifacts, ARTIFACT_RENDERERS).filter((artifact) => inTurn(artifact.updated_at ?? artifact.created_at))
  const items = [
    ...questions.map((artifact) => ({ kind: 'question', artifact, at: timeOf(artifact.created_at ?? artifact.updated_at) })),
    ...persistent.map((artifact) => ({ kind: artifact.kind, artifact, at: timeOf(artifact.updated_at ?? artifact.created_at) })),
  ].sort((a, b) => a.at - b.at)
  if (!items.length) return null
  return (
    <div className="hj3 hja-turn" data-theme={v3.theme} data-hj-theme={v3.themeId} data-hj-artifacts-turn={turn?.turn ?? ''}>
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
          const question = artifact.questions?.[0] ?? null
          const answer = question?.id ? artifact.answers?.[question.id] ?? null : Object.values(artifact.answers ?? {})[0] ?? null
          const picked = Array.isArray(answer?.selected) && answer.selected.length ? answer.selected.join(', ') : ''
          const words = typeof answer?.words === 'string' ? answer.words.trim() : ''
          const said = answer?.state === 'skipped' ? 'Skipped' : answer?.state === 'cancelled' ? 'Cancelled' : ([picked, words].filter(Boolean).join(' · ') || (artifact.state === 'cancelled' ? 'Cancelled' : 'Answered'))
          return (
            <div key={artifact.id} className="hja-turn-card hja-turn-answered" data-hj-artifact-card={artifact.id} data-kind="question-answered">
              <p className="hja-qa-q">{question?.question ?? 'Question'}</p>
              <p className="hja-qa-a">{said}</p>
            </div>
          )
        }
        if (kind === 'draft') {
          const request = draftRequest(artifact)
          if (!request) return null
          const payload = draftPayload(artifact)
          const variants = Array.isArray(payload?.variants) ? payload.variants : (Array.isArray(artifact?.payload?.variants) ? artifact.payload.variants : null)
          return (
            <div key={artifact.id} className="hja-turn-card hja-turn-draft" data-hj-artifact-card={artifact.id} data-kind="draft">
              <ComposeCard key={request.id} request={request} inline composeKey={artifact.id} showDiscard={false} clean variants={variants} />
            </div>
          )
        }
        const Sheet = ARTIFACT_RENDERERS[kind]?.Sheet
        if (typeof Sheet !== 'function') return null
        return (
          <div key={artifact.id} className={`hja-turn-card hja-turn-${kind}`} data-hj-artifact-card={artifact.id} data-kind={kind}>
            <Sheet artifact={artifact} onClose={() => {}} runStop={runStop} runResume={runResume} />
          </div>
        )
      })}
    </div>
  )
}

export default { ARTIFACT_RENDERERS, ArtifactShelf, ArtifactSheet, ArtifactInline, TurnArtifacts }
