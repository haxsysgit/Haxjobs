// Plan 033 S4: the words and pure shaping for Jobs and A job. Real `jobs` and `role` reads in; the v3 stage tabs, the
// rows' one status, the check list with its failed detail and alert, the primary actions and the paper list out.
import {
  JOB_TAB_IDS, activeJobTab, afterEvents, applyingCards, applyingSteps, assessSteps, claimCounts, contestedWords,
  endedLabel, failedGates, flagHot, foundText, outPapers, paperOf, recordOf, rolePathName, safeUrl, shapeFacts, shapeJobs,
  stepLabel, stepMeta, stepResult, storyLines, trackSteps, whenText, jobPeopleStatus,
} from '../jobs.js'
import { mailJobRows } from './mailPlaces.js'
import { currency, isSavedCountry } from '../place.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const asList = (v) => (Array.isArray(v) ? v : [])

/** The names Hax opens Jobs by: 'decide' is the page itself, the rest are its lists (jobs-view.js). */
export const V3_TABS = Object.freeze([
  Object.freeze({ id: 'decide', label: 'To decide', loads: ['new', 'worth'], main: true, about: 'Found by the watch, and the checked roles worth a look.' }),
  Object.freeze({ id: 'ready', label: 'Getting ready', loads: ['ready'], main: true, about: 'Being drafted and packed, or packed and waiting on you.' }),
  Object.freeze({ id: 'sent', label: 'Sent', loads: ['sent'], main: true, about: 'Sent and waiting for a reply.' }),
  Object.freeze({ id: 'back', label: 'Replies', loads: ['back'], main: true, about: 'Replies, tasks and interviews.' }),
  Object.freeze({ id: 'later', label: 'Later', loads: ['later'], main: false, about: 'Kept to come back to.' }),
  Object.freeze({ id: 'aside', label: 'Put aside', loads: ['aside'], main: false, about: 'Not for you, each with why. Bring any back.' }),
])

const NEEDS = /for you|looks wrong|needs an account|referees needed|their task|question for you|your turn/i

/**
 * The read's status sentence, cut to the word or two that changes from row to row (owner, 2026-12-15: "too much text
 * wall at a glance"). The default state of a tab says nothing: a new role in To decide, a sent one waiting in Sent, a
 * role kept for later. The full sentence stays the tooltip and the accessible name.
 */
export function shortStatus(answer) {
  const a = clean(answer)
  if (!a) return ''
  const rules = [
    [/^found( by the watch)?; not checked yet/i, () => ''],
    [/^its form asks about your right to work/i, () => 'Form asks right to work'],
    [/^its form asks about security clearance/i, () => 'Form asks clearance'],
    [/^its form asks whether you are a student/i, () => 'Form asks student status'],
    [/^its form (?:asks|has a question)/i, () => 'Form may rule you out'],
    [/^not checked yet/i, () => ''],
    [/^checked (?:against you|today): worth applying/i, () => 'Worth applying'],
    [/^checked (?:against you|today): worth a look/i, () => 'Worth a look'],
    [/^checked (?:against you|today): not for you/i, () => 'Not for you'],
    [/^packed\b.*waiting for you to send/i, () => 'Ready to send'],
    [/^acknowledged/i, () => ''],
    [/^sent \d{1,2} \w{3}; waiting for a reply/i, () => ''],
    [/^kept for later by (.+?)\.?$/i, (m) => `By ${m[1]}`],
    [/^kept for later/i, () => ''],
    [/^offer/i, () => 'Offer'],
    [/^you accepted the offer/i, () => 'Offer accepted'],
    [/^you had an interview on (\d{1,2} \w{3})/i, (m) => `Interviewed ${m[1]}`],
    [/interview on (\d{1,2} \w{3})/i, (m) => `Interview ${m[1]}`],
    [/asked you to an interview/i, () => 'Interview invite'],
    [/task from them/i, () => 'Task'],
    [/^they said no/i, () => 'Said no'],
    [/^not for you/i, () => ''],
  ]
  for (const [re, out] of rules) { const m = re.exec(a); if (m) return out(m) }
  const first = a.split(/;/)[0].replace(/\.$/, '').trim()
  return first.length <= 26 ? first : ''
}

/** A place in a few words: duplicates, empty parts and the person's saved country taken out. */
export function shortPlace(place) {
  const parts = clean(place).split(/\s*[\/|;]\s*/).flatMap((p) => p.split(/\s*,\s*/)).map((p) => p.trim())
    .filter((p) => p && !isSavedCountry(p))
  const seen = new Set()
  return parts.filter((p) => { const k = p.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 2).join(', ')
}

/** Pay as written, with a bare number read as an hourly rate in the person's currency. */
export function shortPay(pay) {
  // "£14.8 an hour" is how a number comes out of a record; money has two figures after the point.
  const p = clean(String(pay ?? '')).replace(/([£$€¥])(\d+)\.(\d)(?!\d)/g, '$1$2.$30')
  if (/^\d+(\.\d+)?$/.test(p)) {
    const n = Number(p), c = currency()
    if (!c) return n < 100 ? `${n.toFixed(2)} an hour` : n.toLocaleString('en-GB')
    const shown = new Intl.NumberFormat('en-GB', { style: 'currency', currency: c, minimumFractionDigits: n < 100 ? 2 : 0, maximumFractionDigits: n < 100 ? 2 : 0 }).format(n)
    return n < 100 ? `${shown} an hour` : shown
  }
  return p
}

const MONTH_AT = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
const baseDate = (today) => {
  if (today instanceof Date) return today
  const parsed = today ? new Date(today) : new Date()
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed
}

function rowWhen(row, today) {
  if (!row || typeof row !== 'object') return null
  const day = baseDate(today)
  const now = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate())
  let when = null
  let what = 'Found'
  const sent = /^sent (\d{1,2}) (\w{3})/i.exec(clean(row.answer))
  if (sent && MONTH_AT[sent[2].toLowerCase()] != null) {
    let t = Date.UTC(day.getUTCFullYear(), MONTH_AT[sent[2].toLowerCase()], Number(sent[1]))
    if (t > now) t = Date.UTC(day.getUTCFullYear() - 1, MONTH_AT[sent[2].toLowerCase()], Number(sent[1]))
    when = t; what = 'Sent'
  } else if (/^\d{4}-\d{2}-\d{2}/.test(clean(row.found?.on))) {
    const [y, m, d] = clean(row.found.on).slice(0, 10).split('-').map(Number)
    when = Date.UTC(y, m - 1, d)
  }
  if (when == null) return null
  return { now, when, what }
}

function ageDays(row, today = new Date()) {
  const info = rowWhen(row, today)
  return info ? Math.max(0, Math.round((info.now - info.when) / 86400000)) : null
}

/** How long ago, as a mark: today, 3d, 2w, 4mo. From the day it was sent when the read says, else the day it was found. */
export function rowAge(row, today = new Date()) {
  const info = rowWhen(row, today)
  if (!info) return { mark: '', title: '' }
  const days = Math.max(0, Math.round((info.now - info.when) / 86400000))
  const mark = days === 0 ? 'today' : days < 14 ? `${days}d` : days < 60 ? `${Math.round(days / 7)}w` : `${Math.round(days / 30)}mo`
  return { mark, title: `${info.what} ${days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'} ago`}` }
}

/**
 * A row's one status: a spinner while Hax is working on it, a deadline or stopped check in red, needs-you in bold with a
 * blue dot, else the short word, or nothing for a tab's default state. The full words are the tooltip.
 */
export function rowStatus(row, { running = null, queued = false, taskLabel = '', way = null } = {}) {
  if (!row || typeof row !== 'object') return { kind: 'none', label: '', title: '' }
  if (running) return { kind: 'running', label: taskLabel || 'Being checked', title: taskLabel || 'Hax is working on it' }
  if (queued) return { kind: 'queued', label: taskLabel || 'Waiting to check', title: taskLabel || 'Waiting to be checked' }
  const flags = asList(row.flags).filter((f) => f && typeof f === 'object')
  const hots = flags.filter((f) => flagHot(f))
  const hot = hots.find((f) => /^clos/i.test(String(f.label ?? ''))) || hots[0]
  const answer = clean(row.answer) || clean(row.state)
  const full = [answer, ...flags.map((f) => clean(f.label))].filter(Boolean).join(' · ')
  // Put aside is decided: the gate that stopped it is its reason, said quietly, not a call to act.
  if (hot && row.tab === 'aside') return { kind: 'quiet', label: clean(hot.label), title: full || clean(hot.label) }
  if (hot) return { kind: 'urgent', label: clean(hot.label), title: full || clean(hot.label), urgent: true }
  const short = shortStatus(answer)
  if (row.verdict === 'SKIP' || row.tab === 'aside') return { kind: short ? 'quiet' : 'none', label: short, title: full || answer || 'Not for you' }
  if (way && !row.ended && ['packed', 'sent'].includes(clean(row.stage).toLowerCase())) {
    // Finding the people is the default once a job is packed or sent; the row speaks when there is news.
    const people = jobPeopleStatus(way) === 'People to find' ? '' : jobPeopleStatus(way)
    if (people) {
      const label = short && short !== people ? `${short} · ${people}` : people
      return { kind: NEEDS.test(answer) || /ready to send/i.test(short) ? 'needs' : 'word', label, title: `${full || answer}${people ? ` · ${people}` : ''}` }
    }
  }
  if (NEEDS.test(answer) || short === 'Ready to send') return { kind: 'needs', label: short || answer, title: full || answer }
  if (short) return { kind: 'word', label: short, title: full || answer }
  return { kind: 'none', label: '', title: full || answer }
}

const capFirst = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

/**
 * The read's state sentence in the person's words. Known system phrasings become the one plain sentence a person
 * would say; unknown sentences stay as they are, and "source not recorded" style crumbs never show.
 */
export function stateWords(input, { closesShown = true } = {}) {
  let s = clean(input)
  if (!s) return ''
  // The closing date is said once: dropped here only when the header's facts or a flag already show it.
  if (closesShown) s = s.replace(/\s*The advert closes\s+[^.]*\.?/gi, '')
  s = s.replace(/\bsource\s+not\s+recorded\b/gi, '').replace(/[,;]?\s*not\s+recorded\b/gi, '')
  const swaps = [
    [/\bPacked and read back;\s*waiting for you to send it\.?/gi, 'Ready for you to send.'],
    [/\bDrafted;\s*packing next\.?/gi, 'Almost ready to send.'],
    [/\bFound(?: by the watch)?;\s*not checked yet\.?/gi, 'Not checked yet.'],
    [/\bChecked;\s*no score is recorded yet\.?/gi, 'Checked; no score yet.'],
    [/\bSent\b[^.;]*;\s*waiting for a reply\.?/gi, 'Waiting for a reply.'],
    [/\bAcknowledged;\s*waiting for a reply\.?/gi, 'Acknowledged, waiting for a reply.'],
    [/\bIts form asks about your right to work;\s*Hax reads the question when it checks it\.?/gi, 'Its form asks about your right to work.'],
    [/\bIts form asks about security clearance;\s*Hax reads the question when it checks it\.?/gi, 'Its form asks about security clearance.'],
    [/\bIts form asks whether you are a student;\s*Hax reads the question when it checks it\.?/gi, 'Its form asks whether you are a student.'],
    [/\bIts form has a question that may rule you out;\s*Hax reads it when it checks it\.?/gi, 'Its form may rule you out.'],
    [/\bIt is already in your search\.?/gi, 'Already in your search.'],
  ]
  s = s.replace(/\bChecked (?:against you|today):\s*(worth applying|worth a look|not for you)\.?/gi, (_m, words) => `${capFirst(words)}.`)
  for (const [re, out] of swaps) s = s.replace(re, out)
  return s
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:])/g, '$1')
    .replace(/([.;])\s*\./g, '$1')
    .replace(/^[\s,;.]+|[\s,;]+$/g, '')
    .trim()
}

const V3_TAB_BY_REAL = Object.freeze({
  new: 'To decide', worth: 'To decide', ready: 'Getting ready', sent: 'Sent', back: 'Replies', later: 'Later', aside: 'Put aside',
})

/** The v3 Jobs tab a role sits in, in words. */
export function tabLabel(role) {
  const id = clean(role?.tab).toLowerCase()
  if (V3_TAB_BY_REAL[id]) return V3_TAB_BY_REAL[id]
  if (role?.ended) return 'Put aside'
  const stage = clean(role?.stage).toLowerCase()
  if (stage === 'found' || stage === 'checked') return 'To decide'
  if (stage === 'drafted' || stage === 'packed') return 'Getting ready'
  if (stage === 'sent') return 'Sent'
  if (['heard_back', 'interview', 'offer', 'started'].includes(stage)) return 'Replies'
  return ''
}

/** A found date/source without the system's "source not recorded" crumb. */
function foundFact(value) {
  return clean(String(value ?? ''))
    .replace(/[,;]?\s*source\s+not\s+recorded\b/gi, '')
    .replace(/[,;]?\s*not\s+recorded\b/gi, '')
    .replace(/^[\s,;.]+|[\s,;]+$/g, '')
    .trim()
}

/** Which person the job's next step is about, else the one who goes first, else the first person found. */
export function leadPersonForJob(way, people, appId = '') {
  const list = asList(people).filter((p) => p && typeof p === 'object')
  if (!list.length) return null
  const action = clean(way?.next?.action)
  if (action) {
    const named = list.find((p) => p.name && action.toLowerCase().includes(String(p.name).toLowerCase()))
    if (named) return named
    const contactId = clean(way?.next?.contact_id)
    if (contactId) {
      const hit = list.find((p) => p.id === contactId)
      if (hit) return hit
    }
  }
  const talking = list.find((p) => !p.binned && p.stageKey === 'talking')
  if (talking) return talking
  const firstId = clean(way?.plan?.first_contact)
  if (firstId) {
    const hit = list.find((p) => p.id === firstId)
    if (hit) return hit
  }
  return list.find((p) => p.wayJob?.first && (!appId || p.wayJob.appId === appId)) || list[0]
}

/** One gate's words from the read. */
function gateRow(gate) {
  const result = stepResult(gate)
  return {
    id: clean(gate?.gate) || clean(gate?.id) || clean(gate?.label) || 'gate',
    label: clean(gate?.label) || clean(gate?.gate) || 'Gate',
    result, detail: clean(gate?.detail), contested: contestedWords(gate),
  }
}

/** The assess chain as check rows, with each step's gates, record and the person's words where they contested one. */
export function checksOf(role) {
  const steps = assessSteps(role).map((step, index) => {
    const result = stepResult(step)
    const gates = asList(step?.gates).filter((g) => g && typeof g === 'object').map(gateRow)
    const failed = failedGates(step).map((g) => ({ id: g.id, label: g.label }))
    const contested = contestedWords(step) || gates.map((g) => g.contested).filter(Boolean)[0] || ''
    return {
      key: `${step?.step ?? 'step'}-${index}`, step: clean(step?.step), label: stepLabel(step), result,
      detail: clean(step?.detail), meta: stepMeta(step), record: recordOf(step),
      gates, failed, contested,
      showDispute: result.key === 'fail' && !contested,
    }
  })
  // Plan 037: once a role is packed or sent the score check is history. An owner override (a SKIP 33 -> MAYBE,
  // packed and submitted) must not leave the old "not worth applying" alert under a submitted application.
  const pastScore = ['packed', 'drafted', 'sent', 'heard_back', 'closed'].includes(clean(role?.stage).toLowerCase())
  const failedStep = !pastScore ? (steps.find((s) => s.result.key === 'fail' && !s.contested) ?? null) : null
  const failedGate = failedStep ? (failedStep.gates.find((g) => g.result.key === 'fail' && !g.contested) ?? null) : null
  const contestedStep = pastScore ? null : (steps.find((s) => s.result.key === 'fail' && s.contested) ?? null)
  const contestedGate = contestedStep ? (contestedStep.gates.find((g) => g.contested) ?? null) : null
  const alert = failedStep ? {
    stepLabel: failedStep.label, step: failedStep.step,
    gate: failedGate ? { id: failedGate.id, label: failedGate.label } : (failedStep.failed[0] ?? null),
    detail: (failedGate ? failedGate.detail : failedStep.detail) || '',
  } : null
  return { steps, alert, contested: contestedStep ? { stepLabel: contestedStep.label, words: contestedStep.contested } : (contestedGate ? { stepLabel: contestedStep?.label ?? 'check', words: contestedGate.contested } : null) }
}

/** What the person can drop without dropping the job: what Hax prepared, and which papers can go on their own. */
export const ALONE = Object.freeze(['cover.md', 'outreach.md'])
export function discardable(role, papers) {
  const waiting = !role?.ended && ['checked', 'drafted', 'packed'].includes(clean(role?.stage).toLowerCase())
  const names = waiting ? papers.map((p) => p.name) : []
  const last = waiting && role.discarded && typeof role.discarded === 'object' ? role.discarded : null
  const back = last && !(last.paper ? names.includes(last.paper) : names.length)
    ? { words: `You discarded ${last.paper === 'cover.md' ? 'the cover letter' : last.paper === 'outreach.md' ? 'the note to a person' : 'what Hax prepared'}${last.at ? ` on ${whenText(last.at)}` : ''}.`, one: Boolean(last.paper) } : null
  return { alone: names.filter((n) => ALONE.includes(n)), all: names.some((n) => ['cv.md', 'cover.md', 'answers.md', 'SEND.md'].includes(n)), back }
}

/** The A job actions: end a role, bring it back, check it, get it ready, or mark it sent. */
export function actionsOf(role) {
  if (!role || typeof role !== 'object' || !clean(role.app_id)) return []
  const stage = clean(role.stage).toLowerCase()
  const ended = Boolean(role.ended)
  const packed = stage === 'packed'
  if (ended) return [{ id: 'restore', label: 'Bring it back', op: 'job_restore', kind: 'instant', primary: true }]
  if (packed) return [
    // Plan 037 Block 4: the owner's primary action is "Apply for me"; the role's track agent fills, reads back and
    // submits in the owner's Chrome (the click names this one role). "I sent it" stays available as a tool fallback for
    // a manual submission, not the app's primary path.
    { id: 'apply', label: 'Apply for me', op: 'job_apply', kind: 'task', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  if (stage === 'found') return [
    { id: 'check', label: 'Check it', op: 'check_role', kind: 'task', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  if (stage === 'checked' || stage === 'drafted') return [
    { id: 'ready', label: 'Get it ready', op: 'job_get_ready', kind: 'task', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  return []
}

/** Everything A job draws, from the role read and an optional jobs row for the fields the role read lacks. */
export function jobView(role, row = null, lines = [], way = null, { people = true } = {}) {
  if (!role || typeof role !== 'object') return null
  const ended = role.ended && typeof role.ended === 'object' ? role.ended : null
  const endedWhen = ended && ended.on ? whenText(ended.on) : ''
  const rawState = clean(role.state) || clean(row?.answer)
  const facts = shapeFacts(role, row)
    .filter((f) => !/^(not given|not set|not known|unknown|none|n\/a|undefined)$/i.test(String(f.value ?? '').trim()))
    .map((f) => (/^(track|path)$/i.test(String(f.label ?? '')) ? { ...f, label: 'Job family' } : f))
    .map((f) => (/^found$/i.test(String(f.label ?? '')) ? { ...f, value: foundFact(f.value) } : f))
    // About this job labels the closing date itself, so a value from the jobs row ("Closes 16 Dec") keeps the date only.
    .map((f) => (/^(closes?|closing|close date|deadline)$/i.test(String(f.label ?? '')) ? { ...f, value: clean(f.value).replace(/^(?:closes|closed)\s+/i, '') } : f))
    // 033 owner day: a place the feed repeated ("Exampletown, Exampleland / Exampletown, Exampleland") reads once.
    .map((f) => (/^(where|place)$/i.test(String(f.label ?? '')) && /[\/|;]/.test(String(f.value ?? '')) ? { ...f, value: shortPlace(f.value) || f.value } : f))
    .map((f) => (/^(pay|salary)$/i.test(String(f.label ?? '')) ? { ...f, value: shortPay(f.value) } : f))
    .filter((f) => {
      const value = String(f.value ?? '').trim()
      return value && !/^(not given|not set|not known|unknown|none|n\/a|undefined|not recorded)$/i.test(value)
    })
  // 037 Block 0: the header line carries where and pay once; every other fact, the closing date included, lives in
  // About this job, so no fact appears twice on the page.
  const headerFacts = facts.filter((f) => /^(where|place|location|pay|salary)$/i.test(String(f.label ?? '')))
  const pathName = rolePathName(role, row, lines)
  const found = role.found && typeof role.found === 'object' ? role.found : (row?.found && typeof row.found === 'object' ? row.found : null)
  const foundLine = foundFact(foundText(found))
  const aboutFacts = facts.filter((f) => !headerFacts.includes(f))
  if (pathName && !aboutFacts.some((f) => /^(branch|job family|track|path)$/i.test(String(f.label ?? '')))) aboutFacts.push({ label: 'Job family', value: pathName })
  if (foundLine && !aboutFacts.some((f) => /^found$/i.test(String(f.label ?? '')))) aboutFacts.push({ label: 'Found', value: foundLine })
  const track = trackSteps(role, { people })
  const n = Math.min(track.length, track.filter((s) => s.state !== 'todo').length || 1)
  const steps = assessSteps(role)
  const checks = checksOf(role)
  const papers = outPapers(role)
  // Owner, 23 Dec 2026: an application linked to this one (the same hiring on a new posting, or a repost) is a row that
  // opens it; its words are not told a second time in the story.
  const linked = asList(role.linked)
    .filter((l) => l && typeof l === 'object' && /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(l.app_id ?? '')) && clean(l.words))
    .map((l) => ({ appId: clean(l.app_id), words: clean(l.words), reason: clean(l.reason) }))
  const story = storyLines(role).filter((st) => !linked.some((l) => l.words === st.text))
  // Plan 039: a recruiter lead is not an unchecked advert. Its case and readiness carry the top line, and Check it is
  // not the primary act; Get it ready lives on the case card.
  const isLead = Boolean(role.lead) || Boolean(role.hiring_case?.case)
  const actions = isLead ? actionsOf(role).filter((a) => a.id !== 'check') : actionsOf(role)
  const rawFlags = asList(role.flags).length ? asList(role.flags) : asList(row?.flags)
  const flags = rawFlags
    .map((f) => (typeof f === 'string' ? { label: clean(f) } : (f && typeof f === 'object' ? f : null)))
    .filter(Boolean)
    .map((f) => ({ kind: clean(f.kind), label: clean(f.label), hot: flagHot(f) }))
    .filter((f) => f.label)
  return {
    appId: clean(role.app_id),
    company: clean(role.company) || clean(row?.company) || 'This employer',
    role: clean(role.role) || clean(row?.role) || clean(role.app_id),
    url: safeUrl(role.url),
    pathName,
    facts,
    headerFacts,
    aboutFacts,
    flags,
    tabLabel: tabLabel(role),
    track,
    owner: role.owner && typeof role.owner === 'object' ? role.owner : null,
    // Steps from before the person's plan took this line over are history, and stay out of the way.
    jobPath: !role.job_plan && !role.job_path_over && role.job_path && typeof role.job_path === 'object' ? role.job_path : null,
    jobPlan: role.job_plan && Array.isArray(role.job_plan.steps) ? role.job_plan : null,
    ownerRequests: Array.isArray(role.job_owner_requests) ? role.job_owner_requests : [],
    stepOf: n,
    stageLabel: track[Math.min(track.length - 1, Math.max(0, n - 1))]?.label || 'Found',
    offerAnswer: role.offer_answer === 'accepted' || role.offer_answer === 'declined' ? role.offer_answer : null,
    stateText: ended ? '' : rawState,
    stateWords: ended ? '' : stateWords(rawState, { closesShown: aboutFacts.some((f) => /^(closes?|closing|close date|deadline)$/i.test(String(f.label ?? ''))) || flags.some((f) => /clos|deadline/i.test(f.kind) || /^clos/i.test(f.label)) }),
    ended: ended ? { words: endedLabel(ended), when: endedWhen } : null,
    checks,
    papers,
    discard: discardable(role, papers),
    claims: claimCounts(role),
    story,
    linked,
    fit: fitOf(role),
    fitText: paperOf(role, 'fit.md')?.text || '',
    assessText: paperOf(role, 'assess.md')?.text || '',
    postingText: paperOf(role, 'posting.md')?.text || '',
    applying: { cards: applyingCards(role.applying), steps: applyingSteps(role.applying) },
    mail: mailJobRows(role.mail),
    // 033 owner day: a reply already told in the story is not told again underneath it.
    after: afterEvents(role).filter((a) => !story.some((st) => st.text === (a.text || a.kind))),
    actions,
    lead: isLead,
    caseReady: role.hiring_case?.ready ?? null,
    notChecked: !isLead && !ended && clean(role.stage).toLowerCase() === 'found' && steps.length === 0,
    foundText: foundLine,
    peopleWords: jobPeopleStatus(way),
  }
}

/** Why a job stopped, in one sentence. */
export function alertWords(alert) {
  const detail = String(alert.detail || '').trim()
  if (/score|worth/i.test(`${alert.step || ''} ${alert.stepLabel || ''}`)) {
    const rest = detail.replace(/^not for you[.;,]?\s*/i, '').replace(/\.$/, '')
    return `Hax judged it not worth applying for${rest ? ` (${rest})` : ''}.`
  }
  const label = String(alert.gate?.label || alert.stepLabel || 'a check').replace(/\s+check$/i, '')
  return `It stopped at ${label.toLowerCase()}: ${detail || 'Hax stopped at this check.'}`
}

/**
 * 037 Block 0: the one status line at the top of A job. The Jobs tab badge is gone, so a stage and its equivalent
 * sentence are never both shown. On To decide a failed check's alert is the status, so the sentence stays out of its
 * way; running and interrupted checks say what Hax is doing. With no state sentence, the tab name falls back in.
 */
export function statusLine(view, { running = false, stoppedPartway = false, passed = 0, totalSteps = 0 } = {}) {
  if (!view) return ''
  if (view.ended) return `Ended: ${view.ended.words}${view.ended.when ? ` · ${view.ended.when}` : ''}`
  if (view.lead) return view.caseReady?.state === 'ready' ? 'Recruiter lead · ready for you to name' : 'Recruiter lead'
  if (running && view.actions.some((x) => x.id === 'check')) return 'Hax is checking it now.'
  if (stoppedPartway) return `Hax stopped before a verdict (${passed} of ${totalSteps} checks done).`
  if (view.checks.alert && view.tabLabel === 'To decide') return ''
  return view.stateWords || view.tabLabel || view.stageLabel || ''
}

/** How many checks passed, of the ones listed (a step not reached is not listed) and of the whole run. */
export function checkCount(view) {
  const keys = asList(view?.checks?.steps).map((s) => s?.result?.key)
  return { passed: keys.filter((k) => k === 'pass').length, shown: keys.filter((k) => k !== 'todo').length, all: keys.length }
}

/** A check's words without the marks it was given out of: "scores 17 of 30", "W is 4 of 10" mean nothing to a person. */
export function unscored(text) {
  const t = clean(text)
    .replace(/\s+(?:and|so)\s+(?:the\s+)?(?:[A-Z]|\w+(?:\s+part)?)\s+(?:is|at|scores?)\s+(?:at\s+)?\d+ of \d+[^,.;]*/g, '')
    .replace(/([£$€¥])(\d+)\.(\d)(?!\d)/g, '$1$2.$30')
  const said = t.replace(/,?\s+so [A-Z] is unknown\b/g, '').replace(/\bthe model (records|shows|has)\b/gi, (_, v) => `your record ${v === 'records' ? 'has' : v}`)
  const parts = said.split(/(?:,\s+|;\s+)(?=(?:but|so|scoring|and|which|rather)\b)|;\s+/)
  const kept = parts.filter((p) => !/\bscor(?:e|es|ed|ing)\b|\bpoints\b|\bfull marks\b|\bgate\b|\b\d+ of \d+\b(?! (?:requirements|dated|duties))/i.test(p))
  const out = kept.join(', ').replace(/[\s,;.]+$/, '')
  return out ? out[0].toUpperCase() + out.slice(1) : ''
}

/** A reason short enough to read at a glance: its first sentence, then as many whole clauses as fit. */
function brief(text, most = 120) {
  const t = clean(text).split(/(?<=[a-z])\.\s+(?=[A-Z])/)[0].replace(/[\s.]+$/, '')
  if (t.length <= most) return t
  const at = Math.max(t.lastIndexOf(', ', most), t.lastIndexOf('; ', most))
  return at > 40 ? t.slice(0, at) : `${t.slice(0, t.lastIndexOf(' ', most))}…`
}

/**
 * Why a job suits the person and what counts against it, from the checks' own records (Plan 047). Newer jobs keep these as
 * checked records rather than a notes page, so without this a decision card had nothing to say. Each line is a recorded
 * value or the advert's own words.
 */
export function fitFromChecks(role) {
  const data = {}
  for (const step of assessSteps(role)) if (step?.record?.data && typeof step.record.data === 'object') data[clean(step.step)] = step.record.data
  const gates = asList(data.gates?.gates)
  const gate = (id) => gates.find((g) => g?.gate === id)
  const good = [], worry = [], unknown = []
  const rate = gate('rate')
  if (rate?.result === 'pass' && clean(rate.detail)) {
    const line = /[£$€¥]\d+(?:\.\d+)?/.exec(clean(rate.rule))?.[0]
    good.push(`${shortPay(rate.detail)}${line ? `, over your ${line} line` : ''}`)
  }
  const hours = gate('hours')
  const shift = clean(data.facts?.schedule?.quote).replace(/[\s.]+$/, '')
  if (hours?.result === 'pass' && clean(hours.detail)) good.push(shift && shift.length <= 60 ? `${clean(hours.detail)}: ${shift}` : clean(hours.detail))
  const asks = asList(data.evidence?.requirements).filter((r) => clean(r?.text))
  const met = asks.filter((r) => r.state === 'met')
  if (asks.length > 1 && met.length / asks.length >= 0.6) good.push(met.length === asks.length ? `Your record covers all ${asks.length} things it asks for` : `Your record covers ${met.length} of the ${asks.length} things it asks for`)
  else if (asks.length === 1 && met.length === 1) good.push('Your record covers what it asks for')
  else if (asks.length > 1) worry.push(`Your record covers ${met.length} of the ${asks.length} things it asks for`)
  for (const r of asList(data.against?.reasons)) {
    // Pay over the person's own line is not a reason against, however it was marked.
    if (r?.fact === 'part:R' && rate?.result === 'pass') continue
    const words = brief(unscored(r?.text))
    if (words) worry.push(words)
  }
  const gap = asks.find((r) => r.state && r.state !== 'met')
  if (gap && worry.length < 3) worry.push(`Not on your record yet: ${brief(gap.text, 90)}`)
  const told = worry.join(' ').toLowerCase()
  for (const q of asList(data.score?.open_questions)) {
    const words = clean(q)
    const about = /hours|contract|shift|pay|place|site/i.exec(words)?.[0]?.toLowerCase()
    if (words && !(about && new RegExp(`\\bno\\b[^.]*${about}|${about}[^.]*(?:unclear|unknown|not (?:say|given|posted|stated))`).test(told))) unknown.push(words[0].toUpperCase() + words.slice(1))
  }
  return { good: good.slice(0, 3), worry: worry.slice(0, 3), unknown: unknown.slice(0, 2), shown: good.length + worry.length > 0 }
}

/** The short reasons for a job: from Hax's notes page when it wrote one, else from the checks. */
export function fitOf(role) {
  const notes = fitSummary(paperOf(role, 'fit.md')?.text || paperOf(role, 'assess.md')?.text || '')
  return notes.shown ? notes : fitFromChecks(role)
}

export { JOB_TAB_IDS, activeJobTab, shapeJobs }

// 033 owner day: Hax's working notes (fit.md, assess.md) read as a person's page. The metadata header and the gates
// (How Hax checked it shows those) are dropped, model paths and rule numbers are taken out of the sentences, and an
// Evidence column of paths goes, so what is left is the verdict, the reasons, what the role asks against what he has,
// and the open questions.
const MODEL_PATH = /\b(?:achievement|experience|project|person|preference|skill|education|view|gap|question|source|track|document|rule)\/[a-z0-9][a-z0-9-]*(?:#[a-z0-9-]+)?(?:\.[a-z_]+)?/g
const HEADING_WORDS = { 'requirement map': 'What the role asks', requirements: 'What the role asks', evidence: 'What the role asks', 'the case against': 'What counts against it', 'open questions for the owner': 'Open questions', 'biggest gap': 'The biggest gap' }
const DROP_SECTION = /^(?:gates\b|hard gates|other gates|site\b|track and cv|sources?\b|claims?\b|class$|parts$|the chain$)/i
const LABEL_WORDS = { information_missing: 'not known yet', presentation_gap: 'not shown well yet', role_mismatch: 'not the kind of work you do', capability_to_develop: 'something to learn' }
const CODE = '[a-z]\\d{1,2}[a-z]?'

function cleanLine(line) {
  return line
    .replace(MODEL_PATH, '')
    .replace(/\s*\[(?:part|open|flag|gate):[^\]]*\]/gi, '')
    .replace(/`([a-z]+(?:_[a-z]+)+)`/g, (_, w) => LABEL_WORDS[w] ?? w.replace(/_/g, ' '))
    .replace(/`([^`]*)`/g, '$1')
    .replace(new RegExp(`\\(\\s*${CODE}(?:[\\s,]+${CODE})*\\s*\\)`, 'g'), '')
    .replace(/^(\s*\d+\.\s+)[A-Z] is (?:-?\d+ of \d+|unknown)[:,]?\s*(\w)/, (_, n, c) => n + c.toUpperCase())
    .replace(/\b(T|t)he model (records|shows|has)\b/g, (_, c, v) => `${c === 'T' ? 'Your' : 'your'} record ${v === 'records' ? 'has' : v}`)
    .replace(/\(\s*person rules?[^)]*\)/gi, '')
    .replace(/\(\s*(?:,\s*)*\)/g, '')
    .replace(/\s+,/g, ',')
    .replace(/,\s*(?:,\s*)+/g, ', ')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.;:])/g, '$1')
    .trimEnd()
}

const COLUMN_WORDS = { missing: 'What is missing', 'evidence / gap': 'What Hax found' }
/** A cell that opens with a run of old evidence codes ("p11 v07 q6h") keeps only what was said after them. */
const uncoded = (c) => c.replace(new RegExp(`^(?:${CODE}\\b[\\s,;]*(?:\\([^)]*\\)\\s*)?)+-?\\s*`), '')

function cleanTable(rows) {
  const cells = rows.map((r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim()))
  const head = cells[0] || []
  const drop = new Set(head.map((h, i) => (/^(evidence|cites?|source|path|hash)s?$/i.test(h) ? i : -1)).filter((i) => i >= 0))
  return cells.map((row, n) => {
    const kept = row.filter((_, i) => !drop.has(i)).map((c) => (n === 1 && /^:?-+:?$/.test(c) ? c : n === 0 ? COLUMN_WORDS[c.toLowerCase()] ?? cleanLine(c) : uncoded(cleanLine(c))))
    return `| ${kept.join(' | ')} |`
  })
}

/** fit.md or assess.md as a page for the person, or '' when nothing readable is left. */
export function fitForReading(md) {
  const text = String(md ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '')
  if (!text.trim()) return ''
  const lines = text.split('\n')
  const out = []
  let inHeader = true
  let dropping = false
  let table = []
  const flush = () => { if (table.length) { out.push(...cleanTable(table)); table = [] } }
  for (const raw of lines) {
    if (/^#\s/.test(raw)) continue
    if (/^##\s/.test(raw)) {
      flush()
      inHeader = false
      const title = raw.replace(/^##\s+/, '').trim()
      dropping = DROP_SECTION.test(title)
      const words = cleanLine(title).replace(/\s*\(.*?\)\s*$/, '')
      if (!dropping) out.push(`## ${HEADING_WORDS[words.toLowerCase()] || words}`)
      continue
    }
    if (inHeader) continue
    if (dropping) continue
    if (/^\s*\|/.test(raw)) { table.push(raw); continue }
    flush()
    out.push(cleanLine(raw))
  }
  flush()
  // A heading with nothing under it says nothing.
  const kept = out.filter((l, i) => !/^## /.test(l) || (/^## Verdict/.test(l) || out.slice(i + 1).find((x) => x.trim()) !== undefined && !/^## /.test(out.slice(i + 1).find((x) => x.trim()))))
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** posting.md as the advert itself: the "# Posting" title and the Source/Fetched lines above the first rule go. */
export function postingForReading(md) {
  const text = String(md ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '').trim()
  if (!text) return ''
  const m = /^#\s*Posting\b[\s\S]*?\n-{3,}\s*\n/.exec(text)
  return (m ? text.slice(m[0].length) : text.replace(/^#\s*Posting\s*\n/, '')).trim()
}

/**
 * Plan 047 (walkthrough, 21 December): "Why it fits" in plain words, from fit.md's own requirement map and open
 * questions. What the role asks that the person meets, what is partly met or missing, and what Hax still needs to know.
 * Evidence codes, scores and labels stay in the full sheet behind "How Hax scored it". Nothing here is invented: a
 * fit.md without a requirement map gives empty lists and the plain block is not shown.
 */
export function fitSummary(md) {
  const text = String(md ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '')
  const plain = (v) => String(v ?? '')
    .replace(/`[^`]*`/g, '')
    .replace(/\*\*/g, '')
    .replace(/\((?:[a-z]\d{1,3}[a-z]?\b[\s,]*)+\)/gi, '')
    .replace(/^bonus:\s*/i, '')
    .replace(/\s+-\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim()
  const good = [], worry = [], unknown = []
  let section = ''
  for (const raw of text.split('\n')) {
    if (/^##\s/.test(raw)) { section = raw.replace(/^##\s+/, '').trim().toLowerCase(); continue }
    if (/^requirement/.test(section) && /^\s*\|/.test(raw)) {
      const cells = raw.split('|').slice(1, -1).map((c) => c.trim())
      if (cells.length < 2 || /^-+$/.test(cells[0].replace(/[:\s]/g, '')) || /^requirement$/i.test(cells[0])) continue
      const req = plain(cells[0]), status = cells[1].toLowerCase()
      if (!req) continue
      if (/^met\b/.test(status)) good.push(req)
      else if (/partial|gap|unmet|missing|not met/.test(status)) worry.push(req)
      continue
    }
    if (/open question/.test(section) && /^\s*[-*]\s+/.test(raw)) {
      const q = plain(raw.replace(/^\s*[-*]\s+/, ''))
      if (q) unknown.push(q)
    }
  }
  return { good: good.slice(0, 3), worry: worry.slice(0, 3), unknown: unknown.slice(0, 2), shown: good.length + worry.length > 0 }
}
