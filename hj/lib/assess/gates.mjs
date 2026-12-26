// Plan 015 slice 7: the gates, in order, with every flagged sentence resolved.
//
// Out of scope, right to work (the posting and the form), place against the person's places, the shared hands-on gates for a
// stopgap, and the seniority check for a career role. A fail stops at SKIP and names its sentence. An unknown hands-on gate
// goes into the open questions. Every right-to-work flag needs the agent's resolution, with the bank entry behind it.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from '../root.mjs'
import { loadProfiles, route, gate } from '../profile.mjs'
import { get, loadModel } from '../model.mjs'
import { postingGates, rightToWorkDates } from '../gates.mjs'

// 033 owner day (OCS Rapid Response Cleaner: "Employment type: Fixed Term Contract" was read as no contract): when the
// facts leave the contract out, the advert's own labelled line says it.
// A full-time post with no hours number clears the 20-hour minimum; it is read as 30 hours a week, never the 35 that
// would open the long-hours rate line on a guess.
export const FULL_TIME_HOURS = 30
export function fullTimeWords(text) {
  const t = String(text ?? '')
  return /\bfull[\s\-\u2010-\u2014]*time\b/i.test(t) && !/\bpart[\s\-\u2010-\u2014]*time\b/i.test(t)
}

export function labelledContract(text) {
  const m = String(text ?? '').match(/^\s*(?:employment|contract|job|position)\s+type\s*:\s*(.+?)\s*$/im)
  return m && m[1] && !/^(?:n\/?a|not (?:stated|specified)|unknown)$/i.test(m[1]) ? m[1].slice(0, 120) : null
}
import { seniorityCheck } from '../seniority.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'
import { normalise } from './facts.mjs'
import { countryFor } from '../place.mjs'

const countryAliases = (country) => {
  const words = String(country ?? '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  return [...new Set([country.toLowerCase(), words.map((w) => w[0]).join('').toLowerCase()])].filter((x) => x.length >= 2)
}
const inCountry = (text, country) => {
  const t = String(text ?? '').toLowerCase()
  return countryAliases(country).some((a) => new RegExp(`(^|[^a-z])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(t))
}

const range = (v) => v === null || v === undefined ? undefined : typeof v === 'number' ? String(v) : v.lo === v.hi ? String(v.lo) : v.lo + '-' + v.hi
// Plan 032 S4: the facts shape grew a workplace kind (office, public, industrial, hybrid, remote) and a location city;
// the older shape kept the workplace as one value (on-site, hybrid, remote) and the city under place. Read both.
const WORKPLACE_KIND = Object.freeze({ office: 'on-site', public: 'on-site', industrial: 'on-site', 'on-site': 'on-site', hybrid: 'hybrid', remote: 'remote' })
const WORKPLACE_VALUE = Object.freeze({ 'on-site': 'on-site', office: 'on-site', public: 'on-site', industrial: 'on-site', hybrid: 'hybrid', remote: 'remote' })

function workplaceOf(facts) {
  const w = facts?.workplace
  if (!w) return null
  if (typeof w.kind === 'string' && WORKPLACE_KIND[w.kind]) return WORKPLACE_KIND[w.kind]
  if (typeof w.value === 'string' && WORKPLACE_VALUE[w.value]) return WORKPLACE_VALUE[w.value]
  return null
}

function cityOf(facts) {
  return facts?.location?.city ?? facts?.place?.city ?? facts?.workplace?.city ?? null
}

// A listed place matches the city exactly, or is a place word inside a fuller city ("Exampletown, Old Town" includes Exampletown).
const isListed = (places, city) => Boolean(city) && places.some((p) => {
  const a = normalise(p), b = normalise(city)
  return Boolean(a) && (a === b || b.includes(a))
})
const locationText = (facts) => [
  facts?.location?.city, facts?.location?.quote,
  facts?.place?.city, facts?.place?.quote,
  facts?.workplace?.city, facts?.workplace?.quote,
].filter(Boolean).join(' ')

function licenceOf(facts) {
  const texts = [...(facts.requirements ?? []), ...(facts.duties ?? [])].map((x) => x.text ?? '')
  return texts.find((t) => /\b(driving licence|driving license|full uk driving|sia|door supervisor|security licence|licence|license|ticket|certificate)\b/i.test(t)) ?? null
}

function resolveFlags(rtw, resolutions) {
  const list = Array.isArray(resolutions) ? resolutions : []
  const out = []
  for (const g of rtw.gates.filter((x) => x.result === 'flag')) {
    const found = list.find((r) => normalise(r?.sentence) === normalise(g.sentence))
    if (!found) throw new Error('gates: this flagged sentence is unresolved: "' + g.sentence + '"\n  resolve it with { "sentence": "...", "decision": "pass" or "fail", "why": "...", "bank": "question/..." }')
    if (!['pass', 'fail'].includes(found.decision)) throw new Error('gates: the resolution for "' + g.sentence + '" needs decision pass or fail')
    if (!found.why || !String(found.why).trim()) throw new Error('gates: the resolution for "' + g.sentence + '" needs a why')
    out.push({ ...g, result: found.decision, resolved: { decision: found.decision, why: found.why, bank: found.bank ?? null } })
  }
  for (const r of list) {
    const hit = rtw.gates.some((g) => normalise(g.sentence) === normalise(r.sentence))
    if (!hit) throw new Error('gates: the resolution names a sentence the posting gates did not flag: "' + r.sentence + '"')
  }
  return out
}

/** Every gate for one role, as data for gates.json. Refuses while a right-to-work flag is unresolved. */
export function gatesOf(root, appId, { resolutions = [], today = new Date().toISOString().slice(0, 10) } = {}) {
  const role = join(paths(root).applications, appId)
  const facts = JSON.parse(readFileSync(join(role, 'assess', 'facts.json'), 'utf8')).data
  const cls = JSON.parse(readFileSync(join(role, 'assess', 'class.json'), 'utf8')).data.class
  const profiles = loadProfiles(root)
  const model = loadModel(root)
  const places = get(root, 'preference/location.places').value ?? []
  const formFile = join(role, 'assess', 'form.md')
  const form = existsSync(formFile) ? readFileSync(formFile, 'utf8') : null
  const gates = []
  const open = []
  let stopped_at = null
  const add = (gate, result, detail, extra = {}) => gates.push({ gate, result, detail, ...extra })

  const out = route(profiles, { title: facts.title, text: '' }).out
  if (out) { add('out_of_scope', 'fail', 'the title is ruled out (' + out.matched + '): ' + out.why, { rule: 'out_of_scope in campaign/profiles.json' }); stopped_at = 'out_of_scope' }
  else add('out_of_scope', 'pass', 'the title is not ruled out')

  if (!stopped_at) {
    const rtw = postingGates([readFileSync(join(role, 'posting.md'), 'utf8'), form ?? ''].join('\n'), rightToWorkDates((path) => get(root, path), today))
    let resolved = []
    if (rtw.verdict === 'fail') {
      const first = rtw.gates.find((g) => g.result === 'fail')
      add('right_to_work', 'fail', first.sentence, { sentence: first.sentence, rule: first.rule })
      stopped_at = 'right_to_work'
    } else if (rtw.gates.length) {
      resolved = resolveFlags(rtw, resolutions)
      for (const g of resolved) {
        add('right_to_work', g.result, g.sentence, { sentence: g.sentence, rule: g.rule, resolved: g.resolved })
        if (g.result === 'fail') { stopped_at = 'right_to_work'; break }
      }
    } else add('right_to_work', 'pass', 'nothing in the posting or the form asks about right to work, clearance, residence, nationality or a term past the end date')
  }

  if (!stopped_at) {
    const city = cityOf(facts)
    const wp = workplaceOf(facts)
    const country = countryFor(root)
    const remoteOk = wp === 'remote' && (inCountry(locationText(facts), country) || places.some((p) => isListed([p], city)))
    const ok = ((wp === 'on-site' || wp === 'hybrid') && isListed(places, city)) || remoteOk
    if (ok) add('place', 'pass', (wp === 'remote' ? `remote in ${country || 'your country'}` : wp + ' in ' + city + ', a listed place'))
    else if (!wp || (!city && wp !== 'remote')) { add('place', 'fail', `the facts do not say ${!wp ? 'whether this is on-site, hybrid or remote (workplace.value)' : 'which town or city it is in (place.city)'}; add it from the advert with assess_facts, then run the gates again`); stopped_at = 'place' }
    else { add('place', 'fail', wp + (city ? ' in ' + city : '') + ' is not one of the person\'s places (' + places.join(', ') + ') and is not remote in ' + (country || 'the country')); stopped_at = 'place' }
  }

  let seniority = null
  let stopgap = null
  if (!stopped_at) {
    if (cls === 'operator' || cls === 'hands-on') {
      const profile = profiles.profiles.find((p) => p.kind === 'hands_on')
      if (profile) {
        const r = gate(root, profile.id, {
          // Full time stands in for the hours only beside an hourly rate: under a yearly salary a guessed week would
          // make up the hourly rate, so there the hours stay a question.
          hours: range(facts.hours?.per_week) ?? (facts.pay?.unit !== 'year' && (fullTimeWords(facts.hours?.text) || fullTimeWords(readFileSync(join(role, 'posting.md'), 'utf8'))) ? String(FULL_TIME_HOURS) : undefined),
          rate: facts.pay?.unit === 'hour' && facts.pay?.min !== null ? range({ lo: facts.pay.min, hi: facts.pay.max ?? facts.pay.min }) : undefined,
          salary: facts.pay?.unit === 'year' && facts.pay?.min !== null ? range({ lo: facts.pay.min, hi: facts.pay.max ?? facts.pay.min }) : undefined,
          contract: facts.contract?.quote ?? (facts.contract?.value && facts.contract.value !== 'unknown' ? facts.contract.value : null) ?? labelledContract(readFileSync(join(role, 'posting.md'), 'utf8')) ?? undefined,
          licence: licenceOf(facts),
          site: facts.workplace?.site ?? undefined,
        })
        stopgap = { profile: profile.id, hourly: r.hourly ?? null, line: r.line ?? null }
        for (const g of r.gates) {
          add(g.gate, g.result, g.detail, { rule: g.rule, why: g.why })
          // Plan 039 control: a licence the model lacks is a named 'missing' fail at the profile gate (person rule 16);
          // the assess chain must stop at it, not read it as a pass and let the score carry on.
          if (g.result === 'missing' && !stopped_at) stopped_at = g.gate
          if (g.result === 'unknown') open.push(g.gate === 'hours' ? 'how many paid hours a week?' : g.gate === 'rate' ? 'what is the hourly rate?' : g.gate === 'contract' ? 'what contract is it?' : g.gate === 'licence' ? 'what licence or ticket does it ask for?' : 'what does the ' + g.gate + ' gate need?')
        }
        seniority = null
      } else add('stopgap', 'unknown', 'no hands-on profile is kept, so the shared hands-on lines cannot be read')
    } else {
      const picked = route(profiles, { title: facts.title, text: readFileSync(join(role, 'posting.md'), 'utf8') }).pick
      const profile = profiles.profiles.find((p) => p.id === picked && p.kind === 'office') ?? profiles.profiles.find((p) => p.kind === 'office')
      if (profile) {
        seniority = seniorityCheck({ text: readFileSync(join(role, 'posting.md'), 'utf8'), title: facts.title }, model, profile)
        add('seniority', seniority.result, 'asked ' + (seniority.asked ?? 'no') + ' years, has ' + seniority.has + ' for ' + profile.id + (seniority.sentence ? ': ' + seniority.sentence : ''), { rule: 'Plan 014 S5: it feeds the cost part, never a SKIP', seniority })
      }
    }
  }

  const failed = gates.some((g) => g.result === 'fail' || g.result === 'missing')
  const unknown = gates.some((g) => g.result === 'unknown')
  return {
    verdict: failed ? 'fail' : unknown ? 'unknown' : 'pass',
    stopped_at,
    gates,
    open_questions: open,
    seniority,
    stopgap,
    form: form ? 'read' : 'not read',
    places,
  }
}

/** Runs the gates and writes gates.json, after facts and class. */
export function saveGates(root, appId, { resolutions = [], by = 'agent', model = null, dryRun = false, today = new Date().toISOString().slice(0, 10) } = {}) {
  const chain = readChain(root, appId)
  requireStep(chain, 'facts')
  requireStep(chain, 'class')
  const data = gatesOf(root, appId, { resolutions, today })
  const r = writeRecord(root, appId, 'gates', data, { by, model, dryRun })
  return { ...r, data }
}

export function asGatesText(r) {
  const d = r.data
  const lines = [r.dry_run ? 'dry run: would write gates.json; nothing written' : 'wrote ' + r.file + ': ' + d.verdict + (d.stopped_at ? ' (stopped at ' + d.stopped_at + ')' : ''), '  form: ' + d.form]
  for (const g of d.gates) lines.push('  ' + g.result.padEnd(8) + g.gate.padEnd(15) + ' ' + g.detail)
  for (const q of d.open_questions) lines.push('  open: ' + q)
  return lines.join('\n')
}
