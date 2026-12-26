// Plan 012: where roles come from, and how far each source is trusted.
//
// Trust follows the kind of source. An employer's own careers system or careers page is trusted by construction:
// only the employer can post there. An agency, or an employer seen only through someone else, is checked first
// (Companies House, its own website). A job board or a job list is never trusted alone: its roles are traced to the
// employer before assess. The per-site records are the shared registry (hj/data/sites/registry.json); per-employer results, with the
// `verified` block the employer check writes, are campaign/sites/employers.json.
import { checkPace } from './pace-check.mjs'

export const TRUST = {
  ats: 'by_construction',
  company_careers: 'by_construction',
  graduate_portal: 'by_construction',
  agency: 'check_first',
  job_board: 'never_alone',
  job_list: 'never_alone',
}
export const LEVELS = ['by_construction', 'check_first', 'never_alone']
// What an entry in employers.json is: an employer hiring for itself, an agency, or a job site kept there to warn.
export const EMPLOYER_KINDS = ['employer', 'agency', 'job_board']
export const SENSITIVITY = ['low', 'medium', 'high']
const SIGN_INS = ['none', 'google', 'account']
export const VERDICTS = ['pass', 'warn', 'fail']
export const COMPANY_STATUS = ['active', 'dissolved', 'liquidation', 'administration', 'receivership', 'converted-closed', 'insolvency-proceedings', 'open', 'closed', 'not_found']
// Platforms an employer may have that are not careers systems in the registry.
export const OTHER_PLATFORMS = ['own_page', 'unknown', 'linkedin_only']

const DATE = /^\d{4}-\d{2}-\d{2}$/

/** The trust level of a site (by its kind) or an employers.json entry (an employer or agency is checked first). */
export function trustOf(source) {
  if (source?.kind === 'employer' || source?.kind === 'agency') return 'check_first'
  return TRUST[source?.kind] ?? null
}

/** Problems in registry.json, one line each; [] when it is sound. `skills` names the skill folders that exist. */
/** Plan 023: the machine-readable registry, version 2: exact matches, and skills by action. */
export const REGISTRY_SCHEMA = 'hax.sites/2'
export const SITE_ACTIONS = ['browse', 'apply', 'watch', 'connect', 'people', 'message', 'profile']
const HOST_GLOB = /^[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?(\.[a-z0-9*]([a-z0-9*-]*[a-z0-9*])?)*$/i

/** A host glob: labels of letters, digits, hyphens and stars; a lone star is any host. */
export function isHostGlob(host) {
  return typeof host === 'string' && HOST_GLOB.test(host.trim())
}

export function checkRegistry(registry, skills = []) {
  const errs = []
  const kinds = Object.keys(registry.kinds ?? {})
  for (const k of kinds) {
    const level = registry.trust?.[k]
    if (level === undefined) errs.push(`trust: kind "${k}" has no trust level`)
    else if (!LEVELS.includes(level)) errs.push(`trust: kind "${k}" has an unknown level "${level}"`)
  }
  const seen = new Set()
  for (const s of registry.sites ?? []) {
    const id = s.platform ?? '(no platform)'
    if (!s.platform) errs.push(`${id}: platform is missing`)
    else if (seen.has(s.platform)) errs.push(`${id}: listed twice`)
    seen.add(s.platform)
    if (!kinds.includes(s.kind)) errs.push(`${id}: kind "${s.kind}" is not one of ${kinds.join(', ')}`)
    if (!SENSITIVITY.includes(s.bot_sensitivity)) errs.push(`${id}: bot_sensitivity "${s.bot_sensitivity}" is not low, medium or high`)
    if (!SIGN_INS.includes(s.sign_in)) errs.push(`${id}: sign_in "${s.sign_in}" is not none, google or account`)
    if (!Array.isArray(s.hosts) || s.hosts.length === 0) errs.push(`${id}: hosts must list at least one host`)
    for (const sk of s.skills ?? []) if (skills.length && !skills.includes(sk)) errs.push(`${id}: skill "${sk}" has no folder in .agents/skills`)
    // Plan 023: the machine-readable fields, for every site, once the registry declares version 2.
    if (registry.schema === REGISTRY_SCHEMA) {
      if (!Array.isArray(s.match) || (s.match.length === 0 && s.employer_only !== true)) errs.push(`${id}: no match`)
      for (const m of s.match ?? []) {
        if (!isHostGlob(m?.host)) errs.push(`${id}: match "${m?.host}" is not a host glob`)
        if (m?.path !== undefined && (typeof m.path !== 'string' || !m.path.startsWith('/'))) errs.push(`${id}: match path "${m?.path}" must start with /`)
      }
      const actions = s.actions ?? {}
      for (const a of Object.keys(actions)) if (!SITE_ACTIONS.includes(a)) errs.push(`${id}: action ${a} is not one of ${SITE_ACTIONS.join(', ')}`)
      if (s.skills?.length) {
        const inActions = new Set(Object.values(actions).flatMap((a) => a?.skills ?? []))
        for (const sk of s.skills) if (!inActions.has(sk)) errs.push(`${id}: skill ${sk} is in skills but in no action`)
        if (!s.default_action) errs.push(`${id}: no default_action`)
        else if (!actions[s.default_action]) errs.push(`${id}: default_action ${s.default_action} has no entry in actions`)
      }
    }
  }
  // Plan 012.5: every high site carries a sound pace block (human mode).
  errs.push(...checkPace(registry))
  return errs
}

function checkVerified(name, v) {
  const errs = []
  if (typeof v !== 'object' || v === null) return [`${name}: verified must be an object`]
  if (!DATE.test(v.checked_at ?? '')) errs.push(`${name}: verified.checked_at must be a date (YYYY-MM-DD)`)
  if (!VERDICTS.includes(v.verdict)) errs.push(`${name}: verified.verdict "${v.verdict}" is not pass, warn or fail`)
  if (!Array.isArray(v.reasons) || (v.verdict !== 'pass' && v.reasons.length === 0)) errs.push(`${name}: verified.reasons must list why, for a warn or a fail`)
  const ch = v.companies_house
  if (ch !== undefined && ch !== null) {
    if (!COMPANY_STATUS.includes(ch.status)) errs.push(`${name}: verified.companies_house.status "${ch.status}" is not a Companies House status`)
  }
  return errs
}

/** Problems in employers.json, one line each; [] when it is sound. `platforms` are the registry's platforms. */
export function checkEmployers(file, platforms = []) {
  const errs = []
  const known = new Set([...platforms, ...OTHER_PLATFORMS])
  for (const e of file.employers ?? []) {
    const name = e.name ?? '(no name)'
    if (!EMPLOYER_KINDS.includes(e.kind)) errs.push(`${name}: kind must be employer, agency or job_board`)
    if (platforms.length && !known.has(e.platform)) errs.push(`${name}: platform "${e.platform}" is not in the registry`)
    if (e.verified !== undefined) errs.push(...checkVerified(name, e.verified))
  }
  return errs
}
