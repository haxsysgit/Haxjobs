// Plan 015 slice 4: facts, the agent's reading of the advert, checked by code.
//
// The agent reads the posting into quoted fields; code refuses a quote that is not in the posting (or the source it names),
// parses every number from its quote, reads a second lexicon over each duty in hj/data/assess/work-types.json, finds operator
// work the duty list left out, and counts the same title on the board. Nothing here guesses a missing fact: a missing quote
// is null, and the score treats it as unknown.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { CODE_ROOT } from '../code.mjs'
import { paths } from '../root.mjs'
import { amount } from '../profile.mjs'
import { yearsAsked } from '../seniority.mjs'
import { listPostings, postingBoard } from '../posting.mjs'
import { postingUrl } from '../source.mjs'
import { writeRecord } from './records.mjs'

const DATA = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'data', 'assess', 'work-types.json'), 'utf8'))
const NO_BAR = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'data', 'assess', 'no-bar.json'), 'utf8'))
export const DUTY_TYPES = Object.keys(DATA.types)
export const GROUPS = DATA.groups
/** Plain words for the allowed duty types, shown with the facts tool so `operate` is not used for ordinary work. */
export const DUTY_TYPE_GUIDE = 'Duty type: build (write or maintain software, systems or code); analyse (diagnose, investigate, test or measure); decide (plan, choose, lead or manage); support (help, assist, train or troubleshoot for people); operate (teleoperate, CCTV, radio, console or machine operation only); label (label, tag, annotate or keep records); collect (gather or capture data, stock or information); physical (clean, cook, move or do hands-on work); front (reception, hosting or front of house).'
const TYPES = new Set(DUTY_TYPES)
const ENTRY = new Set(['none', 'low', 'degree', 'years'])
const CONTRACT = new Set(['permanent', 'fixed-term', 'contractor', 'agency', 'zero-hours', 'unknown'])
const WORKPLACE = new Set(['on-site', 'hybrid', 'remote'])
const SITE = new Set(['office', 'public', 'industrial', 'unknown'])
const TRAVEL = new Set(['none', 'open', 'required'])

const esc = (w) => String(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const WORD_RE = Object.fromEntries(Object.entries(DATA.types).map(([k, words]) => [k, new RegExp('(?:^|[^a-z])(?:' + words.map(esc).join('|') + ')(?:s|es|ed|d|ing|ings)?(?![a-z])', 'i')]))

/** Case, whitespace, curly quotes, dashes, entities and Markdown folded away, for quoting only. */
export function normalise(s) {
  return String(s ?? '').toLowerCase()
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/[\u2018\u2019\u201a\u201b]/g, "'").replace(/[\u201c\u201d\u201e]/g, '\"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[#*_`>]/g, ' ')
    .replace(/\s+/g, ' ').trim()
}

/** The posting without its saved header. */
export function postingBody(text) {
  const s = String(text ?? '')
  const m = s.match(/\n---\n/)
  return m ? s.slice(m.index + m[0].length) : s
}

export function lexiconOf(text) {
  const t = normalise(text)
  return DUTY_TYPES.filter((k) => WORD_RE[k].test(t))
}

export function entryLexicon(quote) {
  if (!quote) return null
  const t = normalise(quote)
  if (NO_BAR.phrases.some((p) => t.includes(normalise(p)))) return 'none'
  if (yearsAsked(quote)) return 'years'
  if (/\b(degree|bachelor|master|bsc|msc|phd|doctorate|university)\b/i.test(t)) return 'degree'
  return null
}

function payParse(quote) {
  const unit = /\b(hour|hourly|hr|ph)\b|an hour/i.test(quote) ? 'hour' : /\b(year|annual|annum|salary|pa)\b/i.test(quote) ? 'year' : /\bday\b/i.test(quote) ? 'day' : null
  let s = String(quote).replace(/[\u00a3,]/g, '').replace(/(\d+(?:\.\d+)?)\s*[kK]\b/g, (m, n) => String(Number(n) * 1000))
  s = s.replace(/\b(per|a|an)\s+(year|hour|day|week)\b/gi, ' ').replace(/\b(year|annual|annum|salary|hourly|hour|hr|ph|day|week|pw)\b/gi, ' ')
  const { lo, hi } = amount(s)
  return { min: lo, max: hi, unit: unit ?? (lo >= 1000 ? 'year' : null) }
}

function hoursParse(quote) {
  const q = String(quote)
  let m = q.match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(?:hours?|hrs?)?\s*(?:a|per)\s*week/i)
  if (!m) m = q.match(/(\d+(?:\.\d+)?)(?:\s*-\s*(\d+(?:\.\d+)?))?\s*(?:hours?|hrs?)\s*(?:pw|per week|a week)/i)
  if (!m) return null
  const lo = Number(m[1]), hi = Number(m[2] ?? m[1])
  return lo === hi ? lo : { lo: Math.min(lo, hi), hi: Math.max(lo, hi) }
}

function reviewsParse(quote, countQuote) {
  const rating = quote ? Number((String(quote).match(/\d+(?:\.\d+)?/) ?? [])[0]) : null
  const count = countQuote ? Number((String(countQuote).match(/\d+/) ?? [])[0]) : null
  return { rating: Number.isFinite(rating) ? rating : null, count: Number.isFinite(count) ? count : null }
}

function sentences(text) {
  return String(text ?? '').replace(/<[^>]+>/g, ' ').split(/(?<=[.!?])\s+(?=[A-Z0-9\"'(])|\n+/)
    .map((s) => s.replace(/^\s*[-*]\s*/, '').replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 30)
}

/** Every place a quote may be found: the posting body, the form, and the sources by name. */
function quotePlaces(posting, form, sources) {
  const out = [{ name: 'the posting', text: String(posting ?? '') }]
  if (form) out.push({ name: 'form.md', text: form })
  for (const [name, text] of Object.entries(sources ?? {})) out.push({ name, text })
  return out
}

function checkQuote(problems, label, quote, places, source = null) {
  if (quote === null || quote === undefined) return
  if (typeof quote !== 'string' || !quote.trim()) { problems.push(label + ' must be a quote from the posting, or null'); return }
  const want = normalise(quote)
  let pool = places
  if (source) {
    const hit = places.find((p) => p.name === source || p.name === basename(source))
    if (!hit) { problems.push(label + ' names the source ' + source + ', which is not saved under assess/sources/'); return }
    pool = [hit]
  }
  if (!pool.some((p) => normalise(p.text).includes(want))) problems.push(label + ' is not in ' + (source ?? 'the posting') + ': "' + String(quote).slice(0, 120) + '"')
}

/**
 * The shape each fact is read in, and the names that carry it. A fact given any other way used to be dropped without a
 * word, so a job in the right town failed the place check. Null, or left out, means the advert does not say.
 */
export const FACT_SHAPES = Object.freeze({
  entry_bar: { reads: ['value', 'quote'], needs: ['value', 'quote'], like: '{ "value": "years", "quote": "words copied from the advert" }' },
  pay: { reads: ['quote'], needs: ['quote'], like: '{ "quote": "the pay, copied from the advert", "source": null }' },
  hours: { reads: ['quote'], needs: ['quote'], like: '{ "quote": "the hours, copied from the advert" }' },
  contract: { reads: ['value'], needs: ['value', 'quote'], like: '{ "value": "permanent", "quote": "words copied from the advert" }' },
  workplace: { reads: ['value', 'kind'], needs: ['value', 'site', 'quote'], like: '{ "value": "on-site", "site": "office", "quote": null }' },
  place: { reads: ['city'], needs: ['city', 'quote'], like: '{ "city": "Leeds", "quote": null }' },
})

/** The whole facts input, as the tool shows it. The allowed words are the ones the check below uses. */
const words = { type: ['string', 'null'] }
const oneOfThese = (set) => ({ oneOf: [{ type: 'string', enum: [...set] }, { type: 'null' }] })
const part = (properties, description) => ({ type: ['object', 'null'], ...(description ? { description } : {}), properties })
export const FACTS_INPUT = Object.freeze({
  type: 'object', required: ['employer', 'title', 'duties'],
  description: 'What the advert says. Every quote is copied word for word from it. Use null, or leave a part out, for what it does not say',
  properties: {
    employer: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, domain: { ...words, description: 'Their own website, such as acme.example; the posting\'s source URL is used when it is left out' } } },
    title: { type: 'string' },
    duties: { type: 'array', description: 'What the person would do: at least three. ' + DUTY_TYPE_GUIDE, items: { type: 'object', required: ['text', 'type'], properties: { text: { type: 'string', description: 'Copied from the advert' }, type: { type: 'string', enum: DUTY_TYPES, description: DUTY_TYPE_GUIDE } } } },
    requirements: { type: 'array', description: 'What they ask for', items: { type: 'object', required: ['text'], properties: { text: { type: 'string', description: 'Copied from the advert' } } } },
    entry_bar: part({ value: oneOfThese(ENTRY), quote: words }, 'The experience or degree asked for'),
    pay: part({ quote: words, source: { ...words, description: 'The saved source it is in, when that is not the advert' } }),
    hours: part({ quote: words }),
    schedule: part({ quote: words, shifts: { type: ['array', 'null'], description: 'Pairs such as ["09:00", "17:00"]', items: { type: 'array', items: { type: 'string' } } }, rota: { type: ['boolean', 'null'] } }),
    contract: part({ value: oneOfThese(CONTRACT), quote: words }),
    workplace: part({ value: oneOfThese(WORKPLACE), site: oneOfThese(SITE), quote: words }),
    place: part({ city: words, quote: words }),
    travel_away: part({ value: oneOfThese(TRAVEL), quote: words }),
    process: part({ quote: words }, 'How they choose people'),
    reviews: part({ quote: words, count_quote: words, source: words }),
    terms_quote: words, contact_quote: words,
  },
})

function checkShapes(problems, input) {
  for (const [name, { reads, like }] of Object.entries(FACT_SHAPES)) {
    const given = input[name]
    if (given === null || given === undefined) continue
    const wrong = typeof given !== 'object' || Array.isArray(given)
    const keys = wrong ? [] : Object.keys(given)
    // Something was said, but under no name this reads.
    if (wrong || (keys.some((k) => given[k] !== null && k !== 'quote') && !reads.some((k) => keys.includes(k)))) problems.push(`${name} must look like ${like}, with null for what the advert does not say`)
  }
}

function listOf(v) { return Array.isArray(v) ? v : [] }

/**
 * Checks one facts input against one posting. Returns { problems, data }: data is null while any problem stands.
 * The inputs are plain values, so a test can call it with no campaign folder at all.
 */
export async function checkFacts({ posting, input, form = null, sources = {}, url = null, now = new Date(), fetchImpl = fetch } = {}) {
  const problems = []
  const places = quotePlaces(posting, form, sources)
  const src = String(posting ?? '')
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { problems: ['facts must be a JSON object'], data: null }
  const employer = input.employer ?? {}
  if (!employer.name || typeof employer.name !== 'string') problems.push('employer.name is required')
  if (!input.title || typeof input.title !== 'string') problems.push('title is required')

  checkShapes(problems, input)

  const duties = listOf(input.duties)
  if (duties.length < 3) problems.push('at least three duties are needed')
  duties.forEach((d, i) => {
    if (!d || typeof d.text !== 'string' || !d.text.trim()) problems.push('duties[' + i + '].text is required')
    else checkQuote(problems, 'duties[' + i + '].text', d.text, [places[0]])
    if (!TYPES.has(d?.type)) problems.push('duties[' + i + '].type must be one of ' + DUTY_TYPES.join(', '))
  })
  const requirements = listOf(input.requirements)
  requirements.forEach((r, i) => {
    if (!r || typeof r.text !== 'string' || !r.text.trim()) problems.push('requirements[' + i + '].text is required')
    else checkQuote(problems, 'requirements[' + i + '].text', r.text, [places[0]])
  })

  const entry = input.entry_bar ?? {}
  if (entry.value !== null && entry.value !== undefined && !ENTRY.has(entry.value)) problems.push('entry_bar.value must be one of none, low, degree, years')
  checkQuote(problems, 'entry_bar.quote', entry.quote, places)

  const pay = input.pay ?? {}
  checkQuote(problems, 'pay.quote', pay.quote, places, pay.source ?? null)
  const hours = input.hours ?? {}
  checkQuote(problems, 'hours.quote', hours.quote, places)

  const schedule = input.schedule ?? {}
  checkQuote(problems, 'schedule.quote', schedule.quote, places)
  const shifts = listOf(schedule.shifts)
  if (shifts.some((s) => !Array.isArray(s) || s.length !== 2 || !/^\d{2}:\d{2}$/.test(s[0]) || !/^\d{2}:\d{2}$/.test(s[1]))) problems.push('schedule.shifts must be pairs of HH:MM times')

  const contract = input.contract ?? {}
  if (contract.value !== null && contract.value !== undefined && !CONTRACT.has(contract.value)) problems.push('contract.value must be one of ' + [...CONTRACT].join(', '))
  checkQuote(problems, 'contract.quote', contract.quote, places)

  const workplace = input.workplace ?? {}
  if (workplace.value !== null && workplace.value !== undefined && !WORKPLACE.has(workplace.value)) problems.push('workplace.value must be one of on-site, hybrid, remote')
  if (workplace.site !== null && workplace.site !== undefined && !SITE.has(workplace.site)) problems.push('workplace.site must be one of ' + [...SITE].join(', '))
  checkQuote(problems, 'workplace.quote', workplace.quote, places)

  const place = input.place ?? {}
  checkQuote(problems, 'place.quote', place.quote, places)

  const travel = input.travel_away ?? {}
  if (travel.value !== null && travel.value !== undefined && !TRAVEL.has(travel.value)) problems.push('travel_away.value must be one of none, open, required')
  checkQuote(problems, 'travel_away.quote', travel.quote, places)

  checkQuote(problems, 'terms_quote', input.terms_quote, places)
  checkQuote(problems, 'contact_quote', input.contact_quote, places)
  const process = input.process ?? {}
  checkQuote(problems, 'process.quote', process.quote, places)
  const reviews = input.reviews ?? {}
  checkQuote(problems, 'reviews.quote', reviews.quote, places, reviews.source ?? null)
  checkQuote(problems, 'reviews.count_quote', reviews.count_quote, places, reviews.source ?? null)

  if (problems.length) return { problems, data: null }

  const computed = { ...input }
  computed.employer = { ...employer }
  if (!computed.employer.domain && url) {
    try { computed.employer.domain = new URL(url).hostname.replace(/^www\./, '') } catch { /* a non-URL source leaves the domain to the agent */ }
  }
  computed.duties = duties.map((d) => ({ text: d.text, type: d.type, lexicon: lexiconOf(d.text) }))
  computed.requirements = requirements.map((r) => ({ text: r.text }))
  computed.entry_bar = { ...entry, lexicon: entryLexicon(entry.quote), ...(entryLexicon(entry.quote) === 'years' ? { years: yearsAsked(entry.quote)?.years ?? null } : {}) }
  computed.pay = { ...pay, ...(pay.quote ? payParse(pay.quote) : { min: null, max: null, unit: null }) }
  computed.hours = { ...hours, per_week: hours.quote ? hoursParse(hours.quote) : null }
  computed.schedule = { ...schedule, shifts, rota: schedule.rota === true }
  computed.reviews = { ...reviews, ...reviewsParse(reviews.quote, reviews.count_quote) }
  computed.unused_signals = unusedSignals(computed.duties, posting, computed.requirements)
  computed.needs_second = needsSecond(computed)
  computed.volume = url ? await volumeOf(url, input.title, { fetchImpl, now }) : null
  return { problems: [], data: computed }
}

/** Sentences that match operator words and are not among the duties. */
export function unusedSignals(duties, posting, requirements = []) {
  const kept = [...duties, ...requirements].map((d) => normalise(d.text))
  const out = []
  for (const s of sentences(postingBody(posting))) {
    const lex = lexiconOf(s)
    if (!lex.some((x) => ['operate', 'label', 'collect'].includes(x))) continue
    const t = normalise(s)
    if (kept.some((d) => t.includes(d) || d.includes(t))) continue
    if (!out.includes(s)) out.push(s)
  }
  return out
}

/** The four triggers for a second reader (plan step 1). */
export function needsSecond(data) {
  const out = []
  const duties = data.duties ?? []
  duties.forEach((d, i) => { if (d.lexicon?.length && !d.lexicon.includes(d.type)) out.push('duty ' + (i + 1) + ': the agent says ' + d.type + ', code reads ' + d.lexicon.join(', ')) })
  if (duties.length && duties.filter((d) => !d.lexicon?.length).length > duties.length / 2) out.push('more than half the duties have no work type code can confirm')
  if (data.entry_bar?.lexicon && data.entry_bar.value && data.entry_bar.lexicon !== data.entry_bar.value) out.push('entry bar: the agent says ' + data.entry_bar.value + ', code reads ' + data.entry_bar.lexicon)
  if ((data.unused_signals ?? []).length && !duties.some((d) => ['operate', 'label', 'collect'].includes(d.type))) out.push('operator work is in the posting and no duty is typed operate, label or collect')
  return out
}

async function volumeOf(url, title, { fetchImpl, now }) {
  const b = postingBoard(url)
  if (!b || !['ashby', 'greenhouse', 'lever'].includes(b.system)) return null
  try {
    const list = await listPostings(url, { fetchImpl })
    if (!Array.isArray(list)) return null
    const want = normalise(title).replace(/[^a-z0-9]+/g, ' ')
    const same = list.filter((j) => normalise(j.title).replace(/[^a-z0-9]+/g, ' ') === want)
    const withDate = same.find((j) => j.published)
    const days_live = withDate ? Math.max(0, Math.floor((now.getTime() - Date.parse(withDate.published)) / 86400000)) : null
    return { board: b.system + ':' + b.board, same_title: same.length, days_live }
  } catch (err) { return { board: b.system + ':' + b.board, same_title: null, days_live: null, error: err.message } }
}

/** Reads the campaign files a facts check needs, then writes the record. */
export async function saveFacts(root, appId, input, { by = 'agent', model = null, dryRun = false, now = new Date(), fetchImpl = fetch } = {}) {
  const role = join(paths(root).applications, appId)
  const poster = join(role, 'posting.md')
  if (!existsSync(poster)) throw new Error('facts: no posting.md for ' + appId + '; save the posting first (hj posting save)')
  const posting = readFileSync(poster, 'utf8')
  const formFile = join(role, 'assess', 'form.md')
  const form = existsSync(formFile) ? readFileSync(formFile, 'utf8') : null
  const sources = {}
  const dir = join(role, 'assess', 'sources')
  if (existsSync(dir)) for (const f of readdirSync(dir).filter((x) => x.endsWith('.md'))) sources[f] = readFileSync(join(dir, f), 'utf8')
  const url = postingUrl(posting)
  const { problems, data } = await checkFacts({ posting, input, form, sources, url, now, fetchImpl })
  if (problems.length) throw new Error('facts: the input was refused, nothing written:\n- ' + problems.join('\n- '))
  const r = writeRecord(root, appId, 'facts', data, { by, model, dryRun, ts: null })
  return { ...r, data }
}
