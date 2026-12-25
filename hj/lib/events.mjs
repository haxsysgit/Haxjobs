// Upcoming events. `campaign/events/upcoming.md` has one bullet per event; each event may also have a folder
// `campaign/events/<slug>/` with research files. A missing file or folder is an empty answer rather than an error.
// Plan 048 slice 8: addEvent writes one bullet, so finding events is something a strategy can use.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { withLock } from './lock.mjs'

export const EVENTS_FILE = 'campaign/events/upcoming.md'

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 }
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const unique = (list) => [...new Set(list.map(clean).filter(Boolean))]
const upperFirst = (value) => { const s = clean(value); return s ? s[0].toUpperCase() + s.slice(1) : '' }

const slugify = (value) => String(value ?? '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, ' and ')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')

/** Split the markdown into bullet bodies; headings and paragraphs outside a bullet are ignored. */
function bulletTexts(text) {
  const out = []
  let current = null
  const flush = () => { if (current) { out.push(clean(current)); current = null } }
  for (const raw of String(text ?? '').split(/\r?\n/)) {
    const line = raw.replace(/\r$/, '')
    const trimmed = line.trim()
    if (!trimmed) { flush(); continue }
    if (/^\s*#{1,6}\s+/.test(line)) { flush(); continue }
    const item = line.match(/^\s*[-*]\s+(.*)$/)
    if (item) { flush(); current = item[1].trim(); continue }
    if (current) current = `${current} ${trimmed}`
  }
  flush()
  return out
}

function parseDate(dateText) {
  const iso = clean(dateText).match(/(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`
  const m = clean(dateText).match(/(\d{1,2})\s+([A-Za-z]{3,9})\.?\s+(\d{4})/)
  if (!m) return null
  const month = MONTHS[m[2].slice(0, 3).toLowerCase()]
  const day = Number(m[1])
  if (!month || day < 1 || day > 31) return null
  return `${m[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

const sentencesOf = (text) => clean(text).split(/(?<=[.!?])\s+(?=[A-Z(])/).map(clean).filter(Boolean)
const cleanUrl = (url) => clean(url).replace(/[.,;:]+$/, '')
const firstUrl = (text) => {
  const m = clean(text).match(/https?:\/\/[^\s)]+/)
  return m ? cleanUrl(m[0]) : null
}
const listingUrl = (text) => {
  const m = clean(text).match(/\blisting\s*:?\s*(https?:\/\/[^\s)]+)/i)
  return m ? cleanUrl(m[1]) : null
}

function namesFromList(text) {
  return unique(clean(text)
    .replace(/^speakers?\s*[:\-]\s*/i, '')
    .split(/\s*,\s*|\s+and\s+/i)
    .map((part) => clean(part).replace(/\s*\([^)]*\)\s*/g, ' ').trim())
    .filter((part) => part && !/^(no|none|not)\b/i.test(part)))
}

function parseSpeakers(text) {
  if (/\bno (?:speakers?(?:\s+or\s+sponsors?)?|sponsors?(?:\s+or\s+speakers?)?)\b|\bspeakers?\s+(?:are\s+)?(?:not|aren't)\s+(?:yet\s+)?(?:named|announced|known)\b/i.test(text)) return []
  const explicit = text.match(/\bspeakers?\s*[:\-]\s*([^.;]+)/i)
  if (explicit) return namesFromList(explicit[1])
  const talks = text.match(/\btalks from\s+([^.;]+)/i)
  if (talks) {
    const names = []
    const re = /([A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2})\s*\(/g
    let m
    while ((m = re.exec(talks[1]))) names.push(m[1])
    if (names.length) return unique(names)
  }
  return []
}

function parseSponsors(text) {
  if (/\bno (?:speakers?(?:\s+or\s+sponsors?)?|sponsors?(?:\s+or\s+speakers?)?)\b|\bsponsors?\s+(?:are\s+)?(?:not|aren't)\s+(?:yet\s+)?(?:named|announced|known)\b/i.test(text)) return []
  const out = []
  const explicit = text.match(/\bsponsors?\s*[:\-]\s*([^.;]+)/i)
  if (explicit) out.push(...namesFromList(explicit[1]))
  const sponsored = text.match(/\bsponsored by\s+([^.;]+)/i)
  if (sponsored) out.push(...namesFromList(sponsored[1]))
  const run = text.match(/\bRun by\s+([^.;]+)/i)
  if (run) {
    const withPart = run[1].match(/\bwith\s+(.+)$/i)
    if (withPart) out.push(...namesFromList(withPart[1]))
  }
  return unique(out)
}

function parseHiring(text) {
  if (/\bno hiring stated\b/i.test(text)) return { hiring: 'No hiring stated', hires: false }
  const segments = clean(text).split(/(?<=[.!?])\s+|;\s*/).map(clean).filter(Boolean)
  for (const segment of segments) {
    const withoutRole = segment.replace(/\bhiring\s+(?:managers?|leads?)\b/gi, '')
    if (!/\bhires?\b|\bhiring\b/i.test(withoutRole)) continue
    const negative = /\b(?:no|not|without|none)\b[^.]{0,40}\bhir(?:e|es|ing)\b/i.test(segment) || /\bhiring\s+not\s+(?:stated|known|clear)\b/i.test(segment)
    return { hiring: upperFirst(segment), hires: negative ? false : true }
  }
  return { hiring: null, hires: null }
}

function parseWhy(text) {
  for (const sentence of sentencesOf(text)) {
    if (!/^Worth it\b/i.test(sentence)) continue
    const after = sentence.match(/^Worth it\b[^:]*:\s*(.+)$/i)
    if (after) return clean(after[1])
    return clean(sentence.replace(/^Worth it\b[\s:,-]*/i, ''))
  }
  return ''
}

/** The sentences that state facts, leaving out the owner's "Worth it" judgement. */
const factSentences = (text) => sentencesOf(text).filter((sentence) => !/^Worth it\b/i.test(sentence))

/** Who speaks in words when the event names no speakers, for example "engineering leads from Acme". */
function parseSpeakersNote(text) {
  for (const sentence of factSentences(text)) {
    if (/\bno (?:speakers?|talks?)\b|\bspeakers?\s+(?:are\s+)?(?:not|aren't)\s+(?:yet\s+)?(?:named|announced|known)\b/i.test(sentence)) continue
    const match = sentence.match(/^([^.;]{3,140}?\b(?:leads?|speakers?|founders?|engineers?|researchers?|managers?|directors?|heads?|practitioners?|developers?|builders?|experts?)\b[^.;]{0,80}?\bfrom\s+[^.;]{2,100}?)(?=\s+(?:on|about)\b|[.;]|$)/i)
    if (match) return clean(match[1])
  }
  return null
}

function parseCost(text) {
  const freeWord = 'Free(?:\\s+(?:entry|registration|admission|tickets?))?'
  for (const sentence of factSentences(text)) {
    // Only a cost statement counts, never "worth it only if tickets are free or cheap".
    const start = sentence.match(new RegExp(`^(?:(?:cost|price|entry|admission|tickets?|registration)\\s*:?\\s*)?(${freeWord})\\b(?=\\s*(?:[,.;]|$))`, 'i'))
    if (start) return upperFirst(start[1])
    const after = sentence.match(new RegExp(`(?:^|[,;]\\s*)(?:tickets?|entry|admission|cost|price|registration)\\s*:?\\s*(${freeWord})\\b(?=\\s*(?:[,.;]|$))`, 'i'))
    if (after) return upperFirst(after[1])
  }
  for (const sentence of factSentences(text)) {
    if (/\b(?:prize|prizes|pool|cash|award|challenge|competition|grant|funding)\b/i.test(sentence)) continue
    const amount = sentence.match(/(?:£|\$|€)\s?\d+(?:,\d{3})*(?:\.\d+)?/)
    if (!amount) continue
    const priceContext = /\b(?:tickets?|entry|admission|cost|price|fee|booking|on the door)\b/i.test(sentence)
    if (priceContext) return clean(amount[0])
  }
  return null
}

function parseFound(text) {
  const note = clean(text).match(/\(Found by\s+([^()]+?)\)/i)
  if (!note) return { foundVia: null, foundOn: null, without: clean(text) }
  const inner = clean(note[1]).replace(/\.$/, '')
  const dated = inner.match(/^(.*?)(?:,\s*|\s+on\s+)(\d{4}-\d{2}-\d{2})$/)
  const foundVia = clean(dated ? dated[1] : inner) || null
  const foundOn = dated ? dated[2] : null
  return { foundVia, foundOn, without: clean(text.replace(note[0], ' ')) }
}

function stripLeadingLinks(text) {
  let rest = clean(text)
  for (let i = 0; i < 8; i += 1) {
    const before = rest
    rest = rest.replace(/^\(\s*listing\s*:?\s*https?:\/\/[^\s)]+\s*\)[.,;:]?\s*/i, '')
    rest = rest.replace(/^listing\s*:?\s*https?:\/\/[^\s)]+[.,;:]?\s*/i, '')
    rest = rest.replace(/^https?:\/\/[^\s)]+[.,;:]?\s*/i, '')
    rest = rest.replace(/^\([^()]*\)[.,;:]?\s*/, '')
    rest = rest.replace(/^[()\s.,;:]+/, '')
    if (rest === before) break
  }
  return clean(rest)
}

function parseBullet(text) {
  let body = clean(text)
  const found = parseFound(body)
  body = found.without

  let dateText = null
  let time = null
  let rest = body
  const head = body.match(/^((?:[A-Za-z]{3,9}\.?\s+)?\d{1,2}\s+[A-Za-z]{3,9}\.?\s+\d{4}|\d{4}-\d{2}-\d{2})(?:\s*,\s*(.*?))?\.(?:\s+|$)/)
  if (head) {
    dateText = clean(head[1])
    time = clean(head[2]) || null
    rest = clean(body.slice(head[0].length))
  }

  let name = ''
  let venue = null
  const nameSentence = rest.match(/^(.*?)\.(?:\s+|$)/)
  if (nameSentence) {
    const portion = clean(nameSentence[1])
    const commaMatch = portion.match(/,(?!\d)/)
    const comma = commaMatch ? commaMatch.index : -1
    name = clean(comma >= 0 ? portion.slice(0, comma) : portion)
    venue = clean(comma >= 0 ? portion.slice(comma + 1) : '') || null
    rest = clean(rest.slice(nameSentence[0].length))
  } else {
    const commaMatch = rest.match(/,(?!\d)/)
    const comma = commaMatch ? commaMatch.index : -1
    name = clean(comma >= 0 ? rest.slice(0, comma) : rest)
    venue = clean(comma >= 0 ? rest.slice(comma + 1) : '') || null
    rest = ''
  }

  const link = firstUrl(rest)
  const listing = listingUrl(rest)
  const details = stripLeadingLinks(rest)
  const speakers = parseSpeakers(details)
  const speakersNote = speakers.length ? null : parseSpeakersNote(details)
  const sponsors = parseSponsors(details)
  const { hiring, hires } = parseHiring(details)
  const why = parseWhy(details)
  const cost = parseCost(details)
  const date = parseDate(dateText)
  const slug = slugify(name)

  return {
    id: null,
    date,
    date_text: dateText,
    time,
    name: name || null,
    venue,
    link,
    listing,
    speakers,
    speakers_note: speakersNote,
    sponsors,
    hiring,
    hires,
    why,
    details,
    cost,
    found_via: found.foundVia,
    found_on: found.foundOn,
    slug,
    folder: null,
    files: [],
  }
}

/** Pick the folder whose slug is the event name slug or a prefix of it (and the reverse); longest match wins. */
function matchFolder(slug, folderNames) {
  const want = clean(slug)
  if (!want) return null
  let best = null
  for (const folder of folderNames) {
    const key = String(folder).toLowerCase()
    if (!key || key.length < 4) continue
    const hit = key === want || (want.startsWith(`${key}-`) && key.length >= 8) || (key.startsWith(`${want}-`) && want.length >= 8)
    if (hit && (!best || key.length > best.toLowerCase().length)) best = folder
  }
  return best
}

function filesInFolder(root, folder) {
  const dir = join(root, 'campaign', 'events', folder)
  let entries = []
  try { entries = readdirSync(dir, { withFileTypes: true }) } catch { return [] }
  const files = []
  for (const entry of entries) {
    if (!entry?.isFile?.() && entry?.isFile !== undefined) continue
    const name = entry.name
    if (!name || name.startsWith('.')) continue
    let title = name.replace(/\.[^.]+$/, '')
    try {
      const text = readFileSync(join(dir, name), 'utf8')
      const heading = text.match(/^#{1,6}\s+(.+?)\s*#*\s*$/m)
      if (heading) title = clean(heading[1].replace(/[*_`~]/g, ''))
    } catch { /* an unreadable file still keeps its name */ }
    files.push({ name, title })
  }
  return files.sort((a, b) => a.name.localeCompare(b.name))
}

const dayWords = (date) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).formatToParts(new Date(`${date}T12:00:00Z`)).map((x) => [x.type, x.value]))
  return `${p.weekday} ${p.day} ${p.month.slice(0, 3)} ${p.year}`
}

/** Keep one event Hax found. The same link, or the same name on the same day, is kept once. Books and sends nothing. */
export function addEvent(root, { name, date, time = null, venue = null, url, details = null, cost = null, why } = {}, { now = new Date(), dryRun = false } = {}) {
  const need = (value, what) => clean(value) || (() => { throw new Error(`event: ${what}`) })()
  const day = need(date, 'the date is needed as YYYY-MM-DD')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || new Date(day).toISOString().slice(0, 10) !== day) throw new Error('event: the date must be a real day as YYYY-MM-DD')
  if (!/^https?:\/\/[^\s()]+$/i.test(clean(url))) throw new Error('event: it needs the web address it was found at')
  // The name ends at the first comma or full stop when it is read back, so neither may sit inside it.
  const title = need(name, 'it needs a name').replace(/\s*[,.]\s*/g, ' ').trim()
  const end = (text) => (clean(text) ? ` ${clean(text).replace(/[.\s]+$/, '')}.` : '')
  const line = `- ${dayWords(day)}${clean(time) ? `, ${clean(time)}` : ''}. ${title}${clean(venue) ? `, ${clean(venue).replace(/\./g, '')}` : ''}. ${clean(url)}.${end(details)}${end(cost)} Worth it: ${need(why, 'say why it is worth this person\'s time').replace(/[.\s]+$/, '')}. (Found by Hax, ${now.toISOString().slice(0, 10)}.)`
  const file = join(root, ...EVENTS_FILE.split('/'))
  const known = () => readEvents(root).events.find((e) => e.link === cleanUrl(url) || (e.date === day && slugify(e.name) === slugify(title))) ?? null
  const kept = (added) => ({ added, name: title, date: day, file: EVENTS_FILE, line })
  if (dryRun) return kept(!known())
  mkdirSync(dirname(file), { recursive: true })
  return withLock(file, () => {
    if (known()) return kept(false)
    const before = existsSync(file) ? readFileSync(file, 'utf8').replace(/\s*$/, '\n') : '# Upcoming events\n\n'
    writeFileSync(file, `${before}${line}\n`)
    return kept(true)
  })
}

/** Read every upcoming event from `campaign/events/upcoming.md`, with folder matches and file headings. */
export function readEvents(root, { file = join(root, 'campaign', 'events', 'upcoming.md'), folderNames = null } = {}) {
  if (!existsSync(file)) return { file: EVENTS_FILE, exists: false, events: [] }
  let text = ''
  try { text = readFileSync(file, 'utf8') } catch { return { file: EVENTS_FILE, exists: false, events: [] } }
  let folders = folderNames
  if (!Array.isArray(folders)) {
    folders = []
    try {
      folders = readdirSync(join(root, 'campaign', 'events'), { withFileTypes: true })
        .filter((entry) => entry?.isDirectory?.())
        .map((entry) => entry.name)
    } catch { folders = [] }
  }
  const events = bulletTexts(text).map(parseBullet).filter((event) => event.name || event.details || event.date)
  for (const event of events) {
    const folder = matchFolder(event.slug, folders)
    event.folder = folder ? `campaign/events/${folder}` : null
    event.files = folder ? filesInFolder(root, folder) : []
    event.id = event.date && event.slug ? `${event.date}-${event.slug}` : (event.slug || event.date || null)
  }
  events.sort((a, b) => {
    const ad = a.date || '9999-99-99'
    const bd = b.date || '9999-99-99'
    return ad.localeCompare(bd) || String(a.slug ?? '').localeCompare(String(b.slug ?? ''))
  })
  return { file: EVENTS_FILE, exists: true, events }
}

/** A readable text form of the events read. */
export function asEventsText(result) {
  const out = result && typeof result === 'object' ? result : { exists: false, events: [] }
  if (!out.exists) return `No events file at ${out.file ?? EVENTS_FILE}.`
  if (!Array.isArray(out.events) || out.events.length === 0) return `No events in ${out.file ?? EVENTS_FILE}.`
  return out.events.map((event) => {
    const when = [event.date_text || event.date, event.time].filter(Boolean).join(', ')
    const head = `${when || 'No date'}  ${event.name ?? 'Unnamed event'}${event.venue ? `, ${event.venue}` : ''}`
    const lines = [head]
    if (event.link) lines.push(`  link: ${event.link}${event.listing ? ` (listing ${event.listing})` : ''}`)
    if (event.speakers?.length) lines.push(`  speakers: ${event.speakers.join(', ')}`)
    else if (event.speakers_note) lines.push(`  speakers: ${event.speakers_note}`)
    if (event.sponsors?.length) lines.push(`  sponsors: ${event.sponsors.join(', ')}`)
    if (event.hiring) lines.push(`  hiring: ${event.hiring}`)
    if (event.cost) lines.push(`  cost: ${event.cost}`)
    if (event.why) lines.push(`  why: ${event.why}`)
    if (event.found_via || event.found_on) lines.push(`  found: ${[event.found_via, event.found_on].filter(Boolean).join(', ')}`)
    if (event.files?.length) lines.push(`  files: ${event.files.map((f) => f.title || f.name).join(', ')}`)
    return lines.join('\n')
  }).join('\n\n')
}

export { parseBullet as parseEventBullet }
