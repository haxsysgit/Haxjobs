// The search as one table, a row a job, so that plain rules can read it. Nothing here is stored: it is worked out from
// the timeline, the job checks and the person's lines of work each time.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { effective, readTimeline } from './timeline.mjs'
import { readModelTracks } from './tracks.mjs'
import { trackForRole } from './wayin.mjs'

const RUNGS = ['talk', 'interview', 'offer', 'job']
const RUNG_OF = { screen: 'talk', task: 'talk', interview: 'interview', offer: 'offer', accepted: 'job' }
const read = (file) => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')).data ?? null : null } catch { return null } }

/** The lines of work the person is going for now. */
export const activeLines = (root) => readModelTracks(root).map((t) => ({ id: t.id, ...t.values })).filter((t) => t.state !== 'removed')

export function searchTable(root) {
  const p = paths(root)
  const file = join(p.root, 'campaign', 'timeline.jsonl')
  if (!existsSync(file)) return []
  const lines = activeLines(root)
  const jobs = new Map()
  for (const e of effective(readTimeline(file).events)) {
    if (!e.app_id) continue
    if (!jobs.has(e.app_id)) jobs.set(e.app_id, { app_id: e.app_id, role: null, company: null, profile: null, url: null, city: null, score: null, verdict: null, pay_points: null, sent: false, sent_at: null, contacted: false, reached: null, rejected_after_days: null })
    const j = jobs.get(e.app_id)
    const reach = (rung) => { if (rung && RUNGS.indexOf(rung) > RUNGS.indexOf(j.reached)) j.reached = rung }
    if (e.event === 'role/scored') {
      for (const k of ['role', 'company', 'profile', 'url', 'city', 'score', 'verdict']) j[k] = e[k] ?? j[k]
      j.pay_points = e.parts?.P ?? j.pay_points
    } else if (e.event === 'application/submitted') { j.sent = true; j.sent_at ??= e.ts } else if (e.event === 'outreach/sent') j.contacted = true
    else if (e.event === 'interview/scheduled') reach('interview')
    else if (e.event === 'outcome/recorded') reach(RUNG_OF[e.outcome])
    else if (e.event === 'response/received') {
      reach(RUNG_OF[e.kind])
      if (e.kind === 'rejection' && j.sent_at && j.rejected_after_days === null) j.rejected_after_days = Math.max(0, Math.round((Date.parse(e.arrived_at ?? e.received_at ?? e.ts) - Date.parse(j.sent_at)) / 864e5))
    }
  }
  return [...jobs.values()].map((j) => {
    const dir = join(p.root, 'campaign', 'applications', j.app_id, 'assess')
    const gates = read(join(dir, 'gates.json'))
    return {
      ...j,
      line: trackForRole(lines, { profile: j.profile, role: j.role ?? j.app_id.slice(11).replace(/-/g, ' '), company: j.company ?? '', url: j.url ?? '' })?.id ?? null,
      too_far: gates?.stopped_at === 'place' ? read(join(dir, 'facts.json'))?.place?.city ?? null : null,
      asked: (read(join(dir, 'evidence.json'))?.requirements ?? []).map((r) => ({ text: String(r.text ?? ''), shown: r.state === 'met', lacked: r.state === 'missing' })),
    }
  })
}
