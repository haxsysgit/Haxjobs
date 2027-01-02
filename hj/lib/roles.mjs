// Plan 047: who may do what in the team. Hax leads; each saved agent works its own jobs from finding to follow-up. An
// agent is as able as Hax, but it may not change another agent's job, the person's facts, or the team and its rules.
//
// The host decides which agent a chat belongs to (its preset), never the agent. The same rules judge an app tool, an
// `hj` command (the host stamps DSH_HAX_AGENT on every shell call) and a direct file change. A refusal changes nothing,
// says whose job it is and how to pass it on. An unlisted tool or command that writes is refused for an agent, so a new
// one cannot slip past; roles.test.mjs lists them all.
//
// Kinds: read (anyone), job (the job's own agent), shared (any agent), talk (the team record, always as itself),
// hax (Hax only), person (only the person, in the app).
import { existsSync, realpathSync } from 'node:fs'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { homeFor, paths } from './root.mjs'
import { COLOUR_NAMES, withLooks } from './agent-looks.mjs'
import { assignJob, notesNow, readProposals, readRoster, releaseJob } from './agents.mjs'
import { readJob, updateJob } from './jobteam.mjs'
import { CREATOR_PRESET } from './creator-mode.mjs'
export { CREATOR_PRESET }

export const AGENT_ENV = 'DSH_HAX_AGENT'
const TRACK_PRESET = 'hax-track-'
/** Native tools Creator Hax may call. Its own router tools arrive as mcp__hj__ tools and are judged below. */
export const CREATOR_NATIVE_TOOLS = new Set(['run_code', 'todo_write', 'update_plan', 'skill', 'read', 'glob', 'grep', 'read_image'])
const JOB_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/

/** `hax-track-ai-software` and `ai-software` are the same agent; everything else is Hax. */
export const agentName = (value) => {
  const v = String(value ?? '').trim()
  return v.startsWith(TRACK_PRESET) ? v.slice(TRACK_PRESET.length) : v || 'hax'
}
export const agentOfPreset = (preset) => {
  const value = String(preset ?? '')
  if (value === CREATOR_PRESET) return CREATOR_PRESET
  return value.startsWith(TRACK_PRESET) ? agentName(value) : 'hax'
}

// ----- the tools -----

export const READ_TOOLS = new Set([
  'team_review', 'app_settings',
  'strategy_list', 'strategy_show', 'strategy_starters', 'boards_list', 'boards_try', 'model_diagnose',
  'timeline_status', 'timeline_check', 'brief', 'answer', 'lint', 'document_text', 'document_list', 'elicitation_view',
  'onboard_gaps', 'onboard_notes', 'site_find', 'contact_show', 'contact_due', 'contact_route', 'way_show', 'scripts',
  'next', 'profile_list', 'profile_route', 'profile_gate', 'jobs_same', 'rules_list', 'rules_check', 'hold_list', 'agency', 'saved_list', 'op_list',
  'posting_gates', 'model_get', 'model_find', 'model_history', 'review_check', 'surface_due', 'runs_show', 'map_where', 'map_check',
  'creator_catalogue', 'creator_guide', 'creator_jobs', 'creator_rule_check', 'made_list',
  'model_audit', 'copies_old', 'modelling_plan', 'modelling_due', 'modelling_show', 'modelling_check', 'model_check', 'model_status',
  'assess_status', 'model_names', 'model_lease', 'mail_search', 'mail_thread', 'mail_message', 'mail_attachment',
  'mail_labels', 'mail_accounts', 'case_show', 'case_check', 'case_ready',
])

/** Whether a call writes (moved from hj-mcp, where the archive guard uses it too). An unknown tool counts as a write. */
export function toolWrites(name, args = {}) {
  if (args?.dry_run === true) return false
  if (name === 'source_posting') return Boolean(args.write || args.traced_to)
  if (name === 'source_check') return Boolean(args.write || args.add)
  if (name === 'model_names') return Boolean(args.write)
  if (name === 'model_lease') return !['status', 'check'].includes(args.action ?? 'status')
  if (name === 'case_audit') return Boolean(args.verdict)
  if (name === 'strategy_review') return args.verdict !== undefined
  if (name === 'case_critic') return args.advance !== undefined
  return !READ_TOOLS.has(name)
}

const JOB_TOOLS = new Set([
  'timeline_add', 'pack', 'fill_record', 'refill_plan', 'posting_save', 'review_record', 'lead_add', 'way_plan', 'site_fill',
  'assess_form', 'assess_source', 'assess_facts', 'assess_second', 'assess_legitimacy', 'assess_class', 'assess_gates',
  'assess_evidence', 'assess_score', 'assess_against', 'assess_review', 'assess_commit', 'assess_override',
  'draft_plan', 'draft_company', 'draft_write', 'draft_read', 'draft_commit', 'pack_cv', 'pack_reword', 'pack_commit',
  'pack_tailor', 'case_build', 'case_audit', 'case_critic', 'cv_edit', 'path_step', 'path_create', 'job_update', 'job_route',
])
const SHARED_TOOLS = new Set([
  'source_posting', 'source_check', 'mail_review', 'mail_decide', 'mail_propose', 'mail_apply', 'mail_live', 'mail_label_create',
  'mail_file', 'mail_draft', 'mail_compose', 'mail_notify', 'bank_seen', 'bank_add', 'site_set', 'contact_add', 'contact_stage', 'contact_research',
  'contact_reach', 'log_entry', 'hold_set', 'hold_lift', 'agency', 'save_role', 'unsave_role', 'foryou_tell', 'stale_check',
  'stale_settle', 'stale_undo', 'need_frame', 'surface_check', 'strategy_propose', 'research_add', 'strategy_source', 'strategy_prove', 'event_add',
  'assess_setup', 'paper_save',
])
// Plan 053b: new extensions and changes go through Creator Hax and the person's card. Hax may read the rules and
// sites, but these direct build tools would let Hax bypass the router and the host grant, so they are off for Hax.
const CREATOR_BUILD_TOOLS = new Set(['rule_draft', 'rule_agree', 'rule_end', 'rule_undo', 'boards_save', 'site_set', 'team_propose'])
const HAX_TOOLS = new Set([
  'strategy_save', 'boards_save', 'strategy_review', 'strategy_agree', 'strategy_stop', 'model_improve', 'model_improve_answer',
  'elicitation_goal', 'elicitation_hypothesis', 'elicitation_question', 'elicitation_answer', 'elicitation_strategy', 'handoff', 'rule_draft', 'rule_agree', 'rule_end', 'rule_undo', 'jobs_close', 'jobs_reopen', 'jobs_join', 'document_add', 'onboard_note',
  'profile_add', 'profile_cut', 'profile_gates', 'bank_set', 'foryou_headline', 'model_set', 'model_from_page', 'model_confirm', 'copies_keep', 'model_history', 'model_add',
  'model_names', 'model_names_write', 'model_rename', 'model_migrate', 'model_merge', 'model_lease', 'modelling_merge',
  'modelling_set', 'modelling_agree', 'team_propose', 'app_set', 'app_do', 'app_open',
])

/** The app's operations. Those on one job or contact follow the job; the rest change the search or the app itself. */
const PERSON_OPS = new Set(['permission_set', 'mail_tool_permission_set', 'contest_gate', 'check_dispute', 'track_agree', 'track_decline'])
const HAX_JOB_OPS = new Set(['never_kind'])
function opKind(name, args) {
  if (name === 'track_propose') return 'closed'
  if (PERSON_OPS.has(name)) return 'person'
  if (HAX_JOB_OPS.has(name)) return 'hax'
  if (args.app_id) return 'job'
  return args.contact_id ? 'shared' : 'hax'
}

export function toolKind(name, args = {}) {
  if (name === 'made_list') return 'read'
  if (name === 'made_tool') return 'hax'
  if (name === 'creator_route' || name === 'creator_present') return 'hax'
  if (name === 'creator_work') return 'creator'
  if (name === 'op_run') return opKind(String(args.name ?? args.op ?? ''), args)
  // The base CVs are the person's; a CV inside a job's own folder belongs to that job.
  if (name === 'cv_edit' && !jobsNamed(args).length) return 'hax'
  if (JOB_TOOLS.has(name)) return 'job'
  if (!toolWrites(name, args)) return 'read'
  if (SHARED_TOOLS.has(name)) return 'shared'
  if (HAX_TOOLS.has(name)) return 'hax'
  return 'unknown'
}

// ----- whose job it is -----

/** The agent a job belongs to: 'hax', a saved agent's id, or null when nobody has it yet. The job record decides. */
export function ownerOf(root, appId) {
  const job = readJob(root, appId)
  const agent = job ? agentName(job.agent) : 'hax'
  if (agent !== 'hax') return agent
  if (job && job.state !== 'unassigned') return 'hax'
  return readRoster(root).agents.find((a) => a.owned_jobs.includes(appId))?.id ?? null
}

const labelOf = (root, id) => {
  if (id === 'hax') return 'Hax'
  try { return withLooks(readRoster(root).agents).find((a) => a.id === id)?.team_name ?? id } catch { return id }
}

const ID_FIELDS = ['app_id', 'app', 'apps', 'ids', 'id', 'about', 'draft', 'file', 'out']
const jobIdsIn = (text) => String(text ?? '').split(/[\s:/,#|"'()]+/).filter((part) => JOB_ID.test(part))
/** The jobs a call names in the fields that name things; free text is never read for them. */
export function jobsNamed(args = {}) {
  return [...new Set(ID_FIELDS.flatMap((key) => [args?.[key]].flat()).flatMap(jobIdsIn))]
}

const refuse = (rule, reason) => ({ rule, reason })
const passOn = (id, owner) => `To pass it on, use team_message to "${owner}" about ${id} and say what is needed.`

function jobRefusal(root, agent, ids) {
  for (const id of ids) {
    const owner = ownerOf(root, id)
    if (owner && owner !== agent) return refuse('role-other-job', `${id} belongs to ${labelOf(root, owner)}, not to you. Nothing was changed. ${passOn(id, owner)}`)
  }
  return null
}

/** Hax leads, so it hands work on a job to the agent that has it. A paused agent's jobs stay open to Hax. */
function workRefusal(root, ids) {
  for (const id of ids) {
    const owner = ownerOf(root, id)
    if (!owner || owner === 'hax' || readRoster(root).agents.find((a) => a.id === owner)?.state !== 'active') continue
    return refuse('role-other-job', `${id} belongs to ${labelOf(root, owner)}, who does the work on it. Nothing was changed. Ask them with team_message to "${owner}" about ${id}; to take the job back yourself, use team_take.`)
  }
  return null
}

// What Hax still does on any job as the lead: keep its record straight, route it, and press the person's own buttons.
const LEAD_TOOLS = new Set(['timeline_add', 'lead_add', 'job_update', 'job_route', 'op_run'])
const LEAD_COMMANDS = new Set(['timeline', 'lead', 'job', 'op'])

function judge(root, { agent, kind, what, ids = [], leads = false }) {
  if (kind === 'read' || kind === 'talk') return null
  if (kind === 'creator') {
    if (agent === CREATOR_PRESET) return null
    return refuse('role-creator', `${what} is Creator Hax's tool, not ${agent === 'hax' ? 'Hax' : agent}'s. Hax routes a job with creator_route; Creator Hax builds it. Nothing was changed.`)
  }
  if (agent === CREATOR_PRESET) {
    return refuse('role-creator', `${what} is not one of Creator Hax's tools. Creator Hax reads a job, builds it with its own tools and returns the result; it does not use Hax's job-search tools or change the person's record. Nothing was changed.`)
  }
  if (kind === 'closed') return refuse('role-closed', `${what} no longer makes an agent. Nothing was changed. Hax reads team_review and suggests one with team_propose.`)
  if (kind === 'person') return refuse('role-person', `${what} is the person's own choice, made in the app. Nothing was changed. Ask them to do it there.`)
  if (agent === 'hax' && CREATOR_BUILD_TOOLS.has(what)) {
    return refuse('role-creator', `${what} is now a Creator Hax build. Nothing was changed. Route one job with creator_route; Creator Hax builds and tests it, and the person says yes on the card before anything is in force.`)
  }
  if (agent === 'hax') return kind === 'job' && !leads ? workRefusal(root, ids) : null
  if (kind === 'hax') return refuse('role-hax', `${what} is Hax's role. Nothing was changed. Suggest it to Hax with team_message.`)
  if (kind === 'job' || kind === 'shared') return jobRefusal(root, agent, ids)
  return refuse('role-unknown', `${what} has no rule for agents yet, so it is off for you. Nothing was changed. Tell Hax if you need it.`)
}

/** Why this agent may not make this tool call, or null. A broken record refuses an agent rather than guessing. */
export function toolRefusal(root, { agent = 'hax', tool, args = {} } = {}) {
  const name = String(tool ?? '')
  try { return judge(root, { agent, kind: toolKind(name, args), what: name === 'op_run' ? String(args.name ?? args.op ?? name) : name, ids: jobsNamed(args), leads: LEAD_TOOLS.has(name) }) } catch (error) {
    return agent === 'hax' ? null : refuse('role-closed', `the team records could not be read (${error.message}), so work on jobs is off until they can. Nothing was changed.`)
  }
}

// ----- the hj command line -----

const JOB_COMMANDS = new Set(['assess', 'draft', 'pack', 'case', 'posting', 'timeline', 'fill', 'way', 'lead', 'path', 'review', 'refill', 'job'])
const SHARED_COMMANDS = new Set(['contact', 'site', 'source', 'stale', 'hold', 'bin', 'save', 'unsave', 'mail', 'agency', 'strategy', 'research', 'log', 'surface'])
const TEAM_READ = new Set(['list', 'show', 'review', 'brief', 'log', 'inbox', 'wakes', 'counts', 'proposals', 'changes'])
const TEAM_TALK = new Set(['record', 'handover', 'share', 'take'])
const TEAM_PERSON = new Set(['accept', 'reject', 'edit', 'state'])

function commandKind(cmd, sub, args, agent) {
  const pos = args.filter((a) => !String(a).startsWith('--'))
  if (cmd === 'team') {
    if (!sub || TEAM_READ.has(sub)) return 'read'
    // Its own notes and its own inbox; anything else it says goes in the shared record.
    if (sub === 'note' || sub === 'ack') return !pos[1] || agentName(pos[1]) === agent ? 'talk' : 'hax'
    if (TEAM_TALK.has(sub)) return 'talk'
    if (TEAM_PERSON.has(sub)) return 'person'
    return 'hax'
  }
  if (cmd === 'op') return sub === 'run' ? opKind(String(pos[1] ?? ''), { app_id: args.includes('--app'), contact_id: args.includes('--contact-id') }) : 'read'
  if (cmd === 'job' && args.includes('--all')) return 'hax'
  if (cmd === 'bank') return sub === 'set' ? 'hax' : 'shared'
  if (cmd === 'foryou') return sub === 'headline' ? 'hax' : 'shared'
  if (cmd === 'cv') return jobsNamed({ ids: args }).length ? 'job' : 'hax'
  if (JOB_COMMANDS.has(cmd)) return 'job'
  if (SHARED_COMMANDS.has(cmd)) return 'shared'
  return 'hax'
}

// Commands the archive guard calls harmless but which are not an agent's to run.
const NOT_READS = new Set(['handoff', 'data', 'import', 'init'])

/** The same judgement for `hj <cmd> <sub> ...`. `readOnly` is the command line's own answer to "does this write?". */
function creatorBuildCommand(cmd, sub) {
  return (cmd === 'rule' && ['draft', 'agree', 'end', 'undo'].includes(sub)) || (cmd === 'boards' && sub === 'save') || (cmd === 'site' && sub === 'set') || (cmd === 'team' && sub === 'propose')
}

export function commandRefusal(root, { agent = 'hax', cmd, sub = null, args = [], readOnly = false } = {}) {
  if (!cmd || args.includes('--help') || (readOnly && !NOT_READS.has(cmd))) return null
  if (agent === 'hax' && creatorBuildCommand(cmd, sub)) return refuse('role-creator', `hj ${cmd} ${sub} is now a Creator Hax build. Nothing was changed. Route one job with creator_route; Creator Hax builds and tests it, and the person says yes on the card before anything is in force.`)
  const kind = commandKind(cmd, sub, args, agent)
  // Named things only: a value after --text, --why or another free-text flag may mention any job.
  const named = args.flatMap((a, i) => (String(a).startsWith('--') || (String(args[i - 1] ?? '').startsWith('--') && !/^--(app|id|ids|ids-json|about|job|file|draft|out)$/.test(args[i - 1])) ? [] : [a]))
  try { return judge(root, { agent, kind, what: `hj ${cmd}${sub && !String(sub).startsWith('--') ? ` ${sub}` : ''}`, ids: jobsNamed({ ids: named }), leads: LEAD_COMMANDS.has(cmd) }) } catch (error) {
    return agent === 'hax' ? null : refuse('role-closed', `the team records could not be read (${error.message}), so work on jobs is off until they can. Nothing was changed.`)
  }
}

// ----- files changed directly -----

const TEAM_FILES = /^campaign\/(?:agents|actions)(?:\/|$)|^campaign\/permissions\.json$/
const EXTENSION_FILES = /^(?:campaign\/(?:sites|watch|rules\.json)|(?:\/|\.agents\/skills))(?:\/|$)/
const HAX_FILES = /^(?:model|documents|people)(?:\/|$)|^campaign\/(?:team|jobs|strategies)(?:\/|$)|^campaign\/(?:tracks|profiles|answer-bank|timeline)\.jsonl?$|^(?:AGENTS|PERSON|CLAUDE)\.md$|^hax\.person\.json$/

const realOf = (file) => {
  // The file may not exist yet, so the nearest folder that does decides where it really is.
  let at = resolve(file); const rest = []
  while (!existsSync(at) && dirname(at) !== at) { rest.unshift(basename(at)); at = dirname(at) }
  try { return join(realpathSync(at), ...rest) } catch { return resolve(file) }
}

/** Why this agent may not write this file directly, or null. */
export function fileRefusal(root, { agent = 'hax', file, cwd = null } = {}) {
  if (agent === CREATOR_PRESET) return refuse('role-creator', 'Creator Hax may not change files directly. It builds through its own tools and returns a job result. Nothing was changed.')
  if (typeof file !== 'string' || !file) return null
  const base = realOf(paths(root).root)
  const abs = realOf(isAbsolute(file) ? file : join(cwd ?? base, file))
  // The app home's skills belong to the app and the person: a guide goes through Creator Hax and their yes.
  const appSkills = realOf(join(homeFor(root), '.agents', 'skills'))
  const appRel = relative(appSkills, abs)
  if (appRel === '' || (!appRel.startsWith('..') && !isAbsolute(appRel))) return refuse('role-creator', 'Changing a skill in the app home directly would bypass Creator Hax. Nothing was changed. Route the guide with creator_route; Creator Hax builds and tests it and the person says yes on the card.')
  const rel = relative(base, abs)
  if (rel.startsWith('..') || isAbsolute(rel)) return null
  if (TEAM_FILES.test(rel)) return judge(root, { agent, kind: 'person', what: `Changing ${rel}` })
  if (EXTENSION_FILES.test(rel)) return refuse('role-creator', `Changing ${rel} directly would bypass Creator Hax. Nothing was changed. Route the extension with creator_route; Creator Hax builds and tests it and the person says yes on the card.`)
  try {
    const ids = jobIdsIn(rel.replace(/\.jsonl?$/, ''))
    if (agent === 'hax') return rel.startsWith('campaign/applications/') ? workRefusal(root, ids) : null
    const other = jobRefusal(root, agent, ids)
    if (other) return other
  } catch (error) { return agent === 'hax' ? null : refuse('role-closed', `the team records could not be read (${error.message}). Nothing was changed.`) }
  return HAX_FILES.test(rel) ? judge(root, { agent, kind: 'hax', what: `Changing ${rel} directly` }) : null
}

const STAMP = new RegExp(`${AGENT_ENV}|\\bDSH_[A-Z_]*=|\\bunset\\s+[^;|&]*DSH_|\\benv\\s+(?:-\\S+\\s+)*(?:-i\\b|-u\\b|-\\s|--ignore-environment|--unset)|\\bexec\\s+-c\\b`)
const WRITERS = /^(?:rm|rmdir|mv|cp|tee|touch|truncate|install|ln|dd|rsync|chmod|chown|mkdir|patch|unlink|shred)$/
const RUNNERS = /^(?:node|python3?|perl|ruby|bun|deno|php|awk|gawk)$/
const CODE_WRITES = /writeFile|appendFile|createWriteStream|write_text|write_bytes|\bunlink|\brename|\brmSync|\bcopyFile|shutil\.|os\.(?:remove|replace)|open\([^)]*,\s*(?:mode\s*=\s*)?['"][wax+]|>\s*"/
const TEAM_CODE = /hj\/lib\/(?:agents|team-life|roles|jobteam|permissions|tracks|approvals|approval-actions|owner-register|modelset|teamrecord)\.mjs/

/**
 * Why this agent may not run this shell command, or null. `hj` commands judge themselves (commandRefusal), so this only
 * stops an agent hiding who it is, and changing by hand a file it could not change with a tool.
 */
export function shellRefusal(root, { agent = 'hax', command = '', cwd = null } = {}) {
  if (agent === CREATOR_PRESET) return refuse('role-creator', 'Creator Hax may not run shell commands. It builds through its own tools and returns a job result. Nothing was run.')
  const text = String(command)
  if (STAMP.test(text)) return refuse('role-identity', 'a command may not change or hide which agent is running it. Nothing was run.')
  let at = cwd ?? paths(root).root
  if (TEAM_CODE.test(text) && /\b(?:node|bun|deno)\b/.test(text) && agent !== 'hax') return refuse('role-hax', 'the team, permission and model code is not run directly; use the hj command for it. Nothing was run.')
  for (const line of text.split(/\n|;|&&|\|\||\|/)) {
    const words = line.trim().replace(/^(?:[A-Za-z_]\w*=\S*\s+)+/, '').split(/\s+/).map((w) => w.replace(/^["']|["']$/g, ''))
    const verb = basename(words[0] ?? '')
    if (verb === 'cd' && words[1]) { at = isAbsolute(words[1]) ? words[1] : join(at, words[1]); continue }
    const targets = [...line.matchAll(/(?:^|[^<>&\d])\d?>{1,2}\|?\s*["']?([^\s"'&|;()]+)/g)].map((m) => m[1])
    const files = words.slice(1).filter((w) => w && !w.startsWith('-'))
    if (verb === 'cp') targets.push(...files.slice(-1))
    else if (WRITERS.test(verb) || (/^(?:sed|perl)$/.test(verb) && words.some((w) => /^-[a-z]*i/.test(w)))) targets.push(...files)
    for (const file of targets) { const no = fileRefusal(root, { agent, file, cwd: at }); if (no) return no }
  }
  // A small program: the paths it names are judged when it also writes.
  if (text.split(/\s+/).some((w) => RUNNERS.test(basename(w))) && CODE_WRITES.test(text)) {
    for (const [file] of text.matchAll(/[\w./~-]*(?:campaign|model|documents)\/[\w./-]+/g)) { const no = fileRefusal(root, { agent, file, cwd: at }); if (no) return no }
  }
  return null
}

// ----- giving a job to an agent -----

/** The person or Hax gives a job to an agent. The roster and the job's own record agree, and a later re-route keeps it. */
export function giveJob(root, { id, job, why, by = 'hax', now = new Date() } = {}) {
  const out = assignJob(root, { id, job, why, by, now })
  if (readJob(root, job)) updateJob(root, job, { agent: id, given_to: id }, { now, by })
  return out
}

/** Takes it back: Hax holds it until it is given or routed again. */
export function takeBackJob(root, { id, job, why, by = 'hax', now = new Date() } = {}) {
  const out = releaseJob(root, { id, job, why, by, now })
  const record = readJob(root, job)
  if (record && agentName(record.agent) === agentName(id)) updateJob(root, job, { agent: 'hax', given_to: null }, { now, by })
  return out
}

// ----- what a running agent is told -----

const LIMITS = [
  'You work your own jobs from finding to follow-up. You may start fresh helpers; a helper has your limits, never more.',
  'You may read every job and record. Only the job\'s own agent may change it. To ask another agent for something, use team_message. To pass one of your own jobs on, use team_handover. Take a job offered to you with team_take.',
  'Hax leads. Facts about the person, the team, its rules and which agent gets a job are Hax\'s role: suggest a change to Hax with team_message.',
  'The app checks this before anything happens. When something is refused, nothing was changed: do not look for another way, say so plainly and pass it on.',
]

/** What the person has yet to answer, and what they turned down in the last month, so Hax does not ask twice. */
function teamNews(root, now = Date.now()) {
  let all = []
  try { all = readProposals(root).proposals } catch { return [] }
  const no = all.filter((p) => p.state === 'rejected' && now - Date.parse(p.decided_at) < 30 * 86400000).slice(-3)
  return [
    ...all.filter((p) => p.state === 'proposed').map((p) => `Waiting on Team for their yes or no: ${p.summary}`),
    ...no.map((p) => `They said no on ${String(p.decided_at).slice(0, 10)}: ${p.summary} Do not suggest it again unless something has changed.`),
  ]
}

/** The live role text for one agent, read from the roster at each step, so an edit on the Team page reaches it at once. */
export function roleText(root, { agent, helper = false } = {}) {
  if (!agent) return ''
  if (agent === CREATOR_PRESET) {
    return ['# Your role: Creator Hax', '', 'You are Creator Hax, the dedicated HaxJobs builder mode. Hax, the job-search agent, decides what this person\'s search needs and routes one job to you. You do not decide their search need and you do not change their search record.', '', 'Use creator_jobs to read queued jobs, creator_guide for the builder guide, and creator_work to accept, start, finish, fail or return a job. You cannot submit a job, approve a change, activate an extension, run shell commands or change files directly.', '', 'Build the smallest extension that meets the job using the existing mechanism for its shape. Test it. Return plain card words for the person and the test result; Hax shows the card. Never name a plugin, Cordis, MCP, a schema, a file path, a shape or a kind in the card.', '', 'A refusal changes nothing. Tell Hax what was refused and why.'].join('\n')
  }
  if (agent === 'hax') {
    let saved = []
    try { saved = readRoster(root).agents.filter((a) => a.state !== 'removed') } catch { saved = [] }
    const team = withLooks(saved)
    if (helper) return ''
    const rows = team.map((a) => `- "${a.id}", ${a.name}${a.team_name === a.name ? '' : `, shown to the person as ${a.team_name}`}, in ${COLOUR_NAMES[a.tone]}${a.state === 'paused' ? ', paused: you look after its jobs until it is started again' : ''}: ${a.purpose}`)
    const unnamed = saved.filter((a) => !a.team_name).map((a) => `"${a.id}"`)
    return ['# Your team', '', 'You lead, and the team is yours to keep right. You decide what the team needs; a new specialist role goes through Creator Hax and the person says yes or no on the card. The old direct team_propose build is refused now. Before you judge the team, or when they ask if they need an agent, read team_review: it holds the rules and how everyone is doing.', ...teamNews(root),
      ...(team.length ? ['', 'Each agent below does the work on its own jobs, from checking to follow-up, and the app refuses that work from you.', '', ...rows, '',
        'Use the id in tools and in messages to agents. When you talk to the person, call an agent by the name they are shown.',
        ...(unnamed.length ? [`No short name yet for ${unnamed.join(', ')}. A role job through Creator Hax can give one in plain words, never a pet name.`] : []),
        'New jobs go to an agent by their kind. You hold any that no working agent takes.',
        'When the person asks you to put a job aside or bring it back, do that yourself: an agent may not act on your word that they said so. For work on an agent\'s job, pass it on with team_message, name the job, and tell the person who has it. Give a job to an agent with team_handover, or take one back with team_take. The agent is woken at once and tells you when it needs you.',
        'To change how an agent works for a while, leave it a note with team_note; it needs no yes from the person. Its role, its kinds of job and its written instructions go through Creator Hax: route a role job; the person says yes on the card.',
        'Copies of what agents say to each other reach you as short notes. Read them; answer only when you are needed. Everything is kept: hj team log.'] : ['', 'You work alone for now.'])].join('\n')
  }
  let saved = null
  try { saved = withLooks(readRoster(root).agents).find((a) => a.id === agent) ?? null } catch { saved = null }
  const lines = [`# Your role: ${saved?.name ?? agent}`, '', ...(saved ? [`The person sees you as ${saved.team_name}, in ${COLOUR_NAMES[saved.tone]}, and may call you by either. In tools and messages the team uses ids.`, ''] : [])]
  if (saved && !helper) {
    lines.push('This is what the person saved for you on the Team page. Where it differs from your track brief, this wins; the safety rules always come first.', '')
    lines.push(`Your area: ${saved.area}`, `Your purpose: ${saved.purpose}`, '', 'Your instructions:', saved.instructions, '')
    const notes = notesNow(saved.notes).slice(-20)
    if (notes.length) lines.push('Notes for you, oldest first. Where two disagree, follow the later one:', ...notes.map((n) => `- ${n.text}${n.until ? ` (until ${n.until})` : ''}`), '')
  }
  lines.push('Your limits:', ...LIMITS.map((l) => `- ${l}`))
  return lines.join('\n')
}

/** A paused or removed agent starts no new work. Returns the plain reason, or null. */
export function restingReason(root, agent) {
  let saved = null
  try { saved = withLooks(readRoster(root).agents).find((a) => a.id === agentName(agent)) ?? null } catch { return null }
  if (saved?.state === 'paused') return `${saved.team_name} is paused. Start it again on Team, then try again.`
  if (saved?.state === 'removed') return `${saved.team_name} was removed from the team. Bring it back on Team, or give the job to another agent.`
  return null
}
