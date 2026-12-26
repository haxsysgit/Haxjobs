// Plan 015 slice 9: the score, computed from the records and the person's own weights.
//
// Career (and uncertain scored as career): E evidence, S step, P pay, Q employer, K cost. Stopgap (operator and hands-on
// work this person does for the money, see isCareer): R rate, T site, H shift, W hours, Q employer, K cost. Every part keeps its points, the facts it came from and its why.
// The verdict is SKIP on any gate or legitimacy fail or a gig or scam class, at most MAYBE for uncertain, else the
// person's thresholds; a role below them that passes every gate but has open questions is a MAYBE, not a SKIP.
// Plan 037 S0: a clear route-kind mismatch on the evidence profile is reported as profile_mismatch; commit refuses it.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { paths } from '../root.mjs'
import { isCareer, loadProfiles } from '../profile.mjs'
import { get } from '../model.mjs'

const OPEN_MARGIN = 10
import { writeRecord, readChain, requireStep } from './records.mjs'
import { normalise } from './facts.mjs'
import { routeKind, kindMismatch, mismatchText } from './evidence.mjs'
import { currencyFor } from '../place.mjs'
import { moneyIn } from '../place-format.mjs'

const MAX = {
  career: { E: 35, S: 25, P: 15, Q: 10, K: 0 },
  stopgap: { R: 30, T: 20, H: 25, W: 10, Q: 10, K: 0 },
}
const mins = (t) => { const m = /^(\d{2}):(\d{2})$/.exec(String(t)); return m ? Number(m[1]) * 60 + Number(m[2]) : null }
const inRange = ([s, e], [rs, re]) => {
  if (s <= e) return rs <= re ? s >= rs && e <= re : (s >= rs && e <= 1440) || (s >= 0 && e <= re)
  return rs > re && s >= rs && e <= re
}
const overlaps = ([s, e], [rs, re]) => (rs <= re ? s < re && e > rs : s < re || e > rs || (s >= rs && e <= 1440))
const late = ([s, e]) => e > 1200 || s < 300 || s >= 1200
const perWeek = (v) => (typeof v === 'number' ? v : v && typeof v === 'object' ? v.hi : null)

function titleWords(title, ignored) {
  const skip = new Set(ignored.map((x) => normalise(x)))
  return normalise(title).replace(/[^a-z0-9+#. ]+/g, ' ').split(' ').filter((w) => w && !skip.has(w))
}
export function stepPoints(facts, assess, profiles) {
  const t = normalise(facts.title)
  const targets = (assess.target_titles ?? []).map(normalise)
  const careers = profiles.profiles.filter((p) => isCareer(profiles, p.id))
  const covers = careers.flatMap((p) => p.covers ?? []).map(normalise)
  if (targets.includes(t)) return { points: 25, why: 'the title is one of the person\'s target titles' }
  if (covers.includes(t)) return { points: 15, why: 'the title is one this person is going for' }
  const mine = new Set(titleWords(facts.title, assess.title_words_ignored ?? []))
  const theirs = new Set([...(assess.target_titles ?? []), ...careers.flatMap((p) => p.covers ?? [])].flatMap((x) => titleWords(x, assess.title_words_ignored ?? [])))
  if ([...mine].some((w) => theirs.has(w))) return { points: 8, why: 'the title shares a word with a target title or a cover' }
  return { points: 0, why: 'the title shares nothing with the target titles or the covers' }
}
export function payPoints(facts, assess, currency = null) {
  const pay = facts.pay ?? {}
  if (pay.min === null || pay.min === undefined) return { points: 0, why: 'the pay is unknown', unknown: true }
  const band = assess?.pay
  if (!band) return { points: 0, why: 'the person has not said what pay they want, so pay was not checked', unknown: true, band_unknown: true }
  let yearly = null
  if (pay.unit === 'year') yearly = pay.min
  else if (pay.unit === 'hour') yearly = pay.min * (perWeek(facts.hours?.per_week) ?? 37.5) * 52
  if (yearly === null) return { points: 0, why: 'the pay has no unit the score can read', unknown: true }
  if (yearly >= band.target_min) return { points: 15, why: `${moneyIn(Math.round(yearly), currency)} a year is at or over ${moneyIn(band.target_min, currency)}` }
  if (yearly >= band.acceptable_min) return { points: 10, why: `${moneyIn(Math.round(yearly), currency)} a year is over the acceptable ${moneyIn(band.acceptable_min, currency)}` }
  return { points: 5, why: `${moneyIn(Math.round(yearly), currency)} a year is under the acceptable ${moneyIn(band.acceptable_min, currency)}` }
}
function employerPoints(facts, legitimacy) {
  const confirmed = (legitimacy.rules ?? []).find((r) => r.id === 'employer_unconfirmed')?.result === 'pass'
  const rating = facts.reviews?.rating ?? null
  const count = facts.reviews?.count ?? null
  if (confirmed && rating !== null && rating >= 3.8 && count !== null && count >= 10) return { points: 10, why: 'the employer is confirmed and reviews are ' + rating + ' from ' + count }
  if (confirmed && (rating === null || (rating >= 3.0 && rating < 3.8))) return { points: 5, why: confirmed ? 'the employer is confirmed' + (rating === null ? ' with no reviews' : ' with reviews ' + rating) : '' }
  return { points: 2, why: confirmed ? 'reviews are under 3.0' : 'the employer is not confirmed' }
}
export function costItems(facts, legitimacy, gates, { stopgap = false, prefs = {} } = {}) {
  const items = []
  if (['open', 'required'].includes(facts.travel_away?.value)) items.push({ id: 'travel', points: -5, why: 'travel away is ' + facts.travel_away.value })
  if (stopgap) {
    const held = prefs.held ?? facts.preference?.shifts?.held ?? []
    const hours = perWeek(facts.hours?.per_week)
    const shifts = (facts.schedule?.shifts ?? []).map((s) => [mins(s[0]), mins(s[1])])
    if (hours !== null && hours < 35 && shifts.some((s) => held.some((h) => overlaps(s, [mins(h.shift?.[0]), mins(h.shift?.[1])])))) items.push({ id: 'held', points: -5, why: 'a shift overlaps the shift already held, and the hours are under 35' })
  } else {
    const preferred = (prefs.preferred ?? facts.preference?.shifts?.preferred ?? []).map((s) => [mins(s[0]), mins(s[1])])
    const shifts = (facts.schedule?.shifts ?? []).map((s) => [mins(s[0]), mins(s[1])])
    if (shifts.length && preferred.length && shifts.every((s) => !preferred.some((p) => inRange(s, p))) && shifts.some(late)) items.push({ id: 'shift', points: -5, why: 'every shift is outside the preferred ones and a late shift is among them' })
    if (facts.contract?.value === 'fixed-term') items.push({ id: 'contract', points: -5, why: 'the contract is fixed-term' })
    if (gates?.seniority?.result === 'fail') items.push({ id: 'seniority', points: -5, why: 'the seniority screen fails' })
  }
  const total = Math.max(-15, items.reduce((a, x) => a + x.points, 0))
  return { items, points: total }
}
export function shiftPoints(facts, prefs = {}) {
  const shifts = (facts.schedule?.shifts ?? []).map((s) => [mins(s[0]), mins(s[1])]).filter((s) => s[0] !== null && s[1] !== null)
  if (!shifts.length) return { points: 8, why: 'no shift is quoted' }
  const preferred = (prefs.preferred ?? facts.preference?.shifts?.preferred ?? []).map((s) => [mins(s[0]), mins(s[1])])
  const inside = shifts.filter((s) => preferred.some((p) => inRange(s, p)))
  if (inside.length === shifts.length) return { points: 25, why: 'every shift is inside the preferred ones' }
  if (shifts.every(([s, e]) => s <= e && s >= 480 && e <= 1080)) return { points: 15, why: 'every shift is a day shift inside 08:00 to 18:00' }
  if (inside.length) return { points: 10, why: 'a rota mixes preferred and late shifts' }
  if (shifts.every(late)) return { points: 0, why: 'every shift is late' }
  return { points: 10, why: 'the shifts are neither all preferred nor all late' }
}
export function hoursPoints(facts) {
  const h = perWeek(facts.hours?.per_week)
  if (h === null) return { points: 4, why: 'the paid hours a week are unknown', unknown: true }
  if (h >= 35) return { points: 10, why: h + ' hours a week' }
  if (h >= 30) return { points: 7, why: h + ' hours a week' }
  if (h >= 20) return { points: 4, why: h + ' hours a week' }
  return { points: 0, why: h + ' hours a week is under 20' }
}

/** SHA-256 of the person's assess key, so a score says which weights it used. */
export function weightsVersion(assess) { return createHash('sha256').update(JSON.stringify(assess)).digest('hex') }

/** The score for one role, from its records and the person's assess key. Throws when a record it needs is not ok. */
export function scoreOf(root, appId) {
  const currency = currencyFor(root)
  const chain = readChain(root, appId)
  for (const step of ['facts', 'legitimacy', 'class', 'gates', 'evidence']) requireStep(chain, step)
  const role = join(paths(root).applications, appId)
  const read = (f) => JSON.parse(readFileSync(join(role, 'assess', f), 'utf8')).data
  const facts = read('facts.json'), legitimacy = read('legitimacy.json'), cls = read('class.json'), gates = read('gates.json'), evidence = read('evidence.json')
  const second = facts.needs_second?.length ? (requireStep(chain, 'second'), read('second.json')) : null
  const profiles = loadProfiles(root)
  const assess = profiles.assess
  if (!assess) throw new Error('score: the person has no assess key; run assess_setup first (or hj assess config)')
  const prefs = get(root, 'preference/shifts').value ?? {}
  // Plan 037 S0: a stale or hand-written evidence profile of the wrong kind cannot slip past the score silently.
  const routed = routeKind(profiles, { title: facts.title, text: readFileSync(join(role, 'posting.md'), 'utf8') })
  const profile_mismatch = kindMismatch(routed, { profile: evidence.profile, kind: evidence.kind }, profiles)
  // Plan 048: hands-on work is a stopgap only for someone going for something else. For a chef it is the career.
  const stopgap = (cls.class === 'operator' || cls.class === 'hands-on') && !isCareer(profiles, evidence.profile)
  const kind = stopgap ? 'stopgap' : 'career'
  const parts = {}
  if (stopgap) {
    const g = gates.stopgap ?? {}
    const rateGate = (gates.gates ?? []).find((x) => x.gate === 'rate')
    const r = g.hourly !== null && g.hourly !== undefined && g.line !== null && g.line !== undefined && rateGate?.result === 'pass'
    parts.R = r ? { points: Math.min(30, Math.round(10 + 5 * (g.hourly - g.line))), why: `${moneyIn(g.hourly, currency)} an hour against the ${moneyIn(g.line, currency)} line` } : { points: 0, why: 'the rate gate is unknown' }
    const site = facts.workplace?.site
    const t = site === 'office' ? 20 : site === 'public' ? 12 : site === 'industrial' ? 5 : 5
    parts.T = { points: t, why: 'the site is ' + (site ?? 'unknown') }
    parts.H = shiftPoints(facts, prefs)
    parts.W = hoursPoints(facts)
    parts.Q = employerPoints(facts, legitimacy)
    const k = costItems(facts, legitimacy, gates, { stopgap: true, prefs })
    parts.K = { points: k.points, why: k.items.length ? k.items.map((x) => x.why).join('; ') : 'no cost item', items: k.items }
  } else {
    const reqs = (evidence.requirements ?? []).filter((x) => !x.floor)
    const n = reqs.length
    const sum = reqs.reduce((a, x) => a + (x.state === 'met' ? 1 : x.state === 'partial' ? 0.5 : 0), 0)
    parts.E = { points: n ? Math.round(35 * sum / n) : 10, why: n ? sum + ' of ' + n + ' non-floor requirements answered' : 'no requirement to answer' }
    parts.S = stepPoints(facts, assess, profiles)
    parts.P = payPoints(facts, assess, currency)
    parts.Q = employerPoints(facts, legitimacy)
    const k = costItems(facts, legitimacy, gates, { prefs })
    parts.K = { points: k.points, why: k.items.length ? k.items.map((x) => x.why).join('; ') : 'no cost item', items: k.items }
  }
  const total = Math.max(0, Math.min(100, Object.values(parts).reduce((a, x) => a + x.points, 0)))
  const gateFail = gates.verdict === 'fail' || (gates.gates ?? []).some((g) => g.result === 'fail' && g.gate !== 'seniority')
  const legFail = legitimacy.verdict === 'fail' || ['gig', 'scam'].includes(cls.class)
  let verdict
  if (gateFail || legFail) verdict = 'SKIP'
  else if (cls.class === 'uncertain') verdict = total >= assess.thresholds.maybe ? 'MAYBE' : 'SKIP'
  else verdict = total >= assess.thresholds.apply ? 'APPLY' : total >= assess.thresholds.maybe ? 'MAYBE' : 'SKIP'
  const open = [...new Set([...(gates.open_questions ?? []), ...(parts.P?.unknown ? [parts.P.band_unknown ? 'what pay would the person accept?' : 'what is the pay?'] : []), ...(parts.W?.unknown ? ['how many paid hours a week?'] : []), ...(parts.E?.points === 10 && !(evidence.requirements ?? []).length ? ['the posting gives no requirements to match'] : [])])]
  // 033 owner day (person rules 7 and 16: SKIP is for the hard gates, fit is generous, missing information is a question):
  // a role that passes every gate and falls short only while it has open questions is a MAYBE, so the owner sees it with
  // the questions instead of finding it in the bin.
  // Only near the line (within OPEN_MARGIN points), where the answers could carry it over; far below it stays a SKIP.
  if (verdict === 'SKIP' && !gateFail && !legFail && open.length && total >= assess.thresholds.maybe - OPEN_MARGIN) verdict = 'MAYBE'
  return {
    class: cls.class, profile: evidence.profile, kind, profile_mismatch,
    score: total, verdict, parts, weights_version: weightsVersion(assess),
    review_required: verdict === 'APPLY' && total >= assess.review_from,
    open_questions: open,
    gate_fail: gateFail, legitimacy_fail: legFail,
  }
}

/** Computes and writes score.json, after every step before it. */
export function saveScore(root, appId, { by = 'agent', model = null, dryRun = false } = {}) {
  const data = scoreOf(root, appId)
  const r = writeRecord(root, appId, 'score', data, { by, model, dryRun })
  return { ...r, data }
}

export function asScoreText(r) {
  const d = r.data
  const lines = [r.dry_run ? 'dry run: would write score.json; nothing written' : 'wrote ' + r.file + ': ' + d.verdict + ' ' + d.score + ' (' + d.class + ', profile ' + d.profile + ')']
  if (d.profile_mismatch) lines.push('  warning: ' + mismatchText(d.profile_mismatch) + '; redo hj assess evidence before commit')
  for (const [k, v] of Object.entries(d.parts)) lines.push('  ' + k.padEnd(2) + ' ' + String(v.points).padStart(3) + '  ' + v.why)
  for (const q of d.open_questions) lines.push('  open: ' + q)
  if (d.review_required) lines.push('  a fresh review is required: hj assess review ' + r.record?.app_id)
  return lines.join('\n')
}
