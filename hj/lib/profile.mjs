// Employment profiles (Plan 013.5 A1). A profile is named after the work it covers and groups the jobs that share the
// same base, skills and projects (owner, 2026-11-26). Profiles are the person's data (manifest path `profiles`,
// default campaign/profiles.json); what each kind of profile sets in motion is code, here, so it is the same for every
// person and every model.
//
//   { "schema": "hax.profiles/1",
//     "gates": { "hands_on": { "min_hours_per_week": 20, "min_hourly_rate_gbp": 14, "zero_hour_contract": "refuse",
//                              "licence": "name_missing", "why": "..." } },
//     "profiles": [ { "id": "example-profile", "name": "Example work", "kind": "hands_on", "covers": ["Example role", ...],
//                     "themes": [...], "lead_with": ["experience/example", ...], "cv": ["example-cv.md"],
//                     "from_tracks": ["t_example"], "why": "..." } ] }
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, display } from './root.mjs'
import { loadModel } from './model.mjs'
import { resolve, mayGoOut } from '../model/lib/objects.mjs'
import { filled } from './gaps.mjs'
import { withLock } from './lock.mjs'
import { currencyFor } from './place.mjs'
import { moneyIn } from './place-format.mjs'

export const SCHEMA = 'hax.profiles/1'

/**
 * What each kind of profile sets in motion when no agreed strategy covers the job. The rule that hands-on work gets no
 * outreach was one person's choice (2026-11-26); an agreed strategy now decides (peoplework.mjs), and a person who never
 * wants people contacted for a kind of work says so on that profile with "people": false.
 */
export const KINDS = Object.freeze({
  office: Object.freeze({ hiring_manager: true, outreach: true, follow_ups: true, gates: false }),
  hands_on: Object.freeze({ hiring_manager: false, outreach: false, follow_ups: false, gates: true }),
})

const ID = /^[a-z][a-z0-9-]*$/
const isText = (v) => typeof v === 'string' && v.trim() !== ''
const textList = (v) => Array.isArray(v) && v.every(isText)

const isNum = (v) => typeof v === 'number' && Number.isFinite(v)
const isWhole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi

/** Every problem with the person's assess key (Plan 015): weights are theirs, so every value is checked here. */
export function checkAssess(a) {
  const out = []
  if (!a || typeof a !== 'object' || Array.isArray(a)) return ['assess must be an object']
  if (a.version !== 1) out.push('assess.version must be 1')
  const t = a.thresholds
  if (!t || typeof t !== 'object' || Array.isArray(t)) out.push('assess.thresholds must be an object with apply and maybe')
  else {
    if (!isWhole(t.apply, 0, 100)) out.push('assess.thresholds.apply must be a whole number from 0 to 100')
    if (!isWhole(t.maybe, 0, 100)) out.push('assess.thresholds.maybe must be a whole number from 0 to 100')
    if (isWhole(t.apply, 0, 100) && isWhole(t.maybe, 0, 100) && t.maybe > t.apply) out.push('assess.thresholds.maybe must not be above assess.thresholds.apply')
  }
  const p = a.pay
  if (p === null) {
    // Pay the person has not told us is unknown: null says so, and nothing pretends it was checked.
  } else if (!p || typeof p !== 'object' || Array.isArray(p)) out.push('assess.pay must be null or an object with target_min, acceptable_min, target_max and too_good_hourly')
  else {
    for (const k of ['target_min', 'acceptable_min', 'target_max', 'too_good_hourly']) if (!isNum(p[k]) || p[k] < 0) out.push(`assess.pay.${k} must be a non-negative number in the person's currency`)
    if (isNum(p.acceptable_min) && isNum(p.target_min) && p.acceptable_min > p.target_min) out.push('assess.pay.acceptable_min must not be above assess.pay.target_min')
    if (isNum(p.target_min) && isNum(p.target_max) && p.target_min > p.target_max) out.push('assess.pay.target_max must not be below assess.pay.target_min')
  }
  if (!textList(a.target_titles) || a.target_titles.length === 0) out.push('assess.target_titles must be a non-empty list of job titles')
  if (!textList(a.title_words_ignored)) out.push('assess.title_words_ignored must be a list of words')
  if (!isWhole(a.review_from, 0, 100)) out.push('assess.review_from must be a whole number from 0 to 100')
  if (!isText(a.why)) out.push('assess.why must say why the person set these')
  return out
}

/** Every problem with a profiles file, as sentences; an empty list means it can be trusted. */
export function checkProfiles(root, data, { allowEmpty = false } = {}) {
  const out = []
  if (!data || typeof data !== 'object') return ['is not a JSON object']
  if (data.schema !== SCHEMA) out.push(`schema must be "${SCHEMA}", got ${JSON.stringify(data.schema)}`)
  if (!Array.isArray(data.profiles)) return [...out, 'profiles must be a list']
  if (data.profiles.length === 0) return allowEmpty ? out : [...out, 'profiles must be a non-empty list']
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
    if (x?.aim !== undefined && !['career', 'income'].includes(x.aim)) out.push(`${at}: aim must be career or income`)
    if (x?.people !== undefined && typeof x.people !== 'boolean') out.push(`${at}: people must be true or false`)
    if (x?.themes !== undefined && !textList(x.themes)) out.push(`${at}: themes must be a list of words`)
    // Plan 016: setup turns a line of work on before any CV is read, so its profile may name no evidence yet; it says
    // setup: true and fit asks for the evidence instead of the profile refusing to exist.
    if (!textList(x?.lead_with) || (x.lead_with.length === 0 && x?.setup !== true)) out.push(`${at}: lead_with must list model paths`)
    else if (model) {
      for (const path of x.lead_with) {
        const r = resolve(model, path)
        if (!r.ok) { out.push(`${at}: ${r.error}`); continue }
        const no = mayGoOut(r.meta)
        if (no) out.push(`${at}: ${path} ${no}, so it cannot lead an application`)
      }
    }
    // Plan 021: the first session may name the profile before a base CV exists; a file it does name must exist.
    if (x?.cv !== undefined && !textList(x.cv)) out.push(`${at}: cv must be a list of base CV file names`)
    else for (const f of x.cv ?? []) if (!existsSync(join(p.cvDir, f))) out.push(`${at}: the CV ${display(root, join(p.cvDir, f))} does not exist`)
    if (x?.from_tracks !== undefined && !textList(x.from_tracks)) out.push(`${at}: from_tracks must be a list of old track ids`)
    for (const k of ['signals', 'strong_signals']) if (x?.[k] !== undefined && !textList(x[k])) out.push(`${at}: ${k} must be a list of words or phrases`)
    for (const t of x?.from_tracks ?? []) {
      if (!trackKinds.has(t)) trackKinds.set(t, new Set())
      if (x.kind in KINDS) trackKinds.get(t).add(x.kind)
    }
  }
  if (data.assess !== undefined) out.push(...checkAssess(data.assess).map((x) => x.startsWith('assess') ? x : `assess: ${x}`))
  if (data.out_of_scope !== undefined) {
    if (!Array.isArray(data.out_of_scope)) out.push('out_of_scope must be a list')
    else for (const [i, o] of data.out_of_scope.entries()) {
      if (!textList(o?.covers) || o.covers.length === 0) out.push(`out_of_scope ${i + 1}: covers must list the titles ruled out`)
      if (!isText(o?.why)) out.push(`out_of_scope ${i + 1}: needs a why (the owner's rule)`)
    }
  }
  for (const [t, kinds] of trackKinds) if (kinds.size > 1) out.push(`the old track ${t} is mapped to profiles of both kinds (office and hands_on); one kind only`)
  if (data.profiles.some((x) => x?.kind === 'hands_on')) {
    const g = data.gates?.hands_on
    if (!g || typeof g !== 'object') out.push('gates.hands_on is missing, and a hands-on profile needs it')
    else {
      for (const k of ['min_hours_per_week', 'min_hourly_rate_gbp']) if (typeof g[k] !== 'number' || g[k] < 0) out.push(`gates.hands_on.${k} must be a number`)
      if (g.office_min_hourly_rate_gbp !== undefined && (typeof g.office_min_hourly_rate_gbp !== 'number' || g.office_min_hourly_rate_gbp < 0)) out.push('gates.hands_on.office_min_hourly_rate_gbp must be a number')
      for (const k of ['long_hours_min_hours_per_week', 'long_hours_min_hourly_rate_gbp']) if (g[k] !== undefined && (typeof g[k] !== 'number' || g[k] < 0)) out.push(`gates.hands_on.${k} must be a number`)
      if ((g.long_hours_min_hours_per_week === undefined) !== (g.long_hours_min_hourly_rate_gbp === undefined)) out.push('gates.hands_on.long_hours_min_hours_per_week and long_hours_min_hourly_rate_gbp go together')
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
  // Plan 016: a new pack's profiles.json is empty until setup turns a line on, and that is a valid pack.
  const problems = checkProfiles(root, data, { allowEmpty: true })
  if (problems.length) throw new Error(`hj: ${shown} has ${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  return { file, schema: data.schema, gates: data.gates ?? {}, out_of_scope: data.out_of_scope ?? [], profiles: data.profiles, assess: data.assess ?? null }
}

/**
 * Whether a kind of work is this person's career or work for the money, which is how a job in it is scored. The profile's
 * own `aim` says so. Without one, office work is a career, and hands-on work is one for someone who keeps no office work.
 */
export function isCareer(loaded, id) {
  const profile = loaded.profiles.find((x) => x.id === id)
  if (!profile) return false
  if (profile.aim) return profile.aim === 'career'
  return profile.kind === 'office' || !loaded.profiles.some((x) => x.kind === 'office')
}

/** The profiles an old track reads as (one for an office track; the hands-on track splits by role). */
export const fromTrack = (loaded, track) => (track ? loaded.profiles.filter((x) => (x.from_tracks ?? []).includes(track)).map((x) => x.id) : [])

export function profileList(root) {
  return loadProfiles(root).profiles.map((x) => ({ id: x.id, name: x.name, kind: x.kind, covers: x.covers, cv: x.cv, from_tracks: x.from_tracks ?? [] }))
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
  return { ...x, lead_with, steps: KINDS[x.kind], gates: KINDS[x.kind].gates ? loaded.gates.hands_on : null, currency: currencyFor(root) }
}

// ---- A2: routing (Plan 013.5). A posting goes to the profile its own words fit, the title first: a job title the
// profile covers scores TITLE_WORDS; each of its signals found in the title and text scores 1 (a strong signal 2), more
// for repeats up to three times. The text can outweigh the title, so an AI-loaded software posting goes to the software profile
// (owner, 2026-11-26: "it will mostly depend on the jd"). A title the person ruled out routes nowhere. The ranking and
// the words that matched come back, so the agent that decides can say why.
const TITLE_EXACT = 6
const TITLE_WORD = 1
const TITLE_WORD_CAP = 3
const CLOSE = 0.8
const MIN_PICK = 2 // one shared title word alone is not enough to route a posting
const GENERIC = new Set(['senior', 'junior', 'graduate', 'lead', 'principal', 'associate', 'assistant', 'staff', 'head', 'of', 'and', 'the', 'a', 'an', 'for', 'in', 'at', 'to', 'with', 'uk', 'london', 'remote', 'hybrid', 'new', 'grad', 'i', 'ii', 'iii', 'engineer', 'engineering', 'analyst', 'specialist', 'manager', 'officer', 'operative', 'team', 'member'])

const norm = (t) => ` ${String(t ?? '').toLowerCase().replace(/[^a-z0-9+#./ -]+/g, ' ').replace(/[-/]/g, ' ').replace(/\s+/g, ' ').trim()} `
const esc = (w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** How often a word or phrase occurs as whole words (a plural s allowed). */
function count(hay, word) {
  const w = norm(word).trim()
  if (!w) return 0
  const m = hay.match(new RegExp(`(?<![a-z0-9])${esc(w)}s?(?![a-z0-9])`, 'g'))
  return m ? m.length : 0
}
const words = (t) => norm(t).trim().split(' ').filter((w) => w && !GENERIC.has(w))

/** Rank the person's profiles for one posting: { pick, close, out, ranked: [{ id, name, kind, score, title_hits, text_hits }] }. */
export function route(loaded, { title = '', text = '' } = {}) {
  const t = norm(title)
  for (const o of loaded.out_of_scope ?? []) {
    const hit = o.covers.find((c) => count(t, c) > 0)
    if (hit) return { title, pick: null, close: false, out: { matched: hit, why: o.why }, ranked: [] }
  }
  const all = norm(`${title} ${text}`)
  const tw = new Set(words(title))
  const ranked = loaded.profiles.map((x) => {
    const exact = x.covers.filter((c) => count(t, c) > 0)
    const shared = new Set(x.covers.flatMap(words).filter((w) => tw.has(w)))
    const titleScore = exact.length ? TITLE_EXACT : Math.min(shared.size, TITLE_WORD_CAP) * TITLE_WORD
    const text_hits = []
    let textScore = 0
    for (const [list, weight] of [[x.strong_signals ?? [], 2], [x.signals ?? [], 1]]) {
      for (const word of list) {
        const c = count(all, word)
        if (!c) continue
        text_hits.push({ word: norm(word).trim(), count: c, weight })
        textScore += weight * (1 + 0.5 * Math.min(c - 1, 4))
      }
    }
    text_hits.sort((a, b) => b.weight * b.count - a.weight * a.count)
    return { id: x.id, name: x.name, kind: x.kind, score: Math.round((titleScore + textScore) * 10) / 10, title_hits: exact.length ? exact.map((c) => norm(c).trim()) : [...shared], text_hits }
  }).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
  const top = ranked[0]
  if (!top || top.score < MIN_PICK) return { title, pick: null, close: false, out: null, ranked }
  const close = ranked.length > 1 && ranked[1].score > 0 && ranked[1].score >= CLOSE * top.score
  return { title, pick: top.id, close, out: null, ranked }
}

export function asRouteText(r) {
  if (r.out) return `pick: none\n"${r.title}" is ruled out (${r.out.matched}): ${r.out.why}`
  if (!r.pick) return 'pick: none\nno profile fits: nothing in the title or the posting matches a profile; read it and decide, or skip it'
  const lines = [`pick: ${r.pick}${r.close ? ` (close call with ${r.ranked[1].id}: read the posting and decide, and say why)` : ''}`]
  for (const x of r.ranked.filter((y) => y.score > 0).slice(0, 4)) {
    const hits = x.text_hits.slice(0, 6).map((h) => (h.count > 1 ? `${h.word} x${h.count}` : h.word)).join(', ')
    lines.push(`${String(x.score).padStart(5)}  ${x.id.padEnd(10)} ${KIND_WORD[x.kind].padEnd(9)} title: ${x.title_hits.join(', ') || '-'}; text: ${hits || '-'}`)
  }
  return lines.join('\n')
}

const KIND_WORD = { office: 'office', hands_on: 'hands-on' }
const money = (n, currency = null) => moneyIn(Number(n), currency, { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export const asListText = (list) => list.map((x) => `${x.id.padEnd(12)} ${KIND_WORD[x.kind].padEnd(9)} ${x.name}\n  ${x.covers.join(', ')}`).join('\n')

export function asShowText(s, currency = s?.currency ?? null) {
  const steps = s.people === false ? 'the person wants nobody contacted for this work' : s.steps.outreach ? 'hiring manager, outreach and follow-ups, unless the agreed strategy does without' : 'the gates, then the application; people are contacted only when the agreed strategy uses them'
  const lines = [`${s.name} (${s.id}), ${KIND_WORD[s.kind]}: ${steps}`, `covers: ${s.covers.join(', ')}`]
  if (s.gates) {
    const g = s.gates
    const long = g.long_hours_min_hours_per_week !== undefined ? `; ${money(g.long_hours_min_hourly_rate_gbp, currency)} from ${g.long_hours_min_hours_per_week} hours` : ''
    lines.push(`gates: ${g.min_hours_per_week} hours a week or more; ${money(g.min_hourly_rate_gbp, currency)} or more an hour${long}; zero-hour contract: ${g.zero_hour_contract}; a licence the model lacks: ${g.licence === 'skip' ? 'skip' : 'named, not skipped'}`)
  }
  lines.push(`leads with: ${s.lead_with.map((l) => `${l.path}${l.title ? ` (${l.title}${l.employer ? `, ${l.employer}` : ''})` : ''}`).join('; ')}`)
  lines.push(`CV: ${s.cv.join(', ')}`)
  if (s.themes?.length) lines.push(`themes: ${s.themes.join(', ')}`)
  return lines.join('\n')
}

// ---- A3: the hands-on gates (Plan 013.5). The agent reads the facts in the posting (hours a week, the hourly rate or
// a yearly salary, the contract, a licence or ticket it asks for); this decides, the same for every model. An office
// profile has no gates. Each gate is pass, fail or unknown (the posting does not say); a licence the model records as
// missing (a gap object) is "missing", named and not dropped (person rules 16). Ranges: hours count from the top (any
// pattern that reaches the minimum, owner 2026-11-20), the rate from the bottom (the rate the job starts at).
const WEEKS_A_YEAR = 52
const SITES = ['office', 'public', 'industrial']
const ZERO_HOUR = /\bzero[\s\-\u2010-\u2014]*hours?\b|\bzhc\b|\b0[\s\-\u2010-\u2014]*hours?\s+contract/i
// The same contract in other words (Example Co casual cleaner, 2026-11-26: "hours offered on an as-required basis" passed): no
// hours promised (Example Co writes "as‑required" with a non-breaking hyphen). Extra shifts "as required" on top of set hours are not this.
const NO_SET_HOURS = /\bno\s+(?:guaranteed|minimum|fixed|set|contracted)\s+hours\b|\bas[\s\-\u2010-\u2014]+and[\s\-\u2010-\u2014]+when\b|\bhours\b[^.;]{0,30}\bas[\s\-\u2010-\u2014]required\s+basis\b|^\W*casual\b[^.;]*\bas[\s\-\u2010-\u2014]required\b/i
const LICENCE_GENERIC = new Set(['full', 'uk', 'valid', 'clean', 'current', 'licence', 'license', 'licensed', 'ticket', 'card', 'certificate', 'holder', 'required', 'essential', 'a', 'an', 'the', 'with', 'and', 'or', 'of'])

/** A number, or a range "a-b" / "a to b" with a currency sign and commas allowed: { lo, hi }. Throws on anything else. */
export function amount(v, name) {
  if (v === undefined || v === null || v === '') return null
  if (typeof v === 'number' && Number.isFinite(v)) return { lo: v, hi: v }
  const nums = String(v).replace(/[£$€¥,]/g, '').match(/\d+(?:\.\d+)?/g)
  if (!nums || nums.length > 2 || /[a-z]{4,}/i.test(String(v).replace(/\bto\b|\bper\b|\bhours?\b|\ba week\b|\bweek\b|\bhour\b|\bph\b/gi, ''))) {
    throw new Error(`hj: ${name} must be a number or a range such as 16-25, got ${JSON.stringify(v)}`)
  }
  const [a, b = a] = nums.map(Number)
  return { lo: Math.min(a, b), hi: Math.max(a, b) }
}

function licenceGate(root, licence) {
  if (!licence) return { gate: 'licence', result: 'pass', detail: 'the posting asks for no licence or ticket' }
  const want = norm(licence).trim().split(' ').filter((w) => w.length >= 3 && !LICENCE_GENERIC.has(w))
  const model = loadModel(root)
  for (const [id, o] of Object.entries(model.objects ?? {})) {
    if (!id.startsWith('gap/')) continue
    if (filled(model, o)) continue
    const what = norm(o.values?.what ?? '')
    if (want.some((w) => count(what, w) > 0)) {
      return { gate: 'licence', result: 'missing', from: id, detail: `the posting asks for "${licence}"; the model records it as missing (${id}: ${o.values.what})` }
    }
  }
  return { gate: 'licence', result: 'unknown', detail: `the posting asks for "${licence}" and the model has no record of it: ask the owner whether he holds it` }
}

/** The gates of one profile for one posting's facts: { profile, kind, verdict, gates: [{ gate, result, detail, rule, why }] }. */
export function gate(root, id, facts = {}) {
  const currency = currencyFor(root)
  const loaded = loadProfiles(root)
  const x = loaded.profiles.find((p) => p.id === id)
  if (!x) throw new Error(`hj: no profile "${id}"; the profiles are ${loaded.profiles.map((p) => p.id).join(', ')}`)
  if (!KINDS[x.kind].gates) return { profile: id, kind: x.kind, verdict: 'pass', gates: [], note: `${x.name} is an office profile: it has no hours, pay or contract gates` }
  const g = loaded.gates.hands_on
  const why = g.why
  const hours = amount(facts.hours, 'hours')
  const rate = amount(facts.rate, 'rate')
  const salary = amount(facts.salary, 'salary')
  // Person rules 23 (owner, 2026-11-26): offices come first, and an office may pay a little under the line ("yes lower
  // it", "only lower the 14pounds in special scenarios"). The site is the agent's reading of the posting.
  const site = facts.site ? String(facts.site).toLowerCase() : null
  if (site && !SITES.includes(site)) throw new Error(`hj: site must be one of ${SITES.join(', ')}, got ${JSON.stringify(facts.site)}`)
  const out = []

  const hoursRule = `${g.min_hours_per_week} hours a week or more`
  if (!hours) out.push({ gate: 'hours', result: 'unknown', detail: 'the posting does not say how many hours a week', rule: hoursRule, why })
  else {
    const ok = hours.hi >= g.min_hours_per_week
    const shown = hours.lo === hours.hi ? `${hours.hi}` : `${hours.lo} to ${hours.hi}`
    out.push({ gate: 'hours', result: ok ? 'pass' : 'fail', detail: `${shown} hours a week${hours.lo !== hours.hi && ok && hours.lo < g.min_hours_per_week ? ' (the range reaches the minimum)' : ''}`, rule: hoursRule, why })
  }

  const rateRule = `${money(g.min_hourly_rate_gbp, currency)} or more an hour`
  let hourly = rate?.lo ?? null
  let appliedLine = null
  let detail = rate ? `${rate.lo === rate.hi ? money(rate.lo, currency) : `${money(rate.lo, currency)} to ${money(rate.hi, currency)}, counted from ${money(rate.lo, currency)}`} an hour` : null
  if (hourly === null && salary) {
    if (hours) { hourly = salary.lo / (hours.hi * WEEKS_A_YEAR); detail = `${money(salary.lo, currency)} a year over ${hours.hi} hours a week is ${money(hourly, currency)} an hour` }
    else detail = `${money(salary.lo, currency)} a year, but with no hours a week there is no hourly rate`
  }
  const hourlyOut = hourly === null ? null : Math.round(hourly * 100) / 100
  if (hourly === null) out.push({ gate: 'rate', result: 'unknown', detail: detail ?? 'the posting gives no pay', rule: rateRule, why })
  else {
    const r = hourlyOut
    const officeLine = site === 'office' ? g.office_min_hourly_rate_gbp : undefined
    const longHours = g.long_hours_min_hours_per_week
    const longRate = g.long_hours_min_hourly_rate_gbp
    const longPass = longHours !== undefined && longRate !== undefined && hours && hours.hi >= longHours && r >= longRate
    if (r >= g.min_hourly_rate_gbp) { appliedLine = g.min_hourly_rate_gbp; out.push({ gate: 'rate', result: 'pass', detail, rule: rateRule, why }) }
    else if (longPass) { appliedLine = longRate; out.push({ gate: 'rate', result: 'pass', detail: `${detail}, and ${hours.hi} hours a week clears ${money(longRate, currency)} from ${longHours} hours (person rules 16)`, rule: `${rateRule}, or ${money(longRate, currency)} from ${longHours} hours a week`, why }) }
    else if (officeLine !== undefined && r >= officeLine) { appliedLine = officeLine; out.push({ gate: 'rate', result: 'pass', detail: `${detail}, under the line but an office site passes from ${money(officeLine, currency)} (person rules 23)`, rule: `${rateRule}, or ${money(officeLine, currency)} or more at an office`, why }) }
    else { appliedLine = officeLine ?? g.min_hourly_rate_gbp; out.push({ gate: 'rate', result: 'fail', detail, rule: officeLine !== undefined ? `${rateRule}, or ${money(officeLine, currency)} or more at an office` : rateRule, why }) }
  }

  const contractRule = g.zero_hour_contract === 'refuse' ? 'never a zero-hour contract' : 'zero-hour contracts allowed'
  if (!facts.contract) out.push({ gate: 'contract', result: 'unknown', detail: 'the posting does not say what contract', rule: contractRule, why })
  else {
    const named = ZERO_HOUR.test(String(facts.contract)), unset = !named && NO_SET_HOURS.test(String(facts.contract))
    const zero = named || unset
    out.push({ gate: 'contract', result: zero && g.zero_hour_contract === 'refuse' ? 'fail' : 'pass', detail: `"${facts.contract}"${named ? ' is a zero-hour contract' : unset ? ' promises no set hours, a zero-hour contract in other words' : ''}`, rule: contractRule, why })
  }

  out.push({ ...licenceGate(root, facts.licence), rule: g.licence === 'skip' ? 'a licence the model lacks is a skip' : 'a licence the model lacks is named, not a skip', why })

  const has = (r) => out.some((o) => o.result === r)
  const missing = has('missing')
  const verdict = has('fail') || (missing && g.licence === 'skip') ? 'fail' : missing ? 'missing_licence' : has('unknown') ? 'unknown' : 'pass'
  return { profile: id, kind: x.kind, verdict, gates: out, hourly: hourlyOut, line: appliedLine }
}

const VERDICT_WORD = {
  pass: 'every gate passes',
  fail: 'a gate fails: SKIP',
  missing_licence: 'it needs a licence the model records as missing: show it with that fact named',
  unknown: 'the posting leaves a gate open: read it again, or ask the owner',
}

export function asGateText(r) {
  if (!r.gates.length) return `verdict: pass\n${r.note}`
  const lines = [`verdict: ${r.verdict} (${VERDICT_WORD[r.verdict]})`]
  for (const g of r.gates) lines.push(`${g.gate.padEnd(9)} ${g.result.padEnd(8)} ${g.detail}; rule: ${g.rule}`)
  return lines.join('\n')
}

// ---- A4: reading a timeline line as a profile (Plan 013.5). A line written from PROFILE_FROM names its profile; an
// older one is read through its track (one office profile), and where the track splits (the old hands-on track) or is
// missing, through its role title, routed on the title alone. `from` says which: line, track or title.
export function profileOf(loaded, { profile = null, track = null, role = '' } = {}) {
  const kindOf = (id) => loaded.profiles.find((p) => p.id === id)?.kind ?? null
  if (profile && kindOf(profile)) return { profile, kind: kindOf(profile), from: 'line' }
  const cands = fromTrack(loaded, track)
  if (cands.length === 1) return { profile: cands[0], kind: kindOf(cands[0]), from: 'track' }
  const pool = cands.length ? { ...loaded, profiles: loaded.profiles.filter((p) => cands.includes(p.id)) } : loaded
  const r = route(pool, { title: role ?? '', text: '' })
  if (r.pick) return { profile: r.pick, kind: kindOf(r.pick), from: 'title' }
  return cands.length ? { profile: null, kind: kindOf(cands[0]), from: 'track' } : { profile: null, kind: null, from: null }
}

/** Rows (status, role states) with their profile and kind added, read as profileOf reads a line. */
export const withProfiles = (loaded, rows) => rows.map((r) => {
  const p = profileOf(loaded, r)
  return { ...r, profile: p.profile, kind: p.kind, profile_from: p.from }
})

/** The person's profile ids for the timeline's check, or null when the pack has no profiles file. */
export function profileIds(root) {
  if (!existsSync(paths(root).profiles)) return null
  return loadProfiles(root).profiles.map((p) => p.id)
}

// ---- the first session writes the direction (Plan 021) ----
// The person keeps a profile, cuts one, or gives the numbers a hands-on profile's gates need. Nothing here is kept
// without passing the same checks the reader uses.

const PROFILE_BASE = () => ({
  schema: SCHEMA,
  about: 'The kinds of work this person is going for, and what each one sets in motion. Written during onboarding and after.',
  gates: {},
  out_of_scope: [],
  profiles: [],
})

const readProfilesFile = (root) => {
  const file = paths(root).profiles
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) : PROFILE_BASE()
}

const writeProfilesFile = (root, data, { dryRun = false, allowEmpty = false } = {}) => {
  const problems = checkProfiles(root, data, { allowEmpty })
  if (problems.length) throw new Error(`hj profile: the change would break ${display(root, paths(root).profiles)}:\n- ${problems.join('\n- ')}`)
  if (!dryRun) {
    const file = paths(root).profiles
    withLock(file, () => writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`))
  }
  return dryRun || undefined
}

/** A profile the person kept. `profile` is the object as the profiles file holds it (id, name, kind, covers, lead_with...). */
export function addProfile(root, { id, profile, dryRun = false } = {}) {
  if (!id || !profile || profile.id !== id) throw new Error('profile add: the profile object must name the same id it is added under')
  const data = readProfilesFile(root)
  const at = data.profiles.findIndex((x) => x.id === id)
  if (at >= 0) data.profiles[at] = profile
  else data.profiles.push(profile)
  const dry_run = writeProfilesFile(root, data, { dryRun })
  return { file: display(root, paths(root).profiles), id, added: at < 0, changed: at >= 0, count: data.profiles.length, dry_run }
}

/** A profile the person cut. The last one is never cut: the search always has something to aim at. */
export function cutProfile(root, { id, why, dryRun = false } = {}) {
  if (!id) throw new Error('profile cut: name the profile to cut')
  if (typeof why !== 'string' || !why.trim()) throw new Error('profile cut: --why is the person\'s reason')
  const data = readProfilesFile(root)
  const at = data.profiles.findIndex((x) => x.id === id)
  if (at < 0) throw new Error(`profile cut: no profile "${id}"; the profiles are ${data.profiles.map((x) => x.id).join(', ') || 'none'}`)
  if (data.profiles.length <= 1) throw new Error('profile cut: the last profile is not cut; keep one kind of work to aim the search at')
  data.profiles.splice(at, 1)
  const dry_run = writeProfilesFile(root, data, { dryRun })
  return { file: display(root, paths(root).profiles), id, why, count: data.profiles.length, dry_run }
}

/**
 * Set up scoring for a new person from what they want (Plan 048 slice 10): the default lines and their target titles,
 * with pay null until they say what pay they want. It never writes over a setup already there: the one thing it adds to
 * one is the pay, when that was unknown and they have now said it.
 */
export function setupAssess(root, { target_titles, why, pay = null, thresholds = null, title_words_ignored = [], review_from = 70, dryRun = false } = {}) {
  const shown = display(root, paths(root).profiles)
  const data = readProfilesFile(root)
  const had = data.assess ?? null
  const fillsPay = had !== null && had.pay === null && pay !== null
  if (had && !fillsPay) throw new Error(`assess setup: ${shown} already has a scoring setup; nothing was written${had.pay === null ? '. Give pay to add what they want to be paid' : ''}`)
  const next = fillsPay ? { ...had, pay } : {
    version: 1, thresholds: thresholds ?? { apply: 60, maybe: 45 }, pay, target_titles, title_words_ignored, review_from,
    why: typeof why === 'string' ? why.trim() : why,
  }
  const problems = checkAssess(next)
  if (problems.length) throw new Error(`assess setup: nothing written:\n- ${problems.join('\n- ')}`)
  data.assess = next
  writeProfilesFile(root, data, { dryRun, allowEmpty: true })
  const lines = `apply from ${next.thresholds.apply}, maybe from ${next.thresholds.maybe}, review from ${next.review_from}`
  return {
    ok: true, file: shown, assess: next, dry_run: !!dryRun,
    said: `Scoring is set up: ${lines}. ${next.pay ? 'The pay lines are what the person said.' : 'Pay is not known yet, so it is not checked. When they say what pay they want, call this again with pay.'}`,
  }
}

/** The person's assess key (Plan 015): thresholds, pay bands, target titles and review line, on their word. */
export function setAssess(root, { assess, why = null, dryRun = false } = {}) {
  if (!assess || typeof assess !== 'object' || Array.isArray(assess)) throw new Error('assess config: --file must hold the assess object (version, thresholds, pay, target_titles, title_words_ignored, review_from, why)')
  const next = { ...assess, ...(why ? { why: String(why).trim() } : {}) }
  const problems = checkAssess(next)
  if (problems.length) throw new Error(`assess config: the key would be refused:\n- ${problems.join('\n- ')}`)
  const data = readProfilesFile(root)
  data.assess = next
  const dry_run = writeProfilesFile(root, data, { dryRun })
  return { file: display(root, paths(root).profiles), assess: next, dry_run: !!dry_run }
}

/** A profile's covers, less the titles the person rules out (Plan 015 slice 1). */
export function setCovers(root, { id, remove = [], why, dryRun = false } = {}) {
  if (!id) throw new Error('profile covers: name the profile id')
  if (typeof why !== 'string' || !why.trim()) throw new Error('profile covers: --why is the person\'s reason')
  const wanted = [remove].flat().map((x) => String(x).trim()).filter(Boolean)
  if (!wanted.length) throw new Error('profile covers: --remove <title> is the title to take out (repeat it for more)')
  const data = readProfilesFile(root)
  const x = data.profiles.find((p) => p.id === id)
  if (!x) throw new Error(`profile covers: no profile "${id}"; the profiles are ${data.profiles.map((p) => p.id).join(', ') || 'none'}`)
  const key = (t) => String(t).toLowerCase().replace(/\s+/g, ' ').trim()
  const have = new Map(x.covers.map((c) => [key(c), c]))
  const missing = wanted.filter((w) => !have.has(key(w)))
  if (missing.length) throw new Error(`profile covers: "${missing.join('", "')}" ${missing.length === 1 ? 'is' : 'are'} not in covers for ${id} (it covers ${x.covers.join(', ')})`)
  const removed = wanted.map((w) => have.get(key(w)))
  x.covers = x.covers.filter((c) => !removed.includes(c))
  if (!x.covers.length) throw new Error(`profile covers: removing ${removed.join(', ')} would leave ${id} covering nothing; cut the profile instead (hj profile cut)`)
  const dry_run = writeProfilesFile(root, data, { dryRun })
  return { file: display(root, paths(root).profiles), id, removed, covers: x.covers, dry_run: !!dry_run }
}

/** The numbers a hands-on profile's gates need, on the person's word. */
export function setGates(root, { minHours, minRate, zeroHour, licence, officeRate = null, why, dryRun = false } = {}) {
  if (!Number.isFinite(minHours) || minHours < 0) throw new Error('profile gates: --min-hours is the fewest hours a week the person will take')
  if (!Number.isFinite(minRate) || minRate < 0) throw new Error('profile gates: --min-rate is the lowest hourly rate, in the person\'s saved currency')
  if (!['refuse', 'allow'].includes(zeroHour)) throw new Error('profile gates: --zero-hour must be refuse or allow')
  if (!['name_missing', 'skip'].includes(licence)) throw new Error('profile gates: --licence must be name_missing or skip')
  if (typeof why !== 'string' || !why.trim()) throw new Error('profile gates: --why is the person\'s own words')
  const data = readProfilesFile(root)
  data.gates = { ...(data.gates ?? {}), hands_on: { min_hours_per_week: minHours, min_hourly_rate_gbp: minRate, ...(Number.isFinite(officeRate) ? { office_min_hourly_rate_gbp: officeRate } : {}), zero_hour_contract: zeroHour, licence, why: why.trim() } }
  const dry_run = writeProfilesFile(root, data, { dryRun, allowEmpty: true })
  return { file: display(root, paths(root).profiles), gates: data.gates.hands_on, dry_run }
}
