// Plan 015 slice 6: legitimacy, the employer and the advert checked before the work is weighed.
//
// Every rule returns pass, flag or fail with its evidence. A fail is a SKIP: a gig platform or gig terms make the class
// gig, a messaging recruit or too-good pay make it scam. A flag is carried into the case against. The employer check reads
// the same source check (hj source check) the campaign already uses.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { loadProfiles } from '../profile.mjs'
import { checkSavedPosting, checkSource, normaliseName } from '../source.mjs'
import { writeRecord, readChain, requireStep } from './records.mjs'
import { postingBody } from './facts.mjs'
import { currencyFor } from '../place.mjs'
import { moneyIn } from '../place-format.mjs'

const GIG = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'data', 'assess', 'gig-platforms.json'), 'utf8'))
const GIG_RULES = new Set(['gig_platform', 'gig_terms'])
const SCAM_RULES = new Set(['messaging_recruit', 'fee', 'pay_too_good'])

const domainOf = (d) => String(d ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '')

/** The platform this employer is, by its own name, domain or board; null when it is not one. */
export function gigPlatform(employer = {}) {
  const name = normaliseName(employer.name)
  const domain = domainOf(employer.domain)
  const board = String(employer.board ?? '').toLowerCase()
  for (const p of GIG.platforms) {
    if (name && [p.name, ...(p.aliases ?? [])].some((x) => normaliseName(x) === name)) return { platform: p, how: 'name' }
    if (domain && (p.domains ?? []).some((d) => domain === d || domain.endsWith('.' + d))) return { platform: p, how: 'domain' }
    if (board && (p.boards ?? []).some((b) => board === b || board === b.replace(/^[a-z]+:/, '') || board.endsWith(':' + b.replace(/^[a-z]+:/, '')))) return { platform: p, how: 'board' }
  }
  return null
}

/** How many platform words the terms or contract quote carries. */
export function gigTerms(facts = {}) {
  const text = [facts.terms_quote, facts.contract?.quote].filter(Boolean).join(' ').toLowerCase()
  return GIG.terms.filter((t) => text.includes(t))
}

/** A messaging app named beside apply, contact or message. */
export function messagingRecruit(text) {
  const t = String(text ?? '')
  if (/wa\.me\/|t\.me\//i.test(t)) return t.match(/wa\.me\/\S+|t\.me\/\S+/i)[0]
  const near = t.match(/\b(send|message|contact|reach|apply|text|dm|chat|whatsapp us)\b[^.\n?]{0,40}\b(?:on|via|through|by|to)?\s*(whats\s?app|telegram|signal)\b/i)
  if (near) return near[0]
  const handle = t.match(/\b(whats\s?app|telegram|signal)\b[^.\n]{0,25}(\+?\d[\d ()-]{8,}\d|@[A-Za-z0-9_]{3,})/i)
  return handle ? handle[0] : null
}

function payRule(facts, assess, currency = null) {
  const band = assess?.pay
  const pay = facts?.pay ?? {}
  const entry = facts?.entry_bar?.value
  if (!band || pay.min === null || pay.min === undefined) return null
  if (pay.unit === 'hour' && pay.min > band.too_good_hourly && entry === 'none') return { result: 'fail', evidence: `${moneyIn(pay.min, currency)} an hour is over the ${moneyIn(band.too_good_hourly, currency)} too-good line, with no entry bar` }
  if (pay.unit === 'year' && pay.min > 1.5 * band.target_max && (entry === 'none' || entry === 'low')) return { result: 'flag', evidence: `${moneyIn(pay.min, currency)} a year is over 1.5 times the ${moneyIn(band.target_max, currency)} target maximum, with an entry bar of ${entry}` }
  return null
}

async function employerRule(employer, { where, fetchImpl, today, sourceCheck }) {
  if (!employer?.name) return { result: 'flag', evidence: 'the facts name no employer' }
  try {
    const r = await sourceCheck(where, employer.name, { website: employer.domain ? 'https://' + domainOf(employer.domain) : undefined, fetchImpl, today })
    const v = r.verified ?? r
    const ch = v.companies_house ?? {}
    if (v.site_names_company === false) return { result: 'flag', evidence: 'the employer\'s website does not name the registered company (' + (r.reasons ?? []).join('; ') + ')' }
    if (ch.found_by === 'name' && (ch.other_exact_matches ?? 0) > 0) return { result: 'flag', evidence: 'the name matches ' + (ch.other_exact_matches + 1) + ' Companies House entries and was found by name, not by the site (' + (ch.name ?? employer.name) + ')' }
    return { result: 'pass', evidence: 'the source check answered ' + (r.verdict ?? 'unknown') + (ch.name ? ' (' + ch.name + ')' : '') }
  } catch (err) {
    return { result: 'flag', evidence: 'the source check could not run: ' + err.message }
  }
}

/** Every legitimacy rule for one role, as { verdict, class_hint, rules, failed, flags }. */
export async function legitimacyOf(root, appId, { fetchImpl = fetch, sourceCheck = checkSource, today = new Date().toISOString().slice(0, 10) } = {}) {
  const p = paths(root)
  const facts = JSON.parse(readFileSync(join(p.applications, appId, 'assess', 'facts.json'), 'utf8')).data
  const assess = loadProfiles(root).assess
  if (!assess) throw new Error('legitimacy: the person has no assess key in their profiles; run assess_setup first (or hj assess config)')
  const rules = []
  let posting = null
  try { posting = checkSavedPosting({ applications: p.applications, timeline: p.timeline, sites: p.sites }, appId, { today }) } catch (err) { posting = { verdict: 'plausible', rules: [], evidence: [err.message] } }
  const postedResult = posting.verdict === 'suspect' ? 'fail' : posting.rules?.length ? 'flag' : 'pass'
  rules.push({ id: 'posting_rules', result: postedResult, evidence: (posting.evidence ?? []).join('; ') || 'the posting check found nothing' })
  const gig = gigPlatform(facts.employer)
  rules.push({ id: 'gig_platform', result: gig ? 'fail' : 'pass', evidence: gig ? 'the employer is ' + gig.platform.name + ' (by ' + gig.how + ')' : 'the employer is not one of the AI-training gig platforms' })
  const terms = gigTerms(facts)
  rules.push({ id: 'gig_terms', result: terms.length >= 2 ? 'fail' : terms.length === 1 ? 'flag' : 'pass', evidence: terms.length ? 'gig terms in the contract or terms quote: ' + terms.join(', ') : 'no gig-platform terms in the contract or terms quote' })
  const msg = messagingRecruit(facts.contact_quote) ?? messagingRecruit(postingBody(readFileSync(join(p.applications, appId, 'posting.md'), 'utf8')))
  rules.push({ id: 'messaging_recruit', result: msg ? 'fail' : 'pass', evidence: msg ? 'a messaging app is named beside apply, contact or message: ' + msg : 'nothing asks for WhatsApp, Telegram or Signal' })
  const pay = payRule(facts, assess, currencyFor(root))
  const payNotChecked = !assess?.pay
    ? 'pay was not checked: the person has not said what pay they would accept'
    : facts?.pay?.min === null || facts?.pay?.min === undefined
      ? 'the pay is not stated, so it was not checked against the too-good line'
      : 'the pay is not too good for its entry bar'
  rules.push({ id: 'pay_too_good', result: pay?.result ?? 'pass', evidence: pay?.evidence ?? payNotChecked })
  const unpaid = Number(facts.process?.unpaid_task_hours ?? 0)
  rules.push({ id: 'unpaid_work', result: unpaid > 2 ? 'flag' : 'pass', evidence: unpaid > 2 ? unpaid + ' unpaid task hours' : 'no unpaid task over two hours' })
  const employer = await employerRule(facts.employer, { where: { sites: p.sites, secrets: p.secrets }, fetchImpl, today, sourceCheck })
  rules.push({ id: 'employer_unconfirmed', ...employer })
  const failed = rules.filter((r) => r.result === 'fail').map((r) => r.id)
  const flags = rules.filter((r) => r.result === 'flag').map((r) => r.id)
  const class_hint = failed.some((id) => GIG_RULES.has(id)) ? 'gig' : failed.some((id) => SCAM_RULES.has(id)) ? 'scam' : null
  return { verdict: failed.length ? 'fail' : flags.length ? 'flag' : 'pass', class_hint, rules, failed, flags, source: { verdict: posting.verdict, rules: posting.rules ?? [] } }
}

/** Runs the rules and writes legitimacy.json, after facts. */
export async function saveLegitimacy(root, appId, { by = 'agent', model = null, dryRun = false, fetchImpl = fetch, sourceCheck = checkSource, today = new Date().toISOString().slice(0, 10) } = {}) {
  const chain = readChain(root, appId)
  requireStep(chain, 'facts')
  const data = await legitimacyOf(root, appId, { fetchImpl, sourceCheck, today })
  const r = writeRecord(root, appId, 'legitimacy', data, { by, model, dryRun })
  return { ...r, data }
}

export function asLegitimacyText(r) {
  const lines = [r.dry_run ? 'dry run: would write legitimacy.json; nothing written' : 'wrote ' + r.file + ': ' + r.data.verdict + (r.data.class_hint ? ' (class ' + r.data.class_hint + ')' : '')]
  for (const x of r.data.rules) lines.push('  ' + x.result.padEnd(5) + ' ' + x.id.padEnd(22) + ' ' + x.evidence)
  return lines.join('\n')
}
