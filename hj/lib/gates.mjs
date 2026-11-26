// The posting gates (Plan 013.5 B): right to work, the Graduate route, security clearance and years of UK residence,
// read from the posting's own sentences by code, so every model applies fit's rule the same way (fit step 4,
// targeting §1). The person's right to work is time-limited (person/right-to-work.valid_until) and short of the
// residence that clearance looks for (person/right-to-work.uk_residence).
//   fail: a sentence that requires what the person does not have (SKIP, naming it)
//   flag: the same words with no requirement (a list of form options, a mention), or a question about sponsorship in
//         the future (the answer bank says Yes, true from October 2028, and a form may knock it out): fit reads it
//   pass: nothing found. "Sponsorship is not available" passes: he needs none now.
const REQUIRE = /\b(must|required|requires|requirement|need to|needs to|essential|only (consider|accept)|eligib\w*|mandatory|necessary|have to)\b/i
const OPTION = /(\s[\/|]\s|\[ValueSelect\]|^\s*-\s*I (hold|am|currently)\b|\byes\s*\/\s*no\b)/i
const RULES = [
  { gate: 'residence', re: /\b(\d+|three|four|five|ten)\s+years?'?\s+(of\s+)?(continuous\s+|unbroken\s+)?(uk\s+)?residen/i,
    rule: 'years of UK residence: the person has fewer than clearance and vetting look for (person/right-to-work.uk_residence)' },
  { gate: 'clearance', re: /\b(security\s+clearance|(sc|dv)\s+clear\w*|developed\s+vetting|\bsc\b\s*\(|eligible\s+for\s+(uk\s+)?sc\b|uk\s+sc\b)/i,
    rule: 'security clearance (SC or DV) normally looks for about 5 years of UK residence (person/right-to-work.uk_residence)' },
  { gate: 'graduate_route', re: /graduate\s+(visa|route)/i, fail: /\b(not|cannot|can't|unable|no longer|don't|do not|isn't|won't|will not)\b/i,
    rule: 'the Graduate route not accepted, or a scheme that runs past the visa (person/right-to-work.valid_until)' },
  { gate: 'right_to_work', re: /\b(unrestricted|permanent|indefinite|settled|long[- ]term)\s+(right\s+to\s+work|leave\s+to\s+remain|status|residen\w*)|\bILR\b|indefinite\s+leave/i,
    rule: 'long-term, permanent, indefinite, settled or unrestricted right to work: the person\'s is time-limited (person/right-to-work.valid_until)' },
  { gate: 'future_sponsorship', re: /sponsor\w*[^.?]{0,80}\b(now or in the future|in the future|future)\b|\b(now or in the future|in the future)\b[^.?]{0,80}sponsor/i, flagOnly: true,
    rule: 'a question about sponsorship in the future: the answer bank says Yes (true from October 2028), and a form may knock that out; fit decides' },
]

const sentences = (text) => String(text ?? '').replace(/<[^>]+>/g, ' ').replace(/&#x?[0-9a-f]+;|&nbsp;/gi, ' ')
  .split(/(?<=[.!?])\s+|\n+/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s.length > 3)

export function postingGates(text) {
  const out = []
  const seen = new Set()
  for (const s of sentences(text)) {
    for (const r of RULES) {
      if (!r.re.test(s)) continue
      let result
      if (r.flagOnly) result = 'flag'
      else if (r.gate === 'graduate_route') result = r.fail.test(s) ? 'fail' : 'flag'
      else if (OPTION.test(s)) result = 'flag'
      else result = REQUIRE.test(s) || r.gate === 'residence' ? 'fail' : 'flag'
      const key = `${r.gate}|${s}`
      if (!seen.has(key)) { seen.add(key); out.push({ gate: r.gate, result, sentence: s.length > 240 ? `${s.slice(0, 240)}…` : s, rule: r.rule }) }
      break
    }
  }
  out.sort((a, b) => (a.result === b.result ? 0 : a.result === 'fail' ? -1 : 1))
  const verdict = out.some((x) => x.result === 'fail') ? 'fail' : out.length ? 'flag' : 'pass'
  return { verdict, gates: out, facts: ['person/right-to-work.valid_until', 'person/right-to-work.uk_residence'] }
}

const WORD = { fail: 'a gate fails: SKIP, naming it', flag: 'read the flagged sentences and decide', pass: 'nothing in the posting asks about right to work, clearance or residence' }
export function asGatesText(r) {
  return [`verdict: ${r.verdict} (${WORD[r.verdict]})`, ...r.gates.map((g) => `${g.result.padEnd(5)} ${g.gate.padEnd(18)} "${g.sentence}"\n      rule: ${g.rule}`)].join('\n')
}
