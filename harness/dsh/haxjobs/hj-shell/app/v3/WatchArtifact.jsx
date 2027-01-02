// Plan 059 slice 3E: an active watch as an app-owned persistent artifact. The host sends this record only while the
// real schedule is off or the last look failed. The shelf card is the index and the detail sheet shows the real
// schedule times, next look, last look and failure, with Pause or Resume schedule through the real Settings owner
// route and Open watch through the real watch tower. No schedule switch is invented and no time is made up here.
import React, { useState } from 'react'
import { settingsOwner } from '../live.js'
import { refreshArtifacts } from '../artifact-store.js'
import { openWatch, reloadV3 } from './store.js'
import { showUndo } from './undo.js'
import { CardHead, useFold } from './Fold.jsx'
import { Icon } from './icons.jsx'
import { watchOnShelf, watchView } from './watch-artifact.js'
import CSS_WATCH from './watch-artifact.css'

const say = (error) => String(error?.message ?? error).trim() || 'That did not go through. Try again.'

/** The real title the sheet header and the shelf card show for an active watch. */
export function watchArtifactTitle(artifact = null) {
  return watchView(artifact).title
}

/** The compact shelf card: Watch paused or Watch needs a look, the real schedule, next and last line, and the fold chevron. */
export function WatchShelfCard({ artifact = null, onOpen = null } = {}) {
  const [open, fold] = useFold(`artifact:${artifact?.id ?? 'watch'}`, true)
  const view = watchView(artifact)
  if (!artifact?.id || !watchOnShelf(artifact)) return null
  return (
    <article className="hjf hjf-card hjj hja-watch-card" data-hj-artifact-card={artifact.id} aria-label={view.title}>
      <style>{CSS_WATCH}</style>
      <CardHead over={<><span>Watch</span><i aria-hidden="true">·</i><span>Hax</span></>}
        status={{ label: view.statusLabel, tone: view.tone, state: view.statusState }}
        title={view.title} name={view.title} onTitle={onOpen} titleHint="Open the watch"
        open={open} onFold={fold} />
      {open ? (
        <div className="hja-watch-card-body" onClick={(event) => { if (!event.target.closest('button, a')) onOpen?.() }}>
          <p className="hja-watch-card-say">{view.line}</p>
          {view.meta ? <p className="hja-watch-card-meta">{view.meta}</p> : null}
        </div>
      ) : null}
    </article>
  )
}

/** The active watch in the detail sheet: real schedule facts, the real schedule toggle and Open watch. */
export function WatchArtifactSheet({ artifact = null, onClose = null } = {}) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  if (!artifact?.id || artifact.kind !== 'watch' || !watchOnShelf(artifact)) return null
  const view = watchView(artifact)
  const toggle = view.toggle

  const changeSchedule = async (next) => {
    if (busy || !toggle || typeof next !== 'boolean') return
    setBusy(next ? 'resume' : 'pause')
    setError(null)
    try {
      await settingsOwner({ watch: { schedule: next } })
      showUndo({
        text: next ? 'Watch schedule is on again.' : 'Watch schedule is paused.',
        undo: async () => {
          await settingsOwner({ watch: { schedule: !next } })
          await Promise.allSettled([reloadV3(['settings', 'watch']), refreshArtifacts()])
        },
      })
      await Promise.allSettled([reloadV3(['settings', 'watch']), refreshArtifacts()])
    } catch (failure) {
      setError(say(failure))
    } finally {
      setBusy(null)
    }
  }

  const openTheWatch = () => {
    onClose?.()
    reloadV3(['watch']).catch(() => {})
    openWatch()
  }

  return (
    <article className="hja-watch-sheet" data-hj-artifact-sheet={artifact.id} data-hj-watch-control={view.control}>
      <style>{CSS_WATCH}</style>
      <section className={`hja-watch-state is-${view.control}`} role="status" aria-label={view.title}>
        <h3>{view.title}</h3>
        <p>{view.say}</p>
      </section>
      <dl className="hja-watch-facts">
        {view.facts.map((row) => (
          <div key={row.key}><dt>{row.label}</dt><dd>{row.value}</dd></div>
        ))}
      </dl>
      {error ? <p className="hja-watch-error" role="alert">{error}</p> : null}
      <div className="hja-watch-acts">
        {toggle ? (
          <button type="button" className={`hja-watch-schedule${view.control === 'resume' ? ' is-primary' : ''}`}
            disabled={busy !== null} onClick={() => changeSchedule(toggle.next)}>
            {busy === toggle.action ? toggle.busyLabel : toggle.label}
          </button>
        ) : null}
        <button type="button" className={`hja-watch-open${view.control === 'retry' ? ' is-primary' : ''}`} onClick={openTheWatch}>
          Open watch<Icon name="arrow" size={14} />
        </button>
      </div>
      <p className="hja-watch-note">The schedule is the real watch setting. Open watch opens the watch tower and its last look.</p>
    </article>
  )
}

export default { WatchShelfCard, WatchArtifactSheet, watchArtifactTitle }
