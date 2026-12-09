// Plan 028 slice 5b: the model's write lease. One writer at a time, named, with an expiry; the model folder is never
// hand-edited. The lease is a small file in the model folder and every model write claims it for the length of the
// write, so two agents cannot change the same model at once.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { display, paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const SCHEMA = 'haxjobs.modellease/1'
export const FILE = 'LEASE.json'
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const iso = (d) => new Date(d).toISOString()

export const file = (root) => join(paths(root).modelSources, FILE)

/** The current lease, or null. */
export function leaseShow(root) {
  const f = file(root)
  if (!existsSync(f)) return null
  try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return null }
}

/** True when the lease has passed its expiry. */
export function leaseExpired(lease, now = new Date()) {
  return !lease || !isText(lease.expires) || Date.parse(lease.expires) <= now.getTime()
}

/** Claim the model for one writer. A live lease held by another holder refuses; the same holder renews. */
export function leaseAcquire(root, { holder, model = 'unknown', ttlMinutes = 60, now = new Date() } = {}) {
  if (!isText(holder)) throw new Error('model lease: the holder is required')
  if (!Number.isFinite(ttlMinutes) || ttlMinutes <= 0) throw new Error('model lease: ttlMinutes must be positive')
  const f = file(root)
  return withLock(f, () => {
    const current = leaseShow(root)
    if (current && !leaseExpired(current, now) && (current.holder !== holder || (current.model ?? 'unknown') !== model)) {
      throw new Error(`the model is leased by ${current.holder} (${current.model ?? 'unknown'}) until ${current.expires}; ${holder} cannot write until it is released or expires`)
    }
    const lease = {
      schema: SCHEMA,
      holder,
      model,
      since: iso(now),
      expires: iso(now.getTime() + ttlMinutes * 60_000),
      ...(current?.revision ? { revision: current.revision } : {}),
    }
    writeFileSync(f, JSON.stringify(lease, null, 2) + '\n')
    return lease
  })
}

/** Release the lease. Only its holder may release it. */
export function leaseRelease(root, { holder } = {}) {
  if (!isText(holder)) throw new Error('model lease: the holder is required')
  const f = file(root)
  if (!existsSync(f)) return { ok: true, released: false }
  return withLock(f, () => {
    const current = leaseShow(root)
    if (current && current.holder !== holder) throw new Error(`the model is leased by ${current.holder}; ${holder} cannot release it`)
    rmSync(f, { force: true })
    return { ok: true, released: true }
  })
}

/** Whether this holder may write now. */
export function leaseCheck(root, { holder, model = null, now = new Date() } = {}) {
  const current = leaseShow(root)
  if (!current || leaseExpired(current, now)) return { ok: true, lease: null }
  if (current.holder !== holder || (model !== null && (current.model ?? 'unknown') !== model)) return { ok: false, lease: current, error: `the model is leased by ${current.holder} (${current.model ?? 'unknown'}) until ${current.expires}` }
  return { ok: true, lease: current }
}

/** The lease as short text. */
export function asLeaseText(lease, root) {
  if (!lease) return 'No model lease: the model is free for the next write.'
  return `Model lease held by ${lease.holder} (${lease.model ?? 'unknown'}) until ${lease.expires}, since ${lease.since}${root ? ` in ${display(root, file(root))}` : ''}.`
}
