// Plan 028 slice 4: the model's audit, the input modelling reads to choose blocks, actions and voices.
//
// A block is a part of the model that has to be rich enough for Hax to work from: identity, eligibility, preferences,
// evidence, direction, gaps and proof. The states are computed from the objects, never from counts pinned to one
// person: empty means nothing is there, thin means some of it is, rich means the block can carry a route. The audit
// also names duplicate candidates, unused objects, stale values, conflicting sources and citation coverage. Read-only.
//
//   modelAudit(root, { now })     the whole audit
//   blockStates(model, list, root)  the seven blocks, their states, missing paths and an action for modelling
//   asAuditText(audit)            the audit as short text for the CLI
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { build } from '../model/build.mjs'
import { loadObjects, metaOf, resolve } from '../model/lib/objects.mjs'
import { buildNames, ENTITY_TYPES } from '../model/lib/names.mjs'
import { loadProfiles } from './profile.mjs'
import { effective, readTimeline } from './timeline.mjs'
import { paths } from './root.mjs'
import { citationFiles } from './modelset.mjs'
import { freshness } from './freshness.mjs'

const isText = (v) => typeof v === 'string' && v.trim() !== ''
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const typeOf = (id) => String(id).split('/')[0]
const DAY = 864e5
const STALE_DAYS = { person: 180, preference: 90 }

const count = (model, type) => Object.keys(model.objects ?? {}).filter((id) => typeOf(id) === type).length
const detailsOf = (model) => Object.values(model.objects ?? {}).filter((o) => o.id.startsWith('achievement/')).flatMap((o) => o.values?.details ?? [])

function block(block, state, missing, action, why) {
  return { block, state, missing, action, why }
}

/** The seven blocks: their state, the paths or facts still missing, and the action modelling can take. */
export function blockStates(model, list, root) {
  const values = (id) => model.objects?.[id]?.values ?? null
  let profiles = []
  try { profiles = loadProfiles(root).profiles } catch { profiles = [] }

  const identity = values('person/identity'), contact = values('person/contact')
  const idNeed = [['person/identity.full_name', identity?.full_name], ['person/contact.email', contact?.email], ['person/contact.city', contact?.city], ['person/contact.country', contact?.country]]
  const idMissing = idNeed.filter(([, v]) => !isText(v)).map(([p]) => p)
  const identityState = !isText(identity?.full_name) ? 'empty' : idMissing.length ? 'thin' : 'rich'

  const right = values('person/right-to-work'), avail = values('person/availability')
  const eligNeed = [
    ['person/right-to-work.public_wording', right?.public_wording],
    ['person/availability.employment_status', avail?.employment_status],
    ['person/availability.earliest_start', avail?.earliest_start ?? avail?.notice],
  ]
  const eligMissing = eligNeed.filter(([, v]) => !v).map(([p]) => p)
  const eligState = !right && !avail ? 'empty' : eligMissing.length ? 'thin' : 'rich'

  const loc = values('preference/location'), pay = values('preference/pay'), contract = values('preference/contract')
  const locOk = Boolean(loc?.places?.length || loc?.home)
  const payOk = Boolean(pay && (pay.on_forms || pay.floor !== undefined || pay.target_min !== undefined))
  const contractOk = Boolean(contract?.type)
  const prefMissing = [
    ...(locOk ? [] : ['preference/location.places']),
    ...(payOk ? [] : ['preference/pay.on_forms']),
    ...(contractOk ? [] : ['preference/contract.type']),
  ]
  const prefState = !loc && !pay && !contract ? 'empty' : prefMissing.length ? 'thin' : 'rich'

  const experiences = count(model, 'experience'), projects = count(model, 'project'), achievements = count(model, 'achievement')
  const skills = count(model, 'skill'), education = count(model, 'education')
  const details = detailsOf(model).length
  const evidenceEmpty = experiences + projects + achievements + skills + education === 0
  const evidenceRich = experiences + projects >= 1 && details >= 1 && skills >= 3
  const evidenceMissing = [
    ...(experiences + projects >= 1 ? [] : ['experience or project']),
    ...(details >= 1 ? [] : ['achievement detail']),
    ...(skills >= 3 ? [] : ['three skills']),
  ]
  const evidenceState = evidenceEmpty ? 'empty' : evidenceRich ? 'rich' : 'thin'

  const views = count(model, 'view')
  const directionEmpty = views === 0 && profiles.length === 0
  const directionRich = views >= 1 && profiles.length >= 1
  const directionMissing = [
    ...(profiles.length ? [] : ['campaign/profiles.json']),
    ...(views ? [] : ['view/<topic>']),
  ]
  const directionState = directionEmpty ? 'empty' : directionRich ? 'rich' : 'thin'

  const gaps = Object.values(model.objects ?? {}).filter((o) => o.id.startsWith('gap/'))
  const badGaps = gaps.filter((g) => !isText(g.values?.what) || !isText(g.values?.kind))
  const gapState = gaps.length === 0 ? 'empty' : badGaps.length ? 'thin' : 'rich'

  const sources = Object.values(model.objects ?? {}).filter((o) => o.id.startsWith('source/'))
  const badSources = sources.filter((s) => !s.values?.date || !s.values?.where || !s.values?.summary)
  const proofState = sources.length === 0 ? 'empty' : badSources.length ? 'thin' : 'rich'

  return [
    block('identity', identityState, idMissing, identityState === 'rich' ? 'none' : 'ask', 'who the person is and how to reach them'),
    block('eligibility', eligState, eligMissing, eligState === 'rich' ? 'none' : 'ask', 'right to work and when they can start'),
    block('preferences', prefState, prefMissing, prefState === 'rich' ? 'none' : 'ask', 'where, what pay and what contract'),
    block('evidence', evidenceState, evidenceMissing, evidenceState === 'rich' ? 'none' : 'fill', 'what the person has done and can show'),
    block('direction', directionState, directionMissing, directionState === 'rich' ? 'none' : 'ask', 'what they are going for, as profiles and their own words'),
    block('gaps', gapState, gaps.length ? badGaps.map((g) => g.id) : ['gap/<topic>'], gapState === 'rich' ? 'none' : 'gap', 'what is missing, named'),
    block('proof', proofState, sources.length ? badSources.map((s) => s.id) : ['source/<what>-<date>'], proofState === 'rich' ? 'none' : 'fill', 'where each fact came from'),
  ]
}

const fold = (s) => String(s).toLowerCase().replace(/[^a-z0-9+#]+/g, '').replace(/(?:ltd|limited|plc|inc|the)$/g, '')

function duplicatesOf(names) {
  const groups = new Map()
  for (const [id, e] of Object.entries(names.names ?? {})) {
    const type = typeOf(id)
    if (!ENTITY_TYPES.includes(type)) continue
    const keys = new Set([e.canonical, e.key, ...(e.aliases ?? [])].filter(isText).map(fold).filter(Boolean))
    for (const k of keys) {
      const key = `${type}\u0000${k}`
      const set = groups.get(key) ?? new Set()
      set.add(id)
      groups.set(key, set)
    }
  }
  return [...groups.entries()].filter(([, ids]) => ids.size > 1).map(([key, ids]) => {
    const [type, f] = key.split('\u0000')
    return { type, fold: f, ids: [...ids].sort(), names: [...ids].map((id) => names.names[id]?.canonical ?? id) }
  }).sort((a, b) => (a.type + a.fold < b.type + b.fold ? -1 : 1))
}

function unusedOf(model, root) {
  const referenced = new Set()
  for (const o of Object.values(model.objects ?? {})) {
    const s = o.meta?.default?.source
    if (isText(s) && s !== o.id) referenced.add(s)
    for (const b of o.meta?.default?.basis ?? []) referenced.add(b)
    if (isText(o.values?.of)) referenced.add(o.values.of)
    for (const r of o.values?.related ?? []) referenced.add(r)
    for (const d of o.values?.details ?? []) for (const s of d.skills ?? []) referenced.add(s)
  }
  try { for (const p of loadProfiles(root).profiles) for (const l of p.lead_with ?? []) referenced.add(l) } catch { /* no profiles */ }
  const out = []
  for (const o of Object.values(model.objects ?? {})) {
    const type = typeOf(o.id)
    if (type === 'skill' || type === 'experience' || type === 'project') {
      if (!referenced.has(o.id)) out.push({ id: o.id, type, why: 'no achievement, basis or profile names it' })
    }
    if (type === 'source' && !referenced.has(o.id)) out.push({ id: o.id, type, why: 'no object says it came from this source' })
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : 1)).slice(0, 30)
}

function staleOf(model, list, now) {
  const sources = new Map()
  for (const o of Object.values(model.objects ?? {})) if (o.id.startsWith('source/') && isText(o.values?.date)) sources.set(o.id, o.values.date)
  const out = []
  for (const o of Object.values(model.objects ?? {})) {
    const type = typeOf(o.id)
    const after = STALE_DAYS[type]
    if (!after) continue
    const source = o.meta?.default?.source
    const date = sources.get(source)
    if (!date) continue
    const days = Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / DAY)
    if (days > after) out.push({ id: o.id, source, date, days, why: `${days} days old, and ${type} facts should be refreshed within ${after}` })
  }
  return out.slice(0, 30)
}

function sourceDatesOf(model) {
  const out = new Map()
  for (const o of Object.values(model.objects ?? {})) if (o.id.startsWith('source/') && isText(o.values?.date)) out.set(o.id, o.values.date)
  return out
}

/** Field-level usage and freshness, and the links from campaign rules to model paths. */
function currentnessOf(root, model, now) {
  const dates = sourceDatesOf(model)
  const historical = []
  const formOnly = []
  const staleFields = []
  let links = null
  try {
    const f = join(root, 'campaign', 'model-links.json')
    if (existsSync(f)) links = JSON.parse(readFileSync(f, 'utf8'))
  } catch { links = null }
  const linkList = Array.isArray(links?.links) ? links.links : []
  const cross = []
  for (const o of Object.values(model.objects ?? {})) {
    const type = typeOf(o.id)
    for (const [field, value] of Object.entries(o.values ?? {})) {
      const explicit = o.meta?.[field]
      if (!explicit) continue
      const meta = metaOf(o, field)
      const usage = explicit.usage ?? meta.usage
      const date = dates.get(meta.source) ?? null
      // A form-only field is current, only restricted to forms (028 review N1); history is history_only.
      if (usage === 'history_only' || usage === 'form_only') {
        (usage === 'form_only' ? formOnly : historical).push({ id: o.id, field, path: `${o.id}.${field}`, usage, source: meta.source ?? null, date, note: meta.usage_note ?? null })
        if (usage === 'history_only') continue
      }
      const after = STALE_DAYS[type]
      if (after && date) {
        const days = Math.floor((now.getTime() - Date.parse(`${date}T00:00:00Z`)) / DAY)
        if (days > after) staleFields.push({ id: o.id, field, path: `${o.id}.${field}`, source: meta.source, date, days, why: `${days} days old; ${type} current facts should be refreshed within ${after}` })
      }
    }
  }
  for (const link of linkList) {
    const rule = link?.rule ?? '?'
    const paths = Array.isArray(link?.paths) ? link.paths : []
    let linkDate = isText(link?.date) ? link.date : null
    if (isObj(link?.timeline)) {
      let events = []
      try { events = effective(readTimeline(join(root, 'campaign', 'timeline.jsonl')).events) } catch { events = [] }
      const want = link.timeline
      const found = events.find((e) => e.event === want.event && (!isText(want.contains) || JSON.stringify(e).includes(want.contains)) && (!isText(want.since) || String(e.ts ?? '') >= want.since))
      if (!found) {
        for (const path of paths) cross.push({ rule, path, problem: 'timeline_missing', message: `rule ${rule} points at a timeline event (${want.event}${want.contains ? ` containing "${want.contains}"` : ''}) that is not there` })
        continue
      }
      if (isText(found.ts)) linkDate = found.ts.slice(0, 10)
    }
    for (const path of paths) {
      const r = resolve(model, path)
      if (!r.ok || r.value === undefined || r.value === null || (typeof r.value === 'string' && !r.value.trim()) || (Array.isArray(r.value) && !r.value.length)) {
        cross.push({ rule, path, problem: 'missing', message: `rule ${rule} says ${path}, and the model does not hold it` })
        continue
      }
      if (r.meta?.usage === 'history_only') {
        cross.push({ rule, path, problem: 'historical', message: `rule ${rule} says ${path}, and the model marks it ${r.meta.usage}` })
        continue
      }
      const date = dates.get(r.meta?.source)
      if (linkDate && date && date < linkDate) cross.push({ rule, path, problem: 'older', message: `rule ${rule} is dated ${linkDate}, and ${path} rests on ${date}` })
    }
  }
  let profiles = null
  try { profiles = loadProfiles(root) } catch { profiles = null }
  for (const profile of profiles?.profiles ?? []) {
    for (const path of profile.lead_with ?? []) {
      const rule = `profile:${profile.id}`
      const r = resolve(model, path)
      if (!r.ok) { cross.push({ rule, path, problem: 'missing', message: `${rule} leads with ${path}, which is not in the model` }); continue }
      if (r.meta?.usage === 'history_only' || r.meta?.usage === 'form_only') cross.push({ rule, path, problem: 'historical', message: `${rule} leads with ${path}, which the model marks ${r.meta.usage}` })
    }
  }
  return { historical, form_only: formOnly, stale_fields: staleFields, cross, links: linkList.length }
}

function conflictsOf(model) {
  const by = new Map()
  for (const o of Object.values(model.objects ?? {})) {
    if (!o.id.startsWith('source/')) continue
    const v = o.values ?? {}
    const key = `${v.where ?? ''}\u0000${v.date ?? ''}`
    if (!v.where && !v.date) continue
    by.set(key, [...(by.get(key) ?? []), o])
  }
  const out = []
  for (const [, list] of by) {
    if (list.length < 2) continue
    const summaries = new Set(list.map((o) => String(o.values?.summary ?? '').trim()).filter(Boolean))
    if (summaries.size > 1) out.push({ ids: list.map((o) => o.id).sort(), why: 'two sources of the same day and place say different things' })
  }
  return out
}

function coverageOf(root, model) {
  const files = citationFiles(root)
  const tokens = new Set()
  let claims = 0
  for (const f of files) {
    const text = readFileSync(f, 'utf8')
    for (const m of text.matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)) {
      for (const raw of m[1].split(/\s+/)) {
        const t = raw.replace(/[),.;]+$/, '')
        if (!t) continue
        claims++
        tokens.add(t)
      }
    }
  }
  const base = new Set([...tokens].map((t) => t.split(/[#.]/)[0]))
  const evidence = Object.keys(model.objects ?? {}).filter((id) => /^(experience|project|achievement)\//.test(id))
  const uncovered = evidence.filter((id) => !base.has(id)).sort().slice(0, 30)
  return { files: files.length, claims, paths: tokens.size, objects: base.size, uncovered }
}

/** The whole audit. Read-only; a model the build refuses returns its problems and no blocks. */
export function modelAudit(root, { now = new Date() } = {}) {
  const b = build({ root })
  if (b.problems?.length) return { ok: false, problems: b.problems, blocks: [], duplicates: [], unused: [], stale: [], conflicts: [], coverage: null, summary: null }
  const list = loadObjects(paths(root).modelSources)
  const names = buildNames(list)
  // Filled in is not the same as true: each part also says how many of its facts are due to be confirmed.
  const due = freshness(root, { model: b.model, now }).filter((f) => f.check)
  const part = (path) => (/^person\/(identity|contact)/.test(path) ? 'identity' : path.startsWith('person/') ? 'eligibility' : path.startsWith('preference/') ? 'preferences' : path.startsWith('track/') ? 'direction' : 'evidence')
  const blocks = blockStates(b.model, list, root).map((x) => ({ ...x, to_check: due.filter((f) => part(f.path) === x.block).map((f) => f.path) }))
  const duplicates = duplicatesOf(names)
  const unused = unusedOf(b.model, root)
  const stale = staleOf(b.model, list, now)
  const conflicts = conflictsOf(b.model)
  const currentness = currentnessOf(root, b.model, now)
  const coverage = coverageOf(root, b.model)
  let profiles = 0
  try { profiles = loadProfiles(root).profiles.length } catch { profiles = 0 }
  const views = Object.keys(b.model.objects ?? {}).filter((id) => id.startsWith('view/')).length
  const gapIds = Object.keys(b.model.objects ?? {}).filter((id) => id.startsWith('gap/'))
  const gapKinds = [...new Set(gapIds.map((id) => b.model.objects[id]?.values?.kind).filter(Boolean))].sort()
  const summary = {
    rich: blocks.filter((x) => x.state === 'rich').length,
    thin: blocks.filter((x) => x.state === 'thin').length,
    empty: blocks.filter((x) => x.state === 'empty').length,
    gaps: Object.keys(b.model.objects ?? {}).filter((id) => id.startsWith('gap/')).length,
    sources: Object.keys(b.model.objects ?? {}).filter((id) => id.startsWith('source/')).length,
    to_check: due.length,
    objects: Object.keys(b.model.objects ?? {}).length,
    profiles,
    views,
    gap_kinds: gapKinds,
    duplicates: duplicates.length,
    unused: unused.length,
    stale: stale.length,
    conflicts: conflicts.length,
    historical: currentness.historical.length,
    form_only: currentness.form_only.length,
    stale_fields: currentness.stale_fields.length,
    cross: currentness.cross.length,
  }
  return { ok: true, schema: 'haxjobs.modelaudit/1', at: now.toISOString(), revision: b.model.revision, blocks, duplicates, unused, stale, conflicts, stale_fields: currentness.stale_fields, historical: currentness.historical, form_only: currentness.form_only, cross: currentness.cross, coverage, summary }
}

/** The audit as short text for the CLI. */
export function asAuditText(a) {
  if (!a.ok) return `The model audit cannot run: ${a.problems.join('\n- ')}`
  const L = [`Model audit, revision ${a.revision}: ${a.summary.objects} objects, ${a.summary.rich} rich blocks, ${a.summary.thin} thin, ${a.summary.empty} empty.`]
  for (const b of a.blocks) L.push(`${b.block.padEnd(12)} ${b.state.padEnd(6)} ${b.missing.length ? `missing: ${b.missing.join(', ')}` : 'filled in'}${b.to_check?.length ? `; to confirm: ${b.to_check.join(', ')}` : ''}${b.action !== 'none' ? `; action: ${b.action}` : ''}`)
  if (a.duplicates.length) { L.push(`Duplicate candidates (${a.duplicates.length}):`); for (const d of a.duplicates) L.push(`- ${d.ids.join(' and ')}: ${d.names.join(' / ')}`) }
  if (a.unused.length) { L.push(`Unused (${a.unused.length}):`); for (const u of a.unused) L.push(`- ${u.id}: ${u.why}`) }
  if (a.stale.length) { L.push(`Stale (${a.stale.length}):`); for (const s of a.stale) L.push(`- ${s.id}: ${s.why}`) }
  if (a.conflicts.length) { L.push(`Conflicts (${a.conflicts.length}):`); for (const c of a.conflicts) L.push(`- ${c.ids.join(' and ')}: ${c.why}`) }
  if (a.historical.length) { L.push(`Historical fields (${a.historical.length}):`); for (const h of a.historical) L.push(`- ${h.path}: ${h.usage}${h.note ? ` (${h.note})` : ''}${h.date ? `, ${h.date}` : ''}`) }
  if (a.form_only?.length) L.push(`Form-only fields (${a.form_only.length}): current, for form fields only.`)
  if (a.stale_fields.length) { L.push(`Stale current fields (${a.stale_fields.length}):`); for (const h of a.stale_fields) L.push(`- ${h.path}: ${h.why}`) }
  if (a.cross.length) { L.push(`Campaign links (${a.cross.length}):`); for (const c of a.cross) L.push(`- ${c.message}`) }
  const c = a.coverage
  L.push(`Citations: ${c.claims} claims over ${c.paths} paths in ${c.files} files; ${c.uncovered.length} evidence object(s) uncited${c.uncovered.length ? ` (${c.uncovered.slice(0, 5).join(', ')})` : ''}.`)
  return L.join('\n')
}
