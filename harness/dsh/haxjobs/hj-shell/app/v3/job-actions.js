// Plan 047: one way to act on a job, whichever page the button is on. Every action is an app job op named for this one
// job; a change can be undone, and a started run can be stopped, from the same short bar.
import { op } from '../live.js'
import { markJobTask, reloadV3 } from './store.js'
import { showUndo } from './undo.js'

const TASK = { check: ['Checking it', 'Checking it.'], ready: ['Getting it ready', 'Getting it ready.'], apply: ['Applying for it', 'Applying for it.'], lead_ready: ['Getting the lead ready', 'Getting the lead ready.'] }
const DONE = {
  job_aside: ['Put aside.', 'job_restore'], job_restore: ['Brought back.', 'job_aside'], later: ['Kept for later.', 'not_later'],
  not_later: ['Back in your jobs.', 'later'], job_sent: ['Marked as sent.', 'job_unsent'],
  prep_discard: ['Discarded.', 'prep_restore'], prep_restore: ['Brought back.', 'prep_discard'],
}
export const LATER = Object.freeze({ id: 'later', label: 'Later', op: 'later', kind: 'instant', quiet: true })

export const refreshJobs = () => reloadV3(['foryou', 'today', 'jobsNew', 'jobs', 'wayin', 'people', 'holds', 'roles'])

/** Runs one action on one job. `after` re-reads the page it was pressed on. Resolves with the run's session id, if any. */
export async function runJobAction(action, appId, { runStop = null, after = async () => {} } = {}) {
  const again = () => Promise.all([after(), refreshJobs()])
  const out = await op({ op: action.op, app_id: appId, ...(action.paper ? { paper: action.paper } : {}) })
  if (action.kind === 'task') {
    const sid = out?.sessionId ?? null
    const [label, said] = TASK[action.id] ?? TASK.ready
    if (sid) markJobTask(appId, { sessionId: sid, label, at: Date.now() })
    showUndo({ text: said, undo: async () => {
      if (sid && typeof runStop === 'function') { try { await runStop(sid) } catch (e) { console.warn('haxjobs: could not stop the task', e) } }
      markJobTask(appId, null)
      await again()
    } })
    return { sessionId: sid }
  }
  const [text, back] = DONE[action.op] ?? []
  if (text) showUndo({ text: action.op === 'prep_discard' && out?.said ? out.said : text, undo: async () => { await op({ op: back, app_id: appId }); await again() } })
  await again()
  return { sessionId: null }
}
