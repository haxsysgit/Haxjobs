// Plan 033 S5: tracks. A proposed track waits in campaign/tracks.json and changes nothing; when the person agrees it
// joins the applicant model as a track/<id> object through modelAdd, with its branches, aim and agent preset. Removing
// sets its state to removed (it can be brought back); a declined proposal can be reopened. Reads never write.
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { modelAdd, modelSet } from './modelset.mjs'
import { withLock } from './lock.mjs'

export const TRACK_OPS = Object.freeze(new Set(['track_propose', 'track_agree', 'track_decline', 'track_reopen', 'track_remove']))
export const TRACKS_FILE = 'campaign/tracks.json'
export const TRACK_SCHEMA = 'hax.tracks/1'
export const TRACK_ID = /^[a-z][a-z0-9-]{0,31}$/
export const TRACK_AIMS = Object.freeze(['Goal', 'Next', 'Paying the way', 'Alongside'])

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const day = (d) => d.toISOString().slice(0, 10)
const tracksPath = (root) => join(paths(root).root, TRACKS_FILE)
const trackFile = (root, id) => join(paths(root).modelSources, 'track', `${id}.json`)
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return null } }

export function trackSlug(name) {
  return String(name ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/g, '')
}

/** The proposals file: declined proposals stay for reopen; an absent or unreadable file is an empty list. */
export function readTrackProposals(root) {
  const doc = readJson(tracksPath(root))
  const proposals = Array.isArray(doc?.proposals)
    ? doc.proposals.filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string').map((p) => ({ ...p, state: p.state === 'declined' ? 'declined' : 'proposed' }))
    : []
  return { schema: TRACK_SCHEMA, proposals }
}

function writeProposals(root, doc, dryRun) {
  if (dryRun) return
  const file = tracksPath(root)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => {
    const temp = `${file}.${process.pid}.tmp`
    writeFileSync(temp, JSON.stringify({ schema: TRACK_SCHEMA, proposals: doc.proposals }, null, 2) + '\n')
    renameSync(temp, file)
  })
}

/** One track from the model sources, or null. */
export function readModelTrack(root, id) {
  const file = trackFile(root, id)
  if (!existsSync(file)) return null
  const o = readJson(file)
  if (!o || typeof o !== 'object') return null
  return { id, values: o.values ?? {}, meta: o.meta ?? {}, history: o.history ?? [] }
}

/** Every track in the model sources, active and removed, in the order they were agreed. */
export function readModelTracks(root) {
  const dir = join(paths(root).modelSources, 'track')
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const id = name.replace(/\.json$/, '')
    if (!TRACK_ID.test(id)) continue
    const t = readModelTrack(root, id)
    if (t) out.push(t)
  }
  return out.sort((a, b) => (Number(a.values.order ?? 99) - Number(b.values.order ?? 99)) || a.id.localeCompare(b.id))
}

const listOf = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : []).map(clean).filter(Boolean)
const PROFILE_ID = /^[a-z0-9][a-z0-9-]*$/

function cleanProposal(input, { requireName = true } = {}) {
  const id = clean(input.id)
  if (!TRACK_ID.test(id)) throw new Error(`tracks: "${input.id ?? ''}" is not a track id (a lower-case word with hyphens)`)
  const name = clean(input.name)
  if (requireName && !name) throw new Error('tracks: a track needs a name')
  const aim = clean(input.aim) || 'Next'
  if (!TRACK_AIMS.includes(aim)) throw new Error(`tracks: aim must be one of ${TRACK_AIMS.join(', ')}`)
  const branches = listOf(input.branches)
  const profiles = listOf(input.profiles)
  for (const x of profiles) if (!PROFILE_ID.test(x)) throw new Error(`tracks: "${x}" is not a profile id (lower-case with hyphens)`)
  const keywords = listOf(input.keywords)
  const sectorKeywords = listOf(input.sector_keywords)
  const sources = listOf(input.sources)
  const rules = listOf(input.rules)
  const priorityRaw = input.priority === undefined || input.priority === null || input.priority === '' ? null : Number(input.priority)
  if (priorityRaw !== null && (!Number.isFinite(priorityRaw) || priorityRaw < 1 || priorityRaw > 99)) throw new Error('tracks: priority must be a number from 1 to 99')
  return {
    id, name, aim, branches, profile: clean(input.profile) || null, profiles, keywords, sector_keywords: sectorKeywords,
    how: clean(input.how) || null, sources, rules, priority: priorityRaw, why: clean(input.why) || null,
  }
}
const trackFields = (p) => ({
  branches: p.branches ?? [], ...(p.profile ? { profile: p.profile } : {}), ...(p.profiles?.length ? { profiles: p.profiles } : {}),
  ...(p.keywords?.length ? { keywords: p.keywords } : {}), ...(p.sector_keywords?.length ? { sector_keywords: p.sector_keywords } : {}),
  ...(p.how ? { how: p.how } : {}), ...(p.sources?.length ? { sources: p.sources } : {}), ...(p.rules?.length ? { rules: p.rules } : {}),
  ...(p.priority !== null && p.priority !== undefined ? { priority: p.priority } : {}), ...(p.why ? { why: p.why } : {}),
})

/** Hax proposes a track; it changes nothing else until the person says yes. */
export function proposeTrack(root, input = {}, { now = new Date(), dryRun = false } = {}) {
  const p = cleanProposal(input)
  if (readModelTrack(root, p.id)) throw new Error(`track_propose: track/${p.id} is already in your applicant model`)
  const doc = readTrackProposals(root)
  const existing = doc.proposals.find((x) => x.id === p.id)
  if (existing && existing.state === 'proposed') throw new Error(`track_propose: ${p.name} is already proposed and waiting for your yes`)
  if (existing && existing.state === 'declined') throw new Error(`track_propose: ${p.name} was declined; reopen it instead of proposing it again`)
  const proposal = { ...p, proposed_on: day(now), state: 'proposed' }
  const at = doc.proposals.findIndex((x) => x.id === p.id)
  const proposals = at >= 0 ? doc.proposals.map((x, i) => (i === at ? proposal : x)) : [...doc.proposals, proposal]
  writeProposals(root, { proposals }, dryRun)
  return { said: `Proposed the ${p.name} track; it starts nothing until you agree`, proposal, file: TRACKS_FILE, ...(dryRun ? { dry_run: true } : {}) }
}

/** The person agrees: the track joins the model through modelAdd, and the proposal leaves the waiting list. */
export function agreeTrack(root, id, { now = new Date(), dryRun = false } = {}) {
  if (!TRACK_ID.test(clean(id))) throw new Error('track_agree: id is not a track id')
  const doc = readTrackProposals(root)
  const proposal = doc.proposals.find((x) => x.id === id)
  if (!proposal || proposal.state !== 'proposed') throw new Error(`track_agree: ${id} is not a track waiting for your yes`)
  if (readModelTrack(root, id)) throw new Error(`track_agree: track/${id} is already in your applicant model`)
  const order = readModelTracks(root).length + 1
  const values = {
    name: proposal.name, aim: proposal.aim, ...trackFields(proposal), state: 'active', agent: `hax-track-${id}`, order, agreed_on: day(now),
  }
  const added = modelAdd(root, { id: `track/${id}`, values, source: `You agreed to the ${proposal.name} track.`, why: 'You agreed to this track in the app (Plan 033 S5).', date: day(now), dryRun })
  if (added?.ok === false) throw new Error(`track_agree: ${added.error}`)
  writeProposals(root, { proposals: doc.proposals.filter((x) => x.id !== id) }, dryRun)
  return { said: `Added the ${proposal.name} track to your applicant model`, track: { id, ...values }, agent: values.agent, source: added.source, file: `model/track/${id}.json` }
}

/** Not now: the proposal is declined and kept for reopen; nothing joins the model. */
export function declineTrack(root, id, { now = new Date(), dryRun = false } = {}) {
  const doc = readTrackProposals(root)
  const proposal = doc.proposals.find((x) => x.id === id)
  if (!proposal || proposal.state !== 'proposed') throw new Error(`track_decline: ${id} is not a track waiting for your yes`)
  const declined = { ...proposal, state: 'declined', declined_on: day(now) }
  writeProposals(root, { proposals: doc.proposals.map((x) => (x.id === id ? declined : x)) }, dryRun)
  return { said: `Not now: the ${proposal.name} track is declined`, proposal: declined, file: TRACKS_FILE }
}

/** Remove an active track: its state becomes removed and its agent stops. The track can be brought back. */
export function removeTrack(root, id, { now = new Date(), dryRun = false } = {}) {
  const track = readModelTrack(root, id)
  if (!track) throw new Error(`track_remove: track/${id} is not in your applicant model`)
  if (track.values.state === 'removed') throw new Error(`track_remove: ${track.values.name ?? id} is already removed`)
  const out = modelSet(root, { path: `track/${id}.state`, value: 'removed', source: `You removed the ${track.values.name ?? id} track.`, why: 'You removed this track in the app; its agent stops (Plan 033 S5).', date: day(now), dryRun })
  if (out?.ok === false) throw new Error(out.error)
  modelSet(root, { path: `track/${id}.removed_on`, value: day(now), source: `You removed the ${track.values.name ?? id} track.`, why: 'The day the track was removed (Plan 033 S5).', date: day(now), dryRun })
  return { said: `Removed the ${track.values.name ?? id} track; its agent stops`, track: { id, ...track.values, state: 'removed', removed_on: day(now) }, agent: track.values.agent ?? `hax-track-${id}`, file: `model/track/${id}.json` }
}

/** Bring a removed track back, or reopen a declined proposal for a yes. */
export function reopenTrack(root, id, { now = new Date(), dryRun = false } = {}) {
  if (!TRACK_ID.test(clean(id))) throw new Error('track_reopen: id is not a track id')
  const track = readModelTrack(root, id)
  if (track && track.values.state === 'removed') {
    const out = modelSet(root, { path: `track/${id}.state`, value: 'active', source: `You brought the ${track.values.name ?? id} track back.`, why: 'You brought this track back in the app (Plan 033 S5).', date: day(now), dryRun })
    if (out?.ok === false) throw new Error(out.error)
    return { said: `Brought the ${track.values.name ?? id} track back`, track: { id, ...track.values, state: 'active', removed_on: null }, agent: track.values.agent ?? `hax-track-${id}`, kind: 'track', file: `model/track/${id}.json` }
  }
  if (track) throw new Error(`track_reopen: the ${track.values.name ?? id} track is active already`)
  const doc = readTrackProposals(root)
  const proposal = doc.proposals.find((x) => x.id === id)
  if (!proposal) throw new Error(`track_reopen: ${id} is not a declined proposal or a removed track`)
  if (proposal.state === 'proposed') throw new Error(`track_reopen: ${proposal.name} is already waiting for your yes`)
  const reopened = { ...proposal, state: 'proposed', declined_on: null }
  writeProposals(root, { proposals: doc.proposals.map((x) => (x.id === id ? reopened : x)) }, dryRun)
  return { said: `Reopened the ${proposal.name} track for your yes`, proposal: reopened, kind: 'proposal', file: TRACKS_FILE }
}

/** The tracks read: active and removed model tracks, and the proposals waiting or declined. */
export function readTracks(root, { now = new Date() } = {}) {
  const tracks = readModelTracks(root).map((t) => {
    const v = t.values
    const state = v.state === 'removed' ? 'removed' : 'active'
    return {
      id: t.id, name: clean(v.name) || t.id, aim: clean(v.aim) || 'Next', branches: Array.isArray(v.branches) ? v.branches : [],
      profile: clean(v.profile) || null, profiles: Array.isArray(v.profiles) ? v.profiles : [], keywords: Array.isArray(v.keywords) ? v.keywords : [],
      sector_keywords: Array.isArray(v.sector_keywords) ? v.sector_keywords : [], how: clean(v.how) || null,
      sources: Array.isArray(v.sources) ? v.sources : [], rules: Array.isArray(v.rules) ? v.rules : [],
      priority: Number.isFinite(Number(v.priority)) ? Number(v.priority) : null, why: clean(v.why) || null, state, removed: state === 'removed',
      agent: clean(v.agent) || `hax-track-${t.id}`, order: Number.isFinite(Number(v.order)) ? Number(v.order) : 99,
      agreed_on: v.agreed_on ?? null, removed_on: state === 'removed' ? (v.removed_on ?? null) : null,
    }
  })
  const proposals = readTrackProposals(root).proposals.map((p) => ({
    id: p.id, name: clean(p.name), aim: clean(p.aim) || 'Next', branches: Array.isArray(p.branches) ? p.branches : [],
    profile: p.profile ?? null, profiles: Array.isArray(p.profiles) ? p.profiles : [], keywords: Array.isArray(p.keywords) ? p.keywords : [],
    sector_keywords: Array.isArray(p.sector_keywords) ? p.sector_keywords : [], how: clean(p.how) || null,
    sources: Array.isArray(p.sources) ? p.sources : [], rules: Array.isArray(p.rules) ? p.rules : [],
    priority: Number.isFinite(Number(p.priority)) ? Number(p.priority) : null, why: p.why ?? null, state: p.state,
    proposed_on: p.proposed_on ?? null, declined_on: p.declined_on ?? null,
  }))
  return { at: noMs(now), tracks, proposals }
}
