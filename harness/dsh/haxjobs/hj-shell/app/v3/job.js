// Plan 033 S4: the words and pure shaping for Jobs and A job. Real `jobs` and `role` reads in; the v3 stage tabs, the
// rows' one status, the check list with its failed detail and alert, the primary actions and the paper list out.
import {
  JOB_TAB_IDS, activeJobTab, afterEvents, applyingCards, applyingSteps, assessSteps, claimCounts, contestedWords,
  endedLabel, failedGates, foundText, outPapers, paperOf, recordOf, rolePathName, safeUrl, shapeFacts, shapeJobs,
  stepLabel, stepMeta, stepResult, storyLines, trackSteps, whenText, jobPeopleStatus,
} from '../jobs.js'

const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const asList = (v) => (Array.isArray(v) ? v : [])

/** The v3 stage tabs: four main tabs and More. To decide holds the watch's new roles and the checked ones worth a look. */
export const V3_TABS = Object.freeze([
  Object.freeze({ id: 'decide', label: 'To decide', loads: ['new', 'worth'], main: true, about: 'Found by the watch, and the checked roles worth a look.' }),
  Object.freeze({ id: 'ready', label: 'Getting ready', loads: ['ready'], main: true, about: 'Being drafted and packed, or packed and waiting on you.' }),
  Object.freeze({ id: 'sent', label: 'Sent', loads: ['sent'], main: true, about: 'Sent and waiting for a reply.' }),
  Object.freeze({ id: 'back', label: 'Replies', loads: ['back'], main: true, about: 'Replies, tasks and interviews.' }),
  Object.freeze({ id: 'later', label: 'Later', loads: ['later'], main: false, about: 'Kept to come back to.' }),
  Object.freeze({ id: 'aside', label: 'Put aside', loads: ['aside'], main: false, about: 'Not for you, each with why. Bring any back.' }),
])
export const V3_MORE = V3_TABS.filter((t) => !t.main)
export const v3Tab = (id) => V3_TABS.find((t) => t.id === id) ?? V3_TABS[0]

/** Real tab counts, folded into the v3 tabs. */
export function countFor(tabId, tabs = []) {
  const by = new Map(asList(tabs).filter((t) => t && t.id).map((t) => [t.id, Number(t.count) || 0]))
  const spec = v3Tab(tabId)
  return spec.loads.reduce((n, id) => n + (by.get(id) ?? 0), 0)
}

/** The rows for one v3 tab: worth-it rows first under To decide, else the tab's own rows. */
export function rowsFor(tabId, rowsByReal = {}) {
  const spec = v3Tab(tabId)
  if (spec.loads.length === 1) return asList(rowsByReal[spec.loads[0]])
  const out = []
  for (const id of [...spec.loads].reverse()) out.push(...asList(rowsByReal[id]))
  return out
}

const HOT = /clos|deadline|due|stop|gate|past/i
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

/** A place in a few words: duplicates, empty parts and the country (every role here is in the UK) taken out. */
export function shortPlace(place) {
  const parts = clean(place).split(/\s*[\/|;]\s*/).flatMap((p) => p.split(/\s*,\s*/)).map((p) => p.trim())
    .filter((p) => p && !/^(united kingdom|uk|england|gb|great britain)$/i.test(p))
  const seen = new Set()
  return parts.filter((p) => { const k = p.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true }).slice(0, 2).join(', ')
}

/** Pay as written, with a bare number read as an hourly rate in pounds (the watch keeps hands-on rates as numbers). */
export function shortPay(pay) {
  const p = clean(String(pay ?? ''))
  if (/^\d+(\.\d+)?$/.test(p)) { const n = Number(p); return n < 100 ? `£${n.toFixed(2)} an hour` : `£${n.toLocaleString('en-GB')}` }
  return p
}

const MONTH_AT = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 }
/** How long ago, as a mark: today, 3d, 2w, 4mo. From the day it was sent when the read says, else the day it was found. */
export function rowAge(row, today = new Date()) {
  if (!row || typeof row !== 'object') return { mark: '', title: '' }
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate())
  let when = null
  let what = 'Found'
  const sent = /^sent (\d{1,2}) (\w{3})/i.exec(clean(row.answer))
  if (sent && MONTH_AT[sent[2].toLowerCase()] != null) {
    let t = Date.UTC(today.getUTCFullYear(), MONTH_AT[sent[2].toLowerCase()], Number(sent[1]))
    if (t > now) t = Date.UTC(today.getUTCFullYear() - 1, MONTH_AT[sent[2].toLowerCase()], Number(sent[1]))
    when = t; what = 'Sent'
  } else if (/^\d{4}-\d{2}-\d{2}/.test(clean(row.found?.on))) {
    const [y, m, d] = clean(row.found.on).slice(0, 10).split('-').map(Number)
    when = Date.UTC(y, m - 1, d)
  }
  if (when == null) return { mark: '', title: '' }
  const days = Math.max(0, Math.round((now - when) / 86400000))
  const mark = days === 0 ? 'today' : days < 14 ? `${days}d` : days < 60 ? `${Math.round(days / 7)}w` : `${Math.round(days / 30)}mo`
  return { mark, title: `${what} ${days === 0 ? 'today' : `${days} ${days === 1 ? 'day' : 'days'} ago`}` }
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
  const hots = flags.filter((f) => HOT.test(String(f.kind ?? '')) || /^(clos|due|deadline|stopped|stops)/i.test(String(f.label ?? '')))
  const hot = hots.find((f) => /^clos/i.test(String(f.label ?? ''))) || hots[0]
  const answer = clean(row.answer) || clean(row.state)
  const full = [answer, ...flags.map((f) => clean(f.label))].filter(Boolean).join(' · ')
  if (hot) return { kind: 'urgent', label: clean(hot.label), title: full || clean(hot.label), urgent: true }
  const short = shortStatus(answer)
  if (row.verdict === 'SKIP' || row.tab === 'aside') return { kind: short ? 'quiet' : 'none', label: short, title: answer || 'Not for you' }
  if (way && !row.ended && ['packed', 'sent'].includes(clean(row.stage).toLowerCase())) {
    // Finding the people is the default once a job is packed or sent; the row speaks when there is news.
    const people = jobPeopleStatus(way) === 'People to find' ? '' : jobPeopleStatus(way)
    if (people) {
      const label = short && short !== people ? `${short} · ${people}` : people
      return { kind: NEEDS.test(answer) || /ready to send/i.test(short) ? 'needs' : 'word', label, title: `${answer}${answer ? ' ' : ''}${people}.` }
    }
  }
  if (NEEDS.test(answer) || short === 'Ready to send') return { kind: 'needs', label: short || answer, title: answer }
  if (short) return { kind: 'word', label: short, title: answer }
  return { kind: 'none', label: '', title: answer }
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
  const failedStep = steps.find((s) => s.result.key === 'fail' && !s.contested) ?? null
  const failedGate = failedStep ? (failedStep.gates.find((g) => g.result.key === 'fail' && !g.contested) ?? null) : null
  const contestedStep = steps.find((s) => s.result.key === 'fail' && s.contested) ?? null
  const contestedGate = contestedStep ? (contestedStep.gates.find((g) => g.contested) ?? null) : null
  const alert = failedStep ? {
    stepLabel: failedStep.label, step: failedStep.step,
    gate: failedGate ? { id: failedGate.id, label: failedGate.label } : (failedStep.failed[0] ?? null),
    detail: (failedGate ? failedGate.detail : failedStep.detail) || '',
  } : null
  return { steps, alert, contested: contestedStep ? { stepLabel: contestedStep.label, words: contestedStep.contested } : (contestedGate ? { stepLabel: contestedStep?.label ?? 'check', words: contestedGate.contested } : null) }
}

/** The A job actions: end a role, bring it back, check it, get it ready, or mark it sent. */
export function actionsOf(role) {
  if (!role || typeof role !== 'object' || !clean(role.app_id)) return []
  const stage = clean(role.stage).toLowerCase()
  const ended = Boolean(role.ended)
  const packed = stage === 'packed' || stage === 'drafted'
  if (ended) return [{ id: 'restore', label: 'Bring it back', op: 'job_restore', kind: 'instant', primary: true }]
  if (packed) return [
    { id: 'sent', label: 'I sent it', op: 'job_sent', kind: 'instant', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  if (stage === 'found') return [
    { id: 'check', label: 'Check it', op: 'check_role', kind: 'task', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  if (stage === 'checked') return [
    { id: 'ready', label: 'Get it ready', op: 'job_get_ready', kind: 'task', primary: true },
    { id: 'aside', label: 'Not for me', op: 'job_aside', kind: 'instant', quiet: true },
  ]
  return []
}

/** Everything A job draws, from the role read and an optional jobs row for the fields the role read lacks. */
export function jobView(role, row = null, lines = [], way = null) {
  if (!role || typeof role !== 'object') return null
  // 16 Dec (Claude): a saved advert's header showed the closing date bare beside "The advert closes 12 Jan." on the
  // next line. Say the closing date once, with its meaning: the state sentence keeps it when it has it, otherwise the
  // fact carries the word "Closes".
  const stateWords = clean(role.state) || clean(row?.answer)
  const facts = shapeFacts(role, row).filter((f) => !/^(not given|not set|not known|unknown|none|n\/a|undefined)$/i.test(String(f.value ?? '').trim()))
    .filter((f) => !(/^closes?$/i.test(String(f.label ?? '')) && /the advert closes/i.test(stateWords)))
    .map((f) => (/^closes?$/i.test(String(f.label ?? '')) ? { ...f, value: `Closes ${f.value}` } : f))
    // 033 owner day: a place the feed repeated ("London, United Kingdom / London, United Kingdom") reads once.
    .map((f) => (/^(where|place)$/i.test(String(f.label ?? '')) && /[\/|;]/.test(String(f.value ?? '')) ? { ...f, value: shortPlace(f.value) || f.value } : f))
  const track = trackSteps(role)
  const n = Math.min(track.length, track.filter((s) => s.state !== 'todo').length || 1)
  const steps = assessSteps(role)
  const checks = checksOf(role)
  const ended = role.ended && typeof role.ended === 'object' ? role.ended : null
  const endedWhen = ended && ended.on ? whenText(ended.on) : ''
  const papers = outPapers(role)
  const story = storyLines(role)
  return {
    appId: clean(role.app_id),
    company: clean(role.company) || clean(row?.company) || 'This employer',
    role: clean(role.role) || clean(row?.role) || clean(role.app_id),
    url: safeUrl(role.url),
    pathName: rolePathName(role, row, lines),
    facts,
    track,
    stepOf: n,
    stageLabel: track[Math.min(track.length - 1, Math.max(0, n - 1))]?.label || 'Found',
    stateText: ended ? '' : (clean(role.state) || clean(row?.answer)),
    ended: ended ? { words: endedLabel(ended), when: endedWhen } : null,
    checks,
    papers,
    claims: claimCounts(role),
    story,
    fitText: paperOf(role, 'fit.md')?.text || '',
    assessText: paperOf(role, 'assess.md')?.text || '',
    postingText: paperOf(role, 'posting.md')?.text || '',
    applying: { cards: applyingCards(role.applying), steps: applyingSteps(role.applying) },
    // 033 owner day: a reply already told in the story is not told again underneath it.
    after: afterEvents(role).filter((a) => !story.some((st) => st.text === (a.text || a.kind))),
    actions: actionsOf(role),
    notChecked: !ended && clean(role.stage).toLowerCase() === 'found' && steps.length === 0,
    foundText: foundText(role.found ?? row?.found),
    peopleWords: jobPeopleStatus(way),
  }
}

export { JOB_TAB_IDS, activeJobTab, shapeJobs }

// 033 owner day: Hax's working notes (fit.md, assess.md) read as a person's page. The metadata header and the gates
// (How Hax checked it shows those) are dropped, model paths and rule numbers are taken out of the sentences, and an
// Evidence column of paths goes, so what is left is the verdict, the reasons, what the role asks against what he has,
// and the open questions.
const MODEL_PATH = /\b(?:achievement|experience|project|person|preference|skill|education|view|gap|question|source|track|document|rule)\/[a-z0-9][a-z0-9-]*(?:#[a-z0-9-]+)?(?:\.[a-z_]+)?/g
const HEADING_WORDS = { 'requirement map': 'What the role asks', requirements: 'What the role asks', 'open questions for the owner': 'Open questions', 'biggest gap': 'The biggest gap' }
const DROP_SECTION = /^(?:gates\b|hard gates|other gates|site\b|track and cv|sources?\b|claims?\b)/i

function cleanLine(line) {
  return line
    .replace(MODEL_PATH, '')
    .replace(/\(\s*person rules?[^)]*\)/gi, '')
    .replace(/\(\s*(?:,\s*)*\)/g, '')
    .replace(/\s+,/g, ',')
    .replace(/,\s*(?:,\s*)+/g, ', ')
    .replace(/\(\s*,\s*/g, '(')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\s+([.;:])/g, '$1')
    .trimEnd()
}

function cleanTable(rows) {
  const cells = rows.map((r) => r.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map((c) => c.trim()))
  const head = cells[0] || []
  const drop = new Set(head.map((h, i) => (/^(evidence|cites?|source|path)s?$/i.test(h) ? i : -1)).filter((i) => i >= 0))
  return cells.map((row, n) => {
    const kept = row.filter((_, i) => !drop.has(i)).map((c) => (n === 1 && /^:?-+:?$/.test(c) ? c : cleanLine(c)))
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
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** posting.md as the advert itself: the "# Posting" title and the Source/Fetched lines above the first rule go. */
export function postingForReading(md) {
  const text = String(md ?? '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '').trim()
  if (!text) return ''
  const m = /^#\s*Posting\b[\s\S]*?\n-{3,}\s*\n/.exec(text)
  return (m ? text.slice(m[0].length) : text.replace(/^#\s*Posting\s*\n/, '')).trim()
}
