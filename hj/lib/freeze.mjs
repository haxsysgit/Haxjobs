// Plan 041 S0: a host-enforced freeze on application submits.
//
// The owner froze live Apply-for-me and application submits until the host owner-approval boundary and submit
// preflight are green. The freeze is data in the person folder (`campaign/actions/freeze.json`), so it travels with
// the campaign and is auditable. It fails closed: an unreadable or invalid freeze file refuses submits.
//
//   readFreeze(root)      -> { frozen, reason?, since?, path, error? }
//   submitFrozen(root)    -> null, or { stopped: 'frozen', error } when submits are frozen
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export const FREEZE_FILE = 'campaign/actions/freeze.json'
export const FREEZE_SCHEMA = 'hax.freeze/1'

const freezePath = (root) => join(root, ...FREEZE_FILE.split('/'))

/** The submit freeze for one person folder. Missing means not frozen; invalid means frozen (fail closed). */
export function readFreeze(root) {
  const file = freezePath(root)
  if (!existsSync(file)) return { frozen: false, reason: null, since: null, path: FREEZE_FILE }
  try {
    const doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) throw new Error('freeze must be a JSON object')
    if (doc.schema !== FREEZE_SCHEMA) throw new Error(`freeze schema must be "${FREEZE_SCHEMA}"`)
    if (typeof doc.submit !== 'boolean') throw new Error('freeze needs a boolean submit')
    return { frozen: doc.submit === true, reason: typeof doc.reason === 'string' ? doc.reason : null, since: typeof doc.since === 'string' ? doc.since : null, path: FREEZE_FILE }
  } catch (err) {
    return { frozen: true, reason: null, since: null, path: FREEZE_FILE, error: String(err.message ?? err) }
  }
}

/** The refusal to return when submits are frozen, or null when they are not. */
export function submitFrozen(root) {
  const f = readFreeze(root)
  if (!f.frozen) return null
  const why = (f.error ? `the freeze file is unreadable (${f.error})` : (f.reason || 'the owner froze submits')).replace(/[.\s]+$/, '')
  return {
    stopped: 'frozen',
    error: `Application submits are frozen: ${why}. Reading, checking, researching, drafting, packing and preparing continue. The freeze lifts after Plan 041's host owner-approval boundary and submit preflight are green and the owner lifts it.`,
  }
}
