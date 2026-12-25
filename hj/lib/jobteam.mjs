// Plan 037 Block 3: the job ledger and automatic routing. One record per job says which track/agent owns it, which
// researched strategy path it follows, its state, next action, blockers and write scopes. Hax leads; a job after
// triage is routed to the fitting active track agent (or Hax when no track fits). Routing never submits or sends.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { loadProfiles, route } from './profile.mjs'
import { readRoster } from './agents.mjs'
import { readTracks } from './tracks.mjs'
import { trackForRole } from './wayin.mjs'
import { activeSince, agreedFor, strategiesFor, stepsOf } from './strategy.mjs'
import { strategiesOfJob } from './peoplework.mjs'
import { subjectSteps } from './strategyrecord.mjs'
import { readStrategies, readPath, createPath, selectStrategy, updatePathOwner } from './strategies.mjs'

export const JOB_SCHEMA = 'hax.job/1'
export const JOBS_DIR = 'campaign/jobs'
export const JOB_STATES = Object.freeze(['unassigned', 'routed', 'preparing', 'ready', 'applying', 'awaiting_owner', 'awaiting_ack', 'tracking', 'closed'])
export const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const noMs = (d) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')
const readJson = (file, fallback) => { try { return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch { return fallback } }
const jobFile = (root, appId) => join(paths(root).root, JOBS_DIR, `${appId}.json`)
const writeJobFile = (root, rec, dryRun, { expectRev = 0 } = {}) => {
  if (dryRun) return
  const file = jobFile(root, rec.app_id)
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => {
    const cur = readJson(file, null)
    const nowRev = cur?.rev ?? 0
    if (nowRev !== expectRev) throw new Error(`job ${rec.app_id} changed while writing (expected rev ${expectRev}, found ${nowRev}); re-read and retry`)
    writeFileSync(file, JSON.stringify({ ...rec, rev: nowRev + 1 }, null, 2) + '\n')
  })
}

export function readJobs(root) {
  const dir = join(paths(root).root, JOBS_DIR)
  const jobs = []
  if (existsSync(dir)) for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const x = readJson(join(dir, name), null); if (x && x.app_id) jobs.push(x)
  }
  return { schema: JOB_SCHEMA, jobs }
}

export function readJob(root, appId) {
  if (!APP_ID.test(String(appId ?? ''))) return null
  const x = readJson(jobFile(root, appId), null)
  return x && x.app_id ? x : null
}

const SCOPE_PREFIX = (appId) => `campaign/applications/${appId}/`
const SAFE_SCOPE = /^[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+)*\/?$/
/** Plan 045 P1-3: a job's write scopes stay inside its own application folder, path, ledger and claims. */
export function jobWriteScopes(appId) {
  return [SCOPE_PREFIX(appId), `campaign/paths/${appId}.json`, `campaign/jobs/${appId}.json`, `campaign/jobs/claims/${appId}.json`]
}
export function validateJobWriteScopes(appId, scopes) {
  if (!Array.isArray(scopes)) throw new Error('job: write_scopes must be a list')
  const allowed = new Set([`campaign/paths/${appId}.json`, `campaign/jobs/${appId}.json`, `campaign/jobs/claims/${appId}.json`])
  for (const raw of scopes) {
    if (typeof raw !== 'string' || !raw || raw.includes('\\') || raw.startsWith('/') || raw.split('/').includes('..')) throw new Error(`job: write scope ${JSON.stringify(raw)} is not a safe relative path`)
    if (raw === SCOPE_PREFIX(appId) || (raw.startsWith(SCOPE_PREFIX(appId)) && SAFE_SCOPE.test(raw)) || allowed.has(raw)) continue
    throw new Error(`job: write scope "${raw}" is outside this job's own scope (${jobWriteScopes(appId).join(', ')})`)
  }
  return true
}
/**
 * Plan 045 P1-3: dependencies are other job ids. A job may not enter preparing, ready or applying until every
 * dependency has been submitted (or its ledger is closed). Returns { ok, unmet }.
 */
export function jobDependencies(root, appId, { job = readJob(root, appId) } = {}) {
  const deps = Array.isArray(job?.depends_on) ? job.depends_on : []
  const unmet = []
  let events = []
  try { events = effective(readTimeline(paths(root).timeline).events) } catch { events = [] }
  for (const dep of deps) {
    if (!APP_ID.test(String(dep ?? '')) || dep === appId) { unmet.push({ id: dep, reason: 'not a valid dependency' }); continue }
    const dj = readJob(root, dep)
    const submitted = dj?.state === 'closed' || events.some((e) => e?.app_id === dep && e.event === 'application/submitted')
    if (!submitted) unmet.push({ id: dep, state: dj?.state ?? 'missing', reason: 'not submitted or closed' })
  }
  return { ok: unmet.length === 0, unmet, checked: deps.length }
}

function jobFields(root, appId, { title = null, company = null, url = null, profile = null, cls = null, events = null } = {}) {
  let lines = []
  if (Array.isArray(events)) lines = events.filter((e) => e?.app_id === appId)
  else { try { lines = effective(readTimeline(paths(root).timeline).events).filter((e) => e?.app_id === appId) } catch { lines = [] } }
  const scored = lines.filter((e) => e.event === 'role/scored').at(-1) ?? null
  const staged = lines.filter((e) => e.event === 'application/staged').at(-1) ?? null
  const submitted = lines.filter((e) => e.event === 'application/submitted').at(-1) ?? null
  const role = clean(title ?? scored?.role ?? staged?.role ?? submitted?.role) || null
  const employer = clean(company ?? scored?.company ?? staged?.company ?? submitted?.company) || null
  const link = clean(url ?? scored?.url ?? staged?.url ?? submitted?.url) || null
  const scoredProfile = clean(scored?.profile ?? staged?.profile) || null
  return { title: role, company: employer, url: link, profile: clean(profile ?? scoredProfile) || null, class: clean(cls ?? scored?.class) || null, scored, staged, submitted, events: lines }
}

/**
 * The truthful work state for a job from what has happened: submitted and acknowledged or replied is tracking;
 * submitted without a reply yet is awaiting_ack; packed/staged is awaiting the owner; anything else is routed. A state
 * an agent set later (preparing, applying, ready, closed) is preserved by routeJob.
 */
function derivedWorkState(f) {
  if (f.submitted) {
    const responses = (f.events ?? []).filter((e) => e.event === 'response/received')
    const substantive = responses.filter((e) => !['acknowledged', 'no_response'].includes(e.kind))
    if (substantive.length) return { state: 'tracking', next: 'Track the reply and the next step' }
    if (responses.some((e) => e.kind === 'acknowledged')) return { state: 'tracking', next: 'Acknowledged; wait for a reply and follow up when the strategy says so' }
    return { state: 'awaiting_ack', next: 'Read the acknowledgement and track the reply' }
  }
  if (f.staged) return { state: 'awaiting_owner', next: 'Owner: Apply for me or name the role to send' }
  return { state: 'routed', next: null }
}

/** What an agent works to: its old track where it has one, with the kinds of job saved on the agent coming first. */
function workOf(agent, track = null) {
  const base = track ?? { id: agent.id, name: agent.name, aim: 'Next', branches: [agent.area], how: agent.purpose, rules: [], sources: [], profiles: [], state: 'active' }
  // Words decide between two agents with the same kind of job, so a job must have one of them.
  const own = agent.kinds?.length ? { profiles: agent.kinds, ...(agent.words ? { keywords: [], sector_keywords: agent.words } : {}) } : {}
  return { ...base, ...own, agent: `hax-track-${agent.id}` }
}

/**
 * Who new jobs can go to: the team's working agents. `keep` also lets one paused agent keep the job it already has.
 * Old tracks count only for a person who has no agents yet.
 */
export function teamTracks(root, { now = new Date(), keep = null } = {}) {
  let tracks = [], team = []
  try { tracks = readTracks(root, { now }).tracks.filter((t) => t.state !== 'removed') } catch { tracks = [] }
  try { team = readRoster(root).agents } catch { team = [] }
  if (!team.length) return tracks
  return team.filter((a) => a.state === 'active' || (a.state === 'paused' && a.id === keep)).map((a) => workOf(a, tracks.find((t) => t.id === a.id)))
}

/** The track an agent works to. An agent added on the Team page has none, so its saved record stands in for one. */
export function agentTrack(root, tracks, id) {
  const track = tracks.find((t) => t.id === id)
  if (track) return track
  const saved = readRoster(root).agents.find((a) => a.id === id && a.state !== 'removed')
  return saved ? workOf(saved) : null
}

/** Peek at where a job routes: track, active strategy and current path, without writing anything. */
export function peekRoute(root, appId, { now = new Date(), title = null, company = null, url = null, profile = null, cls = null, events = null } = {}) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error(`job: "${appId}" is not an app_id`)
  // An unscored found job has no timeline line; its ledger holds the role/company/profile the role read gave.
  const prior = readJob(root, appId)
  const f = jobFields(root, appId, {
    title: title ?? prior?.role ?? null, company: company ?? prior?.company ?? null, url: url ?? prior?.url ?? null,
    profile: profile ?? prior?.profile ?? null, cls, events,
  })
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  let jobProfile = f.profile
  if (!jobProfile && profiles && f.title) {
    try { jobProfile = route(profiles, { title: f.title, text: '' }).pick ?? null } catch { jobProfile = null }
  }
  const tracks = teamTracks(root, { now, keep: prior?.given_to ?? String(prior?.agent ?? '').replace(/^hax-track-/, '') })
  // Plan 047: a job given to an agent by hand stays with it, whatever its kind of work would say.
  const given = prior?.given_to ? agentTrack(root, tracks, prior.given_to) : null
  const track = prior?.given_to === 'hax' ? null : given ?? trackForRole(tracks, { profile: jobProfile, role: f.title ?? '', company: f.company ?? '', url: f.url ?? '', profiles })
  // Plan 048: an agreed strategy takes its line over from the older kind, so one job never follows two plans.
  const strategy = track && !agreedFor(root, track).length ? selectStrategy(root, { track: track.id, profile: jobProfile, role: f.title ?? '', company: f.company ?? '' }) : null
  const path = readPath(root, appId)
  const work = derivedWorkState(f)
  return { app_id: appId, title: f.title, company: f.company, url: f.url, profile: jobProfile, class: f.class, track, strategy, path, staged: f.staged, submitted: f.submitted, derivedState: work.state, derivedNext: work.next }
}

/** A job joins the strategy for its line only when it is new: one from before the person agreed keeps its own history. */
function startedUnder(root, job, track) {
  const [book] = agreedFor(root, track)
  return Boolean(book) && (!job?.created_at || job.created_at >= (activeSince(root, book.id) ?? ''))
}

/**
 * Ensure the job ledger and its strategy path for one job: route it to the fitting active track agent (or Hax), pick
 * the active strategy, create the path from that strategy's steps if missing. Idempotent; adopts the existing ledger
 * state and history. Returns { job, track, strategy, path, created, changed }.
 */
export function routeJob(root, appId, { now = new Date(), dryRun = false, by = 'hax', model = null, title = null, company = null, url = null, profile = null, cls = null, events = null, strategyOverride = null, strategy: wanted = null } = {}) {
  // An unscored found job has no timeline lines yet; its existing ledger still holds the role/company/profile the role
  // read gave when it was first routed, so a reroute (e.g. after a track is agreed) keeps routing it correctly.
  const existing = readJob(root, appId)
  const peek = peekRoute(root, appId, {
    now, events, cls,
    title: title ?? existing?.role ?? null, company: company ?? existing?.company ?? null, url: url ?? existing?.url ?? null,
    profile: profile ?? existing?.profile ?? null,
  })
  // Migration / explicit route: a strategy can be supplied when no active track exists yet (the owner has not agreed
  // the track proposals), or read from an existing path; the job stays with Hax until a track is active, then rerouting
  // hands it to the track agent.
  let path = readPath(root, appId) ?? peek.path
  let strategy = peek.strategy
  if (!strategy && path?.strategy_id) {
    strategy = readStrategies(root).strategies.find((s) => s.id === path.strategy_id) ?? null
  }
  if (!strategy && strategyOverride) {
    const want = typeof strategyOverride === 'string' ? strategyOverride : strategyOverride?.id ?? null
    strategy = readStrategies(root).strategies.find((s) => s.id === want) ?? null
  }
  // Even before a track is accepted, a role can follow the researched strategy that fits it; the owner stays Hax until a
  // track is active, then rerouting hands both the job and the path to the track agent.
  if (!strategy && !peek.track) {
    try { strategy = selectStrategy(root, { profile: peek.profile, role: peek.title ?? '', company: peek.company ?? '' }) } catch { strategy = null }
  }
  let pathCreated = false
  if (!path && strategy) {
    try { const made = createPath(root, appId, { strategy, track: peek.track?.id ?? null, ownerAgent: peek.track?.agent ?? 'hax', now, dryRun }); path = made.path; pathCreated = !made.existed } catch { path = null }
  }
  // If a path existed from a previous route with Hax as owner and a track now fits, hand ownership to the track agent;
  // if a track was removed and none fits now, hand it back to Hax.
  if (path && peek.track && path.owner_agent !== peek.track.agent && !dryRun) {
    try { path = updatePathOwner(root, appId, peek.track.agent, { now, dryRun }) } catch { /* keep the path as it is */ }
  } else if (path && !peek.track && path.owner_agent !== 'hax' && !dryRun) {
    try { path = updatePathOwner(root, appId, 'hax', { now, dryRun }) } catch { /* keep the path as it is */ }
  }
  // Plan 048: a job comes under every strategy that found it, and keeps each version it started on whatever is changed
  // or rerouted later. Asking for another adds it; moving one is deliberate (strategyrecord.mjs moveJobStrategy).
  const before = existing?.strategies ?? []
  const extra = before.length && !wanted ? [] : strategiesFor(root, { id: wanted, url: peek.url, oldId: strategy?.id ?? null, track: peek.track, joins: startedUnder(root, existing, peek.track) })
  const pinned = [...before, ...extra.filter((x) => !before.some((y) => y.id === x.id))]
  const nowTs = noMs(now)
  const trackBlock = peek.track ? { id: peek.track.id, name: peek.track.name, aim: peek.track.aim ?? null, agent: peek.track.agent } : null
  const keepState = existing?.state && !['unassigned', 'routed'].includes(existing.state)
  const next = keepState ? (existing.next ?? null) : (peek.derivedNext ?? (path ? path.next_action ?? null : null) ?? existing?.next ?? null)
  const state = keepState ? existing.state : ((peek.track || strategy) ? (peek.derivedState ?? 'routed') : 'unassigned')
  const changed = !existing || existing.track?.id !== (trackBlock?.id ?? null) || existing.agent !== (peek.track?.agent ?? 'hax') || existing.strategy_id !== (strategy?.id ?? null) || existing.strategy_version !== (strategy?.version ?? null) || pinned.length !== before.length || existing.path_id !== (path ? appId : null)
  const rec = {
    schema: JOB_SCHEMA, app_id: appId, company: peek.company, role: peek.title, url: peek.url, profile: peek.profile,
    track: trackBlock, agent: peek.track?.agent ?? 'hax', strategy_id: strategy?.id ?? null, strategy_version: strategy?.version ?? null,
    ...(pinned.length ? { strategies: pinned } : {}),
    path_id: path ? appId : null, state, next, blockers: existing?.blockers ?? [], depends_on: existing?.depends_on ?? [],
    ...(existing?.lead ? { lead: existing.lead } : {}),
    ...(existing?.given_to ? { given_to: existing.given_to } : {}),
    write_scopes: [`campaign/applications/${appId}/`, ...(path ? [`campaign/paths/${appId}.json`] : [])],
    assigned_by: existing?.assigned_by ?? by, assigned_at: existing?.assigned_at ?? nowTs, assigned_model: existing?.assigned_model ?? model,
    created_at: existing?.created_at ?? nowTs, updated_at: nowTs,
    history: [...(existing?.history ?? []), ...(changed || !existing ? [{ at: nowTs, by, model, event: existing ? 'rerouted' : 'routed', track: trackBlock?.id ?? null, agent: peek.track?.agent ?? 'hax', strategy_id: strategy?.id ?? null }] : [])],
  }
  const nextRev = (existing?.rev ?? 0) + 1
  rec.rev = nextRev
  if (!dryRun && (changed || !existing)) writeJobFile(root, rec, dryRun, { expectRev: existing?.rev ?? 0 })
  return { job: rec, track: peek.track, strategy, path, created: !existing, changed: changed || !existing, path_created: pathCreated }
}

/** Update the ledger's work state; records the change. Nothing here submits or sends. */
export function updateJob(root, appId, patch = {}, { now = new Date(), dryRun = false, by = 'hax', model = null } = {}) {
  const existing = readJob(root, appId)
  if (!existing) throw new Error(`job: ${appId} has no ledger yet (run hj job route ${appId})`)
  if (patch.state !== undefined && !JOB_STATES.includes(patch.state)) throw new Error(`job: state must be one of ${JOB_STATES.join(', ')}`)
  if (patch.agent !== undefined && patch.agent !== 'hax' && !/^[a-z0-9][a-z0-9-]{0,63}$/.test(String(patch.agent))) throw new Error('job: agent must be hax or a saved agent id')
  if (patch.depends_on !== undefined) {
    if (!Array.isArray(patch.depends_on) || patch.depends_on.some((d) => typeof d !== 'string' || !APP_ID.test(d) || d === appId)) throw new Error('job: depends_on must be a list of other job ids')
    if (new Set(patch.depends_on).size !== patch.depends_on.length) throw new Error('job: depends_on has a duplicate')
  }
  if (patch.write_scopes !== undefined) validateJobWriteScopes(appId, patch.write_scopes)
  if (patch.state !== undefined && ['preparing', 'ready', 'applying'].includes(patch.state)) {
    const deps = jobDependencies(root, appId, { job: { ...existing, depends_on: patch.depends_on ?? existing.depends_on ?? [] } })
    if (!deps.ok) throw new Error(`job ${appId} waits on ${deps.unmet.map((u) => `${u.id} (${u.state ?? 'missing'})`).join(', ')}; finish those first`)
  }
  const ts = noMs(now)
  const rec = {
    ...existing,
    ...(patch.state !== undefined ? { state: patch.state } : {}),
    ...(patch.agent !== undefined ? { agent: patch.agent === 'hax' ? 'hax' : String(patch.agent) } : {}),
    ...(patch.next !== undefined ? { next: clean(patch.next) || null } : {}),
    ...(patch.blockers !== undefined ? { blockers: Array.isArray(patch.blockers) ? patch.blockers : [] } : {}),
    ...(patch.depends_on !== undefined ? { depends_on: Array.isArray(patch.depends_on) ? patch.depends_on : [] } : {}),
    ...(patch.write_scopes !== undefined ? { write_scopes: patch.write_scopes } : {}),
    ...(patch.lead !== undefined ? { lead: patch.lead } : {}),
    ...(patch.given_to !== undefined ? { given_to: patch.given_to || null } : {}),
    ...(patch.strategies !== undefined ? { strategies: patch.strategies } : {}),
    ...(patch.note !== undefined ? { note: clean(patch.note) || null } : {}),
    updated_at: ts,
  }
  const changes = Object.fromEntries(Object.entries(patch).filter(([k, v]) => existing[k] !== v))
  rec.history = [...(existing.history ?? []), { at: ts, by, model, event: 'updated', changes }]
  rec.rev = (existing.rev ?? 0) + 1
  writeJobFile(root, rec, dryRun, { expectRev: existing.rev ?? 0 })
  return { job: rec, said: `Job ${appId}: ${rec.state}${rec.next ? `, next: ${rec.next}` : ''}` }
}

const TRACK_RULES_TEXT = (track) => {
  const rules = Array.isArray(track.rules) && track.rules.length ? track.rules : ['owner names the role before any submission', 'never auto-submit', 'owner approves any email or message to a real person', 'use only model facts']
  return rules.map((r) => `- ${r}`).join('\n')
}

/**
 * The brief a track agent gets for one job. Phase "prepare" gets the job assessed, drafted and packed and the path set
 * up; phase "apply" opens/fills/submits the form in the owner's Chrome under the owner's naming/approval and records it.
 */
export function trackJobBrief(root, appId, { phase = 'prepare', now = new Date(), route: given = null } = {}) {
  const route = given ?? peekRoute(root, appId, { now })
  const track = route.track
  if (!track) throw new Error(`trackJobBrief: ${appId} has no fitting active track`)
  const strat = route.strategy
  const agreed = strategiesOfJob(root, { appId, profile: route.profile ?? null, track })
  const first = 'the person'
  const folder = `campaign/applications/${appId}/`
  const L = []
  L.push(`You are the ${track.name} agent. The job ${route.company ?? 'this employer'}, ${route.title ?? appId} (${appId}) is yours; Hax has routed it to your track (${track.aim ?? 'Next'}). Do the remaining work on it; Hax does not do it for you.`)
  L.push('')
  L.push('Track brief:')
  if (track.how) L.push(track.how)
  L.push('Rules for this track:')
  L.push(TRACK_RULES_TEXT(track))
  if (agreed.length) {
    // Plan 048: the person agreed these, so they come before anything researched earlier.
    const STATUS = { done: 'done', to_do: 'to do', not_tracked: 'no proof kept' }
    L.push('')
    L.push('The person agreed to this way of getting hired. Work from it, keep to it, and say which step you are on:')
    for (const s of agreed) {
      const status = new Map(subjectSteps(root, s.id, appId).map((x) => [x.id, x.status]))
      L.push(`${s.title} (${s.id} v${s.version}). Goal: ${s.goal}. Why: ${s.why.says}`)
      for (const x of stepsOf(s)) L.push(`- ${x.id}: ${x.label} [${x.actor === 'person' ? 'the person' : x.actor === 'hax' ? 'Hax' : 'you'}${x.sends ? '; only after their yes' : ''}; ${STATUS[status.get(x.id)] ?? 'to do'}]`)
      if (s.judge.gates.length) L.push(`Rules it out: ${s.judge.gates.join('; ')}`)
    }
    L.push('Do what is yours in it. Something it does not ask for, such as contacting people, is not part of this job.')
  } else if (strat) {
    L.push('')
    L.push(`Your researched strategy: ${strat.title} (${strat.id} v${strat.version}; people policy: ${strat.people_policy}; reviewed ${strat.reviewed_at}).`)
    L.push(`Thesis: ${strat.thesis}`)
    L.push(`Channels, in order: ${strat.channels.map((c, i) => `${i + 1}. ${c.label}${c.description ? ` (${c.description})` : ''}`).join(' ')}`)
    L.push(`Steps: ${strat.steps.map((x) => `${x.id}: ${x.label} [${x.actor}${x.tool ? `, ${x.tool}` : ''}${x.approval ? `; approval: ${x.approval}` : ''}]`).join(' → ')}`)
    if (strat.eligibility?.length) L.push(`Eligibility to check: ${strat.eligibility.join('; ')}`)
    if (strat.follow_up) L.push(`Follow-up: ${strat.follow_up}`)
  } else {
    L.push('No agreed plan covers this job. Prepare it the way the advert asks, contact nobody, and tell Hax there is no plan for this kind of work, because Hax works plans out with the person. If the role is clearly not for this track, say so and stop.')
  }
  if (route.path) {
    L.push('')
    L.push(`The job search path exists (hj path show ${appId} --json); its steps: ${route.path.steps.map((s) => `${s.id} ${s.label} [${s.status}]`).join('; ')}. Keep it current with hj path step ${appId} --id <step> --status <agent|waiting_owner|done|blocked> --note "<what happened>".`)
  }
  L.push('')
  L.push(`Workspace: ${folder} (posting.md, assess.md, fit.md, draft/, pack/, SEND.md). Read the latest timeline lines with timeline_status; read the applicant model with model_find/model_get before writing anything. Never invent facts; every claim comes from a model path; send copies strip claim markers.`)
  L.push('')
  if (phase === 'apply') {
    L.push('This is the APPLY phase, and the owner clicked "Apply for me" on this exact job, which names this role for sending (one role, one time).')
    L.push('1. Read the role, packing papers, SEND.md and the path. Load the site skill for the apply host (hj site find <host>; use site-eploy-apply / site-greenhouse-apply / etc. when they apply).')
    L.push('2. Open the application form in the owner\'s Chrome through the HaxJobs browser extension / site_fill, fill every field from the answer bank and model, answer new questions honestly, and read back every field before submitting.')
    L.push('3. If the form asks for a fact the model does not hold, a binding declaration beyond the person file\'s allowances, a password/CAPTCHA/security check, or anything you cannot answer truthfully, STOP, leave the tab open, record the blocker on the path and job (state awaiting_owner), and ask the owner plainly in Needs you / Hax. Never guess or solve a check.')
    L.push('4. If everything is truthful and complete, submit through site_fill with submit enabled and a clear reason. Immediately record the submission on the timeline (application/submitted via the tool the pack uses; never hand-edit the timeline) and record the fill/submission (fill_record) and path step. Mark the job state awaiting_ack, next action read the acknowledgement.')
    L.push('5. Immediately read the mail for the acknowledgement: run mail_live (the live read) and mail tools (or hj mail) to find the employer\'s acknowledgement or reply, then log the acknowledgement/response lines on the timeline; update the path outcome and job state (tracking or closed) and report what was sent, the reference, and what happens next.')
  } else {
    L.push('This is the PREPARE phase: get the job ready for the owner to send, or for the apply step.')
    L.push('1. If the role is not assessed yet, run the assess chain (posting_save if needed, assess_form, assess_source, assess_facts, assess_second when asked, assess_legitimacy, assess_class, assess_gates, assess_evidence, assess_score, assess_against, assess_review when asked, assess_commit) and stop at any gate/legitimacy fail. Do not force a wrong branch: the class/route guard holds for review.')
    L.push('2. Follow your strategy. Draft if needed (draft_plan, draft_company, draft_write, draft_read fresh context, draft_commit) and pack (pack_cv, pack_tailor, pack_reword if needed, pack_commit) so the tailored CV, answers and SEND.md are ready and linted. Update the path steps as you go.')
    L.push('3. Do not submit and do not send anything in this phase. Do not open a form that submits; do not message/email anyone. If the strategy has a step for finding people, or says people are core, find and research the right people and record them with the contact tools, but no outreach without owner approval.')
    L.push('4. When the pack is ready, record the job state ready and next action (hj job update ' + appId + ' --state ready --next "Owner: apply for me or name the role to send"), update the path, and tell Hax in one line what is ready and what the owner still decides.')
  }
  L.push('')
  L.push('Do not message or email any real person without the owner\'s yes; do not submit any other role; never type a timeline line or file by hand where an hj tool covers it. If anything conflicts, stop and report. End with log_entry: what you did, files, how to check it.')
  return L.join('\n')
}
