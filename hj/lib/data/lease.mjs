// Plan 035: one writer for the campaign data. The model already has a lease for its own writes; this lease covers
// migration, reconciliation, rebuild, snapshot and any agent that wants exclusive campaign write access. It lives under
// state/data.lease.json, expires by itself, and is checked before the operations that rewrite or snapshot the campaign.
import { existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { LEASE_SCHEMA } from './schema.mjs'

export const LEASE_FILE = 'state/data.lease.json'
export const leaseFile = (root) => join(root, LEASE_FILE)
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const iso = (d) => new Date(d).toISOString()

export function leaseShow(root) {
  const f = leaseFile(root)
  if (!existsSync(f)) return null
  try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return null }
}
export function leaseExpired(lease, now = new Date()) {
  return !lease || !isText(lease.expires) || Date.parse(lease.expires) <= now.getTime()
}

export function leaseAcquire(root, { holder, model = 'unknown', ttlMinutes = 60, now = new Date(), reason = null } = {}) {
  if (!isText(holder)) throw new Error('data lease: the holder is required')
  if (!Number.isFinite(ttlMinutes) || ttlMinutes <= 0) throw new Error('data lease: ttlMinutes must be positive')
  const f = leaseFile(root)
  mkdirSync(join(root, 'state'), { recursive: true })
  return withLock(f, () => {
    const current = leaseShow(root)
    if (current && !leaseExpired(current, now) && current.holder !== holder) {
      throw new Error(`the campaign data is leased by ${current.holder} (${current.model ?? 'unknown'}) until ${current.expires}${current.reason ? `: ${current.reason}` : ''}; ${holder} cannot write until it is released or expires`)
    }
    const lease = {
      schema: LEASE_SCHEMA, holder, model,
      since: current && current.holder === holder && !leaseExpired(current, now) ? current.since : iso(now),
      expires: iso(now.getTime() + ttlMinutes * 60_000),
      ...(reason ? { reason } : {}),
    }
    writeFileSync(f, JSON.stringify(lease, null, 2) + '\n')
    return lease
  })
}

export function leaseRelease(root, { holder } = {}) {
  if (!isText(holder)) throw new Error('data lease: the holder is required')
  const f = leaseFile(root)
  if (!existsSync(f)) return { ok: true, released: false }
  return withLock(f, () => {
    const current = leaseShow(root)
    if (current && current.holder !== holder) throw new Error(`the campaign data is leased by ${current.holder}; ${holder} cannot release it`)
    rmSync(f, { force: true })
    return { ok: true, released: true }
  })
}

export function leaseCheck(root, { holder = null, now = new Date() } = {}) {
  const current = leaseShow(root)
  if (!current || leaseExpired(current, now)) return { ok: true, lease: null }
  if (holder !== null && current.holder !== holder) return { ok: false, lease: current, error: `the campaign data is leased by ${current.holder} until ${current.expires}` }
  return { ok: true, lease: current }
}

/** Run `fn` under a short exclusive data lease; the lease is released afterwards, even when `fn` throws. */
export async function withDataLease(root, { holder, model = 'unknown', ttlMinutes = 10, reason = null, now = new Date() } = {}, fn) {
  if (typeof fn !== 'function') throw new Error('withDataLease needs a function')
  leaseAcquire(root, { holder, model, ttlMinutes, reason, now })
  try { return await fn() } finally { try { leaseRelease(root, { holder }) } catch { /* never mask the real error */ } }
}

export function asLeaseText(lease, root) {
  if (!lease) return 'No data lease: the campaign is free for the next checked write.'
  const where = root ? ` in ${LEASE_FILE}` : ''
  return `Data lease held by ${lease.holder} (${lease.model ?? 'unknown'}) until ${lease.expires}, since ${lease.since}${lease.reason ? `, reason: ${lease.reason}` : ''}${where}.`
}
