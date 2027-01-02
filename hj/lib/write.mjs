// Plan 012.6 slice 3: the writes agents used to script by hand. Each one reads the file, changes it, runs the checker
// that file already has, and writes only when the checker finds nothing new to object to. All under the file lock,
// because Hax and Claude Code write these files at the same time.
//   siteSet(root, opts)   one employer (employers.json, by name) or one platform (registry.json, by platform)
//   bankAdd(root, opts)   a new answer-bank entry, or new wordings for an existing one
//   bankSet(root, opts)   an existing entry changed on the owner's word: its answer, autonomy, or a wording removed
//   logEntry(root, opts)  a work-log entry, its WORKLOG.md index line, and an optional replication line
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs'
import { join, dirname, relative, sep } from 'node:path'
import { withLock } from './lock.mjs'
import { paths, display } from './root.mjs'
import { loadModel } from './model.mjs'
import { checkRegistry, checkEmployers } from './campaign-sources.mjs'
import { checkBank, QUESTION_ID, AUTONOMY } from '../model/lib/bank.mjs'
import { commitAll } from './git.mjs'
import { CODE_ROOT } from './code.mjs'
import { shippedSkillsSource } from './skill-install.mjs'
import { registryPath } from './sites.mjs'
import { isUnderHome } from './home.mjs'

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, ''))
const writeJson = (f, v) => writeFileSync(f, JSON.stringify(v, null, 2) + '\n')
const newProblems = (before, after) => after.filter((p) => !before.includes(p))

/** A value as typed: JSON when it reads as JSON (true, 3, ["a"], {"k":1}, "quoted"), otherwise the text itself. */
export function valueOf(text) {
  const t = String(text)
  if (/^(true|false|null|-?\d+(\.\d+)?|\[.*\]|\{.*\}|".*")$/s.test(t.trim())) { try { return JSON.parse(t) } catch { /* plain text */ } }
  return t
}

function apply(entry, set) {
  const m = String(set).match(/^([A-Za-z_][\w.]*)(\+?=)([\s\S]*)$/)
  if (!m) throw new Error(`site set: each change is key=value or key+=value, got "${set}"`)
  const [, key, op, raw] = m
  const parts = key.split('.')
  let at = entry
  for (const p of parts.slice(0, -1)) at = (at[p] ??= {})
  const last = parts.at(-1), from = at[last], was = from === undefined ? null : structuredClone(from), value = valueOf(raw)
  if (op === '=') at[last] = value
  else if (Array.isArray(from)) { if (!from.some((x) => JSON.stringify(x) === JSON.stringify(value))) from.push(value) }
  else if (typeof from === 'string' && from) at[last] = /[.!?]\)?\s*$/.test(from) ? `${from.trimEnd()} ${raw}` : `${from}; ${raw}`
  else at[last] = Array.isArray(value) ? value : op === '+=' && from === undefined && /^(hosts|skills|contacts|seen_in)$/.test(last) ? [value] : value
  return { key, from: was, to: structuredClone(at[last]) }
}

/**
 * Changes one site record. Options: name (an employer, case-insensitive) or platform (a registry entry), sets
 * (["key=value", "key+=value"], dotted keys allowed), add ("employer" | "agency" | "job_board": a new employer),
 * dryRun. Returns { file, entry, changed, dry_run }.
 */
export function siteSet(root, { name, platform, sets = [], add = null, dryRun = false, registryFile = null } = {}) {
  if (!name === !platform) throw new Error('site set: name an employer, or give --platform for a registry entry, not both')
  const dir = paths(root).sites
  // Plan 021: the registry is shared, with the code; the employers are this person's.
  const regFile = registryFile ?? registryPath(), empFile = join(dir, 'employers.json')
  const file = platform ? regFile : empFile
  const run = () => {
    const registry = readJson(regFile)
    const employers = existsSync(empFile) ? readJson(empFile) : { employers: [] }
    let skills = []
    try { skills = readdirSync(shippedSkillsSource({ code: CODE_ROOT })) } catch { skills = [] }
    const check = () => [...checkRegistry(registry, skills).map((e) => `registry.json: ${e}`), ...checkEmployers(employers, registry.sites.map((s) => s.platform)).map((e) => `employers.json: ${e}`)]
    const before = check()
    let entry
    if (platform) {
      entry = registry.sites.find((s) => s.platform === platform)
      if (!entry) throw new Error(`site set: no platform "${platform}" in registry.json (${registry.sites.map((s) => s.platform).join(', ')})`)
    } else {
      const want = String(name).trim().toLowerCase()
      entry = employers.employers.find((e) => String(e.name).toLowerCase() === want)
      if (add && entry) throw new Error(`site set: "${entry.name}" is already in employers.json; leave out --add to change it`)
      if (!add && !entry) throw new Error(`site set: no employer named "${name}" in employers.json; pass --add employer (or agency, job_board) to add one`)
      if (add) { entry = { name: String(name).trim(), kind: add }; employers.employers.push(entry) }
    }
    const changed = sets.map((s) => apply(entry, s))
    const fresh = newProblems(before, check())
    if (fresh.length) throw new Error(`site set: refused, the change would break the source check:\n  ${fresh.join('\n  ')}`)
    if (!dryRun) writeJson(file, platform ? registry : employers)
    const rel = relative(root, file)
    const shown = rel.startsWith('..') ? relative(CODE_ROOT, file).split(sep).join('/') : display(root, file)
    return { file: shown, entry: entry.name ?? entry.platform, added: !!add, changed, dry_run: dryRun }
  }
  return dryRun ? run() : withLock(file, run)
}

/**
 * Adds an answer-bank entry, or new wordings to an existing one. Options: id, wordings, answerFrom (a model path, a
 * comma list of paths, "rule", "draft" or null), rule, pending, render, autonomy, category, answerType, notes,
 * sentences (for "draft": [{ text, cites }]), now, dryRun. Returns { file, id, revision, added_wordings, dry_run }.
 */
export function bankAdd(root, { id, wordings = [], answerFrom, rule, pending, render, autonomy, category, answerType, notes, sentences, now = new Date(), dryRun = false } = {}) {
  if (!QUESTION_ID.test(String(id ?? ''))) throw new Error(`bank add: the id must fit question/<slug> (lower case, hyphens), got "${id ?? ''}"`)
  const file = paths(root).bank
  const run = () => {
    const bank = readJson(file)
    let model
    try { model = loadModel(root) } catch (err) { throw new Error(`bank add: the built model is needed to check the entry: ${err.message}`) }
    const before = checkBank(bank, model)
    const existing = bank.entries.find((e) => e.id === id)
    let summary, added = 0
    if (existing) {
      const given = { answerFrom, rule, pending, render, autonomy, category, answerType, notes, sentences }
      const other = Object.entries(given).filter(([, v]) => v !== undefined).map(([k]) => k)
      if (other.length) throw new Error(`bank add: ${id} exists; only new wordings can be added to it here (not ${other.join(', ')}). Change an answer on the owner's word with hj bank set ${id} --why "..."`)
      for (const w of wordings) if (!existing.wordings.includes(w)) { existing.wordings.push(w); added++ }
      if (!added) throw new Error(`bank add: ${id} already has every wording given`)
      summary = `${id}: ${added} new wording${added === 1 ? '' : 's'} (hj bank add)`
    } else {
      const from = typeof answerFrom === 'string' && answerFrom.includes(',') ? answerFrom.split(',').map((s) => s.trim()).filter(Boolean) : answerFrom
      const e = { id, category: category ?? 'other', answer_type: answerType ?? 'short_text', wordings: [...wordings], answer_from: from === undefined ? undefined : from }
      if (from === undefined) delete e.answer_from
      if (rule !== undefined) e.rule = rule
      if (pending !== undefined) e.pending = pending
      if (render !== undefined) e.render = render
      if (sentences !== undefined) e.answer_sentences = sentences
      e.autonomy = autonomy
      if (notes !== undefined) e.notes = notes
      bank.entries.push(e)
      added = e.wordings.length
      summary = `${id} added (hj bank add): ${e.answer_from === 'rule' ? `rule "${e.rule}"` : `answer_from ${JSON.stringify(e.answer_from ?? null)}`}, ${e.autonomy}`
      if (!AUTONOMY.includes(autonomy)) throw new Error(`bank add: autonomy must be one of ${AUTONOMY.join(', ')}`)
    }
    const fresh = newProblems(before, checkBank(bank, model))
    if (fresh.length) throw new Error(`bank add: refused, the bank check objects:\n  ${fresh.join('\n  ')}`)
    bank.revision = (bank.revision ?? 0) + 1
    bank.as_of = now.toISOString().slice(0, 10)
    ;(bank.change_log ??= []).push({ revision: bank.revision, date: bank.as_of, summary })
    if (!dryRun) writeJson(file, bank)
    return { file: display(root, file), id, revision: bank.revision, added_wordings: added, dry_run: dryRun }
  }
  return dryRun ? run() : withLock(file, run)
}

const SETTABLE = { answerFrom: 'answer_from', rule: 'rule', pending: 'pending', render: 'render', autonomy: 'autonomy', category: 'category', answerType: 'answer_type', notes: 'notes', sentences: 'answer_sentences' }

/**
 * Changes an existing answer-bank entry on the owner's word (2026-11-22: what bank add refuses, and what had to be
 * scripted by hand). Options: id, why (the owner's words or the reason; required), any of answerFrom, rule, pending,
 * render, autonomy, category, answerType, notes, sentences (null removes a field), removeWordings (list), moveTo (an
 * entry id: the removed wordings' occurrences go there), now, dryRun. The bank check runs before anything is written.
 * Returns { file, id, revision, changed, moved, dry_run }.
 */
export function bankSet(root, { id, why, removeWordings = [], moveTo, now = new Date(), dryRun = false, ...fields } = {}) {
  if (!String(why ?? '').trim()) throw new Error('bank set: --why is needed (the owner\'s words, or why the change is right); it goes in the change log')
  const unknown = Object.keys(fields).filter((k) => !(k in SETTABLE))
  if (unknown.length) throw new Error(`bank set: cannot set ${unknown.join(', ')}`)
  const given = Object.entries(fields).filter(([, v]) => v !== undefined)
  if (!given.length && !removeWordings.length) throw new Error('bank set: nothing to change')
  if (fields.autonomy != null && !AUTONOMY.includes(fields.autonomy)) throw new Error(`bank set: autonomy must be one of ${AUTONOMY.join(', ')}`)
  const file = paths(root).bank
  const run = () => {
    const bank = readJson(file)
    let model
    try { model = loadModel(root) } catch (err) { throw new Error(`bank set: the built model is needed to check the entry: ${err.message}`) }
    const before = checkBank(bank, model)
    const e = bank.entries.find((x) => x.id === id)
    if (!e) throw new Error(`bank set: no entry ${id}`)
    const target = moveTo ? bank.entries.find((x) => x.id === moveTo) : null
    if (moveTo && !target) throw new Error(`bank set: no entry ${moveTo} to move the occurrences to`)
    const notes = []
    for (const [k, v] of given) {
      const field = SETTABLE[k], from = e[field]
      if (v === null) delete e[field]
      else e[field] = typeof v === 'string' && k === 'answerFrom' && v.includes(',') ? v.split(',').map((s) => s.trim()).filter(Boolean) : v
      notes.push(k === 'autonomy' ? `autonomy ${from ?? 'none'} -> ${v}` : `${field} ${v === null ? 'removed' : 'changed'}`)
    }
    let moved = 0
    for (const w of removeWordings) {
      if (!e.wordings.includes(w)) throw new Error(`bank set: ${id} has no wording "${w}"`)
      if (e.wordings.length === 1) throw new Error(`bank set: "${w}" is the last wording of ${id}; an entry keeps at least one`)
      e.wordings = e.wordings.filter((x) => x !== w)
      notes.push(`wording "${w}" removed`)
      if (target) {
        const go = (e.occurrences ?? []).filter((o) => o.question === w)
        e.occurrences = (e.occurrences ?? []).filter((o) => o.question !== w)
        ;(target.occurrences ??= []).push(...go)
        for (const o of go) if (!(target.seen_in ??= []).includes(o.app_id)) target.seen_in.push(o.app_id)
        moved += go.length
        const left = new Set(e.occurrences.map((o) => o.app_id))
        const gone = new Set(go.map((o) => o.app_id).filter((a) => !left.has(a)))
        if (e.seen_in) e.seen_in = e.seen_in.filter((a) => !gone.has(a))
      }
    }
    if (moved) notes.push(`${moved} occurrence${moved === 1 ? '' : 's'} moved to ${moveTo}`)
    const fresh = newProblems(before, checkBank(bank, model))
    if (fresh.length) throw new Error(`bank set: refused, the bank check objects:\n  ${fresh.join('\n  ')}`)
    bank.revision = (bank.revision ?? 0) + 1
    bank.as_of = now.toISOString().slice(0, 10)
    ;(bank.change_log ??= []).push({ revision: bank.revision, date: bank.as_of, summary: `${id}: ${notes.join('; ')} (hj bank set). Why: ${why}` })
    if (!dryRun) writeJson(file, bank)
    return { file: display(root, file), id, revision: bank.revision, changed: given.map(([k]) => SETTABLE[k]), removed_wordings: removeWordings, moved, dry_run: dryRun }
  }
  return dryRun ? run() : withLock(file, run)
}

// "Claude Code, claude-opus-5-5" in an entry title; "Claude Code (claude-opus-5-5)" in the index and replication.
const indexName = (agent) => { const i = agent.indexOf(', '); return i < 0 ? agent : `${agent.slice(0, i)} (${agent.slice(i + 2)})` }

/**
 * Writes one work-log entry (AGENTS.md, Transparency). Options: title, agent ("Harness, model[, more]"), asked,
 * done (list), files (list), check, undo, notDone, replication, date (YYYY-MM-DD, default today UTC), dryRun.
 * Returns { files, entry, dry_run }.
 */
export function logEntry(root, { title, agent, asked, done = [], files = [], check, undo, notDone, replication, date, now = new Date(), dryRun = false } = {}) {
  for (const [k, v] of Object.entries({ title, agent, asked })) if (!String(v ?? '').trim()) throw new Error(`log: --${k} is needed`)
  if (!done.length) throw new Error('log: at least one --done is needed (what was done, one per step)')
  const all = [title, agent, asked, ...done, ...files, check, undo, notDone, replication].filter(Boolean).join('\n')
  if (/—/.test(all)) throw new Error('log: no em dashes (house style); use a comma, a full stop or a new sentence')
  const day = date ?? now.toISOString().slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error(`log: --date must be YYYY-MM-DD, got "${day}"`)
  const lines = [`## ${day}, ${title} (${agent})`, '', `Asked: ${asked}`, 'Done:', ...done.map((d, i) => `${i + 1}. ${d}`)]
  if (files.length) lines.push(`Files: ${files.join(', ')}`)
  if (check) lines.push(`Check: ${check}`)
  if (undo) lines.push(`Undo: ${undo}`)
  if (notDone) lines.push(`Not done: ${notDone}`)
  const entry = lines.join('\n') + '\n'
  const dayFile = join(root, 'worklog', `${day}.md`), index = join(root, 'WORKLOG.md')
  // Plan 021: a person folder has no lab/; its replication notes live under worklog/ instead.
  let repl = join(root, 'lab', 'REPLICATION.md')
  if (replication && !existsSync(repl)) {
    if (!isUnderHome(root)) throw new Error(`log: ${display(root, repl)} does not exist, so the replication line has nowhere to go`)
    repl = join(root, 'worklog', 'REPLICATION.md')
  }
  const touched = [dayFile, index, ...(replication ? [repl] : [])]
  if (!dryRun) {
    mkdirSync(dirname(dayFile), { recursive: true })
    withLock(dayFile, () => {
      const fresh = !existsSync(dayFile)
      appendFileSync(dayFile, `${fresh ? `# Work log, ${day}\n` : ''}\n${entry}`)
    })
    withLock(index, () => {
      const text = existsSync(index) ? readFileSync(index, 'utf8') : '# Work log\n'
      writeFileSync(index, `${text.replace(/\n*$/, '\n')}- ${day}, ${indexName(agent)}: ${title}\n`)
    })
    if (replication) withLock(repl, () => appendFileSync(repl, `\n**${day}, ${indexName(agent)}, ${title}.** ${replication}\n`))
  }
  return { files: touched.map((f) => display(root, f)), entry, dry_run: dryRun }
}

// The work log of a checked write (tool audit, 2026-12-01). An agent used to follow every one-line write with a work-log
// entry and a handoff, about a tenth of its calls in the eval. A write through an hj tool now records itself here: which
// tool, who called it, what it did, the file it changed and how to undo it. A turn that edits files by hand, changes code,
// runs a multi-step job or fails still writes its own entry with `hj log`.
const FILE_OF = {
  rule_draft: 'campaign/rules.json', rule_agree: 'campaign/rules.json', rule_end: 'campaign/rules.json', rule_undo: 'campaign/rules.json',
  jobs_close: 'campaign/timeline.jsonl', jobs_reopen: 'campaign/timeline.jsonl', jobs_join: 'campaign/timeline.jsonl',
  timeline_add: 'campaign/timeline.jsonl', hold_set: 'campaign/timeline.jsonl', hold_lift: 'campaign/timeline.jsonl',
  save_role: 'campaign/timeline.jsonl', unsave_role: 'campaign/timeline.jsonl', contact_stage: 'campaign/timeline.jsonl',
  mail_apply: 'campaign/timeline.jsonl', model_set: 'model/', model_history: 'model/', model_add: 'model/', model_names_write: 'model/names.json', model_rename: 'model/', model_merge: 'model/', model_migrate: 'model/',
  modelling_set: 'model/modelling.json', modelling_agree: 'model/modelling.json', model_lease: 'model/LEASE.json', site_set: 'campaign/sites/',
  source_check: 'campaign/sites/employers.json', posting_save: 'campaign/applications/', fill_record: 'campaign/applications/',
  pack: 'campaign/applications/', cv_edit: 'campaign/cv/', contact_add: 'campaign/network/people/', contact_research: 'campaign/network/people/', contact_reach: 'campaign/network/people/',
  agency: 'campaign/network/agencies.json', mail_decide: 'campaign/mail/', review_record: 'campaign/surfaces/reviews/',
  document_add: 'documents/', onboard_note: 'campaign/onboarding/notes.json', onboard_ask: 'onboarding.json', onboard_set: 'onboarding.json',
  onboard_finish: 'onboarding.json', onboard_positioning: 'campaign/targeting.md', profile_add: 'campaign/profiles.json', profile_cut: 'campaign/profiles.json', profile_gates: 'campaign/profiles.json',
  surface_check: 'campaign/surfaces/', op_run: 'campaign/timeline.jsonl',
  assess_form: 'campaign/applications/', assess_source: 'campaign/applications/', assess_facts: 'campaign/applications/',
  assess_second: 'campaign/applications/', assess_legitimacy: 'campaign/applications/', assess_class: 'campaign/applications/',
  assess_gates: 'campaign/applications/', assess_evidence: 'campaign/applications/', assess_score: 'campaign/applications/',
  assess_against: 'campaign/applications/', assess_review: 'campaign/applications/', assess_commit: 'campaign/timeline.jsonl',
  assess_setup: 'campaign/profiles.json', assess_override: 'campaign/timeline.jsonl', paper_save: 'documents/papers/',
  draft_plan: 'campaign/applications/', draft_company: 'campaign/applications/',
  draft_write: 'campaign/applications/', draft_read: 'campaign/applications/', draft_commit: 'campaign/applications/',
  pack_cv: 'campaign/applications/', pack_tailor: 'campaign/applications/', pack_reword: 'campaign/applications/', pack_commit: 'campaign/timeline.jsonl',
  foryou_tell: 'campaign/foryou.jsonl', foryou_headline: 'campaign/foryou-headline.jsonl', stale_settle: 'campaign/foryou.jsonl', stale_undo: 'campaign/foryou.jsonl', way_plan: 'campaign/network/way-in/',
  mail_label_create: 'connected Gmail mailbox (labels)', mail_file: 'connected Gmail mailbox (labels)',
  mail_draft: 'connected Gmail mailbox (drafts)', mail_compose: 'campaign/actions/approvals.jsonl', mail_notify: 'campaign/mail/notify.jsonl',
}
const UNDO = {
  timeline_add: 'a timeline/corrected line that answers it (the timeline is never edited)',
  rule_draft: 'rule_end', rule_agree: 'rule_undo', rule_end: 'rule_undo', rule_undo: 'rule_agree or rule_end again',
  jobs_close: 'jobs_reopen with the batch it gave', jobs_reopen: 'jobs_close again', jobs_join: 'a timeline/corrected line that voids the link',
  hold_set: 'hold_lift with the same ids or company', hold_lift: 'hold_set again',
  save_role: 'unsave_role', unsave_role: 'save_role again', contact_stage: 'a timeline/corrected line',
  mail_apply: 'a timeline/corrected line for each line written', model_set: 'model_set back to the old value (the object keeps it in history)',
  model_history: 'a later corrected line or model_set answers the history entry; the model folder history keeps both',
  model_add: 'remove the object file and rebuild with hj model build', bank_add: 'bank_set on the entry',
  model_names_write: 'delete or restore names.json; it is generated from the objects by hj model names --write',
  model_rename: 'model_rename the new id back to the old one (the person folder history keeps both)',
  model_merge: 'split the object again from its history; the removed object is in the person folder git history',
  model_migrate: 'restore model/model.json and the built file from the person folder history',
  modelling_set: 'modelling set the earlier revision back (the person folder keeps every revision in git)',
  modelling_agree: 'modelling set the plan again; the agreement is its own revision in the folder history',
  model_lease: 'release the lease with hj model lease release --by <holder>; an expired lease frees itself',
  bank_set: 'bank_set back, with the owner\'s words', bank_seen: 'git checkout of the answer bank', site_set: 'site_set back to the old value',
  source_check: 'site_set back, or git checkout of employers.json', posting_save: 'the posting file can be deleted; a saved posting is normally kept',
  fill_record: 'delete fill.json in the role folder', pack: 'git checkout of the role folder', cv_edit: 'cv_edit back (the old text is in git)',
  contact_add: 'contact_stage closed, with the reason', agency: 'git checkout of agencies.json', mail_decide: 'mail_decide again',
  contact_research: 'remove the note from the contact record (git checkout of the person folder keeps the old one)',
  contact_reach: 'record the earlier routes again, or git checkout of the person folder',
  review_record: 'record a new review', surface_check: 'git checkout of the surface record',
  op_run: 'op_run with the operation named in the reply\'s undo (Plan 017k)',
  document_add: 'delete the kept file and its source object, then hj model build',
  onboard_note: 'delete the note from campaign/onboarding/notes.json',
  onboard_ask: 'remove the question and lower questions_asked by one',
  onboard_set: 'move the state back one step',
  onboard_finish: 'move the state back to first_score',
  onboard_positioning: 'targeting back to the line before it',
  profile_add: 'profile cut, or the profile object back as it was',
  profile_cut: 'profile add it back from its object',
  profile_gates: 'profile gates with the old numbers',
  assess_form: 'run hj assess form again, or restore assess/form.md from git',
  assess_source: 'remove the source file; facts that quote it then need re-running',
  assess_facts: 'run hj assess facts again; the old record stays in git and the later steps go stale',
  assess_second: 'run hj assess second again with the labels',
  assess_legitimacy: 'run hj assess legitimacy again',
  assess_class: 'run hj assess class again',
  assess_gates: 'run hj assess gates again',
  assess_evidence: 'run hj assess evidence again',
  assess_score: 'run hj assess score again',
  assess_against: 'run hj assess against again',
  assess_review: 'run hj assess review again',
  assess_commit: 'a timeline/corrected line by the owner',
  assess_setup: 'restore campaign/profiles.json from the person folder history (there is no assess remove)',
  assess_override: 'a timeline/corrected line by the owner',
  paper_save: 'save the paper again with replace true and the old text, or delete the file',
  draft_plan: 'run hj draft plan again; the old plan stays in git and the pieces go stale',
  draft_company: 'run hj draft company again; the old facts stay in git',
  draft_write: 'run hj draft write again with the old text, or restore the file from git',
  draft_read: 'run hj draft read again and record the new reading',
  draft_commit: 'run hj draft commit again after the pieces change; the old commit stays in git',
  pack_cv: 'run hj pack cv again; the old cv.md and plan stay in git',
  pack_tailor: 'rewrite the CV again with hj pack tailor', pack_reword: 'run hj pack reword again with the old lines',
  pack_commit: 'a timeline/corrected line by the owner; the send folder stays',
  foryou_tell: 'campaign/foryou.jsonl is append only; tell a correcting update, or dismiss it from For you',
  foryou_headline: 'campaign/foryou-headline.jsonl is append only; write a new headline, which replaces it on For you',
  stale_settle: 'stale_undo with the same id brings the item back to Needs you',
  stale_undo: 'stale_settle with the same id settles it again',
  way_plan: 'plan the way in again with the earlier plan, or git checkout of the person folder',
  mail_label_create: 'delete the label in Gmail (labels themselves change no message)',
  mail_file: 'mail_file again with the opposite add_labels and remove_labels lists',
  mail_draft: 'the person deletes the draft in Gmail; Hax never sends it',
  mail_compose: 'nothing is sent; the person discards the card',
  mail_notify: 'a sent email cannot be recalled; turn the notify switch off in campaign/mail/switches.json to stop further sends',
}
export const SELF_RECORDING = new Set(Object.keys(FILE_OF))

const said = (a) => {
  const bits = []
  if (a.name) bits.push(`operation ${a.name}`)
  if (a.event) bits.push(`${a.event}${a.app_id ? ` for ${a.app_id}` : ''}`)
  else if (a.app_id) bits.push(a.app_id)
  if (a.action) bits.push(`action ${a.action}`)
  if (Array.isArray(a.ids) && a.ids.length) bits.push(`${a.ids.length} id${a.ids.length === 1 ? '' : 's'} (${a.ids.slice(0, 3).join(', ')}${a.ids.length > 3 ? ', ...' : ''})`)
  if (a.company) bits.push(`company ${a.company}`)
  if (a.path) bits.push(a.path)
  if (a.id) bits.push(a.id)
  if (typeof a.text === 'string' && !a.app_id) bits.push(String(a.text).slice(0, 120))
  if (a.read?.headline) bits.push(`read "${String(a.read.headline).slice(0, 100)}"`)
  if (a.until) bits.push(`until ${a.until}`)
  if (a.reason) bits.push(`reason: ${String(a.reason).slice(0, 160)}`)
  return bits.join('; ') || 'see the reply'
}
const outcome = (r) => {
  if (!r || typeof r !== 'object') return ''
  const counts = Object.entries(r).filter(([, v]) => Array.isArray(v)).map(([k, v]) => `${v.length} ${k}`)
  return counts.length ? ` Result: ${counts.join(', ')}.` : ''
}

/** Append the record of one checked write to the day's work log, and the day's index line once. */
// The file a tool wrote, relative to the person folder. The bank's name comes from the manifest: it is the person's,
// never a name in the code (Plan 021).
function fileOfTool(root, tool, result = null) {
  if (tool.startsWith('bank_')) return display(root, paths(root).bank)
  // An operation says which file it wrote (a setup answer writes onboarding.json, a hold writes the timeline), so the
  // record names the file rather than naming the timeline for every operation (Plan 016).
  if (tool === 'op_run' && typeof result?.file === 'string' && result.file.trim()) return result.file
  if (tool === 'paper_save' && typeof result?.ref === 'string' && result.ref.trim()) return result.ref
  return FILE_OF[tool]
}

export function recordWrite(root, { tool, args = {}, result = null, client = 'unknown client', now = new Date() } = {}) {
  if (!SELF_RECORDING.has(tool)) return null
  const day = now.toISOString().slice(0, 10)
  const time = now.toISOString().slice(11, 16)
  const who = [args.by ?? 'agent', args.model, `via ${client}`].filter(Boolean).join(', ')
  const entry = [`### ${day} ${time} UTC, tool write: ${tool} (${who})`, '',
    `Did: ${said(args)}.${outcome(result)}`.replace(/—/g, ','),
    `File: ${fileOfTool(root, tool, result)}`, `Undo: ${UNDO[tool]}`].join('\n') + '\n'
  const dayFile = join(root, 'worklog', `${day}.md`), index = join(root, 'WORKLOG.md')
  mkdirSync(dirname(dayFile), { recursive: true })
  withLock(dayFile, () => {
    const fresh = !existsSync(dayFile)
    appendFileSync(dayFile, `${fresh ? `# Work log, ${day}\n` : ''}\n${entry}`)
  })
  const line = `- ${day}, tool writes: each checked write through an hj tool, recorded by the tool in worklog/${day}.md`
  withLock(index, () => {
    const text = existsSync(index) ? readFileSync(index, 'utf8') : '# Work log\n'
    if (!text.includes(line)) writeFileSync(index, `${text.replace(/\n*$/, '\n')}${line}\n`)
  })
  // Plan 021: one commit per tool write in a person folder, so every change has an undo. The
  // message names the tool and the path, never the person's own words.
  try {
    commitAll(root, tool, [args.app_id, args.path, args.id, args.name, args.event].filter(Boolean).join(' '))
  } catch {
    // a history failure never fails the write
  }
  return { file: display(root, dayFile) }
}
