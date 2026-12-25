// Plan 039: the hiring case, the case checks and the two-brain records (evidence auditor and blind recruiter critic).
//
// The applicant model is the model of the person. This is the model of the case: the employer's needs, the evidence
// from the model that answers each need, honest gaps, objections, questions for the owner, positioning, narrative,
// draft reply and next step. It is person-folder data read through hj, never a new timeline event type.
//
//   buildCase(root, app_id, input)       validate and write hiring-case.json and .md
//   checkCase(root, app_id)              deterministic checks: schema, cites, sources, gaps and questions
//   saveAudit(root, app_id, record)      record a fresh-context evidence auditor's pass/fail
//   saveCritic(root, app_id, record)     record a blind recruiter critic's advance/reject
//   caseReady(root, app_id)              ready only with a full case, clean current audit and current advancing critic
//   assertAgentBin(root, app_id, args)   an agent-initiated bin needs a case, named reason and auditor record
//   leadAdd(root, app_id, input)         record an inbound recruiter lead in the job ledger
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { createHash } from 'node:crypto'
import { modelRevision, paths } from './root.mjs'
import { usable } from './model.mjs'
import { readTimeline, effective } from './timeline.mjs'
import { readJob, routeJob, updateJob, JOB_SCHEMA } from './jobteam.mjs'
import { withLock } from './lock.mjs'

export const CASE_SCHEMA = 'hax.hiring-case/1'
export const AUDIT_SCHEMA = 'hax.case-audit/1'
export const CRITIC_SCHEMA = 'hax.case-critic/1'
export const PROOF_SCHEMA = 'hax.proof-bank/1'
export const OBJECTIONS_SCHEMA = 'hax.objections/1'
export const COMPANY_RESEARCH_SCHEMA = 'hax.company-research/1'
export const KNOWLEDGE_DIR = 'campaign/knowledge'
export const COMPANIES_DIR = 'campaign/knowledge/companies'
export const CASE_FILE = 'hiring-case.json'
export const CASE_MD = 'hiring-case.md'
export const AUDIT_FILE = 'audit.json'
export const CRITIC_FILE = 'critic.json'

const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cleanMultiline = (v) => (typeof v === 'string' ? v.replace(/\r\n/g, '\n').trim() : '')
const strList = (v) => (Array.isArray(v) ? v.map((x) => clean(typeof x === 'string' ? x : x?.text ?? x?.question ?? '')).filter(Boolean) : [])
const appDir = (root, appId) => join(paths(root).applications, appId)
const fileOf = (root, appId, name) => join(appDir(root, appId), name)
const caseFile = (root, appId) => fileOf(root, appId, CASE_FILE)
const auditFile = (root, appId) => fileOf(root, appId, AUDIT_FILE)
const criticFile = (root, appId) => fileOf(root, appId, CRITIC_FILE)
const sha256 = (text) => createHash('sha256').update(String(text)).digest('hex')

function readJson(file, fallback = null) {
  try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return fallback }
}

function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true })
  withLock(file, () => writeFileSync(file, JSON.stringify(value, null, 2) + '\n'))
}

function validApp(appId) {
  if (!APP_ID.test(String(appId ?? ''))) throw new Error(`app_id must look like YYYY-MM-DD-company-role, got ${JSON.stringify(appId)}`)
  return appId
}

/** A stable hash over the case as stored; audit and critic records carry it so they go stale when the case changes. */
export function shaOfCase(caseObj) {
  return sha256(JSON.stringify(caseObj))
}

export function casePaths(root, appId) {
  validApp(appId)
  return { json: caseFile(root, appId), md: fileOf(root, appId, CASE_MD), audit: auditFile(root, appId), critic: criticFile(root, appId), dir: appDir(root, appId) }
}

/** Read the stored case and its sha; null when there is no case yet. */
export function readCase(root, appId) {
  validApp(appId)
  const file = caseFile(root, appId)
  if (!existsSync(file)) return null
  const data = readJson(file, null)
  if (!data || typeof data !== 'object') throw new Error(`${appId}: hiring-case.json is not valid JSON`)
  return { case: data, sha: shaOfCase(data), file: `campaign/applications/${appId}/${CASE_FILE}` }
}

/** Normalise the accepted case input into the stored shape. Missing optional fields stay absent or empty. */
export function normaliseCase(appId, input = {}) {
  validApp(appId)
  const src = input && typeof input === 'object' ? input : {}
  const needs = (Array.isArray(src.needs) ? src.needs : [])
    .map((n, i) => ({ id: clean(n?.id ?? n?.need_id) || `n${i + 1}`, need: clean(n?.need ?? n?.text ?? n?.requirement), ...(clean(n?.source ?? n?.from) ? { source: clean(n?.source ?? n?.from) } : {}) }))
    .filter((n) => n.need)
  const evidence = (Array.isArray(src.evidence) ? src.evidence : [])
    .map((e) => ({
      ...(clean(e?.need_id ?? e?.need) ? { need_id: clean(e?.need_id ?? e?.need) } : {}),
      claim: cleanMultiline(e?.claim ?? e?.text ?? e?.evidence),
      ...(Array.isArray(e?.cites ?? e?.cite ?? e?.paths) ? { cites: (e.cites ?? e.cite ?? e.paths).map((c) => clean(c)).filter(Boolean) } : {}),
      ...(clean(e?.qualifier) ? { qualifier: clean(e.qualifier) } : {}),
      ...(clean(e?.gap) ? { gap: clean(e.gap) } : {}),
    }))
    .filter((e) => e.claim)
  const gaps = (Array.isArray(src.gaps) ? src.gaps : [])
    .map((g) => ({
      ...(clean(g?.id) ? { id: clean(g.id) } : {}),
      ...(clean(g?.need_id) ? { need_id: clean(g.need_id) } : {}),
      gap: cleanMultiline(typeof g === 'string' ? g : (g?.gap ?? g?.text)),
      ...(clean(g?.handling ?? g?.response) ? { handling: clean(g?.handling ?? g?.response) } : {}),
      ...(clean(g?.question) ? { question: clean(g.question) } : {}),
      ...(g?.owner_question === true ? { owner_question: true } : {}),
    }))
    .filter((g) => g.gap)
  const questions = (Array.isArray(src.questions) ? src.questions : [])
    .map((q, i) => (typeof q === 'string'
      ? { id: `q${i + 1}`, question: clean(q) }
      : { id: clean(q?.id) || `q${i + 1}`, question: clean(q?.question ?? q?.text), ...(clean(q?.why) ? { why: clean(q.why) } : {}) }))
    .filter((q) => q.question)
  const sources = (Array.isArray(src.sources) ? src.sources : [])
    .map((s) => ({
      url: clean(s?.url ?? s?.link),
      title: clean(s?.title ?? s?.name),
      ...(clean(s?.read_at ?? s?.readAt ?? s?.read) ? { read_at: clean(s?.read_at ?? s?.readAt ?? s?.read) } : {}),
      ...(cleanMultiline(s?.quote) ? { quote: cleanMultiline(s.quote) } : {}),
    }))
    .filter((s) => s.url || s.title)
  const objections = (Array.isArray(src.objections) ? src.objections : [])
    .map((o) => ({
      objection: cleanMultiline(o?.objection),
      response: cleanMultiline(o?.response),
      ...(Array.isArray(o?.cites) ? { cites: o.cites.map((c) => clean(c)).filter(Boolean) } : {}),
    }))
    .filter((o) => o.objection && o.response)
  const draft = src.draft && typeof src.draft === 'object'
    ? {
        ...(cleanMultiline(src.draft.reply) ? { reply: cleanMultiline(src.draft.reply) } : {}),
        ...(cleanMultiline(src.draft.message) ? { message: cleanMultiline(src.draft.message) } : {}),
        ...(cleanMultiline(src.draft.cv_notes) ? { cv_notes: cleanMultiline(src.draft.cv_notes) } : {}),
        ...(cleanMultiline(src.draft.cover) ? { cover: cleanMultiline(src.draft.cover) } : {}),
      }
    : {}
  const lead = src.lead && typeof src.lead === 'object'
    ? {
        ...(clean(src.lead.channel) ? { channel: clean(src.lead.channel) } : {}),
        ...(clean(src.lead.sender) ? { sender: clean(src.lead.sender) } : {}),
        ...(clean(src.lead.organisation) ? { organisation: clean(src.lead.organisation) } : {}),
        ...(clean(src.lead.received_at) ? { received_at: clean(src.lead.received_at) } : {}),
        ...(clean(src.lead.message_ref) ? { message_ref: clean(src.lead.message_ref) } : {}),
      }
    : null
  return {
    schema: CASE_SCHEMA,
    app_id: appId,
    employer: clean(src.employer),
    role: clean(src.role),
    source: clean(src.source),
    tier: src.tier === 'quick' ? 'quick' : 'full',
    decision: ['pursue', 'hold', 'set_aside'].includes(src.decision ?? src.recommendation) ? (src.decision ?? src.recommendation) : 'pursue',
    ...(clean(src.negative_reason ?? src.negativeReason ?? src.reason) ? { negative_reason: clean(src.negative_reason ?? src.negativeReason ?? src.reason) } : {}),
    ...(lead ? { lead } : {}),
    needs,
    evidence,
    gaps,
    questions,
    sources,
    objections,
    positioning: cleanMultiline(src.positioning),
    narrative: cleanMultiline(src.narrative),
    draft,
    next_step: cleanMultiline(src.next_step),
    ...(clean(src.built_at) ? { built_at: clean(src.built_at) } : {}),
    ...(clean(src.built_by) ? { built_by: clean(src.built_by) } : {}),
  }
}

/**
 * Deterministic checks on one case. Returns { errors, warnings, cites, usable: { paths, qualify } }.
 * A cite is a usable model path; a claim with no usable cite must be a named gap, never an invented fact.
 */
export function validateCase(root, appId, input) {
  const errors = []
  const warnings = []
  if (!APP_ID.test(String(appId ?? ''))) return { errors: [`app_id must look like YYYY-MM-DD-company-role, got ${JSON.stringify(appId)}`], warnings, cites: [], usable: { paths: new Set(), qualify: new Set() } }
  const c = normaliseCase(appId, input)
  if (!c.employer) errors.push('employer is required')
  if (!c.role) errors.push('role is required')
  if (!c.needs.length) errors.push('at least one employer need is required (needs: [{id, need, source}])')
  const needIds = new Set()
  for (const n of c.needs) {
    if (!n.id) errors.push('every need needs an id')
    if (needIds.has(n.id)) errors.push(`duplicate need id ${n.id}`)
    needIds.add(n.id)
    if (!n.source) warnings.push(`need ${n.id} names no source (the advert, a mail or the company research)`)
  }
  let items = []
  try { items = usable(root).items ?? [] } catch (error) { errors.push(`could not read the applicant model: ${error.message}`) }
  const byPath = new Map(items.map((i) => [i.path, i]))
  const cites = []
  for (const e of c.evidence) {
    if (e.need_id && !needIds.has(e.need_id)) errors.push(`evidence cites unknown need ${e.need_id}: "${e.claim.slice(0, 60)}"`)
    if (!e.cites?.length && !e.gap) errors.push(`evidence has no cite and no named gap: "${e.claim.slice(0, 80)}"`)
    for (const cite of e.cites ?? []) {
      const item = byPath.get(cite)
      if (!item) { errors.push(`evidence cites ${cite}, which is not a usable applicant model value`); continue }
      cites.push(cite)
      const usage = item.usage ?? 'usable'
      if (usage === 'qualify_if_used') {
        if (!e.qualifier) errors.push(`evidence cites ${cite}, which needs its qualifier (usage_note: ${item.usage_note ?? 'qualify_if_used'})`)
        else if (item.usage_note && !e.qualifier.toLowerCase().includes(String(item.usage_note).split(/[.;]/)[0].trim().toLowerCase().slice(0, 12))) warnings.push(`check the qualifier for ${cite} follows: ${item.usage_note}`)
      } else if (usage !== 'usable') {
        errors.push(`evidence cites ${cite}, whose usage is ${usage}; it cannot go out as a plain claim`)
      }
    }
  }
  for (const need of c.needs) {
    const hasEvidence = c.evidence.some((e) => e.need_id === need.id && (e.cites?.length || e.gap))
    const hasGap = c.gaps.some((g) => g.need_id === need.id)
    if (!hasEvidence && !hasGap) errors.push(`need ${need.id} has no evidence and no named gap: "${need.need.slice(0, 70)}"`)
  }
  const questionText = c.questions.map((q) => q.question.toLowerCase()).join(' ')
  for (const g of c.gaps) {
    if (!g.handling && !g.question) errors.push(`gap "${g.gap.slice(0, 70)}" needs a handling or a question for the owner`)
    if ((g.owner_question || g.question) && !c.questions.length) errors.push(`gap "${g.gap.slice(0, 70)}" asks the owner but questions is empty`)
    if (g.question && questionText && !questionText.includes(g.question.toLowerCase().slice(0, 20))) warnings.push(`gap asks a question that is not in questions: ${g.question}`)
  }
  for (const q of c.questions) {
    if (!q.question) errors.push('a question is empty')
    if (q.question.endsWith('?')) continue
    warnings.push(`question may not be a question: "${q.question.slice(0, 70)}"`)
  }
  for (const s of c.sources) {
    if (!s.url || !s.title) errors.push('every source needs a url and a title')
    if (!/^https?:\/\//i.test(s.url ?? '')) errors.push(`source url must be http(s): ${s.url}`)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s.read_at ?? '')) errors.push(`source "${s.title}" needs read_at as YYYY-MM-DD`)
  }
  for (const o of c.objections) {
    for (const cite of o.cites ?? []) if (!byPath.has(cite)) errors.push(`objection cites ${cite}, which is not a usable applicant model value`)
  }
  if (!c.positioning) errors.push('positioning is required')
  if (!c.next_step) errors.push('next_step is required')
  if (c.decision === 'set_aside' && !c.negative_reason) errors.push('a set_aside case needs a negative_reason')
  if (c.tier === 'full') {
    if (!c.narrative) errors.push('a full case needs a narrative')
    if (!c.draft.reply && !c.draft.message && !c.draft.cover) errors.push('a full case needs a draft reply or message')
    if (!c.sources.length) errors.push('a full case needs at least one dated source for the company or role research')
    if (!c.evidence.some((e) => e.cites?.length)) errors.push('a full case needs at least one claim grounded in usable applicant model evidence')
  } else {
    warnings.push('quick case: complete it before it can be ready to send')
  }
  return { errors, warnings, cites: [...new Set(cites)], usable: { paths: new Set(byPath.keys()), qualify: new Set([...byPath.values()].filter((i) => i.usage === 'qualify_if_used').map((i) => i.path)) } }
}

/** Render the case as a readable markdown document for the owner and the dossier. */
export function caseMarkdown(c) {
  const lines = [`# Hiring case: ${c.role} at ${c.employer}`, '']
  lines.push(`- **App:** ${c.app_id}`, `- **Tier:** ${c.tier}`, `- **Decision:** ${c.decision}${c.negative_reason ? ` (${c.negative_reason})` : ''}`)
  if (c.source) lines.push(`- **Source:** ${c.source}`)
  if (c.next_step) lines.push(`- **Next step:** ${c.next_step}`)
  lines.push('')
  if (c.positioning) lines.push('## Positioning', '', c.positioning, '')
  if (c.narrative) lines.push('## Narrative', '', c.narrative, '')
  if (c.needs.length) {
    lines.push('## What the employer needs', '')
    for (const n of c.needs) lines.push(`- **${n.id}:** ${n.need}${n.source ? ` _(${n.source})_` : ''}`)
    lines.push('')
  }
  if (c.evidence.length) {
    lines.push('## Evidence map', '')
    for (const e of c.evidence) {
      const cites = (e.cites ?? []).map((x) => `\`${x}\``).join(', ')
      lines.push(`- ${e.need_id ? `**${e.need_id}** ` : ''}${e.claim}${e.gap ? ` _(gap: ${e.gap})_` : cites ? ` _(${cites}${e.qualifier ? `; ${e.qualifier}` : ''})_` : ''}`)
    }
    lines.push('')
  }
  if (c.gaps.length) {
    lines.push('## Gaps', '')
    for (const g of c.gaps) lines.push(`- ${g.gap}${g.handling ? ` Handling: ${g.handling}` : ''}${g.question ? ` Ask: ${g.question}` : ''}`)
    lines.push('')
  }
  if (c.questions.length) {
    lines.push('## Questions for the owner', '')
    for (const q of c.questions) lines.push(`- ${q.question}${q.why ? ` _(${q.why})_` : ''}`)
    lines.push('')
  }
  if (c.sources.length) {
    lines.push('## Research sources', '')
    for (const s of c.sources) lines.push(`- [${s.title}](${s.url})${s.read_at ? `, read ${s.read_at}` : ''}${s.quote ? `: ${s.quote}` : ''}`)
    lines.push('')
  }
  if (c.objections.length) {
    lines.push('## Objections and answers', '')
    for (const o of c.objections) lines.push(`- **${o.objection}** ${o.response}`)
    lines.push('')
  }
  if (c.draft?.reply || c.draft?.message || c.draft?.cover || c.draft?.cv_notes) {
    lines.push('## Draft')
    if (c.draft.reply) lines.push('', '### Reply', '', c.draft.reply)
    if (c.draft.message) lines.push('', '### Message', '', c.draft.message)
    if (c.draft.cover) lines.push('', '### Cover', '', c.draft.cover)
    if (c.draft.cv_notes) lines.push('', '### CV notes', '', c.draft.cv_notes)
    lines.push('')
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}

const slugOf = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64) || 'employer'
const readKnowledge = (file, fallback) => readJson(file, null) ?? fallback

/** Fold one case's proof, objections and dated company research into the person-level knowledge caches. */
export function updateKnowledge(root, caseObj, caseSha, { now = new Date() } = {}) {
  const dir = join(paths(root).root, KNOWLEDGE_DIR)
  const at = now.toISOString().replace(/\.\d{3}Z$/, 'Z')
  mkdirSync(join(dir, 'companies'), { recursive: true })
  const addUnique = (list, item, keyOf) => { const seen = new Set(list.map(keyOf)); return seen.has(keyOf(item)) ? list.map((x) => (keyOf(x) === keyOf(item) ? { ...x, ...item } : x)) : [...list, item] }
  if (caseObj.evidence.some((e) => e.cites?.length)) {
    const file = join(dir, 'proof-bank.json')
    const bank = readKnowledge(file, { schema: PROOF_SCHEMA, cards: [] })
    let cards = Array.isArray(bank.cards) ? bank.cards : []
    for (const e of caseObj.evidence) {
      if (!e.cites?.length) continue
      const id = 'proof-' + sha256([e.claim, ...e.cites, e.qualifier ?? ''].join('\n')).slice(0, 12)
      cards = addUnique(cards, { id, claim: e.claim, cites: e.cites, ...(e.qualifier ? { qualifier: e.qualifier } : {}), best_for: [caseObj.employer], app_ids: [caseObj.app_id], updated_at: at }, (c) => c.id)
    }
    writeJson(file, { schema: PROOF_SCHEMA, updated_at: at, cards: cards.map((c) => ({ ...c, app_ids: [...new Set([...(c.app_ids ?? []), caseObj.app_id])], best_for: [...new Set([...(c.best_for ?? []), caseObj.employer])] })) })
  }
  if (caseObj.objections.length) {
    const file = join(dir, 'objections.json')
    const bank = readKnowledge(file, { schema: OBJECTIONS_SCHEMA, objections: [] })
    let objections = Array.isArray(bank.objections) ? bank.objections : []
    for (const o of caseObj.objections) {
      const id = 'obj-' + sha256([o.objection, o.response].join('\n')).slice(0, 12)
      objections = addUnique(objections, { id, objection: o.objection, response: o.response, ...(o.cites?.length ? { cites: o.cites } : {}), best_for: [caseObj.employer], app_ids: [caseObj.app_id], updated_at: at }, (x) => x.id)
    }
    writeJson(file, { schema: OBJECTIONS_SCHEMA, updated_at: at, objections: objections.map((o) => ({ ...o, app_ids: [...new Set([...(o.app_ids ?? []), caseObj.app_id])], best_for: [...new Set([...(o.best_for ?? []), caseObj.employer])] })) })
  }
  if (caseObj.sources.length || caseObj.needs.length) {
    const slug = slugOf(caseObj.employer)
    const file = join(dir, 'companies', `${slug}.json`)
    const held = readKnowledge(file, { schema: COMPANY_RESEARCH_SCHEMA, company: caseObj.employer, slug, sources: [], needs: [], app_ids: [] })
    let sources = Array.isArray(held.sources) ? held.sources : []
    for (const s of caseObj.sources) sources = addUnique(sources, { ...s, app_id: caseObj.app_id }, (x) => x.url)
    let needs = Array.isArray(held.needs) ? held.needs : []
    for (const n of caseObj.needs) needs = addUnique(needs, { need: n.need, source: n.source ?? null, app_id: caseObj.app_id }, (x) => String(x.need).toLowerCase())
    writeJson(file, { schema: COMPANY_RESEARCH_SCHEMA, company: caseObj.employer, slug, sources, needs, app_ids: [...new Set([...(held.app_ids ?? []), caseObj.app_id])], case_sha: caseSha, updated_at: at })
  }
  return { dir: KNOWLEDGE_DIR }
}

/** Build and write one case. Refuses, writing nothing, when the deterministic checks fail. */
export function buildCase(root, appId, input, { by = 'agent', model = null, dryRun = false, now = new Date() } = {}) {
  validApp(appId)
  if (!model || !String(model).trim()) throw new Error('case build: model is required (the agent model that built the case)')
  const c = normaliseCase(appId, input)
  c.built_at = c.built_at || now.toISOString().replace(/\.\d{3}Z$/, 'Z')
  c.built_by = c.built_by || `${by}, ${String(model).trim()}`
  const check = validateCase(root, appId, c)
  if (check.errors.length) throw new Error('case build refused: ' + check.errors.join('; '))
  const sha = shaOfCase(c)
  const files = casePaths(root, appId)
  if (!dryRun) {
    writeJson(files.json, c)
    writeFileSync(files.md, caseMarkdown(c))
    updateKnowledge(root, c, sha, { now })
  }
  return { app_id: appId, case: c, case_sha: sha, files: [files.json, files.md], warnings: check.warnings, dry_run: dryRun, wrote: !dryRun, revision: modelRevision(root) }
}

/** Check a stored case (or a proposed one): read-only. */
export function checkCase(root, appId, input = null) {
  if (input) {
    const check = validateCase(root, appId, input)
    return { app_id: appId, ok: check.errors.length === 0, errors: check.errors, warnings: check.warnings, case_sha: shaOfCase(normaliseCase(appId, input)) }
  }
  const held = readCase(root, appId)
  if (!held) return { app_id: appId, ok: false, errors: ['no hiring case yet; build it with hj case build'], warnings: [], case_sha: null }
  const check = validateCase(root, appId, held.case)
  return { app_id: appId, ok: check.errors.length === 0, errors: check.errors, warnings: check.warnings, case_sha: held.sha }
}

export function readAudit(root, appId) {
  validApp(appId)
  const data = readJson(auditFile(root, appId), null)
  return data && typeof data === 'object' ? data : null
}

export function readCritic(root, appId) {
  validApp(appId)
  const data = readJson(criticFile(root, appId), null)
  return data && typeof data === 'object' ? data : null
}

const reviewBriefFile = (name) => {
  const here = dirname(new URL(import.meta.url).pathname)
  return join(here, '..', '..', 'harness', 'dsh', 'haxjobs', 'review', name)
}

function readBriefTemplate(name, fallback) {
  try { return readFileSync(reviewBriefFile(name), 'utf8') } catch { return fallback }
}

/** The fresh evidence auditor's brief: the case, its cites, sources and gaps; no fit score and no send power. */
export function auditBrief(root, appId) {
  const held = readCase(root, appId)
  if (!held) throw new Error(`${appId}: no hiring case yet; build it before auditing`)
  const template = readBriefTemplate('auditor.md', '# Evidence auditor\n\nYou are a fresh-context, read-only evidence auditor. Check that the person could defend every line in an interview, that every hard fact (employer, date, grade, qualification, number, result) is on record, and that company facts are dated. You are not a background check. Return pass or fail, issues and exact fixes. Never invent a fact and never send or bin anything.')
  const c = held.case
  // The auditor is fresh and read-only: give it the value behind every cite so it can check provenance without calling
  // tools, and never ask the read-only reader to record its own verdict.
  let citedValues = []
  try {
    const byPath = new Map((usable(root).items ?? []).map((i) => [i.path, i]))
    const cites = [...new Set([...(c.evidence ?? []).flatMap((e) => e.cites ?? []), ...(c.objections ?? []).flatMap((o) => o.cites ?? [])])]
    citedValues = cites.map((path) => {
      const item = byPath.get(path)
      return item ? { path, value: item.value, usage: item.usage ?? 'usable', ...(item.usage_note ? { usage_note: item.usage_note } : {}) } : { path, missing: true }
    })
  } catch { citedValues = [] }
  return {
    app_id: appId,
    case_sha: held.sha,
    brief: [
      template.trim(),
      '',
      '## The case to audit',
      '',
      `App: ${appId}`,
      `Employer: ${c.employer}`,
      `Role: ${c.role}`,
      `Tier: ${c.tier}`,
      `Case sha: ${held.sha}`,
      '',
      '```json',
      JSON.stringify(c, null, 2),
      '```',
      '',
      '## Applicant model values behind the cites (read-only extract)',
      '',
      '```json',
      JSON.stringify(citedValues, null, 2),
      '```',
      '',
      'Return ONLY the JSON verdict object above. Hax records it with `hj case audit ' + appId + ' --record ...` using the case sha shown. A failure lists exact issues and fixes; do not edit the case, do not send and do not bin.',
    ].join('\n'),
  }
}

/** Save the evidence auditor's verdict; current only while its case_sha matches the stored case. */
export function saveAudit(root, appId, { verdict, issues = [], model = null, by = 'agent', now = new Date() } = {}, { dryRun = false } = {}) {
  validApp(appId)
  const held = readCase(root, appId)
  if (!held) throw new Error(`${appId}: no hiring case yet; build it before auditing`)
  if (!['pass', 'fail'].includes(verdict)) throw new Error('case audit: verdict must be pass or fail')
  if (!model || !String(model).trim()) throw new Error('case audit: model is required (the fresh auditor model)')
  const list = (Array.isArray(issues) ? issues : [issues]).map((x) => cleanMultiline(typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean)
  if (verdict === 'fail' && !list.length) throw new Error('case audit: a fail needs at least one issue')
  const record = {
    schema: AUDIT_SCHEMA, app_id: appId, verdict, issues: list, checked_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    auditor: 'fresh-context evidence auditor', by, model: String(model).trim(), case_sha: held.sha,
  }
  if (!dryRun) writeJson(auditFile(root, appId), record)
  return { app_id: appId, audit: record, case_sha: held.sha, dry_run: dryRun, wrote: !dryRun, file: `campaign/applications/${appId}/${AUDIT_FILE}` }
}

/** The blind recruiter critic's brief: only role, research and outgoing materials; no fit score, audit or Hax reasoning. */
export function criticBrief(root, appId) {
  const held = readCase(root, appId)
  if (!held) throw new Error(`${appId}: no hiring case yet; build it before the critic reads`)
  const template = readBriefTemplate('critic.md', '# Blind recruiter critic\n\nRead only the role, the company research and the outgoing materials. Decide advance or reject, give a probability and the reasons for and against, and name the top three improvements. You have no send or bin power and you do not see the fit score or the audit.')
  const c = held.case
  const blind = {
    employer: c.employer, role: c.role, source: c.source, lead: c.lead ?? null,
    needs: c.needs, evidence: c.evidence.map((e) => ({ ...(e.need_id ? { need_id: e.need_id } : {}), claim: e.claim, ...(e.qualifier ? { qualifier: e.qualifier } : {}) })),
    sources: c.sources, positioning: c.positioning, narrative: c.narrative, objections: c.objections, gaps: c.gaps, draft: c.draft, next_step: c.next_step,
  }
  return {
    app_id: appId,
    case_sha: held.sha,
    brief: [
      template.trim(),
      '',
      '## The opportunity and what would go out',
      '',
      '```json',
      JSON.stringify(blind, null, 2),
      '```',
      '',
      'Return ONLY the JSON object above. Hax records it with `hj case critic ' + appId + ' --record ...` using the case sha shown. Advise only: never edit, send or bin; you have no tools and need none.',
    ].join('\n'),
  }
}

/** Save the blind critic's judgement; current only while its case_sha matches the stored case. */
export function saveCritic(root, appId, { advance, probability, reasons_for = [], reasons_against = [], improvements = [], model = null, by = 'agent', now = new Date() } = {}, { dryRun = false } = {}) {
  validApp(appId)
  const held = readCase(root, appId)
  if (!held) throw new Error(`${appId}: no hiring case yet; build it before the critic reads`)
  if (typeof advance !== 'boolean') throw new Error('case critic: advance must be true or false')
  const p = Number(probability)
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new Error('case critic: probability must be between 0 and 1')
  if (!model || !String(model).trim()) throw new Error('case critic: model is required (the blind critic model)')
  const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]).map((x) => cleanMultiline(typeof x === 'string' ? x : JSON.stringify(x))).filter(Boolean)
  const record = {
    schema: CRITIC_SCHEMA, app_id: appId, advance, probability: p,
    reasons_for: list(reasons_for), reasons_against: list(reasons_against), improvements: list(improvements),
    checked_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), critic: 'blind recruiter critic', by, model: String(model).trim(), case_sha: held.sha,
  }
  if (!dryRun) writeJson(criticFile(root, appId), record)
  return { app_id: appId, critic: record, case_sha: held.sha, dry_run: dryRun, wrote: !dryRun, file: `campaign/applications/${appId}/${CRITIC_FILE}` }
}

const freshness = (record, sha) => {
  if (!record) return { present: false, current: false, stale: false }
  const current = record.case_sha === sha
  return { present: true, current, stale: !current, checked_at: record.checked_at ?? null, ...(record.verdict ? { verdict: record.verdict } : {}), ...(typeof record.advance === 'boolean' ? { advance: record.advance, probability: record.probability } : {}) }
}

/**
 * Whether the case is ready for the owner to name a send. Ready needs a full case that passes every check, a current
 * passing audit and a current advancing blind critic; an agent may not call a role ready on its own.
 */
export function caseReady(root, appId) {
  validApp(appId)
  const held = readCase(root, appId)
  if (!held) return { app_id: appId, ready: false, state: 'no_case', reasons: ['no hiring case yet'], case_sha: null, audit: null, critic: null }
  const check = validateCase(root, appId, held.case)
  const audit = readAudit(root, appId)
  const critic = readCritic(root, appId)
  const auditState = freshness(audit, held.sha)
  const criticState = freshness(critic, held.sha)
  const reasons = []
  if (check.errors.length) reasons.push(...check.errors)
  if (held.case.tier !== 'full') reasons.push('quick case: a full case is needed before it can be ready to send')
  if (held.case.decision !== 'pursue') reasons.push(`the case is ${held.case.decision}${held.case.negative_reason ? `: ${held.case.negative_reason}` : ''}, not pursue`)
  if (!auditState.present) reasons.push('no evidence auditor record')
  else if (!auditState.current) reasons.push('the evidence auditor record is stale; audit the current case')
  else if (auditState.verdict !== 'pass') reasons.push('the evidence auditor did not pass this case')
  if (!criticState.present) reasons.push('no blind recruiter critic record')
  else if (!criticState.current) reasons.push('the blind critic record is stale; the critic must read the current case')
  else if (criticState.advance !== true) reasons.push('the blind recruiter critic did not say advance')
  const ready = reasons.length === 0
  const state = ready ? 'ready' : check.errors.length ? 'case_invalid' : held.case.tier !== 'full' ? 'needs_full_case' : held.case.decision !== 'pursue' ? 'not_pursuing' : !auditState.present || !auditState.current ? 'needs_audit' : auditState.verdict !== 'pass' ? 'audit_failed' : !criticState.present || !criticState.current ? 'needs_critic' : 'critic_reject'
  return { app_id: appId, ready, state, reasons, case_sha: held.sha, tier: held.case.tier, decision: held.case.decision, audit: auditState, critic: criticState, check: { ok: check.errors.length === 0, errors: check.errors, warnings: check.warnings }, files: casePaths(root, appId) }
}

/** A hard gate or legitimacy failure is the one fast named skip; everything else needs a completed case and audit. */
export function hardSkipReason(root, appId) {
  validApp(appId)
  const dir = appDir(root, appId)
  let gates = readJson(join(dir, 'assess', 'gates.json'), null)
  if (gates?.data) gates = gates.data
  if (gates && (gates.stopped_at || gates.verdict === 'fail')) {
    const failed = (gates.gates ?? []).filter((g) => g.result === 'fail').map((g) => `${g.gate}: ${g.detail}`).join('; ')
    return `hard gate ${gates.stopped_at ?? 'failed'}${failed ? ` (${failed})` : ''}`
  }
  let leg = readJson(join(dir, 'assess', 'legitimacy.json'), null)
  if (leg?.data) leg = leg.data
  if (leg && (leg.verdict === 'fail' || leg.source?.verdict === 'fail')) return `legitimacy check failed${leg.source?.rules?.length ? ` (${leg.source.rules.join('; ')})` : ''}`
  try {
    const latest = effective(readTimeline(paths(root).timeline).events).filter((e) => e.app_id === appId).at(-1)
    if (latest?.event === 'role/scored' && latest.override !== true && latest.verdict === 'SKIP' && latest.source_verdict && !['verified', 'pass', 'ok', 'unknown'].includes(String(latest.source_verdict).toLowerCase())) return `source check ${latest.source_verdict}`
  } catch { /* no timeline yet */ }
  return null
}

const DEFAULT_REASON = /^(Not this one|Put aside|Not for me|Not for you)\b/i

/**
 * Guard for an agent-initiated bin. The owner's own caller is never blocked. A hard gate or source failure is a fast
 * named skip; otherwise the agent needs a completed case, a named negative reason and a current passing audit.
 */
export function assertAgentBin(root, appId, args = {}, { by = 'agent' } = {}) {
  if (by !== 'agent') return { allowed: true, owner: true }
  const reason = clean(args.reason)
  if (!reason || DEFAULT_REASON.test(reason)) throw new Error(`an agent cannot put ${appId} aside without a named negative reason; build the case, audit it and pass the reason`)
  const hard = hardSkipReason(root, appId)
  if (hard) return { allowed: true, hard_gate: hard, reason }
  const held = readCase(root, appId)
  if (!held) throw new Error(`${appId}: no hiring case yet. Build a case, get a fresh auditor pass and a named negative reason before putting it aside; or ask the owner`)
  const check = validateCase(root, appId, held.case)
  if (check.errors.length) throw new Error(`${appId}: the hiring case is not complete: ${check.errors.slice(0, 3).join('; ')}`)
  if (held.case.decision !== 'set_aside') throw new Error(`${appId}: the case decision is ${held.case.decision}, not set_aside; update the case before binning`)
  if (!held.case.negative_reason) throw new Error(`${appId}: the case needs a negative_reason before binning`)
  const audit = readAudit(root, appId)
  if (!audit || audit.case_sha !== held.sha) throw new Error(`${appId}: the evidence auditor record is missing or stale; audit the current case before binning`)
  if (audit.verdict !== 'pass') throw new Error(`${appId}: the evidence auditor did not pass this case; fix the audit issues before binning`)
  return { allowed: true, case_sha: held.sha, negative_reason: held.case.negative_reason, reason }
}

/** Record an inbound recruiter lead and its message, without touching the timeline or sending anything. */
export function leadAdd(root, appId, input = {}, { by = 'agent', model = null, dryRun = false, now = new Date() } = {}) {
  validApp(appId)
  if (!model || !String(model).trim()) throw new Error('lead add: model is required (the caller)')
  const company = clean(input.company)
  const role = clean(input.role)
  if (!company) throw new Error('lead add: company is required')
  if (!role) throw new Error('lead add: role is required')
  const src = input.lead && typeof input.lead === 'object' ? input.lead : {}
  const lead = {
    ...(clean(src.channel) ? { channel: clean(src.channel) } : {}),
    ...(clean(src.sender) ? { sender: clean(src.sender) } : {}),
    ...(clean(src.organisation) ? { organisation: clean(src.organisation) } : { organisation: company }),
    ...(clean(src.received_at) ? { received_at: clean(src.received_at) } : {}),
    ...(clean(src.message_ref) ? { message_ref: clean(src.message_ref) } : {}),
  }
  if (!lead.channel) lead.channel = 'mail'
  if (!lead.received_at) lead.received_at = now.toISOString().replace(/\.\d{3}Z$/, 'Z')
  const text = cleanMultiline(input.source_text ?? input.message ?? '')
  const existing = readJob(root, appId)
  let rec = existing
  if (!rec) {
    try {
      rec = routeJob(root, appId, { now, dryRun, by: by === 'owner' ? 'owner' : 'agent', model, title: role, company, url: clean(input.url) || null }).job
    } catch (error) {
      if (dryRun) return { app_id: appId, lead, company, role, dry_run: true, wrote: false, route_error: error.message }
      rec = {
        schema: JOB_SCHEMA, app_id: appId, company, role, url: clean(input.url) || null, profile: null, track: null, agent: 'hax',
        strategy_id: null, strategy_version: null, path_id: null, state: 'routed', next: null, blockers: [], depends_on: [],
        write_scopes: [`campaign/applications/${appId}/`], assigned_by: by === 'owner' ? 'owner' : 'agent', assigned_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
        assigned_model: String(model).trim(), created_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), updated_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), history: [],
      }
    }
  }
  const merged = { ...lead, ...(text ? { source_excerpt: text.slice(0, 4000) } : {}) }
  if (!dryRun) {
    try { updateJob(root, appId, { lead: merged }, { now, by: by === 'owner' ? 'owner' : 'agent', model: String(model).trim() }) } catch { writeJson(join(paths(root).root, 'campaign', 'jobs', `${appId}.json`), { ...rec, lead: merged, updated_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z') }) }
    if (text) { mkdirSync(appDir(root, appId), { recursive: true }); writeFileSync(fileOf(root, appId, 'lead.md'), `# Lead: ${role} at ${company}\n\n${lead.channel} from ${lead.sender ?? 'unknown'}, ${lead.received_at}${lead.message_ref ? ` (${lead.message_ref})` : ''}\n\n${text}\n`) }
  }
  return { app_id: appId, company, role, lead: merged, file: `campaign/jobs/${appId}.json`, ...(text ? { message_file: `campaign/applications/${appId}/lead.md` } : {}), dry_run: dryRun, wrote: !dryRun, next_op: 'lead_ready', next: `Run op_run lead_ready for ${appId} (or hj op run lead_ready --app ${appId}) and carry out its brief: research, case, owner questions, draft, evidence auditor and blind critic. Do not stop at recording or advice.` }
}

/** The default workflow for a recruiter lead, for the `lead_ready` task operation and the lead skill. */
export function leadReadyBrief(root, appId) {
  validApp(appId)
  const rec = readJob(root, appId)
  const lead = rec?.lead ?? null
  const name = rec ? `${rec.role ?? appId} at ${rec.company ?? 'the employer'}` : appId
  const held = readCase(root, appId)
  const ready = caseReady(root, appId)
  return [
    `Get the lead ${name} (${appId}) ready for the owner. Follow the lead skill and keep to the applicant model. Nothing is sent, submitted or binned in this run.`,
    lead ? `Lead: ${lead.channel ?? 'message'} from ${lead.sender ?? 'unknown'}${lead.organisation ? ` at ${lead.organisation}` : ''}${lead.received_at ? `, ${lead.received_at}` : ''}.` : 'This lead has no recorded sender yet; read the mail or the message the owner pasted.',
    held ? `An existing case is present (${held.sha.slice(0, 12)}); start from it and update it rather than starting over.` : 'No case exists yet. Build one.',
    'Do this in order:',
    '1. Verify the sender and organisation and research the company and role with dated sources; save what matters in the case sources and needs. Use the browser or mail tools read-only where needed; do not send.',
    '2. Read the applicant model and the proof bank; map the strongest usable evidence to each employer need. Missing evidence is a named gap or a question, never an invented claim.',
    '3. Build the hiring case with `hj case build` (or MCP case_build). Its JSON fields are: employer, role, source, tier full|quick, decision pursue|hold|set_aside, negative_reason (if set_aside), lead, needs[{id, need, source}], evidence[{need_id, claim, cites[model path], qualifier?, gap?}], gaps[{need_id?, gap, handling?, question?, owner_question?}], questions[{question, why?}], sources[{url, title, read_at YYYY-MM-DD, quote?}], objections[{objection, response, cites?}], positioning, narrative, draft{reply, message?, cover?, cv_notes?}, next_step.',
    '4. Ask the owner only the questions only the owner can answer, through ask_user_question in its timed mode; call the tool for each real question (at most two) before you finish, and do not only list questions in your final reply. If ask_user_question is not a direct tool, it is a program tool inside run_code: await tools.ask_user_question({ questions: [{ id, question }] }). Carry on with independent work without blocking.',
    '5. Get a fresh evidence auditor pass and a fresh blind recruiter critic advance with `hj case audit` and `hj case critic`; revise until both are current and honest. Give each fresh subagent only its brief. If a subagent fails or times out, retry once with the same brief; if it still fails, record the failure and report it to the owner rather than waiting indefinitely or passing the case without the record.',
    '6. Run `hj case ready`. Report the case, the auditor issues, the critic doubts, the owner questions and the next step. Do not send, submit or set aside.',
    'If a hard gate or source failure makes this a fast skip, name the gate and the evidence; do not bin anything else without a completed case, a named negative reason and an auditor record.',
    'Before your final message: if any owner-owned question remains, call ask_user_question now (at most two; inside run_code as await tools.ask_user_question if it is not a direct tool); a question written only in your reply never reaches Needs you.',
    'A generic recruiter message with no job description is still a lead: build the case (quick or full) from what is known and the research, name the role ambiguity, ask the owner the questions that would change the answer and draft a reply that asks for the job ID and job description. Do not stop at advice or at asking for the JD alone. A mail or saved message that names a role or other opportunity is a lead too: triage it, then record and research the opportunity and build the case; do not stop at advice or a summary, even when the owner asks what you think.',
    ready.ready ? 'The case is currently ready for the owner to name a send.' : `The case is not ready yet: ${ready.reasons.slice(0, 3).join('; ')}.`,
  ].join('\n')
}

