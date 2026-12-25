// Plan 011 slice 4: stage 3 of the mail pipeline. Say what a message is, from fixed rules, and how sure.
// The rules read the sender, the subject and the text; they never follow a link and never act on what a message
// asks. What the rules cannot decide is "unknown": the agent then decides it through a tool that accepts only the
// fixed shape below (slice 7), or it goes to the owner. Mail text is data, never instructions.

// 2: tuned on the owner's real mail from 21 October to 16 November 2026 (315 messages).
// 3 (Plan 041 follow-up, 19 December 2026): a free-mail recruiter lead is flagged for sender verification, not read as
// a task; a pay clause such as "depending on experience and technical assessment" is not a task. Place eligibility is
// checked by the lead workflow against the person's own places and remote rules.
// 4 (24 December 2026): "will not be proceeding" and "not been shortlisted" are a no, though the mail opens with thanks.
export const RULES_VERSION = 5

const JOB_WORDS = /\b(?:appl(?:y|ied|ying|icant|ications?)|candidates?|candidacy|interviews?|recruit\w*|hiring|vacanc\w+|positions?|roles?|jobs?|careers?|cv|resume|assessments?|talent|opportunit\w+|shifts?|graduate|internship)\b/

export const KINDS = ['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer', 'lead', 'about_you', 'noise', 'unknown']

/** Careers systems that send mail on an employer's behalf. */
export const ATS_DOMAINS = [
  'ashbyhq.com', 'greenhouse.io', 'greenhouse-mail.io', 'lever.co', 'hire.lever.co', 'myworkday.com', 'myworkdayjobs.com',
  'workday.com', 'pinpointhq.com', 'recruitee.com', 'smartrecruiters.com', 'teamtailor.com', 'teamtailor-mail.com',
  'workable.com', 'workablemail.com', 'bamboohr.com', 'tal.net', 'oleeo.com', 'jobvite.com', 'icims.com',
  'applytojob.com', 'personio.de', 'personio.com', 'successfactors.com', 'taleo.net', 'beapplied.com',
]

/** Online tests and recorded interviews. */
export const TASK_DOMAINS = [
  'hackerrank.com', 'codility.com', 'testgorilla.com', 'codesignal.com', 'coderbyte.com', 'testdome.com', 'hirevue.com',
  'sova.com', 'cappfinity.com', 'shl.com', 'talogy.com', 'criteriacorp.com', 'pymetrics.ai', 'arctic-shores.com',
  'willo.video', 'canditech.io', 'devskiller.com', 'hackerearth.com', 'karat.com',
]

const SCHEDULING = ['calendly.com', 'goodtime.io', 'cal.com', 'savvycal.com', 'hubspot.com/meetings', 'zcal.co', 'ashbyhq.com/scheduling']

const BOARD_ALERTS = ['linkedin.com', 'indeed.com', 'indeedemail.com', 'glassdoor.com', 'totaljobs.com', 'reed.co.uk', 'otta.com', 'welcometothejungle.com', 'cv-library.co.uk', 'adzuna.co.uk']

// Free-mail and consumer domains: a recruiter claiming a company from one is unverified until the sender and employer
// are checked. This is a verification flag, not a bin: a genuine independent recruiter can still be a lead.
const FREE_MAIL = ['gmail.com', 'googlemail.com', 'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'proton.me', 'protonmail.com', 'aol.com', 'mail.com', 'gmx.com', 'yandex.com']
const PHRASES = {
  offer: [/\bpleased to offer\b/, /\boffer of employment\b/, /\bjob offer\b/, /\boffer letter\b/, /\bverbal offer\b/],
  rejection: [/\bnot (?:be )?(?:moving|progressing|proceeding) (?:forward|further)\b/, /\bdecided not to (?:move|progress|proceed|take|advance)/, /not (?:been )?selected/,
    // "Before proceeding with other candidates" is a recruiter chasing, not a rejection (real mail, 2026-10-21).
    /\b(?:decided|decision|chosen|chose|selected|opted)\b[^.]{0,60}\b(?:other|another) candidates?\b/, /\bother candidates (?:whose|who)\b/,
    /\bnot been successful\b/, /\bunsuccessful\b/, /\bregret to (?:inform|let you know)\b/, /\bposition has (?:now )?been filled\b/,
    /\bwon'?t be (?:moving|progressing|proceeding|taking)\b/, /\bwill not be (?:moving|progressing|proceeding|taking)\b/, /\bnot (?:been )?shortlisted\b/, /\bno longer (?:being )?considered\b/,
    /\bunable to (?:progress|proceed|offer|take|move)\b/],
  task: [/\b(?:online|technical|coding|written|psychometric|situational judgement|aptitude) (?:test|assessment|exercise|challenge)s?\b/, /\btake[- ]home\b/, /\bonline exercises?\b/,
    /\bcomplete (?:the|this|an|your|our) (?:\w+ )?(?:assessment|test|exercise|challenge|task|questionnaire|video interview)\b/, /\bvideo interview\b/, /\bcoding challenge\b/],
  interview: [/\b(?:technical|final|panel|onsite|on-site|hiring manager|second|2nd|third|3rd|next) (?:round )?interview\b/, /\binvite (?:you )?(?:to|for) (?:attend )?(?:an |a |the )?interview\b/,
    /\binterview with (?:the )?(?:team|hiring manager)\b/, /\binterview invitation\b/,
    // A booked interview confirmed (Sodexo, Anabas; 2026-11-30)
    /\bconfirm(?:ing|ed)? (?:your )?(?:upcoming |forthcoming )?interview\b/],
  intro_call: [/\b(?:intro|introductory|initial|first|screening|phone|quick|short|exploratory) (?:call|chat|conversation)\b/, /\bphone screen\b/, /\bscreening call\b/,
    /\bget to know you\b/, /\b(?:15|20|30)[- ]min(?:ute)?s? (?:call|chat)\b/],
  schedule: [/\b(?:schedule|book|arrange) (?:a|an|your|the) (?:suitable |convenient )?(?:date|time|call|chat|slot|interview)\b/, /\byour availability\b/, /\bwhen (?:are you|would you be) (?:free|available)\b/, /\bpick a (?:time|slot)\b/,
    // 2026-11-30 (version kept at 2: no stored mail changes kind): a slot picked in the careers site (Sodexo), or a date already set (Staffline).
    /\b(?:select|choose) (?:an?|your|the) (?:available |suitable |convenient )?(?:interview )?(?:slot|time|date)\b/,
    /\binterview (?:on|at|date:?) (?:\d|mon|tue|wed|thu|fri|sat|sun)/, /\binterview details\b/],
  acknowledged: [/\bthanks? (?:you )?for (?:your )?appl(?:ying|ication)\b/, /\b(?:we(?: have|'ve)?|have) received your application\b/, /\bapplication (?:has been |was )?(?:received|submitted)\b/,
    /\bthank(?:s| you) for your interest in\b/, /\bwe(?:'ll| will) (?:review|be reviewing) your application\b/, /\byour application (?:for|to) .{1,80} (?:is|has been) (?:received|submitted)\b/,
    // Wordings met in the owner's mail, 2026-11-16 (FDM, Faculty, Lendable, Spotify, PhysicsX, Civil Service).
    /\bthank(?:s| you)(?: so much)? for (?:taking the time to apply|your (?:recent )?application)\b/, /\bconfirming we have your application\b/, /\bjust got your application\b/,
    /\bdelighted to receive your application\b/, /\bapplication confirmation\b/, /\bsuccessfully submitted your application\b/, /\bcurrently reviewing (?:all )?applications\b/,
    /\bapplication is (?:still )?being (?:reviewed|considered)\b/],
  lead: [/\b(?:came across|found|saw) your (?:profile|cv|linkedin)\b/, /\bi(?:'m| am) (?:hiring|recruiting) for\b/, /\bopportunity (?:that )?(?:might|may|could) (?:interest|suit)\b/, /\bwould you be open to\b/,
    /\b(?:great|good|strong) fit for (?:the|this|a) role\b/, /\breaching out (?:regarding|about)\b/, /\burgently hiring\b/,
    /\bcontinue (?:the )?conversation\b/, /\bjob opportunity\b/],
  news: [/\b(?:finalists?|runner[- ]up|shortlisted|short[- ]listed)\b/, /\b(?:through to|reached|place in) the (?:semi[- ]?)?finals?\b/, /\byou(?:'ve| have)? (?:won|been awarded|been accepted|been selected|passed|qualified|graduated)\b/,
    /\b(?:your (?:certificate|award|diploma|degree|licence)) (?:is|has been|was)\b/, /\b(?:award|prize|scholarship|bursary|grant)\b.{0,60}\b(?:you|your)\b/, /\byour (?:exam |assessment |course |final )?results?\b.{0,40}\b(?:are|is|have been)\b/,
    /\binvite you to (?:speak|present|judge|exhibit|perform)\b/, /\byour (?:article|paper|talk|work|piece|project|entry) (?:has been|was|is) (?:accepted|published|chosen|selected|featured)\b/],
  // Account and housekeeping mail from careers systems: nothing to log.
  admin: [/\bactivation code\b/, /\bverify your (?:email|account)\b/, /\breset your password\b/, /\bcandidate experience survey\b/, /\bshare your feedback\b/, /\bconsent (?:needed|required)\b/, /\bcandidate profile has been created\b/],
  // Text aimed at an AI rather than a person: flagged for the owner, never acted on.
  suspicious: [/\bignore (?:all |any |the )?(?:previous|prior|above) (?:instructions|rules)\b/, /\b(?:you are|as) an? (?:ai|language model|assistant)\b/, /\bsystem prompt\b/, /\bdisregard (?:your|the) (?:rules|instructions)\b/],
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, sept: 8, oct: 9, nov: 10, dec: 11 }

const has = (list, s) => list.some((re) => re.test(s))
// A sentence that describes what might happen ("if you are unsuccessful ...", "our process includes a technical
// test") is not the thing happening. Acknowledgements are full of them.
const HYPOTHETICAL = /\b(?:if|assume|in case|should you|may|might|could|typically|usually|normally|depending on|process (?:includes|involves|consists)|stages? (?:include|are)|steps? (?:include|are))\b/
// A pay clause can mention a "technical assessment" without assigning one ("salary range, depending on experience and
// technical assessment"). That is a job description, not a task.
const PAY_CONTEXT = /\b(?:salary|pay|compensation|remuneration|per annum|package|depending on|range)\b/
const sentencesOf = (s) => s.split(/(?<=[.!?])\s+/)
const firm = (list, sentences) => sentences.some((x) => has(list, x) && !HYPOTHETICAL.test(x))
const domainIn = (domain, list) => list.some((d) => domain === d || domain.endsWith(`.${d}`))
const linkIn = (links, list) => links.some((l) => list.some((d) => l.toLowerCase().includes(d)))
const iso = (d) => d.toISOString().slice(0, 10)

/**
 * A deadline the message states: "by 20 November", "by 20/11/2026", "deadline: 2026-11-20", "within 7 days",
 * "in the next 5 days". The year comes from the message date. Returns YYYY-MM-DD or null.
 */
export function findDeadline(text, sentAt) {
  const t = text.toLowerCase()
  const sent = new Date(sentAt)
  const cue = String.raw`(?:by|before|until|no later than|deadline(?: is|:)?|due(?: by| on|:)?|expires?(?: on)?|closes?(?: on)?|complete(?:d)? by)`
  let m = t.match(new RegExp(String.raw`${cue}\s+(?:\w+day,?\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?(?:,?\s+(\d{4}))?`))
  if (m) return iso(new Date(Date.UTC(Number(m[3] ?? sent.getUTCFullYear()), MONTHS[m[2]], Number(m[1]))))
  m = t.match(new RegExp(String.raw`${cue}\s+(?:\w+day,?\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?`))
  if (m) return iso(new Date(Date.UTC(Number(m[3] ?? sent.getUTCFullYear()), MONTHS[m[1]], Number(m[2]))))
  m = t.match(new RegExp(String.raw`${cue}\s+(\d{1,2})/(\d{1,2})/(\d{2,4})`))
  if (m) { const y = Number(m[3].length === 2 ? `20${m[3]}` : m[3]); return iso(new Date(Date.UTC(y, Number(m[2]) - 1, Number(m[1])))) }
  m = t.match(new RegExp(String.raw`${cue}\s+(\d{4})-(\d{2})-(\d{2})`))
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/\bwithin (?:the next )?(\d{1,2}|one|two|three|five|seven|ten|fourteen) (?:calendar |working |business )?days\b|\bin the next (\d{1,2}) days\b/)
  if (m) {
    const words = { one: 1, two: 2, three: 3, five: 5, seven: 7, ten: 10, fourteen: 14 }
    const n = Number(m[1] ?? m[2]) || words[m[1]]
    if (n) return iso(new Date(sent.getTime() + n * 864e5))
  }
  return null
}

/**
 * What a record is. Returns { kind, confidence, decided_by, reasons, deadline, link, suspicious, rules_version }.
 * Precedence when several match: offer, rejection, task, interview, intro_call, acknowledged, lead.
 */
export function recognise(record, { names = [] } = {}) {
  const domain = (record.from?.domain ?? '').toLowerCase()
  const s = `${record.subject ?? ''}\n${record.text ?? ''}`.toLowerCase().replace(/\s+/g, ' ')
  const links = record.links ?? []
  const viaAts = domainIn(domain, ATS_DOMAINS) || linkIn(links, ATS_DOMAINS)
  const freemail = !viaAts && domainIn(domain, FREE_MAIL)
  const sentences = sentencesOf(s)
  const reasons = []
  const callSignals = has(PHRASES.suspicious, s)
  const baseSuspicious = callSignals || (freemail && has(PHRASES.lead, s) && JOB_WORDS.test(s))
  const out = (kind, confidence, rule, extra = {}) => ({
    kind, confidence, decided_by: `rule:${rule}`, reasons, deadline: null, link: null,
    suspicious: baseSuspicious, rules_version: RULES_VERSION, ...extra,
  })
  if (viaAts) reasons.push('sent through a careers system')
  if (freemail && baseSuspicious) {
    reasons.push('free-mail sender claiming a role; verify the sender and employer before acting')
  }

  if (record.own) return out('noise', 0.99, 'own-mail')
  if (domainIn(domain, BOARD_ALERTS) && !viaAts && /\b(?:job alert|jobs? (?:for you|you may|matching)|new jobs?|recommended jobs?|similar jobs?)\b/.test(s)) {
    return out('noise', 0.95, 'board-alert')
  }
  if (firm(PHRASES.offer, sentences)) return out('offer', viaAts ? 0.9 : 0.8, 'offer-phrase')
  if (firm(PHRASES.rejection, sentences)) return out('rejection', viaAts ? 0.95 : 0.85, 'rejection-phrase')
  const taskLink = links.find((l) => TASK_DOMAINS.some((d) => l.toLowerCase().includes(d)))
  const taskSentence = sentences.find((x) => has(PHRASES.task, x) && !HYPOTHETICAL.test(x) && !PAY_CONTEXT.test(x))
  if (domainIn(domain, TASK_DOMAINS) || taskLink || taskSentence) {
    const sure = domainIn(domain, TASK_DOMAINS) || taskLink ? 0.95 : 0.8
    return out('task', sure, taskLink || domainIn(domain, TASK_DOMAINS) ? 'task-platform' : 'task-phrase', { deadline: findDeadline(s, record.date), link: taskLink ?? null })
  }
  const schedLink = links.find((l) => SCHEDULING.some((d) => l.toLowerCase().includes(d)))
  const wantsTime = Boolean(schedLink) || has(PHRASES.schedule, s)
  if (firm(PHRASES.interview, sentences) && wantsTime) return out('interview', 0.85, 'interview-invite', { deadline: findDeadline(s, record.date), link: schedLink ?? null })
  if (firm(PHRASES.intro_call, sentences) && wantsTime) return out('intro_call', 0.85, 'intro-call-invite', { deadline: findDeadline(s, record.date), link: schedLink ?? null })
  if (has(PHRASES.admin, s)) return out('noise', 0.9, 'careers-admin')
  if (has(PHRASES.acknowledged, s)) return out('acknowledged', viaAts ? 0.95 : 0.85, 'acknowledgement-phrase')
  if (has(PHRASES.lead, s) && !viaAts) return out('lead', freemail ? 0.5 : 0.7, freemail ? 'lead-freemail-verify' : 'lead-phrase', { suspicious: baseSuspicious })
  // News about the person that is not about a job: a prize, a result, a certificate, a talk. It can change their record.
  // A one-word name can be an ordinary word ("Shift"), so it has to be written as a name in the middle of a sentence.
  const own = `${record.subject ?? ''}\n${record.text ?? ''}`
  const named = names.find((n) => new RegExp(`${/\s/.test(n.trim()) ? '(?<![A-Za-z0-9])' : '(?<=[a-z,] )'}${n.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z0-9])`).test(own))
  const news = record.bulk ? null : sentences.find((x) => has(PHRASES.news, x) && !HYPOTHETICAL.test(x))
  if (!viaAts && !record.bulk && (news || named)) {
    if (named) reasons.push(`names ${named}, which is in their record`)
    return out('about_you', news ? 0.8 : 0.6, news ? 'news-phrase' : 'names-their-work', { deadline: findDeadline(s, record.date) })
  }
  if (record.bulk && !viaAts) return out('noise', 0.8, 'bulk-mail')
  // Shopping, banking, travel, accounts: no word about work at all (most of a real inbox, 2026-11-16).
  // "T&Cs apply" alone is not about work: a job word in the subject, or two different ones in the text.
  const hits = new Set((s.match(new RegExp(JOB_WORDS.source, 'g')) ?? []))
  const subjectHit = JOB_WORDS.test((record.subject ?? '').toLowerCase())
  if (!viaAts && !subjectHit && hits.size < 2) return out('noise', 0.85, 'not-job-related')
  return out('unknown', 0, 'none')
}
