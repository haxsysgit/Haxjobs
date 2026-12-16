// Plan 034: the people behind a job, on A job, in the same language as everywhere a person shows (PersonParts). One
// status sentence for the job's people and its next step, the opener for whoever goes first, the job's own actions
// (find the people, ask Hax, bin or bring them back), then each person as a row that opens in place with the same
// status, actions and details as in the rest of the app. Finding them is a step of applying for the job.
import React, { useMemo, useState } from 'react'
import { op } from '../live.js'
import { useV3, reloadV3, openDeskRun } from './store.js'
import { showUndo } from './undo.js'
import { PersonItem, PersonOpener, CSS_PERSON } from './PersonParts.jsx'
import { peopleFrom, peopleForJob, jobPeopleSummary } from './people.js'
import { todayInLondon } from './network.js'

const RELOAD = ['wayin', 'people', 'holds', 'roles', 'jobsNew', 'jobs', 'today', 'foryou']

export function JobPeople({ way, appId, runStop }) {
  const state = useV3()
  const today = todayInLondon()
  const [openId, setOpenId] = useState(null)
  const [busy, setBusy] = useState(null)
  const [note, setNote] = useState(null)
  const [noteRun, setNoteRun] = useState(null)
  const [error, setError] = useState(null)
  const { rows } = useMemo(() => peopleFrom(state.data, today), [state.data.people, state.data.roles, state.data.wayin, state.data.holds, state.data.events, today])
  if (!way || typeof way !== 'object') return null
  const people = peopleForJob(rows, appId)
  const summary = jobPeopleSummary(way, people, today)
  const first = people.find((p) => p.wayJob?.first && p.wayJob.appId === appId) || null
  const active = people.filter((p) => !p.binned && p.stageKey !== 'closed')

  const act = async (body, undoOp = null) => {
    setBusy(body.op); setError(null); setNote(null); setNoteRun(null)
    try {
      const out = await op(body)
      await reloadV3(RELOAD)
      if (body.op === 'way_start' || body.op === 'way_ask') {
        setNote(body.op === 'way_start' ? 'Hax is finding the people. Watch it in Under the desk.' : 'Hax is looking at the people. Watch it in Under the desk.')
        setNoteRun(out?.sessionId || null)
        if (out?.sessionId && typeof runStop === 'function') {
          showUndo({ text: body.op === 'way_start' ? 'Hax is finding the people.' : 'Hax is looking at the people.', undo: async () => { try { await runStop(out.sessionId) } catch (e) { console.warn('haxjobs: could not stop the task', e) } await reloadV3(RELOAD) } })
        }
      } else {
        setNote(out?.said || 'Done.')
        if (undoOp) showUndo({ text: out?.said || 'Done.', undo: async () => { await op({ op: undoOp, app_id: appId }); await reloadV3(RELOAD) } })
      }
    } catch (e) {
      setError('That did not finish. Try again when you can.')
      console.warn('haxjobs: could not act on the job people', e)
    } finally { setBusy(null) }
  }

  return (
    <section className="job-sec job-people" aria-label="People behind this job">
      <style>{CSS_PERSON}</style>
      <div className="sec-head"><h2 className="h2">People</h2><span className="sec-note">{people.length ? `${people.length} behind this job` : 'None found yet'}</span></div>
      {summary.action ? (
        <p className="pp-next" title={summary.head}>
          <span>{summary.action}</span>
          {summary.whose === 'Yours' ? <span className="pp-tag">yours</span> : null}
          {summary.mark ? <span className={`pp-due${summary.late ? ' late' : ''}`}>{summary.mark}</span> : null}
        </p>
      ) : <p className="pp-quiet">{summary.head}</p>}
      {way.state !== 'binned' && first && first.stageKey !== 'talking' ? <PersonOpener plan={first.plan} /> : null}
      <div className="pp-acts">
        {way.state === 'binned' ? (
          <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ op: 'way_restore', app_id: appId }, 'way_bin')}>Bring back</button>
        ) : (
          <>
            {!active.length && !people.some((p) => p.binned) ? <button type="button" className="btn small primary" disabled={Boolean(busy)} onClick={() => act({ op: 'way_start', app_id: appId })}>{busy === 'way_start' ? 'Starting…' : 'Find the people'}</button> : null}
            <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_ask', app_id: appId })}>{busy === 'way_ask' ? 'Starting…' : 'Ask Hax'}</button>
            {people.length ? <button type="button" className="btn small quiet" disabled={Boolean(busy)} onClick={() => act({ op: 'way_bin', app_id: appId }, 'way_restore')}>Bin the people</button> : null}
          </>
        )}
      </div>
      {note ? (
        <p className="pp-note" role="status">
          {noteRun && note.includes('Watch it in Under the desk')
            ? <>{note.split('Watch it in Under the desk')[0]}<button type="button" className="link" onClick={() => openDeskRun(noteRun)}>Watch it in Under the desk</button>.</>
            : note}
        </p>
      ) : null}
      {error ? <p className="pp-error" role="alert">{error}</p> : null}
      {way.state !== 'binned' && people.length ? (
        <div className="pp-list job-people-list">
          {people.map((p) => (
            <PersonItem key={p.id} person={p} today={today} appId={appId} open={openId === p.id} onToggle={() => setOpenId(openId === p.id ? null : p.id)} tag={first?.id === p.id ? 'goes first' : ''} />
          ))}
        </div>
      ) : null}
    </section>
  )
}

export default JobPeople
