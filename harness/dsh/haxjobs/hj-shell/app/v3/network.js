// Shared Network shaping: pure, node-importable ESM (no React, no CSS). Raw people, roles, agencies and events reads
// in; the people, companies, jobs, agencies, events and summary the three Network designs draw come out. Every string
// is scrubbed and folded to one line, so raw fixture data with an email or phone number cannot leak through.

export const STAGES = Object.freeze([
  Object.freeze({ id: 'reach', label: 'To reach' }),
  Object.freeze({ id: 'asked', label: 'Asked to connect' }),
  Object.freeze({ id: 'messaged', label: 'Messaged' }),
  Object.freeze({ id: 'talking', label: 'Talking' }),
  Object.freeze({ id: 'closed', label: 'Closed' }),
])

export const WAY_STEPS = Object.freeze([
  Object.freeze({ id: 'found', label: 'People found' }),
  Object.freeze({ id: 'asked', label: 'Asked to connect' }),
  Object.freeze({ id: 'messaged', label: 'Messaged' }),
  Object.freeze({ id: 'talking', label: 'Talking' }),
  Object.freeze({ id: 'referral', label: 'Referral or interview' }),
])

export const KIND_LABELS = Object.freeze({
  hiring_manager: 'Hiring manager',
  in_house_recruiter: 'Recruiter',
  agency_recruiter: 'Agency recruiter',
  technical_lead: 'Technical lead',
  senior_engineer: 'Engineer',
  founder: 'Founder',
  other: 'Contact',
})

export const KIND_FILTERS = Object.freeze([
  Object.freeze({ id: 'all', label: 'All' }),
  Object.freeze({ id: 'hiring_manager', label: 'Hiring manager' }),
  Object.freeze({ id: 'recruiter', label: 'Recruiter' }),
  Object.freeze({ id: 'engineer', label: 'Engineer' }),
  Object.freeze({ id: 'founder', label: 'Founder' }),
])

export const FOUND_VIA_LABELS = Object.freeze({
  my_connection: 'Your connection',
  company_people: 'Company people',
  people_search: 'People search',
  post: 'A post',
  public_source: 'Public source',
  owner: 'From you',
  event: 'An event',
  job_thread: 'A job thread',
  funding_round: 'A funding round',
})

export const CHANNEL_LABELS = Object.freeze({
  connection_request: 'Connection request with a note',
  message: 'Message to a connection',
  email: 'Email',
  event: 'An event where they will be',
  comment: 'A comment or post',
})

export const REG_LABELS = Object.freeze({
  none: 'Not registered',
  started: 'Registering',
  registered: 'Registered',
})

const STAGE_MAP = Object.freeze({
  found: Object.freeze({ stageKey: 'reach', wayStep: 'found' }),
  requested: Object.freeze({ stageKey: 'asked', wayStep: 'asked' }),
  connected: Object.freeze({ stageKey: 'asked', wayStep: 'asked' }),
  messaged: Object.freeze({ stageKey: 'messaged', wayStep: 'messaged' }),
  replied: Object.freeze({ stageKey: 'talking', wayStep: 'talking' }),
  led_to: Object.freeze({ stageKey: 'talking', wayStep: 'referral' }),
  closed: Object.freeze({ stageKey: 'closed', wayStep: null }),
})

const KIND_GROUPS = Object.freeze({
  hiring_manager: 'hiring_manager',
  in_house_recruiter: 'recruiter',
  agency_recruiter: 'recruiter',
  technical_lead: 'engineer',
  senior_engineer: 'engineer',
  founder: 'founder',
  other: 'other',
})

const EMAIL_ADDRESS = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g
const ISO_DATE_TIME = /\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?\b/g
const PHONE_RUN = /\+?\d(?:[ \t().-]*\d){8,}/g
const URL_SPAN = /https?:\/\/[^\s)"']+/g

/** Defensive display scrub: remove email addresses and phone-like digit runs, keep links and dates, fold to one line. */
export function scrubText(value) {
  if (value === null || value === undefined) return ''
  let text = String(value).replace(EMAIL_ADDRESS, '')
  const urls = []
  text = text.replace(URL_SPAN, (match) => { urls.push(match); return `\uE000${urls.length - 1}\uE001` })
  const dates = []
  text = text.replace(ISO_DATE_TIME, (match) => { dates.push(match); return `\uE002${dates.length - 1}\uE003` })
  text = text.replace(PHONE_RUN, (match) => (match.replace(/\D/g, '').length >= 9 ? '' : match))
  text = text.replace(/\uE002(\d+)\uE003/g, (_m, index) => dates[Number(index)])
  text = text.replace(/\uE000(\d+)\uE001/g, (_m, index) => urls[Number(index)])
  return text.replace(/\s+/g, ' ').replace(/\s+([,.;:])/g, '$1').trim()
}

/** Only http(s) links are safe to show or open; anything else is null. */
export function safeUrl(url) {
  const text = typeof url === 'string' ? scrubText(url) : ''
  if (!text) return null
  try {
    const parsed = new URL(text)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return text
  } catch { return null }
}

const clean = (value) => (typeof value === 'string' ? scrubText(value) : '')

const WORK_EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/
/**
 * A contact's public work route, the one place an email address is shown (owner, 2026-12-15: "yes, show public work
 * emails"): the work email Hax found or worked out (a guess says so), with where it was found, their public profiles
 * and the best way in. Phone numbers never come through; the person's own details are not here at all.
 */
export function workRoute(reach) {
  if (!reach || typeof reach !== 'object') return null
  const address = typeof reach.email?.address === 'string' && WORK_EMAIL.test(reach.email.address.trim()) ? reach.email.address.trim() : null
  const email = address ? { address, guessed: reach.email.guessed === true, source: safeUrl(reach.email.source) } : null
  const socials = {}
  for (const key of ['linkedin', 'github', 'x', 'site']) { const url = safeUrl(reach.socials?.[key]); if (url) socials[key] = url }
  const best = clean(reach.best_label || reach.best)
  const why = clean(reach.why)
  if (!email && !Object.keys(socials).length && !best) return null
  return { email, socials, best, best_label: clean(reach.best_label) || BEST_WORDS[clean(reach.best)] || best, why }
}
const BEST_WORDS = Object.freeze({ email: 'Email', linkedin_message: 'LinkedIn message', linkedin_request: 'LinkedIn connection request', event: 'At an event', referral: 'Through someone you know' })
const cleanOrNull = (value) => { const text = clean(value); return text || null }
const asList = (value) => (Array.isArray(value) ? value : [])
const textList = (value) => asList(value).map(clean).filter(Boolean)
const unique = (list) => [...new Set(list.filter(Boolean))]
const validDate = (value) => {
  const text = clean(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const [y, m, d] = text.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? text : null
}
const normKey = (value) => String(value ?? '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, ' ')
  .trim()
const slugKey = (value) => normKey(value).replace(/\s+/g, '-')
const titleWords = (value) => clean(value).split(/[_\s-]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ')

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** The London calendar day for an instant, as YYYY-MM-DD (falls back to UTC when Intl is unavailable). */
export function todayInLondon(now = new Date()) {
  const date = now instanceof Date ? now : new Date(now)
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date)
  } catch {
    return (Number.isNaN(date.getTime()) ? new Date() : date).toISOString().slice(0, 10)
  }
}

function addDays(date, days) {
  const base = validDate(date)
  if (!base) return null
  const [y, m, d] = base.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** The mapped stage and way step for one raw contact stage. Unknown stages fall to To reach and People found. */
export function stageOf(stage) {
  const raw = String(stage ?? '').trim().toLowerCase()
  const hit = STAGE_MAP[raw] ?? STAGE_MAP.found
  const spec = STAGES.find((item) => item.id === hit.stageKey) ?? STAGES[0]
  return { stageKey: spec.id, stageLabel: spec.label, wayStep: hit.wayStep }
}

/** The broad filter group for one raw contact kind. */
export function kindGroup(kind) {
  const raw = String(kind ?? '').trim().toLowerCase()
  return KIND_GROUPS[raw] ?? 'other'
}

/** The display words for one raw contact kind. */
export function kindLabel(kind) {
  const raw = String(kind ?? '').trim().toLowerCase()
  return KIND_LABELS[raw] ?? KIND_LABELS.other
}

/** One job in words: role at company, just role or company, or null when neither is known. */
export function jobLabel(job) {
  if (typeof job === 'string') return clean(job) || null
  if (!job || typeof job !== 'object') return null
  const role = clean(job.role ?? job.title)
  const company = clean(job.company ?? job.employer)
  if (role && company) return `${role} at ${company}`
  return role || company || null
}

/** A due date in words and whether it is overdue, for example { label: 'Due 9 Dec', overdue: false }. */
export function formatDue(due, today) {
  const date = validDate(due)
  if (!date) return { label: '', overdue: false }
  const [, month, day] = date.split('-').map(Number)
  const words = `${day} ${MONTHS[month - 1]}`
  const base = validDate(today)
  const overdue = Boolean(base && date < base)
  return { label: overdue ? `Overdue: ${words}` : `Due ${words}`, overdue }
}

function roleList(roles) {
  if (!roles) return []
  if (Array.isArray(roles)) return roles
  if (typeof roles !== 'object') return []
  if (Array.isArray(roles.roles)) return roles.roles
  if (roles.roles && typeof roles.roles === 'object') return Object.values(roles.roles)
  if (roles.app_id) return [roles]
  return Object.values(roles).filter((row) => row && typeof row === 'object')
}

function roleMapOf(roles) {
  const map = new Map()
  for (const row of roleList(roles)) {
    const id = clean(row.app_id ?? row.id)
    if (!id) continue
    map.set(id, { app_id: id, company: cleanOrNull(row.company), role: cleanOrNull(row.role) })
  }
  return map
}

function contactList(people) {
  if (!people) return []
  if (Array.isArray(people)) return people
  if (typeof people !== 'object') return []
  if (Array.isArray(people.contacts)) return people.contacts
  if (Array.isArray(people.people)) return people.people
  if (Array.isArray(people.items)) return people.items
  return []
}

function eventList(events) {
  if (!events) return []
  if (Array.isArray(events)) return events
  if (typeof events === 'object') {
    if (Array.isArray(events.events)) return events.events
    if (Array.isArray(events.items)) return events.items
  }
  return []
}

function agencyList(agencies) {
  if (!agencies) return []
  if (Array.isArray(agencies)) return agencies
  if (typeof agencies === 'object') {
    if (Array.isArray(agencies.branches)) return agencies.branches
    if (Array.isArray(agencies.agencies)) return agencies.agencies
  }
  return []
}

function jobRefOf(appId, role) {
  return {
    app_id: appId,
    company: role?.company ?? null,
    role: role?.role ?? null,
  }
}

function shapePerson(contact, rolesById, today) {
  const id = clean(contact?.id)
  if (!id) return null
  const rawName = cleanOrNull(contact.name)
  const role = clean(contact.role)
  const company = clean(contact.company)
  const rawKind = clean(contact.kind).toLowerCase() || 'other'
  const rawStage = clean(contact.stage).toLowerCase()
  const stage = stageOf(rawStage)
  const found = contact.found && typeof contact.found === 'object' ? contact.found : {}
  const foundVia = clean(found.via).toLowerCase()
  const foundViaLabel = FOUND_VIA_LABELS[foundVia] ?? (foundVia ? titleWords(foundVia) : '')
  const nextRaw = contact.next && typeof contact.next === 'object' ? contact.next : null
  const nextAction = nextRaw ? clean(nextRaw.action) : ''
  const nextDue = nextRaw ? validDate(nextRaw.due) : null
  const next = nextRaw && (nextAction || nextDue) ? { action: nextAction, due: nextDue } : null
  const appIds = unique(asList(contact.apps).map(clean).filter(Boolean))
  const jobs = appIds.map((appId) => jobRefOf(appId, rolesById.get(appId) ?? null))
  const rawHistory = asList(contact.history).map((entry, index) => ({
    index,
    rawStage: clean(entry?.stage).toLowerCase(),
    at: clean(entry?.at),
  }))
  rawHistory.sort((a, b) => (a.at || '').localeCompare(b.at || '') || a.index - b.index)
  const history = rawHistory.map((entry) => {
    const mapped = stageOf(entry.rawStage)
    return { stageKey: mapped.stageKey, stageLabel: mapped.stageLabel, at: entry.at }
  })
  const messages = rawHistory.filter((entry) => entry.rawStage === 'messaged').length
  const rawWithout = Number(contact.messages_without_reply ?? contact.messagesWithoutReply)
  const messagesWithoutReply = Number.isFinite(rawWithout) ? Math.max(0, Math.trunc(rawWithout)) : 0
  const due = nextDue
  const research = asList(contact.research).map((r) => ({
    on: validDate(r?.on) || cleanOrNull(r?.on),
    url: safeUrl(r?.url),
    what: clean(r?.what),
  })).filter((r) => r.what)
  return {
    id,
    name: rawName,
    displayName: rawName || role || 'Unnamed contact',
    role,
    company,
    kind: rawKind,
    kindLabel: kindLabel(rawKind),
    kindGroup: kindGroup(rawKind),
    stageKey: stage.stageKey,
    stageLabel: stage.stageLabel,
    wayStep: stage.wayStep,
    connected: contact.connected === true,
    why: clean(found.reason),
    foundVia,
    foundViaLabel,
    foundOn: validDate(found.on) || cleanOrNull(found.on),
    next,
    due,
    overdue: Boolean(due && today && due < today),
    history,
    messages,
    messagesWithoutReply,
    jobs,
    appIds,
    research,
    reach: workRoute(contact.reach),
  }
}

function shapeAgency(branch, rolesById) {
  const id = clean(branch?.id)
  const agency = clean(branch?.agency)
  const branchName = clean(branch?.branch)
  if (!id && !agency && !branchName) return null
  const statusRaw = clean(branch?.registration?.status).toLowerCase()
  const status = Object.hasOwn(REG_LABELS, statusRaw) ? statusRaw : 'none'
  const reg = branch?.registration && typeof branch.registration === 'object' ? branch.registration : {}
  const documents = textList(reg.documents_asked ?? reg.documents)
  const calls = asList(branch?.calls).map((call) => {
    if (!call || typeof call !== 'object') return null
    const date = validDate(call.date) || cleanOrNull(call.date)
    return { date, said: clean(call.said), nextStep: clean(call.next_step ?? call.nextStep) || null }
  }).filter(Boolean)
  let lastCall = null
  for (const call of calls) if (call.date && (!lastCall || call.date >= lastCall)) lastCall = call.date
  const seen = new Set()
  const putForward = []
  for (const appId of asList(branch?.put_forward ?? branch?.putForward).map(clean).filter(Boolean)) {
    if (seen.has(appId)) continue
    seen.add(appId)
    putForward.push(jobRefOf(appId, rolesById.get(appId) ?? null))
  }
  const companies = unique(putForward.map((job) => job.company).filter(Boolean))
  return {
    id: id || slugKey(`${agency} ${branchName}`),
    agency,
    branch: branchName,
    label: clean(`${agency} ${branchName}`) || agency || branchName,
    desks: textList(branch?.desks),
    checkedOn: validDate(branch?.checked_on ?? branch?.checked_at ?? branch?.checkedOn) || cleanOrNull(branch?.checked_on ?? branch?.checked_at ?? branch?.checkedOn),
    checkedUrl: safeUrl(branch?.checked_url ?? branch?.checkedUrl),
    registration: {
      status,
      statusLabel: REG_LABELS[status],
      step: cleanOrNull(reg.step),
      documents,
    },
    calls,
    lastCall,
    putForward,
    companies,
  }
}

function shapeWay(raw, rolesById, day) {
  if (!raw || typeof raw !== 'object') return null
  const appId = clean(raw.app_id)
  if (!appId) return null
  const role = rolesById.get(appId) ?? null
  const company = clean(raw.company ?? role?.company) || null
  const title = clean(raw.role ?? raw.title ?? role?.role) || null
  const trackRaw = raw.track && typeof raw.track === 'object' ? raw.track : null
  const track = trackRaw && clean(trackRaw.id) ? {
    id: clean(trackRaw.id),
    name: clean(trackRaw.name) || clean(trackRaw.id),
    agent: clean(trackRaw.agent) || `hax-track-${clean(trackRaw.id)}`,
  } : null
  const planRaw = raw.plan && typeof raw.plan === 'object' ? raw.plan : null
  const nextRaw = (planRaw?.next && typeof planRaw.next === 'object' ? planRaw.next : raw.next && typeof raw.next === 'object' ? raw.next : null)
  const nextAction = nextRaw ? clean(nextRaw.action) : ''
  const nextDue = nextRaw ? validDate(nextRaw.due) : null
  const next = nextAction || nextDue ? { action: nextAction, due: nextDue, actor: clean(nextRaw?.actor) || (nextRaw?.owner === true ? 'owner' : 'agent'), owner: nextRaw?.owner === true } : null
  const binnedRaw = raw.binned && typeof raw.binned === 'object' ? raw.binned : null
  const state = ['binned', 'closed'].includes(clean(raw.state)) ? clean(raw.state) : 'open'
  const channel = clean(planRaw?.channel)
  const plan = planRaw ? {
    firstContact: cleanOrNull(planRaw.first_contact ?? planRaw.first),
    channel,
    channelLabel: CHANNEL_LABELS[channel] ?? (channel ? titleWords(channel) : ''),
    opener: clean(planRaw.opener),
    openerReason: clean(planRaw.opener_reason ?? planRaw.why ?? planRaw.reason),
    why: clean(planRaw.why),
    next,
    decidedOn: validDate(planRaw.decided_on) || cleanOrNull(planRaw.decided_on),
    decidedBy: cleanOrNull(planRaw.decided_by),
  } : null
  const due = next?.due ?? (validDate(raw.due) || null)
  const openedOn = validDate(raw.opened_on) || cleanOrNull(raw.opened_on)
  const history = asList(raw.history).map((h) => ({
    on: validDate(h?.on) || cleanOrNull(h?.on),
    at: clean(h?.at),
    by: clean(h?.by),
    what: clean(h?.what),
    reason: clean(h?.reason),
  })).filter((h) => h.what)
  const personIds = unique(asList(raw.people).map(clean).filter(Boolean))
  return {
    app_id: appId,
    company,
    title,
    track,
    agent: clean(raw.agent) || track?.agent || 'hax',
    openedOn,
    state,
    binned: binnedRaw ? { on: validDate(binnedRaw.on) || cleanOrNull(binnedRaw.on), reason: clean(binnedRaw.reason), by: clean(binnedRaw.by) } : null,
    plan,
    next,
    due,
    overdue: Boolean(due && day && due < day && state === 'open'),
    personIds,
    history,
  }
}

function matchCompanyIds(fields, companies) {
  const text = ` ${normKey(fields.join(' '))} `
  const ids = []
  for (const company of companies) {
    const key = normKey(company.name)
    if (key.length < 3 || key === 'ai' || key === 'the' || key === 'and') continue
    if (text.includes(` ${key} `)) ids.push(company.id)
  }
  return unique(ids)
}

const GENERIC_COMPANY = new Set(['unknown company'])

function companyKeyOf(name) {
  const key = normKey(name)
  return key && !GENERIC_COMPANY.has(key) ? key : 'unknown company'
}

function companyIdOf(name) {
  const key = companyKeyOf(name)
  return key === 'unknown company' ? 'unknown-company' : slugKey(name)
}

function eventMentionsPerson(event, person) {
  // A speaker named on the event is someone the person could meet there, however Hax found them.
  const fullName = person.name ? normKey(person.name) : ''
  if (fullName.includes(' ') && (event.speakers || []).some((s) => ` ${normKey(s)} `.includes(` ${fullName} `))) return true
  if (person.foundVia !== 'event' || !person.why) return false
  const reasonRaw = person.why.toLowerCase()
  const reasonNorm = ` ${normKey(person.why)} `
  const nameNorm = normKey(event.name)
  if (nameNorm.length >= 3 && reasonNorm.includes(` ${nameNorm} `)) return true
  const folderSlug = event.folder ? String(event.folder).split('/').filter(Boolean).pop() : ''
  for (const candidate of [event.slug, folderSlug]) {
    if (!candidate) continue
    const raw = String(candidate).toLowerCase()
    if (raw.length >= 3 && reasonRaw.includes(raw)) return true
    const norm = normKey(candidate)
    if (norm.length >= 3 && reasonNorm.includes(` ${norm} `)) return true
  }
  return false
}

/**
 * Shape the raw reads into everything the Network designs need. All dates are YYYY-MM-DD, all strings are scrubbed
 * and one line, and no mark, judgement or profile link is ever copied.
 */
export function shapeNetwork({ people, roles, agencies, events, wayins, today } = {}) {
  const day = validDate(today) || todayInLondon()
  const rolesById = roleMapOf(roles)

  const persons = contactList(people).map((contact) => shapePerson(contact, rolesById, day)).filter(Boolean)
  persons.sort((a, b) => a.displayName.localeCompare(b.displayName, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
  const peopleById = Object.fromEntries(persons.map((person) => [person.id, person]))

  const shapedAgencies = agencyList(agencies).map((branch) => shapeAgency(branch, rolesById)).filter(Boolean)
  const rawWays = Array.isArray(wayins?.ways) ? wayins.ways : Array.isArray(wayins) ? wayins : []
  const ways = rawWays.map((raw) => shapeWay(raw, rolesById, day)).filter(Boolean)
  const waysById = Object.fromEntries(ways.map((way) => [way.app_id, way]))

  // Gather the company names and the jobs its people touch before events and jobs are linked.
  const companyRows = new Map()
  for (const person of persons) {
    const key = companyKeyOf(person.company)
    if (!companyRows.has(key)) {
      companyRows.set(key, {
        id: companyIdOf(person.company),
        name: person.company || 'Unknown company',
        people: [],
        jobs: [],
        events: [],
        agencies: [],
      })
    }
    companyRows.get(key).people.push(person)
  }
  for (const company of companyRows.values()) {
    const refs = new Map()
    for (const person of company.people) {
      for (const job of person.jobs) if (!refs.has(job.app_id)) refs.set(job.app_id, job)
    }
    company.jobs = [...refs.values()].sort((a, b) => a.app_id.localeCompare(b.app_id))
  }
  const provisionalCompanies = [...companyRows.values()]

  // Events: sort by date, link companies from their own text, then find the people found through each event.
  const shapedEvents = eventList(events).map((raw, index) => {
    if (!raw || typeof raw !== 'object') return null
    const name = clean(raw.name)
    const dateText = clean(raw.date_text ?? raw.dateText)
    const date = validDate(raw.date)
    const time = clean(raw.time)
    const slug = clean(raw.slug)
    const folder = cleanOrNull(raw.folder)
    const id = clean(raw.id) || (date && slug ? `${date}-${slug}` : (slug || date || `event-${index + 1}`))
    const speakers = textList(raw.speakers)
    const speakersNote = clean(raw.speakers_note ?? raw.speakersNote)
    const sponsors = textList(raw.sponsors)
    const shaped = {
      id,
      date,
      dateText,
      time,
      when: [dateText || date, time].filter(Boolean).join(', '),
      name,
      venue: clean(raw.venue),
      link: safeUrl(raw.link),
      listing: safeUrl(raw.listing),
      speakers,
      speakersNote,
      sponsors,
      hiring: cleanOrNull(raw.hiring),
      hires: raw.hires === true ? true : raw.hires === false ? false : null,
      why: clean(raw.why),
      details: clean(raw.details),
      cost: cleanOrNull(raw.cost),
      foundVia: cleanOrNull(raw.found_via ?? raw.foundVia),
      foundOn: validDate(raw.found_on ?? raw.foundOn) || cleanOrNull(raw.found_on ?? raw.foundOn),
      slug,
      folder,
      files: asList(raw.files).map((file) => ({ name: clean(file?.name), title: clean(file?.title) })).filter((file) => file.name || file.title),
      past: Boolean(date && day && date < day),
      companyIds: [],
      people: [],
    }
    shaped.companyIds = matchCompanyIds([shaped.name, shaped.venue, shaped.details, shaped.speakers.join(' '), shaped.speakersNote, shaped.why], provisionalCompanies)
    return shaped
  }).filter(Boolean)
  shapedEvents.sort((a, b) => (a.date || '9999-99-99').localeCompare(b.date || '9999-99-99') || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  for (const event of shapedEvents) {
    event.past = Boolean(event.date && day && event.date < day)
    event.upcoming = !event.past
    event.people = persons.filter((person) => eventMentionsPerson(event, person))
  }
  const eventsById = Object.fromEntries(shapedEvents.map((event) => [event.id, event]))
  const eventsUpcoming = shapedEvents.filter((event) => event.upcoming)
  const eventsPast = shapedEvents.filter((event) => event.past)

  // Jobs: union of contacts' apps and agency put_forward, joined against the roles read.
  const jobIds = []
  const addJobId = (id) => { const appId = clean(id); if (appId && !jobIds.includes(appId)) jobIds.push(appId) }
  for (const person of persons) for (const appId of person.appIds) addJobId(appId)
  for (const agency of shapedAgencies) for (const ref of agency.putForward) addJobId(ref.app_id)

  const companyIdsByKey = new Map(provisionalCompanies.map((company) => [companyKeyOf(company.name), company.id]))
  const agencyMatchesCompany = (agency, companyName) => {
    const key = companyKeyOf(companyName)
    if (key === 'unknown company') return false
    if (normKey(agency.agency) === key) return true
    return agency.companies.some((name) => companyKeyOf(name) === key)
  }

  const jobs = jobIds.map((appId) => {
    const role = rolesById.get(appId) ?? null
    const company = role?.company ?? null
    const roleName = role?.role ?? null
    const serving = persons.filter((person) => person.appIds.includes(appId))
    const active = serving.filter((person) => person.stageKey !== 'closed')
    const closedPeople = serving.filter((person) => person.stageKey === 'closed')
    const activeIds = new Set(active.map((person) => person.id))
    const key = company ? companyKeyOf(company) : null
    const otherPeople = persons.filter((person) => !activeIds.has(person.id) && (
      serving.some((linked) => linked.id === person.id) || (key && key !== 'unknown company' && companyKeyOf(person.company) === key)
    ))
    const withDue = active.filter((person) => person.due).sort((a, b) => a.due.localeCompare(b.due) || a.id.localeCompare(b.id))
    const focus = withDue[0] ?? null
    const stage = focus ? { stageKey: focus.stageKey, stageLabel: focus.stageLabel } : { stageKey: 'reach', stageLabel: 'To reach' }
    const jobAgencies = shapedAgencies.filter((agency) => agency.putForward.some((ref) => ref.app_id === appId) || (company && agencyMatchesCompany(agency, company)))
    const companyId = company ? (companyIdsByKey.get(companyKeyOf(company)) ?? companyIdOf(company)) : null
    const jobEvents = companyId ? shapedEvents.filter((event) => event.companyIds.includes(companyId)) : []
    return {
      app_id: appId,
      company,
      role: roleName,
      people: active,
      closedPeople,
      otherPeople,
      agencies: jobAgencies,
      events: jobEvents,
      stageKey: stage.stageKey,
      stageLabel: stage.stageLabel,
      nextDue: focus ? focus.due : null,
      focusPersonId: focus ? focus.id : null,
    }
  })
  jobs.sort((a, b) => {
    const ad = a.nextDue || '9999-99-99'
    const bd = b.nextDue || '9999-99-99'
    return ad.localeCompare(bd) || String(a.app_id).localeCompare(String(b.app_id))
  })
  const jobsById = Object.fromEntries(jobs.map((job) => [job.app_id, job]))

  // Final companies with events and agencies linked.
  const companies = [...companyRows.values()].map((company) => {
    company.events = shapedEvents.filter((event) => event.companyIds.includes(company.id))
    company.agencies = shapedAgencies.filter((agency) => agencyMatchesCompany(agency, company.name))
    return company
  }).sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) || a.id.localeCompare(b.id))
  const companiesById = Object.fromEntries(companies.map((company) => [company.id, company]))

  const summary = {
    toReachToday: persons.filter((person) => person.stageKey === 'reach' && person.due && person.due <= day).length,
    waitingOnReply: persons.filter((person) => person.stageKey === 'asked' || person.stageKey === 'messaged').length,
    talking: persons.filter((person) => person.stageKey === 'talking').length,
    eventsThisWeek: eventsUpcoming.filter((event) => event.date && event.date >= day && event.date <= addDays(day, 6)).length,
  }

  return {
    today: day,
    people: persons,
    peopleById,
    companies,
    companiesById,
    jobs,
    jobsById,
    ways,
    waysById,
    agencies: shapedAgencies,
    events: shapedEvents,
    eventsUpcoming,
    eventsPast,
    eventsById,
    summary,
  }
}
