// Plan 032 H2: the words and pure shaping for a Hax run inside DSH's conversation.
// No JSX, no CSS, no React: tool rows, the run header, the receipt and waiting questions all read from here.
import { workStatus, workLabel } from './atwork.js'

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const bareName = (wireName) => String(wireName ?? '').split('__').at(-1) ?? ''

function humaniseBare(bare) {
  const text = clean(String(bare ?? '').replace(/_/g, ' '))
  return text ? text[0].toUpperCase() + text.slice(1) : ''
}

function joinBits(head, tail) {
  const after = clean(tail)
  return after ? `${head}: ${after}` : head
}

function clip(value, max = 80) {
  const text = clean(value)
  if (!text) return ''
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text
}

/** A role id as a title: the date dropped, the trailing code or number dropped, the first letter capital. */
export function roleTitle(appId) {
  const words = String(appId ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-').filter(Boolean)
  while (words.length > 1 && /^[a-z]{0,2}\d{2,}$/i.test(words.at(-1))) words.pop()
  const text = words.join(' ')
  return text ? text[0].toUpperCase() + text.slice(1) : ''
}

function roleMapOf(roles) {
  const map = new Map()
  if (Array.isArray(roles)) {
    for (const item of roles) {
      if (isObject(item) && typeof item.app_id === 'string' && item.app_id) map.set(item.app_id, item)
    }
  } else if (isObject(roles)) {
    for (const [key, item] of Object.entries(roles)) {
      if (isObject(item)) map.set(key, item)
    }
  }
  return map
}

function roleLabel(appId, roles) {
  if (typeof appId !== 'string' || !appId) return ''
  const item = roleMapOf(roles).get(appId)
  const company = clean(item?.company)
  const title = clean(item?.role)
  if (company && title) return `${company}, ${title}`
  return roleTitle(appId)
}

const role$ = (a, roles) => (typeof a?.app_id === 'string' && a.app_id ? roleLabel(a.app_id, roles) : '')

/** A model path as words: "preference/location" reads "location". */
function pathWords(path) {
  const p = String(path ?? '')
  if (!p) return ''
  const last = p.split('/').filter(Boolean).at(-1) ?? p
  return last.replace(/\..*$/, '').replace(/[-_]/g, ' ')
}

const RESPONSE_WORDS = {
  acknowledged: 'they acknowledged it',
  interview: 'an interview invitation',
  intro_call: 'an intro call',
  screen: 'an intro call',
  task: 'a task to do',
  rejection: 'turned down',
  offer: 'an offer',
  no_response: 'no response',
  reply: 'a reply',
}

/** The timeline event in words. */
function eventWords(event, kind) {
  switch (event) {
    case 'role/scored': return 'scored'
    case 'role/traced': return "checked on the employer's site"
    case 'application/staged': return 'packed'
    case 'application/submitted': return 'sent'
    case 'response/received': return RESPONSE_WORDS[kind] ?? 'a response'
    case 'interview/scheduled': return 'interview booked'
    case 'outcome/recorded': return kind ? `closed, ${kind}` : 'closed'
    case 'hold/set': return 'put aside'
    case 'hold/lifted':
    case 'hold/lift': return 'back in play'
    case 'role/saved': return 'kept for later'
    case 'role/unsaved': return 'off the later list'
    case 'role/linked': return 'a link to the earlier application'
    case 'strategy/observed': return 'a note'
    case 'outreach/sent': return 'a message sent'
    case 'lead/received': return 'a lead came in'
    case 'contact/found': return 'a person found'
    case 'contact/connected': return 'a person connected'
    case 'contact/closed': return 'a person closed out'
    case 'referral/received': return 'a referral came in'
    case 'timeline/corrected': return 'a correction'
    default: return String(event ?? 'an entry').replace(/[/_]/g, ' ')
  }
}

/** The kind a timeline event carries, at top level or inside its fields. */
function eventKind(args) {
  const fields = isObject(args?.fields) ? args.fields : {}
  for (const value of [args?.kind, fields.kind, args?.outcome, fields.outcome]) {
    if (typeof value === 'string' && value) return value
  }
  return undefined
}

/** How an operation reads in the tool row and the receipt. */
const OP_WORDS = {
  not_for_me: 'Put aside',
  bring_back: 'Brought back',
  later: 'Kept for later',
  not_later: 'Took off the later list',
  edit_fact: 'Edited a fact',
  change_fact: 'Started changing a fact',
  agree_proposal: 'Agreed to a proposal',
  prepare_role: 'Started preparing the role',
  onboard_pack: 'Started packing the role',
  never_kind: 'Ruled out a kind of work',
  walk_application: 'Started walking you through the application',
  mark_sent: 'Marked it as sent',
  way_start: 'Started the way in',
  way_change: 'Started changing the way in',
  way_talked: 'Logged that you talked to them',
  way_replied: 'Logged that they replied',
  way_first: 'Changed who goes first',
  way_bin: 'Binned the job people',
  way_restore: 'Brought the job people back',
  way_ask: 'Asked Hax about the job people',
  person_talked: 'Logged that you talked to them',
  person_replied: 'Logged that they replied',
  person_bin: 'Binned them',
  person_restore: 'Brought them back',
  person_ask: 'Asked Hax about them',
  prepare_interview: 'Took up the interview prep',
  mail_connect: 'Started connecting your email',
  mail_disconnect: 'Started disconnecting your email',
  put_away: 'Put an item away',
  bring_back_item: 'Brought an item back',
  dismiss_update: 'Dismissed an update',
  clear_updates: 'Cleared updates',
  seen_foryou: 'Marked For you as seen',
  job_sent: 'Marked the job as sent',
  job_unsent: 'Undid sent on the job',
  job_aside: 'Put the job aside',
  job_restore: 'Brought the job back',
  prep_discard: 'Discarded what was prepared',
  prep_restore: 'Brought the papers back',
  job_get_ready: 'Got the job ready',
  lead_ready: 'Started getting the lead ready',
  check_dispute: 'Challenged a check',
}

/** One mail filing line: labels added, archived, or labels removed. */
function mailFileSay(args) {
  const added = Array.isArray(args?.add_labels) ? args.add_labels.map(clean).filter(Boolean) : []
  const removed = Array.isArray(args?.remove_labels) ? args.remove_labels.map(clean).filter(Boolean) : []
  if (added.length && args?.archive === true) return joinBits('Archived and labelled the mail', added.join(', '))
  if (added.length) return joinBits('Labelled the mail', added.join(', '))
  if (args?.archive === true) return 'Archived the mail'
  if (removed.length) return joinBits('Removed the mail label', removed.join(', '))
  return 'Filed the mail'
}

const ARTIFACT_NOUN = Object.freeze({
  plan: 'plan', approval: 'approval', draft: 'draft', job: 'job', pack: 'pack',
  live: 'live work', watch: 'watch', team: 'team', receipt: 'receipt', reference: 'reference', question: 'question',
})

/** DSH's own tools Hax calls at the top level, in plain present and past words a person reads. */
const DSH_TOOL_WORDS = Object.freeze({
  run_code: { present: 'Working on your search', past: 'Worked on your search', failed: "Couldn't finish that step" },
  update_plan: { present: 'Updating the plan', past: 'Updated the plan', failed: "Couldn't update the plan" },
  wrap_up: { present: 'Writing the summary', past: 'Wrote the summary', failed: "Couldn't write the summary" },
  todo_write: { present: 'Updating the steps', past: 'Updated the steps', failed: "Couldn't update the steps" },
  skill: { present: 'Reading a guide', past: 'Read a guide', failed: "Couldn't read the guide" },
  haxjobs_parts: { present: 'Checking the app pieces', past: 'Checked the app pieces', failed: "Couldn't check the app pieces" },
  haxjobs_part_restart: { present: 'Restarting part of the app', past: 'Restarted part of the app', failed: "Couldn't restart that part of the app" },
  haxjobs_self: { present: 'Checking the app', past: 'Checked the app', failed: "Couldn't check the app" },
})

const DSH_TOOL_NAMES = Object.keys(DSH_TOOL_WORDS)

function nativeToolSay(name, opts = {}) {
  const entry = DSH_TOOL_WORDS[name]
  if (!entry) return null
  if (opts.failed) return { say: entry.failed, write: false, kind: null, present: true }
  return { say: opts.active ? entry.present : entry.past, write: false, kind: null, present: true }
}

/** The line the `artifact` tool row shows, in the person's words. A job or pack call draws its card instead. */
function artifactSay(args, roles) {
  const a = isObject(args) ? args : {}
  const kind = typeof a.kind === 'string' ? a.kind : ''
  const noun = ARTIFACT_NOUN[kind] ?? 'artifact'
  if (a.action === 'withdraw') return `Took the ${noun} back`
  if (kind === 'job' || kind === 'pack') return joinBits(kind === 'pack' ? 'Showed the pack' : 'Showed the job', roleLabel(a.id, roles))
  if (kind === 'draft') return 'Showed the draft'
  if (kind === 'plan') return 'Showed the plan'
  if (kind === 'approval') return 'Showed the approval'
  if (kind === 'live') return 'Showed the live work'
  if (kind === 'watch') return 'Showed the watch'
  return 'Showed an artifact'
}

/**
 * The hj tools in the person's words. read: true when the call changes nothing in the search; say(args, roles)
 * returns the line. Every tool hj/bin/hj-mcp.mjs offers has a row here.
 */
export const HJ_WORDS = {
  brief: { read: true, say: () => 'Read the brief' },
  next: { read: true, say: () => 'Checked what is due next' },
  timeline_status: { read: true, say: () => 'Read where each role stands' },
  timeline_check: { read: true, say: () => 'Checked the timeline is sound' },
  timeline_add: { say: (a, roles) => joinBits(`Wrote to your timeline: ${eventWords(a?.event, eventKind(a))}`, role$(a, roles)) },
  posting_save: { say: (a, roles) => joinBits('Saved the advert', role$(a, roles)) },
  posting_gates: { read: true, say: (a, roles) => joinBits('Checked right to work and residence', role$(a, roles)) },
  profile_gate: { read: true, say: (a, roles) => joinBits('Checked hours, pay and contract', role$(a, roles)) },
  profile_route: { read: true, say: (a, roles) => joinBits('Matched the role to one of your profiles', role$(a, roles)) },
  profile_list: { read: true, say: () => 'Read your employment profiles' },
  draft_read: { read: true, say: (a, roles) => joinBits('Read the draft', role$(a, roles) || a?.company || a?.id || '') },
  draft_commit: { say: (a, roles) => joinBits('Committed the draft', role$(a, roles) || a?.company || a?.id || '') },
  draft_write: { say: (a, roles) => joinBits('Wrote the draft', role$(a, roles) || a?.company || a?.id || '') },
  draft_plan: { say: (a, roles) => joinBits('Drafted the plan', role$(a, roles) || a?.company || '') },
  draft_company: { say: (a, roles) => joinBits('Drafted the company brief', role$(a, roles) || a?.company || a?.name || '') },
  assess_setup: { say: (a) => joinBits('Set up scoring', Array.isArray(a?.target_titles) ? a.target_titles.join(', ') : '') },
  assess_status: { read: true, say: (a, roles) => joinBits('Checked where the assessment stands', role$(a, roles)) },
  assess_form: { say: (a, roles) => joinBits('Saved the application form', role$(a, roles)) },
  assess_source: { say: (a, roles) => joinBits('Saved a source for the assessment', role$(a, roles)) },
  assess_facts: { say: (a, roles) => joinBits('Wrote what the advert says', role$(a, roles)) },
  assess_second: { say: (a, roles) => joinBits('Recorded the second reading', role$(a, roles)) },
  assess_legitimacy: { say: (a, roles) => joinBits('Checked the advert is genuine', role$(a, roles)) },
  assess_class: { say: (a, roles) => joinBits('Classed the role', role$(a, roles)) },
  assess_gates: { say: (a, roles) => joinBits('Checked the gates', role$(a, roles)) },
  assess_evidence: { say: (a, roles) => joinBits('Matched your evidence', role$(a, roles)) },
  assess_score: { say: (a, roles) => joinBits('Scored the role', role$(a, roles)) },
  assess_against: { say: (a, roles) => joinBits('Compared the role with your record', role$(a, roles)) },
  assess_review: { say: (a, roles) => joinBits('Wrote the review', role$(a, roles)) },
  assess_commit: { say: (a, roles) => joinBits('Committed the verdict', role$(a, roles)) },
  assess_override: { say: (a, roles) => joinBits('Recorded your override', role$(a, roles)) },
  source_check: { read: true, say: (a) => joinBits('Checked the agency', a?.host ?? a?.name ?? '') },
  source_posting: { read: true, say: (a, roles) => joinBits('Traced the advert to the employer', role$(a, roles)) },
  agency: { read: true, say: (a) => joinBits('Looked up the agency', a?.name ?? '') },
  answer: { read: true, say: (a) => joinBits('Looked up how to answer', a?.question ?? '') },
  bank_add: { say: () => 'Added an answer to your bank' },
  bank_set: { say: (a) => joinBits('Changed an answer in your bank', a?.id ?? a?.key ?? '') },
  bank_seen: { say: () => 'Noted how a form question was answered' },
  model_get: { read: true, say: (a) => joinBits('Read your record', pathWords(a?.path)) },
  model_find: { read: true, say: (a) => joinBits('Searched your record', a?.query ?? a?.theme ?? '') },
  model_from_page: { say: (a) => joinBits('Read their page about', pathWords(a?.path)) },
  model_confirm: { say: (a) => joinBits('Noted as still true', pathWords(a?.path)) },
  copies_old: { say: () => 'Looked for lines that are out of date' },
  copies_keep: { say: () => 'Left a line as it is' },
  model_set: { say: (a) => joinBits('Changed your record', pathWords(a?.path)) },
  model_history: { say: (a) => joinBits('Recorded a change to your record', pathWords(a?.path)) },
  model_add: { say: (a) => joinBits('Added to your record', pathWords(a?.path)) },
  model_check: { read: true, say: () => 'Checked the model is sound' },
  model_audit: { read: true, say: () => 'Audited the model blocks' },
  model_status: { read: true, say: () => 'Read the model at a glance' },
  model_names: { read: true, say: () => 'Read the model names' },
  model_names_write: { say: () => 'Wrote the model name registry' },
  model_rename: { say: (a) => joinBits('Renamed a model object', a?.to ?? '') },
  model_merge: { say: (a) => joinBits('Merged two model objects', a?.into ?? '') },
  model_migrate: { say: () => 'Brought the model to the current schema' },
  model_lease: { say: (a) => `Model lease ${a?.action ?? 'status'}` },
  modelling_show: { read: true, say: () => 'Read the modelling plan' },
  modelling_set: { say: (a) => joinBits('Wrote the modelling plan', a?.plan?.headline ?? '') },
  modelling_agree: { say: () => 'Recorded your agreement to the modelling plan' },
  modelling_check: { read: true, say: () => 'Checked the modelling plan' },
  modelling_plan: { read: true, say: () => 'Proposed a modelling plan' },
  modelling_merge: { read: true, say: () => 'Merged the voices' },
  modelling_due: { read: true, say: () => 'Checked whether the modelling plan needs work' },
  cv_edit: { say: (a) => joinBits('Edited a CV', a?.name ?? '') },
  pack: { say: (a, roles) => joinBits('Packed the application', role$(a, roles)) },
  pack_cv: { say: (a, roles) => joinBits('Assembled the CV', role$(a, roles)) },
  pack_reword: { say: (a, roles) => joinBits('Reworded CV lines', role$(a, roles)) },
  pack_tailor: { say: (a, roles) => joinBits('Tailored the CV', role$(a, roles)) },
  pack_commit: { say: (a, roles) => joinBits('Staged the application', role$(a, roles)) },
  lint: { read: true, say: () => 'Checked the wording against your rules' },
  fill_record: { say: (a, roles) => joinBits('Recorded the form as filled', role$(a, roles)) },
  refill_plan: { read: true, say: (a, roles) => joinBits('Planned a refill', role$(a, roles)) },
  rules_list: { read: true, say: () => 'Read your rules' },
  rules_check: { read: true, say: () => 'Checked it against your rules' },
  rule_draft: { say: () => 'Wrote down a rule for you to agree' },
  rule_agree: { say: () => 'Put your rule in force' },
  rule_end: { say: () => 'Ended a rule' },
  rule_undo: { say: () => 'Took back a rule change' },
  jobs_close: { say: () => 'Closed old jobs in one go' },
  jobs_reopen: { say: () => 'Opened those jobs again' },
  jobs_same: { read: true, say: () => 'Looked for jobs recorded twice' },
  jobs_join: { say: () => 'Joined jobs recorded twice' },
  hold_set: { say: (a, roles) => joinBits('Binned', role$(a, roles) || a?.contact_id || '') },
  hold_lift: { say: (a, roles) => joinBits('Taken out of the bin', role$(a, roles) || a?.contact_id || '') },
  hold_list: { read: true, say: () => 'Looked in the bin' },
  save_role: { say: (a, roles) => joinBits('Kept for later', role$(a, roles)) },
  unsave_role: { say: (a, roles) => joinBits('Took off the later list', role$(a, roles)) },
  saved_list: { read: true, say: () => 'Listed the roles kept for later' },
  contact_add: { say: (a) => joinBits('Added a person to your book', a?.name ?? a?.contact_id ?? '') },
  contact_research: { say: (a) => joinBits('Recorded what they posted or built', a?.id ?? '') },
  contact_reach: { say: (a) => joinBits('Recorded how to reach them', a?.id ?? '') },
  contact_stage: { say: (a) => joinBits('Logged a message to', a?.contact_id ?? '') },
  contact_due: { read: true, say: () => 'Checked who is due a follow-up' },
  contact_show: { read: true, say: () => 'Read your people book' },
  contact_route: { read: true, say: () => 'Worked out how to reach someone' },
  way_show: { read: true, say: () => 'Read the way into the job' },
  way_plan: { say: (a) => joinBits('Planned the way in', a?.app_id ?? '') },
  model_diagnose: { read: true, say: () => 'Looked for weak spots in your record' },
  model_improve: { say: () => 'Suggested improvements to your record' },
  model_improve_answer: { say: () => 'Recorded your answer about your record' },
  strategy_list: { read: true, say: () => 'Read your plans' },
  strategy_show: { read: true, say: () => 'Read a plan' },
  strategy_starters: { read: true, say: () => 'Looked at how a plan is written' },
  boards_list: { read: true, say: () => 'Read your saved job boards' },
  boards_try: { read: true, say: (a) => joinBits('Tried some job boards', a?.boards?.title ?? '') },
  boards_save: { say: (a) => joinBits('Saved job boards', a?.boards?.title ?? '') },
  event_add: { say: (a) => joinBits('Kept an event', a?.name ?? '') },
  strategy_source: { say: (a) => joinBits('Saved a source', a?.title ?? '') },
  strategy_save: { say: (a) => joinBits('Saved a draft plan', a?.strategy?.title ?? '') },
  strategy_review: { say: () => 'Had a plan challenged' },
  strategy_agree: { say: () => 'Recorded your yes to a plan' },
  app_settings: { say: () => "Read the app's settings" },
  app_set: { say: () => 'Changed a setting' },
  app_open: { say: () => 'Opened a page for you' },
  app_do: { say: (a) => (a?.what === 'backup' ? 'Made a backup' : 'Asked for a look at the job boards') },
  team_review: { say: () => 'Looked at how your team is doing' },
  team_propose: { say: () => 'Suggested a change to your team, for your yes or no' },
  strategy_prove: { say: () => 'Recorded a finished step of your plan' },
  strategy_stop: { say: () => 'Paused, ended or undid a plan' },
  mail_live: { read: true, say: () => 'Read the apply inbox' },
  mail_propose: { read: true, say: () => 'Sorted the new mail' },
  mail_review: { read: true, say: () => 'Reviewed the mail decisions' },
  mail_decide: { say: () => 'Decided what a mail means' },
  mail_apply: { say: () => 'Wrote the mail into your search' },
  mail_search: { read: true, say: (a) => joinBits('Searched your mail', clip(a?.q ?? '')) },
  mail_thread: { read: true, say: () => 'Read the mail thread' },
  mail_message: { read: true, say: () => 'Read the mail message' },
  mail_attachment: { read: true, say: (a) => joinBits('Downloaded the attachment', clip(a?.filename ?? '')) },
  mail_labels: { read: true, say: () => 'Listed the mail labels' },
  mail_label_create: { say: (a) => joinBits('Created a mail label', clip(a?.name ?? '')) },
  mail_file: { say: (a) => mailFileSay(a) },
  mail_compose: { say: (a) => joinBits(a?.reply_to_message_id ? 'Wrote a reply for you to send' : 'Wrote an email for you to send', clip(a?.subject ?? a?.to ?? '')) },
  mail_draft: { say: (a) => joinBits(a?.reply_to_message_id ? 'Wrote a mail reply draft' : 'Wrote a mail draft', clip(a?.subject ?? a?.to ?? '')) },
  mail_notify: { say: (a) => joinBits('Sent a mail notification', clip(a?.kind ?? '')) },
  foryou_tell: { say: (a) => joinBits('Added a note to Needs you', clip(a?.text ?? '')) },
  foryou_headline: { say: (a) => joinBits('Wrote the For you headline', clip(a?.headline ?? '')) },
  stale_check: { say: () => 'Checked Needs you for anything out of date' },
  stale_settle: { say: (a) => joinBits('Settled an out-of-date item', clip(a?.why ?? '')) },
  need_frame: { say: (a) => joinBits('Worded a Needs you card', clip(a?.ask ?? '')) },
  stale_undo: { say: () => 'Brought an item back to Needs you' },
  op_list: { read: true, say: () => 'Looked up what you can ask for' },
  op_run: { say: (a, roles) => joinBits((a?.name === 'prep_discard' && a?.paper === 'cover.md' ? 'Discarded the cover letter' : OP_WORDS[a?.name]) ?? (a?.name ? String(a.name).replace(/_/g, ' ') : 'Ran an operation'), role$(a, roles)) },
  lead_add: { say: (a, roles) => joinBits('Recorded the lead', role$(a, roles) || clip(a?.company ?? '')) },
  case_build: { say: (a, roles) => joinBits('Built the hiring case', role$(a, roles)) },
  case_show: { read: true, say: (a, roles) => joinBits('Read the hiring case', role$(a, roles)) },
  case_check: { read: true, say: (a, roles) => joinBits('Checked the hiring case', role$(a, roles)) },
  case_ready: { read: true, say: (a, roles) => joinBits('Checked whether the case is ready', role$(a, roles)) },
  case_audit: { say: (a, roles) => joinBits(a?.verdict ? `Recorded the evidence audit: ${a.verdict}` : 'Read the evidence audit brief', role$(a, roles)) },
  case_critic: { say: (a, roles) => joinBits(typeof a?.advance === 'boolean' ? `Recorded the blind critic: ${a.advance ? 'advance' : 'reject'}` : 'Read the blind critic brief', role$(a, roles)) },
  handoff: { say: () => 'Wrote the handoff for next time' },
  log_entry: { say: (a) => joinBits('Wrote the work log', a?.title ?? '') },
  paper_save: { say: (a) => joinBits(a?.kind === 'cv' ? 'Saved a CV' : 'Saved a paper', a?.title ?? a?.name ?? '') },
  document_add: { say: (a) => joinBits('Kept the document', a?.what ?? a?.file ?? '') },
  document_text: { read: true, say: (a) => joinBits('Read the document', a?.name ?? '') },
  document_list: { read: true, say: () => 'Listed the documents' },
  onboard_note: { say: (a) => joinBits('Noted a detail to revisit', clip(a?.about ?? '')) },
  onboard_gaps: { read: true, say: () => 'Checked what is still missing' },
  onboard_notes: { read: true, say: () => 'Read the notes for later' },
  elicitation_view: { read: true, say: () => 'Checked what Hax understands so far' },
  elicitation_goal: { say: (a) => joinBits('Recorded your goal', clip(a?.text ?? '')) },
  elicitation_hypothesis: { say: () => 'Wrote down something to test' },
  elicitation_question: { say: (a) => joinBits('Recorded a question to ask', clip(a?.text ?? '')) },
  elicitation_answer: { say: (a) => joinBits(a?.status === 'deferred' ? 'Put a question aside for now' : 'Recorded your answer', clip(a?.id ?? '')) },
  elicitation_strategy: { say: (a) => joinBits('Linked the first strategy', clip(a?.strategy_id ?? '')) },
  profile_add: { say: (a) => joinBits('Kept a kind of work', a?.id ?? '') },
  profile_cut: { say: (a) => joinBits('Cut a kind of work', a?.id ?? '') },
  profile_gates: { say: () => 'Set the hours and pay line' },
  site_find: { read: true, say: (a) => joinBits('Looked up a site', a?.host ?? a?.platform ?? '') },
  site_set: { say: (a) => joinBits('Updated a site record', a?.host ?? a?.site ?? a?.name ?? a?.platform ?? '') },
  review_record: { say: () => 'Recorded a fresh-eyes review' },
  review_check: { read: true, say: () => 'Checked the review is current' },
  surface_check: { read: true, say: (a) => joinBits('Checked a public profile', a?.surface ?? '') },
  runs_show: { read: true, say: () => 'Looked at how my runs have gone' },
  surface_due: { read: true, say: () => 'Checked what is due on your profiles' },
  map_where: { read: true, say: () => 'Looked up where something lives' },
  map_check: { read: true, say: () => 'Checked the repo map' },
  creator_catalogue: { read: true, say: () => 'Read what Creator Hax can build' },
  creator_guide: { read: true, say: () => 'Read the Creator Hax builder guide' },
  creator_route: { say: (a) => joinBits('Asked Creator Hax to build something for you', a?.shape ?? '') },
  creator_rule_check: { read: true, say: () => 'Checked a rule draft' },
  creator_present: { say: () => 'Put a rule card on Needs you' },
  creator_jobs: { read: true, say: (a) => (a?.id ? 'Read the extension job' : 'Read the extension jobs') },
  creator_work: { say: (a) => 'Worked on an extension job' },
  made_list: { read: true, say: () => 'Listed the made tools' },
  made_tool: { say: (a) => joinBits('Used a made tool', a?.name ?? '') },
  scripts: { read: true, say: () => 'Listed the scripts' },
}

/** Every hj tool with a line in HJ_WORDS. */
export function hjTools() {
  return Object.keys(HJ_WORDS)
}

function readArgsValue(value) {
  if (isObject(value)) {
    if (typeof value.keys === 'function') return readLazyArgs(value)
    return value
  }
  if (typeof value === 'string') return parseJsonObject(value) ?? {}
  return {}
}

function parseJsonObject(raw) {
  if (typeof raw !== 'string') return null
  try {
    const parsed = JSON.parse(raw)
    return isObject(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Read a DSH 0.3 PartialArguments without throwing while it is still preparing. */
function readLazyArgs(view) {
  const out = {}
  let keys = []
  try {
    if (!isObject(view) || typeof view.keys !== 'function') return out
    const raw = view.keys()
    if (Array.isArray(raw)) keys = raw
    else if (raw && typeof raw[Symbol.iterator] === 'function') keys = [...raw]
  } catch {
    return out
  }
  for (const key of keys) {
    if (typeof key !== 'string' || !key) continue
    let value
    try {
      if (typeof view.value === 'function') value = view.value(key)
    } catch {
      value = undefined
    }
    if (value === undefined) {
      try {
        if (typeof view.text === 'function') value = view.text(key)
      } catch {
        value = undefined
      }
    }
    if (value !== undefined) out[key] = value
  }
  return out
}

function rolesOf(opts) {
  if (Array.isArray(opts)) return opts
  return isObject(opts) ? opts.roles : undefined
}

/** The line a tool row shows for an hj wire name and its arguments. */
export function hjSay(wireName, args, opts = {}) {
  const bare = bareName(wireName)
  const entry = HJ_WORDS[bare]
  if (!entry) return { say: humaniseBare(bare), write: false }
  let say = ''
  try {
    const a = readArgsValue(args)
    const value = entry.say(a, rolesOf(opts))
    say = typeof value === 'string' && value ? value : humaniseBare(bare)
  } catch {
    say = humaniseBare(bare)
  }
  return { say, write: !entry.read }
}

function siteOf(value) {
  const raw = clean(value)
  if (!raw) return ''
  try {
    const host = new URL(raw).hostname.replace(/^www\./i, '')
    return host || raw
  } catch {
    return raw
  }
}

function firstText(value) {
  if (typeof value === 'string') return clean(value)
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = clean(item)
      if (text) return text
    }
  }
  return ''
}

function waitSay(args) {
  const text = firstText(args?.text)
  return text ? joinBits('Waited for text on the page', clip(text)) : 'Waited for the page'
}

function navigateSay(args) {
  const type = typeof args?.type === 'string' && args.type ? args.type : 'url'
  if (type === 'back') return 'Went back'
  if (type === 'forward') return 'Went forward'
  if (type === 'reload') return 'Reloaded the page'
  const target = siteOf(args?.url)
  return target ? `Went to ${target}` : 'Went to a page'
}

/**
 * The browser tools in the person's words. These are not search writes, so every row has write: false.
 * Covers the 28 tools in harness/browser/lib/tools.mjs and the chrome-devtools-mcp tools it wraps.
 */
export const BROWSER_WORDS = {
  list_pages: { say: () => 'Listed the open pages' },
  new_page: { say: (a) => {
    const target = siteOf(a?.url)
    return target ? `Opened ${target}` : 'Opened a new page'
  } },
  navigate_page: { say: (a) => navigateSay(a) },
  navigate: { say: (a) => navigateSay(a) },
  close_page: { say: () => 'Closed the page' },
  select_page: { say: () => 'Switched to the page' },
  take_snapshot: { say: () => 'Read the page' },
  take_screenshot: { say: () => 'Took a screenshot' },
  screenshot: { say: () => 'Took a screenshot' },
  evaluate_script: { say: () => 'Checked the page' },
  evaluate: { say: () => 'Checked the page' },
  click: { say: () => 'Clicked on the page' },
  click_at: { say: () => 'Clicked on the page' },
  fill: { say: () => 'Typed into a field' },
  fill_form: { say: () => 'Filled the form' },
  select_option: { say: () => 'Chose an option' },
  network_requests: { say: () => 'Checked the network' },
  wait_for_element: { say: () => 'Waited for an element' },
  wait_for_change: { say: () => 'Waited for the page to change' },
  type_text: { say: () => 'Typed on the page' },
  press_key: { say: (a) => {
    const key = clip(a?.key ?? '', 40)
    return key ? `Pressed ${key}` : 'Pressed a key'
  } },
  hover: { say: () => 'Hovered on the page' },
  drag: { say: () => 'Dragged on the page' },
  upload_file: { say: () => 'Uploaded a file' },
  wait_for: { say: (a) => waitSay(a) },
  handle_dialog: { say: (a) => (a?.action === 'accept' ? 'Accepted a dialog' : 'Dismissed a dialog') },
  find: { say: (a) => joinBits('Found on the page', clip(a?.query ?? '')) },
  page_text: { say: () => 'Read the page text' },
  batch: { say: () => 'Did several things on the page' },
  compose: { say: () => 'Typed a message' },
  credential_list: { say: () => 'Listed the saved credentials' },
  credential_request: { say: (a) => joinBits('Asked the owner for a password', clip(a?.host ?? '')) },
  screencast_start: { say: () => 'Started recording the page' },
  screencast_stop: { say: () => 'Stopped recording the page' },
  get_css_styles: { say: () => 'Read the page styles' },
  get_console_message: { say: () => 'Read a console message' },
  list_console_messages: { say: () => 'Read the console messages' },
  get_network_request: { say: () => 'Read a network request' },
  list_network_requests: { say: () => 'Read the network requests' },
  performance_analyze_insight: { say: () => 'Read the performance insight' },
  performance_start_trace: { say: () => 'Started a performance trace' },
  performance_stop_trace: { say: () => 'Stopped the performance trace' },
  emulate: { say: () => 'Changed how the page is shown' },
  resize_page: { say: () => 'Resized the page' },
  lighthouse_audit: { say: () => 'Ran a Lighthouse audit' },
  get_tab_id: { say: () => 'Looked up the tab' },
  open_devtools: { say: () => 'Opened the developer tools' },
  get_devtools_comments: { say: () => 'Read the page comments' },
  resolve_devtools_comment: { say: () => 'Resolved a page comment' },
  reveal_in_devtools: { say: () => 'Showed it in the developer tools' },
  list_extensions: { say: () => 'Listed the extensions' },
  install_extension: { say: () => 'Installed an extension' },
  uninstall_extension: { say: () => 'Removed an extension' },
  reload_extension: { say: () => 'Reloaded an extension' },
  trigger_extension_action: { say: () => 'Used an extension' },
  list_webmcp_tools: { say: () => 'Listed the page tools' },
  execute_webmcp_tool: { say: () => 'Ran a page tool' },
  install_pwa: { say: () => 'Installed the app' },
  uninstall_pwa: { say: () => 'Removed the app' },
  launch_pwa: { say: () => 'Opened the app' },
  get_os_app_state: { say: () => 'Read the app state' },
  take_heapsnapshot: { say: () => 'Took a memory snapshot' },
  close_heapsnapshot: { say: () => 'Closed a memory snapshot' },
  get_heapsnapshot_summary: { say: () => 'Read a memory snapshot summary' },
  get_heapsnapshot_details: { say: () => 'Read memory snapshot details' },
  get_heapsnapshot_class_nodes: { say: () => 'Read memory snapshot class nodes' },
  get_heapsnapshot_retainers: { say: () => 'Read memory snapshot retainers' },
  get_heapsnapshot_retaining_paths: { say: () => 'Read memory snapshot retaining paths' },
  get_heapsnapshot_edges: { say: () => 'Read memory snapshot edges' },
  get_heapsnapshot_dominators: { say: () => 'Read memory snapshot dominators' },
  get_heapsnapshot_duplicate_strings: { say: () => 'Read duplicate strings in the snapshot' },
  get_heapsnapshot_object_details: { say: () => 'Read memory snapshot object details' },
  compare_heapsnapshots: { say: () => 'Compared memory snapshots' },
  query_heapsnapshot_objects: { say: () => 'Searched a memory snapshot' },
  analyze_heapsnapshot_contexts: { say: () => 'Looked at memory snapshot contexts' },
}

/** Every browser tool with a line in BROWSER_WORDS. */
export function browserTools() {
  return Object.keys(BROWSER_WORDS)
}

/** The line a tool row shows for a browser wire name and its arguments. */
export function browserSay(wireName, args) {
  const bare = bareName(wireName)
  const entry = BROWSER_WORDS[bare]
  if (!entry) return { say: humaniseBare(bare), write: false }
  let say = ''
  try {
    const a = readArgsValue(args)
    const value = entry.say(a)
    say = typeof value === 'string' && value ? value : humaniseBare(bare)
  } catch {
    say = humaniseBare(bare)
  }
  return { say, write: false }
}

/** The line a tool row shows for any wire name: an hj tool, a browser tool, or its own bare name. */
export function toolSay(wireName, args, opts = {}) {
  const name = typeof wireName === 'string' ? wireName : ''
  // Plan 059 slice 3C: Hax's own question tool. The card in the turn is the surface; a refused ask keeps a row.
  if (name === 'ask') {
    if (opts.failed) return { say: "Couldn't ask the question", write: false, kind: null, present: true }
    return { say: 'Asked you a question', write: false, kind: null }
  }
  // Plan 059 slice 3D: the artifact tool. A job or pack call draws its one-off card in the turn instead of a row.
  if (name === 'artifact') {
    const a = readArgsValue(args)
    if (opts.failed) {
      const kind = typeof a.kind === 'string' ? a.kind : ''
      const noun = ARTIFACT_NOUN[kind] ?? 'artifact'
      const label = kind === 'job' || kind === 'pack' ? roleLabel(a.id, opts.roles) : ''
      return { say: joinBits(`Couldn't show the ${noun}`, label), write: false, kind: null, present: true }
    }
    return { say: artifactSay(a, opts.roles), write: false, kind: null }
  }
  const native = nativeToolSay(name, opts)
  if (native) return native
  if (name.startsWith('mcp__hj__')) {
    const out = hjSay(name, args, opts)
    return { say: out.say, write: out.write, kind: 'hj' }
  }
  if (name.startsWith('mcp__browser__')) {
    const out = browserSay(name, args)
    return { say: out.say, write: out.write, kind: 'browser' }
  }
  return { say: humaniseBare(bareName(name)), write: false, kind: null }
}

/** Every wire name for tool.call.toolview: all hj and browser tools, the HaxJobs ask and artifact tools, and the DSH tools Hax calls. */
export function toolTools() {
  const names = new Set()
  for (const tool of hjTools()) names.add(`mcp__hj__${tool}`)
  for (const tool of browserTools()) names.add(`mcp__browser__${tool}`)
  for (const tool of DSH_TOOL_NAMES) names.add(tool)
  names.add('ask')
  names.add('artifact')
  names.delete('ask_user_question')
  names.delete('mcp__ask_user_question')
  return [...names]
}

/** Whether an `artifact` call's result says HaxJobs refused it and showed no card, so the ordinary tool row stays. */
export function artifactRefused(block, out = '') {
  try {
    for (const value of [block?.result, block?.output, block?.value]) {
      if (isObject(value) && value.ok === false && value.refused === true) return true
    }
    const text = typeof out === 'string' && out.trim() ? out : toolResultText(block)
    return /^No card was shown/i.test(String(text ?? '').trim())
  } catch {
    return false
  }
}

/** Whether an `ask` call was refused or failed, so the ordinary row stays with its plain reason. */
export function askRefused(block, out = '') {
  try {
    for (const value of [block?.result, block?.output, block?.value]) {
      if (isObject(value) && (value.ok === false || value.refused === true)) return true
    }
    const text = typeof out === 'string' && out.trim() ? out : toolResultText(block)
    return /^No (?:question|card) was shown/i.test(String(text ?? '').trim())
  } catch {
    return false
  }
}

/**
 * Whether a tool row stays hidden because the card in the turn is the surface: an ask whose question card is shown,
 * or an artifact call whose plan, draft, live or watch card is shown. Refused calls and one-off job/pack calls keep
 * the row or card they had.
 */
export function hiddenToolRow(toolName, { failed = false, stopped = false, refused = false, args = null, block = null, out = null } = {}) {
  if (failed || stopped || refused) return false
  if (toolName === 'ask') return true
  if (toolName !== 'artifact') return false
  const a = readArgsValue(args)
  if (a.action === 'withdraw') return false
  if (a.kind === 'job' || a.kind === 'pack') return false
  if (!['plan', 'draft', 'live', 'watch'].includes(a.kind)) return false
  return !artifactRefused(block, out)
}

/** The turn-bound one-off job or pack card an `artifact` call draws, or null when the ordinary tool row stays. */
export function oneOffArtifactCard(toolName, args, { failed = false, stopped = false, block = null, out = null } = {}) {
  if (toolName !== 'artifact' || failed || stopped) return null
  const a = readArgsValue(args)
  if (a?.kind !== 'job' && a?.kind !== 'pack') return null
  const id = typeof a.id === 'string' ? a.id.trim() : ''
  if (!id) return null
  const text = typeof out === 'string' ? out : toolResultText(block)
  if (artifactRefused(block, text)) return null
  return { id, kind: a.kind === 'pack' ? 'pack' : 'role' }
}

/** Read the arguments of a DSH tool block (preparing, start or result), robust to partial or legacy shapes. */
export function toolArgs(block) {
  try {
    if (typeof block === 'string') return parseJsonObject(block) ?? {}
    if (!isObject(block)) return {}
    if (Object.hasOwn(block, 'args')) {
      const view = block.args
      if (isObject(view)) return typeof view.keys === 'function' ? readLazyArgs(view) : { ...view }
      if (typeof view === 'string') return parseJsonObject(view) ?? {}
    }
    const legacy = parseJsonObject(block.argsRaw) ?? parseJsonObject(block.call?.argsRaw)
    if (legacy) return legacy
    if (typeof block.argsRaw === 'string' || typeof block.call?.argsRaw === 'string') return {}
    const shell = 'call' in block || 'isError' in block || block.kind === 'tool-result'
      || (typeof block.phase === 'string' && (block.phase === 'preparing' || block.phase === 'start'))
    return shell ? {} : { ...block }
  } catch {
    return {}
  }
}

/** The raw call text for the detail fold, preferring the call's own raw JSON. */
export function toolArgsRaw(block) {
  try {
    if (typeof block === 'string') return block
    if (isObject(block)) {
      const fromCall = block.call?.argsRaw
      if (typeof fromCall === 'string' && fromCall.trim() !== '') return fromCall
      if (typeof block.argsRaw === 'string' && block.argsRaw.trim() !== '') return block.argsRaw
    }
    const args = toolArgs(block)
    return Object.keys(args).length ? JSON.stringify(args, null, 2) : ''
  } catch {
    return ''
  }
}

function contentText(content) {
  if (typeof content === 'string') return content
  if (isObject(content)) {
    if ((content.type === 'text' || content.kind === 'text') && typeof content.text === 'string') return content.text
    return ''
  }
  if (!Array.isArray(content)) return ''
  const parts = []
  for (const item of content) {
    if (typeof item === 'string') {
      parts.push(item)
      continue
    }
    if (!isObject(item)) continue
    if (item.type !== 'text' && item.kind !== 'text') continue
    if (typeof item.text === 'string') parts.push(item.text)
  }
  return parts.join('\n')
}

/** The joined text of a settled ToolResultNode's text content blocks. */
export function toolResultText(block) {
  try {
    if (typeof block === 'string') return block
    if (!isObject(block)) return ''
    const direct = contentText(block.content)
    if (direct) return direct
    return contentText(block.result?.content ?? block.output ?? block.result)
  } catch {
    return ''
  }
}

/** The state of a tool block: preparing, running, ok, error or stopped. */
export function toolState(phase, block) {
  try {
    const p = typeof phase === 'string' ? phase : ''
    if (p === 'preparing') return 'preparing'
    if (p === 'start') return 'running'
    const b = isObject(block) ? block : null
    const settled = p === 'result' || (b !== null && ('kind' in b || 'isError' in b || 'content' in b || 'error' in b))
    if (!settled) {
      if (b?.phase === 'preparing') return 'preparing'
      if (b?.phase === 'start') return 'running'
      return 'running'
    }
    const code = b?.error?.code
    if (typeof code === 'string' && code.toLowerCase() === 'interrupted') return 'stopped'
    if (b?.isError === true) return 'error'
    return 'ok'
  } catch {
    return 'running'
  }
}

/** The receipt's lines for one turn: writes that read the same are folded into one. */
export function receiptLines(writes, opts = {}) {
  const out = []
  const seen = new Set()
  const roleOpts = { roles: rolesOf(opts) }
  for (const write of Array.isArray(writes) ? writes : []) {
    if (!isObject(write) || typeof write.tool !== 'string' || !write.tool) continue
    const args = readArgsValue(write.args)
    const { say } = hjSay(write.tool, args, roleOpts)
    if (!say || seen.has(say)) continue
    seen.add(say)
    out.push({ say, app_id: typeof args.app_id === 'string' ? args.app_id : null })
  }
  return out
}

/**
 * One turn's receipt writes, and only that turn's: a turn's changes sit under that turn and are never replayed under a
 * later reply. The task and receipt projections are session-wide, so without this a new chat turn in the same session
 * (e.g. a new question after an earlier application) showed the earlier turn's changes as if the new reply made them.
 */
export function receiptTurnWrites(turns, turn) {
  const n = Number(turn?.turn ?? turn ?? 0)
  if (!isObject(turns) || !Number.isFinite(n)) return []
  const writes = turns[String(n)]
  return Array.isArray(writes) ? writes : []
}

/** Active waiting questions from DSH's userQuestions projection view, ready for the run and For you. */
export function waitingQuestions(view) {
  try {
    if (!isObject(view)) return []
    const nested = isObject(view.questions) ? view.questions : null
    const active = Array.isArray(nested?.active) ? nested.active : (Array.isArray(view.active) ? view.active : [])
    const settledList = Array.isArray(nested?.settled) ? nested.settled : (Array.isArray(view.settled) ? view.settled : [])
    const settledIds = new Set()
    for (const entry of settledList) {
      if (isObject(entry) && typeof entry.callId === 'string' && entry.callId) settledIds.add(entry.callId)
    }
    const out = []
    for (const item of active) {
      if (!isObject(item)) continue
      const callId = clean(item.callId)
      if (!callId || settledIds.has(callId)) continue
      const state = typeof item.state === 'string' ? item.state : ''
      if (state !== 'open' && state !== 'continued') continue
      const questions = Array.isArray(item.questions) ? item.questions : []
      const texts = []
      for (const question of questions) {
        if (!isObject(question)) continue
        const text = typeof question.question === 'string' ? clean(question.question) : clean(question.text)
        if (text) texts.push(text)
      }
      if (!texts.length) continue
      const count = texts.length
      out.push({ callId, state, text: texts.join(' / '), count, forYou: state === 'continued' && count === 1 })
    }
    return out
  } catch {
    return []
  }
}

const ROLE_ID_PREFIX = /^\d{4}-\d{2}-\d{2}-/
const STATUS_LABELS = {
  running: 'Running',
  waiting: 'Waiting on you',
  done: 'Done',
  stopped: 'Stopped',
}

function labelForRole(appId, role) {
  const pick = (candidate) => {
    if (!isObject(candidate)) return ''
    if (typeof candidate.app_id === 'string' && candidate.app_id && candidate.app_id !== appId) return ''
    const company = clean(candidate.company)
    const title = clean(candidate.role)
    return company && title ? `${company}, ${title}` : ''
  }
  if (Array.isArray(role)) {
    return pick(role.find((item) => isObject(item) && item.app_id === appId))
  }
  if (isObject(role)) {
    if (Object.hasOwn(role, appId)) {
      const fromMap = pick(role[appId])
      if (fromMap) return fromMap
    }
    return pick(role)
  }
  return ''
}

function jobOf(item, role) {
  if (typeof item !== 'string' || !ROLE_ID_PREFIX.test(item)) return null
  const label = labelForRole(item, role) || roleTitle(item)
  return { app_id: item, label }
}

/** The run header's model: name, state, status words, its job link and whether Stop shows. */
export function runHeaderModel({ task, summary, status, role } = {}) {
  const t = isObject(task) ? task : null
  const state = workStatus(summary, status, t)
  const hasItem = Boolean(clean(t?.item))
  const hasSteps = Array.isArray(t?.steps) && t.steps.length > 0
  const show = hasItem || hasSteps || state === 'running' || state === 'waiting' || state === 'stopped'
  return {
    show,
    name: workLabel(summary, t),
    state,
    statusLabel: STATUS_LABELS[state] ?? 'Done',
    tone: state,
    job: jobOf(t?.item, role),
    canStop: state === 'running',
  }
}
