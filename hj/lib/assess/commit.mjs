// Plan 015 slice 9: the commit, the only way to write a role/scored line after the cutover.
//
// readChain must be complete, the score must recompute to score.json with the current weights, the review must be there
// when the score asks for one, and the line carries the class, the parts, the weights' hash and the ledger's hash. append()
// runs verifyAssess itself, so a hand-typed line fails even when it comes through timeline add or timeline_add.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { paths, modelRevision } from '../root.mjs'
import { append, readTimeline, FOUND_VIA } from '../timeline.mjs'
import { postingUrl } from '../source.mjs'
import { loadProfiles } from '../profile.mjs'
import { readChain, assessSha } from './records.mjs'
export { assessSha }
import { scoreOf } from './score.mjs'
import { mismatchText } from './evidence.mjs'
import { writePage } from './page.mjs'

const read = (root, appId, f) => JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', f), 'utf8')).data
const points = (score) => Object.fromEntries(Object.entries(score.parts).map(([k, v]) => [k, v.points]))

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** The check append() runs on every role/scored line after the cutover. An owner override is accepted as his. */
export function verifyAssess(root, e) {
  if (!e || e.event !== 'role/scored') return true
  if (e.override === true && e.by === 'owner') return true
  const chain = readChain(root, e.app_id)
  for (const step of ['facts', 'legitimacy', 'class', 'gates', 'evidence', 'score', 'against']) {
    const s = chain.steps.find((x) => x.step === step)
    if (!s || s.state !== 'ok') throw new Error('role/scored is written by hj assess commit: ' + step + ' is ' + (s?.state ?? 'missing') + (s?.reason ? ' (' + s.reason + ')' : '') + '; nothing written')
  }
  const facts = read(root, e.app_id, 'facts.json')
  if (facts.needs_second?.length) {
    const s = chain.steps.find((x) => x.step === 'second')
    if (!s || s.state !== 'ok') throw new Error('role/scored is written by hj assess commit: second is ' + (s?.state ?? 'missing') + '; nothing written')
  }
  const score = scoreOf(root, e.app_id)
  if (score.profile_mismatch) throw new Error('role/scored is written by hj assess commit: ' + mismatchText(score.profile_mismatch) + '; redo hj assess evidence; nothing written')
  let expectedVerdict = score.verdict
  if (score.review_required) {
    const review = read(root, e.app_id, 'review.json')
    if (review.verdict === 'disagree') expectedVerdict = 'MAYBE'
  }
  const saved = read(root, e.app_id, 'score.json')
  if (!same(points(score), points(saved)) || score.score !== saved.score || score.verdict !== saved.verdict || score.class !== saved.class || score.profile !== saved.profile || score.weights_version !== saved.weights_version) throw new Error('role/scored is written by hj assess commit: score.json was not made from these records with these weights; run hj assess score; nothing written')
  if (score.review_required) {
    const s = chain.steps.find((x) => x.step === 'review')
    if (!s || s.state !== 'ok') throw new Error('role/scored is written by hj assess commit: review is ' + (s?.state ?? 'missing') + '; nothing written')
  }
  const expected = { score: score.score, verdict: expectedVerdict, class: score.class, profile: score.profile, weights_version: score.weights_version, assess_sha: assessSha(root, e.app_id), parts: points(score) }
  for (const [k, v] of Object.entries(expected)) if (!same(e[k], v)) throw new Error('role/scored is written by hj assess commit: ' + k + ' does not match the chain; nothing written')
  return true
}

function firstSeen(root, appId) {
  const file = paths(root).timeline
  try {
    const lines = readTimeline(file).events.filter((e) => e.app_id === appId && e.first_seen_at)
    return lines.map((e) => e.first_seen_at).sort()[0] ?? new Date().toISOString().slice(0, 10)
  } catch { return new Date().toISOString().slice(0, 10) }
}

/** Builds the line from the chain, verifies it through append, then writes assess.md. */
export function commitAssessment(root, appId, { foundVia, model, by = 'agent', dryRun = false } = {}) {
  if (!FOUND_VIA.test(String(foundVia ?? ''))) throw new Error('assess commit: --found-via is how the role was found, for example feed:ashby, owner or traverse:example-employer')
  if (!model || !String(model).trim()) throw new Error('assess commit: --model is the agent model that ran the chain')
  const chain = readChain(root, appId)
  for (const step of ['facts', 'legitimacy', 'class', 'gates', 'evidence', 'score', 'against']) {
    const s = chain.steps.find((x) => x.step === step)
    if (!s || s.state !== 'ok') throw new Error('assess commit: ' + step + ' is ' + (s?.state ?? 'missing') + (s?.reason ? ' (' + s.reason + ')' : '') + '; nothing written')
  }
  const facts = read(root, appId, 'facts.json')
  if (facts.needs_second?.length) {
    const s = chain.steps.find((x) => x.step === 'second')
    if (!s || s.state !== 'ok') throw new Error('assess commit: second is ' + (s?.state ?? 'missing') + '; nothing written')
  }
  const score = scoreOf(root, appId)
  if (score.profile_mismatch) throw new Error('assess commit: ' + mismatchText(score.profile_mismatch) + '; redo hj assess evidence; nothing written')
  const saved = read(root, appId, 'score.json')
  if (!same(points(score), points(saved)) || score.score !== saved.score || score.verdict !== saved.verdict || score.weights_version !== saved.weights_version) throw new Error('assess commit: score.json was not made from these records with these weights; run hj assess score; nothing written')
  let verdict = score.verdict
  const open = [...score.open_questions]
  if (score.review_required) {
    const s = chain.steps.find((x) => x.step === 'review')
    if (!s || s.state !== 'ok') throw new Error('assess commit: review is ' + (s?.state ?? 'missing') + '; the score asks for a fresh review; nothing written')
    const review = read(root, appId, 'review.json')
    if (review.verdict === 'disagree') { verdict = 'MAYBE'; open.push('the fresh review disagreed: ' + review.notes) }
  }
  const legitimacy = read(root, appId, 'legitimacy.json')
  const line = {
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    event: 'role/scored', app_id: appId, campaign_id: paths(root).campaign.id, model_revision: modelRevision(root),
    by, model, company: facts.employer?.name ?? appId, role: facts.title ?? appId, url: postingUrl(readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8')) ?? '',
    first_seen_at: firstSeen(root, appId), profile: score.profile, class: score.class, verdict, score: score.score,
    parts: points(score), weights_version: score.weights_version, assess_sha: assessSha(root, appId),
    ...(legitimacy.source?.verdict ? { source_verdict: legitimacy.source.verdict, source_rules: legitimacy.source.rules ?? [] } : {}),
    city: facts.place?.city ?? null, found_via: foundVia, open_questions: open.length,
  }
  const profiles = loadProfiles(root).profiles.map((p) => p.id)
  const written = append(paths(root).timeline, line, { dryRun, campaignId: paths(root).campaign.id, profiles, verifyAssess: (x) => verifyAssess(root, x) })
  const page = dryRun ? null : writePage(root, appId)
  return { line: JSON.parse(written), page: page?.file ?? null, dry_run: dryRun }
}

/** The owner's word: a role he names himself goes ahead whatever the score. */
export function overrideAssessment(root, appId, { verdict, words, model = 'owner' } = {}) {
  if (!['APPLY', 'MAYBE', 'SKIP'].includes(verdict)) throw new Error('assess override: --verdict must be APPLY, MAYBE or SKIP')
  if (typeof words !== 'string' || !words.trim()) throw new Error('assess override: --words is what the owner said')
  const chain = readChain(root, appId)
  const facts = (() => { try { return read(root, appId, 'facts.json') } catch { return null } })()
  let score = null
  try { score = read(root, appId, 'score.json') } catch { /* no score yet */ }
  const line = {
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    event: 'role/scored', app_id: appId, campaign_id: paths(root).campaign.id, model_revision: modelRevision(root),
    by: 'owner', model: 'owner', company: facts?.employer?.name ?? appId, role: facts?.title ?? appId,
    url: postingUrl(readFileSync(join(paths(root).applications, appId, 'posting.md'), 'utf8')) ?? '',
    first_seen_at: firstSeen(root, appId), verdict, score: score?.score ?? 0, override: true, owner_words: words,
    assess_sha: assessSha(root, appId), found_via: 'owner', open_questions: score?.open_questions?.length ?? 0,
    ...(score ? { profile: score.profile, class: score.class, parts: points(score), weights_version: score.weights_version } : {}),
  }
  const profiles = loadProfiles(root).profiles.map((p) => p.id)
  const written = append(paths(root).timeline, line, { campaignId: paths(root).campaign.id, profiles, verifyAssess: (x) => verifyAssess(root, x) })
  return { line: JSON.parse(written) }
}
