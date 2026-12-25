// Plan 047 (owner, 23 December: "it's being very slow and sluggish"). Each hj read starts its own small program, and
// opening the app asked for about 25 of them at once, then 17 again on opening Hax. This keeps each answer until a file
// in the person's folder changes, so the same question is not worked out twice.
//
// - The folder is looked over (names, sizes and times of its files, never their contents) at most once every 50 ms, so a page's reads share one look.
// - An unchanged folder answers from memory. Some answers also depend on the clock ("due today"), so one older than a
//   minute is given at once and worked out again behind it; one older than ten minutes, or from another day, is not used.
// - The same question asked twice at the same moment is worked out once.
// - A failed read is never kept.
import { execFile } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

export const FRESH_MS = 60_000
export const KEEP_MS = 10 * 60_000
const LOOK_MS = 50
/** Folders no read uses: the work log, copies of the skills, and scratch. */
const SKIP = new Set(['.git', 'logs', 'tmp', 'temp', 'worklog', '.claude', '.agents', 'node_modules'])

/** One line that changes whenever a file under `root` is added, removed or written. */
export function folderStamp(root) {
  let files = 0, sum = 0
  const walk = (dir) => {
    let entries
    try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(join(dir, e.name)); continue }
      try { const s = statSync(join(dir, e.name)); files += 1; sum = (sum * 31 + s.mtimeMs + s.size) % 1e15 } catch { files += 1 }
    }
  }
  walk(root)
  return `${files}:${sum}`
}

/** Node keeps the compiled code here between runs, which halves how long each read takes to start. */
export const COMPILE_CACHE = join(homedir(), '.cache', 'haxjobs', 'compiled')

export function createReadCache({ root, run = promisify(execFile), stamp = () => folderStamp(root), now = Date.now, atOnce = 8 } = {}) {
  const kept = new Map(), asking = new Map(), queue = []
  let running = 0, looked = { at: -Infinity, value: '' }
  const look = () => { if (now() - looked.at >= LOOK_MS) looked = { at: now(), value: stamp() }; return looked.value }
  const day = () => new Date(now()).toDateString()
  const next = () => {
    while (running < atOnce && queue.length) {
      const job = queue.shift()
      running += 1
      job().finally(() => { running -= 1; next() })
    }
  }
  const work = (key, file, args, options) => {
    const seen = look(), at = now(), id = `${key} ${seen}`
    if (asking.has(id)) return asking.get(id)
    const answer = new Promise((resolve, reject) => {
      queue.push(async () => {
        try {
          const out = await run(file, args, { ...options, env: { NODE_COMPILE_CACHE: COMPILE_CACHE, ...process.env, ...options?.env } })
          kept.set(key, { out, seen, at, day: day() })
          resolve(out)
        } catch (error) { reject(error) }
      })
    }).finally(() => asking.delete(id))
    asking.set(id, answer)
    next()
    return answer
  }
  return {
    /** The same shape as `promisify(execFile)`, for a command that only reads. */
    exec(file, args, options) {
      const key = args.join('\u0000'), have = kept.get(key)
      if (have && have.seen === look() && have.day === day() && now() - have.at < KEEP_MS) {
        if (now() - have.at >= FRESH_MS) work(key, file, args, options).catch(() => {})
        return Promise.resolve(have.out)
      }
      return work(key, file, args, options)
    },
    /** A read worked out here instead of in a program of its own, kept the same way. */
    keep(key, make) {
      const have = kept.get(key), seen = look()
      if (have && have.seen === seen && have.day === day() && now() - have.at < FRESH_MS) return have.out
      const out = make()
      kept.set(key, { out, seen, at: now(), day: day() })
      return out
    },
    /** The same shape again, for a command that writes: it always runs, and what was remembered is dropped after it. */
    async write(file, args, options) {
      try { return await run(file, args, { ...options, env: { NODE_COMPILE_CACHE: COMPILE_CACHE, ...process.env, ...options?.env } }) } finally { this.clear() }
    },
    /** Something outside the folder may have changed (an account was connected): ask again. */
    clear() { kept.clear(); looked = { at: -Infinity, value: '' } },
  }
}
