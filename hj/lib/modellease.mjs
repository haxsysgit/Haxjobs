// Plan 028 slice 5b: the model's write lease. One writer at a time, named, with an expiry; the model folder is never
// hand-edited. The lease is a small file in the model folder and every model write claims it for the length of the
// write, so two agents cannot change the same model at once.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { display, paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const SCHEMA = 'haxjobs.modellease/1'
export const FILE = 'LEASE.json'
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const iso = (d) => new Date(d).toISOString()

export const file = (root) => join(paths(root).modelSources, FILE)

// Who is writing in this program. Two copies of Hax have the same program name, so the name alone let both in and the
// second removed the first one's lease (24 December 2026). Every model write checks this name against a live lease.
const pause = new Int32Array(new SharedArrayBuffer(4))
let WRITER = `hj ${process.pid}`
export const writer = () => WRITER
export const setWriter = (name) => { if (isText(name)) WRITER = name; return WRITER }
/** A name for one running program: its own name, which process it is, and a tail no other run shares. */
export const writerName = (name) => `${name} ${process.pid}-${randomBytes(3).toString('hex')}`

/** Why this program may not write the model now, or null. */
export function leaseRefusal(root, now = new Date()) {
  const current = leaseShow(root)
  if (!current || leaseExpired(current, now) || current.holder === WRITER) return null
  return `the model is leased by ${current.holder} (${current.model ?? 'unknown'}) until ${current.expires}; nothing was changed. Try again shortly`
}

/** Runs one write as `holder`, under the lease. A longer lease the holder already had is left as it was. */
export function withModelWrite(root, { holder = WRITER, model = 'unknown', ttlMinutes = 5 } = {}, fn) {
  const before = leaseShow(root)
  const kept = before && !leaseExpired(before) && before.holder === holder ? before : null
  // Another program's single write is over in a moment, so wait for it. A longer hold is refused at once.
  for (let tries = 0; ; tries += 1) {
    try { leaseAcquire(root, { holder, model: kept?.model ?? model, ttlMinutes }); break } catch (err) {
      const other = leaseShow(root)
      const brief = !other || Date.parse(other.expires) - Date.parse(other.since) <= 5 * 60_000
      if (!brief || tries >= 40) throw err
      Atomics.wait(pause, 0, 0, 50)
    }
  }
  const was = WRITER
  WRITER = holder
  const end = () => {
    WRITER = was
    try { if (kept) writeFileSync(file(root), JSON.stringify(kept, null, 2) + '\n'); else leaseRelease(root, { holder }) } catch { /* the write already reported */ }
  }
  let out
  try { out = fn() } catch (err) { end(); throw err }
  if (typeof out?.then === 'function') return out.finally(end)
  end()
  return out
}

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
