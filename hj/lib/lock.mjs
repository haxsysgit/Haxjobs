// A file lock for the campaign's shared files (Plan 009 slice 3). Hax and Claude Code can both write
// the timeline or a fill record at the same moment; the read, the checks and the write run under
// `<file>.lock`, created exclusively, so one writer goes at a time. Synchronous, because the writers
// are. A lock older than `staleMs` was left by a writer that died, and is taken over.
import { openSync, writeSync, closeSync, unlinkSync, statSync } from 'node:fs'

const pause = new Int32Array(new SharedArrayBuffer(4))
const sleep = (ms) => Atomics.wait(pause, 0, 0, ms)

export function withLock(target, fn, { timeoutMs = 10_000, staleMs = 30_000 } = {}) {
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
