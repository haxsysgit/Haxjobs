// Plan 033 S6, distilled 2026-12-15: the watch sheet, opened from Under the desk. When it last and next looks, what it
// reads, a Look now, and how to change it behind a fold. Configuration comes from the watch read; the
// Run now button calls the host, which runs campaign/bin/watch.mjs and returns counts only.
import React, { useEffect, useState } from 'react'
import { Icon } from './icons.jsx'
import { useV3, reloadV3 } from './store.js'
import { op, watchRun } from '../live.js'
import { watchClock } from './team.js'

const clockText = (w) => (w && w.last_run ? watchClock(w) : 'Not looked yet')

export function WatchSheet({ onClose }) {
  const state = useV3()
  const w = state.data.watch
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  useEffect(() => {
    const onKey = (event) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation?.()
      onClose?.()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const refresh = async () => { await reloadV3(['watch', 'morning', 'today', 'foryou', 'jobsNew', 'jobs', 'mailPeople', 'mailActivity', 'hub']) }

  // Owner, 2026-12-15: the morning is a folded report, never a button. A look here also refreshes the morning snapshot
  // quietly, so the report has what the watch found; nothing asks the person to build it.
  const run = async () => {
    if (busy) return
    setBusy('run'); setNote(null)
    try {
      const out = await watchRun()
      const matching = Number(out?.matching ?? out?.found ?? 0)
      const mail = out?.mail ?? null
      try { await op({ op: 'morning_build' }) } catch (e) { console.warn('haxjobs: morning snapshot after the watch failed', e) }
      await refresh()
      const said = []
      said.push(matching ? `${matching} new role${matching === 1 ? '' : 's'} to check in Jobs.` : 'Nothing new this time.')
      if (mail && mail.ok) {
        if (mail.written) said.push(`${mail.written} new message${mail.written === 1 ? '' : 's'} read and tied to your jobs.`)
        else if (mail.accounts) said.push('Mail checked; nothing new to add.')
      } else if (mail && mail.error) said.push(`Mail: ${mail.error}`)
      setNote({ text: said.join(' '), error: false })
    } catch (e) { setNote({ text: 'The watch did not finish. ' + String(e?.message ?? e).slice(0, 140), error: true }); console.warn('haxjobs: watch run failed', e) } finally { setBusy(null) }
  }

  const sources = w?.sources ?? null
  const last = w ? [clockText(w), w.read?.boards ? `${w.read.boards} boards` : '', w.last_found ? `${w.last_found} new` : ''].filter(Boolean).join(' · ') : ''
  return (
    <>
      <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }} />
      <aside className="fy-sheet watch-sheet anim" role="dialog" aria-modal="true" aria-label="The watch">
        <div className="sheet-head">
          <div>
            <h2>The watch</h2>
            <p>{w ? (w.next_run_when ? `Next look ${w.next_run_when}` : 'No next look set') : 'Reading the watch…'}</p>
          </div>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close the watch"><Icon name="close" size={14} /></button>
        </div>
        <div className="fy-body watch-body">
          {state.errors.watch ? <p className="empty-line" role="alert">{state.errors.watch}</p> : null}
          {!w ? <p className="empty-line">{state.loading ? 'Reading the watch…' : 'The watch could not be read.'}</p> : (
            <>
              <div className="watch-now">
                <span className={`sdot ${busy === 'run' ? 'is-running' : 'is-done'}`} aria-hidden="true" />
                <span className="watch-now-text">{busy === 'run' ? 'Looking at your boards…' : `Last look ${last}`}</span>
                <button className="btn ghost small" type="button" onClick={run} disabled={Boolean(busy)}>{busy === 'run' ? 'Looking…' : 'Look now'}</button>
              </div>
              {note ? <p className={`fy-note${note.error ? '' : ' is-ok'}`} role={note.error ? 'alert' : 'status'}>{note.text}</p> : null}
              <div className="watch-grid">
                <div><b>{sources?.companies ?? 0}</b><span>employer boards</span></div>
                <div><b>{sources?.sweep_boards ?? 0}</b><span>sweep boards</span></div>
                <div><b>{sources?.sites ?? 0}</b><span>careers sites</span></div>
                <div><b>{sources?.notices_queries ?? 0}</b><span>notice queries</span></div>
                <div><b>{sources?.recon_questions ?? 0}</b><span>recon questions</span></div>
              </div>
              <details className="watch-more">
                <summary>How it works <Icon name="chev" size={13} /></summary>
                <p>It looks at {w.schedule.times.join(' and ')} ({w.schedule.zone}){w.schedule.auto ? '' : ' once the live app runs it'}. New roles land in Jobs, To decide, and Hax checks the ones worth a look. It also reads new mail, if Gmail is connected, and ties the sure matches to their jobs.</p>
                <p>To change what it watches, ask Hax, or edit <code>{w.files.sources}</code>, <code>{w.files.sweep}</code>, <code>{w.files.sites}</code>, <code>{w.files.notices}</code> and <code>{w.files.recon}</code>.</p>
              </details>
            </>
          )}
        </div>
      </aside>
    </>
  )
}

export default WatchSheet
