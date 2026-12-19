// A file lock for the campaign's shared files (Plan 009 slice 3). Hax and Claude Code can both write
// the timeline or a fill record at the same moment; the read, the checks and the write run under
// `<file>.lock`, created exclusively, so one writer goes at a time. Synchronous, because the writers
// are. A lock older than `staleMs` was left by a writer that died, and is taken over.
import { openSync, writeSync, closeSync, unlinkSync, statSync, existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

const pause = new Int32Array(new SharedArrayBuffer(4))
const sleep = (ms) => Atomics.wait(pause, 0, 0, ms)

/** Plan 035: refuse a lock (and so a write) inside a campaign root marked archived read-only. */
function archivedRootFor(target) {
  let dir = resolve(dirname(resolve(String(target))))
  for (;;) {
    const marker = join(dir, 'campaign', 'ARCHIVED.json')
    if (existsSync(marker)) {
      let info = null
      try { info = JSON.parse(readFileSync(marker, 'utf8')) } catch { info = null }
      return { dir, canonical: info?.canonical ?? null }
    }
    const up = dirname(dir)
    if (up === dir) return null
    dir = up
  }
}

/** Repo-level records (worklog, replication, handoff) may still be written beside an archived campaign; evidence may not. */
function isRecordPath(target, archivedDir) {
  const rel = resolve(String(target)).slice(resolve(archivedDir).length + 1).split('\\').join('/')
  return rel === 'WORKLOG.md' || rel === 'state/handoff.json' || rel === 'lab/REPLICATION.md' || rel.startsWith('worklog/')
}

export function withLock(target, fn, { timeoutMs = 10_000, staleMs = 30_000 } = {}) {
  const archived = archivedRootFor(target)
  if (archived && !isRecordPath(target, archived.dir)) {
    const where = archived.canonical ? ` at ${archived.canonical}` : ' in the live person folder'
    throw new Error(`hj: this campaign is archived read-only (Plan 035); the write to ${String(target).replace(archived.dir + '/', '')} was refused. The canonical campaign is${where}; run campaign work there.`)
  }
  const lock = `${target}.lock`
  const deadline = Date.now() + timeoutMs
  let fd
  for (;;) {
    try { fd = openSync(lock, 'wx'); break } catch (err) {
      if (err.code !== 'EEXIST' && err.code !== 'EPERM') throw err
      try {
        if (Date.now() - statSync(lock).mtimeMs > staleMs) { unlinkSync(lock); continue }
      } catch { continue } // it went away between the two calls
      if (Date.now() > deadline) throw new Error(`another writer holds ${lock} for longer than ${Math.round(timeoutMs / 1000)} seconds; nothing written. Try again; if it stays, the owner deletes the lock file`)
      sleep(15 + Math.floor(Math.random() * 20))
    }
  }
  try {
    writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }))
    closeSync(fd)
    return fn()
  } finally {
    try { unlinkSync(lock) } catch { /* already gone */ }
  }
}
