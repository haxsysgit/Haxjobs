// Plan 048 slice 3: what each job task used. The app starts a session for one job; this adds up the model use DSH
// reports on each reply and writes one learning record when the turn ends. Only counts are kept, never the words.
// Helpers a task starts have their own sessions and are not counted here.
import { recordRunUsage } from '../../../../hj/lib/learning.mjs'
import { usageOf } from '../../../../hj/lib/boundedhax.mjs'
import { activeRun } from '../../../../hj/lib/runcontext.mjs'
import { addRunTokens } from '../../../../hj/lib/strategyrun.mjs'

const OUTCOME = { completed: 'ok', aborted: 'stopped', interrupted: 'stopped' }

/** Listen for job tasks. `started` is the app's map from session id to the task it started. Returns the off switch. */
export function attachTaskUsage(ctx, { root, started, homeId = null, now = () => new Date(), log = (message, error) => console.warn(message, error?.message ?? error) }) {
  if (!root || typeof ctx?.on !== 'function') return () => {}
  const open = new Map()
  const openRuns = new Map()
  const off = ctx.on('session/event', (session, event) => {
    const id = session?.id ?? session?.sessionId
    if (!id) return
    if (event?.type === 'assistant/message') {
      const app_id = open.get(id)?.app_id ?? started.get(id)?.app_id
      const used = usageOf({ usage: event.data?.usage })
      if (app_id) {
        const sum = open.get(id) ?? { app_id, input: 0, output: 0, from: now().getTime() }
        sum.input += used.input_tokens
        sum.output += used.output_tokens
        open.set(id, sum)
      }
      let active = null
      try { active = activeRun(root) } catch { active = null }
      const runId = started.get(id)?.owner_run ?? (active && (active.session_id === id || (!active.session_id && id === homeId)) ? active.run_id : null)
      if (runId) {
        const sum = openRuns.get(id) ?? { runId, input: 0, output: 0 }
        sum.runId = runId
        sum.input += used.input_tokens
        sum.output += used.output_tokens
        openRuns.set(id, sum)
      }
    } else if (event?.type === 'turn/end' && open.has(id)) {
      const { app_id, input, output, from } = open.get(id)
      open.delete(id)
      const at = now()
      const outcome = OUTCOME[event.data?.reason?.kind] ?? 'error'
      const ownerRun = started.get(id)?.owner_run ?? null
      try {
        recordRunUsage(root, { run_id: ownerRun ?? `task-${at.getTime()}-${String(id).slice(-8)}`, agent_id: 'hax', app_id, input_tokens: input, output_tokens: output, ms: Math.max(0, at.getTime() - from), outcome, note: outcome === 'ok' ? 'A job task finished.' : 'A job task did not finish.', now: at })
      } catch (error) { log('hj-data: could not record what a job task used', error) }
    }
    if (event?.type === 'turn/end' && openRuns.has(id)) {
      const { runId, input, output } = openRuns.get(id)
      openRuns.delete(id)
      try { addRunTokens(root, runId, input + output, { now: now() }) } catch (error) { log('hj-data: could not add model use to its run', error) }
    }
  })
  return () => { off?.(); open.clear(); openRuns.clear() }
}
