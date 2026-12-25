// Plan 042 hardening: the owner's own decisions, recorded where Hax's shell cannot write.
//
// The files that carry authority (approval grants, saved sign-in sites, the automatic-sending switch, loosened
// permission rows, the first-run date) live in the person folder, which Hax can write. On their own they therefore
// prove nothing. The app also records each decision here, in the app's home folder beside `people/`, which the shell
// sandbox mounts read-only. A record in the person folder counts only when this register agrees with it.
//
// The register is used for real person folders only (`<app home>/people/<person>`). Other folders (test fixtures,
// throwaway copies) have no protected place to write, hold no live authority, and are not checked.
//
// Append-only JSON lines; the last line for a (kind, key) wins. Reads fail closed: an unreadable or damaged register
// agrees with nothing.
import { appendFileSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { withLock } from './lock.mjs'

export const REGISTER_SCHEMA = 'hax.owner-register/1'

/** The register for one person folder, or null when the folder is not a person folder under an app home. */
export function ownerRegisterFile(root) {
  let real = resolve(String(root))
  try { real = realpathSync(real) } catch { /* not there yet: use the path as given */ }
  const parent = dirname(real)
  if (basename(parent) !== 'people') return null
  return join(dirname(parent), 'authority', `${basename(real)}.jsonl`)
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** Record one owner decision. Throws when the register cannot be written, so the caller writes nothing either. */
export function recordOwner(root, kind, key, value, { now = new Date() } = {}) {
  const file = ownerRegisterFile(root)
  if (!file) return false
  const line = { schema: REGISTER_SCHEMA, at: (now instanceof Date ? now : new Date(now)).toISOString(), kind: String(kind), key: String(key), value }
  try {
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
    withLock(file, () => appendFileSync(file, `${JSON.stringify(line)}\n`, { encoding: 'utf8', mode: 0o600 }))
  } catch (error) {
    throw new Error(`this is the owner's decision and can only be recorded by the HaxJobs app (${error?.code ?? error?.message ?? error})`)
  }
  return true
}

/**
 * The latest recorded value for one (kind, key): `{ protected, found, value }`. `protected` is false for folders that
 * have no register. A damaged or unreadable register reads as protected with nothing found.
 */
export function ownerValue(root, kind, key) {
  const file = ownerRegisterFile(root)
  if (!file) return { protected: false, found: false, value: null }
  let text
  try { text = readFileSync(file, 'utf8') } catch { return { protected: true, found: false, value: null } }
  let found = false
  let value = null
  for (const row of text.split('\n')) {
    if (!row.trim()) continue
    let line
    try { line = JSON.parse(row) } catch { return { protected: true, found: false, value: null } }
    if (line?.schema !== REGISTER_SCHEMA) return { protected: true, found: false, value: null }
    if (line.kind === kind && line.key === key) { found = true; value = line.value }
  }
  return { protected: true, found, value }
}

/** Every recorded value of one kind, oldest first. Empty for unprotected, unreadable or damaged registers. */
export function ownerEntries(root, kind) {
  const file = ownerRegisterFile(root)
  if (!file) return []
  try {
    return readFileSync(file, 'utf8').split('\n').filter((row) => row.trim()).map((row) => JSON.parse(row))
      .filter((line) => line?.schema === REGISTER_SCHEMA && line.kind === kind)
  } catch { return [] }
}

/**
 * The person folder may only tighten what the owner chose, never loosen it. `rank` orders values from strictest (low)
 * to most permissive (high). The owner's recorded value, or the documented default where there is none, is the cap.
 */
export function noLooserThanOwner(root, kind, key, fileValue, fallback, rank) {
  const held = ownerValue(root, kind, key)
  if (!held.protected) return fileValue
  const cap = held.found && Number.isFinite(rank(held.value)) ? held.value : fallback
  return rank(fileValue) <= rank(cap) ? fileValue : cap
}

/** True when the owner's latest recorded value is exactly this one, or the folder has no register to check. */
export function ownerSays(root, kind, key, value) {
  const held = ownerValue(root, kind, key)
  if (!held.protected) return true
  return held.found && same(held.value, value)
}
