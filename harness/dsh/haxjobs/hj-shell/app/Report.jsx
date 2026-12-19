// Plan 033: Hax's folded report, at the top of the conversation in every phase (the blank home and a thread).
// It is mounted through `conversation.hero.frame` (root scope), so it stays inside DSH's own conversation panel and
// does not replace the hero or draw a dashboard. There is no report read yet: shapeReport reads only the existing
// watch, foryou, today and jobsNew reads, and a missing read is a clearly marked zero state, never invented data.
import React, { useEffect } from 'react'
import { useV3, loadV3, reloadV3, getV3 } from './v3/store.js'
import { shapeReport } from './report.js'
import { Icon } from './v3/icons.jsx'
import { goPlace } from './v3/store.js'
import CSS_REPORT from './report.css'

const READ_LABEL = { watch: 'the watch', foryou: 'Needs you', today: 'today', jobsNew: 'Jobs', wayin: 'the job people' }

/** `conversation.hero.frame` layer: the quiet report line before the scroll body, then the children unchanged. */
export function ReportFrame({ hero = false, children }) {
  return (
    <>
      <ReportLine hero={hero} />
      {children}
    </>
  )
}

export function ReportLine({ hero = false }) {
  const state = useV3()
  useEffect(() => {
    const run = async () => {
      try {
        // The first Hax open loads the window's reads; a return to Hax only refreshes the four the report speaks from.
        if (getV3().loaded) await reloadV3(['watch', 'foryou', 'today', 'jobsNew', 'wayin'])
        else await loadV3()
      } catch { /* a failed read leaves its zero state, never a guess */ }
    }
    run()
    const refresh = () => { run() }
    globalThis.addEventListener?.('focus', refresh)
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || !document.hidden) run()
    }, 20000)
    return () => {
      clearInterval(timer)
      globalThis.removeEventListener?.('focus', refresh)
    }
  }, [])
  const errors = { watch: state.errors.watch, foryou: state.errors.foryou, today: state.errors.today, jobsNew: state.errors.jobsNew, wayin: state.errors.wayin }
  const report = shapeReport({
    watch: state.data.watch,
    foryou: state.data.foryou,
    today: state.data.today,
    jobsNew: state.data.jobsNew,
    network: state.data.wayin,
    loaded: state.loaded,
    errors,
  })
  const failed = report.errors.map((key) => READ_LABEL[key] || key)
  const zero = report.state === 'loading'
    ? 'Reading the report…'
    : report.state === 'not_yet'
      ? 'No report read yet: nothing is recorded in the watch, Needs you or Jobs.'
      : report.state === 'quiet'
        ? 'Nothing new is recorded for today.'
        : null
  return (
    <div className="hj-report-slot" data-hero={hero ? 'true' : undefined} data-state={report.state}>
      <style>{CSS_REPORT}</style>
      <details className="hj-report">
        <summary>
          <span className="hj-report-title">Report</span>
          <span className="hj-report-sep" aria-hidden="true">{' · '}</span>
          <span className="hj-report-sum">{report.summary}</span>
          <Icon name="chev" size={14} className="hj-report-chev" />
        </summary>
        <div className="hj-report-body">
          {report.lines.length ? (
            <dl className="hj-report-list">
              {report.lines.map((line) => (
                <div key={line.key}>
                  <dt>{line.label}</dt>
                  <dd>{line.text}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {zero ? <p className="hj-report-zero">{zero}</p> : null}
          {report.state === 'waiting' || report.state === 'changed' ? (
            <p className="hj-report-acts">
              <button type="button" className="hj-report-act" onClick={() => { try { globalThis.dispatchEvent?.(new CustomEvent('haxjobs:open-foryou')) } catch { /* ignore */ } }}>Open Needs you</button>
              <button type="button" className="hj-report-act" onClick={() => goPlace('hj-jobs')}>See Jobs</button>
            </p>
          ) : null}
          {failed.length ? <p className="hj-report-note">Could not read {failed.join(', ')}. Nothing is shown for those reads.</p> : null}
        </div>
      </details>
    </div>
  )
}

export default ReportFrame
