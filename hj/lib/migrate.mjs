// Plan 037: one-time migration of the old generic people-first way-ins to researched strategy paths. Each open legacy
// way gets the active strategy that fits its job, a path built from the strategy's steps, its people preserved as path
// contacts, and a job ledger record (routed to Hax until the owner accepts a track; rerouting hands it to the agent).
// The legacy allowlist in campaign/paths/_migration.json stops the old read inventing new people work after this.
import { readWayIns } from './wayin.mjs'
import { readStrategies, selectStrategy, readPath, readPaths, createPath, readWayMigration, writeWayMigration } from './strategies.mjs'
import { routeJob } from './jobteam.mjs'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

export function migrateWayIns(root, { now = new Date(), dryRun = false, by = 'hax', model = null } = {}) {
  const before = readWayIns(root, { now })
  const prior = readWayMigration(root)
  const ids = new Set(prior.app_ids)
  const results = []
  let created = 0, already = 0, noStrategy = 0
  for (const way of before.ways) {
    ids.add(way.app_id)
    if (readPath(root, way.app_id)) { already += 1; results.push({ app_id: way.app_id, action: 'already has a path' }); continue }
    const strategy = selectStrategy(root, { profile: way.profile, role: way.role, company: way.company })
    if (!strategy) { noStrategy += 1; results.push({ app_id: way.app_id, action: 'no active strategy fits', company: way.company, role: way.role, profile: way.profile }); continue }
    const contacts = (Array.isArray(way.people) ? way.people : []).filter((p) => p && !p.binned).map((p) => ({
      id: p.id, name: p.name ?? null, role: p.role ?? null, company: p.company ?? null, why: p.why ?? null, stage: p.stage ?? null, source: 'way-in',
    }))
    const previousNext = way.next?.action ?? null
    createPath(root, way.app_id, {
      strategy, track: null, ownerAgent: 'hax', contacts,
      migratedFrom: { from: 'way-in', previous_next: previousNext, previous_state: way.state ?? null, people: contacts.length },
      notes: [{ at: noMs(now), note: `Migrated from the old way-in (${previousNext ?? 'no next step'}) to the ${strategy.id} strategy` }],
      now, dryRun,
    })
    routeJob(root, way.app_id, { now, dryRun, by, model, strategyOverride: strategy })
    created += 1
    results.push({ app_id: way.app_id, action: 'migrated', strategy: strategy.id, contacts: contacts.length, previous_next: previousNext })
  }
  // Include any path already marked migrated (adopted from a previous run) so reruns are idempotent.
  for (const p of readPaths(root).paths) if (p.migrated_from) ids.add(p.app_id)
  writeWayMigration(root, {
    migrated_at: noMs(now), app_ids: [...ids],
    counts: { legacy_open: before.counts.open, migrated: created, already, no_strategy: noStrategy, allowlist: ids.size },
  }, { dryRun })
  const after = dryRun ? null : readWayIns(root, { now })
  return {
    said: `Migrated ${created} old way-in${created === 1 ? '' : 's'} to strategy paths${already ? ` (${already} already had one)` : ''}${noStrategy ? `; ${noStrategy} had no active strategy` : ''}; old way-ins open now: ${after ? after.counts.open : 'dry run'}`,
    counts: { before_open: before.counts.open, migrated: created, already, no_strategy: noStrategy, after_open: after?.counts.open ?? null },
    results, ...(dryRun ? { dry_run: true } : {}),
  }
}
