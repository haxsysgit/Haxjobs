// Plan 015 slice 13: the voice rules, shared by the campaign linter and the draft writer.
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const CODE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const MONTHS = /\b(January|February|March|April|May|June|July|August|September|October|November|December)\b/i
const WINDUPS = JSON.parse(readFileSync(join(CODE, 'hj', 'data', 'draft', 'windups.json'), 'utf8')).phrases

export function voiceProblems(body, { cover = false } = {}) {
  const out = []
  const text = String(body).replace(/<!--[\s\S]*?-->/g, ' ')
  if (MONTHS.test(text)) out.push('timing: a month name in an answer (person rules 25: say what you did, not when)')
  if (/\bfor\s+(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:weeks?|months?|years?)\b/i.test(text)) out.push('timing: "for N weeks/months/years" (person rules 25)')
  if (/\bsince\s+(?:19|20)\d\d\b/i.test(text)) out.push('timing: "since <year>" (person rules 25)')
  if (/\bfrom\s+(?:19|20)\d\d\s+to\b/i.test(text) || /\bfrom\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\b[^.]{0,30}\bto\b/i.test(text)) out.push('timing: "from ... to ..." (person rules 25)')
  if (/\b(?:in|during)\s+(?:19|20)\d\d\b/i.test(text)) out.push('timing: a year in an answer (person rules 25)')
  if (/:[^\n]*\n\s*[-*]\s+/.test(text) || /:[^\n]{0,80}\b\w+,\s*\w+\s+and\s+\w+/.test(text)) out.push('colon list: a colon introducing a list (Voice: use a full stop, a comma or a new sentence)')
  const last = text.trim().split(/(?<=[.!?])\s+/).at(-1) ?? ''
  if (/^[^.!?]*\b\w+,[^.!?]*\b\w+,\s*and\s+[^.!?]*[.!?]?$/i.test(last) && (last.match(/,/g) ?? []).length >= 2) out.push('three-part ending: the last sentence is three clauses joined by commas and "and" (Voice)')
  for (const w of WINDUPS) if (text.toLowerCase().includes(String(w).toLowerCase())) out.push('wind-up: "' + w + '" (person rules 3: start with the point)')
  for (const w of ['graduate', 'graduation', 'recent graduate', 'just finished', 'my degree', 'years old']) if (new RegExp('\\b' + w.replace(/ /g, '\\s+') + '\\b', 'i').test(text)) out.push('age or degree in prose: "' + w + '" (Voice)')
  const sections = String(body).split(/^## /m).filter((s) => s.trim())
  for (const s of sections) {
    const [heading, ...rest] = s.split('\n')
    if (!heading || /^Questions for owner/i.test(heading)) continue
    if (/\b(right to work|authorised to work|eligible to work|sponsorship|visa)\b/i.test(rest.join('\n')) && !/\b(right to work|sponsorship|visa|work authorisation|authorised to work)\b/i.test(heading)) out.push('right to work: said in a section that does not ask for it (person rules, Right to work)')
  }
  if (cover) {
    const letter = String(body).replace(/^\s*##\s+.*$/gm, '').trim()
    const words = letter.split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length
    const paras = letter.split(/\n\s*\n/).filter((p) => p.trim())
    // The three paragraphs are the letter's body: a greeting and a sign-off do not count as one of them.
    const bodyParas = paras
      .filter((p, i) => !(i === 0 && /^(dear|hi|hello)\b/i.test(p) && p.split(/\s+/).length <= 8))
      .filter((p, i, all) => !(i === all.length - 1 && p.split(/\s+/).length <= 6 && !/[.!?]/.test(p)))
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
