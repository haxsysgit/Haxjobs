// Plan 047 S3: what happens to a Submit or statement card after it leaves the waiting list: sending, sent, not sent,
// stopped, run out. Derived from the approval record; send-state.json in the role's folder adds only what the record
// cannot know (which chat filled the form, and how the press went). Nothing here can approve or send anything.
import { existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { readApprovals } from './approvals.mjs'
import { withLock } from './lock.mjs'
import { paths } from './root.mjs'
import { effective, readTimeline } from './timeline.mjs'

const DAY = 86400e3
export const sendStatePath = (root, appId) => join(paths(root).applications, appId, 'send-state.json')

export function readSendState(root, appId) {
  try {
    const doc = JSON.parse(readFileSync(sendStatePath(root, appId), 'utf8'))
    return doc && typeof doc === 'object' && !Array.isArray(doc) ? doc : {}
  } catch { return {} }
}

/** Adds to the role's send state. A role with no folder has nowhere to keep it, and a note never fails a send. */
export function noteSend(root, appId, patch) {
  // An unclear press is kept apart, so a later try's outcome does not wipe the warning on the next card.
  if (patch.outcome?.pressed === 'unknown') patch = { ...patch, unclear: { request: patch.outcome.request, at: new Date().toISOString() } }
  try {
    if (!existsSync(join(paths(root).applications, appId))) return
    const file = sendStatePath(root, appId)
    withLock(file, () => {
      const temp = `${file}.${process.pid}.tmp`
      writeFileSync(temp, JSON.stringify({ ...readSendState(root, appId), ...patch }, null, 2) + '\n')
      renameSync(temp, file)
    })
  } catch { /* the approval record still says what was allowed and used */ }
}

function submittedRoles(root) {
  try { return new Set(effective(readTimeline(paths(root).timeline).events).filter((e) => e.event === 'application/submitted').map((e) => e.app_id)) } catch { return new Set() }
}

/** The cards that have left the waiting list and still have something to say, the newest one for each role. */
export function sendCards(root, { now = new Date() } = {}) {
  const view = readApprovals(root, { now })
  const latest = new Map()
  for (const r of view.requests) if ((r.type === 'submit' || r.type === 'declaration') && r.app_id) latest.set(`${r.type}:${r.app_id}`, r)
  const submitted = submittedRoles(root)
  const cards = []
  for (const r of latest.values()) {
    if (now.getTime() - Date.parse(r.requested_at) > 7 * DAY) continue
    const grant = r.grant_id ? view.grants.find((g) => g.grant_id === r.grant_id) : null
    const state = readSendState(root, r.app_id)
    if (state.hidden?.includes(r.id)) continue
    const noted = state.outcome
    const outcome = noted?.request === r.id ? noted : null
    let card = null
    if (r.state === 'declined') {
      if (Date.parse(r.expires_at) > now.getTime()) card = { state: 'not_yet', at: r.declined_at, until: r.expires_at }
    } else if (!grant) {
      if (r.state === 'expired') card = { state: 'ran_out', at: r.expires_at }
    } else if (grant.state === 'active') {
      if (r.type === 'submit') card = { state: 'sending', at: grant.issued_at, ...(state.untold === r.id ? { told: false } : {}) }
    } else if (grant.state === 'expired') {
      card = { state: 'yes_ran_out', at: grant.issued_at }
    } else if (grant.state === 'revoked') {
      card = grant.revoked_by === 'owner' ? { state: 'stopped', at: grant.revoked_at } : { state: 'not_sent', at: grant.revoked_at, why: outcome?.why ?? null }
    } else if (r.type === 'submit') {
      // A used yes does not show that Submit was pressed: only what was noted about the press does.
      const state = ['sent', 'not_sent'].includes(outcome?.state) ? outcome.state : 'unconfirmed'
      card = { state, at: grant.spent_at, why: outcome?.why ?? null, ...(state === 'unconfirmed' && (!outcome || outcome.pressed === 'unknown') ? { unsure: true } : {}) }
    }
    if (!card) continue
    if (submitted.has(r.app_id) && card.state !== 'sent' && card.state !== 'unconfirmed') continue
    if (card.state === 'sent' && now.getTime() - Date.parse(card.at) > DAY) continue
    cards.push({ request_id: r.id, type: r.type, app_id: r.app_id, role: r.payload?.role ?? r.role ?? null, employer: r.payload?.employer ?? null, grant_id: grant?.grant_id ?? null, url: state.url ?? null, hash: r.payload?.answers_hash ?? null, ...card })
  }
  return [...cards, ...pressCards(root, submitted, now)]
}

/** Forms filled to the last page on a site where only the person may press Submit. No approval is involved. */
function pressCards(root, submitted, now) {
  let apps = []
  try { apps = readdirSync(paths(root).applications) } catch { return [] }
  return apps.flatMap((appId) => {
    const { press, hidden } = readSendState(root, appId)
    if (!press?.id || press.done || hidden?.includes(press.id) || submitted.has(appId) || now.getTime() - Date.parse(press.at) > 7 * DAY) return []
    return [{ request_id: press.id, type: 'press', app_id: appId, role: press.role ?? null, employer: press.employer ?? null, grant_id: null, url: press.url ?? null, hash: press.hash ?? null, state: 'press_yourself', at: press.at }]
  })
}
