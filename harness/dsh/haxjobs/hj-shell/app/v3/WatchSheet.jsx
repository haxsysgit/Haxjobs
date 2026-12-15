// Plan 033 S6: the Watch tower sheet. Shows where the watch is configured, when it last and next looks, today's inbox,
// and lets the person run the board check now or build today's morning. Configuration comes from the watch read; the
// Run now button calls the host, which runs campaign/bin/watch.mjs and returns counts only.
import React, { useEffect, useState } from 'react'
import { Icon } from './icons.jsx'
import { useV3, reloadV3 } from './store.js'
import { op, watchRun } from '../live.js'

const clockText = (w) => {
  if (!w) return ''
  if (!w.last_run) return 'Not looked yet'
  return `${w.last_day ?? ''} ${w.last_run_when ?? ''}`.trim() || 'Looked'
}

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

  const refresh = async () => { await reloadV3(['watch', 'morning', 'today', 'foryou', 'jobsNew', 'jobs']) }

  const build = async () => {
    if (busy) return
    setBusy('build'); setNote(null)
    try {
      await op({ op: 'morning_build' })
      await refresh()
      setNote('Your morning is built. Close this and read it in Hax.')
    } catch (e) { setNote('The morning could not be built. Try again when you can.'); console.warn('haxjobs: morning build failed', e) } finally { setBusy(null) }
  }

  const run = async () => {
    if (busy) return
    setBusy('run'); setNote(null)
    try {
      const out = await watchRun()
      const matching = Number(out?.matching ?? out?.found ?? 0)
      let built = true
      try { await op({ op: 'morning_build' }) } catch (e) { built = false; console.warn('haxjobs: morning build after the watch failed', e) }
      await refresh()
      const watchLine = matching ? `The watch finished: ${matching} matching role${matching === 1 ? '' : 's'} in the inbox.` : 'The watch finished and found nothing new.'
      setNote(!built ? `${watchLine} The morning could not be built; press Build today's morning to try again.` : `${watchLine} Your morning is built; open Jobs and To decide to check the new ones.`)
    } catch (e) { setNote('The watch did not finish. ' + String(e?.message ?? e).slice(0, 140)); console.warn('haxjobs: watch run failed', e) } finally { setBusy(null) }
  }

  const sources = w?.sources ?? null
  const today = w?.today?.record ?? null
  return (
    <>
      <div className="scrim scrim-fy anim" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }} />
      <aside className="fy-sheet watch-sheet anim" role="dialog" aria-modal="true" aria-label="Watch tower">
        <div className="sheet-head">
          <div>
            <h2>Watch tower</h2>
            <p>{w ? `${w.schedule.times.join(' and ')} ${w.schedule.zone}${w.schedule.auto ? ' · automatic runs on' : ''}` : 'Reading the watch…'}</p>
          </div>
          <button className="iconbtn" type="button" onClick={onClose} aria-label="Close Watch tower"><Icon name="close" size={14} /></button>
        </div>
        <div className="fy-body watch-body">
          {note ? <p className="fy-note" role="alert">{note}</p> : null}
          {state.errors.watch ? <p className="empty-line" role="alert">{state.errors.watch}</p> : null}
          {!w ? <p className="empty-line">{state.loading ? 'Reading the watch…' : 'The watch could not be read.'}</p> : (
            <>
              <section className="watch-status" aria-label="Watch status">
                <div className="watch-stat"><span>Last look</span><b>{clockText(w)}{w.read?.boards ? ` · ${w.read.boards} boards` : ''}{w.last_found ? ` · ${w.last_found} new` : ''}</b></div>
                <div className="watch-stat"><span>Next look</span><b>{w.next_run_when ? `${w.next_run_when} ${w.schedule.zone}` : 'Not set'}</b></div>
                <div className="watch-stat"><span>Today's inbox</span><b>{today ? `${today.found} new · ${today.read?.boards ?? 0} boards` : 'Nothing yet'}</b></div>
              </section>
              <div className="watch-acts">
                <button className="btn primary" type="button" onClick={run} disabled={Boolean(busy)}>{busy === 'run' ? 'The watch is looking…' : 'Run the watch now'}</button>
                <button className="btn ghost" type="button" onClick={build} disabled={Boolean(busy)}>{busy === 'build' ? 'Building…' : "Build today's morning"}</button>
              </div>
              {busy === 'run' ? <p className="watch-running"><span className="running-dot" aria-hidden="true" /> The watch is checking the boards now. This can take a minute or two; it writes new roles to the inbox and then builds your morning.</p> : null}
              <section className="watch-sec">
                <h3>How your morning works</h3>
                <ol className="watch-steps">
                  <li>The watch checks your boards at <b>08:00</b> and <b>20:00</b> ({w.schedule.zone}) and writes new roles to your inbox; <b>Run the watch now</b> does the same check on demand.</li>
                  <li>New roles show in <b>Jobs → To decide</b> as found, ready to check; your track agents and Hax check the ones worth a look.</li>
                  <li>The <b>08:00</b> run also builds your morning; <b>Build today's morning</b> builds it now. Your morning shows what needs you and one job worth a look.</li>
                  <li>Talk to Hax in the box at the bottom of Hax for anything, and answer what needs you in For you.</li>
                </ol>
              </section>
              <section className="watch-sec">
                <h3>What the watch reads</h3>
                <div className="watch-grid">
                  <div><b>{sources?.companies ?? 0}</b><span>employer boards</span></div>
                  <div><b>{sources?.sweep_boards ?? 0}</b><span>sweep boards</span></div>
                  <div><b>{sources?.sites ?? 0}</b><span>careers sites</span></div>
                  <div><b>{sources?.notices_queries ?? 0}</b><span>notice queries</span></div>
                  <div><b>{sources?.recon_questions ?? 0}</b><span>recon questions</span></div>
                </div>
                <p className="watch-note">Configured in your folder: <code>{w.files.sources}</code> (the employer boards), <code>{w.files.sweep}</code> (the discovery sweep: {(sources?.sweep_systems ?? []).join(', ') || 'none'}), <code>{w.files.sites}</code> (careers sites), <code>{w.files.notices}</code>, <code>{w.files.recon}</code>, and the steps in <code>campaign/watch/watch-tower.md</code>. To change what it watches, edit those files or ask Hax to change them.</p>
              </section>
              <p className="watch-note">{w.schedule.auto ? 'Automatic runs are on: 08:00 builds the morning, 20:00 only looks. ' : 'Automatic runs are off until the live app runs them. '}Run now does the board check and builds the morning; Hax does the watch tower\'s other steps (mail, fitting, drafting, events) from <code>campaign/watch/watch-tower.md</code> when asked.</p>
            </>
          )}
        </div>
      </aside>
    </>
  )
}

export default WatchSheet
