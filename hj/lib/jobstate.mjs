// Plan 042 S1: one saved working state per job. The ledger holds who owns the job and the work steps an agent set;
// the event record decides the truth whenever something happened (staged, sent, reply, outcome). Every screen and the
// mail wake read this one state instead of working it out separately.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { effective, jobFamilies, joinFamilies, readTimeline } from './timeline.mjs'
import { readJob, readJobs, updateJob } from './jobteam.mjs'

export const WAKE_FILE = 'campaign/team/wakes.jsonl'
export const WAKE_SCHEMA = 'hax.wake/1'
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v)
const wakeFile = (root) => join(paths(root).root, WAKE_FILE)

function eventsOf(root, appId = null, events = null) {
  let list = events
  if (!list) { try { list = effective(readTimeline(paths(root).timeline).events) } catch { list = [] } }
  return appId ? list.filter((e) => e?.app_id === appId) : list
}

/** The working state of one job, worked out from its ledger and the effective event record. */
export function readJobState(root, appId, { now = new Date(), events = null, jobs = null, joined = false } = {}) {
  void now
  const ledgers = jobs ?? (() => { try { return readJobs(root).jobs } catch { return [] } })()
  const ledger = ledgers.find((j) => j?.app_id === appId) ?? readJob(root, appId)
  // One hiring is one job: an offer or interview on the earlier application counts for the newest one.
  let stateEvents = events
  let familyId = appId
  if (joined) {
    try {
      const list = events ?? effective(readTimeline(paths(root).timeline).events)
      const families = jobFamilies(list)
      stateEvents = joinFamilies(list, families)
      familyId = families.headOf.get(appId) ?? appId
    } catch { /* no timeline: use the event list as given */ }
  }
  const evs = eventsOf(root, familyId, stateEvents)
  const scored = evs.filter((e) => e.event === 'role/scored').at(-1) ?? null
  const staged = evs.filter((e) => e.event === 'application/staged').at(-1) ?? null
  const submitted = evs.filter((e) => e.event === 'application/submitted').at(-1) ?? null
  const responses = evs.filter((e) => e.event === 'response/received')
  // The last thing heard decides, as in roleStates: a reply after an outcome (an offer after the person withdrew) opens the
  // job again, and an outcome after a reply closes it.
  const heard = evs.filter((e) => e.event === 'outcome/recorded' || (e.event === 'response/received' && !['acknowledged', 'no_response'].includes(e.kind))).at(-1) ?? null
  const outcome = heard?.event === 'outcome/recorded' || !submitted ? evs.filter((e) => e.event === 'outcome/recorded').at(-1) ?? null : null
  const owner_agent = ledger?.agent ?? 'hax'
  const track = ledger?.track ?? null
  const role = [ledger?.company ?? scored?.company ?? staged?.company ?? submitted?.company, ledger?.role ?? scored?.role ?? staged?.role ?? submitted?.role].filter(Boolean).join(', ')
  let state = 'routed'
  let next = ledger?.next ?? null
  let source = 'ledger'
  if (outcome) {
    // An offer is heard back, not closed; a non-offer outcome closes the role (same rule as roleStates).
    state = outcome.outcome === 'offer' ? 'tracking' : 'closed'
    next = outcome.outcome === 'offer' ? 'Offer recorded; decide with Hax' : outcome.outcome === 'accepted' ? 'They took this job' : outcome.outcome === 'declined' ? 'They turned the offer down' : 'Outcome recorded'
    source = 'events'
  } else if (submitted) {
    source = 'events'
    const substantive = responses.filter((e) => !['acknowledged', 'no_response'].includes(e.kind)).at(-1)
    const ack = responses.some((e) => e.kind === 'acknowledged')
    if (substantive) {
      if (substantive.kind === 'rejection') { state = 'closed'; next = 'Closed after the rejection' }
      else if (substantive.kind === 'offer') { state = 'tracking'; next = 'Offer received; decide with Hax' }
      else { state = 'tracking'; next = 'Track the reply and the next step' }
    } else if (ack) { state = 'tracking'; next = 'Acknowledged; wait for a reply and follow up when the strategy says so' }
    else { state = 'awaiting_ack'; next = 'Read the acknowledgement and track the reply' }
  } else if (staged) {
    state = 'awaiting_owner'; next = 'Owner: Apply for me or name the role to send'; source = 'events'
  } else if (ledger && ['preparing', 'ready', 'applying', 'closed', 'awaiting_owner', 'unassigned', 'routed'].includes(ledger.state)) {
    state = ledger.state; source = 'ledger'
  } else if (!ledger) {
    state = scored ? 'routed' : 'unassigned'; source = 'events'
  }
  const updated_at = [ledger?.updated_at, ...evs.map((e) => e.ts)].filter(Boolean).sort().at(-1) ?? null
  return {
    schema: 'hax.jobstate/1', app_id: appId, role: role || appId,
    company: ledger?.company ?? scored?.company ?? staged?.company ?? submitted?.company ?? null,
    url: ledger?.url ?? scored?.url ?? staged?.url ?? submitted?.url ?? null,
    profile: ledger?.profile ?? scored?.profile ?? null, state, next, owner_agent, agent: owner_agent, track,
    source, ledger_state: ledger?.state ?? null, staged: staged ?? null, submitted: submitted ?? null,
    responses, outcome: outcome ?? null, events: evs, updated_at,
  }
}

/** Every job that has a ledger or a timeline line, each with its one working state, newest first. */
export function readJobStates(root, { now = new Date(), events = null, joined = false } = {}) {
  let ledgers = []
  try { ledgers = readJobs(root).jobs } catch { ledgers = [] }
  let evs = events
  if (!evs) { try { evs = effective(readTimeline(paths(root).timeline).events) } catch { evs = [] } }
  if (joined) {
    const families = jobFamilies(evs)
    evs = joinFamilies(evs, families)
    const byHead = new Map()
    for (const job of ledgers) {
      if (!job?.app_id) continue
      const head = families.headOf.get(job.app_id) ?? job.app_id
      const prev = byHead.get(head)
      if (!prev || job.app_id === head) byHead.set(head, { ...job, app_id: head })
    }
    ledgers = [...byHead.values()]
  }
  const ids = new Set([...ledgers.map((j) => j.app_id), ...evs.map((e) => e?.app_id).filter(Boolean)])
  const states = [...ids].filter(Boolean).map((id) => readJobState(root, id, { now, events: evs, jobs: ledgers }))
  return { schema: 'hax.jobstates/1', count: states.length, states: states.sort((a, b) => String(b.updated_at ?? '').localeCompare(String(a.updated_at ?? ''))) }
}


/**
 * Plan 042 S1 backfill: bring every existing job ledger in line with its one working state. Timeline-only jobs are
 * reported (missing a ledger) rather than given an owner by guess; routing them is a separate, explicit step.
 */
export function backfillJobLedgers(root, { now = new Date(), dryRun = false } = {}) {
  const states = readJobStates(root, { now })
  const ledgers = new Map()
  try { for (const j of readJobs(root).jobs) ledgers.set(j.app_id, j) } catch { /* none */ }
  const updated = [], missing = []
  for (const s of states.states) {
    const ledger = ledgers.get(s.app_id)
    if (!ledger) { missing.push({ app_id: s.app_id, state: s.state }); continue }
    if (s.state === 'unassigned' || s.state === 'routed') { /* nothing from events to apply */ }
    if (ledger.state === s.state && (!s.next || ledger.next === s.next)) continue
    if (dryRun) { updated.push({ app_id: s.app_id, from: ledger.state, to: s.state, next: s.next, dry_run: true }); continue }
    try {
      updateJob(root, s.app_id, { state: s.state, ...(s.next ? { next: s.next } : {}) }, { now, by: 'agent', model: null })
      updated.push({ app_id: s.app_id, from: ledger.state, to: s.state, next: s.next })
    } catch (error) { updated.push({ app_id: s.app_id, error: String(error?.message ?? error) }) }
  }
  return { schema: 'hax.jobbackfill/1', dry_run: dryRun, updated, missing: missing.length, missing_jobs: missing, total: states.count }
}

/** Read the wake-up notices for the team, newest last. */
export function readWakes(root) {
  const file = wakeFile(root)
  if (!existsSync(file)) return { schema: 'hax.wakes/1', wakes: [] }
  const wakes = []
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim()) continue
    try { const x = JSON.parse(line); if (x?.schema === WAKE_SCHEMA && x.app_id) wakes.push(x) } catch { /* one bad line is skipped */ }
  }
  return { schema: 'hax.wakes/1', wakes }
}

/** Append one wake-up notice for an agent and Hax; calling twice for the same event key adds nothing. */
export function addWake(root, entry = {}, { dryRun = false, now = new Date() } = {}) {
  if (!isObj(entry) || !entry.app_id) throw new Error('wake: an app_id is needed')
  const file = wakeFile(root)
  const wake = {
    schema: WAKE_SCHEMA, at: entry.at ?? now.toISOString().replace(/\.\d{3}Z$/, 'Z'), kind: entry.kind ?? 'job/mail',
    app_id: entry.app_id, agent: entry.agent ?? 'hax', event_key: entry.event_key ?? null,
    state: entry.state ?? null, from_state: entry.from_state ?? null, next: entry.next ?? null,
    message: entry.message ?? 'Something happened on this job; read the shared record and act on your part.', read: false,
  }
  if (dryRun) return { wake, dry_run: true }
  mkdirSync(join(paths(root).root, 'campaign', 'team'), { recursive: true })
  return withLock(file, () => {
    const existing = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean) : []
    if (wake.event_key && existing.some((l) => { try { const x = JSON.parse(l); return x.event_key === wake.event_key && x.app_id === wake.app_id } catch { return false } })) return { wake: null, repeated: true }
    appendFileSync(file, JSON.stringify(wake) + '\n')
    return { wake }
  })
}

/**
 * Plan 042 S1 mail wake: after mail lines are appended, update each affected job's ledger to its one working state and
 * wake its owning agent. An event that is already reflected adds no second wake. Never sends or submits anything.
 */
export function syncJobsAfterMail(root, events = [], { now = new Date(), by = 'agent', model = 'deepseek-flash', dryRun = false } = {}) {
  const out = []
  const allEvents = eventsOf(root)
  const sameEvent = (x, e) => x?.event === e.event && x?.app_id === e.app_id && (x?.event !== 'response/received' || (x?.kind === e.kind && String(x?.received_at ?? x?.ts ?? '') === String(e.received_at ?? e.ts ?? '')))
  for (const e of events) {
    if (!e?.app_id || !['response/received', 'outcome/recorded'].includes(e.event)) continue
    const prior = allEvents.filter((x) => !sameEvent(x, e))
    const before = readJobState(root, e.app_id, { now, events: prior })
    let ledger = null
    try { ledger = readJob(root, e.app_id) } catch { ledger = null }
    const after = readJobState(root, e.app_id, { now })
    let updated = false
    if (ledger && (ledger.state !== after.state || (after.next && ledger.next !== after.next))) {
      if (!dryRun) {
        try { updateJob(root, e.app_id, { state: after.state, ...(after.next ? { next: after.next } : {}) }, { now, by, model }); updated = true } catch (error) { out.push({ app_id: e.app_id, error: String(error?.message ?? error) }); continue }
      } else updated = true
    }
    const eventKey = `${e.event}:${e.app_id}:${e.kind ?? e.outcome ?? ''}:${e.message_id ?? e.ts ?? ''}`
    const wake = addWake(root, {
      kind: e.event === 'response/received' ? 'job/mail' : 'job/outcome', app_id: e.app_id, agent: after.owner_agent,
      event_key: eventKey, state: after.state, from_state: before.state, next: after.next,
      message: e.event === 'response/received'
        ? `Mail for ${after.role}: ${e.kind ?? 'reply'} on ${String(e.received_at ?? e.ts ?? '').slice(0, 10)}. Job is now ${after.state}.`
        : `Outcome for ${after.role}: ${e.outcome ?? 'recorded'}. Job is now ${after.state}.`,
      at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    }, { dryRun, now })
    out.push({ app_id: e.app_id, state: after.state, from_state: before.state, owner_agent: after.owner_agent, updated, wake: wake.wake ?? null, repeated: wake.repeated === true })
  }
  return out
}
