// Plan 010 B4: read, check and join the applicant model's objects (design.md). Every reader of the person's facts
// goes through here: build.mjs to write the built file, lint to check a citation, hj to answer a form question.
//
//   loadObjects(dir)            the objects under model/<type>/*.json, with the file each came from
//   checkObjects(list, opts)    every problem with their shape, ids, references, meta and history (empty when sound)
//   buildModel(parts)           the built model: header, themes, objects keyed by id with reverse links, changes
//   resolve(model, path)        one object, field or detail, with its effective meta
//   mayGoOut(meta)              why a value may not go out at all, or null
//   backedSkills(model, path)   the skill ids a citation supports
//   allowedNumbers(model)       every number a usable value states
//   find(model, {theme, skill}) the details that match
//   formOnlyValues(model)       the person's form-only values, to keep them out of skills and the bank
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import {
  APP_ID, CHANGE_ACTIONS, DATE, DETAIL_KEYS, GAP_KINDS, ID, META_KEYS, OUT_STATUS, PATH, SCHEMA, SKILL_KINDS, SLUG,
  SOURCE_KINDS, STATUS, TYPES, TYPE_NAMES, USAGE, USED_BY, fieldsOf, formFieldsOf, PRIVATE,
} from '../schema/types.mjs'

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const YEAR = /^(19|20)\d{2}$/

/** Free-standing numbers in a text, years left out (the same rule as lint). */
export function numbersOf(text) {
  return [...String(text).matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)].map((m) => m[0]).filter((n) => !YEAR.test(n))
}

export function loadObjects(dir) {
  const list = []
  for (const type of TYPE_NAMES) {
    const d = join(dir, type)
    if (!existsSync(d)) continue
    for (const f of readdirSync(d).filter((n) => n.endsWith('.json')).sort()) {
      const file = `${type}/${f}`
      try {
        list.push({ file, obj: JSON.parse(readFileSync(join(d, f), 'utf8').replace(/^﻿/, '')) })
      } catch (e) {
        list.push({ file, obj: null, error: `${file} is not valid JSON: ${e.message}` })
      }
    }
  }
  return list
}

/** Effective meta of a field (or `details.<key>`, or null for the whole object). */
export function metaOf(obj, field = null) {
  const m = obj?.meta ?? {}
  const base = { ...(m.default ?? {}) }
  if (field && !field.startsWith('details.') && formFieldsOf(obj.id).includes(field)) base.usage = 'form_only'
  return field ? { ...base, ...(m[field] ?? {}) } : base
}

function checkKind(kind, v, at, p, ids) {
  if (v === null) return
  if (typeof kind === 'object') {
    if (!isObj(v)) return p.push(`${at} must be an object with ${kind.keys.join(', ')}`)
    for (const k of Object.keys(v)) if (!kind.keys.includes(k)) p.push(`${at} has "${k}"; it may have ${kind.keys.join(', ')}`)
    return
  }
  const bad = {
    text: () => typeof v !== 'string' || !v.trim(),
    number: () => typeof v !== 'number',
    bool: () => typeof v !== 'boolean',
    date: () => typeof v !== 'string' || !(DATE.test(v) || v === 'present'),
    list: () => !Array.isArray(v) || v.some((x) => typeof x !== 'string'),
    path: () => typeof v !== 'string' || !ID.test(v),
    // A path that may point at something missing (a gap's about): the shape must hold, not the target.
    modelpath: () => typeof v !== 'string' || !PATH.test(v),
    paths: () => !Array.isArray(v) || v.some((x) => typeof x !== 'string' || !ID.test(x)),
    any: () => false,
    details: () => !Array.isArray(v),
  }[kind]
  if (bad?.()) p.push(`${at} must be ${kind === 'date' ? 'a date (YYYY, YYYY-MM or YYYY-MM-DD, or "present")' : kind === 'path' ? 'a model id' : kind === 'modelpath' ? 'a model path (object, .field or #detail)' : kind}`)
  if (kind === 'path' && typeof v === 'string' && ID.test(v) && !ids.has(v)) p.push(`${at} names ${v}, which is not in the model`)
  if (kind === 'paths' && Array.isArray(v)) for (const x of v) if (ID.test(x) && !ids.has(x)) p.push(`${at} names ${x}, which is not in the model`)
}

/**
 * Checks every object. opts.themes is the theme id list. Returns problems, each naming the object and what to fix.
 * A path inside the model (basis, of, skills) must name an object that exists; a detail path must name a detail.
 */
export function checkObjects(list, { themes = [] } = {}) {
  const p = []
  const byId = new Map()
  for (const { file, obj, error } of list) {
    if (error) { p.push(error); continue }
    if (!isObj(obj) || typeof obj.id !== 'string') { p.push(`${file} has no id`); continue }
    if (!ID.test(obj.id)) { p.push(`${file}: id "${obj.id}" does not fit <type>/<slug> (types: ${TYPE_NAMES.join(', ')}; slug in lower case, words joined by hyphens)`); continue }
    if (file !== `${obj.id}.json`) p.push(`${file}: the id ${obj.id} must live in ${obj.id}.json`)
    if (byId.has(obj.id)) p.push(`${obj.id} appears twice`)
    byId.set(obj.id, obj)
  }
  const ids = new Set(byId.keys())
  const theme = new Set(themes)
  const detailKeys = new Map()
  for (const [id, o] of byId) if (id.startsWith('achievement/')) detailKeys.set(id, new Set((Array.isArray(o.values?.details) ? o.values.details : []).map((d) => d?.key)))
  const pathExists = (path) => {
    const m = PATH.exec(path)
    if (!m) return false
    const id = `${m[1]}/${m[2]}`
    if (!ids.has(id)) return false
    if (m[3]) return detailKeys.get(id)?.has(m[3]) ?? false
    if (m[4]) return Object.hasOwn(byId.get(id).values ?? {}, m[4].split('.')[0])
    return true
  }
  const sourceOk = (id, s) => typeof s === 'string' && s.startsWith('source/') && (ids.has(s) || s === id)

  for (const [id, o] of byId) {
    const [type, slug] = id.split('/')
    for (const k of Object.keys(o)) if (!['id', 'values', 'meta', 'history'].includes(k)) p.push(`${id} has "${k}"; an object has only id, values, meta and history`)
    const fields = fieldsOf(id)
    if (!fields) { p.push(`${id}: ${type}/ has fixed objects only: ${TYPES[type].fixed.join(', ')}`); continue }
    const values = o.values
    if (!isObj(values)) { p.push(`${id} has no values`); continue }
    for (const [f, v] of Object.entries(values)) {
      if (!Object.hasOwn(fields, f)) { p.push(`${id} has field "${f}", which ${type} does not have (fields: ${Object.keys(fields).join(', ')}); a new field is a schema change`); continue }
      checkKind(fields[f], v, `${id}.${f}`, p, ids)
    }

    // meta: a default that covers every value; overrides per field or per detail.
    const meta = o.meta
    if (!isObj(meta) || !isObj(meta.default)) { p.push(`${id} has no meta.default (source, status, usage)`); continue }
    for (const k of ['source', 'status', 'usage']) if (!meta.default[k]) p.push(`${id} meta.default has no ${k}`)
    for (const [k, m] of Object.entries(meta)) {
      const at = `${id} meta.${k}`
      if (k !== 'default') {
        if (k.startsWith('details.')) {
          if (!detailKeys.get(id)?.has(k.slice(8))) p.push(`${at} names a detail ${id} does not have`)
        } else if (!Object.hasOwn(fields, k)) p.push(`${at} names a field ${type} does not have`)
      }
      if (!isObj(m)) { p.push(`${at} must be an object`); continue }
      for (const mk of Object.keys(m)) if (!META_KEYS.includes(mk)) p.push(`${at} has "${mk}"; meta may have ${META_KEYS.join(', ')}`)
      if (m.status && !STATUS.includes(m.status)) p.push(`${at}.status is "${m.status}"; it must be one of ${STATUS.join(', ')}`)
      if (m.usage && !USAGE.includes(m.usage)) p.push(`${at}.usage is "${m.usage}"; it must be one of ${USAGE.join(', ')}`)
      if (m.source !== undefined && !sourceOk(id, m.source)) p.push(`${at}.source ${m.source} is not a source in the model`)
      if (m.basis !== undefined) {
        if (!Array.isArray(m.basis) || !m.basis.length) p.push(`${at}.basis must list the paths it rests on`)
        else for (const b of m.basis) if (!pathExists(b)) p.push(`${at}.basis names ${b}, which is not in the model`)
      }
    }
    const effective = (f) => metaOf(o, f)
    for (const [f, v] of Object.entries(values)) {
      const m = effective(f)
      if (m.status === 'derived' && !m.basis?.length) p.push(`${id}.${f} is derived, so its meta needs basis`)
      if (v === null && m.status !== 'unknown') p.push(`${id}.${f} is null, so its meta must say status "unknown"`)
      if (v !== null && m.status === 'unknown') p.push(`${id}.${f} has a value but its meta says status "unknown"`)
    }

    for (const [i, h] of (Array.isArray(o.history) ? o.history : []).entries()) {
      const at = `${id} history[${i}]`
      if (!isObj(h)) { p.push(`${at} must be an object`); continue }
      for (const k of Object.keys(h)) if (!['on', 'field', 'was', 'now', 'source', 'why', 'run'].includes(k)) p.push(`${at} has "${k}"; history has on, field, was, now, source, why, run`)
      if (h.run !== undefined && !/^srun-[a-z0-9-]{8,}$/.test(String(h.run))) p.push(`${at}.run must be a strategy run id`)
      if (!DATE.test(h.on ?? '')) p.push(`${at}.on must be a date`)
      if (!h.why) p.push(`${at} needs why`)
      if (!h.field || !(Object.hasOwn(fields, h.field) || (h.field.startsWith('details.')))) p.push(`${at}.field "${h.field}" is not a field of ${type}`)
      if (h.source !== undefined && !sourceOk(id, h.source)) p.push(`${at}.source ${h.source} is not a source in the model`)
    }
    if (o.history !== undefined && !Array.isArray(o.history)) p.push(`${id} history must be a list`)

    // Per type.
    if (type === 'achievement') {
      const of = values.of
      if (typeof of !== 'string' || !/^(experience|project)\//.test(of)) p.push(`${id}.of must be an experience/ or project/ id`)
      else if (!slug.startsWith(`${of.split('/')[1]}-`)) p.push(`${id}: an achievement's slug starts with what it belongs to (${of.split('/')[1]}-...)`)
      const seen = new Set()
      for (const [i, d] of (Array.isArray(values.details) ? values.details : []).entries()) {
        const at = `${id} details[${i}]`
        if (!isObj(d)) { p.push(`${at} must be an object`); continue }
        for (const k of Object.keys(d)) if (!DETAIL_KEYS.includes(k)) p.push(`${at} has "${k}"; a detail has ${DETAIL_KEYS.join(', ')}`)
        if (typeof d.key !== 'string' || !SLUG.test(d.key)) p.push(`${at}.key must be lower case words joined by hyphens`)
        else if (seen.has(d.key)) p.push(`${id}#${d.key} appears twice`)
        seen.add(d.key)
        const dat = `${id}#${d.key}`
        if (typeof d.text !== 'string' || !d.text.trim()) p.push(`${dat} has no text`)
        if (!Array.isArray(d.skills)) p.push(`${dat}.skills must be a list (empty if none)`)
        else for (const s of d.skills) if (!s.startsWith('skill/') || !ids.has(s)) p.push(`${dat} names ${s}, which is not a skill in the model`)
        if (!Array.isArray(d.themes) || !d.themes.length) p.push(`${dat} needs at least one theme`)
        else for (const t of d.themes) if (!theme.has(t)) p.push(`${dat} has theme "${t}", which is not in model/schema/themes.json`)
        const nums = (d.numbers ?? []).map(String)
        for (const n of numbersOf(d.text ?? '')) if (!nums.includes(n)) p.push(`${dat} states ${n} in its text, so numbers must list it`)
        if (d.used_by !== undefined && d.used_by !== null && !USED_BY.includes(d.used_by)) p.push(`${dat}.used_by is "${d.used_by}"; it must be one of ${USED_BY.join(', ')}`)
        if (d.in_production !== undefined && typeof d.in_production !== 'boolean') p.push(`${dat}.in_production must be true or false`)
        if (d.measured !== undefined && d.measured !== null && typeof d.measured !== 'string') p.push(`${dat}.measured must be text (the metric, baseline and result) or null`)
      }
    }
    if (type === 'skill') {
      if (!values.name) p.push(`${id} has no name`)
      if (!SKILL_KINDS.includes(values.kind)) p.push(`${id}.kind is "${values.kind}"; it must be one of ${SKILL_KINDS.join(', ')}`)
      for (const t of values.themes ?? []) if (!theme.has(t)) p.push(`${id} has theme "${t}", which is not in model/schema/themes.json`)
    }
    if (type === 'gap') {
      if (!GAP_KINDS.includes(values.kind)) p.push(`${id}.kind is "${values.kind}"; it must be one of ${GAP_KINDS.join(', ')}`)
      for (const t of values.themes ?? []) if (!theme.has(t)) p.push(`${id} has theme "${t}", which is not in model/schema/themes.json`)
      for (const a of values.seen_in ?? []) if (!APP_ID.test(a)) p.push(`${id}.seen_in has "${a}", which is not an app id`)
    }
    if (type === 'source' && !SOURCE_KINDS.includes(values.kind)) p.push(`${id}.kind is "${values.kind}"; it must be one of ${SOURCE_KINDS.join(', ')}`)
    if (type === 'view' && !values.words) p.push(`${id} has no words`)
  }
  return p
}

export function checkChanges(changes, revision) {
  const p = []
  let last = 0
  for (const [i, c] of changes.entries()) {
    const at = `CHANGES.jsonl line ${i + 1}`
    if (!Number.isInteger(c.revision) || c.revision < last) p.push(`${at}: revision must be a whole number, never lower than the line before`)
    last = c.revision ?? last
    if (!CHANGE_ACTIONS.includes(c.action)) p.push(`${at}: action "${c.action}" must be one of ${CHANGE_ACTIONS.join(', ')}`)
    if (!DATE.test(c.date ?? '')) p.push(`${at}: needs a date`)
    if (!c.why) p.push(`${at}: needs why`)
  }
  if (changes.length && last !== revision) p.push(`model.json says revision ${revision} but the last CHANGES.jsonl line is revision ${last}`)
  return p
}

const ORDER = Object.fromEntries(TYPE_NAMES.map((t, i) => [t, i]))
const byOrder = (a, b) => (ORDER[a.split('/')[0]] - ORDER[b.split('/')[0]]) || (a < b ? -1 : a > b ? 1 : 0)

/** Joins the objects into the built model, adding the reverse links. */
export function buildModel({ header, list, changes = [], themes = [] }) {
  const objects = {}
  for (const id of list.map((x) => x.obj.id).sort(byOrder)) {
    const { obj } = list.find((x) => x.obj.id === id)
    objects[id] = { id, values: obj.values, meta: obj.meta, history: obj.history ?? [] }
  }
  const add = (id, key, v) => { if (objects[id]) { const l = ((objects[id].linked ??= {})[key] ??= []); if (!l.includes(v)) l.push(v) } }
  for (const [id, o] of Object.entries(objects)) {
    if (!id.startsWith('achievement/')) continue
    const of = o.values.of
    add(of, 'achievements', id)
    for (const d of o.values.details ?? []) {
      for (const s of d.skills ?? []) {
        add(s, 'evidenced_by', `${id}#${d.key}`)
        add(id, 'skills', s)
        add(of, 'skills', s)
      }
    }
  }
  return {
    ...header,
    schema: SCHEMA,
    themes,
    objects,
    changes,
  }
}

/** One object, field or detail of the built model, with the meta that governs it. */
export function resolve(model, path) {
  const m = PATH.exec(String(path))
  if (!m) return { ok: false, error: `"${path}" is not a model path (<type>/<slug>, .field or #detail)` }
  const id = `${m[1]}/${m[2]}`
  const o = model.objects?.[id]
  if (!o) return { ok: false, error: `${id} is not in the model` }
  if (m[3]) {
    const d = (o.values.details ?? []).find((x) => x.key === m[3])
    if (!d) return { ok: false, error: `${id} has no detail #${m[3]}` }
    return { ok: true, kind: 'detail', id, path, value: d, meta: metaOf(o, `details.${m[3]}`), object: o }
  }
  if (m[4]) {
    const [field, ...rest] = m[4].split('.')
    let v = field in (o.values ?? {}) ? o.values[field] : field in (o.linked ?? {}) ? o.linked[field] : undefined
    if (v === undefined) return { ok: false, error: `${id} has no field ${field}` }
    for (const k of rest) {
      if (!isObj(v) || !(k in v)) return { ok: false, error: `${id}.${field} has no ${k}` }
      v = v[k]
    }
    return { ok: true, kind: 'field', id, path, field, value: v, meta: metaOf(o, field), object: o }
  }
  return { ok: true, kind: 'object', id, path, value: o.values, meta: metaOf(o), object: o }
}

/** Why a value may not go out at all, or null. Usage then says where it may go. */
export function mayGoOut(meta) {
  if (!OUT_STATUS.includes(meta.status)) return `is ${meta.status}`
  if (meta.usage === 'history_only') return 'is history_only'
  return null
}

/** The skill ids a citation supports: a detail's skills, an achievement's, an experience's or project's, or the skill itself. */
export function backedSkills(model, path) {
  const r = resolve(model, path)
  if (!r.ok) return []
  if (r.kind === 'detail') return r.value.skills ?? []
  if (r.id.startsWith('skill/')) return [r.id]
  if (r.kind === 'object') return r.object.linked?.skills ?? []
  // A field whose value names a skill ("... using FRAME and MCP") backs the skills it names.
  const text = JSON.stringify(r.value ?? '')
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return Object.values(model.objects).filter((o) => o.id.startsWith('skill/') && [o.values.name, ...(o.values.aliases ?? [])]
    .some((n) => new RegExp(`(?<![\\w.+#-])${esc(n)}(?![\\w+#])`).test(text))).map((o) => o.id)
}

/** Every number a value that may go out in prose states (sources and gaps left out; form-only values only with formOnly). */
export function allowedNumbers(model, { formOnly = false } = {}) {
  const out = new Set()
  const take = (v) => { for (const n of numbersOf(JSON.stringify(v))) out.add(n) }
  for (const o of Object.values(model.objects ?? {})) {
    if (/^(source|gap)\//.test(o.id)) continue
    for (const [f, v] of Object.entries(o.values ?? {})) {
      if (f === 'details') {
        for (const d of v ?? []) {
          const m = metaOf(o, `details.${d.key}`)
          if (!mayGoOut(m) && (formOnly || m.usage !== 'form_only')) { take(d.text); for (const n of d.numbers ?? []) out.add(String(n)); take(d.measured ?? '') }
        }
        continue
      }
      const m = metaOf(o, f)
      if (!mayGoOut(m) && (formOnly || m.usage !== 'form_only')) take(v)
    }
  }
  return out
}

/** The details that match a theme and/or a skill (id, short id or name), for assess and drafting. */
export function find(model, { theme = null, skill = null } = {}) {
  let skillId = null
  if (skill) {
    const s = String(skill)
    const want = s.toLowerCase()
    skillId = model.objects[s] ? s : model.objects[`skill/${want}`] ? `skill/${want}`
      : Object.values(model.objects).find((o) => o.id.startsWith('skill/') && [o.values.name, ...(o.values.aliases ?? [])].some((n) => n.toLowerCase() === want))?.id
    if (!skillId) return []
  }
  const out = []
  for (const o of Object.values(model.objects)) {
    if (!o.id.startsWith('achievement/')) continue
    for (const d of o.values.details ?? []) {
      if (theme && !(d.themes ?? []).includes(theme)) continue
      if (skillId && !(d.skills ?? []).includes(skillId)) continue
      const meta = metaOf(o, `details.${d.key}`)
      if (mayGoOut(meta)) continue
      out.push({ path: `${o.id}#${d.key}`, of: o.values.of, text: d.text, skills: d.skills, themes: d.themes,
        used_by: d.used_by ?? null, in_production: d.in_production ?? null, measured: d.measured ?? null, usage: meta.usage, ...(meta.usage_note ? { usage_note: meta.usage_note } : {}) })
    }
  }
  return inTurns(out)
}

/**
 * No head start for being paid, in production or used by a business (Plan 053a): which of those matters depends on the
 * reader, and that is Hax's to judge. So every piece of work that matches is seen before any one of them is seen twice,
 * pieces in name order; inside one piece, what has been measured comes first.
 */
function inTurns(details) {
  const works = new Map()
  for (const d of [...details].sort((a, b) => Number(!!b.measured) - Number(!!a.measured))) works.set(d.of, [...(works.get(d.of) ?? []), d])
  const name = (id) => String(id).split('/').pop()
  const rows = [...works].sort(([a], [b]) => name(a).localeCompare(name(b))).map(([, list]) => list)
  return Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => rows.flatMap((r) => r[i] ?? [])).flat()
}

/** The person's private values (types.mjs PRIVATE) that are long enough to find in other files: phone digits, address, names. */
export function formOnlyValues(model) {
  const out = []
  const leaves = (v, at) => {
    if (v === null || v === undefined) return
    if (isObj(v)) return Object.entries(v).forEach(([k, x]) => leaves(x, `${at}.${k}`))
    if (Array.isArray(v)) return v.forEach((x) => leaves(x, at))
    out.push({ path: at, value: String(v) })
  }
  for (const o of Object.values(model.objects ?? {})) {
    for (const [f, v] of Object.entries(o.values ?? {})) {
      if (f === 'details') continue
      if ((PRIVATE[o.id] ?? []).includes(f)) leaves(v, `${o.id}.${f}`)
    }
  }
  // A value a usable field also holds (the city, the country) is not private, and a short word ("Male", "mobile")
  // would be found everywhere; what is left identifies the person: a phone, a postcode, a street, a name, a nationality.
  const open = new Set()
  for (const o of Object.values(model.objects ?? {})) {
    if (/^(source|gap)\//.test(o.id)) continue
    for (const [f, v] of Object.entries(o.values ?? {})) {
      const m = metaOf(o, f)
      if (f !== 'details' && !mayGoOut(m) && m.usage !== 'form_only') for (const x of JSON.stringify(v).match(/"[^"]*"/g) ?? []) open.add(x.slice(1, -1).toLowerCase())
    }
  }
  const digits = (v) => v.replace(/\D/g, '').length
  return out.filter(({ value }) => !open.has(value.toLowerCase()) && (digits(value) >= 10 ||
    (digits(value) >= 1 && /[a-z]/i.test(value) && value.length >= 6) || (value.length >= 8 && /[a-z]/i.test(value) && !digits(value))))
}

/** Where a text holds one of the person's form-only values. */
export function scanForValues(text, values) {
  const hits = []
  const digits = (String(text).match(/\+?\d[\d ()-]{8,}\d/g) ?? []).map((s) => s.replace(/\D/g, ''))
  const lower = String(text).toLowerCase()
  for (const { path, value } of values) {
    const d = value.replace(/\D/g, '')
    if (d.length >= 10 ? digits.some((x) => x.endsWith(d.slice(-10))) : lower.includes(value.toLowerCase())) hits.push(path)
  }
  return [...new Set(hits)]
}

/** Values that may go out in prose: status allowed, usage not history_only or form_only. Sources and gaps left out. */
export function usableValues(m) {
  const items = []
  for (const o of Object.values(m.objects)) {
    if (/^(source|gap)\//.test(o.id)) continue
    for (const [f, v] of Object.entries(o.values)) {
      if (f === 'details') {
        for (const d of v) {
          const meta = metaOf(o, `details.${d.key}`)
          if (!mayGoOut(meta) && meta.usage !== 'form_only') items.push({ path: `${o.id}#${d.key}`, value: d.text, usage: meta.usage, ...(meta.usage_note ? { usage_note: meta.usage_note } : {}) })
        }
        continue
      }
      const meta = metaOf(o, f)
      if (v !== null && !mayGoOut(meta) && meta.usage !== 'form_only') items.push({ path: `${o.id}.${f}`, value: v, usage: meta.usage, ...(meta.usage_note ? { usage_note: meta.usage_note } : {}) })
    }
  }
  return { revision: m.revision, items }
}

/** Every object id in a built model, of one type if given. */
export const idsOf = (model, type = null) => Object.keys(model.objects ?? {}).filter((id) => !type || id.startsWith(`${type}/`))

export { USAGE, STATUS, OUT_STATUS, TYPES, TYPE_NAMES }
