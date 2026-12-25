// Plan 048: the things a strategy's steps are about, on the job-search side: each tracked job, its own lines and the
// lines of people contacted about it. A closed, held or turned-down job starts no more steps.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { heldIds, readTimeline, effective } from './timeline.mjs'
import { readJobs } from './jobteam.mjs'
import { readRecipeRuns } from './watchrecipes.mjs'
import { readProofs } from './strategyproof.mjs'

export function contactsOf(root) {
  const p = paths(root)
  const dir = join(p.network ?? join(p.root, 'campaign', 'network'), 'people')
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')))
}

/** Everything proof is read from, once: the lines, the proofs, the look runs and the jobs. */
export function readContext(root, { now = new Date() } = {}) {
  const file = paths(root).timeline
  const events = existsSync(file) ? readTimeline(file).events : []
  const lines = effective(events)
  const contacts = contactsOf(root)
  const held = new Set(heldIds(events, now))
  const subjects = readJobs(root).jobs.map((job) => {
    const about = new Set(contacts.filter((c) => (c.apps ?? []).includes(job.app_id)).map((c) => c.id))
    const mine = lines.filter((e) => e.app_id === job.app_id || about.has(e.contact_id))
    const stopped = job.state === 'closed' || held.has(job.app_id) || mine.some((e) => e.event === 'outcome/recorded') || mine.filter((e) => e.event === 'role/scored').at(-1)?.verdict === 'SKIP'
    return { id: job.app_id, name: [job.company, job.role].filter(Boolean).join(', '), created_at: job.created_at, url: job.url, strategies: job.strategies ?? [], lines: mine, stopped }
  })
  return { lines, contacts, subjects, proofs: readProofs(root), runs: readRecipeRuns(root) }
}
