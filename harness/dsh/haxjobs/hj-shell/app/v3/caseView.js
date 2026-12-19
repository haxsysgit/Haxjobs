// Plan 039: the hiring case on A job and the recruiter leads on For you. Pure shaping only: every word comes from the
// read (hiring_case, case_ready, lead), missing fields stay empty, source links must be http(s), and no em dashes.
import { safeUrl, whenText } from '../jobs.js'

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanMultiline = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '')
const asList = (v) => (Array.isArray(v) ? v : [])

/** The readiness words for the case chip and the lead card. The state always travels with the words, never colour alone. */
export const READINESS_WORDS = Object.freeze({
  ready: 'Ready for you to name',
  needs_audit: 'Needs audit',
  needs_critic: 'Needs critic',
  needs_full_case: 'Needs full case',
  not_pursuing: 'Not pursuing',
  no_case: 'No case yet',
  case_invalid: 'Case needs fixing',
  audit_failed: 'Audit failed',
  critic_reject: 'Critic did not advance',
})

export function readinessWord(state) {
  const key = clean(state)
  if (!key) return READINESS_WORDS.no_case
  return READINESS_WORDS[key] || 'Case needs a look'
}

/** Tone only supports the words: ready is good, nothing yet or put aside is quiet, everything else wants work. */
export function readinessTone(state) {
  const key = clean(state)
  if (key === 'ready') return 'ok'
  if (key === 'no_case' || key === 'not_pursuing') return 'muted'
  return 'warn'
}

const TIER_WORDS = Object.freeze({ full: 'Full case', quick: 'Quick case' })
const DECISION_WORDS = Object.freeze({ pursue: 'Pursue', hold: 'Hold', set_aside: 'Set aside' })

/** A channel as a person reads it: mail is Email, linkedin is LinkedIn, anything else keeps its own word. */
export function channelWord(channel) {
  const key = clean(channel).toLowerCase()
  if (!key) return ''
  if (key === 'mail' || key === 'email' || key === 'gmail') return 'Email'
  if (key === 'linkedin') return 'LinkedIn'
  if (key === 'message' || key === 'dm') return 'Message'
  if (key === 'phone' || key === 'call') return 'Phone'
  if (key === 'referral') return 'Referral'
  return key.charAt(0).toUpperCase() + key.slice(1)
}

export function channelIcon(channel) {
  const key = clean(channel).toLowerCase()
  if (key === 'linkedin' || key === 'message' || key === 'dm' || key === 'phone' || key === 'call' || key === 'referral') return 'people'
  return 'mail'
}

const JOB_STATE_WORDS = Object.freeze({
  unassigned: 'Not routed yet',
  routed: 'Routed',
  preparing: 'Being prepared',
  ready: 'Ready',
  applying: 'Applying',
  awaiting_owner: 'Waiting on you',
  awaiting_ack: 'Waiting for acknowledgement',
  tracking: 'Tracking replies',
  closed: 'Closed',
})

export function jobStateWord(state) {
  const key = clean(state)
  if (!key) return ''
  return JOB_STATE_WORDS[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, ' ')
}

const numOf = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) return Number(v)
  return null
}

/** One lead block from the job ledger, or the case, as a person reads it. Null when nothing was recorded. */
function shapeLead(lead) {
  if (!lead || typeof lead !== 'object') return null
  const channel = clean(lead.channel)
  const sender = clean(lead.sender)
  const organisation = clean(lead.organisation)
  const receivedAt = clean(lead.received_at)
  const messageRef = clean(lead.message_ref)
  if (!channel && !sender && !organisation && !receivedAt && !messageRef) return null
  return {
    channel,
    channelWord: channelWord(channel),
    channelIcon: channelIcon(channel),
    sender,
    organisation,
    receivedAt,
    receivedWhen: whenText(receivedAt),
    messageRef,
  }
}

function shapeAudit(hc, ready) {
  const raw = hc?.audit && typeof hc.audit === 'object' ? hc.audit : null
  const state = ready?.audit && typeof ready.audit === 'object' ? ready.audit : null
  const present = Boolean(raw) || state?.present === true
  const verdict = clean(raw?.verdict) || clean(state?.verdict)
  const checkedAt = clean(raw?.checked_at) || clean(state?.checked_at)
  return {
    present,
    current: state?.current === true,
    stale: state?.stale === true,
    verdict,
    word: verdict === 'pass' ? 'Passed' : verdict === 'fail' ? 'Failed' : present ? 'Recorded' : 'Not yet',
    issues: asList(raw?.issues).map(cleanMultiline).filter(Boolean),
    checkedAt,
    checkedWhen: whenText(checkedAt),
  }
}

function shapeCritic(hc, ready) {
  const raw = hc?.critic && typeof hc.critic === 'object' ? hc.critic : null
  const state = ready?.critic && typeof ready.critic === 'object' ? ready.critic : null
  const present = Boolean(raw) || state?.present === true
  const advance = typeof raw?.advance === 'boolean' ? raw.advance : typeof state?.advance === 'boolean' ? state.advance : null
  const probability = numOf(raw?.probability) ?? numOf(state?.probability)
  const checkedAt = clean(raw?.checked_at) || clean(state?.checked_at)
  return {
    present,
    current: state?.current === true,
    stale: state?.stale === true,
    advance,
    probability,
    probabilityWord: probability == null ? '' : `${Math.round(probability * 100)}%`,
    word: advance === true ? 'Advance' : advance === false ? 'Reject' : present ? 'Recorded' : 'Not yet',
    reasonsFor: asList(raw?.reasons_for).map(cleanMultiline).filter(Boolean),
    reasonsAgainst: asList(raw?.reasons_against).map(cleanMultiline).filter(Boolean),
    improvements: asList(raw?.improvements).map(cleanMultiline).filter(Boolean),
    checkedAt,
    checkedWhen: whenText(checkedAt),
  }
}

function shapeEvidence(item, index) {
  return {
    key: `ev-${index}`,
    needId: clean(item?.need_id),
    claim: cleanMultiline(item?.claim),
    cites: asList(item?.cites).map(clean).filter(Boolean),
    qualifier: clean(item?.qualifier),
    gap: cleanMultiline(item?.gap),
  }
}

/**
 * The hiring case for A job. Shows when there is a case, a recorded lead, or a readiness state beyond "no case yet";
 * an ordinary role with no case and no lead keeps the page clean. Missing records stay empty, never invented.
 */
export function caseView(hiringCase, lead = null) {
  const hc = hiringCase && typeof hiringCase === 'object' ? hiringCase : null
  const held = hc?.case && typeof hc.case === 'object' ? hc.case : null
  const ready = hc?.ready && typeof hc.ready === 'object' ? hc.ready : null
  const hasCase = Boolean(held)
  const leadInfo = shapeLead(lead ?? held?.lead)
  const state = clean(ready?.state) || (hasCase ? 'needs_audit' : 'no_case')
  const reasons = asList(ready?.reasons).map(clean).filter(Boolean)
  const show = hasCase || Boolean(leadInfo) || state !== 'no_case'
  if (!show) return null

  const evidence = hasCase ? asList(held.evidence).map(shapeEvidence).filter((e) => e.claim) : []
  const needs = hasCase ? asList(held.needs).map((n, i) => ({
    id: clean(n?.id) || `n${i + 1}`,
    need: clean(n?.need),
    source: clean(n?.source),
  })).filter((n) => n.need) : []
  const needIds = new Set(needs.map((n) => n.id))
  const shapedNeeds = needs.map((n) => ({ ...n, evidence: evidence.filter((e) => e.needId === n.id) }))
  const looseEvidence = evidence.filter((e) => !e.needId || !needIds.has(e.needId))

  const gaps = hasCase ? asList(held.gaps).map((g, i) => ({
    key: `gap-${i}`,
    gap: cleanMultiline(g?.gap),
    handling: clean(g?.handling),
    question: clean(g?.question),
  })).filter((g) => g.gap) : []

  const questions = hasCase ? asList(held.questions).map((q, i) => (
    typeof q === 'string'
      ? { key: `q-${i}`, question: clean(q), why: '' }
      : { key: `q-${i}`, question: clean(q?.question), why: clean(q?.why) }
  )).filter((q) => q.question) : []

  const sources = hasCase ? asList(held.sources).map((s, i) => ({
    key: `src-${i}`,
    title: clean(s?.title) || clean(s?.url) || 'Source',
    url: safeUrl(s?.url),
    readAt: clean(s?.read_at),
    readWhen: whenText(clean(s?.read_at)),
    quote: cleanMultiline(s?.quote),
  })).filter((s) => s.title || s.url) : []

  const objections = hasCase ? asList(held.objections).map((o, i) => ({
    key: `obj-${i}`,
    objection: cleanMultiline(o?.objection),
    response: cleanMultiline(o?.response),
  })).filter((o) => o.objection && o.response) : []

  const draftRaw = hasCase && held.draft && typeof held.draft === 'object' ? held.draft : {}
  const draft = {
    reply: cleanMultiline(draftRaw.reply),
    message: cleanMultiline(draftRaw.message),
    cover: cleanMultiline(draftRaw.cover),
    cvNotes: cleanMultiline(draftRaw.cv_notes),
  }

  const tier = clean(held?.tier) || clean(ready?.tier)
  const decision = clean(held?.decision) || clean(ready?.decision)
  const meta = [TIER_WORDS[tier], DECISION_WORDS[decision]].filter(Boolean).join(' · ')

  return {
    hasCase,
    state,
    word: readinessWord(state),
    tone: readinessTone(state),
    ready: ready?.ready === true,
    reasons: hasCase ? reasons : [],
    meta,
    tier,
    decision,
    negativeReason: clean(held?.negative_reason),
    employer: clean(held?.employer),
    role: clean(held?.role),
    lead: leadInfo,
    positioning: cleanMultiline(held?.positioning),
    narrative: cleanMultiline(held?.narrative),
    nextStep: cleanMultiline(held?.next_step),
    needs: shapedNeeds,
    looseEvidence,
    gaps,
    questions,
    sources,
    objections,
    draft,
    audit: shapeAudit(hc, ready),
    critic: shapeCritic(hc, ready),
    caseSha: clean(hc?.case_sha) || clean(ready?.case_sha),
  }
}

/**
 * The recorded recruiter leads for For you, with the case readiness the leads read carries (case_ready). A missing
 * readiness stays blank rather than guessing; the job's ledger state is worded separately.
 */
export function leadRows(leadsRead) {
  const rows = Array.isArray(leadsRead?.leads) ? leadsRead.leads : Array.isArray(leadsRead) ? leadsRead : []
  return rows.filter((r) => r && typeof r === 'object' && clean(r.app_id)).map((r) => {
    const lead = shapeLead(r.lead)
    const readiness = r.case_ready && typeof r.case_ready === 'object'
      ? r.case_ready
      : r.hiring_case?.ready && typeof r.hiring_case.ready === 'object'
        ? r.hiring_case.ready
        : r.readiness && typeof r.readiness === 'object' ? r.readiness : null
    const state = clean(readiness?.state) || clean(r.ready_state) || ''
    const track = r.track && typeof r.track === 'object' ? clean(r.track.name) : clean(r.track)
    return {
      appId: clean(r.app_id),
      company: clean(r.company) || 'This employer',
      role: clean(r.role) || '',
      url: safeUrl(r.url),
      lead,
      channelWord: lead?.channelWord || 'Lead',
      channelIcon: lead?.channelIcon || 'mail',
      sender: lead?.sender || '',
      organisation: lead?.organisation || '',
      receivedAt: lead?.receivedAt || '',
      receivedWhen: lead?.receivedWhen || '',
      messageRef: lead?.messageRef || '',
      jobState: clean(r.state),
      jobStateWord: jobStateWord(r.state),
      readinessState: state,
      readinessWord: state ? readinessWord(state) : '',
      readinessTone: state ? readinessTone(state) : '',
      ready: readiness?.ready === true,
      reasons: asList(readiness?.reasons).map(clean).filter(Boolean),
      agent: clean(r.agent),
      track,
      updatedAt: clean(r.updated_at),
    }
  })
}
