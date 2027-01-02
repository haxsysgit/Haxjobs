// hj model set / add (Plan 013.5 D; owner, 2026-11-20: "we need less one off scripts please, i want maximum
// reproduction when it comes to haxjobs, so when i use other llms, they can know how it's does"). A change to the
// applicant model, done the way AGENTS.md describes, in one checked step: the source (reused, or written from the
// owner's words), the value, the old value into history, the meta, the revision, the CHANGES.jsonl lines, then the
// build. If the build refuses, every file is put back as it was. The files citing a corrected path are returned, never
// hidden (the 2026-11-20 scripts piped the build into grep and head, which hid both the failure and that list).
//   modelSet(root, { path, value, source [+ sourceName] | sourceId, expect, why, status, usage, usageNote, date, dryRun })
//   modelAdd(root, { id, values, source | sourceId, why, status, usage, date, dryRun })
import { existsSync, readFileSync, writeFileSync, rmSync, mkdirSync, readdirSync, statSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { createHash } from 'node:crypto'
import { CODE_ROOT } from './code.mjs'
import { display, homeFor, paths } from './root.mjs'
import { createdSkillDirs } from './skill-install.mjs'
import { withLock } from './lock.mjs'
import { leaseRefusal } from './modellease.mjs'
import { commitAll } from './git.mjs'
import { TYPE_NAMES, loadObjects, checkObjects, checkChanges, buildModel, formOnlyValues, scanForValues } from '../model/lib/objects.mjs'
import { SCHEMA, SOURCE_SCHEMA } from '../model/schema/types.mjs'
import { checkBank } from '../model/lib/bank.mjs'
import { buildNames, checkNames, mergeAliases, namesPath } from '../model/lib/names.mjs'
import { citedBy } from '../model/lib/cited.mjs'
import { activeRun } from './runcontext.mjs'

const readJson = (f) => JSON.parse(readFileSync(f, 'utf8').replace(/^﻿/, ''))
const today = () => new Date().toISOString().slice(0, 10)
const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '')
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const FIELD_PATH = /^([a-z-]+)\/([a-z0-9-]+)\.([A-Za-z0-9_.]+)$/
const DETAIL_PATH = /^([a-z-]+)\/([a-z0-9-]+)#([a-z0-9-]+)\.([A-Za-z0-9_]+)$/ // achievement/x#key.text: a detail by its key
const OBJ_ID = /^([a-z-]+)\/([a-z0-9-]+)$/
const activeRunId = (root) => { try { return activeRun(root)?.run_id ?? null } catch { return null } }

/** The build, in this campaign's folders: { text, model, problems }. */
function buildHere(root) {
  const p = paths(root)
  const dir = p.modelSources
  const header = readJson(join(dir, 'model.json'))
  const changes = readFileSync(join(dir, 'CHANGES.jsonl'), 'utf8').split('\n').filter((l) => l.trim()).map((l) => JSON.parse(l))
  const list = loadObjects(dir)
  const themes = readJson(join(CODE_ROOT, 'hj', 'model', 'schema', 'themes.json')).themes.map((t) => t.id)
  const problems = header.schema === SOURCE_SCHEMA ? [] : [`model/model.json is ${header.schema ? `"${header.schema}"` : 'from before the schema field'}; it needs "${SOURCE_SCHEMA}" (run hj model migrate)`]
  problems.push(...checkObjects(list, { themes }), ...checkChanges(changes, header.revision))
  if (problems.length) return { problems }
  const model = buildModel({ header, list, changes, themes })
  if (existsSync(p.bank)) for (const x of checkBank(readJson(p.bank), model)) problems.push(`answer bank: ${x}`)
  const values = formOnlyValues(model)
  const skillRoots = []
  const notes = join(p.root, '.agents', 'skills')
  if (existsSync(notes)) skillRoots.push(notes)
  try { for (const s of createdSkillDirs(homeFor(p.root))) skillRoots.push(s.dir) } catch { /* no app-home guides to scan */ }
  for (const rootDir of skillRoots) for (const f of readdir(rootDir)) for (const path of scanForValues(readFileSync(f, 'utf8'), values)) problems.push(`${f} holds the value of ${path}: a skill names the path, never the person's value`)
  return { text: JSON.stringify(model, null, 2) + '\n', model, problems }
}
function readdir(d) { return readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? readdir(f) : /\.(md|json|mjs)$/.test(f) ? [f] : [] }) }

/** Runs `change` (which writes files through `put`), builds, and puts every file back if anything fails. */
function transaction(root, change, { dryRun }) {
  const p = paths(root)
  const touched = new Map() // file -> previous text or null
  const put = (file, text) => {
    if (!touched.has(file)) touched.set(file, existsSync(file) ? readFileSync(file, 'utf8') : null)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  const remove = (file) => {
    if (!touched.has(file)) touched.set(file, existsSync(file) ? readFileSync(file, 'utf8') : null)
    rmSync(file, { force: true })
  }
  const undo = () => { for (const [f, was] of touched) { if (was === null) rmSync(f, { force: true }); else writeFileSync(f, was) } }
  return withLock(join(p.modelSources, 'model.json'), () => {
    // Every way of changing a fact comes through here, so none can write while another writer holds the model.
    const busy = dryRun ? null : leaseRefusal(root)
    if (busy) return { ok: false, busy: true, error: busy }
    let info
    try { info = change(put, remove) } catch (err) { undo(); return { ok: false, error: err.message } }
    // A check that breaks on a badly shaped value must also put every file back: one left behind makes the record unreadable.
    let b
    try { b = buildHere(root) } catch (err) { undo(); return { ok: false, error: `the record could not be read with this in it, so nothing was changed: ${err.message}`, ...info } }
    if (b.problems.length) { undo(); return { ok: false, error: `the build refused, so nothing was changed:\n- ${b.problems.join('\n- ')}`, ...info } }
    // Plan 028: a write keeps the name registry in step and refuses a duplicate canonical name or alias. Nothing is
    // written when the names refuse it, so a model never gains an object with no name or a second object under one name.
    let names = null
    let nameProblems = []
    try {
      const list = loadObjects(p.modelSources)
      names = buildNames(list)
      const before = existsSync(namesPath(p.modelSources)) ? readJson(namesPath(p.modelSources)) : null
      mergeAliases(names, before)
      nameProblems = checkNames(names, list).problems
    } catch (err) { nameProblems = [err.message] }
    if (nameProblems.length) { undo(); return { ok: false, error: `the names refused it, so nothing was changed:\n- ${nameProblems.join('\n- ')}`, ...info } }
    if (dryRun) { undo(); return { ok: true, dry_run: true, revision: b.model.revision, ...info } }
    put(namesPath(p.modelSources), JSON.stringify(names, null, 2) + '\n')
    put(p.model, b.text)
    writeFileSync(join(p.modelSources, '.built.sha256'), createHash('sha256').update(b.text).digest('hex') + '\n')
    return { ok: true, revision: b.model.revision, objects: Object.keys(b.model.objects).length, ...info }
  })
}

/** Reuses a source by id, or writes one from the owner's words (one per day and wording). */
function sourceFor(root, put, { source, sourceId, sourceName, date, page = null, email = false }) {
  const dir = paths(root).modelSources
  if (sourceId) {
    if (!existsSync(join(dir, `${sourceId}.json`))) throw new Error(`hj model: ${sourceId} is not in the model; give the owner's words with --source instead`)
    return { id: sourceId, added: false }
  }
  if (typeof source !== 'string' || !source.trim()) throw new Error('hj model: --source (the owner\'s words, or where the fact came from) or --source-id is required')
  const id = `source/${page ? 'page' : email ? 'email' : 'owner'}-${date}-${sourceName ? slug(sourceName) : slug(source.replace(/^owner[^:]*:\s*/i, '')) || 'note'}`
  const file = join(dir, `${id}.json`)
  if (existsSync(file)) {
    const o = readJson(file)
    if (o.values?.summary === source.trim()) return { id, added: false }
    throw new Error(`hj model: ${id} already exists with other words; pass --source-id ${id} to reuse it, or reword --source`)
  }
  put(file, JSON.stringify({ id, values: { kind: page ? 'agent_check' : email ? 'document' : 'owner_said', date, where: page ?? (email ? 'email' : 'conversation'), summary: source.trim() },
    meta: { default: { source: id, status: page || email ? 'document_reported' : 'user_reported', usage: 'history_only' } }, history: [] }, null, 2) + '\n')
  return { id, added: true }
}

function bump(root, put, date, lines) {
  const dir = paths(root).modelSources
  const header = readJson(join(dir, 'model.json'))
  const revision = header.revision + 1
  put(join(dir, 'model.json'), JSON.stringify({ ...header, revision, as_of: date }, null, 2) + '\n')
  const log = join(dir, 'CHANGES.jsonl')
  const was = readFileSync(log, 'utf8')
  put(log, was.replace(/\n*$/, '\n') + lines.map((l) => JSON.stringify({ revision, date, ...l })).join('\n') + '\n')
  return revision
}

export function modelSet(root, { path, value, source = null, sourceId = null, sourceName = null, expect, why, status = null, usage = null, usageNote = null, date = today(), dryRun = false, page = null, email = false } = {}) {
  const d = DETAIL_PATH.exec(String(path ?? ''))
  const m = d ? [null, d[1], d[2], `details.${d[3]}.${d[4]}`] : FIELD_PATH.exec(String(path ?? ''))
  if (!why) return { ok: false, error: 'hj model set: --why is required (why the value changed)' }
  const metaOnly = value === undefined
  if (metaOnly && !status && !usage && !usageNote) return { ok: false, error: 'hj model set: give a value, or at least one of --status, --usage and --usage-note to correct only the meta' }
  const objMeta = metaOnly && !d ? OBJ_ID.exec(String(path ?? '')) : null
  if (!m && !objMeta) return { ok: false, error: `hj model set: "${path}" is not a field path such as experience/example-co.summary, person/contact.email or achievement/example-project#users.text, or an object id with --usage/--status/--usage-note for its default meta` }
  const [, type, name, fieldPath] = m ?? [null, objMeta[1], objMeta[2], null]
  const detailKey = d ? d[3] : null
  const id = `${type}/${name}`
  const file = join(paths(root).modelSources, type, `${name}.json`)
  if (!existsSync(file)) return { ok: false, error: `hj model set: ${id} is not in the model (hj model add makes a new object)` }
  return transaction(root, (put) => {
    const o = readJson(file)
    if (objMeta) {
      // The object's default meta: every field inherits it unless it has its own. Value stays untouched.
      const beforeMeta = o.meta?.default ?? {}
      const beforeUsage = beforeMeta.usage ?? null
      const src = sourceFor(root, put, { source, sourceId, sourceName, date })
      o.meta = o.meta ?? { default: {} }
      o.meta.default = { ...beforeMeta, source: src.id, ...(status ? { status } : {}), ...(usage ? { usage } : {}), ...(usageNote ? { usage_note: usageNote } : {}) }
      put(file, JSON.stringify(o, null, 2) + '\n')
      const lines = []
      if (src.added) lines.push({ source: src.id, action: 'added', paths: [src.id], why: `The owner's words for ${id}.` })
      const action = usage && usage !== beforeUsage ? 'usage_changed' : 'corrected'
      const details = [
        usage && usage !== beforeUsage ? `default usage ${beforeUsage ?? 'unset'} to ${usage}` : null,
        status ? `default status to ${status}` : null,
        usageNote ? 'default usage note corrected' : null,
      ].filter(Boolean).join('; ')
      lines.push({ source: src.id, action, paths: [id], why: `${why}${details ? `; ${details}` : ''}` })
      const revision = bump(root, put, date, lines)
      return { path: id, default_meta: true, meta_only: true, was: null, now: null, usage: o.meta.default.usage ?? null, usage_was: beforeUsage, status: o.meta.default.status ?? null, usage_note: o.meta.default.usage_note ?? null, source: src.id, source_written: src.added ? src.id : null, revision, cited_by: citedBy(paths(root).root, path) }
    }
    const keys = fieldPath.split('.')
    let parent = o.values
    if (detailKey) {
      parent = (o.values.details ?? []).find((x) => x.key === detailKey)
      if (!parent) throw new Error(`hj model set: ${id} has no detail ${detailKey}`)
      keys.splice(0, 2)
    }
    for (const k of keys.slice(0, -1)) {
      if (!parent || typeof parent[k] !== 'object') throw new Error(`hj model set: ${id} has no ${keys.slice(0, -1).join('.')}`)
      parent = parent[k]
    }
    const last = keys.at(-1)
    const old = parent[last]
    if (expect !== undefined && !same(old, expect)) throw new Error(`hj model set: ${path} is ${JSON.stringify(old)}, not the expected ${JSON.stringify(expect)}; nothing changed`)
    const field = detailKey ? `details.${detailKey}` : keys[0]
    const beforeMeta = o.meta?.[field] ?? {}
    const beforeUsage = beforeMeta.usage ?? o.meta?.default?.usage ?? null
    if (metaOnly) {
      // A classification fix: the value stands, only where and how it may be used changes. No value history entry.
      const src = sourceFor(root, put, { source, sourceId, sourceName, date })
      o.meta = o.meta ?? { default: {} }
      o.meta[field] = { ...beforeMeta, source: src.id, ...(status ? { status } : {}), ...(usage ? { usage } : {}), ...(usageNote ? { usage_note: usageNote } : {}) }
      put(file, JSON.stringify(o, null, 2) + '\n')
      const lines = []
      if (src.added) lines.push({ source: src.id, action: 'added', paths: [src.id], why: `The owner's words for ${path}.` })
      const action = usage && usage !== beforeUsage ? 'usage_changed' : 'corrected'
      const details = [
        usage && usage !== beforeUsage ? `usage ${beforeUsage ?? 'unset'} to ${usage}` : null,
        status ? `status to ${status}` : null,
        usageNote ? 'usage note corrected' : null,
      ].filter(Boolean).join('; ')
      lines.push({ source: src.id, action, paths: [path], why: `${why}${details ? `; ${details}` : ''}` })
      const revision = bump(root, put, date, lines)
      return { path, was: old ?? null, now: old ?? null, meta_only: true, usage: o.meta[field].usage ?? null, usage_was: beforeUsage, status: o.meta[field].status ?? null, usage_note: o.meta[field].usage_note ?? null, source: src.id, source_written: src.added ? src.id : null, revision, cited_by: citedBy(paths(root).root, path) }
    }
    if (same(old, value)) throw new Error(`hj model set: ${path} is already ${JSON.stringify(value)}`)
    const src = sourceFor(root, put, { source, sourceId, sourceName, date, page, email })
    parent[last] = value
    o.meta = o.meta ?? { default: {} }
    const { confirmed_on: _before, ...held } = o.meta[field] ?? {} // a new value is as old as its own source
    o.meta[field] = { ...held, source: src.id, ...(status ? { status } : {}), ...(usage ? { usage } : {}), ...(usageNote ? { usage_note: usageNote } : {}) }
    if (old !== undefined) (o.history ??= []).push({ on: date, field: fieldPath, was: old, now: value, source: src.id, why, ...(activeRunId(root) ? { run: activeRunId(root) } : {}) })
    put(file, JSON.stringify(o, null, 2) + '\n')
    const lines = []
    if (src.added) lines.push({ source: src.id, action: 'added', paths: [src.id], why: `The owner's words for ${path}.` })
    lines.push({ source: src.id, action: old === undefined ? 'added' : 'corrected', paths: [path], why: old === undefined ? why : `${why}; the old value is in history.` })
    bump(root, put, date, lines)
    return { path, was: old ?? null, now: value, source: src.id, source_written: src.added ? src.id : null, cited_by: citedBy(paths(root).root, path) }
  }, { dryRun })
}

/**
 * Records a value change already present in the object's history, without changing the value. A repair for a
 * change made outside the tool: the current value is the guard, the entry carries the date it happened, and the
 * change log gets a corrected line so the revision moves.
 */
export function modelHistory(root, { path, on, was, now, source = null, sourceId = null, sourceName = null, why, date = today(), dryRun = false } = {}) {
  const d = DETAIL_PATH.exec(String(path ?? ''))
  const m = d ? [null, d[1], d[2], `details.${d[3]}.${d[4]}`] : FIELD_PATH.exec(String(path ?? ''))
  if (!m) return { ok: false, error: `hj model history: "${path}" is not a field path such as experience/example-co.summary or person/contact.email` }
  if (!why) return { ok: false, error: 'hj model history: --why is required (why the earlier change happened)' }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(on ?? ''))) return { ok: false, error: 'hj model history: --on is required as YYYY-MM-DD (the day the change happened)' }
  if (was === undefined || now === undefined) return { ok: false, error: 'hj model history: --was and --now are required (the old and current values)' }
  const [, type, name, fieldPath] = m
  const detailKey = d ? d[3] : null
  const id = `${type}/${name}`
  const file = join(paths(root).modelSources, type, `${name}.json`)
  if (!existsSync(file)) return { ok: false, error: `hj model history: ${id} is not in the model` }
  return transaction(root, (put) => {
    const o = readJson(file)
    const keys = fieldPath.split('.')
    let parent = o.values
    if (detailKey) {
      parent = (o.values.details ?? []).find((x) => x.key === detailKey)
      if (!parent) throw new Error(`hj model history: ${id} has no detail ${detailKey}`)
      keys.splice(0, 2)
    }
    for (const k of keys.slice(0, -1)) {
      if (!parent || typeof parent[k] !== 'object') throw new Error(`hj model history: ${id} has no ${keys.slice(0, -1).join('.')}`)
      parent = parent[k]
    }
    const current = parent[keys.at(-1)]
    if (!same(current, now)) throw new Error(`hj model history: ${path} is ${JSON.stringify(current)}, not the expected current value ${JSON.stringify(now)}; nothing changed`)
    const hist = (o.history ??= [])
    if (hist.some((h) => h.field === fieldPath && h.on === on && same(h.was, was) && same(h.now, now))) throw new Error(`hj model history: that history entry is already recorded for ${path}`)
    const src = sourceFor(root, put, { source, sourceId, sourceName, date })
    hist.push({ on, field: fieldPath, was, now, source: src.id, why, ...(activeRunId(root) ? { run: activeRunId(root) } : {}) })
    put(file, JSON.stringify(o, null, 2) + '\n')
    const lines = []
    if (src.added) lines.push({ source: src.id, action: 'added', paths: [src.id], why: `The owner's words for ${path}.` })
    lines.push({ source: src.id, action: 'corrected', paths: [path], why: `${why}; history recorded for the change already in the model (value unchanged by this repair)` })
    const revision = bump(root, put, date, lines)
    return { path, on, was, now, history_entry: true, source: src.id, source_written: src.added ? src.id : null, revision }
  }, { dryRun })
}

export function modelAdd(root, { id, values, source = null, sourceId = null, sourceName = null, why, status = null, usage = 'usable', date = today(), dryRun = false, email = false } = {}) {
  const m = OBJ_ID.exec(String(id ?? ''))
  if (!m) throw new Error(`hj model add: "${id}" is not an object id such as gap/forklift-licence`)
  // The build reads only the kinds it knows, so a fact saved under another would vanish without a word.
  if (!TYPE_NAMES.includes(m[1])) throw new Error(`hj model add: there is no kind "${m[1]}"; the record holds ${TYPE_NAMES.join(', ')} (a certificate or licence goes under education)`)
  if (!why) throw new Error('hj model add: --why is required')
  if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('hj model add: values must be a JSON object')
  const file = join(paths(root).modelSources, m[1], `${m[2]}.json`)
  if (existsSync(file)) throw new Error(`hj model add: ${id} is already in the model; hj model set changes a field of it`)
  return transaction(root, (put) => {
    // A source object is its own source: it says where a fact came from, so it cannot come from another source.
    const selfSource = m[1] === 'source' && !source && !sourceId
    const src = selfSource ? { id, added: true } : sourceFor(root, put, { source, sourceId, sourceName, date, email })
    put(file, JSON.stringify({ id, values, meta: { default: { source: src.id, status: status ?? (email ? 'document_reported' : 'user_reported'), usage, ...(activeRunId(root) ? { run: activeRunId(root) } : {}) } }, history: [] }, null, 2) + '\n')
    const lines = []
    if (src.added && !selfSource) lines.push({ source: src.id, action: 'added', paths: [src.id], why: `The owner's words for ${id}.` })
    lines.push({ source: src.id, action: 'added', paths: [id], why })
    bump(root, put, date, lines)
    return { id, source: src.id, source_written: src.added ? src.id : null }
  }, { dryRun })
}


// ---- Plan 028 slice 2: rename and merge, atomically ----
//
// A rename or a merge changes an object id, and every reference to it in the same transaction: the objects' path
// fields and meta, the citations in role files, the CVs, profiles and the answer bank, the rename map and the change
// log. A reference that cannot be rewritten fails the transaction and every byte goes back. `hj model check` then
// verifies the names and the build.

const TEXT_FILE = /\.(md|json|html|txt|ya?ml)$/i
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const tokenRe = (id) => new RegExp(`(?<![A-Za-z0-9_-])${escapeRe(id)}(?![A-Za-z0-9_-])`, 'g')

function replaceToken(text, from, to) {
  if (typeof text !== 'string' || !text.includes(from)) return text
  return text.replace(tokenRe(from), to)
}

function replaceDeep(value, from, to) {
  if (typeof value === 'string') return replaceToken(value, from, to)
  if (Array.isArray(value)) return value.map((x) => replaceDeep(x, from, to))
  if (value && typeof value === 'object') {
    const out = {}
    for (const [k, v] of Object.entries(value)) out[k] = k === 'id' ? v : replaceDeep(v, from, to)
    return out
  }
  return value
}

function rewriteModelObjects(modelSources, from, to, put) {
  let changed = 0
  for (const { file, obj, error } of loadObjects(modelSources)) {
    if (error || !obj) continue
    const before = JSON.stringify(obj)
    const next = {
      ...obj,
      values: replaceDeep(obj.values, from, to),
      meta: replaceDeep(obj.meta, from, to),
      history: replaceDeep(obj.history ?? [], from, to),
    }
    if (JSON.stringify(next) !== before) {
      put(join(modelSources, file), JSON.stringify(next, null, 2) + '\n')
      changed++
    }
  }
  return changed
}

const textFile = (f) => Boolean(f) && existsSync(f) && statSync(f).isFile() && TEXT_FILE.test(f)
function walkText(dir, out) {
  if (!existsSync(dir)) return
  for (const name of readdirSync(dir)) {
    if (name === 'secrets' || name === 'mail' || name === 'documents') continue
    const f = join(dir, name)
    if (statSync(f).isDirectory()) walkText(f, out)
    else if (textFile(f)) out.add(f)
  }
}

/** The files that may cite a model path: roles, CVs, profiles, the bank, the targeting and the surfaces. */
export function citationFiles(root) {
  const p = paths(root)
  const out = new Set()
  for (const f of [p.bank, p.profiles, p.targeting, p.personRules, p.decisions, p.policy,
    join(p.root, 'campaign', 'owner-actions.md'), join(p.root, 'campaign', 'companies.md')]) if (textFile(f)) out.add(f)
  for (const d of [p.applications, p.cvDir, join(p.root, 'campaign', 'surfaces'), join(p.root, 'campaign', 'network'),
    join(p.root, 'campaign', 'events'), join(p.root, 'campaign', 'outreach')]) walkText(d, out)
  return [...out].sort()
}

function rewriteCitations(root, from, to, put) {
  const changed = []
  for (const f of citationFiles(root)) {
    const text = readFileSync(f, 'utf8')
    const next = replaceToken(text, from, to)
    if (next !== text) { put(f, next); changed.push(display(root, f)) }
  }
  // A reference the rewrite could not read or convert must fail the whole transaction, never leave a dangling one.
  for (const f of citationFiles(root)) {
    if (tokenRe(from).test(readFileSync(f, 'utf8'))) throw new Error(`hj model: ${display(root, f)} still holds ${from} after the rewrite; nothing was changed`)
  }
  return changed
}

function addRename(modelSources, from, to, put) {
  const file = join(modelSources, 'renames.json')
  const before = existsSync(file) ? readJson(file) : { note: 'Old id to new id, kept for good: old work logs and the timeline still say the old ids.' }
  const objects = { ...(before.objects ?? {}), [from]: to }
  put(file, JSON.stringify({ ...before, objects }, null, 2) + '\n')
}

function mergeValues(into, from) {
  const a = JSON.parse(JSON.stringify(into.values ?? {}))
  const b = from.values ?? {}
  const aliases = new Set(Array.isArray(a.aliases) ? a.aliases : [])
  for (const [field, val] of Object.entries(b)) {
    if (val === null || val === undefined) continue
    if (a[field] === undefined || a[field] === null) { a[field] = JSON.parse(JSON.stringify(val)); continue }
    if (JSON.stringify(a[field]) === JSON.stringify(val)) continue
    if (['aliases', 'themes', 'related', 'seen_in'].includes(field) && Array.isArray(a[field]) && Array.isArray(val)) {
      a[field] = [...new Set([...a[field], ...val])]
      continue
    }
    if (field === 'details' && Array.isArray(a.details) && Array.isArray(val)) {
      const byKey = new Map(a.details.map((d) => [d?.key, d]))
      for (const d of val) {
        if (!d || typeof d.key !== 'string') throw new Error(`hj model merge: ${from.id} has a detail with no key`)
        if (!byKey.has(d.key)) { a.details.push(JSON.parse(JSON.stringify(d))); byKey.set(d.key, d) }
        else if (JSON.stringify(byKey.get(d.key)) !== JSON.stringify(d)) throw new Error(`hj model merge: ${from.id} and ${into.id} disagree on detail #${d.key}; fix it with hj model set first`)
      }
      continue
    }
    if ((field === 'name' || field === 'title') && typeof val === 'string') { aliases.add(val); continue }
    throw new Error(`hj model merge: ${from.id} and ${into.id} disagree on ${field}; set the right value with hj model set first, then merge`)
  }
  const mergedAliases = [...new Set([...(Array.isArray(a.aliases) ? a.aliases : []), ...aliases])].sort()
  if (mergedAliases.length) a.aliases = mergedAliases
  return a
}

/** Renames one object id and every reference to it, or changes nothing. */
export function modelRename(root, { from, to, why, date = today(), dryRun = false } = {}) {
  const a = OBJ_ID.exec(String(from ?? ''))
  const b = OBJ_ID.exec(String(to ?? ''))
  if (!a || !b) throw new Error('hj model rename: from and to must be object ids such as skill/py and skill/python')
  if (a[1] !== b[1]) throw new Error(`hj model rename: a rename keeps the type, so ${from} can only become ${a[1]}/<slug>`)
  if (from === to) throw new Error(`hj model rename: ${from} is already its own name`)
  if (!why) throw new Error('hj model rename: --why is required')
  const p = paths(root)
  const oldFile = join(p.modelSources, a[1], `${a[2]}.json`)
  const newFile = join(p.modelSources, b[1], `${b[2]}.json`)
  if (!existsSync(oldFile)) throw new Error(`hj model rename: ${from} is not in the model`)
  if (existsSync(newFile)) throw new Error(`hj model rename: ${to} is already in the model; use hj model merge to combine them`)
  return transaction(root, (put, remove) => {
    const obj = readJson(oldFile)
    obj.id = to
    remove(oldFile)
    put(newFile, JSON.stringify(obj, null, 2) + '\n')
    const objects = rewriteModelObjects(p.modelSources, from, to, put)
    const files = rewriteCitations(root, from, to, put)
    addRename(p.modelSources, from, to, put)
    const revision = bump(root, put, date, [{ action: 'renamed', paths: [from, to], why }])
    return { from, to, citations: files, objects_changed: objects, change_revision: revision }
  }, { dryRun })
}

/** Merges one object into another of the same type and rewrites every reference, or changes nothing. */
export function modelMerge(root, { from, into, why, date = today(), dryRun = false } = {}) {
  const a = OBJ_ID.exec(String(from ?? ''))
  const b = OBJ_ID.exec(String(into ?? ''))
  if (!a || !b) throw new Error('hj model merge: from and into must be object ids such as skill/py3 and skill/python')
  if (a[1] !== b[1]) throw new Error(`hj model merge: ${from} and ${into} are different types; merge keeps the type`)
  if (from === into) throw new Error('hj model merge: from and into are the same object')
  if (!why) throw new Error('hj model merge: --why is required')
  const p = paths(root)
  const fromFile = join(p.modelSources, a[1], `${a[2]}.json`)
  const intoFile = join(p.modelSources, b[1], `${b[2]}.json`)
  if (!existsSync(fromFile)) throw new Error(`hj model merge: ${from} is not in the model`)
  if (!existsSync(intoFile)) throw new Error(`hj model merge: ${into} is not in the model`)
  const fromObj = readJson(fromFile)
  const intoObj = readJson(intoFile)
  const values = mergeValues(intoObj, fromObj)
  return transaction(root, (put, remove) => {
    const next = { ...intoObj, values, history: [...(intoObj.history ?? []), ...(fromObj.history ?? [])] }
    put(intoFile, JSON.stringify(next, null, 2) + '\n')
    remove(fromFile)
    const objects = rewriteModelObjects(p.modelSources, from, into, put)
    const files = rewriteCitations(root, from, into, put)
    addRename(p.modelSources, from, into, put)
    const revision = bump(root, put, date, [{ action: 'merged', paths: [from, into], why }])
    return { from, into, citations: files, objects_changed: objects, change_revision: revision }
  }, { dryRun })
}


/**
 * Migrates a person's model source to the current schema (Plan 028 slice 3). A model without the declared source
 * schema is brought to `hax.model.sources/3`, the revision is raised and the change logged, and the built file and the
 * name registry are written by the same transaction. A model already at the current schema is a no-op unless its
 * built file or registry is out of date. `check` writes nothing and says whether a migration is needed.
 */
export function modelMigrate(root, { check = false, dryRun = false, date = today() } = {}) {
  const p = paths(root)
  const headerFile = join(p.modelSources, 'model.json')
  if (!existsSync(headerFile)) throw new Error('hj model migrate: the model has no model.json')
  const header = readJson(headerFile)
  const built = existsSync(p.model) ? readJson(p.model) : null
  const namesOk = existsSync(namesPath(p.modelSources))
  const needs = header.schema !== SOURCE_SCHEMA || built?.schema !== SCHEMA || !namesOk
  if (check) return { ok: !needs, check: true, needs_migration: needs, from: header.schema ?? null, to: SOURCE_SCHEMA, built: built?.schema ?? null, revision: header.revision }
  if (header.schema === SOURCE_SCHEMA) {
    if (!needs) return { ok: true, migrated: false, revision: header.revision, from_schema: header.schema, to_schema: SCHEMA }
    const r = transaction(root, () => ({}), { dryRun })
    if (r.ok && !dryRun) commitAll(root, 'model migrate', `rebuild schema ${SCHEMA}`)
    return { ...r, migrated: false, from_schema: header.schema, to_schema: SCHEMA }
  }
  if (header.schema !== undefined && header.schema !== 'hax.model.sources/2') {
    throw new Error(`hj model migrate: ${header.schema} is not a schema this code can migrate`)
  }
  const r = transaction(root, (put) => {
    const before = readJson(headerFile)
    put(headerFile, JSON.stringify({ ...before, schema: SOURCE_SCHEMA }, null, 2) + '\n')
    const revision = bump(root, put, date, [{
      action: 'schema_changed',
      paths: ['model', 'model/names.json'],
      why: 'the model management schema /3: a declared source schema, the name registry and a deterministic build',
    }])
    return { migrated: true, from_schema: before.schema ?? null, revision }
  }, { dryRun })
  if (r.ok && !dryRun) commitAll(root, 'model migrate', `schema ${SOURCE_SCHEMA}`)
  return { ...r, from_schema: r.from_schema ?? null, to_schema: SCHEMA }
}

/** The person, or their own page, says a fact is still true. The value stands; only the day it was last confirmed moves. */
export function modelConfirm(root, { path, words, date = today(), dryRun = false } = {}) {
  const m = FIELD_PATH.exec(String(path ?? ''))
  if (!m) return { ok: false, error: `hj model confirm: "${path}" is not a field path such as person/availability.notice` }
  if (typeof words !== 'string' || !words.trim()) return { ok: false, error: 'hj model confirm: give what they said, or the page that shows it' }
  const id = `${m[1]}/${m[2]}`, field = m[3].split('.')[0]
  const file = join(paths(root).modelSources, m[1], `${m[2]}.json`)
  if (!existsSync(file)) return { ok: false, error: `hj model confirm: ${id} is not in the model` }
  return transaction(root, (put) => {
    const o = readJson(file)
    if (o.values?.[field] === undefined || o.values[field] === null) throw new Error(`hj model confirm: ${path} holds nothing to confirm`)
    o.meta[field] = { ...(o.meta[field] ?? {}), confirmed_on: date, ...(activeRunId(root) ? { run: activeRunId(root) } : {}) }
    put(file, JSON.stringify(o, null, 2) + '\n')
    const source = o.meta[field].source ?? o.meta.default.source
    const revision = bump(root, put, date, [{ source, action: 'confirmed', paths: [path], why: words.trim() }])
    return { path, value: o.values[field], confirmed_on: date, revision }
  }, { dryRun })
}
