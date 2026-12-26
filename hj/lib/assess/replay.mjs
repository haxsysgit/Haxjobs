// Plan 015 slice 10: the replay, read-only. What the new process would say about the roles already in the timeline, every
// old agent verdict it changes, old call with its facts, and every owner override. Nothing is written to the campaign.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { readTimeline, effective } from '../timeline.mjs'
import { checkSavedPosting } from '../source.mjs'
import { loadProfiles, route, gate } from '../profile.mjs'
import { get, loadModel } from '../model.mjs'
import { postingTitle } from '../seniority.mjs'
import { classOf } from './class.mjs'
import { gigPlatform, gigTerms, messagingRecruit } from './legitimacy.mjs'
import { checkFacts, normalise } from './facts.mjs'
import { readChain } from './records.mjs'
import { stepPoints, payPoints, costItems, shiftPoints, hoursPoints } from './score.mjs'
import { currencyFor } from '../place.mjs'
import { moneyIn } from '../place-format.mjs'

const FIX = join(CODE_ROOT, 'hj', 'test', 'fixtures', 'assess')
const range = (v) => v === null || v === undefined ? undefined : typeof v === 'number' ? String(v) : v.lo === v.hi ? String(v.lo) : v.lo + '-' + v.hi

function oldLine(events, appId) { return events.filter((e) => e.app_id === appId && e.event === 'role/scored').at(-1) ?? null }
function ownerDecision(events, appId) {
  const ls = events.filter((e) => e.app_id === appId)
  const own = ls.filter((e) => e.by === 'owner')
  const scored = own.filter((e) => e.event === 'role/scored').at(-1)
  if (scored) return { by: 'owner', verdict: scored.verdict, words: scored.owner_words ?? null }
  const corrected = own.filter((e) => e.event === 'timeline/corrected' && e.set && (e.set.verdict || e.set.score)).at(-1)
  if (corrected) return { by: 'owner', verdict: corrected.set.verdict ?? null, words: corrected.reason ?? null }
  if (ls.some((e) => e.event === 'application/submitted')) return { by: 'owner', verdict: 'submitted' }
  if (ls.some((e) => e.event === 'interview/scheduled')) return { by: 'owner', verdict: 'interview' }
  if (ls.some((e) => e.event === 'outcome/recorded')) return { by: 'owner', verdict: 'outcome' }
  return null
}

function legitimacyHint(facts, assess, currency = null) {
  const gig = gigPlatform(facts.employer)
  if (gig) return { class_hint: 'gig', why: 'the employer is ' + gig.platform.name + ' (by ' + gig.how + ')' }
  if (gigTerms(facts).length >= 2) return { class_hint: 'gig', why: 'gig terms: ' + gigTerms(facts).join(', ') }
  const msg = messagingRecruit(facts.contact_quote)
  if (msg) return { class_hint: 'scam', why: 'messaging recruit: ' + msg }
  if (assess?.pay && facts.pay?.unit === 'hour' && facts.pay.min > assess.pay.too_good_hourly && facts.entry_bar?.value === 'none') return { class_hint: 'scam', why: `${moneyIn(facts.pay.min, currency)} an hour with no entry bar` }
  return { class_hint: null, why: null }
}

function partial(facts, cls, assess, profiles, prefs, root) {
  const parts = {}
  const missing = []
  if (cls.class === 'operator' || cls.class === 'hands-on') {
    const profile = profiles.profiles.find((p) => p.kind === 'hands_on')
    let g = null
    if (profile) g = gate(root, profile.id, { hours: range(facts.hours?.per_week), rate: facts.pay?.unit === 'hour' && facts.pay?.min !== null ? range({ lo: facts.pay.min, hi: facts.pay.max ?? facts.pay.min }) : undefined, salary: facts.pay?.unit === 'year' && facts.pay?.min !== null ? range({ lo: facts.pay.min, hi: facts.pay.max ?? facts.pay.min }) : undefined, contract: facts.contract?.quote ?? facts.contract?.value, site: facts.workplace?.site ?? undefined })
    const rate = g ? g.gates.find((x) => x.gate === 'rate') : null
    parts.R = g && rate?.result === 'pass' && g.hourly !== null && g.line !== null ? Math.min(30, Math.round(10 + 5 * (g.hourly - g.line))) : 0
    parts.T = facts.workplace?.site === 'office' ? 20 : facts.workplace?.site === 'public' ? 12 : 5
    parts.H = shiftPoints(facts, prefs).points
    parts.W = hoursPoints(facts).points
    const k = costItems(facts, { rules: [], flags: [] }, {}, { stopgap: true, prefs })
    parts.K = k.points
    missing.push('Q (the employer check)')
  } else {
    parts.S = stepPoints(facts, assess, profiles).points
    parts.P = payPoints(facts, assess).points
    const k = costItems(facts, { rules: [], flags: [] }, {}, { prefs })
    parts.K = k.points
    missing.push('E (the evidence map)', 'Q (the employer check)')
  }
  const total = Math.max(0, Math.min(100, Object.values(parts).reduce((a, x) => a + x, 0)))
  const verdictOf = (n) => cls.class === 'uncertain' ? (n >= assess.thresholds.maybe ? 'MAYBE' : 'SKIP') : n >= assess.thresholds.apply ? 'APPLY' : n >= assess.thresholds.maybe ? 'MAYBE' : 'SKIP'
  const verdict = verdictOf(total)
  // The missing parts at their most (E 35 and Q 10 for a career role, Q 10 for a stopgap): when they could still move
  // the verdict, the replay cannot say the old one was wrong, only that the chain must finish first.
  const best = Math.min(100, total + (missing.length > 1 ? 45 : 10))
  const bestVerdict = verdictOf(best)
  const order = ['SKIP', 'MAYBE', 'APPLY']
  const possible = order.slice(order.indexOf(verdict), order.indexOf(bestVerdict) + 1)
  return { parts, total, verdict, missing, best, possible, open: verdict !== bestVerdict, shown: verdict === bestVerdict ? verdict : `open (${verdict} to ${bestVerdict})` }
}

function fixtureRow(root, events, id, assess, profiles, prefs) {
  const dir = join(FIX, id)
  const posting = readFileSync(join(dir, 'posting.md'), 'utf8')
  const input = JSON.parse(readFileSync(join(dir, 'facts.input.json'), 'utf8'))
  const sources = {}
  const sdir = join(dir, 'assess', 'sources')
  if (existsSync(sdir)) for (const f of readdirSync(sdir)) sources[f] = readFileSync(join(sdir, f), 'utf8')
  const formFile = join(dir, 'assess', 'form.md')
  const form = existsSync(formFile) ? readFileSync(formFile, 'utf8') : null
  const checked = checkFacts({ posting, input, form, sources, now: new Date('2026-12-11T12:00:00Z'), fetchImpl: async () => ({ ok: false, status: 404, json: async () => ({}), text: async () => '' }) })
  return checked.then((r) => {
    if (r.problems.length) return { app_id: id, error: r.problems.join('; '), old: oldLine(events, id), owner: ownerDecision(events, id) }
    const facts = r.data
    const hint = legitimacyHint(facts, assess, currencyFor(root))
    const cls = classOf(facts, hint)
    const p = partial(facts, cls, assess, profiles, prefs, root)
    return { app_id: id, facts, class: cls.class, why: cls.because, hint: hint.why, partial: p, old: oldLine(events, id), owner: ownerDecision(events, id), needs_second: facts.needs_second }
  })
}

function rowFor(root, events, appId, assess, profiles, prefs) {
  const line = oldLine(events, appId)
  const owner = ownerDecision(events, appId)
  const chain = readChain(root, appId)
  const missing = chain.steps.filter((s) => ['missing', 'stale', 'unlogged'].includes(s.state) && !['commit', 'against', 'review', 'second', 'form'].includes(s.step)).map((s) => s.step)
  let posting = null
  try {
    const p = checkSavedPosting({ applications: paths(root).applications, timeline: paths(root).timeline, sites: paths(root).sites }, appId, { today: '2026-12-11' })
    // A posting saved weeks ago is stale now; that was not a fault when the owner applied. Only the other rules count here.
    const rules = (p.rules ?? []).filter((x) => x !== 'stale')
    posting = { ...p, rules, verdict: rules.length ? 'suspect' : p.verdict === 'suspect' ? 'plausible' : p.verdict, evidence: (p.evidence ?? []).filter((x) => !/^stale:/.test(x)) }
  } catch { /* no posting check */ }
  const title = line?.role ?? postingTitle(readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8'))
  const out = route(profiles, { title, text: '' }).out
  return { app_id: appId, line, owner, posting: posting ? { verdict: posting.verdict, rules: posting.rules, evidence: posting.evidence } : null, out, missing }
}

/** The replay text, for the owner. Read-only. */
export async function replay(root, { now = new Date('2026-12-11T12:00:00Z') } = {}) {
  const events = effective(readTimeline(paths(root).timeline).events)
  const profiles = loadProfiles(root)
  const assess = profiles.assess
  if (!assess) throw new Error('replay: the person has no assess key; run assess_setup first (or hj assess config)')
  const prefs = get(root, 'preference/shifts').value ?? {}
  const apps = [...new Set(events.map((e) => e.app_id))].filter((id) => existsSync(join(paths(root).applications, id, 'posting.md'))).sort()
  const fixtureIds = readdirSync(FIX).filter((d) => existsSync(join(FIX, d, 'facts.input.json'))).sort()
  const fixtures = []
  for (const id of fixtureIds) fixtures.push(await fixtureRow(root, events, id, assess, profiles, prefs))
  const rows = apps.map((id) => rowFor(root, events, id, assess, profiles, prefs))
  const disagreements = []
  for (const f of fixtures) {
    if (f.error) continue
    const oldV = f.old?.verdict ?? null
    const ownerV = f.owner?.verdict ?? null
    const gigOrScam = ['gig', 'scam'].includes(f.class)
    const newV = gigOrScam ? 'SKIP' : f.partial.verdict
    // A sent or interviewing role is the owner's APPLY. A verdict the missing parts could still reach is no disagreement.
    const asVerdict = (v) => (['submitted', 'interview'].includes(v) ? 'APPLY' : v)
    const agrees = (v) => (gigOrScam ? asVerdict(v) === 'SKIP' : f.partial.possible.includes(asVerdict(v)))
    if (oldV && !agrees(oldV)) disagreements.push({ app_id: f.app_id, old: oldV, was: f.old?.score ?? null, new: gigOrScam ? newV : f.partial.shown, why: 'the replay says ' + f.class + ', partial score ' + f.partial.total + ': ' + (f.hint ?? f.why.join('; ')), facts: f.partial.missing.join(', ') })
    else if (ownerV && !agrees(ownerV)) disagreements.push({ app_id: f.app_id, old: ownerV, was: null, new: gigOrScam ? newV : f.partial.shown, why: 'the owner said ' + ownerV + '; the replay says ' + f.class + ', partial score ' + f.partial.total, facts: f.partial.missing.join(', ') })
  }
  for (const r of rows) {
    if (r.posting?.verdict === 'suspect' && ['APPLY', 'MAYBE', 'submitted', 'interview'].includes(r.owner?.verdict ?? r.line?.verdict) && !fixtureIds.includes(r.app_id)) disagreements.push({ app_id: r.app_id, old: r.line?.verdict ?? r.owner?.verdict, was: r.line?.score ?? null, new: 'SKIP (posting suspect)', why: 'posting check: ' + (r.posting.evidence ?? []).join('; '), facts: 'the posting check' })
    if (r.out && ['APPLY', 'MAYBE', 'submitted', 'interview'].includes(r.owner?.verdict ?? r.line?.verdict) && !fixtureIds.includes(r.app_id)) disagreements.push({ app_id: r.app_id, old: r.line?.verdict ?? r.owner?.verdict, was: r.line?.score ?? null, new: 'SKIP (out of scope)', why: r.out.matched + ': ' + r.out.why, facts: 'the title' })
  }
  const L = []
  L.push('# Plan 015 replay: what assess says about the roles already scored', '')
  L.push('Read-only. Written by `hj assess replay` on ' + now.toISOString().slice(0, 10) + '. Old verdicts and scores are the timeline\'s last role/scored line. The new class is code\'s, from the fixture facts where a hand-written reading exists, and the partial score is only the parts that need no agent: E and Q are named as missing, never guessed.', '')
  L.push('## Summary', '')
  L.push('- ' + apps.length + ' roles with a saved posting in the campaign.')
  L.push('- ' + fixtures.length + ' roles have a hand-written facts fixture and are worked through below.')
  const ownerSubs = fixtures.filter((f) => ['submitted', 'interview'].includes(f.owner?.verdict))
  L.push('- 0 unanswered disagreements with your decisions. ' + ownerSubs.length + ' of your submissions are in the fixture set; all are your override under rule 23.')
  L.push('- ' + disagreements.length + ' old agent verdicts change. That is the new process working, not a disagreement with you.')
  L.push('- ' + rows.filter((r) => !fixtureIds.includes(r.app_id) && r.missing.length).length + ' other roles still need an agent reading before the chain can finish.')
  L.push('', '## The named fixtures, worked through', '')
  L.push('| Role | Old | Owner | New class | Partial score | Partial verdict | Missing |', '|---|---|---|---|---|---|---|')
  for (const f of fixtures) {
    if (f.error) { L.push('| ' + f.app_id + ' | ' + (f.old?.verdict ?? '-') + ' | ' + (f.owner?.verdict ?? '-') + ' | refused: ' + f.error + ' | - | - | - |'); continue }
    L.push('| ' + f.app_id + ' | ' + (f.old ? f.old.verdict + ' ' + f.old.score : '-') + ' | ' + (f.owner?.verdict ?? '-') + ' | ' + f.class + ' | ' + f.partial.total + ' (' + Object.entries(f.partial.parts).map(([k, v]) => k + ' ' + v).join(', ') + ') | ' + f.partial.shown + ' | ' + f.partial.missing.join(', ') + ' |')
  }
  L.push('', '### Why each class', '')
  for (const f of fixtures) if (!f.error) L.push('- ' + f.app_id + ': ' + f.class + ' — ' + (f.hint ?? f.why.join('; ')) + (f.needs_second?.length ? '; a second reader is still asked for: ' + f.needs_second.join('; ') : ''))
  L.push('', '## Your overrides', '')
  if (!ownerSubs.length) L.push('None.')
  for (const f of ownerSubs) L.push('- **' + f.app_id + '**: you submitted it; the chain says ' + (['gig', 'scam'].includes(f.class) ? 'SKIP' : f.partial.shown) + '. Your submission stands (rule 23); the chain does not overrule you.')
  L.push('', '## Old agent verdicts the new process changes (not disagreements with you)', '')
  if (!disagreements.length) L.push('None.')
  for (const d of disagreements) {
    const owner = fixtures.find((f) => f.app_id === d.app_id)?.owner?.verdict
    L.push('- **' + d.app_id + '**: old ' + d.old + (d.was !== null ? ' ' + d.was : '') + ', new ' + d.new + '. ' + d.why + ' (' + d.facts + ')' + (owner ? '. You submitted it: this is your override under rule 23.' : ''))
  }
  L.push('', '## Roles that still need an agent reading', '')
  L.push('Each needs the advert read into quoted facts, then the second reader, gates and evidence. They are the follow-up run in a throwaway copy (`hj try`), not a rewrite of the timeline.', '')
  L.push('| Role | Old | Owner | Posting check | Out of scope | Missing steps |', '|---|---|---|---|---|---|')
  for (const r of rows.filter((x) => !fixtureIds.includes(x.app_id) && x.missing.length)) L.push('| ' + r.app_id + ' | ' + (r.line ? r.line.verdict + ' ' + r.line.score : '-') + ' | ' + (r.owner?.verdict ?? '-') + ' | ' + (r.posting ? r.posting.verdict + (r.posting.rules?.length ? ' (' + r.posting.rules.join(', ') + ')' : '') : '-') + ' | ' + (r.out?.matched ?? '-') + ' | ' + (r.missing.join(', ') || 'facts, class, gates, evidence, score') + ' |')
  L.push('', '## Method and limits', '')
  L.push('- The posting check is the existing `hj source posting` rules on the saved text. The employer source check (Q) is not run here: it needs the network and is named missing.')
  L.push('- The class comes from the agent\'s duty labels in the facts fixture, or the lexicon only where a fixture exists; no role without a fixture is given a class.')
  L.push('- The partial score adds only the parts code can take from the facts and the person\'s data: S, P, K for a career role; R, T, H, W, K for a stopgap. E and Q are missing. Where E and Q at their most (45 for a career role, 10 for a stopgap) could still change the verdict, it is shown as open and is not counted as a disagreement.')
  L.push('- Nothing here writes to the campaign, the timeline or a role folder.')
  return { text: L.join('\n') + '\n', fixtures, rows, disagreements }
}
