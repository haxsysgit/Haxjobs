// Plan 059 slice 3E: live work as an app-owned persistent artifact. The shelf card is the index and the detail sheet is
// the workspace: it reads the real run state the host resolved and acts through the existing real run functions
// passed down from entry.jsx. Stop calls runStop, Retry calls runResume and Open opens Under the desk on the real run.
// No control is drawn when its function cannot be called, and no state is invented in the window.
import React, { useState } from 'react'
import { refreshArtifacts } from '../artifact-store.js'
import { markRunStopped, openDeskRun } from './store.js'
import { showUndo } from './undo.js'
import { CardHead, useFold } from './Fold.jsx'
import { Icon } from './icons.jsx'
import { liveControls, liveOnShelf, liveView } from './live-artifact.js'
import CSS_LIVE from './live-artifact.css'

const say = (error) => String(error?.message ?? error).trim() || 'That did not go through. Try again.'

/** The real title the sheet header and the shelf card show for a live run. */
export function liveArtifactTitle(artifact = null) {
  return liveView(artifact).title
}

/** The compact shelf card: real title, real run state and the fold chevron. A run that no longer needs the shelf draws nothing. */
export function LiveShelfCard({ artifact = null, onOpen = null } = {}) {
  const [open, fold] = useFold(`artifact:${artifact?.id ?? 'live'}`, true)
  const view = liveView(artifact)
  if (!artifact?.id || !liveOnShelf(artifact)) return null
  return (
    <article className="hjf hjf-card hjj hja-live-card" data-hj-artifact-card={artifact.id} aria-label={view.title}>
      <style>{CSS_LIVE}</style>
      <CardHead over={<><span>Live work</span><i aria-hidden="true">·</i><span>Hax</span></>}
        status={{ label: view.statusLabel, tone: view.tone, state: view.statusState }}
        title={view.title} name={view.title} onTitle={onOpen} titleHint="Open the live work"
        open={open} onFold={fold} />
      {open ? (
        <div className="hja-live-card-body" onClick={(event) => { if (!event.target.closest('button, a')) onOpen?.() }}>
          <p className="hja-live-card-say">{view.line}</p>
          <p className="hja-live-card-meta">{view.meta}</p>
        </div>
      ) : null}
    </article>
  )
}

/** The real run in the detail sheet: true state, real steps, Stop, Retry and Open in Under the desk. */
export function LiveArtifactSheet({ artifact = null, onClose = null, runStop = null, runResume = null } = {}) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (!artifact?.id || artifact.kind !== 'live' || !liveOnShelf(artifact)) return null
  const view = liveView(artifact)
  const controls = liveControls(artifact, { runStop, runResume })

  const stop = async () => {
    if (busy || !controls.canStop) return
    setBusy('stop')
    setError(null)
    try {
      await runStop(view.runId)
      markRunStopped(view.runId, true)
      showUndo({
        text: 'Run stopped.',
        undo: typeof runResume === 'function'
          ? async () => {
            await runResume(view.runId)
            markRunStopped(view.runId, false)
            await refreshArtifacts().catch(() => {})
          }
          : null,
      })
      await refreshArtifacts().catch(() => {})
    } catch (failure) {
      setError(say(failure))
    } finally {
      setBusy(null)
    }
  }

  const retry = async () => {
    if (busy || !controls.canRetry) return
    setBusy('retry')
    setError(null)
    try {
      await runResume(view.runId)
      markRunStopped(view.runId, false)
      showUndo({ text: 'Run started again.' })
      await refreshArtifacts().catch(() => {})
    } catch (failure) {
      setError(say(failure))
    } finally {
      setBusy(null)
    }
  }

  const openRun = () => {
    if (!controls.canOpen) return
    onClose?.()
    openDeskRun(view.runId)
  }

  return (
    <article className="hja-live-sheet" data-hj-artifact-sheet={artifact.id} data-hj-live-state={view.stateKey}>
      <style>{CSS_LIVE}</style>
      <section className={`hja-live-state is-${view.stateKey}`} role="status" aria-label={view.statusLabel}>
        <p className="hja-live-state-line"><span className="hja-live-dot" aria-hidden="true" /><b>{view.statusLabel}</b></p>
        <p className="hja-live-say">{view.line}</p>
      </section>
      {view.steps.length ? (
        <ol className="hja-live-steps" aria-label="Steps in this run">
          {view.steps.map((step) => (
            <li key={step.key} className={`hja-live-step is-${step.state}`}>
              <span className="hja-live-step-mark" aria-hidden="true" />{step.label}
            </li>
          ))}
        </ol>
      ) : view.current ? <p className="hja-live-current">{view.current}</p> : null}
      {error ? <p className="hja-live-error" role="alert">{error}</p> : null}
      <div className="hja-live-acts">
        {controls.canStop ? (
          <button type="button" className="hja-live-stop" disabled={busy !== null} onClick={stop}>
            <Icon name="stop" size={12} />{busy === 'stop' ? 'Stopping…' : 'Stop'}
          </button>
        ) : null}
        {controls.canRetry ? (
          <button type="button" className="hja-live-retry" disabled={busy !== null} onClick={retry}>
            <Icon name="play" size={12} />{busy === 'retry' ? 'Retrying…' : 'Retry'}
          </button>
        ) : null}
        {controls.canOpen ? (
          <button type="button" className="hja-live-open" onClick={openRun}>
            Open in Under the desk<Icon name="arrow" size={14} />
          </button>
        ) : null}
      </div>
      {view.running && !controls.canStop ? <p className="hja-live-note">Stop is available in Under the desk.</p> : null}
      {!view.running && view.attention && !controls.canRetry ? <p className="hja-live-note">Retry is available in Under the desk.</p> : null}
      <p className="hja-live-foot-note">These controls act on the real run. Retry starts it again from where it stopped.</p>
    </article>
  )
}

export default { LiveShelfCard, LiveArtifactSheet, liveArtifactTitle }
