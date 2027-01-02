// Plan 059 slice 3E: live work as a clean card in the turn. It reads the real run state the host resolved and acts
// through the existing real run functions passed down from entry.jsx. Stop calls runStop, Retry calls runResume and
// Open opens Under the desk on the real run. No control is drawn when its function cannot be called, and no state or
// mechanism note is invented in the window.
import React, { useState } from 'react'
import { refreshArtifacts } from '../artifact-store.js'
import { markRunStopped, openDeskRun } from './store.js'
import { showUndo } from './undo.js'
import { Icon } from './icons.jsx'
import { liveControls, liveShows, liveView } from './live-artifact.js'
import CSS_LIVE from './live-artifact.css'

const say = (error) => String(error?.message ?? error).trim() || 'That did not go through. Try again.'

/** The real run in the turn: true state, real steps, Stop, Retry and Open in Under the desk. */
export function LiveTurnCard({ artifact = null, runStop = null, runResume = null } = {}) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (!artifact?.id || artifact.kind !== 'live' || !liveShows(artifact)) return null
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
    openDeskRun(view.runId)
  }

  return (
    <article className="hja-live-card" data-hj-artifact={artifact.id} data-hj-live-state={view.stateKey}>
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
    </article>
  )
}

export default { LiveTurnCard }
