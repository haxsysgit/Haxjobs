// hj source check (Plan 012 slice 2): is this employer or agency a real, live company?
//
// Reads, in order: Companies House (its free API when the owner's key file exists, its public search and company
// pages otherwise), the company's own website (does it name the registered company?), and the gov.uk register of
// licensed sponsors (a fact kept for after October 2028, never written in outgoing text). Judges pass, warn or fail,
// and with --write records the result as the `verified` block of the employers.json entry (or adds the entry with
// --add employer|agency). Public data only; no sign-in; the API key is read from a file only the owner writes and
// never appears in a result or a log.
import { existsSync, mkdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { checkEmployers } from '../../campaign/bin/lib/sources.mjs'
import { checkPosting } from '../../campaign/bin/lib/posting.mjs'
import { readdirSync } from 'node:fs'
import { append, readTimeline } from './timeline.mjs'
import { modelRevision } from './root.mjs'
import { tracePosting } from './trace.mjs'

const CH_WEB = 'https://find-and-update.company-information.service.gov.uk'
const CH_API = 'https://api.company-information.service.gov.uk'
const SPONSOR_PAGE = 'https://www.gov.uk/government/publications/register-of-licensed-sponsors-workers'
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36'
const SPONSOR_MAX_AGE_DAYS = 7
const BAD = { dissolved: 'dissolved', liquidation: 'in liquidation', administration: 'in administration', receivership: 'in receivership', 'insolvency-proceedings': 'in insolvency proceedings', 'converted-closed': 'closed', closed: 'closed' }
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']

const SUFFIX = /\b(ltd|limited|plc|llp|l\.?t\.?d\.?|incorporated|inc|co)\b\.?/g

/** A company name as compared: lower case, no legal suffix, no punctuation, "&" as "and", no leading "the". */
export function normaliseName(s) {
  return String(s ?? '').toLowerCase().replace(/&/g, ' and ').replace(SUFFIX, ' ').replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ').trim().replace(/^the /, '')
}

const decode = s => String(s).replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const text = html => decode(String(html).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** "16 September 2025" as 2025-09-16; null when it is not such a date. */
export function isoDate(s) {
  const m = String(s ?? '').trim().match(/^(\d{1,2}) ([A-Za-z]+) (\d{4})$/)
  if (!m) return null
  const mo = MONTHS.indexOf(m[2].toLowerCase())
  return mo < 0 ? null : `${m[3]}-${String(mo + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
}
const longDate = iso => { const [y, m, d] = iso.split('-'); return `${Number(d)} ${MONTHS[Number(m) - 1].replace(/^./, c => c.toUpperCase())} ${y}` }

/** The public search page's results: number, name, status, the date in the crumbtrail, address. */
export function parseSearch(html) {
  const out = []
  for (const li of String(html).split('<li class="type-company">').slice(1)) {
    const num = li.match(/href="\/company\/([A-Z0-9]+)"/)
    const name = li.match(/<a [^>]*>([\s\S]*?)<\/a>/)
    const crumb = li.match(/class="meta crumbtrail">([\s\S]*?)<\/p>/)
    const addr = li.match(/<\/p>\s*<p>([\s\S]*?)<\/p>/)
    if (!num || !name || !crumb) continue
    const c = text(crumb[1]).replace(/^[A-Z0-9]+ - /, '')
    let status = 'active', date = null
    const dis = c.match(/Dissolved on (.+)$/)
    if (dis) { status = 'dissolved'; date = isoDate(dis[1]) }
    else {
      const inc = c.match(/Incorporated on ([^-]+?)(?: - (.+))?$/)
      if (inc) { date = isoDate(inc[1]); if (inc[2]) status = inc[2].trim().toLowerCase().replace(/\s+/g, '-') }
    }
    out.push({ number: num[1], name: text(name[1]), status, date, address: addr ? text(addr[1]) : '' })
  }
  return out
}

/** A company page: its name (from the title), status, creation date and the business (SIC) codes. */
export function parseCompany(html) {
  const field = id => { const m = String(html).match(new RegExp(`id="${id}"[^>]*>([\\s\\S]*?)<`)); return m ? text(m[1]) : null }
  const sic = []
  for (let i = 0; ; i++) { const s = field(`sic${i}`); if (!s) break; sic.push(s.split(' ')[0]) }
  const status = (field('company-status') ?? '').toLowerCase().replace(/\s+/g, '-') || null
  const h1 = String(html).match(/<h1 class="heading-xlarge"[^>]*>([\s\S]*?)<\/h1>/)
  const title = String(html).match(/<title>\s*([^<]*?)\s+overview\b/i)
  const name = h1 ? text(h1[1]) : title ? text(title[1]) : null
  return { name, status, created: isoDate(field('company-creation-date')), sic }
}

/** The company number a website gives for itself ("Company Registration No. 09749682"), or null. */
export function companyNumberIn(html) {
  const t = text(html)
  const m = t.match(/\b(?:company|registration|registered)(?:\s+registration)?\s+(?:no\.?|number|num\.?)\s*[:.]?\s*([A-Z]{2}\d{6}|\d{7,8})\b/i)
  if (!m) return null
  return /^\d+$/.test(m[1]) ? m[1].padStart(8, '0') : m[1].toUpperCase()
}

/** The result whose name is the query's, an active one first; `others` counts other exact matches. */
export function chooseMatch(results, query) {
  const want = normaliseName(query)
  const exact = results.filter(r => normaliseName(r.name) === want)
  if (!exact.length) return { match: null, others: 0 }
  const sorted = [...exact].sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1))
  return { match: sorted[0], others: exact.length - 1 }
}

/** True when the page names the registered company with its legal ending, or gives its number. */
export function namesCompany(html, { name, number }) {
  const t = text(html).toLowerCase()
  if (number && t.includes(String(number).toLowerCase())) return true
  const base = normaliseName(name)
  if (!base) return false
  const words = base.split(' ').map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s,.&-]+')
  return new RegExp(`\\b${words}[\\s,.]+(ltd|limited|plc|llp)\\b`).test(t)
}

/** The sponsor register CSV as rows of name, town, county, rating and route. */
export function parseSponsors(csv) {
  const rows = []
  let row = [], cell = '', q = false
  const s = String(csv).replace(/^﻿/, '')
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (q) { if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i++ } else q = false } else cell += ch; continue }
    if (ch === '"') q = true
    else if (ch === ',') { row.push(cell); cell = '' }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; rows.push(row); row = [] }
    else cell += ch
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.slice(1).filter(r => r.length >= 5 && r[0]).map(r => ({ name: r[0], town: r[1], county: r[2], rating: r[3], route: r[4] }))
}

export const sponsorMatch = (rows, name) => { const want = normaliseName(name); return rows.filter(r => normaliseName(r.name) === want) }

const ageDays = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000

/** pass, warn or fail, with the reasons. Bad status fails anyone; an agency is also warned for what makes it doubtful. */
export function judge({ kind, ch, site = null, sponsorListed = false, today }) {
  const reasons = []
  if (!ch || ch.status === 'not_found') return { verdict: 'warn', reasons: ['not found on Companies House under this name; check the registered name by hand'] }
  if (BAD[ch.status]) {
    const when = ch.date && ch.status === 'dissolved' ? ` on ${longDate(ch.date)}` : ''
    const who = ch.name ? `${ch.name}${ch.number ? ` (${ch.number})` : ''}` : 'the company'
    // A name match is weaker than a number: a dissolved company of the same name while the name is a licensed sponsor
    // today usually means the trading name belongs to another, live company (Orbis, 2026-11-16).
    if (ch.by === 'name' && sponsorListed) return { verdict: 'warn', reasons: [`the only exact name match, ${who}, is ${BAD[ch.status]}${when}, but the name is on the sponsor register today; the trading name may belong to another company: check its website for the registered number`] }
    return { verdict: 'fail', reasons: [`Companies House lists ${who} as ${BAD[ch.status]}${when}`] }
  }
  if (kind === 'agency') {
    if (ch.created && today && ageDays(ch.created, today) < 365) reasons.push(`formed less than a year ago (${ch.created})`)
    if (Array.isArray(ch.sic) && ch.sic.length && !ch.sic.some(c => String(c).startsWith('78'))) reasons.push(`not registered as a recruitment business (SIC ${ch.sic.join(', ')})`)
    if (site === false) reasons.push('its website names no registered company')
  }
  return { verdict: reasons.length ? 'warn' : 'pass', reasons }
}

function readKey(secrets) {
  const f = join(secrets ?? '', 'companies-house.env')
  if (!secrets || !existsSync(f)) return null
  const m = readFileSync(f, 'utf8').match(/^\s*COMPANIES_HOUSE_API_KEY\s*=\s*(\S+)\s*$/m)
  return m ? m[1] : null
}

// Companies House answers a burst of quick requests by timing out (2026-11-16, after about 50 in a few minutes), so
// live calls to it are spaced. Tests pass their own fetch and are not slowed.
const CH_GAP_MS = 1500
let lastCh = 0
async function get(fetchImpl, url, init = {}) {
  if (fetchImpl === fetch && String(url).includes('company-information.service.gov.uk')) {
    const wait = lastCh + CH_GAP_MS - Date.now()
    if (wait > 0) await new Promise(r => setTimeout(r, wait))
    lastCh = Date.now()
  }
  const r = await fetchImpl(url, { ...init, signal: init.signal ?? AbortSignal.timeout(20000), headers: { 'user-agent': UA, ...(init.headers ?? {}) } })
  if (!r.ok) return null
  return r.text()
}

async function companyByNumber(fetchImpl, number, key) {
  if (key) {
    const auth = { authorization: 'Basic ' + Buffer.from(`${key}:`).toString('base64') }
    const body = await get(fetchImpl, `${CH_API}/company/${number}`, { headers: auth })
    if (body === null) return null
    const p = JSON.parse(body)
    return { number, name: p.company_name ?? null, status: p.company_status, created: p.date_of_creation ?? null, ...(p.date_of_cessation ? { date: p.date_of_cessation } : {}), sic: p.sic_codes ?? [], via: 'api', read: `${CH_WEB}/company/${number}` }
  }
  const html = await get(fetchImpl, `${CH_WEB}/company/${number}`)
  if (html === null) return null
  const p = parseCompany(html)
  if (!p.status) return null
  return { number, name: p.name, status: p.status, created: p.created, sic: p.sic, via: 'public pages', read: `${CH_WEB}/company/${number}` }
}

async function companiesHouse(fetchImpl, query, key) {
  if (key) {
    const auth = { authorization: 'Basic ' + Buffer.from(`${key}:`).toString('base64') }
    const body = await get(fetchImpl, `${CH_API}/search/companies?q=${encodeURIComponent(query)}&items_per_page=20`, { headers: auth })
    if (body === null) throw new Error('Companies House API refused the search (check the key in campaign/secrets/companies-house.env)')
    const items = (JSON.parse(body).items ?? []).map(i => ({ number: i.company_number, name: i.title, status: i.company_status, date: i.date_of_cessation ?? i.date_of_creation ?? null, address: i.address_snippet ?? '' }))
    const { match, others } = chooseMatch(items, query)
    if (!match) return { status: 'not_found', via: 'api', candidates: items.slice(0, 3).map(i => `${i.name} (${i.number}, ${i.status})`) }
    const prof = JSON.parse((await get(fetchImpl, `${CH_API}/company/${match.number}`, { headers: auth })) ?? '{}')
    return { number: match.number, name: match.name, status: prof.company_status ?? match.status, created: prof.date_of_creation ?? null,
      ...(prof.date_of_cessation || match.status === 'dissolved' ? { date: prof.date_of_cessation ?? match.date } : {}), sic: prof.sic_codes ?? [], others, via: 'api', read: `${CH_WEB}/company/${match.number}` }
  }
  const url = `${CH_WEB}/search/companies?q=${encodeURIComponent(query)}`
  const html = await get(fetchImpl, url)
  if (html === null) throw new Error(`Companies House search did not answer (${url})`)
  const results = parseSearch(html)
  const { match, others } = chooseMatch(results, query)
  if (!match) return { status: 'not_found', via: 'public pages', read: url, candidates: results.slice(0, 3).map(i => `${i.name} (${i.number}, ${i.status})`) }
  const page = parseCompany((await get(fetchImpl, `${CH_WEB}/company/${match.number}`)) ?? '')
  return { number: match.number, name: match.name, status: page.status || match.status, created: page.created, date: match.status === 'dissolved' ? match.date : undefined,
    sic: page.sic, others, via: 'public pages', read: `${CH_WEB}/company/${match.number}` }
}

/** The website's home page and up to two privacy, legal or terms pages, where companies name themselves. */
async function sitePages(fetchImpl, website) {
  if (!website) return null
  const home = await get(fetchImpl, website).catch(() => null)
  if (home === null) return null
  const pages = [home]
  const links = [...new Set([...home.matchAll(/href="([^"]+)"/g)].map(m => m[1]).filter(h => /privac|legal|terms|imprint/i.test(h)))].slice(0, 2)
  for (const h of links) {
    const page = await get(fetchImpl, new URL(h, website).href).catch(() => null)
    if (page) pages.push(page)
  }
  return pages
}

async function sponsors(fetchImpl, sitesDir, today) {
  const cacheDir = join(sitesDir, 'cache')
  const csvFile = join(cacheDir, 'sponsors.csv'), metaFile = join(cacheDir, 'sponsors.json')
  if (existsSync(csvFile) && existsSync(metaFile)) {
    const meta = JSON.parse(readFileSync(metaFile, 'utf8'))
    if (ageDays(meta.fetched, today) <= SPONSOR_MAX_AGE_DAYS) return { rows: parseSponsors(readFileSync(csvFile, 'utf8')), url: meta.url }
  }
  const page = await get(fetchImpl, SPONSOR_PAGE)
  const link = page?.match(/href="([^"]+\.csv)"/)?.[1]
  if (!link) return null
  const csv = await get(fetchImpl, link)
  if (csv === null) return null
  mkdirSync(cacheDir, { recursive: true })
  writeFileSync(csvFile, csv)
  writeFileSync(metaFile, JSON.stringify({ fetched: today, url: link }) + '\n')
  return { rows: parseSponsors(csv), url: link }
}

const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return null } }

/**
 * Check one employer or agency. `where` = { sites, secrets } (folders). opts: write, add ('employer'|'agency'),
 * website, why, kind, fetchImpl, today (YYYY-MM-DD). Returns the verified block and whether it was written.
 */
export async function checkSource(where, query, opts = {}) {
  const fetchImpl = opts.fetchImpl ?? fetch
  const today = opts.today ?? new Date().toISOString().slice(0, 10)
  const file = join(where.sites, 'employers.json')
  const raw = readFileSync(file, 'utf8')
  const data = JSON.parse(raw)
  const want = normaliseName(query), wantHost = hostOf(opts.website)
  const entry = data.employers.find(e => normaliseName(e.name) === want) ?? (wantHost ? data.employers.find(e => hostOf(e.website) === wantHost) : undefined)
  const kind = opts.add ?? opts.kind ?? entry?.kind ?? 'employer'
  const website = opts.website ?? entry?.website ?? null

  const key = readKey(where.secrets)
  // The website first: a company number it gives for itself names the registered company better than a name search.
  const pages = await sitePages(fetchImpl, website)
  const number = pages ? pages.map(companyNumberIn).find(Boolean) ?? null : null
  let ch = number ? await companyByNumber(fetchImpl, number, key) : null
  if (ch) ch.by = 'website number'
  else { ch = await companiesHouse(fetchImpl, query, key); ch.by = 'name' }
  const site = ch.status === 'not_found' || !pages ? null : (ch.by === 'website number' || pages.some(p => namesCompany(p, ch)))
  const sp = await sponsors(fetchImpl, where.sites, today).catch(() => null)
  const listed = sp ? [...new Map([...sponsorMatch(sp.rows, query), ...(ch.name ? sponsorMatch(sp.rows, ch.name) : [])].map(r => [r.name + r.town + r.route, r])).values()] : null
  const { verdict, reasons } = judge({ kind, ch, site, sponsorListed: !!listed?.length, today })

  const companies_house = ch.status === 'not_found'
    ? { status: 'not_found', via: ch.via, ...(ch.read ? { read: ch.read } : {}), candidates: ch.candidates }
    : { number: ch.number, name: ch.name, status: ch.status, created: ch.created ?? null, ...(ch.date && ch.status !== 'active' ? { dissolved_on: ch.date } : {}),
        sic: ch.sic ?? [], ...(ch.others ? { other_exact_matches: ch.others } : {}), found_by: ch.by, via: ch.via, read: ch.read }
  const verified = {
    checked_at: today, verdict, reasons, companies_house,
    site_names_company: site, ...(website ? { website } : {}),
    sponsor_licence: listed === null ? { listed: null, note: 'the register could not be read' } : listed.length ? { listed: true, routes: [...new Set(listed.map(r => r.route))], towns: [...new Set(listed.map(r => r.town))] } : { listed: false },
    by: 'hj source check (Plan 012)',
  }

  let written = false, note = null
  if (opts.write) {
    let target = entry
    if (!target && opts.add) {
      target = { name: query, kind: opts.add, relevance: 'core', why: opts.why ?? (opts.add === 'agency' ? 'recruitment agency' : 'employer'), status: verdict === 'fail' ? 'unverified' : 'active',
        website, careers_url: null, platform: 'unknown', board: null, feed_ok: false, uk_roles: null, uk_match: null, uk_tech_hiring: 'unclear', industry: opts.add === 'agency' ? 'staffing & recruiting' : null,
        employees: null, linkedin: null, origin: `hj source check ${today}`, evidence: `Added by hj source check on ${today}.`, watch: 'none', watched: false }
      data.employers.push(target)
    }
    if (target) {
      target.verified = verified
      if (verdict === 'fail') target.relevance = 'none'
      const errs = checkEmployers({ employers: [target] })
      if (errs.length) throw new Error(`hj source check: the entry would break employers.json: ${errs.join('; ')}`)
      const indent = (raw.match(/\n( +)"/) ?? [, '  '])[1].length
      writeFileSync(file, JSON.stringify(data, null, indent) + (raw.endsWith('\n') ? '\n' : ''))
      written = true
    } else note = `"${query}" is not in employers.json; nothing written (add it with --add employer|agency)`
  }
  return { query, kind, verdict, reasons, verified, written, ...(note ? { note } : {}), ...(entry ? { entry: entry.name } : {}) }
}

/** A short report for the command line. */
export function asSourceText(r) {
  const ch = r.verified.companies_house
  const lines = [`${r.query} (${r.kind}): ${r.verdict.toUpperCase()}`]
  for (const x of r.reasons) lines.push(`  - ${x}`)
  lines.push(ch.status === 'not_found' ? `  Companies House: not found (${ch.via})${ch.candidates?.length ? `; nearest: ${ch.candidates.join('; ')}` : ''}`
    : `  Companies House: ${ch.name} (${ch.number}), ${ch.status}${ch.created ? `, formed ${ch.created}` : ''}${ch.dissolved_on ? `, ended ${ch.dissolved_on}` : ''}${ch.sic?.length ? `, SIC ${ch.sic.join(' ')}` : ''} (${ch.via})`)
  lines.push(`  website names the company: ${r.verified.site_names_company === null ? 'not checked' : r.verified.site_names_company ? 'yes' : 'no'}`)
  const sp = r.verified.sponsor_licence
  lines.push(`  sponsor register: ${sp.listed === null ? 'not read' : sp.listed ? `listed (${sp.routes.join('; ')})` : 'not listed'}`)
  lines.push(r.written ? '  written to employers.json' : r.note ? `  ${r.note}` : '  not written (add --write)')
  return lines.join('\n')
}

/** The source URL a posting.md gives ("Source: <url>", "- Source: <url>", "**Source:** <url>"). */
export function postingUrl(text) { return String(text).match(/^[-*\s]*\**Source:?\**:?\s*(https?:\/\/\S+)/mi)?.[1] ?? null }
/** The date a posting.md says the posting went up or was updated, if it says one. */
export function postingDate(text) { return String(text).match(/\b(?:Updated|Published|Posted)(?: on)?:?\s*(\d{4}-\d{2}-\d{2})/i)?.[1] ?? null }

/**
 * Does a host match one of the registry's host entries? An entry is a plain host (its subdomains match too), a pattern
 * where `<board>`, `*` or a label part like `wd<N>` stands for one label, or several of those joined by " / ". Prose and
 * an entry whose host is one placeholder (`<employer careers host>/...`) match nothing: the host alone cannot tell.
 */
export function hostMatches(host, entry) {
  return String(entry).split(' / ').some((e) => {
    const h = e.trim().split('/')[0].replace(/^www\./, '')
    if (!h || /\s/.test(h.replace(/<[^>]*>/g, 'x')) || /^<[^>]*>$/.test(h)) return false
    if (!/[<*]/.test(h)) return host === h || host.endsWith('.' + h)
    const re = h.split('.').map((l) => l.replace(/<[^>]*>|\*/g, '\u0000').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\u0000/g, '[^.]+')).join('\\.')
    return new RegExp(`^${re}$`).test(host)
  })
}

/**
 * hj source posting <app_id>: the posting check on a saved posting.md (Plan 012 slice 3). The company and URL come
 * from the role's role/scored line when there is one, else from the options and the file. opts: company, url,
 * sourceKind, postedAt, tracedTo, today.
 */
export function checkSavedPosting(person, appId, opts = {}) {
  const file = join(person.applications, appId, 'posting.md')
  if (!existsSync(file)) throw new Error(`hj source posting: no posting.md for ${appId} (fit step 3 saves it)`)
  const text = readFileSync(file, 'utf8')
  const scored = existsSync(person.timeline) ? readTimeline(person.timeline).events.filter(e => e.app_id === appId && e.event === 'role/scored').at(-1) : null
  const url = opts.url ?? scored?.url ?? postingUrl(text)
  const company = opts.company ?? scored?.company ?? null
  const reg = JSON.parse(readFileSync(join(person.sites, 'registry.json'), 'utf8'))
  const employers = JSON.parse(readFileSync(join(person.sites, 'employers.json'), 'utf8')).employers
  const employer = company ? employers.find(e => normaliseName(e.name) === normaliseName(company)) : undefined
  const host = hostOf(url)
  const site = host ? reg.sites.find(s => s.hosts.some(h => hostMatches(host, h))) : null
  const own = employer && host && [hostOf(employer.website), hostOf(employer.careers_url)].filter(Boolean).some(h => host === h || host.endsWith('.' + h))
  const sourceKind = opts.sourceKind ?? (site ? site.kind : own ? 'company_careers' : employer?.kind === 'agency' ? 'agency' : 'unknown')
  const others = readdirSync(person.applications).filter(d => d !== appId && existsSync(join(person.applications, d, 'posting.md')))
    .map(d => ({ company: d.replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-')[0], text: readFileSync(join(person.applications, d, 'posting.md'), 'utf8') }))
  const r = checkPosting({ text, company: company ?? appId.replace(/^\d{4}-\d{2}-\d{2}-/, '').split('-')[0], sourceKind, employer, postedAt: opts.postedAt ?? postingDate(text),
    today: opts.today ?? new Date().toISOString().slice(0, 10), tracedTo: opts.tracedTo ?? null, others })
  return { app_id: appId, url, company, source_kind: sourceKind, employer_checked: employer?.verified?.verdict ?? null, ...r }
}

export function asPostingText(r) {
  const lines = [`${r.app_id}: ${r.verdict.toUpperCase()} (source ${r.source_kind}, trust ${r.trust}${r.employer_checked ? `, employer check ${r.employer_checked}` : ''})`]
  for (const e of r.evidence) lines.push(`  - ${e}`)
  if (r.verdict === 'plausible' && !r.rules.length) lines.push("  - not traced to the employer's own system: find the role there and pass --traced-to <url>")
  return lines.join('\n')
}

/**
 * Plan 014 S5: trace a saved role to the employer's own posting. Reads the page or board with the injected fetch,
 * compares the title (seniority words set aside) and the place with the latest role/scored line, and with `write`
 * appends one role/traced line through the normal append. A dry run reads and reports but writes nothing.
 */
export async function traceSavedPosting(person, appId, tracedTo, opts = {}) {
  if (!/^https?:\/\//.test(String(tracedTo ?? ''))) throw new Error("hj source posting: --traced-to needs the employer's own posting URL")
  const { events } = readTimeline(person.timeline)
  const scored = events.filter((e) => e.app_id === appId && e.event === 'role/scored').at(-1)
  if (!scored) throw new Error(`hj source posting: no role/scored line for ${appId}; the trace compares with the scored role`)
  const now = opts.now ?? new Date()
  const result = await tracePosting(scored, tracedTo, { fetchImpl: opts.fetchImpl ?? fetch, now })
  let written = false
  if (opts.write && !opts.dryRun) {
    const checked_at = result.checked_at
    const e = {
      ts: checked_at, event: 'role/traced', app_id: appId, campaign_id: person.campaign.id,
      model_revision: modelRevision(person.root), by: 'agent', model: opts.model ?? 'deepseek-flash',
      url: result.url, status: result.status, checked_at, ...(result.changes ? { changes: result.changes } : {}),
    }
    append(person.timeline, e, { campaignId: person.campaign.id })
    written = true
  }
  return { ...result, written, dry_run: !!opts.dryRun }
}
