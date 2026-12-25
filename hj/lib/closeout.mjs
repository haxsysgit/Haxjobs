// Clearing out old jobs in one step (24 December 2026). A person changes direction, takes a job, or simply has weeks of
// applications nobody answered: they say so once, and every job they mean is closed, each with how it really ended. An
// open offer or a booked interview is asked about, never swept up. Nothing goes to any employer. The whole step has one
// name (its batch), so it can be put back in one step too.
//   closeJobs(root, { sent_before | ids, keep, words, by, model, dryRun })
//   reopenJobs(root, { batch, words, by, model, dryRun })
//   sameJobsList(root)   vacancies recorded under more than one name
//   joinJobs(root, { words, by, model, dryRun })   makes each of those one job
import { paths, modelRevision } from './root.mjs'
import { contactIdsOf } from './contact.mjs'
import { append, effective, linksOf, readTimeline, roleStates } from './timeline.mjs'
import { acceptedOfferIds } from './needs-state.mjs'
import { sameJobGroups } from './samejob.mjs'

/** Silence this long is an answer: three weeks with no reply. */
export const NO_REPLY_DAYS = 21
const DAY = 86400e3
const stamp = (now) => now.toISOString().replace(/\.\d{3}Z$/, 'Z')
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const nameOf = (r) => [r.company, r.role].filter(Boolean).join(', ') || r.app_id
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`
const SAID = { accepted: 'you took it', declined: 'you turned it down', ghosted: 'no reply', withdrawn: 'you moved on', rejection: 'they said no' }

function put(root, fields, { by, model, dryRun }) {
  const p = paths(root)
  return append(p.timeline, { campaign_id: p.campaign.id, model_revision: modelRevision(root), by, model, ...fields }, { dryRun, campaignId: p.campaign.id })
}

export function closeJobs(root, { sent_before = null, ids = [], keep = [], words, by, model, now = new Date(), dryRun = false } = {}) {
  if (!clean(words)) throw new Error("close jobs: words is needed, what the person said")
  if (!clean(by) || !clean(model)) throw new Error('close jobs: by and model are needed')
  if (!sent_before && !ids.length) throw new Error('close jobs: say which jobs: sent_before (a day) or ids')
  if (sent_before && !/^\d{4}-\d{2}-\d{2}$/.test(sent_before)) throw new Error('close jobs: sent_before is a day, like 2026-12-24')
  const { events } = readTimeline(paths(root).timeline)
  const rows = roleStates(events, now, { contactIds: contactIdsOf(root) })
  const byId = new Map(rows.map((r) => [r.app_id, r]))
  for (const id of ids) if (!byId.has(id)) throw new Error(`close jobs: ${id} is not a job in this search; nothing was closed`)
  // What the person wants kept must be found, or a slip of the pen would close the one job they asked to keep.
  const kept = new Map()
  for (const want of keep.map(clean).filter(Boolean)) {
    const w = want.toLowerCase()
    const open = rows.filter((r) => ['waiting', 'replied', 'to_send', 'saved'].includes(r.state))
    const hit = open.filter((r) => r.app_id === want || r.app_id.toLowerCase().split('-').includes(w) || clean(`${r.company} ${r.role}`).toLowerCase().includes(w))
    if (!hit.length) throw new Error(`close jobs: no open job matches "${want}", which was to be kept; nothing was closed. Ask the person which job they mean`)
    for (const r of hit) { kept.set(r.app_id, r); for (const l of linksOf(events, r.app_id)) if (byId.has(l.app_id)) kept.set(l.app_id, byId.get(l.app_id)) }
  }
  const took = acceptedOfferIds(root), today = stamp(now).slice(0, 10), lines = effective(events)
  const closed = [], ask = []
  for (const r of rows) {
    const named = ids.includes(r.app_id)
    if (kept.has(r.app_id)) continue
    if (named ? r.state === 'closed' : !(sent_before && ['waiting', 'replied'].includes(r.state) && r.sent_at && r.sent_at.slice(0, 10) < sent_before)) continue
    const mine = lines.filter((e) => e.app_id === r.app_id)
    const offer = mine.some((e) => (e.event === 'response/received' || e.event === 'outcome/recorded') && (e.kind === 'offer' || e.outcome === 'offer'))
    const days = r.sent_at ? Math.floor((now - new Date(r.sent_at.slice(0, 10))) / DAY) : null
    if (took.has(r.app_id)) { closed.push({ app_id: r.app_id, name: nameOf(r), outcome: 'accepted', days }); continue }
    if (offer && !named) { ask.push({ app_id: r.app_id, name: nameOf(r), why: `There is an offer from ${r.company ?? nameOf(r)}: did you take it or turn it down?` }); continue }
    if (r.interview_at && r.interview_at.slice(0, 10) >= today && !named) { ask.push({ app_id: r.app_id, name: nameOf(r), why: `There is an interview with ${r.company ?? nameOf(r)} on ${r.interview_at.slice(0, 10)}` }); continue }
    // One hiring recorded twice ends one way: a no on the other record is the answer to this one.
    const saidNo = linksOf(events, r.app_id).some((l) => l.relation === 'continues' && lines.some((e) => e.app_id === l.app_id && (e.kind === 'rejection' || e.outcome === 'rejection')))
    if (saidNo && r.state === 'waiting') { closed.push({ app_id: r.app_id, name: nameOf(r), outcome: 'rejection', days }); continue }
    closed.push({ app_id: r.app_id, name: nameOf(r), outcome: offer ? 'declined' : r.state === 'waiting' && days >= NO_REPLY_DAYS ? 'ghosted' : 'withdrawn', days })
  }
  const base = `close-${stamp(now).replace(/[:]/g, '')}`, used = new Set(events.map((e) => e.batch).filter(Boolean))
  let batch = base
  for (let n = 2; used.has(batch); n++) batch = `${base}-${n}`
  for (const c of closed) put(root, { ts: stamp(now), event: 'outcome/recorded', app_id: c.app_id, outcome: c.outcome, reason: clean(words), batch }, { by, model, dryRun })
  const counts = {}
  for (const c of closed) counts[c.outcome] = (counts[c.outcome] ?? 0) + 1
  const keptList = [...kept.values()].map((r) => ({ app_id: r.app_id, name: nameOf(r) }))
  const said = [
    closed.length ? `${dryRun ? 'Would close' : 'Closed'} ${many(closed.length, 'job')}: ${Object.entries(counts).map(([k, n]) => `${n} ${SAID[k]}`).join(', ')}.` : 'No job to close.',
    keptList.length ? `Kept ${keptList.map((k) => k.name).join('; ')}.` : null,
    ...ask.map((a) => `Left open: ${a.why}${a.why.endsWith('?') ? '' : '.'}`),
    'Nothing was sent to any employer, and a late reply still opens its job again.',
  ].filter(Boolean).join(' ')
  return { said, batch: closed.length ? batch : null, closed, kept: keptList, ask, counts, dry_run: dryRun }
}

/** Puts a whole clear-out back: every job in it is as it was. The history keeps both. */
export function reopenJobs(root, { batch, words, by, model, now = new Date(), dryRun = false } = {}) {
  if (!clean(words)) throw new Error('reopen jobs: words is needed, what the person said')
  const { events } = readTimeline(paths(root).timeline)
  if (!events.some((e) => e.batch === batch)) throw new Error(`reopen jobs: no clear-out is named ${batch}`)
  const mine = effective(events).filter((e) => e.event === 'outcome/recorded' && e.batch === batch)
  if (!mine.length) throw new Error('reopen jobs: that clear-out is already put back')
  for (const e of mine) put(root, { ts: stamp(now), event: 'timeline/corrected', app_id: e.app_id, corrects_ts: e.ts, corrects_event: e.event, void: true, reason: clean(words) }, { by, model, dryRun })
  return { said: `${dryRun ? 'Would open' : 'Opened'} ${many(mine.length, 'job')} again.`, batch, reopened: mine.map((e) => e.app_id), dry_run: dryRun }
}

const linkedIds = (events) => new Set(effective(events).filter((e) => e.event === 'role/linked').map((e) => e.app_id))

/** Every vacancy recorded under more than one name, the first record first. */
export function sameJobsList(root, { now = new Date() } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const rows = new Map(roleStates(events, now, { contactIds: contactIdsOf(root) }).map((r) => [r.app_id, r]))
  const groups = sameJobGroups(effective(events), linkedIds(events)).map((g) => g.filter((id) => rows.has(id))).filter((g) => g.length > 1)
  return {
    said: groups.length ? `${many(groups.length, 'vacancy', 'vacancies')} recorded more than once.` : 'Every vacancy is recorded once.',
    groups: groups.map((g) => g.map((id) => ({ app_id: id, name: nameOf(rows.get(id)), state: rows.get(id).state, sent: Boolean(rows.get(id).sent_at) }))),
  }
}

/** Joins each of them into one job: the later record carries on the first, and both histories stay. */
export function joinJobs(root, { words, by, model, now = new Date(), dryRun = false } = {}) {
  if (!clean(words)) throw new Error('join jobs: words is needed, what the person said or why')
  const { groups } = sameJobsList(root, { now })
  const linked = linkedIds(readTimeline(paths(root).timeline).events)
  for (const g of groups) for (const later of g.slice(1)) if (!linked.has(later.app_id)) put(root, { ts: stamp(now), event: 'role/linked', app_id: later.app_id, links_to: g[0].app_id, relation: 'continues', reason: clean(words) }, { by, model, dryRun })
  return { said: groups.length ? `${dryRun ? 'Would join' : 'Joined'} ${many(groups.length, 'vacancy', 'vacancies')} recorded more than once: ${groups.map((g) => g[0].name).join('; ')}.` : 'Every vacancy is recorded once; nothing to join.', joined: groups, dry_run: dryRun }
}
