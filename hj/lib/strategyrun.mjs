// Plan 058 slice 2: one run for each real attempt to carry out a strategy step.
//
// The engine, not Hax, creates a run when a step is due, checks its requirements there, and records the outcome,
// evidence, cost and time. A run that is missing a requirement is recorded as blocked and wakes nobody. Two real
// abilities are wired here: people (browser) and mail-read (mail). Later slices put every ability and tool on the same
// record; the run shape and the active context are the foundation they use.
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'
import { ACTIVE_TTL_MS, activeRun, clearActiveRun, setActiveRun } from './runcontext.mjs'
import { readStrategy, readStrategyVersion, stepsOf } from './strategy.mjs'
import { abilityOf } from './ladder.mjs'
import { contractProblems, resolveAbilityRequirements, resolveStrategyRequirements } from './requirements.mjs'
import { occurrences } from './strategyproof.mjs'
import { readContext } from './jobsubjects.mjs'

export const RUN_SCHEMA = 'hax.strategy-run/1'
export const RUN_DIR = 'campaign/strategies/runs'
export const RUN_ID = /^srun-[a-z0-9-]{8,}$/
export const RUN_STATUSES = Object.freeze(['blocked', 'open', 'done', 'acted', 'incomplete'])
export const RUN_ACTIVE_TTL_MS = ACTIVE_TTL_MS

/** The two abilities wired in this slice. Every tool in the list needs an active run of that ability. */
export const RUN_TOOL_ABILITIES = Object.freeze({
  mail_live: 'mail-read',
  mail_search: 'mail-read',
  mail_thread: 'mail-read',
  mail_message: 'mail-read',
  mail_attachment: 'mail-read',
  mail_labels: 'mail-read',
  mail_review: 'mail-read',
  mail_decide: 'mail-read',
  mail_propose: 'mail-read',
  mail_apply: 'mail-read',
  contact_add: 'people',
  contact_research: 'people',
  site_fill: 'apply',
})

/** Job-seeking tools that must sit inside the host's active run. Non-job work (setup, repair, record, strategy) is not here. */
export const JOB_ACTION_TOOLS = new Set([
  'timeline_add', 'pack', 'fill_record', 'refill_plan', 'posting_save', 'review_record', 'lead_add', 'way_plan', 'site_fill',
  'save_role', 'unsave_role', 'saved_list', 'hold_set', 'hold_lift', 'hold_list', 'agency',
  'event_add', 'research_add', 'source_posting', 'source_check', 'posting_gates', 'posting_facts', 'profile_gate',
  'assess_form', 'assess_source', 'assess_facts', 'assess_second', 'assess_legitimacy', 'assess_class', 'assess_gates',
  'assess_evidence', 'assess_score', 'assess_against', 'assess_review', 'assess_commit', 'assess_override', 'assess_status',
  'draft_plan', 'draft_company', 'draft_write', 'draft_read', 'draft_commit', 'pack_cv', 'pack_reword', 'pack_commit', 'pack_tailor', 'cv_edit',
  'case_build', 'case_show', 'case_check', 'case_audit', 'case_critic', 'case_ready',
  'contact_add', 'contact_stage', 'contact_show', 'contact_due', 'contact_route', 'contact_research', 'contact_reach',
  'way_show', 'jobs_same', 'jobs_close', 'jobs_reopen', 'jobs_join',
  'mail_review', 'mail_decide', 'mail_propose', 'mail_apply', 'mail_live', 'mail_search', 'mail_thread', 'mail_message',
  'mail_attachment', 'mail_labels', 'mail_label_create', 'mail_file', 'mail_draft', 'mail_compose', 'mail_notify',
])

/** Operations that are the person's own press or setup, even when they name a role. */
const NON_JOB_OPS = new Set(['contest_gate', 'check_dispute', 'mail_connect', 'mail_disconnect', 'permission_set', 'mail_tool_permission_set'])

/** The ability whose requirements a direct owner request carries for each app task operation. */
export const OWNER_TASK_ABILITIES = Object.freeze({
  prepare_role: ['check-fit', 'documents'],
  check_role: ['check-fit'],
  onboard_pack: ['documents'],
  walk_application: ['apply', 'documents'],
  prepare_interview: ['check-fit'],
  lead_ready: ['check-fit', 'documents'],
  job_get_ready: ['check-fit', 'documents'],
  job_apply: ['apply'],
  way_start: ['people'],
  way_change: ['people'],
  way_ask: ['check-fit'],
  person_ask: ['check-fit'],
})

/** Whether a tool is job-seeking work at all. Unknown job work is refused; setup and record tools are not here. */
export function isJobTool(tool, args = {}) {
  if (JOB_ACTION_TOOLS.has(tool) || Object.prototype.hasOwnProperty.call(RUN_TOOL_ABILITIES, tool)) return true
  if (tool === 'op_run' && (args?.app_id || args?.contact_id) && !NON_JOB_OPS.has(String(args?.name ?? args?.op ?? ''))) return true
  return false
}

const stamp = (d = new Date()) => new Date(d).toISOString().replace(/\.\d{3}Z$/, 'Z')
const nowOf = (value) => (value instanceof Date ? value : new Date(value ?? Date.now()))
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fail = (message) => { throw new Error(`strategy run: ${message}`) }
const dirOf = (root) => join(paths(root).root, ...RUN_DIR.split('/'))
const fileOf = (root, id) => join(dirOf(root), `${id}.json`)
const safeId = (id) => (typeof id === 'string' && RUN_ID.test(id) ? id : null)

function newRunId(root, now) {
  const at = stamp(now).replace(/[-:]/g, '').replace('T', '-').replace('Z', '')
  for (let i = 0; i < 5; i += 1) {
    const id = `srun-${at}-${randomBytes(3).toString('hex')}`
    if (!existsSync(fileOf(root, id))) return id
  }
  return fail('could not make a new run id')
}

function writeLocked(root, run) {
  const file = fileOf(root, run.id)
  mkdirSync(dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, `${JSON.stringify(run, null, 2)}\n`)
  renameSync(tmp, file)
  return run
}

function writeRun(root, run) {
  mkdirSync(dirOf(root), { recursive: true })
  return withLock(fileOf(root, run.id), () => writeLocked(root, run))
}

/** One run by id, or null when it is missing or damaged. */
export function readRun(root, id) {
  const safe = safeId(id)
  if (!safe) return null
  const file = fileOf(root, safe)
  if (!existsSync(file)) return null
  try {
    const run = JSON.parse(readFileSync(file, 'utf8'))
    if (!plain(run) || run.schema !== RUN_SCHEMA || run.id !== safe || !RUN_STATUSES.includes(run.status)) return null
    return { ...run, source: run.source === 'owner' ? 'owner' : 'strategy' }
  } catch { return null }
}

/** Every run, oldest first. A damaged file is left out; it is never read as a good run. */
export function readRuns(root, { strategy = null, step = null, status = null, due_key = null, source = null } = {}) {
  let names = []
  try { names = readdirSync(dirOf(root)) } catch { return [] }
  const runs = []
  for (const name of names.filter((n) => /^srun-.*\.json$/.test(n)).sort()) {
    const run = readRun(root, name.slice(0, -5))
    if (!run) continue
    if (source && run.source !== source) continue
    if (strategy && run.strategy !== strategy) continue
    if (step && run.step !== step) continue
    if (status && run.status !== status) continue
    if (due_key && run.due_key !== due_key) continue
    runs.push(run)
  }
  return runs.sort((a, b) => String(a.started_at ?? '').localeCompare(String(b.started_at ?? '')) || String(a.id).localeCompare(String(b.id)))
}

function requirementsOf(run) {
  return Array.isArray(run?.requirements) ? run.requirements : []
}

function compactRequirements(list) {
  return (Array.isArray(list) ? list : []).map((r) => ({
    key: r.key, kind: r.kind, ref: r.ref, label: r.label, state: r.state,
    ...(r.detail ? { detail: r.detail } : {}),
    ...(r.state === 'missing' && r.action ? { action: r.action } : {}),
  }))
}

function stepInfo(root, strategy, step, now) {
  const problems = []
  if (step.ability && !abilityOf(step.ability)) problems.push(`HaxJobs has no ability "${step.ability}"`)
  if (step.ability && abilityOf(step.ability)) {
    const issues = contractProblems(abilityOf(step.ability))
    if (issues.length) problems.push(`the ability "${step.ability}" has no complete contract (${issues.join('; ')})`)
  }
  if (!step.ability && step.actor !== 'person') problems.push('the step names no ability')
  const resolved = resolveStrategyRequirements(root, strategy, { now })
  const list = resolved.steps[step.id]?.requirements ?? []
  return { requirements: compactRequirements(list), missing: list.filter((r) => r.state === 'missing'), problems }
}

function blockedWords(missing, problems) {
  const why = [
    ...missing.map((r) => `${r.label} is not ready`),
    ...problems,
  ]
  return why.length ? `Blocked: ${why.join('; ')}.` : 'Blocked: the step cannot run.'
}

function blockedKeys(missing, problems) {
  return [...missing.map((r) => r.key), ...problems.map((p) => `problem:${p}`)]
}

function fingerprintOf(missing, problems) {
  return JSON.stringify({ missing: missing.map((r) => r.key).sort(), problems: [...problems].sort() })
}

function subjectOf(due) {
  if (!due?.about) return null
  return { id: String(due.about), name: due.about_name ? String(due.about_name) : null, ...(due.app_id ? { kind: 'job' } : {}) }
}

function makeRun(root, { strategy, step, due, status, info, now, id = null }) {
  const missing = status === 'blocked' ? info.missing : []
  const problems = status === 'blocked' ? info.problems : []
  const at = stamp(now)
  return {
    schema: RUN_SCHEMA,
    id: id ?? newRunId(root, now),
    source: 'strategy',
    strategy: strategy.id,
    version: strategy.version,
    step: step.id,
    ability: step.ability ?? null,
    actor: step.actor,
    subject: subjectOf(due),
    trigger: 'due',
    due_key: due?.key ?? null,
    due_at: due?.due_at ?? null,
    status,
    requirements: info.requirements,
    ...(status === 'blocked' ? { blocked_by: blockedKeys(missing, problems), blocked_fingerprint: fingerprintOf(missing, problems), outcome: { kind: 'blocked', says: blockedWords(missing, problems), blocked_by: blockedKeys(missing, problems) } } : { outcome: null }),
    actions: [],
    evidence: [],
    cost: { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null },
    started_at: at,
    updated_at: at,
    finished_at: status === 'blocked' ? at : null,
  }
}

function strategyOfRun(root, run) {
  if (!run?.strategy || !Number.isInteger(run.version)) return null
  const strategy = readStrategyVersion(root, run.strategy, run.version) ?? readStrategy(root, run.strategy)
  return strategy ?? null
}

/**
 * Prepare a due step's run before anything wakes or acts. A missing requirement records one blocked run with the
 * reason and returns it; repeated ticks with the same missing requirements reuse it. When the requirements are met a
 * new open run is made for the next attempt. The caller queues the wake only for an open run.
 */
export function prepareDueStepRun(root, due, { now = new Date() } = {}) {
  if (due?.kind !== 'strategy_step') return { skip: true, reason: 'not a strategy step' }
  const at = nowOf(now)
  const version = due.labels?.[0]?.version ?? due.version ?? null
  const strategy = (version ? readStrategyVersion(root, due.strategy, version) : null) ?? readStrategy(root, due.strategy)
  if (!strategy) return { skip: true, reason: 'the strategy is not there' }
  const step = stepsOf(strategy).find((s) => s.id === due.step)
  if (!step) return { skip: true, reason: 'the step is not there' }
  if (step.sends || step.starts.on === 'person') return { skip: true, reason: 'the step is not started by the engine' }
  const info = stepInfo(root, strategy, step, at)
  const missing = info.missing
  const problems = info.problems
  const blocked = missing.length > 0 || problems.length > 0
  const existing = readRuns(root, { due_key: due.key })
  if (blocked) {
    const fingerprint = fingerprintOf(missing, problems)
    const reused = existing.find((run) => run.status === 'blocked' && run.blocked_fingerprint === fingerprint)
    if (reused) return { run: reused, blocked: true, reused: true }
    const run = writeRun(root, makeRun(root, { strategy, step, due, status: 'blocked', info, now: at }))
    return { run, blocked: true }
  }
  const open = existing.find((run) => run.status === 'open')
  if (open) return { run: open, blocked: false, reused: true }
  const run = writeRun(root, makeRun(root, { strategy, step, due, status: 'open', info, now: at }))
  return { run, blocked: false }
}

function markBlocked(root, run, info, now) {
  const missing = info.missing
  const problems = info.problems
  const keys = blockedKeys(missing, problems)
  const next = {
    ...run,
    status: 'blocked',
    requirements: info.requirements,
    blocked_by: keys,
    blocked_fingerprint: fingerprintOf(missing, problems),
    outcome: { kind: 'blocked', says: blockedWords(missing, problems), blocked_by: keys },
    cost: { ...(run.cost ?? {}), actions: run.actions?.length ?? 0, tool_ms: run.cost?.tool_ms ?? 0, time_ms: Math.max(0, now.getTime() - Date.parse(run.started_at)), model_tokens: run.cost?.model_tokens ?? null },
    updated_at: stamp(now),
    finished_at: stamp(now),
  }
  const saved = writeRun(root, next)
  clearActiveRun(root, { runId: run.id, now })
  return saved
}

function freshCheck(root, run, now) {
  const strategy = strategyOfRun(root, run)
  if (!strategy) return { error: 'the strategy version is missing' }
  const step = stepsOf(strategy).find((s) => s.id === run.step)
  if (!step) return { error: 'the step is missing' }
  const info = stepInfo(root, strategy, step, now)
  if (info.missing.length || info.problems.length) return { info, error: blockedWords(info.missing, info.problems) }
  return { info }
}

const OWNER_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/
const ownerRequestId = () => `owner-${randomBytes(5).toString('hex')}`

function ownerInfo(root, run, now) {
  const abilities = Array.isArray(run.abilities) && run.abilities.length ? run.abilities : (run.ability ? [run.ability] : [])
  if (!abilities.length) return { requirements: [], missing: [], problems: ['the owner request names no ability'] }
  const requirements = new Map()
  const problems = []
  for (const id of abilities) {
    const found = resolveAbilityRequirements(root, id, { now })
    for (const req of found.requirements) if (!requirements.has(req.key)) requirements.set(req.key, req)
    for (const problem of found.problems) if (!problems.includes(problem)) problems.push(problem)
  }
  const list = [...requirements.values()]
  return { requirements: compactRequirements(list), missing: list.filter((r) => r.state === 'missing'), problems }
}

function ownerCheck(root, run, now) {
  const info = ownerInfo(root, run, now)
  if (info.missing.length || info.problems.length) return { info, error: blockedWords(info.missing, info.problems) }
  return { info }
}

/**
 * The host records a direct request from the person for one named role (or one contact) and one action. It is not a
 * strategy step; the run says so with source "owner" and carries the people request. Requirements are checked here,
 * before any agent starts; a missing one records a blocked owner run and nothing wakes.
 */
export function startOwnerRun(root, { subject, action, abilities, ownerWords = null, now = new Date(), id = null } = {}) {
  const at = nowOf(now)
  if (!plain(subject) || !['job', 'contact'].includes(subject.kind) || !OWNER_ID.test(String(subject.id ?? ''))) fail('an owner request needs one named job or contact')
  const act = String(action ?? '').trim()
  if (!act) fail('an owner request needs one action')
  const list = [...new Set((Array.isArray(abilities) ? abilities : []).filter(Boolean).map(String))]
  if (!list.length) fail('an owner request names the ability it serves')
  const base = {
    schema: RUN_SCHEMA,
    id: id ?? newRunId(root, at),
    source: 'owner',
    strategy: null,
    version: null,
    step: null,
    ability: list[0],
    abilities: list,
    actor: 'hax',
    subject: { kind: subject.kind, id: String(subject.id), name: subject.name ? String(subject.name).slice(0, 160) : null },
    trigger: 'owner',
    due_key: null,
    due_at: null,
    owner_request: {
      id: ownerRequestId(), by: 'person', action: act.slice(0, 80),
      ...(subject.kind === 'job' ? { role: String(subject.id) } : { contact_id: String(subject.id) }),
      ...(ownerWords && String(ownerWords).trim() ? { words: String(ownerWords).replace(/\s+/g, ' ').trim().slice(0, 500) } : {}),
    },
    status: 'open',
    requirements: [],
    actions: [],
    evidence: [],
    cost: { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null },
    started_at: stamp(at),
    updated_at: stamp(at),
    finished_at: null,
  }
  const info = ownerInfo(root, base, at)
  const blocked = info.missing.length > 0 || info.problems.length > 0
  const run = {
    ...base,
    status: blocked ? 'blocked' : 'open',
    requirements: info.requirements,
    ...(blocked
      ? { blocked_by: blockedKeys(info.missing, info.problems), blocked_fingerprint: fingerprintOf(info.missing, info.problems), outcome: { kind: 'blocked', says: blockedWords(info.missing, info.problems), blocked_by: blockedKeys(info.missing, info.problems) }, finished_at: stamp(at) }
      : { outcome: null }),
  }
  writeRun(root, run)
  return blocked ? { ok: false, blocked: true, run } : { ok: true, run }
}

/** Issue the active context for an owner run. The host calls this once it has the agent session to wake. */
export function claimOwnerRun(root, runId, { sessionId = null, now = new Date(), ttlMs = ACTIVE_TTL_MS } = {}) {
  const at = nowOf(now)
  if (activeRun(root, { now: at })) return { ok: false, error: 'another strategy run is already active' }
  const run = readRun(root, runId)
  if (!run || run.source !== 'owner') return { ok: false, error: 'the owner run is not there' }
  if (run.status !== 'open') return { ok: false, blocked: run.status === 'blocked', error: `the run is ${run.status}, not open`, run }
  const check = ownerCheck(root, run, at)
  if (check.error) {
    const blocked = markBlocked(root, run, check.info, at)
    return { ok: false, blocked: true, run: blocked, error: check.error }
  }
  try {
    const active = setActiveRun(root, run.id, { now: at, ttlMs, source: 'owner', ability: run.ability, abilities: run.abilities, subject: run.subject, ownerRequest: run.owner_request, sessionId })
    return { ok: true, run, active }
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) }
  }
}

/** Close an owner run that could not be started or whose agent could not be woken. */
export function cancelOwnerRun(root, runId, { now = new Date(), says = 'The owner request did not start.' } = {}) {
  const at = nowOf(now)
  const run = readRun(root, runId)
  if (!run) return null
  if (run.status !== 'open') { clearActiveRun(root, { runId: run.id, now: at }); return run }
  const cost = run.cost ?? { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null }
  const next = {
    ...run,
    status: 'incomplete',
    outcome: { kind: 'incomplete', says: String(says ?? 'The owner request did not start.').slice(0, 240) },
    cost: { ...cost, actions: run.actions?.length ?? 0, time_ms: Math.max(0, at.getTime() - Date.parse(run.started_at)) },
    updated_at: stamp(at),
    finished_at: stamp(at),
  }
  const saved = writeRun(root, next)
  clearActiveRun(root, { runId: run.id, now: at })
  return saved
}

/**
 * Claim an open run for a waking agent. The host calls this immediately before it wakes the agent; the active context
 * is issued here. Requirements are checked again at this moment. If they are no longer met, the run becomes blocked
 * and nothing is woken.
 */
export function claimRunForWake(root, runId, { now = new Date(), ttlMs = ACTIVE_TTL_MS } = {}) {
  const at = nowOf(now)
  const current = activeRun(root, { now: at })
  if (current) return { ok: false, blocked: false, error: 'another strategy run is already active' }
  const run = readRun(root, runId)
  if (!run) return { ok: false, blocked: false, error: 'the strategy run is not there' }
  if (run.status !== 'open') return { ok: false, blocked: run.status === 'blocked', error: `the run is ${run.status}, not open`, run }
  const check = freshCheck(root, run, at)
  if (check.error) {
    if (check.info) {
      const blocked = markBlocked(root, run, check.info, at)
      return { ok: false, blocked: true, run: blocked, error: check.error }
    }
    return { ok: false, blocked: false, error: check.error }
  }
  try {
    const active = setActiveRun(root, run.id, { now: at, ttlMs, source: 'strategy', strategy: run.strategy, version: run.version, step: run.step, ability: run.ability, subject: run.subject })
    return { ok: true, run, active }
  } catch (error) {
    return { ok: false, blocked: false, error: String(error?.message ?? error) }
  }
}

/** Give up a claimed run when the wake could not be delivered. The run stays open for the next pass. */
export function releaseRunForWake(root, { runId, now = new Date() } = {}) {
  return clearActiveRun(root, { runId, now: nowOf(now) })
}

function runToolProblem(tool) {
  if (!Object.prototype.hasOwnProperty.call(RUN_TOOL_ABILITIES, tool)) return null
  return RUN_TOOL_ABILITIES[tool]
}

const APP_IDS = ['app_id', 'app', 'apps', 'role_id', 'job']
const CONTACT_IDS = ['id', 'contact_id', 'contacts', 'person_id']
const idsIn = (args, fields) => [...new Set(fields.flatMap((key) => [args?.[key]].flat()).filter((v) => typeof v === 'string' && OWNER_ID.test(v)))]

function ownerSubjectProblem(run, args) {
  const subject = run.subject
  if (!subject?.kind || !subject.id) return null
  const ids = subject.kind === 'job' ? idsIn(args, APP_IDS) : idsIn(args, CONTACT_IDS)
  const wrong = ids.filter((id) => id !== subject.id)
  return wrong.length ? `The person's direct request is for ${subject.id} only; this call names ${wrong.join(', ')}.` : null
}

/**
 * The one boundary for job-seeking work. A tool call must sit inside the host's active run. Hax does not supply the
 * run and cannot widen it. A due step run allows the tools of its ability; a direct owner request allows work for the
 * one named role or contact, and never for another one. Requirements are checked again before the action.
 */
export function checkJobTool(root, tool, { args = {}, now = new Date() } = {}) {
  if (!isJobTool(tool, args)) return { ok: true, protected: false, run: null }
  const at = nowOf(now)
  const active = activeRun(root, { now: at })
  if (!active) return { ok: false, error: 'No active strategy run. Work only starts from a due step in the agreed plan or from the person\'s direct request for one role; the app attaches the run for you.' }
  const run = readRun(root, active.run_id)
  if (!run) return { ok: false, error: 'The active strategy run record is missing. Stop and tell the person the run could not be found.' }
  const source = run.source ?? 'strategy'
  const same = source === 'owner'
    ? active.source === 'owner' && run.owner_request?.id === active.owner_request?.id && run.subject?.id === active.subject?.id
    : active.source === 'strategy' && run.strategy === active.strategy && run.version === active.version && run.step === active.step && (run.ability ?? null) === (active.ability ?? null)
  if (!same) {
    return { ok: false, error: 'The active run does not match this work. Stop and ask the app to issue a new run.' }
  }
  if (run.status !== 'open') return { ok: false, error: `The strategy run is ${run.status}, so it cannot act.` }
  if (source === 'owner') {
    const wrongRole = ownerSubjectProblem(run, args)
    if (wrongRole) return { ok: false, error: wrongRole }
    const check = ownerCheck(root, run, at)
    if (check.error) {
      if (check.info) {
        markBlocked(root, run, check.info, at)
        return { ok: false, blocked: true, error: check.error }
      }
      return { ok: false, error: check.error }
    }
    return { ok: true, protected: true, run, active }
  }
  const mapped = runToolProblem(tool)
  if (mapped && run.ability !== mapped) return { ok: false, error: `This tool belongs to "${mapped}", but the active run is for "${run.ability ?? 'no ability'}".` }
  if (mapped) {
    const contract = abilityOf(mapped)
    if (!contract || contractProblems(contract).length) return { ok: false, error: `The ability "${mapped}" has no complete contract, so its tools cannot act.` }
  }
  const check = freshCheck(root, run, at)
  if (check.error) {
    if (check.info) {
      markBlocked(root, run, check.info, at)
      return { ok: false, blocked: true, error: check.error }
    }
    return { ok: false, error: check.error }
  }
  return { ok: true, protected: true, run, active }
}

/** Kept as the name Hax's tools used before the boundary covered every job tool. */
export function checkToolRun(root, tool, options = {}) {
  return checkJobTool(root, tool, options)
}

function evidenceList(items) {
  if (!items) return []
  const list = Array.isArray(items) ? items : [items]
  return list.filter((item) => plain(item) && item.kind).map((item) => ({ ...item, at: item.at ?? new Date().toISOString().replace(/\.\d{3}Z$/, 'Z') }))
}

/** Record one successful tool action in the active run: what it did, how long it took and what it produced. */
export function noteToolAction(root, tool, { runId, startedAt = null, result = null, evidence = null, summary = null, now = new Date(), dry = false } = {}) {
  if (!runId || dry) return null
  const at = nowOf(now)
  let updated = null
  withLock(fileOf(root, runId), () => {
    const run = readRun(root, runId)
    if (!run || run.status !== 'open') return
    const ms = startedAt instanceof Date ? Math.max(0, at.getTime() - startedAt.getTime()) : Number.isFinite(startedAt) ? Math.max(0, at.getTime() - startedAt) : 0
    const action = { tool, at: stamp(at), ms, ...(summary ? { summary: String(summary).slice(0, 200) } : {}) }
    const ev = evidenceList(evidence)
    const cost = run.cost ?? { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null }
    updated = {
      ...run,
      actions: [...(run.actions ?? []), action],
      evidence: [...(run.evidence ?? []), ...ev],
      cost: { ...cost, actions: (cost.actions ?? 0) + 1, tool_ms: (cost.tool_ms ?? 0) + ms },
      updated_at: stamp(at),
    }
    writeLocked(root, updated)
  })
  return updated ? completeRunFromStep(root, runId, { now: at }) : null
}

/**
 * When a step's own proof is now present, finish its open run as done. The proof must have happened during this run.
 * A step without a done proof is never marked done here.
 */
export function completeRunFromStep(root, runId, { now = new Date() } = {}) {
  const at = nowOf(now)
  const run = readRun(root, runId)
  if (!run || run.status !== 'open') return run
  const strategy = strategyOfRun(root, run)
  const step = strategy ? stepsOf(strategy).find((s) => s.id === run.step) : null
  if (!step?.done) return run
  let hit = []
  try {
    const ctx = readContext(root, { now: at })
    hit = occurrences(ctx, strategy, { id: step.id, proof: step.done.proof }).filter((o) => o.ts >= run.started_at)
  } catch { hit = [] }
  if (!hit.length) return run
  const evidence = [...(run.evidence ?? [])]
  if (!evidence.some((e) => e.kind === 'step_proof')) {
    evidence.push({ kind: 'step_proof', by: step.done.proof.by, at: hit[0].ts, ...(hit[0].about ? { about: hit[0].about } : {}) })
  }
  const cost = run.cost ?? { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null }
  const next = {
    ...run,
    status: 'done',
    outcome: { kind: 'done', says: `The step is proven: ${step.done.says}.` },
    evidence,
    cost: { ...cost, actions: run.actions?.length ?? cost.actions ?? 0, time_ms: Math.max(0, at.getTime() - Date.parse(run.started_at)) },
    updated_at: stamp(at),
    finished_at: stamp(at),
  }
  const saved = writeRun(root, next)
  clearActiveRun(root, { runId: run.id, now: at })
  return saved
}

/** Attach a proof recorded by Hax to the active run when it is the step's own proof, and finish the run. */
export function attachProofToActiveRun(root, { proof, now = new Date() } = {}) {
  const at = nowOf(now)
  const active = activeRun(root, { now: at })
  if (!active || !proof) return null
  const run = readRun(root, active.run_id)
  if (!run || run.status !== 'open') return null
  const labels = Array.isArray(proof.labels) ? proof.labels : []
  if (!labels.some((l) => l.strategy === run.strategy && (l.step ?? null) === run.step)) return null
  const strategy = strategyOfRun(root, run)
  const step = strategy ? stepsOf(strategy).find((s) => s.id === run.step) : null
  if (!step?.done) return null
  if (proof.name !== (step.done.proof.as ?? step.id)) return null
  const evidence = [...(run.evidence ?? [])]
  if (!evidence.some((e) => e.kind === 'proof' && e.id === proof.id)) evidence.push({ kind: 'proof', id: proof.id, by: proof.by_proof, name: proof.name, ...(proof.ref ? { ref: proof.ref } : {}) })
  const next = {
    ...run,
    evidence,
    cost: { ...(run.cost ?? {}), actions: run.actions?.length ?? 0, tool_ms: run.cost?.tool_ms ?? 0, time_ms: Math.max(0, at.getTime() - Date.parse(run.started_at)) },
    updated_at: stamp(at),
  }
  writeRun(root, next)
  return completeRunFromStep(root, run.id, { now: at })
}

/** End the active run at the end of the agent's turn: done if its proof came in, acted if it acted, else incomplete. */
export function finishActiveRun(root, { now = new Date(), reason = null, sessionId = null } = {}) {
  const at = nowOf(now)
  const active = activeRun(root, { now: at })
  if (!active) return null
  // A direct owner request is tied to the agent session the host started. A due run has no session and is ended by
  // Hax's own chat turn.
  if (sessionId && active.session_id && active.session_id !== sessionId) return null
  const run = readRun(root, active.run_id)
  if (!run) { clearActiveRun(root, { runId: active.run_id, now: at }); return null }
  if (run.status === 'open') {
    const done = completeRunFromStep(root, run.id, { now: at })
    if (done?.status === 'done') return done
    const current = readRun(root, run.id) ?? run
    if (current.status === 'open') {
      const acted = (current.actions?.length ?? 0) > 0 || (current.evidence?.length ?? 0) > 0
      const status = acted ? 'acted' : 'incomplete'
      const why = reason && typeof reason === 'string' ? ` The turn ended: ${reason}.` : ''
      const outcome = acted
        ? { kind: 'acted', says: `The run acted and recorded evidence; the step is not marked done yet.${why}` }
        : { kind: 'incomplete', says: `The turn ended before the run did anything.${why}` }
      const cost = current.cost ?? { actions: 0, tool_ms: 0, time_ms: 0, model_tokens: null }
      const next = { ...current, status, outcome, cost: { ...cost, actions: current.actions?.length ?? 0, time_ms: Math.max(0, at.getTime() - Date.parse(current.started_at)) }, updated_at: stamp(at), finished_at: stamp(at) }
      writeRun(root, next)
      clearActiveRun(root, { runId: run.id, now: at })
      return next
    }
    clearActiveRun(root, { runId: run.id, now: at })
    return current
  }
  clearActiveRun(root, { runId: run.id, now: at })
  return run
}

/** Counts for the review and the plan read. Cost is taken from the runs, never guessed. */
export function summariseRuns(runs) {
  const list = Array.isArray(runs) ? runs : []
  const count = (status) => list.filter((r) => r.status === status).length
  const sum = (fn) => list.reduce((n, r) => n + (Number(fn(r)) || 0), 0)
  const last = [...list].sort((a, b) => String(a.started_at ?? '').localeCompare(String(b.started_at ?? '')) || String(a.id).localeCompare(String(b.id))).at(-1) ?? null
  return {
    total: list.length,
    owner: list.filter((r) => r.source === 'owner').length,
    blocked: count('blocked'),
    open: count('open'),
    done: count('done'),
    acted: count('acted'),
    incomplete: count('incomplete'),
    actions: sum((r) => r.actions?.length ?? r.cost?.actions),
    evidence: sum((r) => r.evidence?.length),
    tool_ms: sum((r) => r.cost?.tool_ms),
    time_ms: sum((r) => r.cost?.time_ms),
    model_tokens: list.some((r) => Number.isFinite(r.cost?.model_tokens)) ? sum((r) => r.cost?.model_tokens) : null,
    last_at: last?.finished_at ?? last?.started_at ?? null,
  }
}
