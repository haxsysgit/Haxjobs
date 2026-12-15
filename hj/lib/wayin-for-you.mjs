// Plan 034: Hax's updates in For you when a contact replies or refers, and when a way-in step moves. One update/added
// line in campaign/foryou.jsonl, in the same shape as foryouTell, written here so wayin.mjs need not import foryou.mjs.
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'

export const FORYOU_FILE = 'campaign/foryou.jsonl'
const clean = (value) => String(value ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 500)
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

function linesOf(file) {
  if (!existsSync(file)) return []
  const out = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const value = JSON.parse(line)
      if (value && typeof value === 'object' && !Array.isArray(value)) out.push(value)
    } catch { /* a bad line is not an event */ }
  }
  return out
}

/** Append one update/added line for the person: `{ ts, event, id, by: 'hax', text, app_id? }`. */
export function appendWayUpdate(root, { text, appId = null, now = new Date(), dryRun = false } = {}) {
  const body = clean(text)
  if (!body) return null
  const ts = noMs(now)
  const file = join(root, ...FORYOU_FILE.split('/'))
  const make = (lines) => {
    const seq = lines.filter((l) => l.event === 'update/added' && l.ts === ts).length + 1
    const used = new Set(lines.map((l) => l.id).filter((x) => typeof x === 'string'))
    let n = seq
    while (used.has(`update:${ts}:${n}`)) n++
    const id = `update:${ts}:${n}`
    return { ts, event: 'update/added', id, by: 'hax', text: body, ...(appId ? { app_id: appId } : {}) }
  }
  if (dryRun) return make(linesOf(file))
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    const line = make(linesOf(file))
    const existing = existsSync(file) ? readFileSync(file, 'utf8') : ''
    appendFileSync(file, (existing && !existing.endsWith('\n') ? '\n' : '') + JSON.stringify(line) + '\n', 'utf8')
    return line
  })
}
