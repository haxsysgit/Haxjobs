// Employment profiles (Plan 013.5 A1). A profile is named after the work it covers and groups the jobs that share the
// same base, skills and projects (owner, 2026-11-26). Profiles are the person's data (manifest path `profiles`,
// default campaign/profiles.json); what each kind of profile sets in motion is code, here, so it is the same for every
// person and every model.
//
//   { "schema": "hax.profiles/1",
//     "gates": { "hands_on": { "min_hours_per_week": 20, "min_hourly_rate_gbp": 14, "zero_hour_contract": "refuse",
//                              "licence": "name_missing", "why": "..." } },
//     "profiles": [ { "id": "cleaning", "name": "Cleaning", "kind": "hands_on", "covers": ["Cleaner", ...],
//                     "themes": [...], "lead_with": ["experience/wework", ...], "cv": ["t_operations.md"],
//                     "from_tracks": ["t_operations"], "why": "..." } ] }
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { loadModel } from './model.mjs'
import { resolve, mayGoOut } from '../../model/lib/objects.mjs'

export const SCHEMA = 'hax.profiles/1'

/** What each kind of profile sets in motion (owner, 2026-11-26: hands-on roles get no outreach or follow-ups). */
export const KINDS = Object.freeze({
  office: Object.freeze({ hiring_manager: true, outreach: true, follow_ups: true, gates: false }),
  hands_on: Object.freeze({ hiring_manager: false, outreach: false, follow_ups: false, gates: true }),
})

const ID = /^[a-z][a-z0-9-]*$/
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const textList = (v) => Array.isArray(v) && v.every(isText)

/** Every problem with a profiles file, as sentences; an empty list means it can be trusted. */
export function checkProfiles(root, data) {
  const out = []
  if (!data || typeof data !== 'object') return ['is not a JSON object']
  if (data.schema !== SCHEMA) out.push(`schema must be "${SCHEMA}", got ${JSON.stringify(data.schema)}`)
  if (!Array.isArray(data.profiles) || data.profiles.length === 0) return [...out, 'profiles must be a non-empty list']
  const p = paths(root)
  let model = null
  try { model = loadModel(root) } catch (err) { out.push(`the model cannot be read: ${err.message}`) }
  const seen = new Set()
  const trackKinds = new Map()
  for (const [i, x] of data.profiles.entries()) {
    const at = isText(x?.id) ? `profile ${x.id}` : `profile ${i + 1}`
    if (!isText(x?.id) || !ID.test(x.id)) out.push(`${at}: id must be lower case words joined by hyphens`)
    else if (seen.has(x.id)) out.push(`${at}: the id is used more than once`)
    else seen.add(x.id)
    if (!isText(x?.name)) out.push(`${at}: needs a name`)
    if (!(x?.kind in KINDS)) out.push(`${at}: kind "${x?.kind}" is not one of ${Object.keys(KINDS).join(', ')}`)
    if (!textList(x?.covers) || x.covers.length === 0) out.push(`${at}: covers must list the job titles it takes`)
    if (x?.themes !== undefined && !textList(x.themes)) out.push(`${at}: themes must be a list of words`)
    if (!textList(x?.lead_with) || x.lead_with.length === 0) out.push(`${at}: lead_with must list model paths`)
    else if (model) {
      for (const path of x.lead_with) {
        const r = resolve(model, path)
        if (!r.ok) { out.push(`${at}: ${r.error}`); continue }
        const no = mayGoOut(r.meta)
        if (no) out.push(`${at}: ${path} ${no}, so it cannot lead an application`)
      }
    }
    if (!textList(x?.cv) || x.cv.length === 0) out.push(`${at}: cv must name at least one base CV file`)
    else for (const f of x.cv) if (!existsSync(join(p.cvDir, f))) out.push(`${at}: the CV ${display(root, join(p.cvDir, f))} does not exist`)
    if (x?.from_tracks !== undefined && !textList(x.from_tracks)) out.push(`${at}: from_tracks must be a list of old track ids`)
    for (const t of x?.from_tracks ?? []) {
      if (!trackKinds.has(t)) trackKinds.set(t, new Set())
      if (x.kind in KINDS) trackKinds.get(t).add(x.kind)
    }
  }
  for (const [t, kinds] of trackKinds) if (kinds.size > 1) out.push(`the old track ${t} is mapped to profiles of both kinds (office and hands_on); one kind only`)
  if (data.profiles.some((x) => x?.kind === 'hands_on')) {
    const g = data.gates?.hands_on
    if (!g || typeof g !== 'object') out.push('gates.hands_on is missing, and a hands-on profile needs it')
    else {
      for (const k of ['min_hours_per_week', 'min_hourly_rate_gbp']) if (typeof g[k] !== 'number' || g[k] < 0) out.push(`gates.hands_on.${k} must be a number`)
      if (!['refuse', 'allow'].includes(g.zero_hour_contract)) out.push('gates.hands_on.zero_hour_contract must be "refuse" or "allow"')
      if (!['name_missing', 'skip'].includes(g.licence)) out.push('gates.hands_on.licence must be "name_missing" or "skip"')
    }
  }
  return out
}

/** The person's profiles, checked; throws with every problem named. */
export function loadProfiles(root) {
  const file = paths(root).profiles
  const shown = display(root, file)
  if (!existsSync(file)) throw new Error(`hj: ${shown} does not exist; the person's employment profiles live there (Plan 013.5)`)
  let data
  try { data = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')) } catch (err) { throw new Error(`hj: ${shown} is not valid JSON: ${err.message}`) }
  const problems = checkProfiles(root, data)
  if (problems.length) throw new Error(`hj: ${shown} has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  return { file, schema: data.schema, gates: data.gates ?? {}, profiles: data.profiles }
}

/** The profiles an old track reads as (one for an office track; the hands-on track splits by role). */
export const fromTrack = (loaded, track) => (track ? loaded.profiles.filter((x) => (x.from_tracks ?? []).includes(track)).map((x) => x.id) : [])

export function profileList(root) {
  return loadProfiles(root).profiles.map((x) => ({ id: x.id, name: x.name, kind: x.kind, covers: x.covers, cv: x.cv }))
}

export function showProfile(root, id) {
  const loaded = loadProfiles(root)
  const x = loaded.profiles.find((p) => p.id === id)
  if (!x) throw new Error(`hj: no profile "${id}"; the profiles are ${loaded.profiles.map((p) => p.id).join(', ')}`)
  const model = loadModel(root)
  const lead_with = x.lead_with.map((path) => {
    const v = resolve(model, path).value ?? {}
    return { path, title: v.title ?? v.name ?? null, employer: v.employer ?? null }
  })
  return { ...x, lead_with, steps: KINDS[x.kind], gates: KINDS[x.kind].gates ? loaded.gates.hands_on : null }
}

const KIND_WORD = { office: 'office', hands_on: 'hands-on' }
const money = (n) => `£${Number(n).toFixed(2)}`

export const asListText = (list) => list.map((x) => `${x.id.padEnd(12)} ${KIND_WORD[x.kind].padEnd(9)} ${x.name}\n  ${x.covers.join(', ')}`).join('\n')

export function asShowText(s) {
  const steps = s.steps.outreach ? 'hiring manager, outreach and follow-ups' : 'no outreach, no follow-ups: the gates, then the application'
  const lines = [`${s.name} (${s.id}), ${KIND_WORD[s.kind]}: ${steps}`, `covers: ${s.covers.join(', ')}`]
  if (s.gates) {
    const g = s.gates
    lines.push(`gates: ${g.min_hours_per_week} hours a week or more; above ${money(g.min_hourly_rate_gbp)} an hour; zero-hour contract: ${g.zero_hour_contract}; a licence the model lacks: ${g.licence === 'skip' ? 'skip' : 'named, not skipped'}`)
  }
  lines.push(`leads with: ${s.lead_with.map((l) => `${l.path}${l.title ? ` (${l.title}${l.employer ? `, ${l.employer}` : ''})` : ''}`).join('; ')}`)
  lines.push(`CV: ${s.cv.join(', ')}`)
  if (s.themes?.length) lines.push(`themes: ${s.themes.join(', ')}`)
  if (s.from_tracks?.length) lines.push(`was: ${s.from_tracks.join(', ')}`)
  return lines.join('\n')
}
