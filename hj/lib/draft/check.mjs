// Plan 015 slice 13: the writing checks, the agent's sentences against the plan and the voice rules.
//
// Shape, limit, allowed paths, the lead, coverage, terms, the company tag, bank reuse and the owner's questions. Fixed
// answers are written by code whatever the input holds. Voice errors fail; the long sentence and same opening warnings
// are kept for the read-back.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createHash } from 'node:crypto'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'
import { writeRecord, readExtra } from '../assess/records.mjs'
import { loadBank, answer } from '../answer.mjs'
import { overlapCount, evidenceWords } from '../../../campaign/bin/lib/text.ts'
import { voiceProblems } from '../../../campaign/bin/lib/voice.mjs'
import { normalise } from '../assess/facts.mjs'

const KIND = { answers: 'answer', cover: 'cover', outreach: 'message' }
const STEPS = { answers: 'draft-answers', cover: 'draft-cover', outreach: 'draft-outreach' }
const FILE = { answers: 'answers.md', cover: 'cover.md', outreach: 'outreach.md' }
const OWNER = /^Questions for owner$/i

const read = (root, appId, step) => readExtra(root, appId, step).record?.data ?? null
const claimsOf = (line) => [...line.matchAll(/<!--\s*claims:\s*([^>]*?)-->/g)].flatMap((m) => m[1].split(/\s+/).filter(Boolean))
const companyOf = (line) => [...line.matchAll(/<!--\s*company:\s*([a-z0-9-]+)\s*-->/gi)].map((m) => m[1])
const strip = (s) => String(s).replace(/<!--[\s\S]*?-->/g, ' ').replace(/\s+/g, ' ').trim()
const wordsOf = (s) => strip(s).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length

function parse(text) {
  const out = []
  let cur = null
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const h = /^##\s+(.+)$/.exec(line)
    if (h) { cur = { heading: h[1].trim(), lines: [] }; out.push(cur); continue }
    if (cur) cur.lines.push(line)
  }
  return out
}
const sectionText = (s) => s.lines.join('\n').trim()

/** Checks one piece against the plan and the company facts. Returns { errors, warnings, text }. */
export function checkDraft({ plan, company, bank, piece, input }) {
  const kind = KIND[piece]
  const wanted = plan.pieces.filter((p) => p.kind === kind)
  if (!wanted.length) return { errors: ['draft: the plan has no ' + kind + ' piece'], warnings: [], text: String(input ?? '') }
  const errors = [], warnings = []
  const sections = parse(input)
  const ownerSection = sections.find((s) => OWNER.test(s.heading))
  const bodySections = sections.filter((s) => !OWNER.test(s.heading))
  const inputOrder = bodySections.map((s) => s.heading)
  const byHeading = new Map()
  for (const s of bodySections) { if (byHeading.has(s.heading)) errors.push('draft: the section "' + s.heading + '" appears twice'); byHeading.set(s.heading, s) }
  for (const p of wanted.filter((x) => x.route !== 'owner')) {
    let s = byHeading.get(p.question)
    if (!s) {
      if (p.route !== 'fixed') errors.push('draft: the section "' + p.question + '" is missing')
      if (p.route !== 'fixed') continue
      s = { heading: p.question, lines: [] }
      bodySections.push(s)
      sections.push(s)
      byHeading.set(p.question, s)
    }
    const section = s
    const raw = sectionText(section)
    const fixed = p.route === 'fixed'
    const body = fixed ? String(p.text ?? '') : raw
    if (fixed) section.lines = String(p.text ?? '').split('\n')
    const clean = strip(body)
    if (p.limit) {
      if (p.limit.unit === 'characters') { if (clean.length > p.limit.max) errors.push('draft: "' + p.question + '" is ' + clean.length + ' characters, over ' + p.limit.max) }
      else {
        const n = wordsOf(body)
        if (n > p.limit.max) errors.push('draft: "' + p.question + '" is ' + n + ' words, over ' + p.limit.max)
        if (p.limit.min && n < p.limit.min) errors.push('draft: "' + p.question + '" is ' + n + ' words, under ' + p.limit.min)
      }
    }
    if (!fixed) {
      const lines = body.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
      const cited = []
      for (const line of lines) for (const c of claimsOf(line)) { cited.push(c); if (!p.allowed.includes(c)) errors.push('draft: "' + p.question + '" cites ' + c + ', which is not in this piece\'s plan') }
      const firstClaim = lines.find((l) => claimsOf(l).length)
      if (p.lead && (!firstClaim || !claimsOf(firstClaim).includes(p.lead))) errors.push('draft: "' + p.question + '" does not lead with ' + p.lead)
      for (const text of p.requirements) {
        const req = plan.requirements.find((r) => r.text === text)
        if (!req) continue
        const covered = lines.some((l) => claimsOf(l).some((c) => (req.cites ?? []).includes(c)))
        if (!covered) errors.push('draft: "' + p.question + '" leaves "' + text + '" uncovered')
        const terms = new Set(evidenceWords(text))
        const cited = lines.filter((line) => claimsOf(line).some((c) => (req.cites ?? []).includes(c)))
        // One sentence that carries the requirement's terms is enough; a shared cite may cover several requirements.
        if (!cited.some((line) => evidenceWords(strip(line)).some((w) => terms.has(w)))) errors.push('draft: no sentence for "' + text + '" shares any of its terms')
      }
      if (p.needs_company) {
        const tagged = lines.filter((l) => companyOf(l).length)
        if (!tagged.length) errors.push('draft: "' + p.question + '" needs a sentence tagged with a company fact (<!-- company: c1 -->)')
        for (const line of tagged) {
          const id = companyOf(line)[0]
          const fact = (company?.facts ?? []).find((f) => f.id === id)
          if (!fact) { errors.push('draft: "' + p.question + '" tags company fact ' + id + ', which company.json does not hold'); continue }
          const shared = evidenceWords(strip(line)).filter((w) => new Set(evidenceWords(fact.text)).has(w))
          if (shared.length < 2) errors.push('draft: the company sentence in "' + p.question + '" shares fewer than two words with ' + id + ' (it could have been sent to any employer)')
        }
      }
      if (p.bank) {
        const entry = (bank?.entries ?? []).find((e) => e.id === p.bank)
        const middle = (entry?.answer_sentences ?? []).slice(1, -1)
        for (const sentence of middle) if (!normalise(clean).includes(normalise(sentence))) errors.push('draft: the bank answer\'s middle sentence is missing or changed: "' + String(sentence).slice(0, 80) + '"')
      }
      for (const v of voiceProblems(body, { cover: p.kind === 'cover' })) { if (/\(warning\)/.test(v)) warnings.push(v); else errors.push(v) }
    }
  }
  for (const p of wanted.filter((x) => x.route === 'owner')) {
    if (byHeading.has(p.question)) errors.push('draft: "' + p.question + '" is the owner\'s; it is not answered')
    const listed = ownerSection ? sectionText(ownerSection).split(/\r?\n/).some((l) => /^\s*[-*]\s+/.test(l) && l.replace(/^\s*[-*]\s+/, '').trim() === p.question) : false
    if (!listed) errors.push('draft: the owner\'s question "' + p.question + '" is not under ## Questions for owner')
  }
  const order = inputOrder.filter((h) => wanted.some((p) => p.question === h))
  const planOrder = wanted.filter((p) => p.route !== 'owner').map((p) => p.question)
  if (order.join('\n') !== planOrder.filter((h) => order.includes(h)).join('\n')) errors.push('draft: the sections are not in the plan\'s order')
  for (const s of bodySections) if (!wanted.some((p) => p.question === s.heading)) errors.push('draft: the section "' + s.heading + '" is not in the plan')
  // Write the sections in the plan's order: fixed fields may come before the agent's answers.
  const ordered = planOrder.map((q) => byHeading.get(q)).filter(Boolean)
  const text = ordered.map((s) => '## ' + s.heading + '\n\n' + sectionText(s)).join('\n\n') + (ownerSection ? '\n\n## ' + ownerSection.heading + '\n\n' + sectionText(ownerSection) : '')
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)], text: text + '\n' }
}

/** Checks a piece and, only when it passes, writes the role file and the draft record. */
export function saveDraftWrite(root, appId, piece, input, { by = 'agent', model = null, dryRun = false } = {}) {
  if (!KIND[piece]) throw new Error('draft write: --piece must be answers, cover or outreach')
  const plan = read(root, appId, 'draft-plan'), company = read(root, appId, 'draft-company')
  if (!plan) throw new Error('draft write: no plan for ' + appId + '; run hj draft plan first')
  const bank = loadBank(root)
  const r = checkDraft({ plan, company, bank, piece, input })
  if (r.errors.length) throw new Error('draft write: the draft was refused, nothing written:\n- ' + r.errors.join('\n- '))
  const file = join(paths(root).applications, appId, FILE[piece])
  const data = { piece, text_sha: createHash('sha256').update(r.text).digest('hex'), errors: [], warnings: r.warnings }
  const rec = writeRecord(root, appId, STEPS[piece], data, { by, model, dryRun })
  if (!dryRun) withLock(file, () => writeFileSync(file, r.text))
  return { ...rec, file, data, text: r.text }
}

export function asDraftWriteText(r) {
  return [r.dry_run ? 'dry run: would write ' + r.file + '; nothing written' : 'wrote ' + r.file + ' (' + r.data.text_sha.slice(0, 12) + ')', ...r.data.warnings.map((w) => '  warn: ' + w)].join('\n')
}
