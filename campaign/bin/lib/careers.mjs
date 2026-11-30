// Plan 014 S3: employers' own careers sites, read the standard way. A site publishes a sitemap that names its job
// pages, and each job page carries a schema.org JobPosting in an ld+json block: title, employer, place, pay, hours,
// contract and the advert text. This module reads that shape and decides which roles are worth a line; it does no
// network of its own (campaign/bin/discover.mjs fetches, and probe takes the fetch it is given, so tests use a fake).
// Nothing here names an employer, a city or a person: the sites are data in campaign/watch/careers-sites.json, and the
// title and place rules are the person's own filters (campaign/watch/sources.json).

export const READERS = ['sitemap-jsonld', 'browser']

const XML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const xmlText = (s) => String(s ?? '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : XML_ENT[e] ?? m)).trim()
const xmlTag = (xml, name) => xmlText(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1])

/** A sitemap's answer: the pages of a urlset, or the sitemaps of an index. Either list may be empty. */
export function parseSitemap(xml) {
  const text = String(xml ?? '')
  return {
    urls: [...text.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)].map((m) => xmlTag(m[1], 'loc')).filter(Boolean),
    sitemaps: [...text.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)].map((m) => xmlTag(m[1], 'loc')).filter(Boolean),
  }
}

const HTML_ENT = {
  ...XML_ENT, nbsp: ' ', pound: '£', euro: '€', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', mdash: '—', ndash: '–', hellip: '…',
}

/** The advert's HTML as plain text: tags out, common entities decoded, lines and spaces tidied. */
export function plainText(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : HTML_ENT[e] ?? m))
    .replace(/[ \t\f\r]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()
}

// The ld+json blocks a page carries, each parsed; a block that is not JSON is skipped, as a page's own script error is
// not a reason to lose the JobPosting in the next block.
function ldBlocks(html) {
  const out = []
  for (const m of String(html ?? '').matchAll(/<script[^>]*\btype\s*=\s*["']application\/ld\+json[^"']*["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { out.push(JSON.parse(m[1])) } catch { /* a broken block is skipped */ }
  }
  return out
}

// A single object, a list of objects, or an @graph; all flattened to the objects they contain.
function ldObjects(value) {
  if (Array.isArray(value)) return value.flatMap(ldObjects)
  if (!value || typeof value !== 'object') return []
  return [value, ...(Array.isArray(value['@graph']) ? value['@graph'].flatMap(ldObjects) : [])]
}

const isJobPosting = (o) => {
  const t = o?.['@type']
  return Array.isArray(t) ? t.some((x) => String(x).toLowerCase() === 'jobposting') : String(t ?? '').toLowerCase() === 'jobposting'
}

const first = (x) => (Array.isArray(x) ? x[0] : x)
const textOf = (x) => (x && typeof x === 'object' ? x.name ?? x['@id'] ?? null : x ?? null)
// A field as one clean line: entities decoded, spaces collapsed, ends trimmed (OCS's title carries a trailing space).
const str = (x) => (x == null ? null : plainText(x).replace(/\s+/g, ' '))

const CURRENCY = { GBP: '£', EUR: '€', USD: '$' }
const money = (currency, n) => `${CURRENCY[String(currency ?? '').toUpperCase()] ?? (currency ? `${currency} ` : '')}${n}`
const PER = { HOUR: ' per hour', DAY: ' per day', WEEK: ' per week', MONTH: ' per month', YEAR: ' per year', ANNUM: ' per year' }
const per = (unit) => PER[String(unit ?? '').toUpperCase()] ?? (unit ? ` per ${String(unit).toLowerCase()}` : '')

/** The pay as written ("£13.07 per hour" from OCS's shape), or a number with its currency and unit, or null. */
function payText(base) {
  if (base == null) return null
  if (typeof base === 'string') return base.trim() || null
  if (typeof base !== 'object') return null
  const v = base.value
  if (typeof v === 'string') return v.trim() || null
  if (typeof v === 'number') return `${money(base.currency, v)}${per(base.unitText)}`
  if (v && typeof v === 'object') {
    if (typeof v.value === 'string') return v.value.trim() || null
    const min = typeof v.minValue === 'number' ? v.minValue : typeof v.value === 'number' ? v.value : null
    const max = typeof v.maxValue === 'number' ? v.maxValue : null
    if (min !== null && max !== null) return `${money(base.currency, min)} - ${money(base.currency, max)}${per(v.unitText)}`
    if (min !== null) return `${money(base.currency, min)}${per(v.unitText)}`
  }
  return null
}

/** The place as four fields; a missing one is null, an empty one is kept empty as the page wrote it. */
function placeOf(jp) {
  const loc = first(jp.jobLocation)
  const a = loc?.address ?? loc ?? {}
  return {
    locality: str(textOf(a.addressLocality)),
    region: str(textOf(a.addressRegion)),
    postcode: str(textOf(a.postalCode)),
    country: str(textOf(a.addressCountry)),
  }
}

/** Work hours as written ("37.5 hours per week"), a value with its unit, or the first "<n> hours" in the text. */
function hoursOf(jp, text) {
  const w = first(jp.workHours)
  if (typeof w === 'string' && w.trim()) return w.trim()
  if (w && typeof w === 'object') {
    const n = w.value ?? w.minValue
    if (n != null) return `${n} hours`
  }
  const m = /(\d+(?:\.\d+)?)\s*hours?\b/i.exec(text)
  return m ? m[0] : null
}

/**
 * The first JobPosting on a page, in the shape the rest of the command reads, or null when there is none:
 * { url, title, employer, place: { locality, region, postcode, country }, pay, contract, hours, posted,
 *   valid_through, text }.
 */
export function jobPosting(html, url) {
  for (const block of ldBlocks(html)) {
    const jp = ldObjects(block).find(isJobPosting)
    if (!jp) continue
    const text = plainText(jp.description)
    const org = first(jp.hiringOrganization)
    const employment = jp.employmentType
    return {
      url,
      title: str(jp.title),
      employer: str(typeof org === 'string' ? org : org?.name),
      place: placeOf(jp),
      pay: payText(jp.baseSalary),
      contract: Array.isArray(employment) ? employment.map(str).join(', ') : str(employment),
      hours: hoursOf(jp, text),
      posted: str(jp.datePosted),
      valid_through: str(jp.validThrough),
      text,
    }
  }
  return null
}

/**
 * A bot check: an empty 202 (Mitie answers one), 403, 429, or a page that is a challenge. The words are looked for in
 * the page's visible text, not its scripts: a normal page loads reCAPTCHA and names it in its markup (OCS does, 78
 * times), which is not a check.
 */
export function blocked(status, body) {
  if (status === 202 && !String(body ?? '').trim()) return true
  if (status === 403 || status === 429) return true
  const visible = String(body ?? '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return /captcha|verify you are human|access denied|just a moment|checking your browser|unusual traffic/i.test(visible)
}

/** Problems in careers-sites.json, one line each; [] when it is sound. */
export function checkSites(data) {
  const errs = []
  const seen = new Set()
  for (const s of data?.sites ?? []) {
    const id = s?.id ?? '(no id)'
    if (typeof s?.id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.id)) errs.push(`${id}: id must be lower-case letters, digits and hyphens`)
    else if (seen.has(s.id)) errs.push(`${id}: listed twice`)
    else seen.add(s.id)
    if (!READERS.includes(s?.reader)) errs.push(`${id}: reader "${s?.reader}" is not one of ${READERS.join(', ')}`)
    if (s?.reader === 'sitemap-jsonld' && !s?.sitemap) errs.push(`${id}: a sitemap-jsonld site needs a sitemap`)
    if (s?.reader === 'sitemap-jsonld' && !s?.job_url) errs.push(`${id}: a sitemap-jsonld site needs a job_url expression`)
    if (s?.job_url !== undefined && s?.job_url !== null && (typeof s.job_url !== 'string' || !s.job_url.trim())) {
      errs.push(`${id}: job_url must be a non-empty expression, or left out`)
    } else if (typeof s?.job_url === 'string') {
      try { new RegExp(s.job_url) } catch { errs.push(`${id}: job_url is not a valid expression`) }
    }
    if (s?.found_via !== `traverse:${s?.id}`) errs.push(`${id}: found_via must be "traverse:${s?.id}"`)
  }
  return errs
}

/** Is this place in the United Kingdom? A page that gives no country is not refused on that ground (the place filter
 *  still has to pass); a country that is named and is not the UK has the role dropped. */
export function inUk(place) {
  const c = String(place?.country ?? '').trim()
  if (!c) return true
  return /\b(united kingdom|great britain|england|scotland|wales|northern ireland|uk|gb|gbr)\b/i.test(c)
}

/** The place as the person's filter reads it: the town and region, not the country (every UK role names one). */
export const placeText = (place) => [place?.locality, place?.region].filter(Boolean).join(', ')

/**
 * Keep one read job page, or name why not. `title` and `place` are the person's own filters (feeds.mjs matcher and
 * discover.mjs placeOk); `seen` is the set of addresses already fetched, `timeline` the timelineIndex lookup.
 * Returns { keep: true, location } or { keep: false, reason }.
 */
export function keepPosting(posting, { title, place, seen, timeline } = {}) {
  if (!posting) return { keep: false, reason: 'no JobPosting' }
  if (!inUk(posting.place)) return { keep: false, reason: `outside the United Kingdom (${posting.place?.country || 'no country'})` }
  const location = placeText(posting.place)
  if (!place(location)) return { keep: false, reason: `outside the person's places (${location || 'no place given'})` }
  if (!title(posting.title)) return { keep: false, reason: `outside the person's titles (${posting.title || 'no title'})` }
  const wasSeen = typeof seen?.has === 'function' ? seen.has(posting.url) : !!seen?.[posting.url]
  if (wasSeen) return { keep: false, reason: 'already seen' }
  const known = timeline?.(posting.url)
  if (known) return { keep: false, reason: known }
  return { keep: true, location }
}

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** An id from a host: past www., jobs., careers.; the first name that is the employer's. */
export function siteId(origin) {
  let host
  try { host = new URL(origin).hostname } catch { host = String(origin) }
  const parts = host.toLowerCase().split('.').filter(Boolean)
  while (parts.length > 2 && ['www', 'jobs', 'job', 'careers', 'career', 'apply', 'recruit', 'recruiting'].includes(parts[0])) parts.shift()
  return (parts[0] ?? host).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

/** An expression a job page's address matches, from the common path of the pages that carry a JobPosting. */
export function jobUrlPattern(urls) {
  const parsed = (urls ?? []).map((u) => { try { return new URL(u) } catch { return null } }).filter(Boolean)
  if (!parsed.length) return null
  const origin = parsed[0].origin
  const segs = parsed.filter((u) => u.origin === origin).map((u) => u.pathname.split('/').filter(Boolean))
  if (!segs.length) return null
  let n = 0
  while (segs.every((s) => s[n] !== undefined && s[n] === segs[0][n])) n++
  // One page only: leave its last segment out, so a sibling address still matches.
  if (segs.every((s) => s.length === n) && n > 1) n--
  return n === 0 ? `^${esc(origin)}/` : `^${esc(origin)}/${segs[0].slice(0, n).map(esc).join('/')}/`
}

/** Does this address look like a job page? The path names jobs, and carries an id or a third segment. */
export function looksLikeJob(url) {
  let u
  try { u = new URL(url) } catch { return false }
  const path = u.pathname
  return /\/(?:vacanc(?:y|ies)|jobs?|careers?|positions?|openings?|roles?)\//i.test(path)
    && (/\d/.test(path) || path.split('/').filter(Boolean).length >= 3)
}

const mode = (xs) => {
  const n = new Map()
  for (const x of xs) n.set(x, (n.get(x) ?? 0) + 1)
  return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
}

/**
 * Probe any employer's careers address: the origin's sitemap and the sitemaps its robots.txt names, up to 20 job-like
 * addresses from them, up to 5 job pages fetched with the fetchPage given. No network here: campaign/bin/discover.mjs
 * passes its fetch, and tests pass a fake. Returns
 * { origin, url, sitemaps, urls, candidates, checked, postings, blockedAt, message, entry }.
 */
export async function probe(fetchPage, url, opts = {}) {
  const origin = new URL(url).origin
  const maxUrls = opts.maxUrls ?? 20
  const maxPages = opts.maxPages ?? 5
  const blockedAnswer = (at) => ({
    origin, url, sitemaps: [], urls: [], candidates: [], checked: [], postings: [],
    blockedAt: at, message: `blocked at ${at}: read it in the browser`, entry: null,
  })
  const tops = []
  const readTop = async (address) => {
    const r = await fetchPage(address)
    if (!r) return null
    if (blocked(r.status, r.body)) return { blockedAt: address }
    return { url: address, ...parseSitemap(r.body) }
  }

  // The employer's own front page first: a site that answers a script with an empty 202 (Mitie, 2026-11-30) is a
  // browser read, whichever of its sitemaps happen to exist.
  const home = await fetchPage(`${origin}/`)
  if (home && blocked(home.status, home.body)) return blockedAnswer(`${origin}/`)

  const own = await readTop(`${origin}/sitemap.xml`)
  if (own?.blockedAt) return blockedAnswer(own.blockedAt)
  if (own && (own.urls.length || own.sitemaps.length)) tops.push(own)

  const robots = await fetchPage(`${origin}/robots.txt`)
  if (robots && blocked(robots.status, robots.body)) return blockedAnswer(`${origin}/robots.txt`)
  if (robots?.body) {
    for (const m of String(robots.body).matchAll(/^\s*Sitemap:\s*(\S+)/gim)) {
      if (tops.some((t) => t.url === m[1])) continue
      const t = await readTop(m[1])
      if (t?.blockedAt) return blockedAnswer(t.blockedAt)
      if (t && (t.urls.length || t.sitemaps.length)) tops.push(t)
    }
  }

  // One level of an index is followed; the source kept for the suggested entry is the top sitemap, which stays right
  // when the child changes.
  // `listedIn` remembers the sitemap (top or child) that named each page, so the pages can be grouped by it.
  const urls = [], source = new Map(), listedIn = new Map()
  for (const t of tops) {
    for (const u of t.urls) if (!source.has(u)) { source.set(u, t.url); listedIn.set(u, t.url); urls.push(u) }
    for (const child of t.sitemaps) {
      const r = await fetchPage(child)
      if (!r) continue
      if (blocked(r.status, r.body)) return blockedAnswer(child)
      for (const u of parseSitemap(r.body).urls) if (!source.has(u)) { source.set(u, t.url); listedIn.set(u, child); urls.push(u) }
    }
  }

  // The sitemap that lists the most job-like pages is the one tried (Randstad, 2026-11-30: a small sitemap of the
  // agency's own staff vacancies came before the large one of the jobs it recruits for).
  const jobLike = urls.filter(looksLikeJob)
  const groups = new Map()
  for (const u of jobLike) groups.set(listedIn.get(u), [...(groups.get(listedIn.get(u)) ?? []), u])
  const [bestSitemap, best] = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [null, []]
  // spread the tries over the group, not only its first pages
  const step = Math.max(1, Math.floor(best.length / maxPages))
  const candidates = best.filter((_, i) => i % step === 0).slice(0, maxPages)
  const checked = [], postings = []
  for (const pageUrl of candidates) {
    const r = await fetchPage(pageUrl)
    if (!r) { checked.push({ url: pageUrl, status: null, job: false }); continue }
    if (blocked(r.status, r.body)) return { ...blockedAnswer(pageUrl), sitemaps: tops.map((t) => t.url), urls: jobLike.slice(0, maxUrls), candidates }
    const jp = jobPosting(r.body, pageUrl)
    checked.push({ url: pageUrl, status: r.status, job: !!jp })
    if (jp) postings.push(jp)
  }

  let entry = null
  if (postings.length) {
    const id = siteId(origin)
    entry = {
      id,
      employer: mode(postings.map((p) => p.employer).filter(Boolean)) ?? new URL(origin).hostname,
      reader: 'sitemap-jsonld',
      // the top sitemap stays right when a child is renamed; the child is named only when several lists compete
      sitemap: (groups.size > 1 ? bestSitemap : null) ?? source.get(postings[0].url) ?? tops[0]?.url ?? `${origin}/sitemap.xml`,
      job_url: jobUrlPattern(postings.map((p) => p.url)),
      found_via: `traverse:${id}`,
      note: `found by probe: ${best.length} job pages in ${bestSitemap}; ${postings.length} of ${candidates.length} tried carried a JobPosting`,
    }
  }
  return {
    origin, url, sitemaps: tops.map((t) => t.url), urls: jobLike.slice(0, maxUrls), candidates,
    checked, postings, blockedAt: null, message: null, entry,
  }
}

// Plan 014 S3, Claude's review: the titles a person looks for come from their own profiles (`covers`), never from names
// in the code. A posting passes when its title contains one of those titles as words ("Office Cleaner (Part Time)"
// contains "Cleaner"), case aside.
export function profileTitleMatcher(profiles) {
  const titles = (profiles?.profiles ?? []).flatMap((p) => p.covers ?? []).map((t) => String(t).trim()).filter(Boolean)
  if (!titles.length) return () => false
  const re = new RegExp(`(?:^|[^a-z0-9])(?:${titles.map(esc).join('|')})(?![a-z0-9])`, 'i')
  return (title) => re.test(String(title ?? ''))
}

// The shared watch tower's store (vision section 6): what a careers site says about each job, public data only, so any
// person's filter can run over it again without reading the site again.
export function postingRecord(p, today) {
  return { first_seen: today, title: p.title ?? null, employer: p.employer ?? null, place: p.place ?? null, pay: p.pay ?? null,
    hours: p.hours ?? null, contract: p.contract ?? null, posted: p.posted ?? null, valid_through: p.valid_through ?? null }
}

export function fromRecord(url, rec) {
  return { url, title: rec.title, employer: rec.employer, place: rec.place, pay: rec.pay, hours: rec.hours, contract: rec.contract,
    posted: rec.posted, valid_through: rec.valid_through }
}
