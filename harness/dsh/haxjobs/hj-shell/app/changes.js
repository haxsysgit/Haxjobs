// Plan 047 (owner, 22 December: "build the what changed list"): the rows under a turn that say what really changed in
// the search. They come from the turn's own settled writes (the `haxjobs.receipt` projection), never from what Hax says
// it did. One row for each thing (a job, a person, the person's own record), with where it stands now; with nothing
// changed there are no rows. Pure.
import { hjSay, roleTitle } from './run.js'

const words = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const clip = (v, n = 90) => { const s = words(v); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s }
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s)
const readable = (id) => cap(words(String(id ?? '').replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/[-_:]+/g, ' ')))

/** What one write did to a job: [what was done, where the job now stands, tone, weight]. The heaviest stand wins. */
const ON_JOB = {
  posting_save: ['Advert saved', 'Saved', 'plain', 1],
  way_plan: ['Way in planned', 'Planned', 'plain', 2],
  case_build: ['Hiring case worked on', 'Case built', 'plain', 2],
  case_audit: ['Hiring case checked', 'Case built', 'plain', 2],
  case_critic: ['Hiring case checked', 'Case built', 'plain', 2],
  mail_apply: ['Email added to its record', 'Recorded', 'plain', 2],
  timeline_add: [null, 'Recorded', 'plain', 3],
  assess_commit: ['Checked against your record', 'Checked', 'plain', 4],
  assess_override: ['Your call on the verdict', 'Checked', 'plain', 4],
  draft_commit: ['Answers and note written', 'Drafted', 'good', 5],
  pack_cv: ['CV prepared', 'Drafted', 'good', 5],
  pack_tailor: ['CV tailored', 'Drafted', 'good', 5],
  pack_reword: ['CV reworded', 'Drafted', 'good', 5],
  pack: ['Application packed', 'Packed', 'good', 6],
  save_role: ['Kept for later', 'Later', 'plain', 6],
  unsave_role: ['Taken off the later list', 'Back', 'plain', 6],
  fill_record: ['Form filled', 'Not sent', 'warn', 7],
  rule_draft: ['Rule written down', 'Waiting for your yes', 'warn', 8],
  rule_agree: ['Your rule', 'In force', 'good', 8],
  rule_end: ['Your rule', 'Ended', 'plain', 8],
  rule_undo: ['Your rule', 'Change taken back', 'plain', 8],
  jobs_close: ['Old jobs closed', 'Closed', 'plain', 8],
  jobs_reopen: ['Jobs opened again', 'Back', 'plain', 8],
  jobs_join: ['Jobs recorded twice joined', 'Joined', 'plain', 8],
  hold_set: ['Moved to the bin', 'Binned', 'plain', 8],
  hold_lift: ['Taken out of the bin', 'Back', 'plain', 8],
  mail_compose: ['Email written', 'Waiting for your Send', 'warn', 8],
  mail_draft: ['Reply drafted', 'Draft, not sent', 'warn', 8],
  pack_commit: ['Ready for you to send', 'Ready to send', 'good', 9],
}
/** Operations run by name (op_run). Each: [what was done, where it stands, tone, weight]. */
const ON_OP = {
  mark_sent: ['Marked as sent', 'Sent', 'good', 10],
  job_sent: ['Marked as sent', 'Sent', 'good', 10],
  not_for_me: ['Put aside', 'Put aside', 'plain', 8],
  later: ['Kept for later', 'Later', 'plain', 6],
  bring_back: ['Brought back', 'Back', 'plain', 6],
}

/** Writes about something other than one job: which row, its title, what happened, and where it goes. */
function elsewhere(tool, args) {
  const after = () => words(hjSay(tool, args, {}).say).split(' · ').slice(1).join(' · ')
  const you = { type: 'you' }
  if (tool.startsWith('model_') || tool.startsWith('modelling_')) {
    return { key: 'you', icon: 'you', title: 'About you', detail: tool.startsWith('modelling_') ? 'How Hax describes you' : after() || 'Your record', tag: tool === 'model_add' ? 'Added' : 'Changed', tone: 'good', go: you }
  }
  if (tool === 'bank_add' || tool === 'bank_set' || tool === 'bank_seen') return { key: 'bank', icon: 'file', title: 'Your saved answers', detail: tool === 'bank_add' ? 'A new answer' : 'An answer updated', tag: tool === 'bank_add' ? 'Added' : 'Changed', tone: 'good', go: you }
  if (tool === 'cv_edit') return { key: 'cv', icon: 'file', title: 'Your CV', detail: clip(args.name) || 'Edited', tag: 'Edited', tone: 'good', go: you }
  if (tool.startsWith('contact_')) {
    const id = args.contact_id || args.id || args.name
    return { key: `person:${id}`, icon: 'people', title: words(args.name) || readable(id) || 'A contact', detail: tool === 'contact_add' ? 'Added to your people' : 'Their record updated', tag: tool === 'contact_add' ? 'Added' : 'Updated', tone: 'good', go: args.contact_id || args.id ? { type: 'person', id: args.contact_id || args.id } : { type: 'place', key: 'hj-people' } }
  }
  if (tool === 'save_role' || tool === 'unsave_role') {
    const name = [args.company, args.role].map(words).filter(Boolean).join(', ')
    return { key: `later:${name || 'role'}`, icon: 'jobs', title: name || 'A role', detail: tool === 'save_role' ? 'Kept for later' : 'Taken off the later list', tag: tool === 'save_role' ? 'Later' : 'Back', tone: 'plain', go: { type: 'place', key: 'hj-jobs' } }
  }
  if (tool === 'foryou_tell') return { key: `note:${args.text}`, icon: 'bell', title: 'A note for you', detail: clip(args.text), tag: 'Added', tone: 'plain', go: { type: 'needs' } }
  if (tool === 'stale_settle') return { key: `cleared:${args.id}`, icon: 'check', title: 'Cleared from Needs you', detail: clip(args.why), tag: 'Cleared', tone: 'plain', go: { type: 'needs' } }
  if (tool === 'mail_compose') return { key: 'email', icon: 'mail', title: 'An email', detail: 'Written for you to read and send', tag: 'Waiting for your Send', tone: 'warn', go: { type: 'needs' } }
  if (tool === 'mail_draft') return { key: 'draft', icon: 'mail', title: 'A reply', detail: 'Written for you to check', tag: 'Draft, not sent', tone: 'warn', go: { type: 'place', key: 'hj-desk' } }
  if (tool === 'mail_notify') return { key: 'notify', icon: 'mail', title: 'A message to you', detail: 'Sent to your own address', tag: 'Sent', tone: 'plain', go: { type: 'place', key: 'hj-desk' } }
  if (tool.startsWith('mail_')) return { key: 'mail', icon: 'mail', title: 'Your mail', detail: tool === 'mail_apply' ? 'Added to your records' : 'Sorted and filed', tag: 'Filed', tone: 'plain', go: { type: 'place', key: 'hj-desk' } }
  if (tool === 'profile_add' || tool === 'profile_cut' || tool === 'onboard_positioning') return { key: 'aim', icon: 'search', title: 'What you are looking for', detail: tool === 'profile_cut' ? 'A search line removed' : tool === 'profile_add' ? 'A search line added' : 'Your aim in one sentence', tag: 'Changed', tone: 'good', go: you }
  if (tool === 'agency') return { key: 'agency', icon: 'people', title: words(args.name) || 'Your agencies', detail: args.action === 'call' ? 'Call recorded' : args.action === 'reminders' ? 'Call reminders set' : 'Updated', tag: 'Updated', tone: 'plain', go: { type: 'place', key: 'hj-people' } }
  return null
}

/** The job's name as the person knows it: "Company, Role" from the app's roles, else the id in words. */
function jobName(appId, roles, args = {}) {
  const list = Array.isArray(roles) ? roles : Object.values(roles ?? {})
  const r = list.find((x) => x?.app_id === appId)
  const named = (company, role) => [company, role].map(words).filter(Boolean).join(', ')
  return named(r?.company, r?.role ?? r?.title) || named(args.company, args.role) || roleTitle(appId) || appId
}

export function changeRows(writes, { roles = [] } = {}) {
  const rows = new Map()
  const put = (key, base, done, stand) => {
    const row = rows.get(key) ?? { key, ...base, done: [], weight: -1 }
    if (done && !row.done.includes(done)) row.done.push(done)
    if (stand && stand.weight >= row.weight) Object.assign(row, stand)
    rows.set(key, row)
  }
  // A write about several jobs (saving a list of them) is one write for each.
  const each = (w) => (Array.isArray(w?.args?.ids) && w.args.ids.length ? w.args.ids.map((id) => ({ tool: w.tool, args: { ...w.args, ids: undefined, app_id: id } })) : [w])
  for (const w of (Array.isArray(writes) ? writes : []).flatMap(each)) {
    const tool = typeof w?.tool === 'string' ? w.tool : ''
    if (!tool) continue
    const args = w.args && typeof w.args === 'object' ? w.args : {}
    const appId = typeof args.app_id === 'string' && args.app_id ? args.app_id : null
    const onJob = tool === 'op_run' ? ON_OP[args.name] ?? (appId ? [words(hjSay(tool, { name: args.name }, {}).say), 'Updated', 'plain', 3] : null) : ON_JOB[tool]
    if (appId && onJob) {
      const [what, tag, tone, weight] = onJob
      const said = what ?? cap(words(hjSay(tool, { ...args, app_id: undefined }, {}).say).replace(/^Wrote to your timeline:\s*/, ''))
      put(`job:${appId}`, { icon: 'jobs', title: jobName(appId, roles, args), go: { type: 'job', appId } }, said, { tag, tone, weight })
      continue
    }
    const other = elsewhere(tool, args)
    if (other) {
      const { key, detail, tag, tone, ...base } = other
      put(key, base, detail, { tag, tone, weight: 0 })
      continue
    }
    const said = words(hjSay(tool, args, {}).say)
    if (said) put(`other:${said}`, { icon: 'check', title: said, go: null }, '', { tag: 'Done', tone: 'plain', weight: 0 })
  }
  const order = (r) => (r.key.startsWith('job:') ? 0 : r.key.startsWith('person:') ? 1 : r.key === 'you' ? 2 : 3)
  return [...rows.values()]
    .sort((a, b) => order(a) - order(b))
    .map(({ done, weight, ...row }) => ({ ...row, detail: done.length > 2 ? `${done.slice(-2).join(', ')} and ${done.length - 2} more` : done.join(', ') }))
}
