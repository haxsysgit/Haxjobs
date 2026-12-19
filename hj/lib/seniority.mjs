// The recruiter-side seniority check (Plan 014 S5, Part E). A recruiter's first pass is: how many years does this role
// ask for, and how many does this person have for this kind of work? This reads both from the posting and from one
// profile's own evidence, and says pass, flag or fail with the sentence it read. It reports; it does not block a role
// until the owner has compared the screen with his own reading of twenty roles
// (deliverables/014-discovery/screen-vs-owner.md).
//
// All inputs are passed in: the module reads no files. Callers load the model and the profiles with the existing
// loaders (hj/lib/model.mjs, hj/lib/profile.mjs).
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const NUMBER = String.raw`(?:\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)`
const YEARS = new RegExp(String.raw`\b(${NUMBER})\s*(?:\+|plus|or\s+more)?\s*(?:(?:-|\u2013|\u2014|to)\s*(${NUMBER}))?\s*(?:years?|yrs?)\b`, 'gi')
const EXPERIENCE = /\b(?:experience|experienced|background|working|worked|work history|track record|career|industry|field|professional)\b/i
// A sentence about the company itself is not a requirement ("founded over 20 years ago", "over 20 years in business").
const COMPANY = /\b(?:founded|established|in business|operating|our (?:company|business|team)|the (?:company|business)|company has|business has|we(?:'ve| have) been|history)\b/i
// A benefit tied to years of service is not a requirement either ("after 2 years of service you get extra leave").
const BENEFIT = /\b(?:after|upon|following|within)\b[^.]{0,50}\byears?\b[^.]{0,50}\b(?:service|tenure|employment)\b|\blong service\b|\b(?:annual leave|holiday entitlement|pension|sick pay|extra leave|company benefits?)\b/i

const num = (s) => (/^\d+$/.test(s) ? Number(s) : NUMBER_WORDS[s.toLowerCase()])
const tidy = (s) => s.replace(/\s+/g, ' ').trim()
const sentences = (text) => String(text ?? '').replace(/<[^>]+>/g, ' ').replace(/&#x?[0-9a-f]+;|&nbsp;/gi, ' ')
  .split(/(?<=[.!?])\s+|\n+/).map(tidy).filter((s) => s.length > 3)

/** Every requirement for years of experience in the posting, as { years, sentence }; the highest first. */
export function yearsAsked(text) {
  const out = []
  for (const sentence of sentences(text)) {
    if (!EXPERIENCE.test(sentence) || COMPANY.test(sentence) || BENEFIT.test(sentence)) continue
    YEARS.lastIndex = 0
    for (const m of sentence.matchAll(YEARS)) {
      const years = num(m[1])
      if (years === null || Number.isNaN(years)) continue
      out.push({ years, sentence })
    }
  }
  out.sort((a, b) => b.years - a.years)
  return out[0] ?? null
}

const TITLE_WORDS = ['senior', 'staff', 'lead', 'principal', 'head', 'director', 'manager', 'junior', 'graduate', 'entry', 'trainee', 'apprentice', 'intern']
const TITLE_RE = new RegExp(String.raw`\b(${TITLE_WORDS.join('|')})\b`, 'gi')

/** The seniority words in a role title, in the order the title gives them. */
export function titleSeniority(title) {
  const out = []
  for (const m of String(title ?? '').matchAll(TITLE_RE)) {
    const word = m[1].toLowerCase()
    if (!out.includes(word)) out.push(word)
  }
  return out
}

const month = (v) => {
  const m = /^(\d{4})-(\d{2})/.exec(String(v ?? ''))
  if (!m) return null
  const mo = Number(m[2])
  return mo >= 1 && mo <= 12 ? Number(m[1]) * 12 + mo - 1 : null
}

const monthOfNow = (now) => {
  if (now === undefined || now === null) return month(new Date().toISOString().slice(0, 7))
  if (now instanceof Date) return month(now.toISOString().slice(0, 7))
  const direct = month(now)
  if (direct !== null) return direct
  const d = new Date(String(now))
  return Number.isNaN(d.getTime()) ? month(new Date().toISOString().slice(0, 7)) : month(d.toISOString().slice(0, 7))
}

/**
 * The person's years for one profile, from the profile's `lead_with` paths that are experience objects in the model.
 * Overlapping months count once; a missing end means now; projects and education add nothing.
 * Returns { years (one decimal), from: [paths] }.
 */
export function personYears(model, profile, { now } = {}) {
  const to = monthOfNow(now)
  const spans = []
  const from = []
  for (const path of profile?.lead_with ?? []) {
    if (typeof path !== 'string' || !path.startsWith('experience/')) continue
    const values = model?.objects?.[path]?.values
    const start = month(values?.start)
    if (start === null) continue
    const end = values?.end === undefined || values?.end === null || values?.end === 'present' ? to : month(values.end)
    if (end === null || end < start) continue
    spans.push([start, end])
    if (!from.includes(path)) from.push(path)
  }
  spans.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let months = 0
  let curStart = null
  let curEnd = null
  for (const [start, end] of spans) {
    if (curEnd === null || start > curEnd + 1) {
      if (curEnd !== null) months += curEnd - curStart + 1
      curStart = start
      curEnd = end
    } else if (end > curEnd) curEnd = end
  }
  if (curEnd !== null) months += curEnd - curStart + 1
  return { years: Math.round((months / 12) * 10) / 10, from }
}

const FAIL_TITLE = new Set(['senior', 'staff', 'principal', 'head', 'director'])
const FLAG_TITLE = new Set(['lead', 'manager'])

/**
 * The screen for one posting and one profile:
 *   fail  the years asked exceed the person's by more than three, or the title says senior, staff, principal, head or director
 *   flag  the years asked exceed the person's by one to three, or the title says lead or manager
 *   pass  otherwise
 * Returns { result, asked, has, title_words, sentence, profile }.
 */
export function seniorityCheck({ text = '', title = '' } = {}, model, profile, { now } = {}) {
  const asked = yearsAsked(text)
  const years = personYears(model, profile, { now }).years
  const title_words = titleSeniority(title)
  const gap = asked === null ? null : asked.years - years
  let result = 'pass'
  if (title_words.some((w) => FAIL_TITLE.has(w)) || (gap !== null && gap > 3)) result = 'fail'
  else if (title_words.some((w) => FLAG_TITLE.has(w)) || (gap !== null && gap >= 1)) result = 'flag'
  return { result, asked: asked?.years ?? null, has: years, title_words, sentence: asked?.sentence ?? null, profile: profile?.id ?? null }
}

/** The posting's `Title:` line, which a saved posting writes first; empty when it has none. */
export function postingTitle(text) {
  const line = String(text ?? '').split(/\r?\n/).find((l) => /^\s*title\s*:/i.test(l))
  return line ? line.replace(/^\s*title\s*:\s*/i, '').trim() : ''
}

export function asSeniorityText(s) {
  const asked = s.asked === null ? 'asked none' : `asked ${s.asked} year${s.asked === 1 ? '' : 's'}${s.sentence ? ` in "${s.sentence}"` : ''}`
  return `seniority: ${s.result} (${asked}; has ${s.has.toFixed(1)} years for ${s.profile ?? 'no profile'}; title words: ${s.title_words.join(', ') || 'none'})`
}
