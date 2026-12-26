// Plan 012 slice 3: is this posting real? Each sign of a ghost or fake posting is a named rule, so a verdict always
// says which rule fired and on what. The verdict:
//   suspect    a rule fired (on an employer's own system, only age does not count: old graduate schemes are real)
//   verified   from a source trusted by construction (the employer's own system), or traced there from a board
//   plausible  nothing wrong, not traced; or an employer's own posting that has been up a long time
// Fit refuses suspect roles (a hard gate) and names the rule; plausible goes ahead, flagged.
// On the employer's own system a posting up more than 180 days is suspect too: no hiring round lasts that long.
import { TRUST } from './campaign-sources.mjs'

export const STALE_DAYS = 30
// On an employer's own system age alone is no fault (graduate schemes stay open for months) until it is past any
// hiring round: Arctic Shores' "Demo Arctic Shores Integration" had been up 1,743 days (2026-11-16).
export const ABANDONED_DAYS = 180
const STUB_WORDS = 60
const AGENCY_MIN_WORDS = 150

/** Words of the posting itself: markdown headers, Source/Feed/Fetched lines and URLs left out. */
export function wordCount(text) {
  return String(text ?? '').split('\n')
    .filter(l => !/^\s*#/.test(l) && !/^\s*(Source|Feed|Fetched|Also read|Updated):/i.test(l))
    .join(' ').replace(/https?:\/\/\S+/g, ' ').replace(/&[a-z]+;/g, ' ')
    .split(/\s+/).filter(w => /[A-Za-z]{2,}/.test(w)).length
}
const sentences = text => (String(text ?? '').match(/[a-z][^.!?\n]{20,}[.!?]/g) ?? []).length
const norm = t => String(t ?? '').toLowerCase().replace(/https?:\/\/\S+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim()
// One employer under two spellings: a full name ("Example Group") and a folder slug's first word ("example").
const sameEmployer = (a, b) => { const x = norm(a).replace(/ /g, ''), y = norm(b).replace(/ /g, ''); return x === y || (!!x && !!y && (x.startsWith(y) || y.startsWith(x))) }
const days = (from, to) => Math.floor((Date.parse(to) - Date.parse(from)) / 86400000)

export const RULES = [
  { id: 'employer_failed', says: 'the employer or agency failed the source check (hj source check)',
    test: c => c.employer?.verified?.verdict === 'fail' ? `the source check failed: ${(c.employer.verified.reasons ?? []).join('; ') || 'see employers.json'}` : null },
  { id: 'stub', says: 'no real description: under 60 words, or keyword tags with no sentences',
    test: c => { const w = wordCount(c.text), s = sentences(c.text); return w < STUB_WORDS || s < 2 ? `${w} words, ${s} sentences` : null } },
  { id: 'agency_no_detail', says: 'an agency posting with too little detail to tell what or whom the job is for',
    test: c => c.sourceKind === 'agency' || c.employer?.kind === 'agency' ? (wordCount(c.text) < AGENCY_MIN_WORDS ? `agency posting, ${wordCount(c.text)} words` : null) : null },
  { id: 'off_platform_contact', says: 'asks for contact through WhatsApp, Telegram, Signal or a personal email address',
    // An instruction to make contact there, or a number or handle beside the app; an employer's own opt-in question
    // ("Do you opt-in to receive WhatsApp messages from Stripe Recruiting?", 2026-11-05) is not one.
    test: c => {
      const t = String(c.text ?? '')
      const app = '(whats\\s?app|telegram|signal)'
      const m = t.match(new RegExp(`\\b(send|message|contact|reach|apply|text|dm|chat|whatsapp us|cv|resume)\\b[^.\\n?]{0,40}\\b(on|via|through|by|to)\\s+${app}\\b`, 'i'))
        ?? t.match(new RegExp(`\\b${app}\\b[^.\\n?]{0,25}(\\+?\\d[\\d ()-]{8,}\\d|@[A-Za-z0-9_]{3,})`, 'i'))
        ?? t.match(/[\w.+-]+@(gmail|googlemail|hotmail|outlook|yahoo|live|icloud|aol|proton(mail)?)\.[a-z.]+/i)
      return m ? `"${m[0]}"` : null
    } },
  { id: 'fee', says: 'asks the applicant to pay (a fee, training, certification, a deposit)',
    test: c => { const m = String(c.text ?? '').match(/\b(registration|training|application|processing|onboarding|placement|admin(istration)?|enrol?ment)\s+fee\b|\b(refundable|security)\s+deposit\b|\b(candidates?|applicants?|you)\s+(must\s+|will\s+(need\s+to\s+)?)?pay\s+(for|a|an|the)\b/i); return m ? `"${m[0]}"` : null } },
  { id: 'duplicate_text', says: 'the same text appears under another company name',
    test: c => { const me = norm(c.text).slice(0, 600); if (me.length < 200) return null; const o = (c.others ?? []).find(x => !sameEmployer(x.company, c.company) && norm(x.text).slice(0, 600) === me); return o ? `same text as a posting under "${o.company}"` : null } },
  { id: 'stale', says: `up for more than ${STALE_DAYS} days, or posted again`,
    test: c => { if (c.reposted) return 'posted again'; if (!c.postedAt) return null; const d = days(c.postedAt, c.today); return d > STALE_DAYS ? `posted ${d} days ago (${c.postedAt})` : null } },
]

/**
 * c = { text, company, sourceKind (a registry kind, or 'agency'), employer (employers.json entry), postedAt, reposted,
 *       today, tracedTo (the employer's own URL for a board role), others: [{ company, text }] }
 * Returns { verdict, rules, evidence, trust }.
 */
export function checkPosting(c, { only = null } = {}) {
  const fired = []
  for (const r of RULES) { if (only && !only.includes(r.id)) continue; const e = r.test(c); if (e) fired.push({ id: r.id, evidence: e }) }
  const trust = c.tracedTo ? 'by_construction' : (TRUST[c.sourceKind] ?? (c.sourceKind === 'agency' ? 'check_first' : 'never_alone'))
  const own = trust === 'by_construction'
  const old = c.postedAt ? days(c.postedAt, c.today) : 0
  const hard = fired.filter(f => !(own && f.id === 'stale' && old <= ABANDONED_DAYS))
  const verdict = hard.length ? 'suspect' : fired.length ? 'plausible' : own ? 'verified' : 'plausible'
  return { verdict, rules: fired.map(f => f.id), evidence: fired.map(f => `${f.id}: ${f.evidence}`), trust }
}

/** The rules that need no posting text: what the watch tower can say about a role from its feed alone. */
export const LISTING_RULES = ['employer_failed', 'stale']
export const checkListing = c => checkPosting(c, { only: LISTING_RULES })
