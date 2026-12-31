// Plan 015 slice 11: the draft plan, what each answer says before the agent says it.
//
// Code reads the score, evidence, facts, form and bank and decides: each written question's route (fixed, bank, owner or
// new), the requirements and details behind it, which detail leads, the terms it must use, the limit and the company fact
// it needs. The plan is a record after the score, so a re-scored role makes its draft stale.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { readTimeline } from '../timeline.mjs'
import { writeRecord, readChain, requireStep } from '../assess/records.mjs'
import { loadBank, answer } from '../answer.mjs'
import { loadModel } from '../model.mjs'
import { resolve } from '../../model/lib/objects.mjs'
import { overlapCount, evidenceWords } from '../campaign-text.mjs'
import { normalise } from '../assess/facts.mjs'

const LEVELS = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'data', 'draft', 'levels.json'), 'utf8'))
/** What a letter can lead with: something the person did or studied, never a right to work, a check or a preference. */
const WORK = /^(experience|project|achievement|education)\//
const DEFAULTS = { answer: 250, cover: [150, 200], message: 90 }
const WRITTEN = /string|text|textarea|paragraph|long answer|rich text/i
const COVER = /cover(ing)? letter|cover note|covering note/i
const MOTIVATION = /why (do you want|us|our|this)|why .*company|motivation|what attracts you|about you|tell us about yourself/i
const read = (root, appId, f) => JSON.parse(readFileSync(join(paths(root).applications, appId, 'assess', f), 'utf8')).data

/** The level a requirement is at: 0.5 under a desirable heading or lead-in, else 1. */
export function levelOf(text, posting) {
  const lines = String(posting ?? '').split(/\r?\n/)
  const needle = normalise(text).slice(0, 60)
  let at = lines.findIndex((l) => normalise(l).includes(needle))
  if (at < 0) return { level: 1, from: 'the posting does not show the requirement; essential' }
  const check = (line) => LEVELS.desirable.some((w) => normalise(line).includes(normalise(w)))
  if (check(lines[at])) return { level: 0.5, from: 'desirable: ' + lines[at].trim() }
  for (let i = at - 1; i >= 0 && i >= at - 10; i--) {
    const line = lines[i].trim()
    if (!line) continue
    if (/^#{1,6}\s/.test(line) || /:$/.test(line) || line.length < 90) {
      if (check(line)) return { level: 0.5, from: 'desirable: ' + line }
      if (/^#{1,6}\s/.test(line) || /:$/.test(line)) return { level: 1, from: 'essential: ' + line }
    }
  }
  return { level: 1, from: 'essential' }
}

function detailInfo(cite, model) {
  const r = resolve(model, cite)
  if (!r.ok) return null
  const owner = r.object?.values?.of ?? r.id
  const v = r.value
  const says = typeof v === 'string' ? v : v?.text ?? v?.summary ?? v?.outcome_line ?? v?.name ?? v?.title ?? null
  return { path: cite, owner, says }
}

function headerPaths(info, model) {
  const out = [info.path, info.owner]
  for (const f of ['title', 'employer', 'stack', 'name', 'purpose', 'outcome_line']) if (resolve(model, info.owner + '.' + f).ok) out.push(info.owner + '.' + f)
  return out
}

/** The questions on a form.md: title, type, required, options and any max N words or characters. */
export function formQuestions(form) {
  const out = []
  let current = null
  for (const line of String(form ?? '').split(/\r?\n/)) {
    const m = /^(\d+)\.\s+(.*?)\s+\(([^()]*)\)(.*)$/.exec(line.trim())
    if (m) {
      const [type, req] = m[3].split(',').map((x) => x.trim())
      const limit = /max\s+(\d+)\s*(words|characters)/i.exec(line)
      const options = /options:\s*(.+)$/.exec(m[4] ?? '')?.[1]
      current = { question: m[2].trim(), type, required: req === 'required', options: options ? options.split(' | ').map((x) => x.trim()) : [], max: limit ? { n: Number(limit[1]), unit: limit[2].toLowerCase() } : null }
      out.push(current)
      continue
    }
    // A form written since Plan 015 puts each option on its own indented line under the question.
    const o = /^\s+(?:[-*]|options:)\s*(.*)$/.exec(line)
    if (current && o && o[1].trim()) current.options.push(o[1].trim())
  }
  if (!out.length) for (const line of String(form ?? '').split(/\r?\n/)) if (line.trim() && !/^#|^Source:|^Read:|^---/.test(line.trim())) out.push({ question: line.trim(), type: 'text', required: false, options: [], max: null })
  return out
}

function routeOf(best) {
  if (!best) return 'new'
  if (best.autonomy === 'owner_only') return 'owner'
  if (best.answer !== null || best.render) return 'fixed'
  if (Array.isArray(best.sentences) && best.sentences.length) return 'bank'
  return 'new'
}

function show(value) {
  if (typeof value === 'string') return value
  if (typeof value === 'number') return String(value)
  if (Array.isArray(value)) return value.map(show).join(', ')
  if (value && typeof value === 'object' && value.number) return [value.country_code, value.number].filter(Boolean).join(' ')
  return value === null || value === undefined ? '' : JSON.stringify(value)
}

function fixedText(best, model) {
  if (best.answer !== null && best.answer !== undefined) {
    if (typeof best.answer === 'string') return best.answer
    if (Array.isArray(best.answer)) return best.answer.map(show).join(', ')
  }
  // A bank rule with answer_from is a value path, not a sentence to paste into the form.
  const from = Array.isArray(best.answer_from) ? best.answer_from : best.answer_from ? [best.answer_from] : []
  if (from.length && model) {
    const values = from.map((p) => resolve(model, p)).filter((x) => x.ok).map((x) => show(x.value))
    if (values.length) return values.join(', ')
  }
  if (best.answer !== null && best.answer !== undefined) return best.render ?? JSON.stringify(best.answer)
  return best.render ?? ''
}

function limitOf(q, kind) {
  if (q?.max) return { unit: q.max.unit, max: q.max.n, min: null }
  if (kind === 'cover') return { unit: 'words', min: DEFAULTS.cover[0], max: DEFAULTS.cover[1] }
  if (kind === 'message') return { unit: 'words', min: null, max: DEFAULTS.message }
  return { unit: 'words', min: null, max: DEFAULTS.answer }
}
const wordsOf = (limit) => limit.unit === 'characters' ? Math.floor(limit.max / 6) : limit.max

function budgetOf(limit) {
  const w = wordsOf(limit)
  return w <= 150 ? 2 : w <= 300 ? 3 : 4
}

/** Builds the plan for one role. The role's last role/scored line must be an assess commit (or an owner override). */
export function draftPlan(root, appId, { cover = false, outreach = false, lead: chosenLead = null, lead_why = null } = {}) {
  const { events } = readTimeline(paths(root).timeline)
  const last = events.filter((e) => e.app_id === appId && e.event === 'role/scored').at(-1)
  if (!last) throw new Error('draft plan: no role/scored line for ' + appId + '; assess it first (hj assess commit)')
  if (!last.assess_sha && last.override !== true) throw new Error('draft plan: the role was not scored by hj assess commit; a typed score cannot start a draft')
  if (!['APPLY', 'MAYBE'].includes(last.verdict)) throw new Error('draft plan: the role is ' + last.verdict + '; only APPLY or MAYBE can be drafted')
  const chain = readChain(root, appId)
  requireStep(chain, 'score')
  const role = join(paths(root).applications, appId)
  const score = read(root, appId, 'score.json'), evidence = read(root, appId, 'evidence.json'), facts = read(root, appId, 'facts.json')
  const bank = loadBank(root)
  const model = loadModel(root)
  const posting = readFileSync(join(role, 'posting.md'), 'utf8')
  const form = existsSync(join(role, 'assess', 'form.md')) ? readFileSync(join(role, 'assess', 'form.md'), 'utf8') : ''
  const questions = formQuestions(form)
  const reqs = (evidence.requirements ?? []).filter((r) => !r.floor)
  const count = reqs.length || 1
  const requirements = reqs.map((r, i) => {
    const level = levelOf(r.text, posting)
    const place = 1 - 0.5 * (i / count)
    const state = r.state === 'met' ? 1 : r.state === 'partial' ? 0.5 : 0
    return { text: r.text, state: r.state, cites: r.cites ?? [], weight: Math.round(state * level.level * place * 1000) / 1000, level: level.level, level_from: level.from, place: Math.round(place * 1000) / 1000 }
  })
  const details = {}
  requirements.forEach((r, i) => {
    for (const cite of r.cites) {
      const info = detailInfo(cite, model)
      if (!info) continue
      const d = details[cite] ?? (details[cite] = { ...info, rank: 0, first: i, answers: [], essential: false })
      d.rank += r.weight
      if (r.weight > 0) { d.answers.push(r.text); d.essential = d.essential || r.level === 1 }
    }
  })
  // Plan 053a: only what the advert asks for counts. Being paid, in production, used by a business or having a number
  // gives no head start: which of those matters depends on the reader, and that is Hax's to judge, with a reason.
  const ranked = Object.values(details).sort((a, b) => b.rank - a.rank || a.first - b.first)
  const works = ranked.filter((d) => WORK.test(d.path) && d.answers.length)
  const choices = works.some((d) => d.essential) ? works.filter((d) => d.essential) : works
  if (chosenLead) {
    if (!choices.some((d) => d.path === chosenLead)) throw new Error('draft plan: ' + chosenLead + ' cannot lead; it answers no essential requirement of this advert. What can: ' + (choices.map((d) => d.path).join(', ') || 'nothing in the evidence yet'))
    if (!String(lead_why ?? '').trim()) throw new Error('draft plan: lead_why is needed with lead: what this reader worries about, and why this answers it better than the others')
  }
  const lead = chosenLead ?? choices[0]?.path ?? null
  const common = new Set()
  if (requirements.length > 1) {
    const freq = new Map()
    for (const r of requirements) for (const w of new Set(evidenceWords(r.text))) freq.set(w, (freq.get(w) ?? 0) + 1)
    for (const [w, n] of freq) if (n >= Math.ceil(requirements.length / 2)) common.add(w)
  }
  const pieces = []
  let leadUsed = false
  const addPiece = (q, kind) => {
    const matched = answer(bank, q.question, q.options ?? [], model)
    // A cover and a message are written for this employer, never a fixed answer or a render instruction from the bank.
    const base = routeOf(matched.best)
    const route = (kind === 'cover' || kind === 'message') && base !== 'owner' ? 'new' : base
    const limit = limitOf(q, kind)
    const general = kind === 'cover' || MOTIVATION.test(q.question)
    let use = requirements.filter((r) => overlapCount(q.question, r.text) >= 2).map((r) => r.text)
    if (!use.length && general) use = [...requirements].sort((a, b) => b.weight - a.weight).slice(0, 3).map((r) => r.text)
    const byText = new Map(requirements.map((r) => [r.text, r]))
    const budget = budgetOf(limit)
    const chosen = []
    for (const text of use) {
      const r = byText.get(text)
      if (!r) continue
      for (const cite of r.cites) { const d = details[cite]; if (d && !chosen.some((x) => x.path === d.path) && !d.used) chosen.push(d) }
    }
    chosen.sort((a, b) => b.rank - a.rank)
    let picked = chosen.slice(0, budget)
    if (!leadUsed && lead && (kind === 'cover' || general) && details[lead]) {
      if (!picked.some((d) => d.path === lead)) picked = [details[lead], ...picked].slice(0, Math.max(1, budget))
      leadUsed = true
    }
    for (const d of picked) d.used = true
    const bankPaths = Array.isArray(matched.best?.answer_from) ? matched.best.answer_from : matched.best?.answer_from ? [matched.best.answer_from] : []
    const allowed = [...new Set([...picked.flatMap((d) => headerPaths(d, model)), ...bankPaths])]
    const terms = [...new Set(use.flatMap((text) => evidenceWords(text)).filter((w) => !common.has(w)))]
    pieces.push({
      id: 'p' + (pieces.length + 1), question: q.question, kind, route, bank: route === 'fixed' || route === 'bank' ? matched.best?.id ?? null : null,
      limit, budget, requirements: use, details: picked.map((d) => d.path), lead: !leadUsed && lead ? null : picked.some((d) => d.path === lead) ? lead : null,
      allowed, terms, needs_company: kind === 'cover' || general,
      ...(route === 'fixed' ? { text: fixedText(matched.best, model), answer: matched.best?.answer ?? null } : {}),
    })
    return pieces.at(-1)
  }
  const coverQuestion = questions.find((q) => COVER.test(q.question))
  for (const q of questions.filter((x) => WRITTEN.test(x.type) && !x.options.length)) addPiece(q, coverQuestion && q === coverQuestion ? 'cover' : 'answer')
  if (cover && !coverQuestion) addPiece({ question: 'Cover letter', type: 'textarea', options: [], max: null }, 'cover')
  if (outreach) addPiece({ question: 'Message to the hiring manager', type: 'textarea', options: [], max: null }, 'message')
  // The application's lead leads the cover, or the first general question, and no other piece: move it there if a
  // specific question picked it first.
  if (lead && pieces.length) {
    const leadPiece = pieces.find((p) => p.kind === 'cover') ?? pieces.find((p) => p.needs_company) ?? pieces[0]
    for (const p of pieces) {
      if (p === leadPiece) continue
      p.details = p.details.filter((d) => d !== lead)
      p.allowed = p.allowed.filter((x) => !x.startsWith(lead) && !x.startsWith((details[lead]?.owner ?? '') + '.'))
    }
    const info = details[lead]
    leadPiece.details = [lead, ...leadPiece.details].slice(0, Math.max(1, leadPiece.budget))
    if (info) leadPiece.allowed = [...new Set([...headerPaths(info, model), ...leadPiece.allowed])]
    leadPiece.lead = lead
  }
  return {
    app_id: appId, class: score.class, profile: evidence.profile, lead,
    lead_by: chosenLead ? 'Hax' : lead ? 'the advert' : null, lead_why: chosenLead ? String(lead_why).trim() : null,
    lead_choices: choices.map((d) => ({ path: d.path, work: d.owner, says: d.says, answers: d.answers })),
    requirements, pieces,
    limits: { answer: DEFAULTS.answer, cover: DEFAULTS.cover, message: DEFAULTS.message },
    form: questions.length,
  }
}

export function saveDraftPlan(root, appId, { cover = false, outreach = false, lead = null, lead_why = null, by = 'agent', model = null, dryRun = false } = {}) {
  const data = draftPlan(root, appId, { cover, outreach, lead, lead_why })
  const r = writeRecord(root, appId, 'draft-plan', data, { by, model, dryRun })
  return { ...r, data, ...(nextOf(data) ? { next: nextOf(data) } : {}) }
}

/** Said only while nobody has weighed one piece of work against another. */
function nextOf(d) {
  if (d.lead_by !== 'the advert' || new Set(d.lead_choices.map((c) => c.work)).size < 2) return null
  return 'More than one piece of work could open this. Before you write, weigh lead_choices against what this reader worries about most, then plan again with lead and lead_why. The order here is only the order of the advert.'
}

export function asPlanText(r) {
  const d = r.data
  const lines = [r.dry_run ? 'dry run: would write draft/plan.json; nothing written' : 'wrote ' + r.file + ': ' + d.pieces.length + ' piece(s), lead ' + (d.lead ?? 'none')]
  for (const p of d.pieces) lines.push('  ' + p.id + ' ' + p.route.padEnd(6) + ' ' + p.question + (p.bank ? ' [' + p.bank + ']' : '') + (p.details.length ? ' details: ' + p.details.join(', ') : ''))
  if (r.next) lines.push('  ' + r.next, ...d.lead_choices.map((c) => '    ' + c.path + ': ' + c.says))
  return lines.join('\n')
}
