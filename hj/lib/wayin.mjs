// Plan 034: the way in. Every sent career job opens one: a record under campaign/network/way-in/ holds the plan,
// the opener and the next step; people and their research stay in campaign/network/people/. A sent job that is
// hands-on, operator, gig, scam, rule 29 or in the bin gets no way in. Reads derive a way in from the timeline even
// before a record exists, so a job sent by any route shows its work.
import { readAutomation, rule29Match } from './automation.mjs'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { readTimeline, effective, heldIds } from './timeline.mjs'
import { loadProfiles, profileOf, route } from './profile.mjs'
import { readTracks } from './tracks.mjs'
import { readPaths, readWayMigration } from './strategies.mjs'
import { showContacts, stageContact, noteContactMail, REACH_BEST } from './contact.mjs'
import { withLock } from './lock.mjs'
import { peopleWork } from './peoplework.mjs'
import { lintOpener } from './lint.mjs'
import { appendWayUpdate } from './wayin-for-you.mjs'

export const WAYIN_SCHEMA = 'hax.wayin/1'
export const WAYIN_DIR = 'campaign/network/way-in'
export const WAYIN_CHANNELS = Object.freeze(['connection_request', 'message', 'email', 'event'])
export const REACH_BEST_LABELS = Object.freeze({ linkedin_request: 'Connection request', linkedin_message: 'LinkedIn message', email: 'Email', event: 'An event', other: 'Other' })
export const WAYIN_KIND_LABELS = Object.freeze({
  hiring_manager: 'Hiring manager', in_house_recruiter: 'Recruiter', agency_recruiter: 'Agency recruiter',
  technical_lead: 'Technical lead', senior_engineer: 'Engineer', founder: 'Founder', other: 'Contact',
})
const KIND_ORDER = { hiring_manager: 1, in_house_recruiter: 2, technical_lead: 3, senior_engineer: 3, founder: 3, other: 4, agency_recruiter: 5 }
const safeHttp = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null
  try {
    const url = new URL(value.trim())
    return url.protocol === 'http:' || url.protocol === 'https:' ? value.trim() : null
  } catch { return null }
}

const DAY = 864e5
const dayOf = (d) => d.toISOString().slice(0, 10)
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanOrNull = (v) => clean(v) || null
const norm = (v) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const tokens = (v) => norm(v).split(' ').filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w))

const GENERIC_WORDS = new Set(['the', 'and', 'for', 'with', 'job', 'role', 'work', 'senior', 'junior', 'associate', 'lead', 'head', 'manager', 'engineer', 'engineering', 'analyst', 'specialist', 'officer', 'assistant', 'operations', 'operation', 'coordination', 'data', 'support', 'software', 'product', 'team', 'based', 'london', 'remote', 'hybrid', 'uk'])

// Optional per-person choice (campaign/surfaces/automation.json, rule29): roles or employers the person asked to
// leave out, such as AI-training gig platforms. Empty by default; the person's pack carries their own list.
/** Whether an employer is on the person's own exclusion list (by name or URL domain). */
export function rule29Platform({ company = '', url = '', config = null } = {}) {
  return rule29Match(config, { company, url })
}

export function rule29Role({ role = '', company = '', url = '', config = null } = {}) {
  return rule29Match(config, { role, company, url })
}

export function addWorkingDays(d, n) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  let left = n
  while (left > 0) {
    x.setUTCDate(x.getUTCDate() + 1)
    const w = x.getUTCDay()
    if (w !== 0 && w !== 6) left--
  }
  return x
}

function where(root) {
  const p = paths(root)
  const dir = join(p.network ?? join(root, 'campaign', 'network'), 'way-in')
  return { p, dir }
}

export const wayInFile = (root, appId) => join(where(root).dir, `${appId}.json`)

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}

function loadRecords(root) {
  const { dir } = where(root)
  if (!existsSync(dir)) return []
  return readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => readJson(join(dir, f))).filter((r) => r && typeof r === 'object' && r.app_id)
}

function writeRecord(root, rec, dryRun = false) {
  if (dryRun) return rec
  const { dir } = where(root)
  mkdirSync(dir, { recursive: true })
  return withLock(dir, () => {
    rec.updated_at = rec.updated_at ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
    writeFileSync(join(dir, `${rec.app_id}.json`), JSON.stringify(rec, null, 2) + '\n')
    return rec
  })
}

function titleFromAppId(appId) {
  const s = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-\d+$/, '')
  return s.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')
}

function submittedOn(submitted) {
  const at = submitted?.submitted_at ?? submitted?.ts ?? ''
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(at))
  return m ? m[1] : null
}

function roleEvents(events) {
  const by = new Map()
  for (const e of effective(events)) {
    if (!e?.app_id) continue
    const list = by.get(e.app_id) ?? []
    list.push(e)
    by.set(e.app_id, list)
  }
  return by
}

/** The latest scored, staged and submitted lines for one app id. */
function linesOf(evs) {
  const of = (name) => evs.filter((e) => e.event === name).at(-1) ?? null
  return { submitted: of('application/submitted'), scored: of('role/scored'), staged: of('application/staged'), outcome: of('outcome/recorded') }
}

function profileKind(profiles, { profile = null, track = null, role = '' } = {}) {
  if (!profiles) return null
  try { return profileOf(profiles, { profile, track, role }).kind ?? null } catch { return null }
}

function routeKind(profiles, title) {
  if (!profiles || !title) return null
  try {
    const r = route(profiles, { title })
    if (r.out) return 'out'
    if (!r.pick) return null
    const hit = (profiles.profiles ?? []).find((p) => p.id === r.pick)
    return hit?.kind ?? null
  } catch { return null }
}

/**
 * Whether a packed or sent role has people work: its agreed strategy uses people, or no strategy covers it and it is a
 * career job. Never a gig or scam, a role rule 29 rules out, or one in the bin. Finding the people starts when the job is packed (staged) and
 * carries on when it is sent (submitted). Returns the facts of the job, or null.
 */
export function careerSentJob(root, appId, { now = new Date(), events = null, profiles = undefined, tracks = undefined } = {}) {
  const evs = effective(events ?? readTimeline(paths(root).timeline).events)
  const onHold = heldIds(evs, now)
  if (onHold.has(appId)) return null
  const list = roleEvents(evs).get(appId) ?? []
  const lines = linesOf(list)
  if (!lines.submitted && !lines.staged) return null
  // An ended job has no people work left: an outcome that is not an offer, or a rejection as the last real reply (the
  // same rule as the job's own ended state in jobs.mjs).
  if (lines.outcome && lines.outcome.outcome !== 'offer') return null
  const lastReply = list.filter((e) => e.event === 'response/received' && !['acknowledged', 'no_response'].includes(e.kind)).at(-1)
  if (lastReply?.kind === 'rejection' && !(lines.outcome?.outcome === 'offer')) return null
  const title = cleanOrNull(lines.scored?.role ?? lines.staged?.role ?? lines.submitted?.role) ?? titleFromAppId(appId)
  const company = cleanOrNull(lines.scored?.company ?? lines.staged?.company ?? lines.submitted?.company)
  if (rule29Role({ role: title, company: company ?? '', config: readAutomation(root).rule29 })) return null
  const cls = cleanOrNull(lines.scored?.class)
  if (cls && ['gig', 'scam'].includes(cls)) return null
  let loadedProfiles = profiles === undefined ? null : profiles
  if (loadedProfiles === null && profiles === undefined) { try { loadedProfiles = loadProfiles(root) } catch { loadedProfiles = null } }
  const lineProfile = lines.scored?.profile ?? lines.staged?.profile ?? null
  const lineTrack = lines.scored?.track ?? lines.staged?.track ?? null
  if (loadedProfiles) {
    if (routeKind(loadedProfiles, title) === 'out') return null
  }
  let profile = lineProfile
  if (!profile && loadedProfiles) {
    try { profile = profileOf(loadedProfiles, { profile: null, track: lineTrack, role: title }).profile ?? null } catch { profile = null }
  }
  // Plan 048: the agreed strategy says whether people are part of this. Work already begun with someone stays in view.
  // With no strategy covering the job, hands-on and operator work has none, as before strategies.
  const people = peopleWork(root, { appId, profile, track: lineTrack, profiles: loadedProfiles })
  if (people === false && !existsSync(wayInFile(root, appId))) return null
  if (people === null && (['hands-on', 'operator'].includes(cls) || (loadedProfiles && [profileKind(loadedProfiles, { profile: lineProfile, track: lineTrack, role: title }), routeKind(loadedProfiles, title)].includes('hands_on')))) return null
  const activeTracks = tracks === undefined ? readTracks(root, { now }).tracks : (tracks ?? [])
  const url = cleanOrNull(lines.scored?.url ?? lines.staged?.url ?? lines.submitted?.url)
  const track = trackForRole(activeTracks, { track: lineTrack, profile, role: title, company: company ?? '', url: url ?? '', profiles: loadedProfiles })
  return {
    app_id: appId,
    company,
    role: title,
    profile,
    class: cls,
    track,
    agent: track?.agent ?? 'hax',
    submitted_at: lines.submitted ? (lines.submitted.submitted_at ?? lines.submitted.ts) : null,
    submitted_on: lines.submitted ? submittedOn(lines.submitted) : null,
    staged_on: lines.staged ? String(lines.staged.ts ?? '').slice(0, 10) : null,
    opened_on: (lines.submitted ? submittedOn(lines.submitted) : null) ?? (lines.staged ? String(lines.staged.ts ?? '').slice(0, 10) : null),
  }
}

function profileNameOf(profiles, profileId) {
  if (!profiles || !profileId) return ''
  return clean((profiles.profiles ?? []).find((p) => p.id === profileId)?.name ?? '')
}

/**
 * The active model track whose profile, branches or name fit a job. The job's own old track field wins; then a
 * track's profile; then a branch phrase; then the most shared words. No fit means null: Hax holds the work.
 */
export function trackForRole(tracks = [], { track = null, profile = null, role = '', company = '', url = '', profiles = null } = {}) {
  const active = (tracks ?? []).filter((t) => t && t.id && t.removed !== true && t.state !== 'removed')
  if (!active.length) return null
  const wantedId = clean(track).replace(/^track\//, '')
  if (wantedId) {
    const hit = active.find((t) => t.id === wantedId)
    if (hit) return { id: hit.id, name: clean(hit.name) || hit.id, agent: clean(hit.agent) || `hax-track-${hit.id}` }
  }
  const roleNorm = norm(role)
  const companyNorm = norm(company)
  const host = (() => { try { return norm(new URL(String(url ?? '')).hostname) } catch { return '' } })()
  const context = `${roleNorm} ${companyNorm} ${host}`.trim()
  const profileName = profileNameOf(profiles, profile)
  const profileNorm = norm(profileName)
  const roleTokens = new Set(tokens(`${role} ${profileName}`))
  let best = null
  for (const t of active) {
    // Plan 037: a track may name the profiles it covers and the role/sector words it owns. A track that lists profiles
    // does not take a job belonging to a different profile (so a cleaning job never falls into the public-sector track);
    // a track with sector_keywords only wins when one of those words or a role keyword actually matches.
    const ownProfiles = Array.isArray(t.profiles) ? t.profiles.map(clean).filter(Boolean) : []
    if (ownProfiles.length && profile && !ownProfiles.includes(clean(profile))) continue
    const sectorWords = (Array.isArray(t.sector_keywords) ? t.sector_keywords : []).map(norm).filter((p) => p.length >= 3)
    const titleWords = (Array.isArray(t.keywords) ? t.keywords : []).map(norm).filter((p) => p.length >= 3)
    let sectorHit = false
    let titleHit = false
    let score = 0
    if (profile && (ownProfiles.includes(clean(profile)) || clean(t.profile) === clean(profile))) score += 200
    for (const phrase of sectorWords) if (context.includes(phrase)) { sectorHit = true; score += 300 + phrase.length }
    for (const phrase of titleWords) if (roleNorm.includes(phrase)) { titleHit = true; score += 40 + phrase.length * 2 }
    if (sectorWords.length && !sectorHit && !titleHit) continue
    // Legacy tracks (no profiles/keywords lists): match the profile, branches and track name as before.
    if (!ownProfiles.length && !sectorWords.length && !titleWords.length) {
      if (profile && clean(t.profile) === clean(profile)) score += 200
    }
    const phrases = [clean(t.name), ...(Array.isArray(t.branches) ? t.branches : [])].map(norm).filter((p) => p.length >= 3)
    for (const phrase of phrases) {
      if (roleNorm.includes(phrase) || (profileNorm && profileNorm.includes(phrase))) score += 100 + phrase.length
      else if (profileNorm && phrase.includes(profileNorm) && profileNorm.length >= 3) score += 60 + profileNorm.length
      const shared = tokens(phrase).filter((w) => roleTokens.has(w)).length
      score += shared * 10
    }
    if (score > 0 && (!best || score > best.score || (score === best.score && String(t.id).localeCompare(String(best.track.id)) < 0))) {
      best = { score, track: { id: t.id, name: clean(t.name) || t.id, agent: clean(t.agent) || `hax-track-${t.id}` } }
    }
  }
  return best?.track ?? null
}

function defaultNext(openedOn, now) {
  const base = openedOn ? new Date(`${openedOn}T00:00:00Z`) : now
  return { action: 'Find the people behind the job', due: dayOf(addWorkingDays(base, 1)), actor: 'agent' }
}

function blankRecord(job, { now = new Date(), by = 'agent' } = {}) {
  const openedOn = job.opened_on ?? job.submitted_on ?? dayOf(now)
  return {
    schema: WAYIN_SCHEMA,
    app_id: job.app_id,
    company: job.company ?? null,
    role: job.role ?? null,
    profile: job.profile ?? null,
    track: job.track ?? null,
    agent: job.agent ?? 'hax',
    opened_on: openedOn,
    state: 'open',
    binned: null,
    plan: null,
    people: [],
    history: [{ on: dayOf(now), at: noMs(now), by, what: 'opened' }],
  }
}

function normaliseRecord(rec, job, { now }) {
  const base = blankRecord(job, { now })
  return {
    ...base,
    ...rec,
    schema: WAYIN_SCHEMA,
    app_id: job.app_id,
    company: rec?.company ?? base.company,
    role: rec?.role ?? base.role,
    profile: rec?.profile ?? base.profile,
    track: rec?.track ?? base.track,
    agent: rec?.agent ?? rec?.track?.agent ?? base.agent,
    opened_on: rec?.opened_on ?? base.opened_on,
    state: rec?.state === 'binned' || rec?.state === 'closed' ? rec.state : 'open',
    binned: rec?.binned ?? null,
    plan: rec?.plan ?? null,
    people: Array.isArray(rec?.people) ? rec.people : [],
    history: Array.isArray(rec?.history) ? rec.history : base.history,
  }
}

/** Opens the way in for one sent career job when there is not one yet; returns the record, or null if ineligible. */
export function openWayIn(root, appId, { now = new Date(), by = 'agent', dryRun = false } = {}) {
  const job = careerSentJob(root, appId, { now })
  if (!job) return null
  const file = wayInFile(root, appId)
  const existing = existsSync(file) ? readJson(file) : null
  if (existing) return normaliseRecord(existing, job, { now })
  const rec = { ...blankRecord(job, { now, by }), updated_at: noMs(now) }
  if (dryRun) return rec
  return writeRecord(root, rec)
}

/** Put a whole company's way in in the bin (the owner's word; never say hold to him, person rules 27). */
export function binWayIn(root, appId, { reason, by = 'owner', now = new Date(), dryRun = false } = {}) {
  if (!clean(reason)) throw new Error('way bin: reason is required (the owner\'s words)')
  const rec = openWayIn(root, appId, { now, by, dryRun })
  if (!rec) throw new Error(`way bin: ${appId} has no way in (not a sent career job, or not in the timeline)`)
  if (rec.state === 'binned') throw new Error(`way bin: ${appId} is already in the bin`)
  rec.state = 'binned'
  rec.binned = { on: dayOf(now), at: noMs(now), reason: clean(reason), by }
  rec.history = [...(rec.history ?? []), { on: dayOf(now), at: noMs(now), by, what: 'binned', reason: clean(reason) }]
  rec.updated_at = noMs(now)
  if (dryRun) return rec
  return writeRecord(root, rec)
}

/** Bring a binned company's way in back. */
export function restoreWayIn(root, appId, { by = 'owner', now = new Date(), dryRun = false } = {}) {
  const rec = openWayIn(root, appId, { now, by, dryRun })
  if (!rec) throw new Error(`way restore: ${appId} has no way in`)
  if (rec.state !== 'binned') throw new Error(`way restore: ${appId} is not in the bin`)
  rec.state = 'open'
  rec.binned = null
  rec.history = [...(rec.history ?? []), { on: dayOf(now), at: noMs(now), by, what: 'brought back' }]
  rec.updated_at = noMs(now)
  if (dryRun) return rec
  return writeRecord(root, rec)
}

/**
 * Plan 034 S3: decide and map the way in for one open way-in record. Options: first (contact id), channel
 * (connection_request, message, email or event), opener (text, linted with the voice and opener rules), why (the
 * reason for this way in), action (next step, default by channel), due (YYYY-MM-DD, default the next working day),
 * by, now, dryRun. Hax, the track agent or the owner can change it by calling this again.
 */
export function planWayIn(root, appId, { first, channel, opener, why, action = null, due = null, by = 'agent', now = new Date(), dryRun = false } = {}) {
  const way = showWayIn(root, appId, { now })
  if (!way) throw new Error(`way plan: ${appId} has no way in (not a sent career job, or not in the timeline)`)
  if (way.state !== 'open') throw new Error(`way plan: ${appId} is in the bin; bring it back before planning it`)
  const ch = clean(channel)
  if (!WAYIN_CHANNELS.includes(ch)) throw new Error(`way plan: channel must be one of ${WAYIN_CHANNELS.join(', ')}`)
  const reason = String(why ?? '').replace(/\s+/g, ' ').trim()
  if (!reason) throw new Error('way plan: why is required (the reason for this way in)')
  if (reason.length > 1200) throw new Error('way plan: why must be at most 1200 characters')
  const rawOpener = String(opener ?? '').trim()
  if (!rawOpener) throw new Error('way plan: the opener is required')
  if (rawOpener.length > 4000) throw new Error('way plan: the opener must be at most 4000 characters')
  const lint = lintOpener(root, rawOpener)
  if (!lint.ok) throw new Error(`way plan: the opener did not lint: ${lint.errors.join('; ') || lint.report}`)
  const contacts = showContacts(root).contacts
  const contact = contacts.find((c) => c.id === clean(first))
  if (!contact) throw new Error(`way plan: no contact ${first ?? ''}`)
  if (!clean(contact.name)) throw new Error(`way plan: ${contact.id} has no named person yet; find one first`)
  const companyMatch = norm(contact.company) === norm(way.company)
  const appMatch = Array.isArray(contact.apps) && contact.apps.includes(appId)
  if (!companyMatch && !appMatch) throw new Error(`way plan: ${contact.name} is not linked to this job or company`)
  if (ch === 'message' && contact.connected !== true) throw new Error(`way plan: ${contact.name} is not connected, so a message cannot go yet; choose connection_request or email`)
  if (ch === 'connection_request' && contact.connected === true) throw new Error(`way plan: ${contact.name} is already connected; choose message or email`)
  const dueDay = due ? clean(due) : dayOf(addWorkingDays(now, 1))
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDay)) throw new Error('way plan: due must be YYYY-MM-DD')
  const owner = ch === 'email' || ch === 'event'
  const defaultAction = ch === 'connection_request' ? `Send the connection request to ${contact.name}`
    : ch === 'message' ? `Send the message to ${contact.name}`
      : ch === 'email' ? `Send the email to ${contact.name}`
        : `Meet ${contact.name} at the event`
  const actionText = clean(action) || defaultAction
  if (actionText.length > 160) throw new Error('way plan: action must be at most 160 characters')
  const openerText = rawOpener.replace(/<!--[\s\S]*?-->/g, '').replace(/\r\n/g, '\n').trim()
  const rec = openWayIn(root, appId, { now, by, dryRun })
  if (!rec) throw new Error(`way plan: ${appId} has no way in`)
  const hadPlan = Boolean(rec.plan)
  const plan = {
    first_contact: contact.id,
    channel: ch,
    opener: openerText,
    why: reason,
    next: { action: actionText, due: dueDay, actor: owner ? 'owner' : 'agent', owner },
    decided_on: dayOf(now),
    decided_by: by,
    lint: { ok: true, warnings: lint.warnings ?? [] },
  }
  rec.plan = plan
  rec.people = [...new Set([...(Array.isArray(rec.people) ? rec.people : []), contact.id])]
  rec.history = [...(Array.isArray(rec.history) ? rec.history : []), { on: dayOf(now), at: noMs(now), by, what: hadPlan ? 'plan changed' : 'planned', detail: `${contact.name} first by ${ch}` }]
  rec.updated_at = noMs(now)
  if (dryRun) return { app_id: appId, plan, record: rec, dry_run: true }
  writeRecord(root, rec)
  return { app_id: appId, said: `Planned the way in for ${way.company ?? appId}`, plan, way: showWayIn(root, appId, { now }), file: display(root, wayInFile(root, appId)), dry_run: false }
}

/**
 * Plan 034 S5: change who goes first on an existing job plan. The opener and reason are cleared when the old opener
 * named the old first person (a new opener must be written for the new one); the channel adapts when the new person
 * is or is not a connection. Returns the updated way in.
 */
export function changeWayFirst(root, appId, contactId, { by = 'owner', now = new Date(), dryRun = false } = {}) {
  const way = showWayIn(root, appId, { now })
  if (!way) throw new Error(`way first: ${appId} has no people work (not a packed or sent career job)`)
  if (way.state !== 'open') throw new Error(`way first: ${appId} is in the bin; bring it back first`)
  if (!way.plan) throw new Error(`way first: ${appId} has no way-in plan yet`)
  const contacts = showContacts(root).contacts
  const next = contacts.find((c) => c.id === clean(contactId))
  if (!next) throw new Error(`way first: no contact ${contactId ?? ''}`)
  if (!clean(next.name)) throw new Error(`way first: ${next.id} has no named person yet`)
  const linked = (Array.isArray(next.apps) && next.apps.includes(appId)) || norm(next.company) === norm(way.company)
  if (!linked) throw new Error(`way first: ${next.name} is not linked to this job or company`)
  if (way.plan.first_contact === next.id) throw new Error(`way first: ${next.name} already goes first`)
  const prev = contacts.find((c) => c.id === way.plan.first_contact) ?? null
  const prevFirst = clean(prev?.name).split(/\s+/)[0] ?? ''
  const rec = openWayIn(root, appId, { now, by, dryRun })
  if (!rec || !rec.plan) throw new Error(`way first: ${appId} has no way-in plan yet`)
  const old = rec.plan
  let channel = old.channel
  if (channel === 'message' && next.connected !== true) channel = 'connection_request'
  else if (channel === 'connection_request' && next.connected === true) channel = 'message'
  const owner = channel === 'email' || channel === 'event'
  const today = dayOf(now)
  const oldDue = /^\d{4}-\d{2}-\d{2}$/.test(String(old.next?.due ?? '')) ? old.next.due : today
  let opener = clean(old.opener)
  let why = clean(old.why)
  const namedOld = Boolean(opener && prevFirst && new RegExp(`\\b${prevFirst.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(opener))
  if (!opener || namedOld) { opener = ''; why = '' }
  const action = !opener
    ? `Write the opener for ${next.name}`
    : channel === 'connection_request' ? `Send the connection request to ${next.name}`
      : channel === 'message' ? `Send the message to ${next.name}`
        : channel === 'email' ? `Send the email to ${next.name}`
          : `Meet ${next.name} at the event`
  rec.plan = {
    ...old, first_contact: next.id, channel, opener, why,
    next: { action, due: opener ? oldDue : today, actor: owner ? 'owner' : 'agent', owner },
    decided_on: dayOf(now), decided_by: by,
    ...(opener ? {} : { lint: null }),
  }
  rec.people = [...new Set([...(Array.isArray(rec.people) ? rec.people : []), next.id])]
  rec.history = [...(Array.isArray(rec.history) ? rec.history : []), { on: today, at: noMs(now), by, what: 'first changed', detail: `${next.name} goes first` }]
  rec.updated_at = noMs(now)
  if (dryRun) return { app_id: appId, said: `${next.name} goes first now.`, contact_id: next.id, plan: rec.plan, dry_run: true }
  writeRecord(root, rec)
  return { app_id: appId, said: `${next.name} goes first now.`, contact_id: next.id, plan: rec.plan, way: showWayIn(root, appId, { now }), file: display(root, wayInFile(root, appId)), dry_run: false }
}

function shapeWay(rec, job, { contacts, now, today }) {
  const base = normaliseRecord(rec, job, { now })
  const plan = base.plan && typeof base.plan === 'object' ? base.plan : null
  const people = contacts
    .filter((c) => (Array.isArray(c.apps) && c.apps.includes(base.app_id)) || base.plan?.first_contact === c.id || (Array.isArray(base.people) && base.people.includes(c.id)))
    .map((c) => ({
      id: c.id,
      name: c.name ?? null,
      role: c.role ?? null,
      kind: c.kind ?? 'other',
      kind_label: WAYIN_KIND_LABELS[c.kind] ?? WAYIN_KIND_LABELS.other,
      stage: c.stage ?? 'found',
      binned: c.held === true,
      why: clean(c.found?.reason) || null,
      found_via: clean(c.found?.via) || null,
      found_on: clean(c.found?.on) || null,
      research: (Array.isArray(c.research) ? c.research : []).map((r) => ({ on: clean(r?.on) || null, url: clean(r?.url) || null, what: clean(r?.what) })).filter((r) => r.what),
      reach: (() => {
        const reach = c.reach && typeof c.reach === 'object' ? c.reach : {}
        const socials = reach.socials && typeof reach.socials === 'object' ? reach.socials : {}
        const email = reach.email && typeof reach.email === 'object' && typeof reach.email.address === 'string' && reach.email.address
          ? { address: reach.email.address, guessed: reach.email.guessed === true, source: safeHttp(reach.email.source) }
          : null
        const best = REACH_BEST.includes(clean(reach.best)) ? clean(reach.best) : null
        return {
          email,
          socials: {
            linkedin: safeHttp(socials.linkedin) ?? safeHttp(c.profile_url),
            github: safeHttp(socials.github),
            x: safeHttp(socials.x),
            site: safeHttp(socials.site),
          },
          best,
          best_label: best ? REACH_BEST_LABELS[best] : null,
          why: clean(reach.why) || null,
          updated_on: clean(reach.updated_on) || null,
        }
      })(),
    }))
    .sort((a, b) => (KIND_ORDER[a.kind] ?? 9) - (KIND_ORDER[b.kind] ?? 9) || String(a.name ?? a.role ?? '').localeCompare(String(b.name ?? b.role ?? '')))
  // With no plan, the next step follows what is known: find the people, or, once some are found, choose who goes first.
  const found = people.some((p) => !p.binned)
  // 033 owner day: a plan written before the first contact moved (its opener still to send while they have replied)
  // reads the step from where that person is now, so no screen asks for an opener already answered.
  const firstNow = plan?.first_contact ? people.find((p) => p.id === plan.first_contact) : null
  const moved = firstNow && ['requested', 'connected', 'messaged', 'replied', 'led_to'].includes(firstNow.stage)
    && /^send\b/i.test(String(plan?.next?.action ?? ''))
  const next = plan ? (moved ? planNextAfterStage(firstNow.stage, firstNow, plan, now) : plan.next && typeof plan.next === 'object' ? plan.next : null)
    : found ? { ...defaultNext(base.opened_on, now), action: 'Choose who goes first' } : defaultNext(base.opened_on, now)
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(next?.due ?? '')) ? next.due : null
  const personIds = people.map((p) => p.id)
  const talkingPeople = people.filter((p) => !p.binned && (p.stage === 'replied' || p.stage === 'led_to'))
  return {
    app_id: base.app_id,
    company: base.company,
    role: base.role,
    title: base.role || titleFromAppId(base.app_id),
    profile: base.profile,
    track: base.track ?? null,
    agent: base.agent ?? base.track?.agent ?? 'hax',
    opened_on: base.opened_on,
    state: base.state,
    binned: base.binned ?? null,
    plan,
    next: next ? { ...next, ...(due ? { due } : {}) } : null,
    due,
    overdue: Boolean(due && today && due < today),
    people,
    person_ids: personIds,
    talking: talkingPeople.length > 0,
    talking_names: talkingPeople.map((p) => p.name || p.role).filter(Boolean),
    history: base.history ?? [],
  }
}

/**
 * Every open (and binned, when asked) sent career job's way in, with its plan, next step, due day and people. The
 * timeline is the source: a record only adds the plan and bin state. Read-only.
 */
export function readWayIns(root, { now = new Date(), includeBinned = true } = {}) {
  const events = readTimeline(paths(root).timeline).events
  const evs = effective(events)
  const onHold = heldIds(events, now)
  const today = dayOf(now)
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  let tracks = []
  try { tracks = readTracks(root, { now }).tracks } catch { tracks = [] }
  const records = new Map(loadRecords(root).map((r) => [r.app_id, r]))
  // Plan 037: once the legacy way-ins have been migrated to strategy paths, the old people-first way-in read stops
  // inventing work for new jobs. A migrated job follows its path; a job sent later is not a legacy way-in at all.
  let pathIds = new Set()
  try { pathIds = new Set(readPaths(root).paths.map((p) => p.app_id)) } catch { pathIds = new Set() }
  let legacyAllowed = null
  try { const migration = readWayMigration(root); if (migration.app_ids.length) legacyAllowed = new Set(migration.app_ids) } catch { legacyAllowed = null }
  let contacts = []
  try { contacts = showContacts(root).contacts.map((c) => ({ ...c, held: onHold.has(c.id) })) } catch { contacts = [] }
  const ways = []
  for (const [appId] of roleEvents(evs)) {
    if (legacyAllowed && !legacyAllowed.has(appId)) continue
    if (pathIds.has(appId)) continue
    const job = careerSentJob(root, appId, { now, events, profiles, tracks })
    if (!job) continue
    const rec = records.get(appId) ?? null
    if (rec?.state === 'closed') continue
    if (rec?.state === 'binned' && !includeBinned) continue
    ways.push(shapeWay(rec, job, { contacts, now, today }))
  }
  ways.sort((a, b) => (a.due || '9999-99-99').localeCompare(b.due || '9999-99-99') || String(a.company ?? '').localeCompare(String(b.company ?? '')) || a.app_id.localeCompare(b.app_id))
  const due = ways
    .filter((w) => w.state === 'open' && w.due && w.due <= today && w.next?.action)
    .map((w) => ({
      app_id: w.app_id, company: w.company, role: w.role,
      action: w.next.action, due: w.due, actor: w.next.owner === true || w.next.actor === 'owner' ? 'owner' : 'agent',
      overdue: Boolean(w.overdue), contact_id: w.plan?.first_contact ?? null,
    }))
  return {
    at: noMs(now),
    ways,
    due,
    counts: {
      open: ways.filter((w) => w.state === 'open').length,
      binned: ways.filter((w) => w.state === 'binned').length,
      overdue: ways.filter((w) => w.state === 'open' && w.overdue).length,
    },
  }
}

/** The plan next step after a contact moves: the step follows the contact's stage, and replies move to Talking. */
export function planNextAfterStage(stage, contact, plan, now) {
  const name = clean(contact?.name) || clean(contact?.role) || 'them'
  const owner = ['email', 'event', 'comment'].includes(plan?.channel)
  if (stage === 'requested') return { action: `Wait for ${name} to accept`, due: contact?.next?.due ?? dayOf(now), actor: 'agent', owner: false }
  if (stage === 'connected') return { action: `Send the first message to ${name}`, due: dayOf(now), actor: 'agent', owner: false }
  if (stage === 'messaged') return { action: clean(contact?.next?.action) || 'Follow up once if no reply', due: contact?.next?.due ?? dayOf(now), actor: 'agent', owner: false }
  if (stage === 'replied') return { action: `Answer ${name}`, due: dayOf(now), actor: owner ? 'owner' : 'agent', owner }
  if (stage === 'led_to') return { action: `Follow the referral from ${name}`, due: dayOf(now), actor: owner ? 'owner' : 'agent', owner }
  if (stage === 'closed') return null
  return plan?.next ?? null
}

/**
 * Plan 034 S4: after a contact's stage moves, move the plan's next step with it, record the change on the way in, and
 * for a reply or referral write Hax's update in For you so the company shows as Talking there too. Returns the ways
 * that moved.
 */
export function syncWayAfterContact(root, contact, { stage, now = new Date(), by = 'agent', dryRun = false } = {}) {
  if (!contact || typeof contact !== 'object' || !contact.id) return []
  if (!['requested', 'connected', 'messaged', 'replied', 'led_to', 'closed'].includes(stage)) return []
  const openWays = readWayIns(root, { now }).ways.filter((w) => w.state === 'open')
  const apps = Array.isArray(contact.apps) ? contact.apps : []
  let matches = apps.length ? openWays.filter((w) => apps.includes(w.app_id)) : []
  if (!matches.length) matches = openWays.filter((w) => norm(w.company) === norm(contact.company))
  const out = []
  for (const way of matches) {
    const rec = openWayIn(root, way.app_id, { now, by, dryRun })
    if (!rec) continue
    if (rec.plan && typeof rec.plan === 'object') {
      rec.plan = { ...rec.plan, next: planNextAfterStage(stage, contact, rec.plan, now) }
    }
    rec.history = [...(Array.isArray(rec.history) ? rec.history : []), { on: dayOf(now), at: noMs(now), by, what: `contact ${stage}`, detail: clean(contact.name) || contact.id }]
    rec.updated_at = noMs(now)
    if (!dryRun) writeRecord(root, rec)
    let update = null
    if (stage === 'replied' || stage === 'led_to') {
      const who = clean(contact.name) || clean(contact.role) || 'your contact'
      const company = clean(way.company) || clean(contact.company) || 'the company'
      const text = stage === 'led_to' ? `Talking to ${who} at ${company} after their referral.` : `Talking to ${who} at ${company} after their reply.`
      update = appendWayUpdate(root, { text, appId: way.app_id, now, dryRun })
    }
    out.push({ app_id: way.app_id, next: rec.plan?.next ?? null, talking: stage === 'replied' || stage === 'led_to', update })
  }
  return out
}

/** Move a contact on one step and carry the way in with it (used by the tools and the app's buttons). */
export function advanceContact(root, id, stage, opts = {}) {
  const out = stageContact(root, id, stage, opts)
  if (opts?.mail?.message_id) {
    try { noteContactMail(root, id, opts.mail.message_id, { now: opts.now ?? new Date(), dryRun: opts.dryRun === true }) } catch { /* the stage stands even if the note cannot be kept */ }
  }
  const contact = showContacts(root, { id }).contacts[0] ?? out.record
  const way_progress = syncWayAfterContact(root, contact, { stage, now: opts.now ?? new Date(), by: opts.by ?? 'agent', dryRun: opts.dryRun === true })
  return { ...out, way_progress }
}

  // 16 Dec, used as the owner: "Answer Alex Morgan" said "The people behind Example Co need you: Answer Alex Morgan." and gave
// no way to answer. A need says who and where in plain words, and an answer owed has Hax draft it.
const WAY_WHERE = { email: 'by email', event: 'at the event', comment: 'on their post', connection_request: 'on LinkedIn', message: 'on LinkedIn' }
function waySay(action, plan, person, company) {
  const name = clean(person?.name) || 'They'
  const where = WAY_WHERE[plan?.channel] ?? ''
  if (/^answer\b/i.test(action)) return `${name} replied${where ? ` ${where}` : ''}. Answer while it is fresh; Hax can draft it.`
  if (/^follow the referral\b/i.test(action)) return `${name} pointed you on at ${company}. Follow it up while it is fresh.`
  if (/^send\b/i.test(action) && plan?.opener) return `${action}. The opener is ready on the job page.`
  return `${action}, for ${company}.`
}
function wayAnswers(action, person, company) {
  const name = clean(person?.name)
  if (!/^answer\b/i.test(action) || !name) return []
  return [{ label: 'Draft my answer', reply: `Draft my answer to ${name} at ${company}.`, primary: true }]
}

/**
 * Plan 034 S4: overdue way-in steps the agent cannot take (email, an event, a post or comment, anything the plan marks
 * as the owner's) become raw For you needs. The agent's own due steps are worked by the agent and stay out of this list.
 */
export function overdueWayNeeds(root, { now = new Date() } = {}) {
  const today = dayOf(now)
  const out = []
  for (const way of readWayIns(root, { now }).ways) {
    if (way.state !== 'open') continue
    const plan = way.plan && typeof way.plan === 'object' ? way.plan : null
    if (!plan) continue
    const next = way.next && typeof way.next === 'object' ? way.next : plan.next && typeof plan.next === 'object' ? plan.next : null
    if (!next || !next.action) continue
    const ownerStep = next.owner === true || next.actor === 'owner' || ['email', 'event', 'comment'].includes(plan.channel)
    if (!ownerStep) continue
    const first = plan.first_contact ? (way.people || []).find((p) => p.id === plan.first_contact) : null
    if (first?.binned) continue
    const due = /^\d{4}-\d{2}-\d{2}$/.test(String(next.due ?? '')) ? next.due : null
    if (!due || due > today) continue
    const company = clean(way.company) || 'Unknown employer'
    const work = way.role ? `${company}, ${way.role}` : company
    out.push({
      // 033 owner day: the step is part of the id, so putting away "Send the email" does not hide "Answer them".
      id: `wayin:${way.app_id}:${String(next.action).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)}`,
      kind: 'errand',
      title: next.action,
      work,
      app_id: way.app_id,
      say: waySay(next.action, plan, first, company),
      // The plan's reason reads as context about the person, not as a labelled field.
      more: clean(plan.why) || null,
      meanwhile: null,
      due: `${due}T23:59:00Z`,
      when: null,
      answers: wayAnswers(next.action, first, company),
      reply_hint: null,
      go: { place: 'job', app_id: way.app_id },
    })
  }
  return out
}

/** One way in by app id, or null. */
export function showWayIn(root, appId, { now = new Date() } = {}) {
  return readWayIns(root, { now }).ways.find((w) => w.app_id === appId) ?? null
}

/** The first message a track agent gets when a job sent opens a way in. */
export function wayInBrief(way, permissions = null) {
  const name = way?.track?.name ? `${way.track.name} agent` : 'Hax'
  const who = way?.company ? `${way.role ?? 'the role'} at ${way.company}` : (way?.role ?? 'the job')
  const rows = Array.isArray(permissions?.rows) ? permissions.rows.map((r) => `${r.label}: ${r.locked ? (r.options?.[0]?.label || 'the locked rule') : r.value === 'ask' ? 'Ask first' : r.value === 'always' ? 'Always' : r.value === 'never' ? 'Never' : r.value}`) : []
  const permLine = rows.length
    ? `The person's permissions right now: ${rows.join('; ')}. Follow them: Ask first means ask the person; Never means do not do it; locked rows never move.`
    : 'The person\'s permissions are in campaign/permissions.json; follow them: Ask first means ask the person, Never means do not do it, and locked rows never move.'
  return [
    `You are the ${name}. A job is packed or sent and the people behind it are now work on your track: ${who} (${way?.app_id ?? 'the job'}).`,
    `Read the way in with: hj way show ${way?.app_id ?? '<app_id>'} --json.`,
    `Find two or three people who matter for the job, hiring manager first, then the in-house recruiter, then someone on the team. Run hj contact route ${way?.app_id ?? '<app_id>'} for the route and follow the site-linkedin-people skill; use public sources too such as posts, talks, engineering blogs and events.`,
    'Read each person\'s public page in human mode only, at a person\'s pace; stop at any CAPTCHA, security check or warning and tell the owner; never touch a real site in a test run.',
    'Read what each has posted or built so the opener can be about their work.',
    `Record each person with hj contact add (their name, role, company, kind, found-via, why this person, where read, and --app ${way?.app_id ?? '<app_id>'}), then record what they posted or built with hj contact research <contact_id> --what "..." --url <where read>.`,
    'Record how to reach each person with hj contact reach <contact_id>: their public work email with --email and --email-source <the page it was found on> (add --email-guessed when it is derived from a pattern, never presented as found), their socials (--linkedin, --github, --x, --site) and --best linkedin_request|linkedin_message|email|event with --why.',
    `Decide the way in and map it with hj way plan ${way?.app_id ?? '<app_id>'} --first <contact_id> --channel connection_request|message|email|event --opener-file <file> --why "<reason>" --due YYYY-MM-DD --model <id>: who goes first, by which channel, the opener drafted for this person from the model and what you read, and the next step with its due day. The lint refuses a generic opener or one that says how you found them.`,
    'Where the person\'s rules and the Send connection notes permission row allow it, send LinkedIn connection requests and messages yourself within the caps in campaign/network/network.json, typing in human mode and recording each step with hj contact stage; one follow-up at most, then close. Otherwise prepare them and wait for the owner\'s yes. Posts, comments, email and Easy Apply wait for the owner\'s yes.',
    'List your steps with todo_write and keep them current as you work.',
    permLine,
  ].join('\n')
}
