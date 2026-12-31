// Plan 059: recruiter leads belong in Needs you, not as a second primary action on For you. The leads read is in the
// shared app state; every action here is the real lead operation and the row shows only facts the read carries.
import React, { useMemo, useState } from 'react'
import { useV3, reloadV3, openJob, openDeskRun } from './store.js'
import { op } from '../live.js'
import { leadRows } from './caseView.js'
import { showUndo } from './undo.js'
import CSS_LEADS from './leads.css'

const LEAD_RELOAD = ['leads', 'holds', 'jobs', 'jobsNew', 'foryou', 'hub', 'teamDay', 'tracks', 'wayin']
const initialsOf = (text) => String(text || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]).join('').toUpperCase() || '?'

export function RecruiterLeads() {
  const state = useV3()
  const data = state.data
  const errors = state.errors || {}
  const [busyId, setBusyId] = useState(null)
  const [tasks, setTasks] = useState({})
  const [errs, setErrs] = useState({})
  const rows = useMemo(() => leadRows(data.leads), [data.leads])
  const heldIds = useMemo(() => {
    const list = Array.isArray(data.holds) ? data.holds : Array.isArray(data.holds?.holds) ? data.holds.holds : []
    return new Set(list.map((h) => h && h.id).filter(Boolean))
  }, [data.holds])
  const visible = rows.filter((lead) => !heldIds.has(lead.appId))
  if (data.leads == null && !errors.leads) return null
  if (errors.leads) {
    return (
      <section className="ny-group ny-leads" aria-label="Recruiter leads">
        <style>{CSS_LEADS}</style>
        <h3 className="ny-group-head">Recruiter leads</h3>
        <p className="ny-lead-error" role="alert">Could not read the recruiter leads.</p>
      </section>
    )
  }
  if (!visible.length) return null

  const getReady = async (lead) => {
    if (busyId) return
    setBusyId(`${lead.appId}:ready`); setErrs((prev) => ({ ...prev, [lead.appId]: '' }))
    try {
      const out = await op({ op: 'lead_ready', app_id: lead.appId })
      setTasks((prev) => ({ ...prev, [lead.appId]: { sessionId: out?.sessionId || null, at: Date.now() } }))
      await reloadV3(LEAD_RELOAD)
    } catch (e) {
      setErrs((prev) => ({ ...prev, [lead.appId]: 'That did not finish. Try again when you can.' }))
      console.warn('haxjobs: could not start the lead workflow', e)
    } finally { setBusyId(null) }
  }
  const putAside = async (lead) => {
    if (busyId) return
    setBusyId(`${lead.appId}:aside`); setErrs((prev) => ({ ...prev, [lead.appId]: '' }))
    try {
      await op({ op: 'job_aside', app_id: lead.appId, reason: 'Not this one (the owner, from Needs you)' })
      showUndo({
        text: 'Put aside.',
        undo: async () => { await op({ op: 'job_restore', app_id: lead.appId }); await reloadV3(LEAD_RELOAD) },
      })
      await reloadV3(LEAD_RELOAD)
    } catch (e) {
      setErrs((prev) => ({ ...prev, [lead.appId]: 'That did not finish. Try again when you can.' }))
      console.warn('haxjobs: could not put the lead aside', e)
    } finally { setBusyId(null) }
  }

  return (
    <section className="ny-group ny-leads" aria-label="Recruiter leads">
      <style>{CSS_LEADS}</style>
      <h3 className="ny-group-head">Recruiter leads</h3>
      <div className="ny-lead-list">
        {visible.map((lead) => {
          const busy = Boolean(busyId && String(busyId).startsWith(`${lead.appId}:`))
          const starting = busyId === `${lead.appId}:ready`
          const task = tasks[lead.appId] || null
          const err = errs[lead.appId] || ''
          const title = lead.role ? `${lead.role} at ${lead.company}` : lead.company
          const disabled = busy || Boolean(task)
          return (
            <div key={lead.appId} className={`ny-lead${task ? ' is-working' : ''}`}>
              <span className="ny-lead-avatar" aria-hidden="true">{initialsOf(lead.sender || lead.company || '?')}</span>
              <div className="ny-lead-copy">
                <strong className="ny-lead-title">{lead.company}</strong>
                {lead.role ? <p className="ny-lead-role">{lead.role}</p> : null}
                {lead.ready && !task ? <p className="ny-lead-state">{lead.readinessWord || 'Ready for you to name'}</p> : null}
                {task ? (
                  <p className="ny-lead-note" role="status">
                    {task.sessionId
                      ? <button type="button" className="link" onClick={() => openDeskRun(task.sessionId)}>Watch Hax get it ready</button>
                      : `Hax is getting ${lead.company} ready.`}
                  </p>
                ) : null}
                {err ? <p className="ny-lead-error" role="alert">{err}</p> : null}
              </div>
              <div className="ny-lead-acts">
                <button type="button" className="btn primary small" disabled={disabled} onClick={() => getReady(lead)} aria-label={`Get ${title} ready`}>
                  {starting ? 'Starting…' : 'Get it ready'}
                </button>
                <button type="button" className="link quiet" onClick={() => openJob(lead.appId)} aria-label={`Open ${title}`}>Open</button>
                <button type="button" className="link quiet" disabled={disabled} onClick={() => putAside(lead)} aria-label={`Put ${title} aside`}>Put aside</button>
              </div>
            </div>
          )
        })}
      </div>
    </section>
  )
}

export default RecruiterLeads
