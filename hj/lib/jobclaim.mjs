// Plan 045 P1-3: one live claim per job. A prepare or apply task takes a lease for its job; a second prepare/apply for
// the same job is refused until the holder releases it, the lease expires, or the owner stops the task. Claims use the
// same file lock as the job ledger so two callers cannot both take one.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const CLAIM_SCHEMA = 'hax.jobclaim/1'
export const DEFAULT_TTL_MS = 30 * 60 * 1000
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const claimFile = (root, appId) => join(paths(root).root, 'campaign', 'jobs', 'claims', `${appId}.json`)
const readClaim = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }
const noMs = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')

/** The live claim for a job, or null when unclaimed or expired. */
export function readJobClaim(root, appId, { now = new Date() } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) return null
  const c = readClaim(claimFile(root, appId))
  if (!c || !c.holder || Date.parse(c.expires_at) <= now.getTime()) return null
  return c
}

/** Take the job's claim; refuses when another holder has a live claim. Returns the claim. */
export function claimJob(root, appId, { holder, by = 'hax', model = null, now = new Date(), ttlMs = DEFAULT_TTL_MS } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error(`job claim: "${appId}" is not an app_id`)
  if (!holder || typeof holder !== 'string') throw new Error('job claim: a holder is required')
  if (!(ttlMs > 0)) throw new Error('job claim: ttlMs must be positive')
  const file = claimFile(root, appId)
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const cur = readClaim(file)
    if (cur && cur.holder !== holder && Date.parse(cur.expires_at) > now.getTime()) {
      throw Object.assign(new Error(`job ${appId} is already claimed by ${cur.holder} until ${cur.expires_at}; wait for it to finish or ask the owner`), { status: 409, claim: cur })
    }
    const claim = { schema: CLAIM_SCHEMA, app_id: appId, holder, by, model, claimed_at: noMs(now), expires_at: noMs(now.getTime() + ttlMs), ttl_ms: ttlMs }
    writeFileSync(file, JSON.stringify(claim, null, 2) + '\n')
    return claim
  })
}

/** Release the job's claim when this holder owns it; a different holder's claim is left alone. */
export function releaseJobClaim(root, appId, { holder } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) return { released: false }
  const file = claimFile(root, appId)
  if (!existsSync(file)) return { released: false }
  return withLock(file, () => {
    const cur = readClaim(file)
    if (!cur || (holder && cur.holder !== holder)) return { released: false }
    rmSync(file, { force: true })
    return { released: true }
  })
}
