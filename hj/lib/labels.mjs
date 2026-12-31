// Plan 048: every new timeline line says which strategy asked for it, once a person has strategies. A label groups work;
// it approves nothing. A line is never refused for want of one, and lines already written are never touched.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import { activeRun } from './runcontext.mjs'

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }
const matches = (line, test) => Object.entries(test).every(([k, v]) => [v].flat().includes(line[k]))
const outside = (why) => [{ strategy: null, outside: why }]

/** The strategy as the job started on it, from the change log when it has moved on. */
function versionOf(dir, id, version) {
  const current = readJson(join(dir, `${id}.json`))
  if (current?.version === version) return current
  try {
    const changes = readFileSync(join(dir, 'changes.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
    return changes.filter((c) => c.strategy_id === id && c.before?.version === version).at(-1)?.before ?? null
  } catch { return null }
}

/** The labels for a line about to be written to `timelinePath`, or null when this person has no strategies. */
export function labelsForLine(timelinePath, line) {
  const campaign = dirname(timelinePath)
  if (basename(campaign) !== 'campaign') return null
  const dir = join(campaign, 'strategies')
  if (!existsSync(dir) || !readdirSync(dir).some((f) => f.endsWith('.json'))) return null
  if (line.event === 'timeline/corrected') return outside('repair')
  // Plan 058: while a host-issued run is active, its step and run id are the line's labels. The host sets it; a caller
  // of append() cannot pass it.
  try {
    const run = activeRun(dirname(campaign))
    if (run) {
      return [{
        strategy: run.strategy ?? null, version: run.version ?? null, step: run.step ?? null, ability: run.ability ?? null, run: run.run_id,
        ...(run.source === 'owner' ? { owner_request: run.owner_request?.id ?? null } : {}),
      }]
    }
  } catch { /* no active context, or not a person folder: use the job labels below */ }
  const job = line.app_id && /^[a-z0-9-]+$/.test(line.app_id) ? readJson(join(campaign, 'jobs', `${line.app_id}.json`)) : null
  const under = (job?.strategies ?? []).map(({ id, version }) => {
    const strategy = versionOf(dir, id, version)
    const step = strategy?.parts.flatMap((p) => p.steps).find((s) => s.done?.proof.by === 'record' && s.done.proof.event === line.event && (!s.done.proof.where || matches(line, s.done.proof.where)))
    return { strategy: id, version, step: step?.id ?? null, ability: step?.ability ?? null }
  })
  if (!under.length) return outside('unknown')
  const claimed = under.filter((l) => l.step)
  return claimed.length ? claimed : under
}
