// Plan 015 slice 13: the voice rules, shared by the campaign linter and the draft writer.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CODE = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const MONTHS = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b|\b(?:Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\b\.?\s+(?:(?:19|20)\d\d)\b/i
const WHEN_THEY_CAN_START = /\b(?:notice|start date|earliest start|available (?:from|to start|after)|(?:can|could|free to) (?:start|begin|join))\b/i
const WINDUPS = JSON.parse(readFileSync(join(CODE, 'hj', 'data', 'draft', 'windups.json'), 'utf8')).phrases

const ALL = Object.freeze({ cover_shape: true, timing: true, colon_list: true, contrast: true, windup: true, age_degree: true, right_to_work_section: true })

export function voiceProblems(body, { cover = false, rules = undefined } = {}) {
  const r = { ...ALL, ...(rules && typeof rules === 'object' ? rules : {}) }
  const out = []
  const text = String(body).replace(/<!--[\s\S]*?-->/g, ' ')
  // The rule is about work already done. When they can start, and their notice, has to say when.
  const told = text.split(/(?<=[.!?;])\s+|\n+/).filter((x) => !WHEN_THEY_CAN_START.test(x)).join('\n')
  if (r.timing && MONTHS.test(told)) out.push('timing: a month name in an answer (person rules 25: say what you did, not when)')
  if (r.timing && /\bfor\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:weeks?|months?|years?)\b/i.test(told)) out.push('timing: "for N weeks/months/years" (person rules 25)')
  if (r.timing && /\bsince\s+(?:19|20)\d\d\b/i.test(told)) out.push('timing: "since <year>" (person rules 25)')
  if (r.timing && /\bfrom\s+(?:19|20)\d\d\s+to\b/i.test(told) || /\bfrom\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b[^.]{0,30}\bto\b/i.test(told)) out.push('timing: "from ... to ..." (person rules 25)')
  if (r.timing && /\b(?:in|during)\s+(?:19|20)\d\d\b/i.test(told)) out.push('timing: a year in an answer (person rules 25)')
  if (r.colon_list && /:[^\n]*\n\s*[-*]\s+/.test(text) || /:[^\n]{0,80}\b\w+,\s*\w+\s+and\s+\w+/.test(text)) out.push('colon list: a colon introducing a list (Voice: use a full stop, a comma or a new sentence)')
  const last = text.trim().split(/(?<=[.!?])\s+/).at(-1) ?? ''
  if (r.contrast && /^[^.!?]*\b\w+,[^.!?]*\b\w+,\s*and\s+[^.!?]*[.!?]?$/i.test(last) && (last.match(/,/g) ?? []).length >= 2) out.push('three-part ending: the last sentence is three clauses joined by commas and "and" (Voice)')
  if (r.windup) for (const w of WINDUPS) if (text.toLowerCase().includes(String(w).toLowerCase())) out.push('wind-up: "' + w + '" (person rules 3: start with the point)')
  if (r.age_degree) for (const w of ['graduate', 'graduation', 'recent graduate', 'just finished', 'my degree', 'years old']) if (new RegExp('\\b' + w.replace(/ /g, '\\s+') + '\\b', 'i').test(text)) out.push('age or degree in prose: "' + w + '" (Voice)')
  const sections = String(body).split(/^## /m).filter((s) => s.trim())
  if (r.right_to_work_section) for (const s of sections) {
    const [heading, ...rest] = s.split('\n')
    if (!heading || /^Questions for owner/i.test(heading)) continue
    if (/\b(right to work|authorised to work|eligible to work|sponsorship|visa)\b/i.test(rest.join('\n')) && !/\b(right to work|sponsor\w*|visa|work authorisation|(?:authorised|eligible) to work)\b/i.test(heading)) out.push('right to work: said in a section that does not ask for it (person rules, Right to work)')
  }
  if (cover && r.cover_shape) {
    const letter = String(body).replace(/^\s*##\s+.*$/gm, '').trim()
    const words = letter.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
    const paras = letter.replace(/<!--[\s\S]*?-->/g, ' ').split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean)
    // The three paragraphs are the letter's body: a greeting and a sign-off do not count as one of them. A sign-off is a
    // short ending that says no sentence; the dots in an email or web address do not make it one.
    const bodyParas = paras.filter((p, i) => !(i === 0 && /^(dear|hi|hello)\b/i.test(p) && p.split(/\s+/).length <= 8))
    const signsOff = (p) => p.split(/\s+/).length <= 14 && !/[.!?](?:\s|$)/.test(p)
    while (bodyParas.length && signsOff(bodyParas.at(-1))) bodyParas.pop()
    if (words < 120 || words > 230) out.push('cover shape: ' + words + ' words, outside 120 to 230 (person rules 3)')
    if (bodyParas.length !== 3) out.push('cover shape: ' + bodyParas.length + ' paragraphs, not three (person rules 3)')
  }
  for (const s of text.split(/(?<=[.!?])\s+/)) if (s.split(/\s+/).filter(Boolean).length > 35) out.push('long sentence (warning): over 35 words')
  const firsts = text.split(/(?<=[.!?])\s+/).map((s) => s.trim().split(/\s+/)[0]?.toLowerCase()).filter(Boolean)
  const seen = new Map()
  for (const w of firsts) seen.set(w, (seen.get(w) ?? 0) + 1)
  for (const [w, n] of seen) if (n >= 3) out.push('same opening (warning): ' + n + ' sentences start with "' + w + '"')
  return out
}
