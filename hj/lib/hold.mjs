// Putting things aside (Plan 013.5 E; owner, 2026-11-23: "we need to make a term or mechanism for things that we can
// put aside to not pollute our timelines and briefs"). A hold is a hold/set line in the timeline for a role or a contact,
// with the reason in the owner's words; hold/lifted ends it, and so does its until date or a reply from the employer.
// A held id leaves the brief, hj next, timeline status and the follow-ups, and is counted once.
//   setHold(root, { ids | company, reason, until, by, model, dryRun })   one line per id, nothing held twice
//   liftHold(root, { ids | company, reason, by, model, dryRun })
//   listHolds(root, { now })
import { paths, modelRevision } from './root.mjs'
import { readTimeline, append, heldIds, roleStates, effective } from './timeline.mjs'

const stamp = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
const slug = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

function need(v, what) { if (typeof v !== 'string' || !v.trim()) throw new Error(`hj hold: ${what} is required`) }

/** The ids a call names: the given ones, or every role of a company that is still to send (a sent role is not hidden). */
function pick(root, events, { ids = [], company = null }, now) {
  const known = new Set(events.map((e) => e.app_id))
  if (company) {
    const want = slug(company)
    const rows = roleStates(events, now).filter((r) => slug(r.company) === want || r.app_id.slice(11).startsWith(`${want}-`))
    if (!rows.length) throw new Error(`hj hold: no role of "${company}" in the timeline`)
    return rows.map((r) => ({ id: r.app_id, state: r.state }))
  }
  if (!ids.length) throw new Error('hj hold: name the ids, or --company')
  for (const id of ids) if (!known.has(id)) throw new Error(`hj hold: ${id} is not in the timeline`)
  const state = new Map(roleStates(events, now).map((r) => [r.app_id, r.state]))
  return ids.map((id) => ({ id, state: state.get(id) ?? 'contact' }))
}

function write(root, event, id, fields, { by, model, dryRun }) {
  const p = paths(root)
  const e = { ts: stamp(), event, app_id: id, campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model, ...fields }
  return append(p.timeline, e, { dryRun, campaignId: p.campaign.id })
}

export function setHold(root, { ids = [], company = null, reason, until, by, model, dryRun = false, now = new Date() } = {}) {
  need(reason, 'reason (the owner\'s words)'); need(by, 'by'); need(model, 'model')
  const { events } = readTimeline(paths(root).timeline)
  const already = heldIds(events, now)
  const held = [], skipped = [], lines = []
  for (const { id, state } of pick(root, events, { ids, company }, now)) {
    if (already.has(id)) { skipped.push({ id, why: 'already in the bin' }); continue }
    if (company && state !== 'to_send' && state !== 'other') { skipped.push({ id, why: state === 'skipped' ? 'scored SKIP' : state === 'waiting' || state === 'replied' || state === 'closed' ? 'already sent' : state }); continue }
    lines.push(write(root, 'hold/set', id, { reason, ...(until ? { until } : {}) }, { by, model, dryRun }))
    held.push(id)
  }
  return { held, skipped, dry_run: dryRun, lines: dryRun ? lines : undefined }
}

export function liftHold(root, { ids = [], company = null, reason, by, model, dryRun = false, now = new Date() } = {}) {
  need(reason, 'reason (the owner\'s words)'); need(by, 'by'); need(model, 'model')
  const { events } = readTimeline(paths(root).timeline)
  const held = heldIds(events, now)
  const targets = company ? pick(root, events, { company }, now).map((x) => x.id).filter((id) => held.has(id)) : ids
  if (!targets.length) throw new Error(`hj hold: nothing of ${company ?? ids.join(', ')} is in the bin`)
  for (const id of targets) if (!held.has(id)) throw new Error(`hj hold: ${id} is not in the bin`)
  for (const id of targets) write(root, 'hold/lifted', id, { reason }, { by, model, dryRun })
  return { lifted: targets, dry_run: dryRun }
}

export function listHolds(root, { now = new Date() } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const held = heldIds(events, now)
  const last = new Map()
  for (const e of effective(events)) if (e.event === 'hold/set' && held.has(e.app_id)) last.set(e.app_id, e)
  return [...last.values()].sort((a, b) => a.app_id.localeCompare(b.app_id))
    .map((e) => ({ id: e.app_id, since: e.ts, reason: e.reason, until: e.until ?? null, by: e.by }))
}

export const asHoldList = (list) => (list.length
  ? [`${list.length} in the bin:`, ...list.map((h) => `  ${h.id}  since ${h.since.slice(0, 10)}${h.until ? `, until ${h.until}` : ''}: ${h.reason}`)].join('\n')
  : 'the bin is empty')
