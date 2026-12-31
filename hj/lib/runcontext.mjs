// Plan 058: the host-issued active run context. The host writes it before it wakes an agent for a strategy step or a
// direct owner request, and clears it when that turn ends. Tools read it; Hax never supplies it as an argument. In a
// real person folder the app's owner register (outside the folder Hax can write) must hold the same sealed context, so
// editing the file cannot widen a run.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { ownerValue, recordOwner } from './owner-register.mjs'

export const ACTIVE_RUN_SCHEMA = 'hax.active-run/1'
export const ACTIVE_RUN_FILE = 'campaign/strategies/runs/active.json'
export const ACTIVE_TTL_MS = 30 * 60_000
const RUN_ID = /^srun-[a-z0-9-]{8,}$/
const stamp = (d = new Date()) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')

const fileOf = (root) => join(paths(root).root, ...ACTIVE_RUN_FILE.split('/'))
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)

/** Stable JSON for sealing: object keys sorted at every level, arrays kept in order. */
function canonical(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  return `{${Object.keys(value).filter((k) => value[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`
}
const sealOf = (doc) => createHash('sha256').update(canonical(doc)).digest('hex')

/** The host's current active run, or null when there is none, it is expired, or its sealed record does not agree. */
export function activeRun(root, { now = new Date() } = {}) {
  let file
  try { file = fileOf(root) } catch { return null }
  if (!existsSync(file)) return null
  let doc
  try { doc = JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
  if (!plain(doc) || doc.schema !== ACTIVE_RUN_SCHEMA || !RUN_ID.test(String(doc.run_id ?? ''))) return null
  if (!['strategy', 'owner'].includes(doc.source)) return null
  if (doc.source === 'strategy' && (!doc.strategy || !doc.step)) return null
  if (doc.source === 'owner' && !plain(doc.owner_request)) return null
  if (!doc.expires_at || !Number.isFinite(Date.parse(doc.expires_at)) || Date.parse(doc.expires_at) <= now.getTime()) return null
  const held = ownerValue(root, 'strategy_run', 'active')
  if (held.protected) {
    if (!held.found || !plain(held.value) || held.value.run_id !== doc.run_id || held.value.digest !== sealOf(doc)) return null
  }
  return doc
}

/** Seal and publish the active run context. Refuses when the protected register cannot record it. */
export function setActiveRun(root, runId, { now = new Date(), ttlMs = ACTIVE_TTL_MS, source = 'strategy', strategy = null, version = null, step = null, ability = null, abilities = null, subject = null, ownerRequest = null, sessionId = null } = {}) {
  if (!RUN_ID.test(String(runId ?? ''))) throw new Error('run context: the run id is not a strategy run id')
  if (!['strategy', 'owner'].includes(source)) throw new Error('run context: source must be strategy or owner')
  if (source === 'strategy' && (!strategy || !step)) throw new Error('run context: a strategy and step are needed')
  if (source === 'owner' && !plain(ownerRequest)) throw new Error('run context: an owner request is needed')
  const at = now instanceof Date ? now : new Date(now)
  const doc = {
    schema: ACTIVE_RUN_SCHEMA,
    run_id: runId,
    source,
    strategy: strategy ? String(strategy) : null,
    version: Number.isInteger(version) ? version : null,
    step: step ? String(step) : null,
    ability: ability ? String(ability) : null,
    ...(Array.isArray(abilities) && abilities.length ? { abilities: abilities.map(String) } : {}),
    subject: subject ?? null,
    ...(ownerRequest ? { owner_request: ownerRequest } : {}),
    session_id: sessionId ? String(sessionId) : null,
    started_at: stamp(at),
    expires_at: stamp(new Date(at.getTime() + ttlMs)),
  }
  const file = fileOf(root)
  const sealed = { run_id: runId, digest: sealOf(doc), started_at: doc.started_at, expires_at: doc.expires_at }
  // Record the host's side first: a file written without it proves nothing in a real person folder.
  recordOwner(root, 'strategy_run', 'active', sealed, { now: at })
  try {
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => {
      const tmp = `${file}.${process.pid}.tmp`
      writeFileSync(tmp, `${JSON.stringify(doc, null, 2)}\n`, { mode: 0o600 })
      renameSync(tmp, file)
    })
  } catch (error) {
    try { recordOwner(root, 'strategy_run', 'active', null, { now: at }) } catch { /* the missing file already closes it */ }
    throw error
  }
  return doc
}

/** Take the active run away. With a run id, only that run's context is cleared. */
export function clearActiveRun(root, { runId = null, now = new Date() } = {}) {
  let file
  try { file = fileOf(root) } catch { return false }
  if (!existsSync(file)) return false
  let doc = null
  try { doc = JSON.parse(readFileSync(file, 'utf8')) } catch { /* a damaged context is cleared */ }
  if (runId && doc?.run_id && doc.run_id !== runId) return false
  try { unlinkSync(file) } catch { /* already gone */ }
  try { recordOwner(root, 'strategy_run', 'active', null, { now }) } catch { /* file removal still closes it; the register reads as protected with no active value only if it can be written */ }
  return true
}
