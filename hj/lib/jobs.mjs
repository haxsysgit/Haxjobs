// Plan 032 S4: Jobs and A job. Two reads over the timeline, the watch inbox and the role's own files:
//
//   readJobs(root, { tab, now })    the watch strip, the seven stage tabs and counts, and one tab's rows
//   jobDetail(root, appId, { now }) everything A job shows: the row, the four facts, the assess chain, story,
//                                   applying, after and people. Read-only and tolerant of missing files.
//
// Stages are derived from the timeline (and the role's draft/pack files), never stored. An inbox role with no timeline
// line is found in the watch inbox JSON, with a deterministic derived app_id (inboxAppId), and matched to the timeline
// by app_id or URL so a scored role is never shown twice. No score or verdict goes in UI copy; the row still carries
// both fields for the builder. All wording is hj's (British English, no em dashes).
import { mailForJob } from './mail/places.mjs'
import { readJobStates } from './jobstate.mjs'
import { readOfferAnswers } from './offers.mjs'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { display, paths } from './root.mjs'
import { effective, heldIds, readTimeline, savedLines, linksOf, sendClockDay, carriedOn, JOB_EVENTS, jobFamilies, joinFamilies } from './timeline.mjs'
import { loadProfiles, profileOf } from './profile.mjs'
import { inboxIndex, foundViaOf } from './report.mjs'
import { inboxDayList, readWatchInbox, urlKey } from './watchinbox.mjs'
import { contestedGates, contestedChecks, gateLabel } from './assess/contest.mjs'
import { readChain } from './assess/records.mjs'
import { findSite } from './sites.mjs'
import { findsByUrl, readStrategyRecords } from './strategy.mjs'
import { boardUse } from './boarduse.mjs'
import { peopleWork } from './peoplework.mjs'
import { zoneFor, currencyFor, moneyIn } from './place.mjs'
import { readUserSettings } from './user-settings.mjs'

export const TAB_IDS = Object.freeze(['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])
const TAB_LABEL = Object.freeze({ new: 'New', worth: 'Worth it', ready: 'Getting ready', sent: 'Sent', back: 'Heard back', later: 'Later', aside: 'Put aside' })
const TAB_ABOUT = Object.freeze({
  new: 'New since you last looked, not yet checked.',
  worth: 'Checked and worth applying.',
  ready: 'Being drafted and packed, or packed and waiting on you.',
  sent: 'Sent and waiting for a reply.',
  back: 'Replies, tasks and interviews.',
  later: 'Kept to come back to.',
  aside: 'Not for you, each with why.',
})
const STAGE_ORDER = Object.freeze(['found', 'checked', 'drafted', 'packed', 'sent', 'heard_back', 'interview', 'offer', 'started'])
const STAGE_LABEL = Object.freeze({
  found: 'Found', checked: 'Checked', drafted: 'Drafted', packed: 'Packed', sent: 'Sent',
  heard_back: 'Heard back', interview: 'Interview', offer: 'Offer', started: 'Started',
})
const STAGE_N = Object.freeze(Object.fromEntries(STAGE_ORDER.map((s, i) => [s, i + 1])))

// The found.via enum in 032-contracts.md section 3, with the person's words.
export const FOUND_VIA_LABELS = Object.freeze({
  board: 'Job board',
  agency: 'Agency',
  traverse: "Employer's own site",
  sweep: 'Board sweep',
  feed: 'Watch feed',
  owner: 'From you',
  mail: 'Email',
  unknown: 'Not recorded',
})
const VIA_PHRASE = Object.freeze({
  owner: 'from you', board: 'from a job board', agency: 'from an agency',
  traverse: "from the employer's own site", sweep: 'from the board sweep', feed: 'from the watch',
  mail: 'from your email', unknown: 'source not recorded',
})
const VIA_STORY = Object.freeze({
  owner: 'Found by you', board: 'Found on a job board', agency: 'Found through an agency',
  traverse: "Found on the employer's site", sweep: 'Found by the board sweep', feed: 'Found by the watch',
  mail: 'Found in your email', unknown: 'Found',
})
const ATS = new Set(['ashby', 'greenhouse', 'lever', 'workable', 'pinpoint', 'recruitee', 'smartrecruiters', 'bamboohr', 'teamtailor', 'workday', 'eploy', 'personio', 'breezy', 'rippling', 'hibob', 'jazzhr'])

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const HOUR = 3600e3
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
const normalise = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const slugPart = (v) => String(v ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const oneLine = (s, max = 180) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim()
  if (t.length <= max) return t
  const cut = t.slice(0, max - 1)
  return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[,;:]$/, '')}...`
}

function readJson(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null }
}
function readText(file) {
  try { return readFileSync(file, 'utf8') } catch { return null }
}
const appFolder = (root, appId) => join(paths(root).applications, appId)
const assessFile = (root, appId, name) => join(appFolder(root, appId), 'assess', name)
const assessData = (root, appId, name) => readJson(assessFile(root, appId, name))?.data ?? null
const relApp = (appId, file) => `campaign/applications/${appId}/${file}`

function validDay(v) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null
  const [y, m, d] = v.split('-').map(Number)
  if (y < 100 || m < 1 || m > 12 || d < 1 || d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null
  return v
}
function onOf(value) {
  if (typeof value !== 'string' || !value) return null
  if (validDay(value.slice(0, 10))) return value.slice(0, 10)
  return null
}
function dayWord(on) {
  const d = validDay(on)
  if (!d) return null
  return `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`
}
function longDay(on) {
  const d = validDay(on)
  if (!d) return null
  return `${Number(d.slice(8, 10))} ${MONTHS_LONG[Number(d.slice(5, 7)) - 1]}`
}
function normCloses(value) {
  if (value === null || value === undefined) return null
  let v = value
  if (typeof v === 'object') v = v.date ?? v.value ?? v.quote ?? null
  if (typeof v !== 'string' || !v.trim()) return null
  const s = v.trim()
  if (validDay(s)) return `${s}T23:59:00Z`
  const m = /^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s)
  if (!m || !validDay(m[1])) return null
  if (m[2] === undefined) return `${m[1]}T23:59:00Z`
  return `${m[1]}T${m[2]}:${m[3]}:${m[4] ?? '00'}Z`
}

/** The deterministic app_id for a role found in the watch inbox: day-company-role, lower case and hyphenated. */
export function inboxAppId(day, company, role) {
  if (!validDay(day)) throw new Error(`hj jobs: "${day}" is not a day like 2026-12-14`)
  const slug = [slugPart(company), slugPart(role)].filter(Boolean).join('-') || 'role'
  return `${day}-${slug}`
}

function viaFromRaw(raw) {
  const s = text(raw)
  if (!s) return null
  const lower = s.toLowerCase()
  if (lower === 'owner' || lower === 'relative' || lower === 'outreach') return 'owner'
  const prefix = lower.split(':')[0]
  if (['feed', 'sweep', 'traverse', 'board', 'agency', 'mail'].includes(prefix)) return prefix
  if (prefix === 'notice') return 'board'
  if (ATS.has(prefix)) return 'feed'
  return null
}

// ---- the watch inbox roles (all days, de-duplicated; matched to the timeline by URL or derived app_id) ----

function loadInboxRoles(root) {
  const out = []
  const seenUrl = new Set(), seenKey = new Set()
  for (const day of inboxDayList(root)) {
    const rec = readWatchInbox(root, { day })
    if (!rec) continue
    for (const r of rec.roles ?? []) {
      if (!r || (!r.company && !r.role && !r.url)) continue
      const key = urlKey(r.url)
      const id = text(r.app_id) ?? inboxAppId(day, r.company ?? '', r.role ?? '')
      if (key && seenUrl.has(key)) continue
      if (seenKey.has(id)) continue
      if (key) seenUrl.add(key)
      seenKey.add(id)
      out.push({ ...r, day, app_id: id, derived_id: inboxAppId(day, r.company ?? '', r.role ?? ''), from_inbox: true })
    }
  }
  return out
}

/** One inbox role by its derived (or given) app_id, or null. Used by ops for roles not yet in the timeline. */
export function findInboxRole(root, appId) {
  try { return loadInboxRoles(root).find((r) => r.app_id === appId || r.derived_id === appId) ?? null } catch { return null }
}

/**
 * A role for an operation that names an app_id not yet in the timeline (check_role, and a contest on a stopped role
 * whose chain is only in its folder): the inbox role when there is one, else the application folder's own facts and
 * posting. Null when neither exists.
 */
export function syntheticRole(root, appId, { now = new Date() } = {}) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) return null
  const inbox = findInboxRole(root, appId)
  if (inbox) {
    return {
      app_id: inbox.app_id, company: inbox.company ?? null, role: inbox.role ?? null, url: inbox.url ?? null,
      first_seen_at: inbox.day, place: inbox.place ?? null, pay: inbox.pay ?? null, source: inbox.source ?? null, synthetic: true,
    }
  }
  const dir = appFolder(root, appId)
  if (!existsSync(dir)) return null
  const facts = assessData(root, appId, 'facts.json')
  const fit = readJson(join(dir, 'fit.json'))
  const posting = readText(join(dir, 'posting.md')) ?? ''
  const url = /^Source:\s*(\S+)/m.exec(posting)?.[1] ?? null
  const fallback = cap(appId.slice(11).replace(/-/g, ' '))
  return {
    app_id: appId,
    company: facts?.employer?.name ?? fit?.company ?? null,
    role: facts?.title ?? fit?.role ?? null,
    url,
    first_seen_at: validDay(appId.slice(0, 10)) ?? now.toISOString().slice(0, 10),
    place: facts?.location?.city ?? facts?.place?.city ?? facts?.workplace?.city ?? null,
    pay: null,
    source: null,
    fallback,
    synthetic: true,
  }
}

// ---- facts and timeline helpers ----

function workplaceOf(facts) {
  const w = facts?.workplace
  if (!w) return null
  const map = { office: 'on-site', public: 'on-site', industrial: 'on-site', 'on-site': 'on-site', hybrid: 'hybrid', remote: 'remote' }
  if (typeof w.kind === 'string' && map[w.kind]) return map[w.kind]
  if (typeof w.value === 'string' && map[w.value]) return map[w.value]
  return null
}
function placeOfFacts(facts) {
  const city = text(facts?.location?.city) ?? text(facts?.place?.city) ?? text(facts?.workplace?.city) ?? null
  if (city) return city
  const quote = text(facts?.place?.quote) ?? text(facts?.location?.quote) ?? text(facts?.workplace?.quote)
  if (quote) {
    const cleaned = quote.replace(/^(?:location|place|workplace)\s*[:=-]\s*/i, '').replace(/\s+/g, ' ').trim()
    if (cleaned && cleaned.length <= 80) return cleaned
  }
  if (workplaceOf(facts) === 'remote') return 'Remote'
  return null
}
function money(n, currency = null) {
  const v = Number(n)
  if (!Number.isFinite(v)) return null
  return moneyIn(v, currency)
}
function payOfFacts(facts, currency = null) {
  const p = facts?.pay
  if (!p) return null
  if (p.min !== null && p.min !== undefined || p.max !== null && p.max !== undefined) {
    const lo = p.min ?? p.max, hi = p.max ?? p.min
    const a = money(lo, currency), b = money(hi, currency)
    if (a && b) {
      const unit = p.unit === 'year' ? ' a year' : p.unit === 'hour' ? ' an hour' : p.unit === 'day' ? ' a day' : p.unit === 'week' ? ' a week' : ''
      return `${a === b ? a : `${a} to ${b}`}${unit}`
    }
  }
  if (typeof p.quote === 'string' && p.quote.trim()) return oneLine(p.quote.replace(/^(?:pay|salary)\s*[:=-]\s*/i, ''), 120)
  return null
}

const SYSTEM_EVENT_KEYS = new Set(['ts', 'event', 'app_id', 'campaign_id', 'model_revision', 'by', 'model', 'contact_id'])
const REPLY_LABEL = Object.freeze({
  acknowledged: 'Acknowledged', task: 'Task', intro_call: 'Intro call', screen: 'Intro call', interview: 'Interview',
  offer: 'Offer', rejection: 'Rejection', no_response: 'No reply', reply: 'Reply',
})
const OUTCOME_LABEL = Object.freeze({ offer: 'Offer', accepted: 'You took this job', declined: 'You turned it down', rejection: 'Rejected', withdrawn: 'You moved on', ghosted: 'No reply' })
const INTERVIEW_STAGE = Object.freeze({ intro_call: 'intro call', technical: 'technical', hiring_manager: 'hiring manager', final: 'final', other: '' })
const REPLY_STORY = Object.freeze({
  acknowledged: 'Acknowledged', task: 'They sent a task', intro_call: 'Invited to an intro call', screen: 'Invited to an intro call',
  interview: 'Invited to an interview', offer: 'Offer received', rejection: 'They said no', no_response: 'No reply', reply: 'They replied',
})
const INTERVIEW_LABEL = Object.freeze({ intro_call: 'Intro call', technical: 'Technical interview', hiring_manager: 'Hiring manager interview', final: 'Final interview', other: 'Interview' })

function replyLabel(kind) { return REPLY_LABEL[kind] ?? cap(String(kind ?? 'Reply')) }
function verdictWords(verdict) {
  return verdict === 'APPLY' ? 'worth applying' : verdict === 'MAYBE' ? 'worth a look' : verdict === 'SKIP' ? 'not for you' : null
}
function dateFromEvent(e) {
  return onOf(e?.ts) ?? onOf(e?.date) ?? onOf(e?.received_at) ?? onOf(e?.submitted_at) ?? onOf(e?.submitted_time) ?? null
}
function whenClock(value) {
  if (!value) return null
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString().slice(11, 16)
}

/** The stage, ended state and tab of one role from its own events and files. */
function stageOf(role, { root, now, onHold, saves, today }) {
  const evs = role.events
  const lastOf = (event) => evs.filter((e) => e.event === event).at(-1) ?? null
  const scoreLine = lastOf('role/scored')
  const submitted = lastOf('application/submitted')
  const staged = lastOf('application/staged')
  const outcome = lastOf('outcome/recorded')
  const interviewEv = lastOf('interview/scheduled')
  const draft = readJson(join(appFolder(root, role.app_id), 'draft', 'commit.json'))
  const draftCommit = draft && typeof draft === 'object' ? draft : null
  const responses = evs.filter((e) => e.event === 'response/received')
  const replies = responses.filter((e) => !['acknowledged', 'no_response', 'rejection'].includes(e.kind))
  const rejections = responses.filter((e) => e.kind === 'rejection')
  // What was heard last decides, as in roleStates: a later offer (or interview) opens a role that an earlier outcome
  // or rejection had closed: a later offer reopens a job the earlier outcome closed.
  const heard = evs.filter((e) => (e.event === 'response/received' && !['acknowledged', 'no_response'].includes(e.kind))
    || e.event === 'interview/scheduled' || e.event === 'outcome/recorded')
  const lastHeard = heard.at(-1) ?? null
  let chainOk = false
  if (!scoreLine) {
    try { chainOk = readChain(root, role.app_id)?.steps?.find((s) => s.step === 'commit')?.state === 'ok' } catch { chainOk = false }
  }
  const offer = ['offer', 'accepted', 'declined'].includes(outcome?.outcome) || replies.some((e) => e.kind === 'offer')
  const started = offer && Boolean(outcome?.started_at || outcome?.start_date || evs.some((e) => ['started', 'application/started', 'offer/started'].includes(e.event)))

  let stage = 'found'
  if (started) stage = 'started'
  else if (offer) stage = 'offer'
  else if (interviewEv) stage = 'interview'
  else if (replies.length) stage = 'heard_back'
  else if (submitted) stage = 'sent'
  else if (staged) stage = 'packed'
  else if (draftCommit) stage = 'drafted'
  else if (scoreLine || chainOk) stage = 'checked'

  // Ended: a hold, a rejection, or an outcome that is not an offer. A hold answered since does not hold.
  let ended = null
  const hold = onHold.has(role.app_id) ? lastOf('hold/set') : null
  if (hold) {
    const notForMe = /^not this one|^never this kind|not for me/i.test(String(hold.reason ?? ''))
    ended = { kind: notForMe ? 'not_for_me' : 'held', label: notForMe ? 'Not for you' : 'Put aside', on: dateFromEvent(hold), reason: hold.reason ?? null }
  } else if (lastHeard?.event === 'outcome/recorded' && lastHeard.outcome !== 'offer') {
    const kind = lastHeard.outcome === 'rejection' ? 'rejected' : 'closed'
    ended = { kind, label: OUTCOME_LABEL[lastHeard.outcome] ?? 'Closed', on: dateFromEvent(lastHeard), reason: lastHeard.reason ?? null }
  } else if (lastHeard?.event === 'response/received' && lastHeard.kind === 'rejection') {
    ended = { kind: 'rejected', label: 'Rejected', on: dateFromEvent(lastHeard), reason: lastHeard.reason ?? null }
  }

  const save = saves.get(role.app_id) ?? null
  let tab = 'aside'
  const ownerOverride = Boolean(scoreLine && (scoreLine.override === true || scoreLine.by === 'owner'))
  const checkedOn = dateFromEvent(scoreLine ?? {})
  const checkedToday = Boolean(scoreLine) && checkedOn === today && !ownerOverride
  if (ended) tab = 'aside'
  else if (['heard_back', 'interview', 'offer', 'started'].includes(stage)) tab = 'back'
  else if (stage === 'sent') tab = 'sent'
  else if (stage === 'drafted' || stage === 'packed') tab = 'ready'
  else if (save) tab = 'later'
  else if (stage === 'checked') {
    const verdict = scoreLine?.verdict ?? null
    if (verdict === 'SKIP') {
      tab = 'aside'
      ended = { kind: 'not_for_me', label: 'Not for you', on: dateFromEvent(scoreLine), reason: scoreLine.reason ?? null }
    } else tab = checkedToday ? 'new' : 'worth'
  } else if (stage === 'found') tab = 'new'
  else tab = 'aside'

  return {
    stage, tab, ended, scoreLine, submitted, staged, draftCommit, outcome, interviewEv, draft,
    replies, responses, rejections, offer, started, save, hold, checkedOn, ownerOverride, checkedToday, today,
  }
}

function profileFor(profiles, { profile = null, track = null, role = '', title = '' } = {}) {
  if (!profiles) return { id: profile ?? null, name: null }
  try {
    const p = profileOf(profiles, { profile, track, role })
    const id = p.profile ?? (profile && profiles.profiles.some((x) => x.id === profile) ? profile : null)
    const hit = id ? profiles.profiles.find((x) => x.id === id) : null
    return { id: id ?? null, name: hit?.name ?? (id ? cap(String(id).replace(/-/g, ' ')) : null) }
  } catch {
    const hit = profile ? profiles.profiles.find((x) => x.id === profile) : null
    return { id: profile ?? null, name: hit?.name ?? null }
  }
}

function foundOf({ rawVia, inboxSource, scoreLine, firstSeenAt, url, inboxByUrl, markdownIndex }) {
  let raw = text(rawVia)
  if (!raw) {
    const hit = inboxByUrl.get(urlKey(url)) ?? null
    if (hit) raw = text(hit.source)
  }
  if (!raw && markdownIndex && url) {
    const hit = markdownIndex.get(url)
    if (hit && typeof hit === 'object' && hit.found_via) raw = hit.found_via
    else if (typeof hit === 'string') {
      const inferred = foundViaOf({ url }, markdownIndex)
      if (inferred && inferred !== 'not recorded') raw = inferred
    } else if (hit && typeof hit === 'object' && hit.file) {
      const inferred = foundViaOf({ url }, markdownIndex)
      if (inferred && inferred !== 'not recorded') raw = inferred
    }
  }
  const via = viaFromRaw(raw) ?? 'unknown'
  const on = onOf(scoreLine?.first_seen_at) ?? validDay(firstSeenAt) ?? null
  return {
    on,
    when: dayWord(on),
    via,
    via_label: FOUND_VIA_LABELS[via],
    source: via === 'owner' || via === 'unknown' ? null : raw,
  }
}

const MONTH_NUMBER = Object.fromEntries(MONTHS_SHORT.map((m, i) => [m.toLowerCase(), i + 1]))
function closesFromPosting(root, appId, now) {
  const posting = readText(join(appFolder(root, appId), 'posting.md'))
  if (!posting) return null
  const month = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*'
  const cue = '(?:closing date|closes(?: on)?|closing|deadline|apply by|applications? close)'
  let m = new RegExp(`${cue}\\s*(?:is|:|-)?\\s*(\\d{1,2})\\s+${month}\\s*(\\d{4})?`, 'i').exec(posting)
  if (m) {
    const d = Number(m[1]), mo = MONTH_NUMBER[m[2].toLowerCase()], y = m[3] ? Number(m[3]) : now.getUTCFullYear()
    if (d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  m = new RegExp(`${cue}\\s*(?:is|:|-)?\\s*(\\d{4}-\\d{2}-\\d{2})`, 'i').exec(posting)
  if (m && validDay(m[1])) return m[1]
  m = new RegExp(`${cue}\\s*(?:is|:|-)?\\s*(\\d{1,2})/(\\d{1,2})/(\\d{2,4})`, 'i').exec(posting)
  if (m) {
    const d = Number(m[1]), mo = Number(m[2]), y = Number(m[3].length === 2 ? `20${m[3]}` : m[3])
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= new Date(Date.UTC(y, mo, 0)).getUTCDate()) return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }
  return null
}

function closesOf(root, appId, events, facts, now) {
  const scoreDeadline = events.filter((e) => e.event === 'role/scored' && e.deadline).at(-1)?.deadline ?? null
  const raw = scoreDeadline ?? facts?.closes ?? facts?.closing ?? facts?.deadline ?? closesFromPosting(root, appId, now) ?? null
  return normCloses(raw)
}
function closesWhen(closes, now) {
  if (!closes) return null
  const on = closes.slice(0, 10)
  const ms = Date.parse(closes)
  if (Number.isFinite(ms) && ms < now.getTime()) return `Closed ${dayWord(on)}`
  return `Closes ${dayWord(on)}`
}

function titleFromPosting(root, appId) {
  const posting = readText(join(appFolder(root, appId), 'posting.md')) ?? ''
  return /^Title:\s*(.+)$/m.exec(posting)?.[1]?.trim() ?? null
}
function sourceUrlFromPosting(root, appId) {
  const posting = readText(join(appFolder(root, appId), 'posting.md')) ?? ''
  return /^Source:\s*(\S+)/m.exec(posting)?.[1] ?? null
}

/** One timeline role's public row and the internal facts the detail needs. */
function buildTimelineRole(root, appId, evs, ctx, stateEvs = evs) {
  const { now, profiles, inboxByUrl, markdownIndex, onHold, saves, today } = ctx
  const facts = assessData(root, appId, 'facts.json')
  const gates = assessData(root, appId, 'gates.json')
  const legit = assessData(root, appId, 'legitimacy.json')
  const firstWith = (key) => evs.find((e) => e[key])?.[key] ?? null
  const scoreLineAll = evs.filter((e) => e.event === 'role/scored').at(-1) ?? null
  const score = scoreLineAll
  const company = score?.company ?? firstWith('company') ?? cap(appId.slice(11).replace(/-/g, ' '))
  const roleTitle = score?.role ?? firstWith('role') ?? titleFromPosting(root, appId) ?? null
  const url = score?.url ?? firstWith('url') ?? sourceUrlFromPosting(root, appId) ?? null
  const firstSeenAt = onOf(score?.first_seen_at) ?? onOf(firstWith('first_seen_at')) ?? validDay(appId.slice(0, 10)) ?? null
  const inboxHit = inboxByUrl.get(urlKey(url)) ?? null
  const found = foundOf({ rawVia: score?.found_via ?? null, inboxSource: inboxHit?.source ?? null, scoreLine: score, firstSeenAt: inboxHit?.day ?? firstSeenAt, url, inboxByUrl, markdownIndex })
  // One hiring is one job: the state is read from this application and every earlier one it carries on, while the
  // role's own files and checks stay its own.
  const st = stageOf({ app_id: appId, events: stateEvs }, { root, now, onHold, saves, today })
  const prof = profileFor(profiles, { profile: score?.profile ?? null, track: score?.track ?? null, role: roleTitle ?? '', title: roleTitle ?? '' })
  const place = text(score?.city) ?? placeOfFacts(facts) ?? null
  const pay = payOfFacts(facts, currencyFor(root))
  const closes = closesOf(root, appId, evs, facts, now)
  const flags = flagsOf({ root, app_id: appId, evs: stateEvs, scoreLine: st.scoreLine, stage: st.stage, ended: st.ended, closes, facts, gates, legit, onHold, saves, now, inboxNote: inboxHit?.note ?? null })
  const base = {
    app_id: appId, company, role: roleTitle, url, first_seen_at: firstSeenAt,
    place, pay, closes, closes_when: closesWhen(closes, now),
    stage: st.stage, stage_label: STAGE_LABEL[st.stage], stage_n: STAGE_N[st.stage], tab: st.tab, ended: publicEnded(st.ended),
    path: prof.id, path_name: prof.name,
    found, score: score?.score ?? null, verdict: score?.verdict ?? null,
    flags, facts,
  }
  base.answer = answerOf({ ...base, _st: st, _facts: facts, _gates: gates, _inbox: false, _hold: st.hold, _save: st.save, _score: st.scoreLine, _outcome: st.outcome, _now: now, _interview: st.interviewEv, _replies: st.replies, _checkedOn: st.checkedOn, _events: evs })
  base.state = stateOf({ ...base, _st: st }, { now })
  base._st = st
  base._events = evs
  base._stateEvents = stateEvs
  base._gates = gates
  base._facts = facts
  return base
}

function publicEnded(ended) {
  if (!ended) return null
  const { kind, label, on } = ended
  return { kind, label, on: on ?? null }
}

function buildInboxRole(root, inboxRole, ctx) {
  const { now, profiles } = ctx
  const found = (() => {
    const raw = inboxRole.source
    const via = viaFromRaw(raw) ?? 'unknown'
    return { on: inboxRole.day, when: dayWord(inboxRole.day), via, via_label: FOUND_VIA_LABELS[via], source: via === 'owner' || via === 'unknown' ? null : raw }
  })()
  const prof = (() => {
    if (!profiles || !inboxRole.role) return { id: null, name: null }
    try {
      const p = profileOf(profiles, { profile: null, track: null, role: inboxRole.role })
      const hit = p.profile ? profiles.profiles.find((x) => x.id === p.profile) : null
      return { id: p.profile ?? null, name: hit?.name ?? null }
    } catch { return { id: null, name: null } }
  })()
  const flags = flagsOf({ root, app_id: inboxRole.app_id, evs: [], scoreLine: null, stage: 'found', ended: null, closes: null, facts: null, gates: null, onHold: new Set(), saves: new Map(), now, inboxNote: inboxRole.note ?? null })
  const base = {
    app_id: inboxRole.app_id, company: inboxRole.company ?? null, role: inboxRole.role ?? null, url: inboxRole.url ?? null,
    first_seen_at: inboxRole.day,
    place: inboxRole.place ?? null, pay: inboxRole.pay ?? null, closes: null, closes_when: null,
    stage: 'found', stage_label: STAGE_LABEL.found, stage_n: STAGE_N.found, tab: 'new', ended: null,
    path: prof.id, path_name: prof.name,
    found, score: null, verdict: null, flags, facts: null,
  }
  base.answer = answerOf({ ...base, _st: null, _facts: null, _gates: null, _inbox: true, _inboxRole: inboxRole })
  base.state = stateOf({ ...base, _inbox: true, _st: null, _inboxRole: inboxRole }, { now })
  base._inbox = true
  base._inboxRole = inboxRole
  base._events = []
  return base
}

function flagsOf({ root, app_id, evs, scoreLine, stage, ended, closes, facts, gates, legit = null, onHold, saves, now, inboxNote }) {
  const out = []
  const verdict = scoreLine?.verdict ?? null
  const submitted = evs.some((e) => e.event === 'application/submitted')
  const outcome = evs.some((e) => e.event === 'outcome/recorded')
  const save = saves?.get(app_id) ?? null
  if (scoreLine && ['APPLY', 'MAYBE'].includes(verdict) && !submitted && !outcome && !onHold?.has?.(app_id) && !save && !ended) {
    const seen = sendClockDay(evs, onOf(scoreLine.first_seen_at) ?? validDay(app_id.slice(0, 10)))
    const start = seen ? Date.parse(`${seen}T00:00:00Z`) : NaN
    if (Number.isFinite(start) && start + 72 * HOUR < now.getTime()) out.push({ kind: 'past_72h', label: 'Past its 72 hours', urgent: true })
  }
  if (closes && !ended && !['sent', 'heard_back', 'interview', 'offer', 'started'].includes(stage)) {
    const ms = Date.parse(closes)
    if (Number.isFinite(ms) && ms > now.getTime() && ms - now.getTime() <= 48 * HOUR) {
      out.push({ kind: 'closes_soon', label: closesWhen(closes, now), urgent: true })
    }
  }
  const contests = contestedGates(root, app_id)
  if (gates) {
    const failed = (gates.gates ?? []).filter((g) => g.result === 'fail' && g.gate !== 'seniority')
    const openFailed = failed.filter((g) => !contests.has(g.gate))
    const stoppedOpen = gates.stopped_at && !contests.has(gates.stopped_at)
    if (openFailed.length || stoppedOpen) out.push({ kind: 'stopped_at_gate', label: 'Against your rules', urgent: true })
    const rtw = (gates.gates ?? []).find((g) => g.gate === 'right_to_work' && (g.sentence || g.resolved))
    if (rtw) out.push({ kind: 'asks_rtw', label: 'Asks right to work', urgent: false })
  } else if (inboxNote && /right to work|eligib(?:le|ility) to work|sponsor|work in the uk|authori[sz]ation to work/i.test(inboxNote)) {
    out.push({ kind: 'asks_rtw', label: 'Asks right to work', urgent: false })
  }
  if (legit?.verdict === 'fail' && !contests.has('legitimacy') && !out.some((f) => f.kind === 'stopped_at_gate')) {
    out.push({ kind: 'stopped_at_gate', label: 'Against your rules', urgent: true })
  }
  return out
}

// 033 owner day: the watch's own note ("KNOCKOUT? <the form's question> ...", "already in the timeline: <id>") is
// its working shorthand; the person reads what it means for them.
export function watchNoteWords(note) {
  const t = String(note ?? '').trim()
  if (!t) return ''
  if (/^KNOCKOUT\?/i.test(t)) {
    const q = t.replace(/^KNOCKOUT\?\s*/i, '')
    if (/right to work|eligib|visa|sponsor|citizen|passport|settled|indefinite/i.test(q)) return 'Its form asks about your right to work; Hax reads the question when it checks it.'
    if (/clearance/i.test(q)) return 'Its form asks about security clearance; Hax reads the question when it checks it.'
    if (/enrol|student|graduat/i.test(q)) return 'Its form asks whether you are a student; Hax reads the question when it checks it.'
    return 'Its form has a question that may rule you out; Hax reads it when it checks it.'
  }
  if (/^already in the timeline/i.test(t)) return 'It is already in your search.'
  return oneLine(t, 120)
}

function stateOf(role, { now } = {}) {
  let s = role.answer ?? ''
  if (role._inbox) {
    const note = watchNoteWords(role._inboxRole?.note)
    s = `Not checked yet.${note ? ` ${note}` : ''}`
    return s
  }
  if (role.closes && !role.ended && !['sent', 'heard_back', 'interview', 'offer', 'started'].includes(role.stage)) {
    const ms = Date.parse(role.closes)
    if (Number.isFinite(ms) && ms >= now.getTime()) s = `${s.replace(/\.$/, '')}. The advert closes ${dayWord(role.closes.slice(0, 10))}.`
  }
  return s
}

function answerOf(role) {
  const st = role._st
  if (role._inbox) {
    const note = role._inboxRole?.note
    return watchNoteWords(note) || 'Not checked yet.'
  }
  const stage = role.stage
  const ended = st?.ended ?? role.ended
  const score = st?.scoreLine ?? null
  if (ended) {
    if (ended.kind === 'rejected') return ended.reason ? oneLine(`They said no: ${ended.reason}`, 160) : 'They said no.'
    if (ended.kind === 'closed') return ended.label === 'Withdrawn' ? 'Withdrawn.' : 'Closed.'
    if (ended.reason) return oneLine(ended.reason, 160)
    const gates = role._gates
    const stopped = gates?.stopped_at ?? null
    if (ended.kind === 'not_for_me' && stopped) {
      const failed = (gates.gates ?? []).find((g) => g.gate === stopped)
      return failed?.detail ? oneLine(`Stopped at the ${gateLabel(stopped).toLowerCase()} gate: ${failed.detail}`, 160) : `Stopped at the ${gateLabel(stopped).toLowerCase()} gate.`
    }
    return ended.kind === 'not_for_me' ? 'Not for you.' : 'Put aside.'
  }
  if (st?.save) return `Kept for later${st.save.by_date ? ` by ${dayWord(st.save.by_date)}` : ''}.`
  if (stage === 'heard_back' || stage === 'interview' || stage === 'offer' || stage === 'started') {
    const reply = st?.replies?.at(-1) ?? null
    const interview = st?.interviewEv ?? null
    if (stage === 'started') return 'Started.'
    if (stage === 'offer') return st?.outcome?.outcome === 'offer' && st.outcome.by === 'owner' ? 'You accepted the offer.' : 'Offer received.'
    if (stage === 'interview') {
      const on = onOf(interview?.date) ?? onOf(interview?.ts)
      if (on && role._now && on < role._now.toISOString().slice(0, 10)) return `You had an interview on ${dayWord(on)}.`
      return `Interview${on ? ` on ${dayWord(on)}` : ''}.`
    }
    const kind = reply?.kind ?? null
    const on = onOf(reply?.deadline)
    if (kind === 'task') return `A task from them${on ? `, due ${dayWord(on)}` : ''}.`
    if (kind === 'offer') return 'Offer received.'
    if (kind === 'interview') return 'They asked you to an interview.'
    if (kind === 'intro_call' || kind === 'screen') return 'They asked for an intro call.'
    return `They replied: ${replyLabel(kind)}.`
  }
  if (stage === 'sent') {
    const reply = st?.responses?.at(-1) ?? null
    if (reply?.kind === 'acknowledged') return 'Acknowledged; waiting for a reply.'
    if (reply?.kind === 'no_response') return 'No reply yet.'
    const on = st?.submitted ? dayWord(dateFromEvent(st.submitted)) : null
    return `Sent${on ? ` ${on}` : ''}; waiting for a reply.`
  }
  if (stage === 'packed') return 'Packed and read back; waiting for you to send it.'
  if (stage === 'drafted') return 'Drafted; packing next.'
  if (stage === 'checked') {
    const v = score?.verdict ?? null
    const words = verdictWords(v) ?? 'checked'
    if (v === 'SKIP') {
      if (score?.reason) return oneLine(score.reason, 160)
      return 'Checked against you: not for you.'
    }
    return st?.checkedToday ? `Checked today: ${words}.` : `Checked against you: ${words}.`
  }
  if (stage === 'found') return 'Not checked yet.'
  return 'Nothing waits on you.'
}

// The row fields in the contract's order and shape.
function rowOf(role) {
  return {
    app_id: role.app_id,
    company: role.company,
    role: role.role,
    place: role.place,
    pay: role.pay,
    closes: role.closes,
    closes_when: role.closes_when,
    stage: role.stage,
    stage_label: role.stage_label,
    stage_n: role.stage_n,
    tab: role.tab,
    ended: role.ended ?? null,
    path: role.path,
    path_name: role.path_name,
    answer: role.answer,
    flags: role.flags,
    found: role.found,
    score: role.score,
    verdict: role.verdict,
  }
}

function sortRows(tab, rows, now) {
  const byId = (a, b) => a.app_id.localeCompare(b.app_id)
  const scoreOf = (r) => (typeof r.score === 'number' ? r.score : -1)
  if (tab === 'worth') return rows.sort((a, b) => scoreOf(b) - scoreOf(a) || byId(a, b))
  if (tab === 'new') return rows.sort((a, b) => String(b._sortNew ?? '').localeCompare(String(a._sortNew ?? '')) || byId(a, b))
  if (tab === 'sent') return rows.sort((a, b) => String(b._sortSent ?? '').localeCompare(String(a._sortSent ?? '')) || byId(a, b))
  if (tab === 'back') return rows.sort((a, b) => String(b._sortBack ?? '').localeCompare(String(a._sortBack ?? '')) || byId(a, b))
  if (tab === 'aside') return rows.sort((a, b) => String(b._sortAside ?? '').localeCompare(String(a._sortAside ?? '')) || byId(a, b))
  if (tab === 'later') return rows.sort((a, b) => String(a._sortLater ?? '~').localeCompare(String(b._sortLater ?? '~')) || byId(a, b))
  return rows.sort(byId)
}

/** Plan 048: a job says which of the person's strategies found it. A look that ran for none leaves it as it was. */
function creditStrategies(root, roles) {
  let titles
  try { titles = new Map(readStrategyRecords(root).map((s) => [s.id, s.title])) } catch { return }
  if (!titles.size) return
  const finds = findsByUrl(root)
  for (const role of roles) {
    const strategies = (role.url ? finds.get(urlKey(role.url)) ?? [] : []).filter((f) => titles.has(f.strategy)).map((f) => ({ id: f.strategy, title: titles.get(f.strategy) }))
    if (strategies.length) role.found = { ...role.found, strategies, via_label: `By your ${planWords(strategies)}` }
  }
}
const planWords = (strategies) => `plan${strategies.length === 1 ? '' : 's'} ${strategies.map((s) => `"${s.title}"`).join(' and ')}`
const foundStory = (role) => (role.found?.strategies ? `Found by your ${planWords(role.found.strategies)}` : VIA_STORY[role.found?.via ?? 'unknown'])

function loadRoles(root, now) {
  const p = paths(root)
  const timelineFile = p.timeline
  const { events } = existsSync(timelineFile) ? readTimeline(timelineFile) : { events: [] }
  const eff = effective(events)
  // One hiring is one job: the chain of role/linked continues lines is read once here and used for every role's state.
  const families = jobFamilies(eff)
  const currentEff = joinFamilies(eff, families)
  // A person's hold lines use the contact's own id; those are people, not jobs.
  const contacts = new Set()
  try {
    const dir = join(p.network, 'people')
    if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
      const rec = readJson(join(dir, f))
      contacts.add(text(rec?.id) ?? f.slice(0, -5))
    }
  } catch { /* no people folder */ }
  const onHold = heldIds(currentEff, now)
  const saves = savedLines(currentEff)
  const today = now.toISOString().slice(0, 10)
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  let markdownIndex = new Map()
  try { markdownIndex = inboxIndex(p.watchInbox) } catch { markdownIndex = new Map() }
  const inboxAll = loadInboxRoles(root)
  const inboxByUrl = new Map()
  for (const r of inboxAll) if (r.url) {
    const k = urlKey(r.url)
    if (k && !inboxByUrl.has(k)) inboxByUrl.set(k, r)
  }
  const ctx = { now, profiles, inboxByUrl, markdownIndex, onHold, saves, today }

  // Group the timeline's events by role, excluding contact rows (every line carries contact_id) and non-job notes.
  const groups = new Map()
  for (const e of eff) {
    if (!e || typeof e.app_id !== 'string') continue
    if (!groups.has(e.app_id)) groups.set(e.app_id, [])
    groups.get(e.app_id).push(e)
  }
  const timelineRoles = []
  const timelineAppIds = new Set()
  const timelineUrls = new Set()
  for (const [appId, evs] of groups) {
    if (evs.every((e) => e.contact_id !== undefined)) continue
    if (contacts.has(appId)) continue
    if (!evs.some((e) => JOB_EVENTS.has(e.event))) continue
    const head = families.headOf.get(appId) ?? appId
    const members = families.membersOf.get(head) ?? [appId]
    const stateEvs = head === appId && members.length > 1 ? currentEff.filter((e) => e.app_id === appId) : evs
    const role = buildTimelineRole(root, appId, evs, ctx, stateEvs)
    role._familyIds = families.membersOf.get(families.headOf.get(appId) ?? appId) ?? [appId]
    timelineRoles.push(role)
    timelineAppIds.add(appId)
    if (role.url) { const k = urlKey(role.url); if (k) timelineUrls.add(k) }
  }
  const inboxRoles = []
  for (const r of inboxAll) {
    const key = urlKey(r.url)
    if (timelineAppIds.has(r.app_id) || timelineAppIds.has(r.derived_id)) continue
    if (key && timelineUrls.has(key)) continue
    inboxRoles.push(buildInboxRole(root, r, ctx))
  }
  // Owner, 23 Dec 2026: one hiring is one job. An application carried on in a newer posting (role/linked continues) leaves
  // the lists and counts; it still opens from the newer job's link, and A job reads it from timelineRoles.
  const carried = carriedOn(events)
  const listed = timelineRoles.filter((r) => !(carried.has(r.app_id) && timelineAppIds.has(carried.get(r.app_id))))
  const carriedIds = timelineRoles.filter((r) => !listed.includes(r)).map((r) => r.app_id)
  const roles = [...listed, ...inboxRoles]
  creditStrategies(root, roles)
  // Internal sort keys, never returned.
  for (const role of roles) {
    const st = role._st
    if (role._inbox) {
      role._sortNew = `${role.found?.on ?? ''}T00:00:00Z`
    } else {
      role._sortNew = st?.checkedOn === today && st?.scoreLine ? (st.scoreLine.ts ?? `${st.checkedOn}T00:00:00Z`) : `${role.first_seen_at ?? ''}T00:00:00Z`
      role._sortSent = st?.submitted?.ts ?? ''
      role._sortBack = (st?.outcome?.ts ?? st?.interviewEv?.ts ?? st?.replies?.at(-1)?.ts ?? '')
      role._sortAside = role.ended?.on ?? ''
      role._sortLater = st?.save?.by_date ?? ''
    }
  }
  return { roles, inboxAll, timelineAppIds, timelineUrls, timelineRoles, inboxRoles, ctx, profiles, events, carriedIds, families }
}

/**
 * Plan 035: the canonical Role universe. One row per job: timeline job roles plus watch-inbox roles not already in the
 * timeline; strategy notes, contact-only rows and outreach-only rows are not roles. `tab` is the Jobs bucket and `state`
 * the brief/bucket detail (an offer is back, never closed). `counts` is the single role-count object both brief and Jobs
 * consume: total = new+worth+ready+sent+back+later+aside; aside = held+skipped+closed+other.
 */
export function readRoleUniverse(root, { now = new Date() } = {}) {
  const ctxNow = now instanceof Date ? now : new Date(now)
  const { roles, timelineRoles, inboxRoles, carriedIds } = loadRoles(root, ctxNow)
  const rows = roles.map((role) => {
    const tab = role.tab
    let state
    if (role._inbox || tab === 'new') state = 'new'
    else if (tab === 'worth') state = 'worth'
    else if (tab === 'ready') state = 'ready'
    else if (tab === 'sent') state = 'sent'
    else if (tab === 'back') state = 'back'
    else if (tab === 'later') state = 'saved'
    else {
      const ended = role.ended ?? null
      const onHold = Boolean(role._st?.hold)
      if (onHold) state = 'held'
      else if (ended?.kind === 'rejected' || ended?.kind === 'closed') state = 'closed'
      else if (role.verdict === 'SKIP') state = 'skipped'
      else state = 'other'
    }
    const seen = role.first_seen_at ?? (validDay(String(role.app_id).slice(0, 10)) ?? null)
    const clock = sendClockDay(role._events, seen)
    const start = clock ? Date.parse(`${clock}T00:00:00Z`) : NaN
    const due = Number.isFinite(start) ? new Date(start + 72 * 3600e3).toISOString().replace('.000Z', 'Z') : null
    // A role waiting on the person to send it: scored APPLY or MAYBE, not yet ended, sent or saved.
    const toSend = ['APPLY', 'MAYBE'].includes(role.verdict) && !role.ended && ['new', 'worth', 'ready'].includes(tab)
    const overdue = Boolean(toSend && due && Date.parse(due) < ctxNow.getTime())
    return {
      app_id: role.app_id, company: role.company, role: role.role, url: role.url ?? null, place: role.place ?? null, pay: role.pay ?? null,
      closes: role.closes ?? null, closes_when: role.closes_when ?? null, stage: role.stage, stage_label: role.stage_label,
      tab, state, verdict: role.verdict ?? null, score: role.score ?? null, path: role.path ?? null, path_name: role.path_name ?? null,
      first_seen_at: seen, due, overdue, to_send: toSend, source: role._inbox ? 'watch' : 'timeline', ended: role.ended ?? null,
    }
  })
  const tabs = TAB_IDS.map((id) => ({ id, label: TAB_LABEL[id], count: rows.filter((r) => r.tab === id).length, about: TAB_ABOUT[id] }))
  const tab = (id) => tabs.find((t) => t.id === id).count
  const state = (id) => rows.filter((r) => r.state === id).length
  const aside = tab('aside')
  const breakdown = { held: state('held'), skipped: state('skipped'), closed: state('closed'), other: state('other') }
  const counts = {
    total: rows.length, new: tab('new'), worth: tab('worth'), ready: tab('ready'), sent: tab('sent'), back: tab('back'), later: tab('later'), aside,
    to_send: rows.filter((r) => r.to_send).length,
    overdue: rows.filter((r) => r.overdue && ['new', 'worth', 'ready'].includes(r.tab)).length,
    waiting: tab('sent'), replied: tab('back'), saved: tab('later'),
    ...breakdown,
  }
  // An unknown aside state (a lead or job note without score) is `other`, keeping the partition exact.
  counts.other += aside - (breakdown.held + breakdown.skipped + breakdown.closed + breakdown.other)
  return {
    at: noMs(ctxNow), watch: watchStrip(root, null, ctxNow), tabs, rows, counts,
    timeline_roles: timelineRoles.length - carriedIds.length, inbox_roles: inboxRoles.length,
    // Owner, 23 Dec 2026: applications carried on in a newer posting; one job with it, so not rows of their own.
    carried: carriedIds,
  }
}

/**
 * The Jobs read (032-contracts.md section 3). Without a tab: { at, watch, tabs } only. With a tab: those plus rows
 * for that tab. A bad tab throws.
 */
export function readJobs(root, { tab = null, now = new Date() } = {}) {
  if (tab !== null && tab !== undefined && !TAB_IDS.includes(tab)) {
    throw new Error(`hj jobs: "${tab}" is not a tab; they are ${TAB_IDS.join(', ')}`)
  }
  const ctxNow = now instanceof Date ? now : new Date(now)
  const { roles, inboxAll, families } = loadRoles(root, ctxNow)
  const tabs = TAB_IDS.map((id) => ({
    id,
    label: TAB_LABEL[id],
    count: roles.filter((r) => r.tab === id).length,
    about: TAB_ABOUT[id],
  }))
  const out = { at: noMs(ctxNow), watch: watchStrip(root, inboxAll, ctxNow), tabs }
  let offerAnswers = {}
  try { offerAnswers = readOfferAnswers(root) } catch { offerAnswers = {} }
  if (tab) {
    const picked = roles.filter((r) => r.tab === tab)
    sortRows(tab, picked, ctxNow)
    // Plan 042 S1: carry the one derived working state beside the tab row, so every screen reads the same state.
    let states = new Map()
    try { states = new Map(readJobStates(root, { now: ctxNow, joined: true }).states.map((st) => [st.app_id, st])) } catch { states = new Map() }
    out.rows = picked.map((r) => {
      const row = rowOf(r)
      const st = states.get(row.app_id)
      return { ...row, job_state: st?.state ?? null, job_next: st?.next ?? null, job_owner_agent: st?.owner_agent ?? null, offer_answer: offerAnswerFor(families, offerAnswers, row.app_id) }
    })
  }
  return out
}

/** The watch strip: last run and what it read, the next run in the person's zone, and how many roles the latest inbox found. */
export function watchStrip(root, inboxAll = null, now = new Date()) {
  let latest = null
  try {
    const days = inboxDayList(root)
    for (let i = days.length - 1; i >= 0 && !latest; i--) latest = readWatchInbox(root, { day: days[i] })
  } catch { latest = null }
  const parsedLast = latest?.at ? new Date(latest.at) : null
  const lastRun = parsedLast && !Number.isNaN(parsedLast.getTime()) ? noMs(parsedLast) : null
  let use = null
  try { use = boardUse(root, { now }) } catch { /* a strategy file that cannot be read is reported where strategies are */ }
  const zone = zoneFor(root)
  const hours = readUserSettings(root).watch?.hours ?? [8, 20]
  const next = use?.general === false && use.next ? { iso: use.next, when: clockIn(zone, use.next) } : nextRun(now, zone, hours)
  return {
    in_use: use?.in_use !== false,
    last_run: lastRun,
    last_run_when: latest?.at ? clockIn(zone, latest.at) : null,
    next_run: next.iso,
    next_run_when: next.when,
    read: { boards: latest?.read?.boards ?? 0, sites: latest?.read?.sites ?? 0, notices: latest?.read?.notices ?? 0 },
    found: (latest?.roles ?? []).filter((r) => !/^already in the timeline/.test(String(r.note ?? ''))).length,
  }
}

const partsIn = (zone, date) => {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]))
  return { year: Number(p.year), month: Number(p.month), day: Number(p.day), hour: Number(p.hour), minute: Number(p.minute) }
}
function toUtc(zone, year, month, day, hour, minute) {
  const guess = Date.UTC(year, month - 1, day, hour, minute, 0)
  const offAt = (date) => {
    const p = partsIn(zone, date)
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, 0) - date.getTime()
  }
  // Two reads settle the offset, including on the day British Summer Time starts or ends.
  let utc = guess - offAt(new Date(guess))
  utc = guess - offAt(new Date(utc))
  return new Date(utc)
}
function clockIn(zone, value) {
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const p = partsIn(zone, d)
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
}
/** The next watch run in the person's zone at their saved hours, strictly after now. */
export function nextRun(now = new Date(), zone = 'UTC', hours = [8, 20]) {
  const today = partsIn(zone, now)
  for (const addDays of [0, 1]) {
    const d = new Date(Date.UTC(today.year, today.month - 1, today.day + addDays))
    const y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, day = d.getUTCDate()
    for (const hour of hours) {
      const at = toUtc(zone, y, m, day, hour, 0)
      if (at.getTime() > now.getTime()) return { iso: noMs(at), when: `${String(hour).padStart(2, '0')}:00` }
    }
  }
  return null
}

// ---- A job ----

function postingDetail(root, appId) {
  const file = join(appFolder(root, appId), 'posting.md')
  if (!existsSync(file)) return null
  const textPosting = readText(file) ?? ''
  const source = /^Source:\s*(\S+)/m.exec(textPosting)?.[1] ?? null
  let host = null
  try { host = source ? new URL(source).hostname.replace(/^www\./, '') : null } catch { host = null }
  return { detail: host ? `Saved from ${host}` : 'The posting was saved', file: relApp(appId, 'posting.md') }
}

function assessSteps(root, appId, evs, profiles, gates, contests) {
  const dir = join(appFolder(root, appId), 'assess')
  const chain = ['facts.json', 'legitimacy.json', 'second.json', 'class.json', 'gates.json', 'evidence.json', 'score.json', 'against.json', 'review.json'].some((f) => existsSync(join(dir, f))) || existsSync(join(dir, 'form.md'))
  const fitJson = readJson(join(appFolder(root, appId), 'fit.json'))
  const fitMd = join(appFolder(root, appId), 'fit.md')
  const scoreLine = evs.filter((e) => e.event === 'role/scored').at(-1) ?? null
  if (!chain) {
    if (fitJson || existsSync(fitMd)) {
      const reqs = Array.isArray(fitJson?.requirements) ? fitJson.requirements : []
      const met = reqs.filter((r) => r?.state === 'met').length
      const verdict = fitJson?.verdict ?? scoreLine?.verdict ?? null
      const result = verdict === 'SKIP' ? 'fail' : verdict === 'MAYBE' ? 'doubt' : 'pass'
      const parts = []
      if (verdict) parts.push(cap(verdictWords(verdict) ?? verdict))
      if (reqs.length) parts.push(`${met} of ${reqs.length} requirements met`)
      const step = {
        step: 'fit',
        label: 'The fit check',
        result,
        detail: parts.join('; ') || 'The fit check was recorded',
        at: scoreLine?.ts ?? null, by: scoreLine?.by ?? null, model: scoreLine?.model ?? null,
        record: fitJson ?? null,
        file: fitJson ? relApp(appId, 'fit.json') : relApp(appId, 'fit.md'),
      }
      return { verdict: verdict ?? null, stopped_at: null, steps: [step] }
    }
    return null
  }

  const rec = (name) => {
    const file = join(dir, name)
    if (!existsSync(file)) return { exists: false, raw: null, data: null, error: null, file: null }
    const raw = readText(file)
    try {
      const parsed = JSON.parse(raw)
      return { exists: true, raw: parsed, data: parsed?.data ?? null, error: null, file: relApp(appId, `assess/${name}`) }
    } catch (err) {
      return { exists: true, raw: null, data: null, error: err.message, file: relApp(appId, `assess/${name}`) }
    }
  }
  const empty = (step, label, file, detail = 'Not reached') => ({ step, label, result: 'todo', detail, at: null, by: null, model: null, record: null, file: file ? relApp(appId, `assess/${file}`) : null })
  const withRecord = (step, label, r, result, detail, extra = {}) => ({
    step, label, result, detail, at: r.raw?.ts ?? null, by: r.raw?.by ?? null, model: r.raw?.model ?? null,
    record: r.raw, file: r.file, ...extra,
  })
  const steps = []
  const gatesData = rec('gates.json').data
  const legitimacyData = rec('legitimacy.json').data
  const scoreData = rec('score.json').data
  const checkContests = contestedChecks(root, appId)

  // posting
  const posting = postingDetail(root, appId)
  steps.push(posting
    ? { step: 'posting', label: 'A real posting', result: 'pass', detail: posting.detail, at: null, by: null, model: null, record: null, file: posting.file }
    : { step: 'posting', label: 'A real posting', result: 'todo', detail: 'The posting has not been saved', at: null, by: null, model: null, record: null, file: relApp(appId, 'posting.md') })
  // form
  const formFile = join(dir, 'form.md')
  steps.push(existsSync(formFile)
    ? { step: 'form', label: 'The application form', result: 'pass', detail: 'The form was read', at: null, by: null, model: null, record: null, file: relApp(appId, 'assess/form.md') }
    : { step: 'form', label: 'The application form', result: 'todo', detail: 'No form was read', at: null, by: null, model: null, record: null, file: relApp(appId, 'assess/form.md') })
  // facts
  const factsRec = rec('facts.json')
  if (!factsRec.exists) steps.push(empty('facts', 'The advert, read into facts', 'facts.json'))
  else if (factsRec.error || !factsRec.data) steps.push(withRecord('facts', 'The advert, read into facts', factsRec, 'fail', 'The record is not valid JSON'))
  else steps.push(withRecord('facts', 'The advert, read into facts', factsRec, 'pass', factsSummary(factsRec.data, currencyFor(root))))
  // second
  const secondRec = rec('second.json')
  const factsNeedsSecond = Array.isArray(factsRec.data?.needs_second) && factsRec.data.needs_second.length > 0
  if (!secondRec.exists) steps.push(empty('second', 'A second reader', 'second.json', factsNeedsSecond ? 'Not reached; the facts asked for a second reader' : 'No second reader was asked for'))
  else if (secondRec.error || !secondRec.data) steps.push(withRecord('second', 'A second reader', secondRec, 'fail', 'The record is not valid JSON'))
  else {
    const labels = Array.isArray(secondRec.data.labels) ? secondRec.data.labels : []
    const disagree = labels.filter((l) => l.second && l.agent && l.second !== l.agent)
    const uncertain = Number(secondRec.data.uncertain ?? 0)
    const result = disagree.length || uncertain ? 'doubt' : 'pass'
    const detail = disagree.length
      ? `${disagree.length} disagreement${disagree.length === 1 ? '' : 's'}: ${disagree.slice(0, 3).map((d) => `duty ${d.duty ?? '?'}`).join(', ')}`
      : uncertain ? `${uncertain} dut${uncertain === 1 ? 'y' : 'ies'} uncertain` : `The second reader agreed on ${labels.length} dut${labels.length === 1 ? 'y' : 'ies'}`
    steps.push(withRecord('second', 'A second reader', secondRec, result, detail))
  }
  // legitimacy
  const legitRec = rec('legitimacy.json')
  if (!legitRec.exists) steps.push(empty('legitimacy', 'A real job', 'legitimacy.json'))
  else if (legitRec.error || !legitRec.data) steps.push(withRecord('legitimacy', 'A real job', legitRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = legitRec.data
    const failed = Array.isArray(d.failed) && d.failed.length
    const rules = Array.isArray(d.rules) ? d.rules.length : 0
    const flags = Array.isArray(d.flags) ? d.flags.length : 0
    const detail = failed
      ? oneLine(d.failed.map((x) => x.evidence ?? x.id ?? String(x)).join('; '), 160)
      : `${rules} rule${rules === 1 ? '' : 's'} pass${flags ? `, ${flags} flag${flags === 1 ? '' : 's'}` : ''}${d.source?.verdict ? `; employer source ${d.source.verdict}` : ''}`
    const result = d.verdict === 'fail' ? 'fail' : d.verdict === 'pass' ? 'pass' : 'doubt'
    const contested = contests.get('legitimacy') ?? null
    steps.push(withRecord('legitimacy', 'A real job', legitRec, result, detail, { ...(contested ? { contested: { gate: 'legitimacy', words: contested.words, at: contested.at, by: contested.by } } : {}) }))
  }
  // class
  const classRec = rec('class.json')
  if (!classRec.exists) steps.push(empty('class', 'The kind of work', 'class.json'))
  else if (classRec.error || !classRec.data) steps.push(withRecord('class', 'The kind of work', classRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = classRec.data
    const word = { career: 'Career work', operator: 'Operator work', 'hands-on': 'Hands-on work', gig: 'Gig work', scam: 'Suspect work', uncertain: 'Uncertain work' }[d.class] ?? cap(String(d.class ?? 'unknown'))
    const because = Array.isArray(d.because) && d.because[0] ? `: ${oneLine(d.because[0], 120)}` : ''
    const result = d.class === 'scam' ? 'fail' : d.class === 'uncertain' ? 'doubt' : 'pass'
    steps.push(withRecord('class', 'The kind of work', classRec, result, word + because))
  }
  // gates
  const gatesRec = rec('gates.json')
  if (!gatesRec.exists) steps.push(empty('gates', 'Your rules', 'gates.json'))
  else if (gatesRec.error || !gatesRec.data) steps.push(withRecord('gates', 'Your rules', gatesRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = gatesRec.data
    const entries = Array.isArray(d.gates) ? d.gates : []
    const sub = entries.map((g) => {
      const c = contests.get(g.gate) ?? null
      return { gate: g.gate, label: gateLabel(g.gate), result: g.result, detail: g.detail ?? '', ...(c ? { contested: { words: c.words, at: c.at, by: c.by } } : {}) }
    })
    const failedGate = entries.find((g) => g.result === 'fail')
    const unknownGate = entries.find((g) => g.result === 'unknown')
    const result = d.verdict === 'fail' ? 'fail' : d.verdict === 'unknown' ? 'doubt' : 'pass'
    let detail
    if (d.stopped_at) detail = `Stopped at ${d.stopped_at}: ${failedGate?.detail ?? 'the gate failed'}`
    else if (failedGate) detail = `Failed at ${failedGate.gate}: ${failedGate.detail}`
    else if (unknownGate) detail = `${gateLabel(unknownGate.gate)} needs an answer: ${(d.open_questions ?? []).join('; ') || unknownGate.detail}`
    else detail = `All ${entries.length} gate${entries.length === 1 ? '' : 's'} pass`
    const latestContest = [...contests.values()].sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? ''))).at(-1) ?? null
    steps.push(withRecord('gates', 'Your rules', gatesRec, result, detail, { gates: sub, contested: latestContest ? { gate: latestContest.gate, words: latestContest.words, at: latestContest.at, by: latestContest.by } : null }))
  }
  // evidence
  const evidenceRec = rec('evidence.json')
  if (!evidenceRec.exists) steps.push(empty('evidence', 'Your evidence', 'evidence.json'))
  else if (evidenceRec.error || !evidenceRec.data) steps.push(withRecord('evidence', 'Your evidence', evidenceRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = evidenceRec.data
    const reqs = Array.isArray(d.requirements) ? d.requirements : []
    const met = reqs.filter((r) => r?.state === 'met').length
    const p = profileFor(profiles, { profile: d.profile ?? null })
    const detail = reqs.length
      ? `${met} of ${reqs.length} requirements met${p.name ? `; closest path ${p.name}` : d.profile ? `; closest profile ${d.profile}` : ''}`
      : 'The posting gave no requirements to match'
    const result = Array.isArray(d.floor_disagreements) && d.floor_disagreements.length ? 'doubt' : 'pass'
    steps.push(withRecord('evidence', 'Your evidence', evidenceRec, result, detail))
  }
  // score
  const scoreRec = rec('score.json')
  if (!scoreRec.exists) steps.push(empty('score', 'Worth applying', 'score.json'))
  else if (scoreRec.error || !scoreRec.data) steps.push(withRecord('score', 'Worth applying', scoreRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = scoreRec.data
    const words = verdictWords(d.verdict) ?? 'scored'
    const open = Array.isArray(d.open_questions) ? d.open_questions.length : 0
    const result = d.verdict === 'APPLY' ? 'pass' : d.verdict === 'MAYBE' ? 'doubt' : d.verdict === 'SKIP' ? 'fail' : 'doubt'
    steps.push(withRecord('score', 'Worth applying', scoreRec, result, `${cap(words)}${open ? `; ${open} question${open === 1 ? '' : 's'} left open` : ''}`))
  }
  // against
  const againstRec = rec('against.json')
  if (!againstRec.exists) steps.push(empty('against', 'The case against', 'against.json'))
  else if (againstRec.error || !againstRec.data) steps.push(withRecord('against', 'The case against', againstRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = againstRec.data
    const reasons = Array.isArray(d.reasons) ? d.reasons : []
    const largest = reasons.find((r) => r.fact === d.largest) ?? reasons[0] ?? null
    const detail = largest ? `${reasons.length} reasons against; the largest: ${oneLine(largest.text, 120)}` : `${reasons.length} reasons against`
    steps.push(withRecord('against', 'The case against', againstRec, 'pass', detail))
  }
  // review
  const reviewRec = rec('review.json')
  const reviewAsked = scoreData?.review_required === true
  if (!reviewRec.exists) steps.push(empty('review', 'A fresh review', 'review.json', reviewAsked ? 'Not reached; the score asked for a fresh review' : 'Not asked for: the score did not ask for a review'))
  else if (reviewRec.error || !reviewRec.data) steps.push(withRecord('review', 'A fresh review', reviewRec, 'fail', 'The record is not valid JSON'))
  else {
    const d = reviewRec.data
    const result = d.verdict === 'disagree' ? 'doubt' : 'pass'
    const detail = d.verdict === 'disagree' ? `The fresh reader disagreed${d.notes ? `: ${oneLine(d.notes, 120)}` : ''}` : 'The fresh reader agreed'
    steps.push(withRecord('review', 'A fresh review', reviewRec, result, detail))
  }
  // commit
  if (scoreLine) {
    const detail = scoreLine.override === true || scoreLine.by === 'owner'
      ? (text(scoreLine.owner_words) ? `Your word: ${oneLine(scoreLine.owner_words, 160)}` : 'Recorded by you')
      : `Recorded as ${verdictWords(scoreLine.verdict) ?? scoreLine.verdict ?? 'checked'}`
    steps.push({ step: 'commit', label: 'Recorded', result: 'pass', detail, at: scoreLine.ts ?? null, by: scoreLine.by ?? null, model: scoreLine.model ?? null, record: scoreLine, file: 'campaign/timeline.jsonl' })
  } else {
    steps.push(empty('commit', 'Recorded', null, 'No role/scored line has been written yet'))
    steps[steps.length - 1].file = 'campaign/timeline.jsonl'
  }

  let verdict = null
  if (scoreLine && (scoreLine.override === true || scoreLine.by === 'owner')) verdict = scoreLine.verdict
  else if (gatesData?.verdict === 'fail' || legitimacyData?.verdict === 'fail') verdict = 'fail'
  else if (scoreData?.verdict) verdict = scoreData.verdict
  else if (scoreLine?.verdict) verdict = scoreLine.verdict
  else if (gatesData?.verdict) verdict = gatesData.verdict
  // Plan 033 S4: a non-gate check the person disputed (for example the score) carries their words, so A job shows the
  // check as contested and stops treating it as a reason to stop.
  for (const s of steps) {
    const c = checkContests.get(s.step)
    if (c && !s.contested) s.contested = { check: c.check, words: c.words, at: c.at, by: c.by }
  }
  // The assess step where the chain stopped (the contract's "gates"), not the gate id inside the gates record.
  const stopped_at = (gatesData && (gatesData.verdict === 'fail' || gatesData.stopped_at)) ? 'gates' : (legitimacyData?.verdict === 'fail' ? 'legitimacy' : null)
  return { verdict, stopped_at, steps }
}

function factsSummary(facts, currency = null) {
  const parts = []
  if (facts?.title) parts.push(facts.title)
  const where = placeOfFacts(facts)
  if (where) parts.push(where)
  const pay = payOfFacts(facts, currency)
  if (pay) parts.push(pay)
  const duties = Array.isArray(facts?.duties) ? facts.duties.length : 0
  if (duties) parts.push(`${duties} dut${duties === 1 ? 'y' : 'ies'}`)
  return parts.join(' · ') || 'The advert was read into facts'
}

// Owner, 23 Dec 2026: two applications for one hiring (a new posting, a repost) are linked by a role/linked line on the
// newer one. Each end names the other in plain words, with the other's company and role from the timeline.
const LINK_WORDS = {
  continues: { from: 'Carries on your earlier application', to: 'Carried on in a newer application' },
  reposted: { from: 'The same job reposted; your earlier application', to: 'Reposted later; your newer application' },
}
function linkedOf(loaded, appId) {
  const roles = loaded.timelineRoles ?? []
  return linksOf(loaded.events ?? [], appId).map((l) => {
    const other = roles.find((r) => r.app_id === l.app_id)
    const name = [other?.company, other?.role].filter(Boolean).join(', ') || l.app_id
    return { app_id: l.app_id, company: other?.company ?? null, role: other?.role ?? null, relation: l.relation, direction: l.direction, words: `${LINK_WORDS[l.relation]?.[l.direction] ?? 'Linked to'}: ${name}`, reason: l.reason, _ts: l.ts }
  })
}

/** The owner's answer to a job's offer, from the newest application that has one (one hiring, one answer). */
function offerAnswerFor(families, offerAnswers, appId) {
  const head = families?.headOf?.get(appId) ?? appId
  const members = families?.membersOf?.get(head) ?? [appId]
  for (const id of [...members].reverse()) {
    const answer = offerAnswers?.[id]?.answer
    if (answer === 'accepted' || answer === 'declined') return answer
  }
  return null
}

function storyOf(root, role, { now, linked = [] } = {}) {
  if (role._inbox) {
    return [{ on: role.found?.on ?? role.first_seen_at, when: dayWord(role.found?.on ?? role.first_seen_at), text: foundStory(role) ?? 'Found by the watch' }]
  }
  const entries = []
  let sequence = 0
  const add = (ts, textStory, order = 1) => {
    if (!textStory) return
    const on = onOf(ts)
    const ms = ts ? Date.parse(ts) : NaN
    entries.push({ sortTs: Number.isFinite(ms) ? ms : 0, order, seq: sequence++, on, ts, when: dayWord(on), text: textStory })
  }
  add(role.first_seen_at ? `${role.first_seen_at}T00:00:00Z` : null, foundStory(role) ?? 'Found', 0)
  // The story of one hiring: its own lines and those of the earlier applications it carries on.
  const evs = role._stateEvents ?? role._events ?? []
  for (const [i, e] of evs.entries()) {
    let t = null
    if (e.event === 'role/scored') {
      if (e.override === true || e.by === 'owner') t = e.owner_words ? `Your word: ${oneLine(e.owner_words, 100)}` : 'Checked by you'
      else t = `Checked: ${verdictWords(e.verdict) ?? 'checked'}`
    } else if (e.event === 'application/staged') t = 'Packed'
    else if (e.event === 'application/submitted') t = `Sent${e.submitted_at ? ` on ${dayWord(onOf(e.submitted_at))}` : ''}`
    else if (e.event === 'response/received') t = REPLY_STORY[e.kind] ?? 'They replied'
    else if (e.event === 'interview/scheduled') t = `Interview scheduled${e.date ? ` for ${dayWord(onOf(e.date))}` : ''}`
    else if (e.event === 'outcome/recorded') t = e.outcome === 'offer' ? 'Offer received' : OUTCOME_LABEL[e.outcome] ?? 'Closed'
    else if (e.event === 'hold/set') t = /^not this one|^never this kind|not for me/i.test(String(e.reason ?? '')) ? 'Not for you' : 'Put aside'
    else if (e.event === 'hold/lifted') t = 'Brought back'
    else if (e.event === 'role/saved') t = 'Kept for later'
    else if (e.event === 'role/unsaved') t = 'No longer kept for later'
    else if (e.event === 'role/traced') t = 'Posting checked'
    else if (e.event === 'lead/received') t = 'A lead came in'
    else if (e.event === 'referral/received') t = 'A referral came in'
    // 033 owner day: a reply is placed when it came, not when it was logged, so the story reads in order. A corrected
    // arrival time (arrived_at) keeps the exact order of two replies on the same day.
    const arrived = e.event === 'response/received' && typeof e.arrived_at === 'string' && Number.isFinite(Date.parse(e.arrived_at)) ? e.arrived_at : null
    const came = e.event === 'response/received' ? validDay(e.received_at) : null
    const earlier = Boolean(e.carried_from) || Boolean(e.app_id && role.app_id && e.app_id !== role.app_id)
    add(arrived ?? (came && came < String(e.ts ?? '').slice(0, 10) ? `${came}T23:59:00Z` : e.ts), earlier && t ? `Earlier application: ${t}` : t, 1 + i)
  }
  for (const l of linked) add(l._ts, l.words, 0.75)
  const draft = role._st?.draftCommit
  if (draft?.ts) add(draft.ts, 'Drafted', 0.5)
  const out = entries.sort((a, b) => a.sortTs - b.sortTs || a.order - b.order || a.seq - b.seq).map(({ on, when, text: t }) => ({ on, when, text: t }))
  // Two checks on the same day with the same outcome read as one line in the story, not two; the timeline keeps both.
  return out.filter((s, i) => i === 0 || s.text !== out[i - 1].text || s.on !== out[i - 1].on)
}

function accountsFile(root) {
  try { return JSON.parse(readFileSync(join(paths(root).sites, 'accounts.json'), 'utf8'))?.accounts ?? [] } catch { return [] }
}
function employersFile(root) {
  try { return JSON.parse(readFileSync(join(paths(root).sites, 'employers.json'), 'utf8'))?.employers ?? [] } catch { return [] }
}
const hostOf = (u) => { try { return new URL(String(u)).hostname.replace(/^www\./, '').toLowerCase() } catch { return null } }
const hostMatches = (a, b) => Boolean(a && b) && (a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`))
const platformName = (p) => ({ ashby: 'Ashby', greenhouse: 'Greenhouse', lever: 'Lever', workday: 'Workday', workable: 'Workable', teamtailor: 'Teamtailor', eploy: 'Eploy', pinpoint: 'Pinpoint', recruitee: 'Recruitee', smartrecruiters: 'SmartRecruiters', bamboohr: 'BambooHR', own_page: 'the employer' }[p] ?? cap(String(p ?? '')))

function applyingOf(root, role, { now } = {}) {
  const st = role._st
  if (role._inbox || !st) return null
  const fill = readJson(join(appFolder(root, role.app_id), 'fill.json'))
  const submitted = st.submitted ?? null
  const staged = st.staged ?? null
  if (!fill && !staged && !submitted) return null
  const urls = [submitted?.url, staged?.url, role.url, fill?.url].filter(Boolean)
  const hosts = urls.map(hostOf).filter(Boolean)
  const accounts = accountsFile(root)
  const account = accounts.find((a) => {
    const h = hostOf(`https://${a.host ?? ''}`)
    if (h && hosts.some((x) => hostMatches(x, h))) return true
    if (fill?.site && (normalise(fill.site) === normalise(a.host) || normalise(fill.site) === normalise(a.site))) return true
    return false
  }) ?? null
  const employers = employersFile(root)
  const employer = employers.find((e) => {
    const own = [hostOf(e.careers_url), hostOf(e.website)].filter(Boolean)
    if (own.length && hosts.some((x) => own.some((h) => hostMatches(x, h)))) return true
    return role.company && normalise(e.name).startsWith(normalise(role.company)) || (role.company && normalise(role.company).includes(normalise(e.name)))
  }) ?? null
  let registry = null
  for (const h of hosts) {
    try { const r = findSite(root, { host: h }); if (r?.sites?.length) { registry = r.sites[0]; break } } catch { /* registry unreadable */ }
  }
  const platform = account?.platform ?? employer?.platform ?? registry?.platform ?? null
  const site = account?.site
    ?? (role.company ? `${role.company} careers site` : employer?.name ? `${cap(employer.name)} careers site` : null)
    ?? (platform ? `${platformName(platform)} form` : null)
    ?? fill?.site
    ?? hosts[0]
    ?? role.company
    ?? 'The application site'
  const today = now.toISOString().slice(0, 10)
  const whenWord = (value, withTime = false) => {
    if (!value) return null
    const on = onOf(String(value))
    if (!on) return null
    if (on === today) return withTime ? `today, ${whenClock(value) ?? ''}`.replace(/, $/, '') : 'today'
    const clock = withTime ? whenClock(value) : null
    return `${dayWord(on)}${clock ? `, ${clock}` : ''}`
  }
  const steps = []
  if (fill) {
    steps.push({ state: 'done', text: 'Filled and read back', when: whenWord(fill.filled_at) })
    if (submitted) steps.push({ state: 'done', text: 'Sent', when: whenWord(submitted.submitted_time ?? submitted.submitted_at ?? submitted.ts, true) })
    else steps.push({ state: 'todo', text: 'You press Submit', when: null })
  } else if (submitted) {
    steps.push({ state: 'done', text: 'Sent', when: whenWord(submitted.submitted_time ?? submitted.submitted_at ?? submitted.ts, true) })
  } else {
    steps.push({ state: 'todo', text: 'Not filled yet; walk through the form when you are ready', when: null })
  }
  const mode = fill ? 'fill' : 'walk'
  const mode_label = fill ? 'Filled and read back' : 'Walked through with you'
  return {
    site,
    platform,
    account: { exists: Boolean(account), method: account?.method ?? null, created: account?.created ?? null },
    mode,
    mode_label,
    steps,
  }
}

function afterFieldMap(e) {
  const out = {}
  for (const [k, v] of Object.entries(e)) {
    if (SYSTEM_EVENT_KEYS.has(k)) continue
    if (e.event === 'interview/scheduled' && k === 'stage') continue
    if (v !== undefined && v !== null) out[k] = v
  }
  return out
}

function afterText(e) {
  if (e.event === 'response/received') {
    const base = REPLY_STORY[e.kind] ?? 'They replied'
    return e.deadline ? `${base}; due ${dayWord(onOf(e.deadline)) ?? e.deadline}` : base
  }
  if (e.event === 'interview/scheduled') {
    const stage = INTERVIEW_STAGE[e.stage] ?? ''
    const kind = e.stage === 'intro_call' ? 'intro call' : `${stage ? `${stage} ` : ''}interview`
    const dur = e.duration_minutes ? `${e.duration_minutes}-minute ` : ''
    const on = onOf(e.date) ?? onOf(e.ts)
    return `A ${dur}${kind}${on ? ` on ${dayWord(on)}` : ''}${e.location ? ` at ${e.location}` : ''}`
  }
  if (e.event === 'outcome/recorded') {
    const w = OUTCOME_LABEL[e.outcome] ?? cap(String(e.outcome ?? 'Outcome'))
    return e.reason ? `${w}: ${oneLine(e.reason, 140)}` : w
  }
  if (e.event === 'outreach/sent') {
    if (e.kind === 'email') return e.subject ? `An email: ${oneLine(e.subject, 120)}` : 'An email'
    return `A ${String(e.kind ?? 'message').replaceAll('_', ' ')} to the hiring team`
  }
  if (e.event === 'role/traced') return 'The posting was checked'
  if (e.event === 'hold/set') return 'Put aside'
  if (e.event === 'hold/lifted') return 'Brought back'
  if (e.event === 'role/saved') return 'Kept for later'
  if (e.event === 'role/unsaved') return 'No longer kept for later'
  return e.event
}
const AFTER_KINDS = new Set(['response/received', 'interview/scheduled', 'outcome/recorded', 'outreach/sent', 'role/traced', 'hold/set', 'hold/lifted', 'role/saved', 'role/unsaved'])
function afterOf(role) {
  const evs = role._events ?? []
  const idx = evs.findIndex((e) => e.event === 'application/submitted')
  if (idx < 0) return []
  const out = []
  for (const e of evs.slice(idx + 1)) {
    if (!AFTER_KINDS.has(e.event)) continue
    const on = dateFromEvent(e)
    const kind_label = e.event === 'response/received' ? replyLabel(e.kind)
      : e.event === 'interview/scheduled' ? 'Invited'
        : e.event === 'outcome/recorded' ? (OUTCOME_LABEL[e.outcome] ?? cap(String(e.outcome ?? 'Outcome')))
          : e.event === 'outreach/sent' ? 'Message sent'
            : e.event === 'role/traced' ? 'Posting checked'
              : e.event === 'hold/set' ? 'Put aside' : e.event === 'hold/lifted' ? 'Brought back'
                : e.event === 'role/saved' ? 'Kept for later' : 'Not kept for later'
    out.push({ event: e.event, on, when: dayWord(on), kind_label, text: afterText(e), fields: afterFieldMap(e) })
  }
  return out
}

/** Plan 011.5 M3: the job's mail (kind, date, sender name and domain, subject, deadline, Gmail link); [] on any failure. */
function mailOf(root, appId) {
  try { return mailForJob(root, appId) } catch { return [] }
}

function peopleOf(root, appId, evs) {
  const ids = new Set()
  try {
    const dir = join(paths(root).network, 'people')
    if (existsSync(dir)) {
      for (const f of readdirSync(dir).filter((x) => x.endsWith('.json'))) {
        const rec = readJson(join(dir, f))
        if (!rec) continue
        const id = text(rec.id) ?? f.slice(0, -5)
        if (Array.isArray(rec.apps) && rec.apps.includes(appId)) ids.add(id)
      }
    }
  } catch { /* no people folder */ }
  for (const e of evs ?? []) if (e.contact_id && e.app_id === appId) ids.add(e.contact_id)
  return [...ids].sort()
}

function factsRows(role) {
  const where = role.place ?? 'Not given'
  const pay = role.pay ?? 'Not given'
  const closeOn = role.closes ? onOf(role.closes) : null
  const closes = closeOn ? longDay(closeOn) : 'Not given'
  const when = dayWord(role.found?.on) ?? 'Not recorded'
  const phrase = role.found?.strategies ? `by your ${planWords(role.found.strategies)}` : VIA_PHRASE[role.found?.via ?? 'unknown'] ?? VIA_PHRASE.unknown
  const found = `${when}, ${phrase}`
  return [['Where', where], ['Pay', pay], ['Closes', closes], ['Found', found]]
}

/**
 * Plan 032 S4: a role whose application folder holds assess records but which has no timeline line and no inbox row
 * (for example, a check stopped at a gate before assess_commit). It is not in the Jobs tabs, but A job can open it:
 * its chain records are shown and a stopped step can be contested. With no assess record or fit file, the folder is
 * still a found role with nothing checked yet.
 */
function buildFolderRole(root, appId, loaded, now) {
  const s = syntheticRole(root, appId, { now })
  if (!s) return null
  const facts = assessData(root, appId, 'facts.json')
  const fit = readJson(join(appFolder(root, appId), 'fit.json'))
  const gates = assessData(root, appId, 'gates.json')
  const dir = join(appFolder(root, appId), 'assess')
  const hasCheck = Boolean(gates || facts || fit) || (existsSync(dir) && readdirSync(dir).some((f) => f.endsWith('.json')))
  const scoreData = assessData(root, appId, 'score.json')
  const failedGate = (gates?.gates ?? []).find((g) => g.gate === gates?.stopped_at && g.result === 'fail')
    ?? (gates?.gates ?? []).find((g) => g.result === 'fail')
    ?? null
  const stoppedAt = gates?.stopped_at ?? failedGate?.gate ?? null
  const company = s.company ?? null
  const roleTitle = s.role ?? null
  const firstSeenAt = validDay(appId.slice(0, 10)) ?? s.first_seen_at ?? null
  const url = s.url ?? sourceUrlFromPosting(root, appId) ?? null
  const found = { on: firstSeenAt, when: dayWord(firstSeenAt), via: 'unknown', via_label: FOUND_VIA_LABELS.unknown, source: null }
  const prof = profileFor(loaded.profiles, { profile: fit?.profile ?? scoreData?.profile ?? null, track: fit?.track ?? scoreData?.track ?? null, role: roleTitle ?? '', title: roleTitle ?? '' })
  const place = text(s.place) ?? placeOfFacts(facts) ?? null
  const pay = payOfFacts(facts, currencyFor(root)) ?? (fit?.pay ? String(fit.pay) : null)
  const closes = closesOf(root, appId, [], facts, now) ?? normCloses(fit?.closes ?? fit?.closing ?? null)
  const stage = hasCheck ? 'checked' : 'found'
  const flags = flagsOf({ root, app_id: appId, evs: [], scoreLine: null, stage, ended: null, closes, facts, gates, onHold: new Set(), saves: new Map(), now, inboxNote: null })
  const answer = stoppedAt
    ? oneLine(`Stopped at the ${gateLabel(stoppedAt).toLowerCase()} gate${failedGate?.detail ? `: ${failedGate.detail}` : ''}`, 180)
    : hasCheck ? 'Checked; no score is recorded yet.' : 'Not checked yet.'
  return {
    app_id: appId, company, role: roleTitle, url, first_seen_at: firstSeenAt,
    place, pay, closes, closes_when: closesWhen(closes, now),
    stage, stage_label: STAGE_LABEL[stage], stage_n: STAGE_N[stage], tab: 'new', ended: null,
    path: prof.id, path_name: prof.name,
    found, score: scoreData?.score ?? null, verdict: scoreData?.verdict ?? null,
    flags, facts, answer, state: answer,
    _events: [], _gates: gates, _facts: facts, _st: null, _inbox: false, _folder: true, _hasCheck: hasCheck,
  }
}

/**
 * The A job read: the row fields plus url, first_seen_at, the four facts, state, the assess chain (or older fit
 * step), story, applying, after and people. Read-only and tolerant of missing files, inbox or timeline; resolves a
 * derived inbox app_id. Throws only for a bad or unknown id.
 */
export function jobDetail(root, appId, { now = new Date() } = {}) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) throw new Error(`hj jobs: "${appId ?? ''}" is not a role id`)
  const ctxNow = now instanceof Date ? now : new Date(now)
  const loaded = loadRoles(root, ctxNow)
  let role = loaded.timelineRoles.find((r) => r.app_id === appId) ?? loaded.inboxRoles.find((r) => r.app_id === appId)
  if (!role) {
    // A derived inbox app_id whose role is already in the timeline by URL resolves to that role.
    const inbox = loaded.inboxAll.find((r) => r.app_id === appId || r.derived_id === appId)
    if (inbox?.url) {
      const key = urlKey(inbox.url)
      role = key ? loaded.timelineRoles.find((r) => r.url && urlKey(r.url) === key) : null
    }
  }
  if (!role) role = buildFolderRole(root, appId, loaded, ctxNow)
  if (!role) throw new Error(`hj jobs: no role ${appId} in the timeline or a watch inbox`)
  const row = rowOf(role)
  const offerAnswers = (() => { try { return readOfferAnswers(root) } catch { return {} } })()
  // Plan 042 S1: carry the one derived working state on the A job read too.
  let jobState = null
  const stateKey = loaded.families?.headOf?.get(role.app_id) ?? role.app_id
  try { jobState = readJobStates(root, { now: ctxNow, joined: true }).states.find((st) => st.app_id === stateKey) ?? null } catch { jobState = null }
  const base = {
    ...row,
    app_id: role.app_id,
    company: role.company,
    role: role.role,
    url: role.url,
    first_seen_at: role.first_seen_at,
    stage: role.stage,
    stage_label: role.stage_label,
    stage_n: role.stage_n,
    tab: role.tab,
    ended: role.ended,
    facts: factsRows(role),
    state: role.state,
    job_state: jobState?.state ?? null,
    job_next: jobState?.next ?? null,
    job_owner_agent: jobState?.owner_agent ?? null,
    people_work: (() => { try { return peopleWork(root, { appId: role.app_id, profile: role.path, profiles: loaded.profiles }) } catch { return null } })(),
    offer_answer: offerAnswerFor(loaded.families, offerAnswers, role.app_id),
  }
  if (role._inbox) {
    return {
      ...base,
      assess: null,
      story: storyOf(root, role, { now: ctxNow }),
      applying: null,
      after: [],
      linked: [],
      people: [],
      mail: [],
    }
  }
  const contests = contestedGates(root, role.app_id)
  const assess = assessSteps(root, role.app_id, role._events, loaded.profiles, role._gates, contests)
  const linkedFull = linkedOf(loaded, role.app_id)
  const story = storyOf(root, role, { now: ctxNow, linked: linkedFull })
  if (role._folder && role._hasCheck && story.length === 1) {
    story.push({ on: role.first_seen_at, when: dayWord(role.first_seen_at), text: role.flags?.some((f) => f.kind === 'stopped_at_gate') ? 'Checked: stopped at a gate' : 'Checked' })
  }
  return {
    ...base,
    assess,
    story,
    applying: applyingOf(root, role, { now: ctxNow }),
    after: afterOf(role),
    linked: linkedFull.map(({ _ts, ...l }) => l),
    people: peopleOf(root, role.app_id, role._stateEvents ?? role._events),
    mail: (role._familyIds ?? [role.app_id]).flatMap((id) => mailOf(root, id)).sort((a, b) => String(b.on ?? '').localeCompare(String(a.on ?? '')) || String(b.id ?? '').localeCompare(String(a.id ?? ''))),
  }
}

// Kept for tests and other readers that want the words without importing the rest.
export const stageLabel = (stage) => STAGE_LABEL[stage] ?? null
export const tabIds = () => [...TAB_IDS]
