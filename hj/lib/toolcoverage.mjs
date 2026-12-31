// Plan 058 slice 4: the one list that says what each HaxJobs tool is for. A job tool names the abilities whose
// contracts allow it; a shared job tool is a job record action allowed under any complete ability contract; any other
// tool is non-job work with its own reason. The coverage test fails when a tool is in none of these lists.
import { abilities } from './ladder.mjs'
import { contractProblems } from './requirements.mjs'

export const JOB_ABILITIES = Object.freeze(['watch-boards', 'find-employers', 'sweep-boards', 'events', 'research', 'check-fit', 'documents', 'people', 'mail-read', 'apply', 'message'])

const ALL = JOB_ABILITIES
const CHECK_DOCS = ['check-fit', 'documents']
const PEOPLE_MESSAGE = ['people', 'message']
const MAIL_MESSAGE = ['mail-read', 'message']

/** Job record actions that may happen under any complete ability: they change the job's own record, not an ability. */
export const SHARED_JOB_TOOLS = Object.freeze([
  'timeline_add', 'save_role', 'unsave_role', 'saved_list', 'hold_set', 'hold_lift', 'hold_list',
  'jobs_close', 'jobs_reopen', 'jobs_same', 'jobs_join',
])

/** Every job-seeking tool and the abilities whose contracts permit it. */
export const JOB_TOOL_ABILITIES = Object.freeze({
  ...Object.fromEntries(SHARED_JOB_TOOLS.map((name) => [name, ALL])),
  op_run: ALL,
  event_add: ['events'],
  research_add: ['research'],
  source_check: ['research'],
  source_posting: ['research', 'check-fit'],
  posting_save: CHECK_DOCS,
  posting_gates: CHECK_DOCS,
  posting_facts: CHECK_DOCS,
  profile_gate: CHECK_DOCS,
  assess_form: CHECK_DOCS,
  assess_source: CHECK_DOCS,
  assess_facts: CHECK_DOCS,
  assess_second: CHECK_DOCS,
  assess_legitimacy: CHECK_DOCS,
  assess_class: CHECK_DOCS,
  assess_gates: CHECK_DOCS,
  assess_evidence: CHECK_DOCS,
  assess_score: CHECK_DOCS,
  assess_against: CHECK_DOCS,
  assess_review: CHECK_DOCS,
  assess_commit: CHECK_DOCS,
  assess_override: CHECK_DOCS,
  assess_status: CHECK_DOCS,
  lead_add: CHECK_DOCS,
  case_build: CHECK_DOCS,
  case_show: CHECK_DOCS,
  case_check: CHECK_DOCS,
  case_audit: CHECK_DOCS,
  case_critic: CHECK_DOCS,
  case_ready: CHECK_DOCS,
  review_record: CHECK_DOCS,
  pack: ['documents'],
  pack_cv: ['documents'],
  pack_reword: ['documents'],
  pack_commit: ['documents'],
  pack_tailor: ['documents'],
  draft_plan: ['documents'],
  draft_company: ['documents'],
  draft_write: ['documents'],
  draft_read: ['documents'],
  draft_commit: ['documents'],
  cv_edit: ['documents'],
  contact_add: ['people'],
  contact_stage: ['people'],
  contact_show: ['people'],
  contact_due: ['people'],
  contact_route: ['people'],
  contact_research: ['people'],
  contact_reach: PEOPLE_MESSAGE,
  way_show: ['people'],
  way_plan: ['people'],
  agency: PEOPLE_MESSAGE,
  mail_review: ['mail-read'],
  mail_decide: ['mail-read'],
  mail_propose: ['mail-read'],
  mail_apply: ['mail-read'],
  mail_live: ['mail-read'],
  mail_search: ['mail-read'],
  mail_thread: ['mail-read'],
  mail_message: ['mail-read'],
  mail_attachment: ['mail-read'],
  mail_labels: ['mail-read'],
  mail_label_create: ['mail-read'],
  mail_file: ['mail-read'],
  mail_draft: ['mail-read'],
  mail_compose: MAIL_MESSAGE,
  mail_notify: ['mail-read'],
  site_fill: ['apply'],
  fill_record: ['apply'],
  refill_plan: ['apply'],
})

export const JOB_ACTION_TOOLS = new Set(Object.keys(JOB_TOOL_ABILITIES))

/** Operations the person presses themselves, even when they name a role. */
export const NON_JOB_OPS = new Set(['contest_gate', 'check_dispute', 'mail_connect', 'mail_disconnect', 'permission_set', 'mail_tool_permission_set'])

/**
 * The person's own job record actions and setup/record/strategy work. These stay possible outside a run and carry
 * their own reason. A tool that is neither a job tool nor listed here fails the coverage test.
 */
export const NON_JOB_TOOLS = Object.freeze({
  app_settings: 'app setup and browsing',
  app_set: 'app setup and browsing',
  app_open: 'app setup and browsing',
  app_do: 'app setup and browsing',
  team_review: 'team review and setup',
  team_propose: 'team review and setup',
  model_diagnose: 'record and model work',
  model_improve: 'record and model work',
  model_improve_answer: 'record and model work',
  model_set: 'record and model work',
  model_from_page: 'record and model work',
  model_confirm: 'record and model work',
  model_history: 'record and model work',
  model_add: 'record and model work',
  model_get: 'record and model work',
  model_find: 'record and model work',
  model_audit: 'record and model work',
  model_lease: 'record and model work',
  model_check: 'record and model work',
  model_status: 'record and model work',
  model_names: 'record and model work',
  model_names_write: 'record and model work',
  model_rename: 'record and model work',
  model_migrate: 'record and model work',
  model_merge: 'record and model work',
  strategy_list: 'strategy shaping and review',
  strategy_show: 'strategy shaping and review',
  strategy_starters: 'strategy shaping and review',
  strategy_source: 'strategy shaping and review',
  strategy_save: 'strategy shaping and review',
  strategy_review: 'strategy shaping and review',
  strategy_agree: 'strategy shaping and review',
  strategy_stop: 'strategy shaping and review',
  strategy_prove: 'proof recording; labelled with the active run when there is one',
  boards_list: 'strategy shaping and research',
  boards_try: 'strategy shaping and research',
  boards_save: 'strategy shaping and research',
  timeline_status: 'reading the record',
  timeline_check: 'reading the record',
  brief: 'reading the record and advice',
  handoff: 'reading the record and advice',
  bank_seen: 'answer bank and record',
  answer: 'answer bank and record',
  lint: 'checking papers',
  paper_save: 'setup and record papers',
  document_add: 'documents and record',
  document_text: 'documents and record',
  document_list: 'documents and record',
  onboard_note: 'onboarding and record',
  profile_add: 'profile setup and record',
  profile_cut: 'profile setup and record',
  profile_gates: 'profile setup and record',
  profile_list: 'profile setup and record',
  profile_route: 'profile setup and record',
  onboard_gaps: 'onboarding and record',
  onboard_notes: 'onboarding and record',
  elicitation_view: 'onboarding questions',
  elicitation_goal: 'onboarding questions',
  elicitation_hypothesis: 'onboarding questions',
  elicitation_question: 'onboarding questions',
  elicitation_answer: 'onboarding questions',
  elicitation_strategy: 'onboarding questions',
  site_find: 'site registry and setup',
  site_set: 'site registry and setup',
  bank_add: 'answer bank and record',
  bank_set: 'answer bank and record',
  log_entry: 'work log',
  scripts: 'work log and helpers',
  next: 'reading the record and advice',
  rules_list: 'person rules and setup',
  rule_draft: 'person rules and setup',
  rule_agree: 'person rules and setup',
  rule_end: 'person rules and setup',
  rule_undo: 'person rules and setup',
  rules_check: 'person rules and setup',
  op_list: 'reading the app actions',
  foryou_tell: 'For you and advice',
  stale_check: 'reading the record and advice',
  stale_settle: 'For you and advice',
  need_frame: 'For you and advice',
  stale_undo: 'For you and advice',
  foryou_headline: 'For you and advice',
  copies_old: 'copies and backup',
  copies_keep: 'copies and backup',
  review_check: 'checking a review record',
  surface_check: 'checking the surfaces',
  runs_show: 'reading the record',
  creator_catalogue: 'Creator Hax and the Workshop',
  made_list: 'made tools and setup',
  made_tool: 'made tools and setup',
  creator_guide: 'Creator Hax and the Workshop',
  creator_route: 'Creator Hax and the Workshop',
  creator_rule_check: 'Creator Hax and the Workshop',
  creator_present: 'Creator Hax and the Workshop',
  creator_jobs: 'Creator Hax and the Workshop',
  creator_work: 'Creator Hax and the Workshop',
  surface_due: 'checking the surfaces',
  map_where: 'repository map and setup',
  map_check: 'repository map and setup',
  modelling_plan: 'modelling plan and setup',
  modelling_due: 'modelling plan and setup',
  modelling_merge: 'modelling plan and setup',
  modelling_show: 'modelling plan and setup',
  modelling_set: 'modelling plan and setup',
  modelling_agree: 'modelling plan and setup',
  modelling_check: 'modelling plan and setup',
  assess_setup: 'assessment setup',
})

/** Whether a tool call is job-seeking work. Unknown tools are not job work here; the coverage test refuses them. */
export function isJobTool(tool, args = {}) {
  if (tool === 'op_run') return Boolean(args?.app_id || args?.contact_id) && !NON_JOB_OPS.has(String(args?.name ?? args?.op ?? ''))
  if (JOB_ACTION_TOOLS.has(tool)) return true
  return false
}

/** The abilities whose contracts allow a job tool, or an empty list when it has no contract mapping. */
export function abilitiesForTool(tool) {
  return JOB_TOOL_ABILITIES[tool] ?? []
}

/** What a coverage check would miss. `tools` is the MCP list; an unmapped new tool is reported by name. */
export function coverageProblems({ tools = [], ops = [] } = {}) {
  const problems = []
  const byId = new Map(abilities().map((a) => [a.id, a]))
  for (const name of tools) {
    if (name === 'op_run') continue
    const allowed = abilitiesForTool(name)
    if (!allowed.length) {
      if (!NON_JOB_TOOLS[name]) problems.push(`tool ${name} has no ability mapping and no non-job reason`)
      continue
    }
    for (const id of allowed) {
      const ability = byId.get(id)
      if (!ability) { problems.push(`tool ${name} names an unknown ability ${id}`); continue }
      const bad = contractProblems(ability)
      if (bad.length) problems.push(`tool ${name}: ability ${id} contract: ${bad.join(', ')}`)
      if (!Array.isArray(ability.needs) || !ability.needs.length) problems.push(`tool ${name}: ability ${id} declares no needs`)
    }
  }
  for (const op of ops) {
    if (!op || op.caller !== 'agent' || !(op.needs ?? []).some((n) => n === 'app_id' || n === 'contact_id')) continue
    if (NON_JOB_OPS.has(op.name)) continue
    // The owner and shared job operations are covered by the ability contracts they start.
    if (!op.name) problems.push('an operation has no name')
  }
  for (const [name, reason] of Object.entries(NON_JOB_TOOLS)) {
    if (JOB_ACTION_TOOLS.has(name)) problems.push(`tool ${name} is both job and non-job`)
    if (!String(reason ?? '').trim()) problems.push(`tool ${name} has no non-job reason`)
  }
  return problems
}
