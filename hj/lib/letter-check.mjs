// Plan 053a slice 4: a letter answers what the advert asks and makes up no hard fact.
//
// The bar is what the person could defend (owner, 24 December 2026), so habits, manner, lessons and ordinary duties are
// never looked at. Only what a reader can check is: numbers and dates, names, qualifications, grades and technologies.
// Problems stop a save. look_at only points something out.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { CODE_ROOT } from './code.mjs'
import { paths } from './root.mjs'
import { readExtra } from './assess/records.mjs'
import { draftPlan } from './draft/plan.mjs'

const TECH = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'model', 'schema', 'technologies.json'), 'utf8')).names
const MONTH = '(?:January|February|March|April|May|June|July|August|September|October|November|December)'
// Times, days of a month, phone numbers and addresses are arrangements, not claims about the person.
const NOT_A_CLAIM = [/<!--[\s\S]*?-->/g, /https?:\/\/\S+|www\.\S+|\S+@\S+\.\w+/g, /\+?\d[\d ]{8,}\d/g,
  /\b\d{1,2}[:.]\d{2}\s*(?:am|pm)?\b|\b\d{1,2}\s*(?:am|pm)\b/gi,
  new RegExp('\\b\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + MONTH + '(?:\\s+\\d{4})?|\\b' + MONTH + '\\s+\\d{1,2}(?:st|nd|rd|th)?\\b(?:,?\\s+\\d{4})?|\\b\\d{1,2}(?:st|nd|rd|th)\\b', 'gi')]
const SPELLED = { three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, hundred: 100, thousand: 1000 }
// Capitalised words that name nobody in particular.
const COMMON = new Set(('i dear hello hi kind regards best yours sincerely faithfully thank thanks mr mrs ms mx dr sir madam hiring manager team cv uk british english ' +
  'england scotland wales london europe monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december ' +
  'christmas easter year since my you your we our they their the a an and but so it this that these those in on at for with from by as if when where while what who how not no yes please ' +
  'before after during over under also then now here there of to').split(' '))
// Short forms keep their capitals, so "a level of care" is not A levels.
const QUALIFICATION = /\b(PGCE|PhD|MSc|MBA|BSc|BA(?=\s(?:in|\(Hons\)))|BEng|MEng|GCSEs?|A[- ][Ll]evels?|HNC|HND|BTEC|CSCS|SIA|DBS|NVQ|Level [1-7]|[Dd]octorate|[Mm]aster['’]?s [Dd]egree|[Dd]egree|[Dd]iploma|[Cc]ertificate|[Cc]ertification|[Cc]ertified|[Cc]hartered|[Ll]icen[cs]e|[Ff]irst[- ][Aa]id)\b/g
const GRADE = /\b(first[- ]class(?=\s(?:honours|degree|hons))|2:1|2:2|upper second|lower second|(?<=with (?:a )?)(?:distinction|merit)|grade [A-F]\b)/gi
// Said before the word it is about, one of these means they are not claiming to have it.
const NOT_HELD = /\b(not|never|no|yet to|without|keen to|would like|want to|hope to|learn|learning|working towards|studying|plan to|happy to|willing|ready to|glad to)\b|n['’]t\b/i
const WEAKNESS = /\b(I (?:have|had) (?:not(?! only)|never|no\b)|I['’]ve (?:never|not(?! only))|I haven['’]t|I am not(?! only)|I['’]m not(?! only)|I do not (?:have|hold)|I don['’]t (?:have|hold)|I lack|I cannot|I can['’]t|my (?:weakness|gap))/i
const ASKS = /\b(tell (?:us|me)|let us know|(?:say|explain|describe|include) in your (?:covering )?(?:letter|note|application)|in your (?:covering )?(?:letter|note),? (?:please )?(?:tell|say|explain|describe|include)|please (?:explain|describe))\b/i
const NOT_ASKS = /\b(adjustment|accommodat|disab|support you need|access need|if you (?:have|need|would|require)|questions|queries|contact)/i

const norm = (s) => String(s ?? '').toLowerCase().replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim()
const clean = (s) => NOT_A_CLAIM.reduce((t, re) => t.replace(re, ' '), String(s ?? ''))
const sentences = (s) => String(s).split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter(Boolean)
const digits = (s) => [...String(s).replace(/(\d),(?=\d{3}\b)/g, '$1').matchAll(/\d+(?:\.\d+)?/g)].map((m) => String(Number(m[0])))
const escaped = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Every value on record and every base CV: what the person can point to. Not the history or the notes about values. */
function recordOf(root) {
  const p = paths(root)
  const parts = [p.person.full_name]
  const spans = []
  const walk = (v) => {
    if (typeof v === 'string' || typeof v === 'number') parts.push(String(v))
    else if (v && typeof v === 'object') Object.values(v).forEach(walk)
  }
  for (const o of Object.values(JSON.parse(readFileSync(p.model, 'utf8')).objects ?? {})) {
    walk(o.values)
    const from = Date.parse(o.values?.start ?? ''), to = o.values?.end === 'present' ? Date.now() : Date.parse(o.values?.end ?? '')
    if (Number.isFinite(from) && Number.isFinite(to)) spans.push((to - from) / (30.44 * 86400000))
  }
  if (existsSync(p.cvDir)) for (const f of readdirSync(p.cvDir).filter((x) => x.endsWith('.md'))) parts.push(readFileSync(join(p.cvDir, f), 'utf8'))
  return { text: parts.join('\n'), spans }
}

/** "two years" worked out from the dates on record is not made up. */
const fromDates = (n, after, spans) => {
  const unit = /^\+?\s*(year|month)/i.exec(after)?.[1]?.toLowerCase()
  return !!unit && spans.some((months) => { const v = unit === 'year' ? months / 12 : months; return [Math.floor(v), Math.round(v), Math.ceil(v)].includes(n) })
}

/** The claims in a sentence: matches of re that the writer says they have. */
function claimed(text, re) {
  const out = []
  for (const s of sentences(text)) {
    if (!/\b(I|my|me)\b/.test(s)) continue
    for (const m of s.matchAll(re)) if (!NOT_HELD.test(s.slice(0, m.index).split(/[,;]|\bbut\b/).at(-1))) out.push(m[0])
  }
  return [...new Set(out)]
}

// A full stop ends a name unless a letter follows it straight away, as in Node.js.
const PART = "(?:[A-Za-z0-9+#'’-]|\\.(?=\\w))"
const NAME = new RegExp(`\\b[A-Z][a-z]${PART}*(?:[ ](?:of[ ]|and[ ])?[A-Z]${PART}*)*`, 'g')

/** Capitalised words that are not just the start of a sentence, run together into names, with what came before. */
function names(text) {
  const out = []
  for (const m of text.matchAll(NAME)) {
    const before = text.slice(0, m.index)
    let words = m[0].replace(/[.'’-]+$/, '').split(' ')
    if (/(^|[-*#]\s+|[.!?]["')]?\s+|:\s+|\n\s*)$/.test(before)) words = words.slice(1)
    if (words.length) out.push({ words, after: before.trimEnd() })
  }
  return out
}

/** Checks a letter against the record, the advert and the company facts. { problems, look_at }. */
export function checkLetter(root, { text, advert = '', asks = [], app_id = null, answering = true } = {}) {
  const problems = [], look_at = []
  const letter = String(text ?? '').replace(/<!--[\s\S]*?-->/g, ' ')
  const body = clean(letter)
  const record = recordOf(root)
  const company = app_id ? JSON.stringify(readExtra(root, app_id, 'draft-company').record?.data ?? '') : ''
  const known = norm([record.text, advert, company].join('\n'))
  const own = norm(record.text).replace(/license/g, 'licence')

  if (answering) {
    for (const a of asks ?? []) {
      if (!norm(a.advert) || !norm(advert).includes(norm(a.advert))) problems.push(`"${a.advert ?? ''}" is not in the advert; give the advert's own words.`)
      if (!norm(a.answer) || !norm(letter).includes(norm(a.answer))) problems.push(`"${a.answer ?? ''}" is not in the letter; give the words of the letter that answer it.`)
    }
    for (const s of sentences(advert).filter((x) => ASKS.test(x) && !NOT_ASKS.test(x))) {
      if (!(asks ?? []).some((a) => norm(a.advert) && norm(s).includes(norm(a.advert)))) problems.push(`The advert asks: "${s}" Answer it, and list it in asks: the advert's words and the words of the letter that answer them.`)
    }
  }

  const held = new Set(digits([record.text, advert, company].join('\n')))
  const thisYear = new Date().getFullYear()
  for (const m of body.matchAll(/(?<![\w.])\d+(?:[.,]\d+)*/g)) {
    const n = digits(m[0])[0]
    const year = /^\d{4}$/.test(m[0]) && Number(n) >= thisYear
    if (!held.has(n) && !year && !fromDates(Number(n), body.slice(m.index + m[0].length).trimStart(), record.spans)) problems.push(`${m[0]} is not on record or in the advert.`)
  }
  for (const [word, n] of Object.entries(SPELLED)) {
    const m = new RegExp('\\b' + word + '\\b', 'i').exec(body)
    if (m && !held.has(String(n)) && !known.includes(word) && !fromDates(n, body.slice(m.index + word.length).trimStart(), record.spans)) look_at.push(`"${word}" is not on record or in the advert. Is it right?`)
  }

  for (const q of claimed(body, QUALIFICATION)) if (!own.includes(norm(q).replace(/license/g, 'licence'))) problems.push(`They have no "${q}" on record.`)
  for (const g of claimed(body, GRADE)) if (!own.includes(norm(g))) problems.push(`They have no grade "${g}" on record.`)
  const word = (t, flags) => new RegExp('(?<![\\w+#.])' + escaped(t) + '(?![\\w+#])', flags)
  // An advert that calls it "at GitLab" or "GitLab is" is naming the employer, not asking for a tool.
  const employer = (t) => new RegExp(`(?:\\b(?:at|join|about)\\s+${escaped(t)}(?![\\w+#])|(?<![\\w+#.])${escaped(t)}(?:['’]s\\b|\\s+is\\b))`, 'i').test(advert)
  const technologies = TECH.filter((t) => word(t).test(body) && !employer(t))
  for (const t of technologies) if (claimed(body, word(t, 'g')).length && !own.includes(t.toLowerCase())) problems.push(`They have no ${t} on record.`)

  const seen = new Set()
  for (const { words, after } of names(body)) {
    const unknown = words.map((w) => w.replace(/['’]s$/, '').replace(/[.'’-]+$/, '')).filter((w) => /^[A-Z]/.test(w) && !COMMON.has(w.toLowerCase()) && !known.includes(w.toLowerCase()) && !technologies.includes(w) && !QUALIFICATION.test(w))
    QUALIFICATION.lastIndex = 0
    const name = words.join(' ')
    if (!unknown.length || seen.has(name)) continue
    seen.add(name)
    if (/\b(at|for|with|from|by|joined)(\s+(the|a))?$/i.test(after)) problems.push(`"${name}" is not on record or in the advert.`)
    else look_at.push(`"${name}" is not on record or in the advert. Is it right?`)
  }

  for (const s of sentences(body).filter((x) => WEAKNESS.test(x))) look_at.push(`"${s}" owns up to something missing. Is it true, and does saying it help them?`)
  return { problems, look_at }
}

const advertOf = (root, appId) => {
  const file = join(paths(root).applications, appId, 'posting.md')
  return existsSync(file) ? readFileSync(file, 'utf8') : ''
}

/** A letter sent by email: long, about a role, and not an answer to somebody. Anything else is ordinary mail: null. */
export function mailLetter(root, { body, app_id = null, reply_to_message_id = null, asks = [] } = {}) {
  if (!app_id || reply_to_message_id || String(body ?? '').split(/\s+/).filter(Boolean).length < 120) return null
  return checkLetter(root, { text: body, advert: advertOf(root, app_id), asks, app_id })
}

/** What a letter shown in the chat is told: the same check, and for a saved role the work that could open it. */
export function letterReview(root, { text, app_id = null, advert = null, no_advert = false, asks = [], lead = null, lead_why = null } = {}) {
  if (!app_id && !advert && no_advert !== true) return { problems: ['Say which job this letter is for: app_id of the saved role, or advert with its words. If there is no advert, no_advert: true.'], look_at: [] }
  const r = checkLetter(root, { text, advert: app_id ? advertOf(root, app_id) : advert ?? '', asks, app_id })
  if (!app_id) return r
  if (!lead && readExtra(root, app_id, 'draft-plan').record?.data?.lead_by === 'Hax') return r
  let plan
  try { plan = draftPlan(root, app_id, { cover: true, lead, lead_why }) } catch (err) {
    // A role with no score has no choices to show; a lead that was offered and refused is said.
    if (lead) r.problems.push(err.message)
    return r
  }
  if (!lead && new Set(plan.lead_choices.map((c) => c.work)).size > 1) {
    r.lead_choices = plan.lead_choices
    r.problems.push('More than one piece of work could open this. Weigh lead_choices against what this reader worries about most, then check again with lead and lead_why.')
  }
  return r
}

/** A drafted piece is checked before it is written. Only the cover letter has to answer what the advert asks. */
export function mustPassDraft(root, { app_id, piece, text, asks = [] } = {}) {
  const own = String(text ?? '').replace(/^##\s+Questions for owner[\s\S]*?(?=^##\s|(?![\s\S]))/im, '').replace(/^##.*$/gm, '')
  const { problems } = checkLetter(root, { text: own, advert: advertOf(root, app_id), asks, app_id, answering: piece === 'cover' })
  if (problems.length) throw new Error(`the letter check: ${problems.join(' ')} Nothing was saved.`)
}

export function mustPassMail(root, mail) {
  const found = mailLetter(root, mail)
  if (found?.problems.length) throw new Error(`the letter check: ${found.problems.join(' ')} Nothing was saved.`)
}
