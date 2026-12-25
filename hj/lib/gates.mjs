// The posting gates (Plan 013.5 B): right to work, the Graduate route, security clearance and years of UK residence,
// read from the posting's own sentences by code, so every model applies the assess rule the same way (the assess gates,
// targeting §1). The person's right to work is time-limited (person/right-to-work.valid_until) and short of the
// residence that clearance looks for (person/right-to-work.uk_residence).
//   fail: a sentence that requires what the person's record does not meet (SKIP, naming it)
//   flag: the same words with no requirement (a list of form options, a mention), or a question about sponsorship in
//         the future (the answer bank says Yes, true from October 2028, and a form may knock it out): assess reads it
//   pass: nothing found. "Sponsorship is not available" passes when the person does not need it.
const REQUIRE = /\b(must|required|requires|requirement|need to|needs to|essential|only (consider|accept)|eligib\w*|mandatory|necessary|have to)\b/i
const OPTION = /(\s[\/|]\s|\[ValueSelect\]|^\s*-\s*I (hold|am|currently)\b|\byes\s*\/\s*no\b)/i
const RULES = [
  { gate: 'clearance', re: /\b(security\s+clearance|(sc|dv)\s+clear\w*|developed\s+vetting|\bsc\b\s*\(|eligible\s+for\s+(uk\s+)?sc\b|uk\s+sc\b)/i,
    rule: 'security clearance (SC or DV) normally looks for about 5 years of UK residence (person/right-to-work.uk_residence)' },
  { gate: 'graduate_route', re: /graduate\s+(visa|route)/i, fail: /\b(not|cannot|can't|unable|no longer|don't|do not|isn't|won't|will not)\b/i,
    rule: 'the Graduate route not accepted, or a scheme that runs past the person\'s right to work (person/right-to-work.valid_until)' },
  { gate: 'right_to_work', re: /\b(unrestricted|permanent|indefinite|settled|long[- ]term)\s+(right\s+to\s+work|leave\s+to\s+remain|status|residen\w*)|\bILR\b|indefinite\s+leave|right\s+to\s+work[^.]{0,40}\bwithout\s+(any\s+)?restrictions?|restriction[- ]free\s+right\s+to\s+work/i,
    rule: 'long-term, permanent, indefinite, settled or unrestricted right to work against the person\'s own right-to-work record (person/right-to-work.valid_until)' },
  { gate: 'future_sponsorship', re: /sponsor\w*[^.?]{0,80}\b(now or in the future|in the future|future)\b|\b(now or in the future|in the future)\b[^.?]{0,80}sponsor/i, flagOnly: true,
    rule: 'a question about sponsorship in the future: assess reads it against person/right-to-work.sponsorship_now and sponsorship_later; the answer bank may say Yes where that is true, and a form may knock it out' },
]

// A stated minimum of time left on the right to work ("at least two years remaining on your current visa"), compared
// with person/right-to-work.valid_until; without an end date the gate flags rather than fails.
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, nine: 9, twelve: 12, eighteen: 18, 'twenty-four': 24 }
const REMAIN = /\b(\d+|one|two|three|four|five|six|nine|twelve|eighteen|twenty-four)\s+(years?|months?)\b[^.]{0,40}\b(remaining|left|validity|valid)\b[^.]{0,40}\b(visa|right to work|leave|permission|immigration)/i
const REMAIN2 = /\b(visa|right to work|leave|permission)\b[^.]{0,40}\b(\d+|one|two|three|four|five|six|nine|twelve|eighteen|twenty-four)\s+(years?|months?)\b[^.]{0,30}\b(remaining|left|validity)\b/i
function monthsLeft(validUntil, today) {
  const a = new Date(`${today}T00:00:00Z`); const b = new Date(`${validUntil}T00:00:00Z`)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null
  return (b.getUTCFullYear() - a.getUTCFullYear()) * 12 + (b.getUTCMonth() - a.getUTCMonth()) - (b.getUTCDate() < a.getUTCDate() ? 1 : 0)
}
function timeRemaining(s, { validUntil, today } = {}) {
  const m = REMAIN.exec(s); const m2 = m ? null : REMAIN2.exec(s)
  if (!m && !m2) return null
  const [n, unit] = m ? [m[1], m[2]] : [m2[2], m2[3]]
  const need = (NUM[n.toLowerCase()] ?? Number(n)) * (/^year/i.test(unit) ? 12 : 1)
  const have = validUntil && today ? monthsLeft(validUntil, today) : null
  if (have === null) return { result: 'flag', rule: `needs ${need} months left on the right to work; the date was not given, so assess compares it with person/right-to-work.valid_until` }
  if (need <= have) return null
  return { result: 'fail', rule: `needs ${need} months left on the right to work; the person has ${have} months (person/right-to-work.valid_until)` }
}

// 2026-12-03 audit: the rules that have to be compared with the end date or with UK residence, not only read.
const N = '(\\d+|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|twenty-four)'
const num = (w) => NUM[String(w).toLowerCase()] ?? Number(w)
Object.assign(NUM, { seven: 7, eight: 8, ten: 10 })

// Years of UK residence: "lived in the UK for at least one year" (Serco), "5 years of continuous UK residence",
// "resident in the UK for a minimum of three years", and the counter-signatory wording vetting uses. Compared with
// person/right-to-work.uk_residence, free text ("less than 3 years"): a stated minimum at or above its bound fails,
// anything it cannot decide is a flag, never a pass.
const LIVED = new RegExp(`\\b(lived|living|resided|residing|resident|residency|residence)\\b[^.]{0,25}?\\b(in|within)\\s+the\\s+(uk|united\\s+kingdom)\\b[^.]{0,40}?\\b${N}\\+?\\s+years?\\b`, 'i')
const RESIDENT_FOR = new RegExp(`\\buk\\s+resident\\s+for\\s+[^.]{0,20}?\\b${N}\\+?\\s+years?\\b`, 'i')
const YEARS_OF = new RegExp(`\\b${N}\\+?\\s+years?'?\\s+(of\\s+)?(continuous\\s+|unbroken\\s+)?(uk\\s+)?residen`, 'i')
const COUNTERSIGN = /counter[- ]?signator/i
function residenceGate(s, ukResidence) {
  const m = LIVED.exec(s) || RESIDENT_FOR.exec(s) || YEARS_OF.exec(s)
  const need = m ? num(LIVED.test(s) ? LIVED.exec(s)[4] : m[1]) : null
  if (need === null) {
    if (!COUNTERSIGN.test(s)) return null
    return { result: 'flag', rule: 'vetting asks for a counter-signatory who has known the person for a time: assess reads it against person/right-to-work.uk_residence' }
  }
  const bound = /less\s+than\s+(\d+|one|two|three|four|five)\s+years?/i.exec(String(ukResidence ?? ''))
  if (bound && need >= num(bound[1])) return { result: 'fail', rule: `needs ${need} year(s) of UK residence; the person has less than ${num(bound[1])} (person/right-to-work.uk_residence)` }
  return { result: 'flag', rule: `needs ${need} year(s) of UK residence; person/right-to-work.uk_residence ${ukResidence ? `("${ukResidence}") cannot decide it` : 'was not given'}: assess reads it` }
}

// A programme, scheme or fixed-term contract whose length, from its stated start (or from today), runs past
// person/right-to-work.valid_until: a flag, and a fail when the posting also says it will not sponsor, or asks for the
// right to work for the whole of it. "Able to work in the UK for the duration of the contract" is compared the same way.
const MONTH = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const LENGTH = new RegExp(`\\b${N}[- ]?(years?|months?)\\b((?:[- ]+(?:long|rolling|fixed[- ]term|graduate|rotational|paid|full[- ]time|initial))*)[- ]+(programmes?|programs?|schemes?|contracts?|placements?|apprenticeships?|internships?|experience)\\b`, 'i')
const LENGTH2 = new RegExp(`\\b(contract|programme|program|scheme)\\s+(length|duration)\\s*:?\\s*(initial\\s+)?${N}[- ]?(years?|months?)\\b`, 'i')
const GRAD_YEAR = /\bgraduate\s+year\b/i
const START = /\b(start(?:s|ing)?(?:\s+date)?|commenc\w*|intake|joining)\b\s*:?\s*(?:in|on|from)?\s*(?:early|mid|late)?\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(20\d\d)\b/i
// "Right to work in the UK without sponsorship" (Plan 016: the same refusal, said from the other side).
const WITHOUT_SPONSOR = /\bright\s+to\s+work[^.]{0,60}\bwithout\s+(the\s+need\s+for\s+|requiring\s+|needing\s+)?(visa\s+)?sponsorship/i
const NO_SPONSOR = /\b(cannot|can't|unable to|not able to|do not|don't|won't|will not|are not able to)\s+(offer\s+|provide\s+)?(visa\s+)?sponsor|\bsponsorship\s+(is\s+)?not\s+(offered|available|provided|possible)|\bno\s+(visa\s+)?sponsorship\b|\bnot\s+(be\s+)?offer(ing)?\s+(visa\s+)?sponsorship/i
const FOR_DURATION = /\b(right\s+to\s+work|able\s+to\s+work|eligible\s+to\s+work|eligibility\s+to\s+work|permission\s+to\s+work|work\s+in\s+the\s+uk)\b[^.]{0,80}?\b(for|throughout)\s+the\s+(full\s+|whole\s+|entire\s+)?(duration|length|term|period|life)\s+of\s+(the|your|this)\s+([\w-]+\s+)?(contract|programme|program|scheme|placement|assignment|employment|role|internship|apprenticeship|engagement)\b/i
function addMonths(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`); d.setUTCMonth(d.getUTCMonth() + n); return d.toISOString().slice(0, 10)
}
function lengthOf(s) {
  let m = LENGTH.exec(s)
  // "a 12-month experience" is a programme; "4 years experience" is a requirement on the candidate.
  if (m && /^experience/i.test(m[4]) && /s$/i.test(m[2])) m = null
  if (m) return { months: num(m[1]) * (/^year/i.test(m[2]) ? 12 : 1), sentence: s }
  m = LENGTH2.exec(s)
  if (m) return { months: num(m[4]) * (/^year/i.test(m[5]) ? 12 : 1), sentence: s }
  if (GRAD_YEAR.test(s)) return { months: 12, sentence: s }
  return null
}
function postingContext(list, { validUntil, today } = {}) {
  let start = null; let length = null; let noSponsor = false; let forDuration = false
  for (const s of list) {
    if (!start) { const m = START.exec(s); if (m) start = `${m[3]}-${String(MONTH[m[2].toLowerCase()]).padStart(2, '0')}-01` }
    if (!length) length = lengthOf(s)
    if (NO_SPONSOR.test(s)) noSponsor = true
    if (FOR_DURATION.test(s) && !/\b(employment|role)\b/i.test(FOR_DURATION.exec(s)[7])) forDuration = true
  }
  const from = start && today && start > today ? start : today
  const end = length && from ? addMonths(from, length.months) : null
  return { start, length, noSponsor, forDuration, end, pastEnd: end && validUntil ? end > validUntil : null }
}
function durationGate(s, ctx) {
  const len = lengthOf(s)
  if (!len) return null
  if (ctx.pastEnd === null) return { result: 'flag', rule: `a ${len.months}-month programme or contract; the end date was not given, so assess compares it with person/right-to-work.valid_until` }
  if (!ctx.pastEnd || len.sentence !== ctx.length.sentence) return null
  const when = `${len.months} months from ${ctx.start && ctx.start > (ctx.today ?? '') ? `its start (${ctx.start.slice(0, 7)})` : 'today'} ends about ${ctx.end.slice(0, 7)}, after person/right-to-work.valid_until`
  if (ctx.noSponsor) return { result: 'fail', rule: `${when}, and the posting offers no sponsorship` }
  if (ctx.forDuration) return { result: 'fail', rule: `${when}, and the posting asks for the right to work for all of it` }
  return { result: 'flag', rule: `${when}: assess decides (conversion would need sponsorship)` }
}
function forDurationGate(s, ctx) {
  const m = FOR_DURATION.exec(s)
  if (!m) return null
  if (/\b(employment|role)\b/i.test(m[7])) return { result: 'flag', rule: 'asks for the right to work for the whole of a permanent role: assess compares it with person/right-to-work.valid_until' }
  if (!ctx.length || ctx.pastEnd === null) return { result: 'flag', rule: `asks for the right to work for the whole ${m[7]}; its length or the end date is not known: assess compares it with person/right-to-work.valid_until` }
  if (ctx.pastEnd) return { result: 'fail', rule: `asks for the right to work for the whole ${m[7]}, which ends about ${ctx.end.slice(0, 7)}, after person/right-to-work.valid_until` }
  return null
}

// "Must be a British National" (Mitie visitor escort): the person is on a time-limited route, not a British national.
const NATIONALITY = /\b(must|only|required\s+to|need\s+to)\b[^.]{0,30}?\b(british|uk)\s+(nationals?|citizens?|citizenship)\b|\b(british|uk)\s+(nationals?|citizens?)\s+only\b/i

const sentences = (text) => String(text ?? '').replace(/<[^>]+>/g, ' ').replace(/&#x?[0-9a-f]+;|&nbsp;/gi, ' ')
  .split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 3)

export function postingGates(text, rtw = {}) {
  const out = []
  const seen = new Set()
  // Options on one line are separate choices, not one long sentence, and the type/options label is not the posting's words.
  const list = sentences(text).flatMap((s) => {
    const m = /^\(([^)]*)\)\s*options:\s*(.+)$/i.exec(s)
    if (m) return m[2].split(/\s+\|\s+/).map((x) => x.trim()).filter((x) => x.length > 3)
    return [s.replace(/^\(([^)]*)\)\s*options:\s*/i, '').trim()]
  })
  const ctx = { ...postingContext(list, rtw), today: rtw.today }
  const timeLimited = Boolean(rtw.validUntil)
  const push = (gate, result, s, rule) => {
    const key = `${gate}|${s}`
    if (!seen.has(key)) { seen.add(key); out.push({ gate, result, sentence: s.length > 240 ? `${s.slice(0, 240)}…` : s, rule }) }
  }
  for (const s of list) {
    const tr = timeRemaining(s, rtw)
    if (tr) { push('time_remaining', tr.result, s, tr.rule); continue }
    const res = residenceGate(s, rtw.ukResidence)
    if (res) push('residence', OPTION.test(s) ? 'flag' : res.result, s, res.rule)
    const dur = durationGate(s, ctx)
    if (dur) push('duration', dur.result, s, dur.rule)
    const fd = forDurationGate(s, ctx)
    if (fd) push('duration', REQUIRE.test(s) || fd.result === 'flag' ? fd.result : 'flag', s, fd.rule)
    if (NATIONALITY.test(s)) push('nationality', OPTION.test(s) || !timeLimited ? 'flag' : 'fail', s, timeLimited ? 'a British national or citizen only: the person holds a time-limited right to work (person/right-to-work.route)' : 'a British national or citizen only: person/right-to-work.route does not show that the person meets it; assess reads it')
    // Plan 016: someone who needs sponsorship cannot take a posting that says it offers none. A form option that lists
    // sponsorship is a flag, not a refusal, exactly as the other rules read it.
    if (rtw.sponsorshipNow === true && (NO_SPONSOR.test(s) || WITHOUT_SPONSOR.test(s))) {
      push('sponsorship', OPTION.test(s) ? 'flag' : 'fail', s, 'the posting offers no sponsorship, and the person needs sponsorship to work (person/right-to-work.sponsorship_now)')
      continue
    }
    if (res) continue
    for (const r of RULES) {
      if (!r.re.test(s)) continue
      let result
      if (r.flagOnly) result = 'flag'
      else if (r.gate === 'graduate_route') result = r.fail.test(s) ? 'fail' : 'flag'
      else if (OPTION.test(s)) result = 'flag'
      else result = REQUIRE.test(s) ? 'fail' : 'flag'
      push(r.gate, result, s, r.rule)
      break
    }
  }
  out.sort((a, b) => (a.result === b.result ? 0 : a.result === 'fail' ? -1 : 1))
  const verdict = out.some((x) => x.result === 'fail') ? 'fail' : out.length ? 'flag' : 'pass'
  return { verdict, gates: out, facts: ['person/right-to-work.valid_until', 'person/right-to-work.uk_residence', 'person/right-to-work.sponsorship_now'] }
}

const WORD = { fail: 'a gate fails: SKIP, naming it', flag: 'read the flagged sentences and decide', pass: 'nothing in the posting asks about right to work, clearance, residence, nationality or a term past the end date' }
export function asGatesText(r) {
  return [`verdict: ${r.verdict} (${WORD[r.verdict]})`, ...r.gates.map((g) => `${g.result.padEnd(5)} ${g.gate.padEnd(18)} "${g.sentence}"\n      rule: ${g.rule}`)].join('\n')
}

/** What the comparing gates need from the model: valid_until, uk_residence, and today (UTC). */
export function rightToWorkDates(getValue, today = new Date().toISOString().slice(0, 10)) {
  const read = (path) => { try { const r = getValue(path); return r?.ok ? r.value : undefined } catch { return undefined } }
  const out = {}
  const validUntil = read('person/right-to-work.valid_until'); if (validUntil) out.validUntil = validUntil
  const ukResidence = read('person/right-to-work.uk_residence'); if (ukResidence) out.ukResidence = ukResidence
  // Plan 016: sponsorship_now says whether the person needs sponsorship to work at all (true: they do).
  const now = read('person/right-to-work.sponsorship_now'); if (now !== undefined) out.sponsorshipNow = now
  const later = read('person/right-to-work.sponsorship_later'); if (later !== undefined) out.sponsorshipLater = later
  out.today = today
  return out
}
