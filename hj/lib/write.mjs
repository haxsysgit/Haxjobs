// Plan 012.6 slice 3: the writes agents used to script by hand. Each one reads the file, changes it, runs the checker
// that file already has, and writes only when the checker finds nothing new to object to. All under the file lock,
// because Hax and Claude Code write these files at the same time.
//   siteSet(root, opts)   one employer (employers.json, by name) or one platform (registry.json, by platform)
//   bankAdd(root, opts)   a new answer-bank entry, or new wordings for an existing one
//   bankSet(root, opts)   an existing entry changed on the owner's word: its answer, autonomy, or a wording removed
//   logEntry(root, opts)  a work-log entry, its WORKLOG.md index line, and an optional replication line
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, appendFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { withLock } from './lock.mjs'
import { paths, display } from './root.mjs'
import { loadModel } from './model.mjs'
import { checkRegistry, checkEmployers } from '../../campaign/bin/lib/sources.mjs'
import { checkBank, QUESTION_ID, AUTONOMY } from '../../model/lib/bank.mjs'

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
export function siteSet(root, { name, platform, sets = [], add = null, dryRun = false } = {}) {
  if (!name === !platform) throw new Error('site set: name an employer, or give --platform for a registry entry, not both')
  const dir = paths(root).sites ?? join(root, 'campaign', 'sites')
  const regFile = join(dir, 'registry.json'), empFile = join(dir, 'employers.json')
  const file = platform ? regFile : empFile
  const run = () => {
    const registry = readJson(regFile), employers = readJson(empFile)
    const skillsDir = join(root, '.agents', 'skills')
    const skills = existsSync(skillsDir) ? readdirSync(skillsDir) : []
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
    return { file: display(root, file), entry: entry.name ?? entry.platform, added: !!add, changed, dry_run: dryRun }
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
  const dayFile = join(root, 'worklog', `${day}.md`), index = join(root, 'WORKLOG.md'), repl = join(root, 'lab', 'REPLICATION.md')
  const touched = [dayFile, index, ...(replication ? [repl] : [])]
  if (replication && !existsSync(repl)) throw new Error(`log: ${display(root, repl)} does not exist, so the replication line has nowhere to go`)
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
