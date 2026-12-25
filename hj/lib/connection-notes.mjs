// Plan 047 (owner, 23 December: "yes change the rule"): a connection note may go without asking when the person has set
// Send connection notes to Always, and never otherwise. This file is the one place that says what counts as a connection
// note and whether one more may go today. The tool boundary (harness/dsh/hj-policy) asks it before every press; the
// browser's own owner-press rule (harness/browser) asks it for the row alone.
//   noteStep({ url, label, box })   'open' (Connect), 'send' (the note's own Send), or null: not a connection note
//   noteAllowed(root, { now })      { ok, reason }: the row, the person's limits and what has gone already
//   recordPress(root, step, opts)   one line per press let through, so a send nobody recorded still counts
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { readPermissions, readStandingRules } from './permissions.mjs'
import { countSent } from './contact.mjs'
import { readTimeline } from './timeline.mjs'

export const PRESSES_FILE = 'state/connection-notes.jsonl'
const DAY = 86400000
/** A Connect and the Send that follows it within this time are one request, not two. */
const ONE_REQUEST = 15 * 60000
const NOTE_BOX = /\b(?:personal note|add a note|invitation|custom message)\b/i

const hostOf = (url) => { try { return new URL(String(url)).hostname.toLowerCase() } catch { return '' } }

/**
 * Only LinkedIn's own words for a request, read whole. "Send without a note" is left out on purpose: the person said yes
 * to notes. A bare "Send" also sends a message, so it counts only when the box just typed into is the note's.
 */
export function noteStep({ url = '', label = '', box = '' } = {}) {
  const host = hostOf(url), name = String(label ?? '').replace(/\s+/g, ' ').trim()
  if (host !== 'linkedin.com' && !host.endsWith('.linkedin.com')) return null
  if (/^(?:connect|invite .{1,120} to connect)$/i.test(name)) return 'open'
  if (/^send invitation$/i.test(name)) return 'send'
  if (/^send(?: now)?$/i.test(name) && NOTE_BOX.test(String(box ?? ''))) return 'send'
  return null
}

function readPresses(root) {
  let text
  try { text = readFileSync(join(paths(root).root, PRESSES_FILE), 'utf8') } catch (error) { if (error?.code === 'ENOENT') return []; throw error }
  return text.split('\n').filter((l) => l.trim()).map((l) => {
    const row = JSON.parse(l)
    if (!Number.isFinite(Date.parse(row.at)) || !['open', 'send'].includes(row.step)) throw new Error('a line cannot be read')
    return { at: Date.parse(row.at), step: row.step }
  })
}

/** The requests those presses made. A Connect can send at once, so it counts, and its own Send does not count again. */
function requestsOf(presses) {
  const out = []
  let open = null
  for (const p of presses) {
    if (p.step === 'send' && open !== null && p.at - open <= ONE_REQUEST) { open = null; continue }
    out.push(p.at)
    open = p.step === 'open' ? p.at : null
  }
  return out
}

/** Whether the row lets notes go at all. Anything that cannot be read is a no. */
export function notesOnAlways(root, { now = new Date() } = {}) {
  try {
    const perm = readPermissions(root, { now })
    return !perm.closed && perm.valid !== false && perm.values?.notes === 'always'
  } catch { return false }
}

export function noteAllowed(root, { step = 'open', now = new Date() } = {}) {
  if (!notesOnAlways(root, { now })) return { ok: false, rule: 'permission-notes-ask', reason: 'Send connection notes is not set to Always, so each one is the person\'s to send. Type the note, leave it open and tell them.' }
  const standing = readStandingRules(root)
  if (!standing.available) return { ok: false, rule: 'permission-notes-closed', reason: `the limits for connection notes cannot be read (${standing.error}), so none go.` }
  const { day, week } = standing.caps.invitations
  const midnight = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())), weekAgo = new Date(now.getTime() - 7 * DAY)
  try {
    const presses = readPresses(root), last = presses.at(-1)
    // The Send that finishes a request already counted is always let through.
    if (step === 'send' && last?.step === 'open' && now.getTime() - last.at <= ONE_REQUEST) return { ok: true }
    const { events } = readTimeline(paths(root).timeline), made = requestsOf(presses)
    const gone = (from) => Math.max(countSent(events, 'connection_request', from, new Date(now.getTime() + 1000)), made.filter((at) => at >= from.getTime()).length)
    if (gone(midnight) >= day) return { ok: false, rule: 'permission-notes-limit', reason: `today's limit of ${day} connection notes is reached. Stop, and tell the person.` }
    if (gone(weekAgo) >= week) return { ok: false, rule: 'permission-notes-limit', reason: `this week's limit of ${week} connection notes is reached. Stop, and tell the person.` }
  } catch (error) {
    return { ok: false, rule: 'permission-notes-closed', reason: `what has already been sent cannot be counted (${String(error?.message ?? error)}), so none go.` }
  }
  return { ok: true }
}

export function recordPress(root, step, { now = new Date() } = {}) {
  const file = join(paths(root).root, PRESSES_FILE)
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, `${JSON.stringify({ at: now.toISOString(), step })}\n`)
}
