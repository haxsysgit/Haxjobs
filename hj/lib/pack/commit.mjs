// Plan 015 slice 16: the pack that goes, fitted to a page, with SEND.md and the staged line written by code.
import { mustBeCurrent } from '../oldcopies.mjs'
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'
import { paths, modelRevision } from '../root.mjs'
import { evidenceBinding } from '../evidence.mjs'
import { withLock } from '../lock.mjs'
import { append, readTimeline } from '../timeline.mjs'
import { pack, strip } from '../pack.mjs'
import { readExtra, requireExtra, ledger } from '../assess/records.mjs'
import { formQuestions } from '../draft/plan.mjs'
import { resolve } from '../../model/lib/objects.mjs'
import { loadProfiles } from '../profile.mjs'
import { withoutEmptyHeadings } from './cv-plan.mjs'

const FILES = ['cv.md', 'answers.md', 'cover.md', 'outreach.md']
const read = (root, appId, step) => step.endsWith('.json')
  ? JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', step), 'utf8')).data
  : readExtra(root, appId, step).record?.data ?? null
const sha = (b) => createHash('sha256').update(b).digest('hex')
const stripTags = (s) => String(s).replace(/<!--[\s\S]*?-->/g, '').replace(/\s+/g, ' ').trim()
const claimsOf = (s) => [...String(s).matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))

/** SHA-256 over the send files, in name order. */
export function sendSha(root, appId) {
  const dir = join(paths(root).applications, appId, 'send')
  if (!existsSync(dir)) return null
  const files = readdirSync(dir).sort()
  if (!files.length) return null
  const h = createHash('sha256')
  for (const f of files) h.update(f).update('\0').update(readFileSync(join(dir, f)))
  // SEND.md is part of what the owner acts on, so it is part of the pack hash.
  const instructions = join(paths(root).applications, appId, 'SEND.md')
  if (existsSync(instructions)) h.update('SEND.md').update('\0').update(readFileSync(instructions))
  return h.digest('hex')
}

/** The distinct claim statuses behind every cited path in the role's outgoing text. */
export function claimStatesUsed(root, appId) {
  const model = JSON.parse(readFileSync(paths(root).model, 'utf8'))
  const states = new Set()
  for (const name of FILES) {
    const file = join(paths(root).applications, appId, name)
    if (!existsSync(file)) continue
    for (const c of claimsOf(readFileSync(file, 'utf8'))) { const r = resolve(model, c); if (r.ok) states.add(r.meta?.status ?? 'unknown') }
  }
  return [...states].sort()
}

/** Renders the CV, and drops its lowest-scoring unprotected unit until it is one page. */
export async function fitOnePage(root, appId, { packImpl = pack, chrome = undefined } = {}) {
  const plan = requireExtra(root, appId, 'pack-cv').record.data
  const units = plan.units ?? []
  const draftPlan = read(root, appId, 'draft-plan')
  const lead = draftPlan?.lead ?? null
  // A heading is never dropped on its own: its lines would end up under another project.
  const protectedIds = new Set(units.filter((u) => ['header', 'contact', 'education', 'heading'].includes(u.kind)).map((u) => u.id))
  for (const u of units) if (lead && (u.claims ?? []).includes(lead)) protectedIds.add(u.id)
  for (const section of new Set(units.map((u) => u.section))) { const list = units.filter((u) => u.section === section); if (list.length === 1) protectedIds.add(list[0].id) }
  const dropped = []
  const file = join(paths(root).applications, appId, 'cv.md')
  for (let round = 0; round < 12; round++) {
    const r = await packImpl(appId, { root, pdf: true, chrome })
    if (!r.ok) throw new Error('pack commit: pack failed: ' + r.error)
    if (!r.pdf || r.pdf.pages <= 1) { if (dropped.length) plan.dropped_for_length = dropped; return { ...r, dropped } }
    const candidates = units.filter((u) => !protectedIds.has(u.id) && !dropped.includes(u.id)).sort((a, b) => a.score - b.score || units.indexOf(b) - units.indexOf(a))
    const drop = candidates[0]
    if (!drop) throw new Error('pack commit: the CV is still ' + r.pdf.pages + ' pages and nothing may be dropped')
    dropped.push(drop.id)
    let text = readFileSync(file, 'utf8')
    text = text.split('\n').filter((line) => !line.includes(drop.text)).join('\n')
    withLock(file, () => writeFileSync(file, withoutEmptyHeadings(text)))
  }
  throw new Error('pack commit: the CV is still over one page after twelve drops')
}

function answerSections(text) {
  const out = new Map()
  for (const part of String(text ?? '').split(/^## /m).slice(1)) { const [h, ...rest] = part.split('\n'); out.set(stripTags(h), rest.join('\n').trim()) }
  return out
}

/** The send instructions: every form field, its answer and autonomy, and what the owner still has to see. */
export function buildSend(root, appId, { treatment = 'T1' } = {}) {
  const role = join(paths(root).applications, appId)
  const facts = read(root, appId, 'facts.json')
  const plan = read(root, appId, 'draft-plan')
  const company = read(root, appId, 'draft-company')
  const readBack = read(root, appId, 'draft-read')
  const proposals = readExtra(root, appId, 'draft-commit').record?.data?.proposals ?? 0
  const form = existsSync(join(role, 'assess', 'form.md')) ? readFileSync(join(role, 'assess', 'form.md'), 'utf8') : ''
  const answers = existsSync(join(role, 'answers.md')) ? readFileSync(join(role, 'answers.md'), 'utf8') : ''
  const sections = answerSections(answers)
  const questions = formQuestions(form)
  const url = readFileSync(join(role, 'posting.md'), 'utf8').match(/^[-*\s]*\**Source:?\**:?\s*(https?:\/\/\S+)/mi)?.[1] ?? ''
  const L = ['# Send: ' + (facts?.employer?.name ?? '') + ' ' + (facts?.title ?? ''), '', '- URL: ' + url, '- Treatment: ' + treatment, '- CV: cv.md (draft)', '']
  L.push('## Form fields', '', '| Field | Answer | Autonomy |', '|---|---|---|')
  for (const q of questions) {
    const p = plan?.pieces?.find((x) => x.question === q.question)
    const given = p?.route === 'owner' ? '(the owner answers this)' : sections.get(q.question) ?? p?.text ?? ''
    const autonomy = p?.route === 'owner' ? 'owner_only' : p?.route === 'fixed' ? 'agent_fills' : p?.route === 'bank' ? 'agent_drafts' : 'agent_drafts'
    L.push('| ' + q.question.replace(/\|/g, '\\|') + ' | ' + stripTags(given).replace(/\|/g, '\\|').slice(0, 200) + ' | ' + autonomy + ' |')
  }
  const ownerQuestions = (plan?.pieces ?? []).filter((p) => p.route === 'owner').map((p) => p.question)
  L.push('', '## Questions for the owner', '')
  for (const q of ownerQuestions) L.push('- ' + q)
  for (const q of read(root, appId, 'score.json')?.open_questions ?? []) L.push('- ' + q)
  L.push('', '## What the reader doubted', '')
  for (const s of readBack?.sections ?? []) if (s.doubt || s.interview_question) L.push('- ' + s.question + ': ' + [s.doubt, s.interview_question].filter(Boolean).join(' / '))
  L.push('', '## Bank proposals to approve', '', proposals + ' new answer(s) are in draft/bank-proposals.json; the owner approves them into the bank.')
  L.push('', '## Hiring manager', '', 'The agent names the person to reach and why, after reading the employer\'s people (pack skill step 7).')
  return { text: L.join('\n') + '\n', url, questions: questions.length, proposals }
}

/** The packed line must be from the pack as it stands; the owner's own Submit is accepted as his. */
export function verifyPack(root, e) {
  if (!e || !['application/staged', 'application/submitted'].includes(e.event)) return true
  if (e.event === 'application/staged') {
    const now = sendSha(root, e.app_id)
    if (!now || e.pack_sha !== now) throw new Error('application/staged is written by hj pack commit: pack_sha does not match the send files; nothing written')
    if (e.model_revision !== undefined && e.model_revision !== modelRevision(root)) throw new Error('application/staged is stale: the applicant model changed since packing; run hj pack commit again; nothing written')
    if (e.evidence_sha && e.evidence_sha !== evidenceBinding(root, { appId: e.app_id }).evidence_sha) throw new Error('application/staged is stale: a cited value or status changed since packing; run hj pack commit again; nothing written')
    return true
  }
  const events = readTimeline(paths(root).timeline).events
  const staged = events.filter((x) => x.app_id === e.app_id && x.event === 'application/staged').at(-1)
  if (!staged?.pack_sha) throw new Error('application/submitted: ' + e.app_id + ' has no staged pack; nothing written')
  if (e.pack_sha !== staged.pack_sha) throw new Error('application/submitted: pack_sha does not match the staged pack; nothing written')
  if (staged.model_revision !== undefined && staged.model_revision !== modelRevision(root)) throw new Error('application/submitted is stale: the applicant model changed since the pack was staged; re-pack and submit again; nothing written')
  if (staged.evidence_sha && staged.evidence_sha !== evidenceBinding(root, { appId: e.app_id }).evidence_sha) throw new Error('application/submitted is stale: a cited value or status changed since the pack was staged; re-pack and submit again; nothing written')
  // The owner is trusted to type his own fields; an agent's submission must match the fill record.
  if (e.by === 'owner') return true
  const fillFile = join(paths(root).applications, e.app_id, 'fill.json')
  if (!existsSync(fillFile)) throw new Error('application/submitted: no fill record for ' + e.app_id + '; nothing written')
  const fill = JSON.parse(readFileSync(fillFile, 'utf8'))
  const answers = existsSync(join(paths(root).applications, e.app_id, 'answers.md')) ? answerSections(readFileSync(join(paths(root).applications, e.app_id, 'answers.md'), 'utf8')) : new Map()
  const norm = (s) => stripTags(s).toLowerCase().replace(/\s+/g, ' ').trim()
  for (const field of fill.fields ?? []) {
    const label = String(field.label ?? '').trim()
    if (!label || !answers.has(label)) continue
    if (norm(field.value ?? '') !== norm(answers.get(label))) throw new Error('application/submitted: the typed answer for "' + label + '" is not what was packed; nothing written')
  }
  return true
}

/** Lines in cv.md that are neither a pack-cv unit nor an approved reword: a hand edit the plan does not hold. */
export function cvProblems(root, appId) {
  const plan = readExtra(root, appId, 'pack-cv').record?.data ?? null
  if (!plan) return ['no pack/cv-plan.json; run hj pack cv first']
  const allowed = new Set()
  for (const u of [...(plan.units ?? []), ...(plan.dropped ?? [])]) allowed.add(stripTags(u.text))
  if (plan.headline) allowed.add(stripTags(plan.headline))
  if (plan.skills?.length) allowed.add(stripTags('Skills: ' + plan.skills.join(', ')))
  for (const r of readExtra(root, appId, 'pack-reword').record?.data?.rewords ?? []) allowed.add(stripTags(r.text))
  const tailor = readExtra(root, appId, 'pack-tailor').record?.data
  if (tailor?.text) for (const line of String(tailor.text).split(/\r?\n/)) { const t = stripTags(line); if (t && !/^##\s+/.test(t)) allowed.add(t) }
  const file = join(paths(root).applications, appId, 'cv.md')
  if (!existsSync(file)) return ['no cv.md; run hj pack cv first']
  const problems = []
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const t = stripTags(line)
    if (!t || /^##\s+/.test(t)) continue
    if (allowed.has(t)) continue
    problems.push(t.slice(0, 120))
  }
  return problems
}

/** The pack as a read: what each line says, the evidence behind it and what is still open. */
export function packShow(root, appId) {
  const cv = readExtra(root, appId, 'pack-cv')
  const plan = read(root, appId, 'draft-plan')
  const company = read(root, appId, 'draft-company')
  const readBack = read(root, appId, 'draft-read')
  const score = read(root, appId, 'score.json')
  const sendFile = join(paths(root).applications, appId, 'SEND.md')
  return {
    app_id: appId,
    score: score ? { verdict: score.verdict, score: score.score, class: score.class, profile: score.profile, open_questions: score.open_questions } : null,
    cv: cv.record?.data ?? null,
    pieces: (plan?.pieces ?? []).map((p) => ({ id: p.id, question: p.question, route: p.route, requirements: p.requirements ?? [], details: p.details ?? [], lead: p.lead ?? null, needs_company: p.needs_company === true })),
    company: company?.facts ?? [],
    read: readBack ? { reader: readBack.reader, doubts: readBack.sections?.filter((s) => s.doubt).map((s) => ({ question: s.question, doubt: s.doubt })), questions: readBack.sections?.filter((s) => s.interview_question).map((s) => ({ question: s.question, questionToAsk: s.interview_question })) } : null,
    send: existsSync(sendFile) ? readFileSync(sendFile, 'utf8') : null,
  }
}

/** Fits the CV, writes SEND.md and the application/staged line, and checks what it wrote. */
export async function commitPack(root, appId, { treatment = 'T1', by = 'agent', model = null, dryRun = false, packImpl = pack, chrome = undefined } = {}) {
  const plan = readExtra(root, appId, 'pack-cv')
  if (plan.state !== 'ok') throw new Error('pack commit: pack-cv is ' + plan.state + '; run hj pack cv first')
  const tailor = readExtra(root, appId, 'pack-tailor')
  if (tailor.state !== 'ok') throw new Error('pack commit: pack-tailor is ' + tailor.state + '; rewrite the CV for this role with hj pack tailor first')
  const stray = cvProblems(root, appId)
  if (stray.length) throw new Error('pack commit: cv.md has line(s) that are not in the plan or an approved reword: ' + stray.join(' | ') + '; run hj pack cv again or approve the reword with hj pack reword')
  mustBeCurrent(root, { appId })
  const fitted = dryRun ? { ok: true, pdf: { pages: 1 }, dropped: [] } : await fitOnePage(root, appId, { packImpl, chrome })
  if (Array.isArray(fitted.files) && fitted.files.length && !fitted.files.some((f) => /\.pdf$/i.test(String(f)))) throw new Error('pack commit: the pack wrote no PDF; nothing staged')
  const send = buildSend(root, appId, { treatment })
  const sendFile = join(paths(root).applications, appId, 'SEND.md')
  if (!dryRun) withLock(sendFile, () => writeFileSync(sendFile, send.text))
  const pack_sha = dryRun ? 'dry' : sendSha(root, appId)
  if (!dryRun && !pack_sha) throw new Error('pack commit: the send folder is empty; nothing staged')
  const draftRec = readExtra(root, appId, 'draft-commit').record
  const draft = draftRec?.data ?? {}
  const binding = evidenceBinding(root, { appId })
  if (draft.model_revision !== undefined && draft.model_revision !== binding.model_revision) throw new Error('pack commit: the applicant model changed since the draft was committed; run hj draft commit again before packing')
  const facts = read(root, appId, 'facts.json')
  const line = {
    ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'application/staged', app_id: appId,
    campaign_id: paths(root).campaign.id, model_revision: modelRevision(root), by, model,
    company: facts?.employer?.name ?? appId, role: facts?.title ?? appId, url: send.url,
    profile: plan.record.data.profile, cv_variant: plan.record.data.profile, cv_note: plan.record.data.cv_note,
    claim_states_used: claimStatesUsed(root, appId), evidence_sha: binding.evidence_sha, draft_sha: draft.draft_sha ?? null, pack_sha,
  }
  const profiles = existsSync(paths(root).profiles) ? loadProfiles(root).profiles.map((p) => p.id) : null
  let written
  if (!dryRun) written = append(paths(root).timeline, line, { campaignId: paths(root).campaign.id, profiles, verifyPack: (x) => verifyPack(root, x) })
  return { line: written ? JSON.parse(written) : line, send: sendFile, pack_sha, dropped: fitted.dropped ?? [], dry_run: dryRun }
}
