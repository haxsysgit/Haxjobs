// The campaign timeline: validate, append, read, report.
// Append-only: this module never rewrites or reorders a line (AGENTS.md, Timeline).
// Event vocabulary: campaign/targeting.md §7, plus role/scored (the assess skill).
// The campaign id is not a constant: it comes from hax.person.json (campaign.id, Plan 007
// slice 3), so the same code serves a second person with a different campaign.
import { sameJobs } from './samejob.mjs'
import { brokenRules } from './person-rules.mjs'
import { readFileSync, appendFileSync, existsSync, statSync, openSync, readSync, closeSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { withLock } from './lock.mjs'
import { traceGate } from './trace.mjs'
import { labelsForLine } from './labels.mjs'
import { jobFamilies, joinFamilies } from './jobfamily.mjs'

export { jobFamilies, joinFamilies } from './jobfamily.mjs'

// Lines before this date were written by hand or by jq under older rules (by "claude", no
// model, fewer fields). They stay as written; only their structure is checked.
export const LEGACY_BEFORE = '2026-11-03T00:00:00Z'

// Plan 013.5 A4: from this time a role/scored or application/staged line names its employment profile (campaign
// profiles.json); an application/staged line no longer needs a track. Lines before it stand as written and are read
// through their track (hj/lib/profile.mjs profileOf).
export const PROFILE_FROM = '2026-11-26T18:00:00Z'
// Plan 015: from this moment a role/scored line comes from the assess chain and carries its class, parts, weights and
// ledger hash; null until the owner settles the replay and the cutover is set (slice 19). Tests pass assessFrom instead.
export const ASSESS_FROM = '2026-12-11T23:45:00Z'
// Plan 015 Part C: from this moment application/staged and application/submitted carry the pack hash. The owner set the
// cutover on 2026-12-11; slice 19 remains the skills and names. Tests can pass assessFrom/packFrom instead.
export const PACK_FROM = '2026-12-11T23:45:00Z'
// Plan 036: from this moment a submission must have its role/scored line and an application pack (folder with posting and
// send evidence). Earlier lines stand as written and are listed in campaign/data-exceptions.json; the audit makes any
// unlisted violation an error. Tests can pass submissionFrom to exercise the guard without the cutover.
export const SUBMISSION_FROM = '2026-12-17T16:00:00Z'
const PROFILED = new Set(['role/scored', 'application/staged'])

const oneOf = (...xs) => (v) => xs.includes(v) || `must be one of ${xs.join(', ')}`
const text = (v) => (typeof v === 'string' && v.trim() !== '') || 'must be non-empty text'
const utc = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(v)) || 'must be a UTC time like 2026-11-30T12:00:00Z'
const cid = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) || 'must look like YYYY-MM-DD-company-name (a contact id)'
const int = (lo, hi) => (v) => (Number.isInteger(v) && v >= lo && v <= hi) || `must be a whole number from ${lo} to ${hi}`
const num01 = (v) => (typeof v === 'number' && v >= 0 && v <= 1) || 'must be a number from 0 to 1'
const states = (v) => (Array.isArray(v) && v.length > 0 && v.every((s) => ['user_reported', 'document_reported', 'derived'].includes(s))) ||
  'must be a list of claim statuses (user_reported, document_reported, derived)'

// Required fields per event, each with its check. Other fields (note, reason, source,
// deadline, ...) are allowed and kept as given.
export const EVENTS = {
  'role/scored': { company: text, role: text, url: text, first_seen_at: text, verdict: oneOf('APPLY', 'MAYBE', 'SKIP'), score: int(0, 100) },
  // Plan 014 S5: a role found outside the employer's own system, read there. status is open, gone or changed; changes
  // is required when it is gone or changed, and says what differs or why the posting is gone.
  'role/traced': { url: text, status: oneOf('open', 'gone', 'changed'), checked_at: utc },
  'application/staged': { company: text, role: text, url: text, cv_variant: text, claim_states_used: states },
  'application/submitted': { submitted_at: text, treatment: oneOf('T1', 'T2', 'T3', 'T4'), source: text, first_seen_at: text },
  'outreach/sent': { channel: text, recipient_role: text, referenced_project: text, message_id: text },
  // Plan 011 slice 2 (owner, 2026-11-15): acknowledged, task (an exercise or test, with a deadline when it gives
  // one), intro_call (an initial or introductory call) and offer. "screen" is the older word for intro_call: old
  // lines keep it and it is still accepted.
  // Plan 013: "reply" is a person's answer to outreach (not to an application).
  'response/received': { kind: oneOf('acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer', 'no_response', 'screen', 'reply'), received_at: text },
  'interview/scheduled': { stage: oneOf('intro_call', 'technical', 'hiring_manager', 'final', 'other'), date: text, interviewer_role: text },
  // offer: they made one and it is open; accepted and declined: what the person said to it; rejection: they said no.
  'outcome/recorded': { outcome: oneOf('offer', 'accepted', 'declined', 'rejection', 'withdrawn', 'ghosted'), reason: text },
  'strategy/observed': { observation: text },
  // Plan 013.5 E: a role or contact put aside, and back (owner, 2026-11-23: "a term or mechanism for things that we can
  // put aside to not pollute our timelines and briefs"). Optional: until (a date the hold ends by itself).
  'hold/set': { reason: text },
  'hold/lifted': { reason: text },
  // Plan 013.5 G: a role saved to come back to, kept in view (owner, 2026-11-27: "saving roles is like a book mark for
  // apply later ... it could act as saving applications we filled halfway"). kind: apply_later or mid_fill. Optional:
  // by_date (come back by), filled_at (the fill record's time), and company, role, url, first_seen_at for a role saved
  // before it was scored. role/unsaved ends a save; sending the role ends it too.
  'role/saved': { reason: text, kind: oneOf('apply_later', 'mid_fill') },
  'role/unsaved': { reason: text },
  // A recruiter or company writes first about a role not applied to; the app_id is the role's own new id.
  'lead/received': { company: text, role: text, received_at: text },
  // A later line that says an earlier one was wrong: which line (its ts and event, same app_id), why, and either the
  // fields that are right (set) or that the line should not count at all (void: true). Nothing is edited.
  'timeline/corrected': { corrects_ts: text, corrects_event: text, reason: text },
  // Plan 013, the network: a person recorded with why they were picked, a request accepted, a contact closed, and a
  // referral a contact gave. The app_id of a contact's own lines is its contact_id; outreach/sent, response/received,
  // interview/scheduled and lead/received carry contact_id when a person is behind them.
  'contact/found': { contact_id: cid, found_via: oneOf('my_connection', 'company_people', 'people_search', 'post', 'public_source', 'owner', 'event', 'job_thread', 'funding_round'), kind: oneOf('hiring_manager', 'technical_lead', 'senior_engineer', 'founder', 'in_house_recruiter', 'agency_recruiter', 'other'), reason: text },
  'contact/connected': { contact_id: cid, connected_at: text },
  'contact/closed': { contact_id: cid, reason: text },
  'referral/received': { contact_id: cid, company: text, role: text, received_at: text },
  // Owner, 23 Dec 2026: one hiring can move to a new posting (a new recruitment system, a repost). Written on the newer
  // application, it names the earlier one (links_to), how they relate and why. continues: the same hiring goes on under
  // the new posting, so the earlier history (an interview, an offer) stands behind it. reposted: the same job advertised
  // again and applied to afresh. Readers show the link from both ends; a voided link is gone from both.
  'role/linked': { links_to: (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v)) || 'must be the earlier application\'s id, like YYYY-MM-DD-company-role', relation: oneOf('continues', 'reposted'), reason: text },
}

// Plan 035: the timeline's app_id key space holds roles, contacts, outreach-only targets and strategy notes. A role is
// an app_id with at least one job event; contact-only rows and notes are not roles. Brief, Jobs and the canonical state
// use this one set, so a strategy note can never be counted as a role in one place and excluded in another.
export const JOB_EVENTS = Object.freeze(new Set(['role/scored', 'application/staged', 'application/submitted', 'response/received', 'interview/scheduled', 'outcome/recorded', 'hold/set', 'hold/lifted', 'role/saved', 'role/unsaved', 'lead/received', 'referral/received']))

// Every event written from mail (Plan 011) says where it came from, so any line can be traced to its message.
export const MAIL_FIELDS = { message_id: text, account: text, from_domain: text, decided_by: text, confidence: num01 }

// Plan 015 A: a role/scored line's found_via (a contact/found line has its own list, above).
export const FOUND_VIA = /^(?:(?:feed|sweep|traverse|xray|board|agency|notice):[a-z0-9][a-z0-9_.-]*|owner|relative|outreach)$/
// Plan 014 S1: from this moment fit must say how a role was found, so no new line falls into "not recorded".
export const FOUND_VIA_FROM = '2026-11-30T21:00:00Z'
const FOUND_VIA_HELP = 'must be feed:<ats>, sweep:<ats>, traverse:<employer>, xray:<query id>, board:<board>, agency:<name>, notice:<source> (contracts-finder or find-a-tender), owner, relative or outreach (lower case, for example traverse:mitie)'

const TS = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/
const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

// The envelope is written by the timeline boundary (CLI or MCP), never by a caller's fields; a correction may not
// change it either (Plan 041 S0, P0-10).
export const ENVELOPE_FIELDS = Object.freeze(['ts', 'event', 'app_id', 'campaign_id', 'by', 'model', 'model_revision'])

// Optional fields each event may carry in addition to its required fields in EVENTS. A correction's "set" may change
// only fields its corrected event allows, so an arbitrary key cannot be merged into a line (Plan 041 S0, P0-10).
const EVENT_OPTIONAL_FIELDS = Object.freeze({
  'role/scored': ['profile', 'track', 'found_via', 'class', 'parts', 'weights_version', 'assess_sha', 'override', 'owner_words', 'source', 'source_verdict', 'source_rules', 'city', 'deadline', 'note', 'reason', 'skip_reason', 'open_questions', 'treatment'],
  'role/traced': ['changes', 'note', 'reason'],
  'application/staged': ['profile', 'track', 'cv_note', 'draft_sha', 'pack_sha', 'found_via', 'note', 'reason', 'treatment'],
  'application/submitted': ['submitted_time', 'pack_sha', 'schemes', 'note', 'reason', 'owner_words'],
  'outreach/sent': ['contact_id', 'kind', 'with_note', 'treatment', 'note', 'reason', 'source', 'subject', 'account', 'from_domain', 'decided_by', 'confidence'],
  // arrived_at: the moment the reply came, when it is known. received_at keeps the day the screens show.
  'response/received': ['arrived_at', 'contact_id', 'deadline', 'note', 'reason', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'interview/scheduled': ['contact_id', 'duration_minutes', 'location', 'note', 'reason', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'outcome/recorded': ['batch', 'note', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'strategy/observed': ['note', 'reason', 'source'],
  'hold/set': ['until', 'note'],
  'hold/lifted': ['note'],
  'role/saved': ['by_date', 'filled_at', 'company', 'role', 'url', 'first_seen_at', 'note'],
  'role/unsaved': ['note'],
  'lead/received': ['contact_id', 'note', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'timeline/corrected': [],
  'contact/found': ['connected', 'note', 'reason', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'contact/connected': ['note', 'reason'],
  'contact/closed': ['note'],
  'referral/received': ['note', 'reason', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
  'role/linked': ['note', 'source', 'subject', 'message_id', 'account', 'from_domain', 'decided_by', 'confidence'],
})
const CORRECTION_FIELDS = new Map(Object.keys(EVENTS).map((event) => [event, new Set([
  ...Object.keys(EVENTS[event]), ...(EVENT_OPTIONAL_FIELDS[event] ?? []), 'note', 'reason', 'source', 'deadline',
])]))

// Value checks for optional fields a correction may set, matching the checks validate() runs on a new line.
const SET_FIELD_CHECKS = {
  arrived_at: utc,
  deadline: (v) => /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?Z?)?$/.test(String(v)) || 'must be a date like 2026-11-20 or 2026-11-20T17:00Z',
  source_verdict: (v) => ['verified', 'plausible', 'suspect'].includes(v) || 'must be verified, plausible or suspect',
  submitted_time: (v) => TS.test(String(v)) || 'must be a UTC time like 2026-11-20T13:50:10Z (or "now" when the line is written right after Submit)',
  until: (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) || 'must be a date like 2026-12-01',
  contact_id: cid,
  found_via: (v) => FOUND_VIA.test(String(v)) || FOUND_VIA_HELP,
}

/** Problems with a correction's "set" for the corrected event's schema; empty means the keys and values are valid. */
function setProblems(correctsEvent, set) {
  const errs = []
  const known = CORRECTION_FIELDS.get(correctsEvent)
  if (!known) return [`corrects_event "${correctsEvent}" is not a known event (allowed: ${Object.keys(EVENTS).join(', ')})`]
  if (!set || typeof set !== 'object' || Array.isArray(set)) return ['set must be an object of fields to change']
  const protectedSet = ENVELOPE_FIELDS.filter((k) => Object.prototype.hasOwnProperty.call(set, k))
  if (protectedSet.length) errs.push(`set may not change protected envelope field(s): ${protectedSet.join(', ')}`)
  const arbitrary = Object.keys(set).filter((k) => !known.has(k) && !ENVELOPE_FIELDS.includes(k))
  if (arbitrary.length) errs.push(`set may not change ${arbitrary.join(', ')} for ${correctsEvent}: not a field of that event`)
  for (const [field, ok] of Object.entries(EVENTS[correctsEvent] ?? {})) {
    if (!Object.prototype.hasOwnProperty.call(set, field)) continue
    const r = ok(set[field])
    if (r !== true) errs.push(`set.${field} ${r}`)
  }
  for (const [field, ok] of Object.entries(SET_FIELD_CHECKS)) {
    if (!Object.prototype.hasOwnProperty.call(set, field)) continue
    if (Object.prototype.hasOwnProperty.call(EVENTS[correctsEvent] ?? {}, field)) continue
    const r = ok(set[field])
    if (r !== true) errs.push(`set.${field} ${r}`)
  }
  return errs
}

/**
 * Builds a new event at the CLI or MCP `timeline_add` boundary. The process sets the envelope; a caller's own fields
 * may not set or override any envelope field (Plan 041 S0, P0-10).
 */
export function boundaryEvent(envelope, fields = {}, where = 'timeline add') {
  if (fields === undefined || fields === null) fields = {}
  if (typeof fields !== 'object' || Array.isArray(fields)) throw new Error(`${where}: fields must be an object of the event's own fields`)
  const protectedSet = Object.keys(fields).filter((k) => ENVELOPE_FIELDS.includes(k))
  if (protectedSet.length) {
    throw new Error(`${where}: fields may not override protected envelope field(s): ${protectedSet.join(', ')}; the timeline sets ${ENVELOPE_FIELDS.join(', ')}, and refuses caller-supplied legacy timestamps before ${LEGACY_BEFORE}`)
  }
  return { ...envelope, ...fields }
}

/**
 * Returns a list of problems; empty means the event may go in the timeline. `campaignId` comes from the manifest;
 * `profiles`, when given, is the person's profile ids, and a line's profile must be one of them.
 */
export function validate(e, campaignId, { profiles = null, assessFrom = ASSESS_FROM, packFrom = PACK_FROM, aliases = [], corrected = null } = {}) {
  const errs = []
  if (!e || typeof e !== 'object' || Array.isArray(e)) return ['not a JSON object']
  if (typeof campaignId !== 'string' || campaignId.trim() === '') errs.push('the campaign id is missing (it comes from hax.person.json)')
  if (!TS.test(e.ts ?? '')) errs.push('ts must be a UTC time like 2026-11-04T09:00:00Z')
  if (!EVENTS[e.event]) errs.push(`unknown event "${e.event}" (allowed: ${Object.keys(EVENTS).join(', ')})`)
  if (!APP_ID.test(e.app_id ?? '')) errs.push('app_id must look like YYYY-MM-DD-company-role (lower case, hyphens)')
  const allowedIds = [campaignId, ...(Array.isArray(aliases) ? aliases : [])]
  if (!allowedIds.includes(e.campaign_id)) errs.push(`campaign_id must be "${campaignId}"${aliases?.length ? ` (or its alias ${aliases.map((x) => `"${x}"`).join(', ')})` : ''}`)
  if (!Number.isInteger(e.model_revision)) errs.push('model_revision must be a whole number')
  const legacy = TS.test(e.ts ?? '') && e.ts < LEGACY_BEFORE
  if (legacy) {
    if (!['claude', 'owner', 'agent'].includes(e.by)) errs.push('by must be claude, agent or owner')
    return errs
  }
  if (e.by !== 'agent' && e.by !== 'owner') errs.push('by must be "agent" or "owner"')
  if (typeof e.model !== 'string' || !e.model.trim()) errs.push('model must name the agent model (for example deepseek-flash), or "owner"')
  else if (e.by === 'owner' && e.model !== 'owner') errs.push('model must be "owner" when by is "owner"')
  else if (e.by === 'agent' && e.model === 'owner') errs.push('model must name the agent model when by is "agent"')
  for (const [field, ok] of Object.entries(EVENTS[e.event] ?? {})) {
    if (e[field] === undefined || e[field] === null) { errs.push(`${field} is required for ${e.event}`); continue }
    const r = ok(e[field])
    if (r !== true) errs.push(`${field} ${r}`)
  }
  if (e.arrived_at !== undefined && utc(e.arrived_at) !== true) errs.push(`arrived_at ${utc(e.arrived_at)}`)
  if (e.event === 'role/linked' && e.links_to === e.app_id) errs.push('links_to must name another application; a role cannot be linked to itself')
  // Plan 014 S5: a gone or changed trace must say what differs or why it is gone; an open one need not.
  if (e.event === 'role/traced' && ['gone', 'changed'].includes(e.status) && text(e.changes ?? '') !== true) {
    errs.push(`changes is required when role/traced is ${e.status}: say what differs or why the posting is gone`)
  }
  if (PROFILED.has(e.event)) {
    const ownerOverride = e.event === 'role/scored' && e.override === true && e.by === 'owner'
    if (e.ts >= PROFILE_FROM && !ownerOverride) {
      if (text(e.profile ?? '') !== true) errs.push(`profile is required for ${e.event} (from ${PROFILE_FROM}): the employment profile, from hj profile route`)
    } else if (e.event === 'application/staged' && text(e.track ?? '') !== true) errs.push('track is required for application/staged written before profiles')
  }
  if (e.profile !== undefined && Array.isArray(profiles) && !profiles.includes(e.profile)) errs.push(`profile "${e.profile}" is not one of ${profiles.join(', ')}`)
  // Plan 015: after the cutover a role/scored line carries what the chain decided, so a typed verdict and score cannot pass
  // timeline check. A correction of a verdict or score after it is the owner's alone.
  if (e.event === 'role/scored' && assessFrom && TS.test(e.ts ?? '') && e.ts >= assessFrom) {
    const ownerOverride = e.override === true && e.by === 'owner'
    if (!ownerOverride) {
      if (!['career', 'operator', 'hands-on', 'gig', 'scam', 'uncertain'].includes(e.class)) errs.push('class is required for role/scored after the assess cutover (career, operator, hands-on, gig, scam or uncertain)')
      if (!e.parts || typeof e.parts !== 'object' || Array.isArray(e.parts) || Object.keys(e.parts).length === 0) errs.push('parts is required for role/scored after the assess cutover (the points of each part)')
      if (text(e.weights_version ?? '') !== true) errs.push('weights_version is required for role/scored after the assess cutover')
    } else if (text(e.owner_words ?? '') !== true) errs.push('owner_words is required for an owner override after the assess cutover')
    if (text(e.assess_sha ?? '') !== true) errs.push('assess_sha is required for role/scored after the assess cutover (role/scored is written by hj assess commit)')
  }
  if (e.event === 'timeline/corrected' && assessFrom && TS.test(e.ts ?? '') && e.ts >= assessFrom && e.set && typeof e.set === 'object' && ('verdict' in e.set || 'score' in e.set) && e.by !== 'owner') {
    errs.push('a correction of verdict or score after the assess cutover must be by owner')
  }
  if ((e.event === 'application/staged' || e.event === 'application/submitted') && packFrom && TS.test(e.ts ?? '') && e.ts >= packFrom) {
    if (text(e.pack_sha ?? '') !== true) errs.push('pack_sha is required for ' + e.event + ' after the pack cutover (written by hj pack commit)')
  }
  if (e.source === 'mail') {
    for (const [field, ok] of Object.entries(MAIL_FIELDS)) {
      if (e[field] === undefined || e[field] === null) { errs.push(`${field} is required for an event from mail`); continue }
      const r = ok(e[field])
      if (r !== true) errs.push(`${field} ${r}`)
    }
    if (typeof e.account === 'string' && e.account.includes('@')) errs.push('account must be a label such as "apply", never an address')
  }
  // Plan 013: a person behind any line is named by contact id; an outreach line says what kind it was.
  if (e.contact_id !== undefined && cid(e.contact_id) !== true) errs.push(`contact_id ${cid(e.contact_id)}`)
  if (e.event === 'outreach/sent' && e.kind !== undefined && !['connection_request', 'message', 'email', 'comment'].includes(e.kind)) errs.push('kind must be one of connection_request, message, email, comment')
  // Plan 015 A: how a role was found, so the report can count calls per way in.
  if (e.event === 'role/scored' && e.found_via !== undefined && !FOUND_VIA.test(String(e.found_via))) errs.push(`found_via ${FOUND_VIA_HELP}`)
  else if (e.event === 'role/scored' && e.found_via === undefined && e.ts >= FOUND_VIA_FROM) errs.push(`found_via is required for role/scored (from ${FOUND_VIA_FROM}): how the role was found; it ${FOUND_VIA_HELP}`)
  // Plan 012: when a line carries the posting check's verdict, it must be one of the three.
  if (e.source_verdict !== undefined && !['verified', 'plausible', 'suspect'].includes(e.source_verdict)) errs.push('source_verdict must be verified, plausible or suspect')
  if (e.deadline !== undefined && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?Z?)?$/.test(String(e.deadline))) errs.push('deadline must be a date like 2026-11-20 or 2026-11-20T17:00Z')
  // Many roles of one title at one employer are told apart in mail by when each was sent (2026-11-26): the moment Submit
  // was pressed, which a line written later for a batch does not show.
  if (e.submitted_time !== undefined && !TS.test(String(e.submitted_time))) errs.push('submitted_time must be a UTC time like 2026-11-20T13:50:10Z (or "now" when the line is written right after Submit)')
  if (e.until !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(String(e.until))) errs.push('until must be a date like 2026-12-01')
  if (e.event === 'timeline/corrected') {
    const hasSet = e.set && typeof e.set === 'object' && !Array.isArray(e.set) && Object.keys(e.set).length > 0
    if (!hasSet && e.void !== true) errs.push('timeline/corrected needs the right fields in "set" or "void": true')
    if (e.set !== undefined && e.set !== null && !hasSet && (typeof e.set !== 'object' || Array.isArray(e.set))) errs.push('set must be an object of fields to change')
    if (!EVENTS[e.corrects_event]) errs.push(`corrects_event must be a known event (allowed: ${Object.keys(EVENTS).join(', ')})`)
    else if (e.corrects_event === 'timeline/corrected') errs.push('a correction cannot correct another correction')
    else {
      const sErrs = hasSet ? setProblems(e.corrects_event, e.set) : []
      errs.push(...sErrs)
      // The merged corrected event must pass the same checks as a new line, including required fields and cutovers.
      if (corrected && hasSet && e.void !== true && !sErrs.length) {
        const merged = { ...corrected, ...e.set }
        for (const m of validate(merged, campaignId, { profiles, assessFrom, packFrom, aliases })) errs.push(`corrected event: ${m}`)
      }
    }
  }
  return errs
}

/** Reads every line. CRLF endings are fine; a line that is not JSON is reported, not dropped. */
export function readTimeline(path) {
  const raw = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const events = [], bad = []
  raw.split('\n').forEach((line, i) => {
    const l = line.replace(/\r$/, '').replace(/^﻿/, '')
    if (!l.trim()) return
    try { events.push(JSON.parse(l)) } catch (err) { bad.push({ line: i + 1, error: `not valid JSON: ${err.message}` }) }
  })
  return { events, bad }
}

/** Checks the whole timeline without changing it. */
export function check(path, campaignId, { assessFrom = ASSESS_FROM, packFrom = PACK_FROM, aliases = [] } = {}) {
  const raw = existsSync(path) ? readFileSync(path, 'utf8') : ''
  const errors = [], legacy = { lines: 0 }
  let lines = 0
  const items = []
  raw.split('\n').forEach((line, i) => {
    const l = line.replace(/\r$/, '')
    if (!l.trim()) return
    lines++
    try { items.push({ line: i + 1, event: JSON.parse(l.replace(/^﻿/, '')) }) }
    catch (err) { items.push({ line: i + 1, error: `not valid JSON: ${err.message}` }) }
  })
  const parsed = items.filter((it) => it.event !== undefined).map((it) => it.event)
  for (const it of items) {
    if (it.error) { errors.push({ line: it.line, error: it.error }); continue }
    const e = it.event
    // Plan 041 S0, P0-10: check a correction together with the line it corrects, so its merged fields are validated
    // like a new line (keys, required fields and cutover checks).
    const corrected = e && e.event === 'timeline/corrected'
      ? parsed.find((x) => x && x.app_id === e.app_id && x.ts === e.corrects_ts && x.event === e.corrects_event) ?? null
      : null
    const errs = validate(e, campaignId, { assessFrom, packFrom, aliases, corrected })
    if (errs.length) errors.push({ line: it.line, app_id: e.app_id, event: e.event, error: errs.join('; ') })
    else if (e.ts < LEGACY_BEFORE) legacy.lines++
  }
  return { path, lines, legacy: legacy.lines, errors }
}

const same = (a, b) => {
  const strip = ({ ts, labels, ...rest }) => JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]))
  return strip(a) === strip(b)
}

function endsWithNewline(path) {
  const size = existsSync(path) ? statSync(path).size : 0
  if (size === 0) return true
  const fd = openSync(path, 'r')
  const b = Buffer.alloc(1)
  readSync(fd, b, 0, 1, size - 1)
  closeSync(fd)
  return b[0] === 0x0a
}

/**
 * Validates the event and appends it as one UTF-8 line ending in LF. Throws (and writes
 * nothing) if the event is invalid or repeats the role's latest event field for field.
 * `campaignId`, from the manifest, is the only campaign id this timeline accepts.
 * Returns the line written (without its newline). With { dryRun: true } it runs every check
 * and returns the line it would write, but writes nothing (Plan 005.5).
 */
export function append(path, e, { dryRun = false, campaignId, profiles = null, assessFrom = ASSESS_FROM, packFrom = PACK_FROM, submissionFrom = SUBMISSION_FROM, verifyAssess = null, verifyPack = null, aliases = [] } = {}) {
  if (e && e.event === 'application/submitted' && e.submitted_time === 'now') e = { ...e, submitted_time: e.ts }
  // What the owner reports is the owner's line whichever agent typed it (2026-12-01 eval: hold_set and save_role with
  // by owner were refused for the agent's model name in every run). The rule still holds for lines already written.
  if (e && e.by === 'owner' && e.model !== 'owner') e = { ...e, model: 'owner' }
  // Plan 041 S0, P0-10: new lines must pass the current checks. Historical legacy rows stay read-only and are still
  // read and audited as before; a caller cannot backdate a new line into the legacy branch to skip them.
  if (e && typeof e.ts === 'string' && e.ts < LEGACY_BEFORE) {
    throw new Error(`timeline: event refused, nothing written: ts ${e.ts} is before ${LEGACY_BEFORE}; new lines must pass the current checks (historical legacy lines stay read-only)`)
  }
  const target = e && e.event === 'timeline/corrected'
    ? readTimeline(path).events.find((x) => x.app_id === e.app_id && x.ts === e.corrects_ts && x.event === e.corrects_event) ?? null
    : null
  const errs = validate(e, campaignId, { profiles, assessFrom, packFrom, aliases, corrected: target })
  if (errs.length) throw new Error(`timeline: event refused, nothing written: ${errs.join('; ')}`)
  // A verifier belongs to the cutover: a line written before it is legacy, not a failure of the new chain.
  const after = (from) => !from || (typeof e?.ts === 'string' && e.ts >= from)
  if (verifyAssess && e && e.event === 'role/scored' && after(assessFrom)) verifyAssess(e)
  if (verifyPack && e && (e.event === 'application/staged' || e.event === 'application/submitted') && after(packFrom)) verifyPack(e)
  // Plan 041 S0, P0-10: a correction that merges cleanly into a post-cutover line reruns the same verifiers as a new
  // line. The owner's own correction is accepted as an override, as an owner override line is.
  if (target && e.set && typeof e.set === 'object' && !Array.isArray(e.set) && e.void !== true) {
    const merged = { ...target, ...e.set }
    const mergedAfter = (from) => !from || (typeof merged.ts === 'string' && merged.ts >= from)
    if (verifyAssess && merged.event === 'role/scored' && mergedAfter(assessFrom)) {
      const verifyEvent = e.by === 'owner'
        ? { ...merged, override: true, by: 'owner', model: 'owner', owner_words: merged.owner_words ?? (typeof e.reason === 'string' ? e.reason : '') }
        : merged
      verifyAssess(verifyEvent)
    }
    if (verifyPack && (merged.event === 'application/staged' || merged.event === 'application/submitted') && mergedAfter(packFrom)) verifyPack(merged)
  }
  const write = () => {
    const { events } = readTimeline(path)
    // Plan 036: a submission can never outrun its score or its pack. This applies from the cutover; earlier lines stand
    // as written and are listed in campaign/data-exceptions.json for the audit (no invented scores or packs).
    const guardSubmission = !submissionFrom || (typeof e?.ts === 'string' && e.ts >= submissionFrom)
    if (guardSubmission && e && (e.event === 'application/staged' || e.event === 'application/submitted')) {
      const eff = effective(events)
      if (!eff.some((x) => x.app_id === e.app_id && x.event === 'role/scored')) {
        throw new Error(`timeline: ${e.event} refused for ${e.app_id}: no role/scored line exists for this role; score the role first; nothing written`)
      }
      const appDir = join(dirname(path), 'applications', e.app_id)
      let entries = []
      try { entries = existsSync(appDir) && statSync(appDir).isDirectory() ? readdirSync(appDir) : [] } catch { entries = [] }
      if (!entries.length) {
        throw new Error(`timeline: ${e.event} refused for ${e.app_id}: no application folder with a pack at campaign/applications/${e.app_id}; pack the role first; nothing written`)
      }
      if (e.event === 'application/submitted') {
        const hasPosting = existsSync(join(appDir, 'posting.md'))
        const hasSend = existsSync(join(appDir, 'SEND.md')) || (existsSync(join(appDir, 'send')) && statSync(join(appDir, 'send')).isDirectory() && readdirSync(join(appDir, 'send')).length > 0)
        if (!hasPosting || !hasSend) {
          throw new Error(`timeline: application/submitted refused for ${e.app_id}: the application folder lacks pack evidence (posting.md and send/ or SEND.md); pack the role before submitting; nothing written`)
        }
      }
    }
    // Plan 014 S5: a plausible role may be staged only once a trace written after its score says it is open there.
    if (e.event === 'application/staged') {
      const gate = traceGate(events, e.app_id)
      if (!gate.ok) throw new Error(`timeline: ${gate.error}; nothing written`)
    }
    // One vacancy is one job: a new name for a job that is still open is refused where it is first written down, and a
    // second application to it is refused before it is sent. One that ended and opened again is linked, on purpose.
    if (e.app_id && e.url && e.event !== 'timeline/corrected' && !events.some((x) => x.app_id === e.app_id)) {
      const twins = sameJobs(events, e.url, { not: e.app_id, role: e.role })
      const open = twins.length ? roleStates(events, new Date(e.ts)).find((r) => twins.includes(r.app_id) && r.state !== 'closed') : null
      if (open) throw new Error(`timeline: this is the same vacancy as ${open.app_id}, which is already in this search (${open.state.replace('_', ' ')}); carry on with that one; nothing written`)
    }
    // A must about jobs stops one being called worth going for; the person can still choose it themselves.
    if (e.event === 'role/scored' && e.by !== 'owner' && e.verdict !== 'SKIP') {
      const broken = brokenRules(dirname(dirname(path)), { work: 'find', text: [e.role, e.company, e.city].filter(Boolean).join(', ') })
      if (broken.length) throw new Error(`timeline: the person's rule: ${broken.join(' ')} Score it SKIP with that as the reason; nothing written`)
    }
    if (e.event === 'application/staged') {
      const known = effective(events).filter((x) => x.app_id === e.app_id && x.url).at(-1)
      const url = e.url ?? known?.url
      const linked = new Set(linksOf(events, e.app_id).map((l) => l.app_id))
      const sent = url ? sameJobs(events, url, { not: e.app_id, role: e.role ?? known?.role }).filter((id) => !linked.has(id) && effective(events).some((x) => x.app_id === id && x.event === 'application/submitted')) : []
      if (sent.length) throw new Error(`timeline: the person already applied for this vacancy as ${sent[0]}; if the employer opened it again, link the two first (role/linked, relation reposted, with the reason); nothing written`)
    }
    const last = events.filter((x) => x.app_id === e.app_id).at(-1)
    if (last && same(last, e)) throw new Error(`timeline: duplicate of the latest ${e.event} for ${e.app_id}; nothing written`)
    // Log once (Plan 011): a message already behind a line makes no second one.
    if (e.source === 'mail' && events.some((x) => x.source === 'mail' && x.message_id === e.message_id)) {
      throw new Error(`timeline: message ${e.message_id} is already logged; nothing written`)
    }
    if (e.event === 'role/linked') {
      for (const id of [e.app_id, e.links_to]) {
        if (!events.some((x) => x.app_id === id)) throw new Error(`timeline: role/linked refused: no line for ${id} in the timeline; record the role first; nothing written`)
      }
      if (linksOf(events, e.app_id).some((l) => l.app_id === e.links_to)) throw new Error(`timeline: ${e.app_id} is already linked to ${e.links_to}; void the old link first to change it; nothing written`)
    }
    if (e.event === 'timeline/corrected' && !events.some((x) => x.app_id === e.app_id && x.ts === e.corrects_ts && x.event === e.corrects_event)) {
      throw new Error(`timeline: no ${e.corrects_event} at ${e.corrects_ts} for ${e.app_id} to correct; nothing written`)
    }
    // Plan 048: the line says which strategy asked for it, or that none is known. A missing label never refuses a fact.
    const labels = e.labels ?? labelsForLine(path, e)
    const line = JSON.stringify(labels ? { ...e, labels } : e)
    if (dryRun) return line
    appendFileSync(path, (endsWithNewline(path) ? '' : '\n') + line + '\n', 'utf8')
    return line
  }
  // Two agents may add at once (Plan 009 slice 3): the read, the duplicate check and the write are
  // one step under the timeline's lock. A rehearsal writes nothing, so it takes no lock.
  return dryRun ? write() : withLock(path, write)
}

/**
 * The events as they stand once corrections are applied: a corrected line takes its "set" fields, a voided one is
 * left out, and the correction lines themselves are not events of the role. The file is never changed.
 */
export function effective(events) {
  const fixes = new Map()
  for (const c of events) {
    if (!c || c.event !== 'timeline/corrected') continue
    const key = `${c.app_id}|${c.corrects_ts}|${c.corrects_event}`
    const fix = fixes.get(key) ?? { set: {}, void: false }
    // Plan 041 S0, P0-10: never merge an arbitrary or protected field. Only a set whose keys and values are valid for
    // the corrected event's schema is applied, so a raw or hand-edited correction cannot reach a reader unchecked.
    if (c.set !== undefined && c.corrects_event !== 'timeline/corrected' && !setProblems(c.corrects_event, c.set).length) {
      Object.assign(fix.set, c.set)
    }
    if (c.void === true) fix.void = true
    fixes.set(key, fix)
  }
  const out = []
  for (const e of events) {
    if (e.event === 'timeline/corrected') continue
    const fix = fixes.get(`${e.app_id}|${e.ts}|${e.event}`)
    if (fix?.void) continue
    if (fix && Object.keys(fix.set).length) out.push({ ...e, ...fix.set, corrected: true })
    else out.push(e)
  }
  return byArrival(out)
}

/** When a reply came: its exact time when known, the end of its day when it was written down later, else its line's time. */
const arrivalOf = (e) => e.arrived_at ?? (/^\d{4}-\d{2}-\d{2}/.test(e.received_at ?? '') && e.received_at.slice(0, 10) < e.ts.slice(0, 10) ? `${e.received_at.slice(0, 10)}T23:59:59Z` : e.ts)

/** Replies written down late take their place among the role's lines by when they came, so "the latest reply" is true. */
function byArrival(events) {
  const out = [...events]
  for (const e of events) {
    if (e.event !== 'response/received' || typeof e.ts !== 'string') continue
    const came = arrivalOf(e)
    if (came >= e.ts) continue
    const at = out.indexOf(e)
    const before = out.findIndex((x, i) => i < at && x.app_id === e.app_id && (x.event === 'response/received' ? arrivalOf(x) : x.ts) > came)
    if (before >= 0) { out.splice(at, 1); out.splice(before, 0, e) }
  }
  return out
}

/**
 * The applications linked to one (role/linked, corrections applied), from both ends: direction "from" when this one carries
 * on from the other (the link was written on this one), "to" when the other carries this one on.
 */
export function linksOf(events, appId) {
  const out = []
  for (const e of effective(events)) {
    if (e.event !== 'role/linked') continue
    if (e.app_id === appId) out.push({ app_id: e.links_to, relation: e.relation, direction: 'from', reason: e.reason, ts: e.ts })
    else if (e.links_to === appId) out.push({ app_id: e.app_id, relation: e.relation, direction: 'to', reason: e.reason, ts: e.ts })
  }
  return out
}

/**
 * The day a role's 72 hours to send start: the day it was first seen, or later when it carries on an earlier application
 * (role/linked continues), since the employer moved the hiring that day. `evs` are the role's own lines.
 */
export function sendClockDay(evs, seenDay) {
  const link = (evs ?? []).filter((e) => e && e.event === 'role/linked' && e.relation === 'continues' && TS.test(e.ts ?? '')).map((e) => e.ts.slice(0, 10)).sort().at(-1)
  return link && (!seenDay || link > seenDay) ? link : seenDay
}

/** The applications carried on in a newer one (role/linked continues, corrections applied): the older ids, each to its newer id. */
export function carriedOn(events) {
  const out = new Map()
  for (const e of effective(events)) if (e.event === 'role/linked' && e.relation === 'continues') out.set(e.links_to, e.app_id)
  return out
}

/**
 * The effective timeline with every application carried on in a newer one moved onto the newer application (one
 * hiring, one job). The newest application keeps its own id; a moved line carries `carried_from` so a view can name
 * the earlier application. Use this for every current-job view; leave the raw records for evidence and history.
 */
export function joinedEvents(events) {
  const eff = effective(events)
  return joinFamilies(eff, jobFamilies(eff))
}

/** Latest event per role, as in the AGENTS.md jq query (ties: the later line wins). Corrections applied. */
export function inFlight(events) {
  events = effective(events)
  const latest = new Map()
  for (const e of events) {
    const cur = latest.get(e.app_id)
    if (!cur || e.ts >= cur.ts) latest.set(e.app_id, e)
  }
  return [...latest.values()]
    .sort((a, b) => (a.app_id < b.app_id ? -1 : a.app_id > b.app_id ? 1 : 0))
    .map(({ app_id, event, ts }) => ({ app_id, event, ts }))
}

const HOUR = 3600e3

// A reply, an interview or an outcome after a hold puts the role back in view: what the employer sends is never hidden.
const ANSWERED = new Set(['response/received', 'interview/scheduled', 'outcome/recorded', 'lead/received', 'referral/received'])
/** The ids (roles or contacts) on hold now: latest hold/set not lifted, not past its until, not answered since. */
export function heldIds(events, now = new Date()) {
  const last = new Map(), answered = new Map()
  for (const e of effective(events)) {
    if (e.event === 'hold/set' || e.event === 'hold/lifted') { const c = last.get(e.app_id); if (!c || e.ts >= c.ts) last.set(e.app_id, e) }
    else if (ANSWERED.has(e.event)) { const t = answered.get(e.app_id); if (!t || e.ts > t) answered.set(e.app_id, e.ts) }
  }
  const today = now.toISOString().slice(0, 10)
  const out = new Set()
  for (const [id, e] of last) {
    if (e.event !== 'hold/set') continue
    if (e.until && e.until <= today) continue
    if ((answered.get(id) ?? '') > e.ts) continue
    out.add(id)
  }
  return out
}
/**
 * The roles saved now (Plan 013.5 G), each with its latest role/saved line: saved and not unsaved since, and not sent
 * or closed since. A hold over a save is the hold's business (roleStates shows it as held).
 */
export function savedLines(events) {
  const last = new Map(), ended = new Map()
  for (const e of effective(events)) {
    if (e.event === 'role/saved' || e.event === 'role/unsaved') { const c = last.get(e.app_id); if (!c || e.ts >= c.ts) last.set(e.app_id, e) }
    else if (e.event === 'application/submitted' || e.event === 'outcome/recorded') { const t = ended.get(e.app_id); if (!t || e.ts > t) ended.set(e.app_id, e.ts) }
  }
  const out = new Map()
  for (const [id, e] of last) if (e.event === 'role/saved' && !((ended.get(id) ?? '') >= e.ts)) out.set(id, e)
  return out
}
const savedOf = (e) => ({ kind: e.kind, reason: e.reason, since: e.ts, by_date: e.by_date ?? null, filled_at: e.filled_at ?? null, by: e.by })
const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00Z` : s)

/**
 * Roles scored APPLY or MAYBE (by their latest score) and not yet submitted, with the
 * deadline first_seen_at + 72 hours (targeting §6). Split into overdue and open.
 */
export function status(events, now = new Date(), { contactIds = null } = {}) {
  events = effective(events)
  const isContact = (id) => contactIds instanceof Set ? contactIds.has(id) : Array.isArray(contactIds) ? contactIds.includes(id) : false
  const roles = new Map()
  for (const e of events) {
    const r = roles.get(e.app_id) ?? { app_id: e.app_id, events: [] }
    r.events.push(e)
    roles.set(e.app_id, r)
  }
  const overdue = [], open = [], held = [], saved = []
  const onHold = heldIds(events, now)
  const saves = savedLines(events)
  for (const r of roles.values()) {
    if (isContact(r.app_id)) continue
    if (!r.events.some((e) => JOB_EVENTS.has(e.event))) continue
    const kinds = new Set(r.events.map((e) => e.event))
    if (onHold.has(r.app_id)) { held.push(r.app_id); continue }
    if (kinds.has('application/submitted') || kinds.has('outcome/recorded')) continue
    if (saves.has(r.app_id)) { saved.push({ app_id: r.app_id, ...savedOf(saves.get(r.app_id)) }); continue }
    const score = r.events.filter((e) => e.event === 'role/scored').at(-1)
    if (!score || !['APPLY', 'MAYBE'].includes(score.verdict)) continue
    const seen = sendClockDay(r.events, day(r.events.map((e) => e.first_seen_at).find(Boolean) ?? r.app_id.slice(0, 10)))
    const start = Date.parse(day(seen))
    if (Number.isNaN(start)) continue
    const due = new Date(start + 72 * HOUR).toISOString().replace('.000Z', 'Z')
    const row = { app_id: r.app_id, company: score.company, role: score.role, verdict: score.verdict, score: score.score, track: score.track ?? null, profile: score.profile ?? null, latest: r.events.at(-1).event, due }
    ;(Date.parse(due) < now.getTime() ? overdue : open).push(row)
  }
  const byDue = (a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0)
  return { overdue: overdue.sort(byDue), open: open.sort(byDue), held: held.sort(), saved: saved.sort((a, b) => a.app_id.localeCompare(b.app_id)) }
}

const SENT = new Set(['application/submitted'])
const REPLY = new Set(['interview/scheduled'])
/**
 * Every role in one plain state (Plan 012.6), corrections applied: closed (an outcome), replied (a reply other than an
 * acknowledgement, or an interview), waiting (sent, no reply yet), to_send (scored APPLY or MAYBE, not sent), skipped
 * (scored SKIP), held (put aside, Plan 013.5 E), saved (kept to come back to, Plan 013.5 G), other (a lead or outreach with no
 * score). Each row carries what the next step needs.
 */
export function roleStates(events, now = new Date(), { contactIds = null, joined = false } = {}) {
  events = effective(events)
  // Plan (26 December 2026): one hiring is one job. `joined` folds every `role/linked continues` chain onto its
  // newest application, so a current-state read does not count an older application as a second job or miss the
  // history (an interview, an offer) recorded on it.
  if (joined) events = joinFamilies(events, jobFamilies(events))
  const onHold = heldIds(events, now)
  const isContact = (id) => contactIds instanceof Set ? contactIds.has(id) : Array.isArray(contactIds) ? contactIds.includes(id) : false
  const saves = savedLines(events)
  const roles = new Map()
  for (const e of events) { const r = roles.get(e.app_id) ?? []; r.push(e); roles.set(e.app_id, r) }
  const out = []
  for (const [app_id, evs] of roles) {
    if (isContact(app_id)) continue // a known contact record (Plan 013), not a role
    if (evs.every((e) => e.contact_id !== undefined)) continue // a person (Plan 013), not a role
    if (!evs.some((e) => JOB_EVENTS.has(e.event))) continue // a strategy note or outreach-only row, not a role
    const kinds = new Set(evs.map((e) => e.event))
    const score = evs.filter((e) => e.event === 'role/scored').at(-1)
    const sent = evs.filter((e) => SENT.has(e.event)).at(-1)
    const replies = evs.filter((e) => (e.event === 'response/received' && e.kind !== 'acknowledged' && e.kind !== 'no_response') || REPLY.has(e.event))
    // Plan 035: an offer is heard back, not closed. What closes a role is the latest thing heard: a non-offer outcome,
    // or a rejection reply. A later offer (outcome or reply) overrides an earlier rejection; a later rejection closes.
    const heard = evs.filter((e) => (e.event === 'response/received' && !['acknowledged', 'no_response'].includes(e.kind)) || REPLY.has(e.event) || e.event === 'outcome/recorded')
    const lastHeard = heard.at(-1) ?? null
    const offer = heard.some((e) => (e.event === 'outcome/recorded' && e.outcome === 'offer') || (e.event === 'response/received' && e.kind === 'offer'))
    const closed = lastHeard
      ? lastHeard.event === 'outcome/recorded' ? lastHeard.outcome !== 'offer' : (lastHeard.event === 'response/received' && lastHeard.kind === 'rejection')
      : false
    const seen = evs.map((e) => e.first_seen_at).find(Boolean) ?? app_id.slice(0, 10)
    const start = Date.parse(day(seen))
    const due = Number.isNaN(start) ? null : new Date(start + 72 * HOUR).toISOString().replace('.000Z', 'Z')
    const save = saves.get(app_id)
    const state = closed ? 'closed' : onHold.has(app_id) ? 'held' : (replies.length || offer) ? 'replied' : sent ? 'waiting'
      : save ? 'saved' : score && ['APPLY', 'MAYBE'].includes(score.verdict) ? 'to_send' : score?.verdict === 'SKIP' ? 'skipped' : 'other'
    // A saved role is not held to the 72 hours: the owner chose to come back to it, by its by_date when it gives one.
    const until = state === 'saved' ? (save.by_date ? `${save.by_date}T23:59:00Z` : null) : due
    const first = evs.find((e) => e.company)
    out.push({
      app_id, state, verdict: score?.verdict ?? null, score: score?.score ?? null, track: score?.track ?? null, profile: score?.profile ?? null,
      company: score?.company ?? first?.company ?? null, role: score?.role ?? first?.role ?? null, url: score?.url ?? first?.url ?? null,
      // Plan 014 S5: how the role's source was checked, and whether it is already staged (the trace gate's two facts).
      source_verdict: score?.source_verdict ?? null, staged: kinds.has('application/staged'),
      due: until, overdue: state === 'to_send' && due !== null && Date.parse(due) < now.getTime(),
      saved: state === 'saved' ? savedOf(save) : null,
      sent_at: sent ? (sent.submitted_at ?? sent.ts) : null, reply: replies.at(-1) ?? null, latest: evs.at(-1),
      // The booked date stays with the role when a reply is logged after it (Anabas, 2026-11-30).
      interview_at: evs.filter((e) => e.event === 'interview/scheduled').at(-1)?.date ?? null,
    })
  }
  return out.sort((a, b) => (a.app_id < b.app_id ? -1 : 1))
}

export const STATES = ['to_send', 'waiting', 'replied', 'saved', 'held', 'skipped', 'closed', 'other']
const STATUS_CAP = 30
/**
 * The state of the roles named (tidy, 2026-12-01: one job, and never the whole timeline at once, which was 81,000
 * characters). With no filter: counts by state and a hint. app_id gives one role with its events; url answers "is this
 * posting already in the timeline?"; company and state give the matching rows, the first 30.
 */
export function roleStatus(events, { app_id = null, url = null, company = null, state = null, contactIds = null } = {}, now = new Date()) {
  if (state && !STATES.includes(state)) throw new Error(`state must be one of ${STATES.join(', ')}`)
  const rows = roleStates(events, now, { contactIds })
  const counts = Object.fromEntries(STATES.map((s) => [s, 0]))
  for (const r of rows) counts[r.state]++
  counts.overdue = rows.filter((r) => r.overdue).length
  if (!app_id && !url && !company && !state) return { counts, hint: 'name an app_id, url, company or state to see those roles' }
  const want = (v) => String(v ?? '').trim().toLowerCase()
  const match = rows.filter((r) => (!app_id || r.app_id === app_id) && (!url || want(r.url) === want(url))
    && (!company || want(r.company).includes(want(company))) && (!state || r.state === state))
  const slim = ({ app_id, state, verdict, score, profile, company, role, url, due, overdue, sent_at, reply, latest }) =>
    ({ app_id, state, verdict, score, profile, company, role, url, due: ['to_send', 'saved'].includes(state) ? due : null, overdue, sent_at, reply: reply ? { event: reply.event, kind: reply.kind ?? null, ts: reply.ts } : null, latest: { event: latest.event, ts: latest.ts } })
  const out = match.slice(0, STATUS_CAP).map((r) => (app_id ? { ...slim(r), links: linksOf(events, r.app_id), events: effective(events).filter((e) => e.app_id === r.app_id) } : slim(r)))
  return { counts, roles: out, ...(match.length > STATUS_CAP ? { more: match.length - STATUS_CAP, hint: 'narrow it with company or app_id' } : {}) }
}
