// Plan 034: the way in. Every sent career job opens one: a record under campaign/network/way-in/ holds the plan,
// the opener and the next step; people and their research stay in campaign/network/people/. A sent job that is
// hands-on, operator, gig, scam, rule 29 or in the bin gets no way in. Reads derive a way in from the timeline even
// before a record exists, so a job sent by any route shows its work.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { readTimeline, effective, heldIds } from './timeline.mjs'
import { loadProfiles, profileOf, route } from './profile.mjs'
import { readTracks } from './tracks.mjs'
import { showContacts } from './contact.mjs'
import { withLock } from './lock.mjs'

export const WAYIN_SCHEMA = 'hax.wayin/1'
export const WAYIN_DIR = 'campaign/network/way-in'
export const WAYIN_CHANNELS = Object.freeze(['connection_request', 'message', 'email', 'event', 'comment'])

const DAY = 864e5
const dayOf = (d) => d.toISOString().slice(0, 10)
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanOrNull = (v) => clean(v) || null
const norm = (v) => String(v ?? '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
const tokens = (v) => norm(v).split(' ').filter((w) => w.length >= 3 && !GENERIC_WORDS.has(w))

const GENERIC_WORDS = new Set(['the', 'and', 'for', 'with', 'job', 'role', 'work', 'senior', 'junior', 'associate', 'lead', 'head', 'manager', 'engineer', 'engineering', 'analyst', 'specialist', 'officer', 'assistant', 'operations', 'operation', 'coordination', 'data', 'support', 'software', 'product', 'team', 'based', 'london', 'remote', 'hybrid', 'uk'])

// Rule 29 (person rules, 2026-12-11): AI data collection, annotation and training roles are not career roles.
const RULE29_TITLE = /\b(?:ai\s+data\s+collector|data\s+collector|data\s+annotat(?:or|ion)|annotation\s+specialist|data\s+label(?:l?er|ing)|ai\s+trainer|robot\s+operator|teleoperator)\b/i
const RULE29_EMPLOYER = /\b(?:outlier|scale\s+ai|dataannotation(?:\.tech)?|micro1|mercor|alignerr|remotasks|toloka|appen|telus\s+international(?:\s+ai)?|clickworker|lilt)\b/i

export function rule29Role({ role = '', company = '' } = {}) {
  return RULE29_TITLE.test(String(role ?? '')) || RULE29_EMPLOYER.test(String(company ?? ''))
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
 * Whether a submitted role is a sent career job: not a hands-on stopgap, operator work, a gig or scam, a role rule
 * 29 rules out, and not in the bin. Returns the facts of the job, or null.
 */
export function careerSentJob(root, appId, { now = new Date(), events = null, profiles = undefined, tracks = undefined } = {}) {
  const evs = events ?? readTimeline(paths(root).timeline).events
  const onHold = heldIds(evs, now)
  if (onHold.has(appId)) return null
  const list = roleEvents(evs).get(appId) ?? []
  const lines = linesOf(list)
  if (!lines.submitted) return null
  const title = cleanOrNull(lines.scored?.role ?? lines.staged?.role ?? lines.submitted?.role) ?? titleFromAppId(appId)
  const company = cleanOrNull(lines.scored?.company ?? lines.staged?.company ?? lines.submitted?.company)
  if (rule29Role({ role: title, company: company ?? '' })) return null
  const cls = cleanOrNull(lines.scored?.class)
  if (cls && ['hands-on', 'operator', 'gig', 'scam'].includes(cls)) return null
  let loadedProfiles = profiles === undefined ? null : profiles
  if (loadedProfiles === null && profiles === undefined) { try { loadedProfiles = loadProfiles(root) } catch { loadedProfiles = null } }
  const lineProfile = lines.scored?.profile ?? lines.staged?.profile ?? null
  const lineTrack = lines.scored?.track ?? lines.staged?.track ?? null
  if (loadedProfiles) {
    if (routeKind(loadedProfiles, title) === 'out') return null
    if (profileKind(loadedProfiles, { profile: lineProfile, track: lineTrack, role: title }) === 'hands_on') return null
    if (routeKind(loadedProfiles, title) === 'hands_on') return null
  }
  let profile = lineProfile
  if (!profile && loadedProfiles) {
    try { profile = profileOf(loadedProfiles, { profile: null, track: lineTrack, role: title }).profile ?? null } catch { profile = null }
  }
  const activeTracks = tracks === undefined ? readTracks(root, { now }).tracks : (tracks ?? [])
  const track = trackForRole(activeTracks, { track: lineTrack, profile, role: title, profiles: loadedProfiles })
  return {
    app_id: appId,
    company,
    role: title,
    profile,
    class: cls,
    track,
    agent: track?.agent ?? 'hax',
    submitted_at: lines.submitted.submitted_at ?? lines.submitted.ts,
    submitted_on: submittedOn(lines.submitted),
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
export function trackForRole(tracks = [], { track = null, profile = null, role = '', profiles = null } = {}) {
  const active = (tracks ?? []).filter((t) => t && t.id && t.removed !== true && t.state !== 'removed')
  if (!active.length) return null
  const wantedId = clean(track).replace(/^track\//, '')
  if (wantedId) {
    const hit = active.find((t) => t.id === wantedId)
    if (hit) return { id: hit.id, name: clean(hit.name) || hit.id, agent: clean(hit.agent) || `hax-track-${hit.id}` }
  }
  const roleNorm = norm(role)
  const profileName = profileNameOf(profiles, profile)
  const profileNorm = norm(profileName)
  const roleTokens = new Set(tokens(`${role} ${profileName}`))
  let best = null
  for (const t of active) {
    let score = 0
    if (profile && clean(t.profile) === clean(profile)) score += 200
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
  const openedOn = job.submitted_on ?? dayOf(now)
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

function shapeWay(rec, job, { contacts, now, today }) {
  const base = normaliseRecord(rec, job, { now })
  const plan = base.plan && typeof base.plan === 'object' ? base.plan : null
  const next = plan?.next && typeof plan.next === 'object' ? plan.next : defaultNext(base.opened_on, now)
  const due = /^\d{4}-\d{2}-\d{2}$/.test(String(next?.due ?? '')) ? next.due : null
  const people = contacts
    .filter((c) => !c.held && (Array.isArray(c.apps) ? c.apps.includes(base.app_id) : false))
    .map((c) => ({
      id: c.id,
      name: c.name ?? null,
      role: c.role ?? null,
      kind: c.kind ?? 'other',
      stage: c.stage ?? 'found',
      research: (Array.isArray(c.research) ? c.research : []).map((r) => ({ on: clean(r?.on) || null, url: clean(r?.url) || null, what: clean(r?.what) })).filter((r) => r.what),
    }))
  const personIds = people.map((p) => p.id)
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
    next: plan?.next ? { ...plan.next, ...(due ? { due } : {}) } : next,
    due,
    overdue: Boolean(due && today && due < today),
    people,
    person_ids: personIds,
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
  let contacts = []
  try { contacts = showContacts(root).contacts.map((c) => ({ ...c, held: onHold.has(c.id) })) } catch { contacts = [] }
  const ways = []
  for (const [appId] of roleEvents(evs)) {
    const job = careerSentJob(root, appId, { now, events, profiles, tracks })
    if (!job) continue
    const rec = records.get(appId) ?? null
    if (rec?.state === 'closed') continue
    if (rec?.state === 'binned' && !includeBinned) continue
    ways.push(shapeWay(rec, job, { contacts, now, today }))
  }
  ways.sort((a, b) => (a.due || '9999-99-99').localeCompare(b.due || '9999-99-99') || String(a.company ?? '').localeCompare(String(b.company ?? '')) || a.app_id.localeCompare(b.app_id))
  return {
    at: noMs(now),
    ways,
    counts: {
      open: ways.filter((w) => w.state === 'open').length,
      binned: ways.filter((w) => w.state === 'binned').length,
      overdue: ways.filter((w) => w.state === 'open' && w.overdue).length,
    },
  }
}

/** One way in by app id, or null. */
export function showWayIn(root, appId, { now = new Date() } = {}) {
  return readWayIns(root, { now }).ways.find((w) => w.app_id === appId) ?? null
}

/** The first message a track agent gets when a job sent opens a way in. */
export function wayInBrief(way, permissions = null) {
  const name = way?.track?.name ? `${way.track.name} agent` : 'Hax'
  const who = way?.company ? `${way.role ?? 'the role'} at ${way.company}` : (way?.role ?? 'the job')
  const rows = Array.isArray(permissions?.rows) ? permissions.rows.map((r) => `${r.label}: ${r.locked ? 'Only when I name it' : r.value === 'ask' ? 'Ask first' : r.value === 'always' ? 'Always' : r.value === 'never' ? 'Never' : r.value}`) : []
  const permLine = rows.length
    ? `The person's permissions right now: ${rows.join('; ')}. Follow them: Ask first means ask the person; Never and Only when I name it mean do not do it.`
    : 'The person\'s permissions are in campaign/permissions.json; follow them: Ask first means ask the person, Never and Only when I name it mean do not do it.'
  return [
    `You are the ${name}. A job was sent and its way in is now work on your track: ${who} (${way?.app_id ?? 'the job'}).`,
    `Read the way in with: hj way show ${way?.app_id ?? '<app_id>'} --json.`,
    `Find two or three people who matter for the job, hiring manager first, then the in-house recruiter, then someone on the team. Run hj contact route ${way?.app_id ?? '<app_id>'} for the route and follow the site-linkedin-people skill; use public sources too such as posts, talks, engineering blogs and events.`,
    'Read each person\'s public page in human mode only, at a person\'s pace; stop at any CAPTCHA, security check or warning and tell the owner; never touch a real site in a test run.',
    'Read what each has posted or built so the opener can be about their work.',
    `Record each person with hj contact add (their name, role, company, kind, found-via, why this person, where read, and --app ${way?.app_id ?? '<app_id>'}), then record what they posted or built with hj contact research <contact_id> --what "..." --url <where read>.`,
    'Say in one short note who goes first and why. Do not send, submit, message, post or apply in this turn: the plan and its linted opener come next.',
    'Keep to one short turn and list your steps with todo_write.',
    permLine,
  ].join('\n')
}
