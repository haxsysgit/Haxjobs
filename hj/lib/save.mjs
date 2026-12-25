// Saved roles (Plan 013.5 G; owner, 2026-11-27: "saving roles is like a book mark for apply later but dont want to
// discard, also it could act as saving applications we filled halfway and mark it to continue later, yes saved roles
// will be visible and clear, it's like indeed save"). A save is a role/saved line with the reason and a kind:
// apply_later (a bookmark) or mid_fill (a form filled halfway, with its fill.json, continued with hj refill).
// role/unsaved ends it, and so does sending the role. A saved role stays in view, in its own section of the brief and
// hj next, and is not held to the 72 hours; a hold (Part E) takes a role out of view instead.
//   saveRoles(root, { ids, reason, kind, by_date, url, company, role, by, model, dryRun })
//   unsaveRoles(root, { ids, reason, by, model, dryRun })
//   listSaved(root, { now })
import { paths, modelRevision } from './root.mjs'
import { contactIdsOf } from './contact.mjs'
import { readTimeline, append, roleStates, savedLines } from './timeline.mjs'
import { readFill } from './fill.mjs'
import { slugOf } from './document.mjs'

const stamp = (now) => now.toISOString().replace(/\.\d{3}Z$/, 'Z')
const DATE = /^\d{4}-\d{2}-\d{2}$/
const KINDS = ['apply_later', 'mid_fill']

function need(v, what) { if (typeof v !== 'string' || !v.trim()) throw new Error(`hj save: ${what} is required`) }

/** The ID of a job saved before it is scored: day, employer, title. The same title at another link gets a number. */
function newId(rows, { company, role, url, now }) {
  const base = `${stamp(now).slice(0, 10)}-${slugOf(company)}-${slugOf(role)}`
  let id = base
  for (let n = 2; rows.has(id) && rows.get(id).url !== url; n++) id = `${base}-${n}`
  return id
}

function write(root, event, id, fields, { by, model, dryRun, now }) {
  const p = paths(root)
  const e = { ts: stamp(now), event, app_id: id, campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model, ...fields }
  return append(p.timeline, e, { dryRun, campaignId: p.campaign.id })
}

const WHY = { waiting: 'already sent', replied: 'already sent and answered', closed: 'closed' }

export function saveRoles(root, { ids = [], reason, kind = null, by_date = null, url = null, company = null, role = null, by, model, dryRun = false, now = new Date() } = {}) {
  need(reason, 'reason (the owner\'s words, or why the agent saved it)'); need(by, 'by'); need(model, 'model')
  if (!ids.length && !(url && company && role)) throw new Error('hj save: name the roles to save, or give url, company and role for a new job')
  if (kind !== null && !KINDS.includes(kind)) throw new Error(`hj save: kind must be one of ${KINDS.join(', ')}`)
  if (by_date !== null && !DATE.test(by_date)) throw new Error('hj save: --by-date must be YYYY-MM-DD')
  const { events } = readTimeline(paths(root).timeline)
  const rows = new Map(roleStates(events, now, { contactIds: contactIdsOf(root) }).map((r) => [r.app_id, r]))
  if (!ids.length) ids = [newId(rows, { company, role, url, now })]
  const plan = []
  // Every id is checked before any line is written, so a refusal writes nothing.
  for (const id of ids) {
    const r = rows.get(id)
    const extra = {}
    if (!r) {
      if (!url || !company || !role) throw new Error(`hj save: ${id} is not in the timeline; to save a role before it is scored give --url, --company and --role`)
      if (ids.length > 1) throw new Error('hj save: a role not in the timeline is saved on its own, with its --url, --company and --role')
      Object.assign(extra, { company, role, url, first_seen_at: stamp(now).slice(0, 10) })
    } else {
      if (r.state === 'saved') throw new Error(`hj save: ${id} is already saved (hj save list)`)
      if (r.state === 'held') throw new Error(`hj save: ${id} is in the bin; take it out first (hj bin lift ${id})`)
      if (WHY[r.state]) throw new Error(`hj save: ${id} is ${WHY[r.state]}; a save is for a role still to send`)
    }
    let fill = null
    try { fill = r ? readFill(root, id) : null } catch (err) { throw new Error(`hj save: ${err.message}`) }
    const k = kind ?? (fill ? 'mid_fill' : 'apply_later')
    if (k === 'mid_fill' && !fill) throw new Error(`hj save: ${id} has no fill record (fill.json), so it cannot be saved as mid_fill; record the fill first (hj fill record)`)
    if (k === 'mid_fill' && fill.filled_at) extra.filled_at = fill.filled_at
    plan.push({ id, fields: { reason, kind: k, ...(by_date ? { by_date } : {}), ...extra } })
  }
  const lines = plan.map(({ id, fields }) => write(root, 'role/saved', id, fields, { by, model, dryRun, now }))
  return { saved: plan.map((x) => x.id), dry_run: dryRun, lines: dryRun ? lines : undefined }
}

export function unsaveRoles(root, { ids = [], reason, by, model, dryRun = false, now = new Date() } = {}) {
  need(reason, 'reason'); need(by, 'by'); need(model, 'model')
  if (!ids.length) throw new Error('hj unsave: name the roles')
  const saved = new Set(listSaved(root, { now }).map((s) => s.id))
  for (const id of ids) if (!saved.has(id)) throw new Error(`hj unsave: ${id} is not saved`)
  for (const id of ids) write(root, 'role/unsaved', id, { reason }, { by, model, dryRun, now })
  return { unsaved: ids, dry_run: dryRun }
}

/** The roles saved now and in view (a held one is the hold's), oldest save first, each with its next step. */
export function listSaved(root, { now = new Date() } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const lines = savedLines(events)
  return roleStates(events, now, { contactIds: contactIdsOf(root) }).filter((r) => r.state === 'saved')
    .map((r) => {
      const e = lines.get(r.app_id)
      return {
        id: r.app_id, kind: e.kind, since: e.ts, reason: e.reason, by_date: e.by_date ?? null, filled_at: e.filled_at ?? null,
        company: r.company, role: r.role, url: r.url, scored: r.verdict !== null, verdict: r.verdict,
        step: savedStep(r.app_id, e, r),
      }
    })
    .sort((a, b) => a.since.localeCompare(b.since) || a.id.localeCompare(b.id))
}

/** What to do with a saved role when the owner comes back to it. */
export function savedStep(id, e, r) {
  if (e.kind === 'mid_fill') return `half filled${e.filled_at ? ` ${String(e.filled_at).slice(0, 16)}` : ''}: continue with hj refill ${id}, then Submit when the owner names it`
  if (r.verdict === null) return 'saved before it was scored: assess it first'
  if (r.verdict === 'SKIP') return 'scored SKIP, saved anyway: ask the owner before drafting'
  return `${r.verdict}: draft and pack it (draft skill, then hj pack ${id})`
}

export const asSavedList = (list) => (list.length
  ? [`${list.length} saved:`, ...list.map((s) => `  ${s.id}  ${s.kind === 'mid_fill' ? 'half filled' : 'apply later'}, saved ${s.since.slice(0, 10)}${s.by_date ? `, come back by ${s.by_date}` : ''}: ${s.reason}\n      next: ${s.step}`)].join('\n')
  : 'nothing saved')
