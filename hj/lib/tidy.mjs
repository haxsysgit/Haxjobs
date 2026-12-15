// hj tidy: list, then (with --yes) remove the temporary folders hj and its tests leave in the
// temp folder (Plan 005.5). Only folders directly in the temp folder whose names hj gives them,
// and only ones untouched for an hour (--all: any age), so a running try is never removed.
// Never touches anything outside the temp folder, and never DSH's own session history.
import { readdirSync, statSync, rmSync, readFileSync, existsSync } from 'node:fs'
import { join, resolve, dirname } from 'node:path'

export const PREFIXES = ['hj-try-', 'hj-dry-', 'hj-lint-', 'hj-chrome-', 'hj-pack-', 'hj-timeline-', 'hj-ledger-', 'hj-mcp-', 'hj-tryroot-', 'hj-act-', 'tidy-base-', 'tidy-root-']
const HOUR = 3600e3

function size(p) {
  let n = 0
  try {
    for (const e of readdirSync(p, { withFileTypes: true })) {
      const q = join(p, e.name)
      n += e.isDirectory() ? size(q) : statSync(q).size
    }
  } catch { /* unreadable: count what we can */ }
  return n
}

export function leftovers(base, { now = new Date(), all = false } = {}) {
  const out = []
  for (const e of readdirSync(base, { withFileTypes: true })) {
    if (!e.isDirectory() || !PREFIXES.some((p) => e.name.startsWith(p))) continue
    const p = join(base, e.name)
    if (dirname(resolve(p)) !== resolve(base)) continue // directly inside, never elsewhere
    const age = (now - statSync(p).mtime) / HOUR
    if (!all && age < 1) continue
    out.push({ name: e.name, path: p, age_h: Math.round(age * 10) / 10, bytes: size(p) })
  }
  return out.sort((a, b) => b.age_h - a.age_h)
}

/** Returns { found, removed, failed, marker }. Removes nothing unless yes. */
export function tidy(base, { now = new Date(), all = false, yes = false, root = null } = {}) {
  const found = leftovers(base, { now, all })
  const removed = [], failed = []
  if (yes) {
    for (const f of found) {
      try { rmSync(f.path, { recursive: true, force: true, maxRetries: 3, retryDelay: 200 }); removed.push(f.name) } catch (err) { failed.push({ name: f.name, error: err.code ?? err.message }) }
    }
  }
  let marker = 'none'
  const m = root && join(root, 'logs', '.try-active')
  if (m && existsSync(m)) {
    let started = 0
    try { started = Date.parse(JSON.parse(readFileSync(m, 'utf8')).started) } catch { /* unreadable marker: stale */ }
    if (now - started < 3 * HOUR) marker = 'live'
    else if (yes) { rmSync(m, { force: true }); marker = 'removed' }
    else marker = 'stale'
  }
  return { found, removed, failed, marker }
}
