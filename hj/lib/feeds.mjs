import { urlKey } from './watchinbox.mjs'
// Public job feeds the watch tower reads (2026-11-05). No sign-in, no personal data sent.
// parse.<system>(raw, board, now) turns one feed's raw answer into
//   [{ id, title, location, url, published (ms or null) }], or null when the answer is not that feed.
// ATS.<system>(board) fetches and parses. Board formats are in the shared site registry.

const HEADERS = {
  accept: 'application/json, application/rss+xml;q=0.9, */*;q=0.8',
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36',
}

const get = async (url, opts = {}, as = 'json') => {
  try {
    const r = await fetch(url, { ...opts, headers: { ...HEADERS, ...opts.headers }, signal: AbortSignal.timeout(20000) })
    if (!r.ok) return null
    return as === 'json' ? await r.json() : await r.text()
  } catch { return null }
}

const join = (...parts) => parts.filter(Boolean).join(', ')
const uniq = (a) => [...new Set(a.filter(Boolean))]
const loc = (places, remoteCountry) => uniq([...places, remoteCountry === undefined ? null : remoteCountry ? `Remote - ${remoteCountry}` : 'Remote']).join(' / ')
const time = (s) => (s ? Date.parse(s) || null : null)

export function workdayPosted(text, now = Date.now()) {
  if (!text) return null
  if (/today/i.test(text)) return now
  if (/yesterday/i.test(text)) return now - 864e5
  const m = /(\d+)(\+)?\s+days?/i.exec(text)
  return m ? now - (Number(m[1]) + (m[2] ? 1 : 0)) * 864e5 : null
}

const XML_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const xmlText = (s) => (s ?? '').replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, '$1')
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : XML_ENT[e] ?? m)).trim()
const tag = (xml, name) => xmlText(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml)?.[1])

export const parse = {
  ashby: (d) => d?.jobs?.map((j) => ({
    id: `ashby:${j.id}`, jobId: j.id, title: j.title, url: j.jobUrl, published: time(j.publishedAt),
    location: [j.location, ...(j.secondaryLocations || []).map((s) => s.location)].join(' / '),
  })) ?? null,

  greenhouse: (d) => d?.jobs?.map((j) => ({
    id: `gh:${j.id}`, title: j.title, url: j.absolute_url, location: j.location?.name || '',
    published: time(j.first_published || j.updated_at),
  })) ?? null,

  lever: (d) => (Array.isArray(d) ? d.map((j) => ({
    id: `lever:${j.id}`, title: j.text, url: j.hostedUrl, published: j.createdAt || null,
    location: [j.categories?.location, ...(j.categories?.allLocations || [])].filter(Boolean).join(' / '),
  })) : null),

  workable: (d) => (Array.isArray(d?.jobs) ? d.jobs.map((j) => {
    const places = (j.locations?.length ? j.locations : [j]).map((l) => join(l.city, l.country))
    const country = j.locations?.[0]?.country || j.country || null
    return { id: `workable:${j.shortcode}`, title: j.title, url: j.url || j.shortlink, published: time(j.published_on || j.created_at),
      location: loc(places, j.telecommuting ? country : undefined) }
  }) : null),

  pinpoint: (d) => (Array.isArray(d?.data) ? d.data.map((j) => ({
    id: `pinpoint:${j.id}`, title: j.title, url: j.url, published: null,
    location: loc([j.location?.name || j.location?.city], j.workplace_type === 'remote' ? null : undefined),
  })) : null),

  recruitee: (d) => (Array.isArray(d?.offers) ? d.offers.map((j) => {
    const places = (j.locations?.length ? j.locations : [j]).map((l) => join(l.city, l.country))
    return { id: `recruitee:${j.id}`, title: j.title, url: j.careers_url, published: time(j.published_at?.replace(' UTC', 'Z').replace(' ', 'T')),
      location: loc(places, j.remote ? (j.locations?.[0]?.country || j.country || null) : undefined) }
  }) : null),

  smartrecruiters: (d, board) => (Array.isArray(d?.content) ? d.content.map((j) => ({
    id: `sr:${j.id}`, title: j.name, url: `https://jobs.smartrecruiters.com/${board}/${j.id}`, published: time(j.releasedDate),
    location: loc([j.location?.fullLocation || join(j.location?.city, j.location?.country)],
      j.location?.remote ? (j.location?.fullLocation?.split(',').pop().trim() || null) : undefined),
  })) : null),

  bamboohr: (d, board) => (Array.isArray(d?.result) ? d.result.map((j) => {
    const country = j.atsLocation?.country || null
    const place = join(j.location?.city, j.location?.state) || join(j.atsLocation?.city, j.atsLocation?.state, country)
    return { id: `bamboohr:${board}:${j.id}`, title: j.jobOpeningName, url: `https://${board}.bamboohr.com/careers/${j.id}`, published: null,
      location: loc([place], j.isRemote ? country : undefined) }
  }) : null),

  teamtailor: (xml) => {
    if (typeof xml !== 'string' || !/<channel>/.test(xml)) return null
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const places = [...it.matchAll(/<tt:location>([\s\S]*?)<\/tt:location>/g)].map(([, l]) => ({ name: tag(l, 'tt:name'), country: tag(l, 'tt:country') }))
      const remote = /fully|remote/i.test(tag(it, 'remoteStatus'))
      return { id: `tt:${tag(it, 'guid') || tag(it, 'link')}`, title: tag(it, 'title'), url: tag(it, 'link'), published: time(tag(it, 'pubDate')),
        location: loc(places.map((p) => join(p.name, p.country)), remote ? (places[0]?.country || null) : undefined) }
    })
  },

  // board: "<host>/<tenant>/<site>", e.g. "osv-chegg.wd5/osv_chegg/Busuu" (tenant as the page writes it; site is case-sensitive)
  workday: (d, board, now = Date.now()) => {
    if (!Array.isArray(d?.jobPostings)) return null
    const [host, tenant, site] = String(board).split('/')
    return d.jobPostings.map((j) => {
      const ref = /_([A-Za-z]*\d+)(?:-\d+)?$/.exec(j.externalPath || '')?.[1] || j.externalPath
      const bullets = (j.bulletFields || []).filter((b) => b !== ref)
      return { id: `wd:${tenant}:${ref}`, title: j.title, url: `https://${host}.myworkdayjobs.com/${site}${j.externalPath}`,
        published: workdayPosted(j.postedOn, now),
        location: uniq([/^\d+ Locations$/i.test(j.locationsText || '') ? null : j.locationsText, ...bullets]).join(' / ') }
    })
  },
}

// Eploy careers sites (OCS Group at jobs.ocs.com, 2026-11-20). No feed: the results page lists 12 cards, newest
// first, and pages by ASP.NET postback. Each card gives the place, pay, hours and driving-licence field, so no
// vacancy page is opened. board: the host, e.g. "jobs.ocs.com".
const HTML_ENT = { ...XML_ENT, nbsp: ' ', pound: '£' }
const htmlText = (s) => s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '\n')
  .replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : HTML_ENT[e] ?? m))
  .split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean)
// The value after a label; list-view cards follow the label with a display label ending in a colon
// ("All Locations", "All Locations:"; Anabas: "Advertising Salary", "Salary Details:").
const after = (lines, label) => { let i = lines.indexOf(label); if (i < 0) return null; while (/:$/.test(lines[i + 1] ?? '')) i++; return lines[i + 1] ?? null }
const EPLOY_PAGER = 'ctl00$ContentContainer$ctl01$VacancyPager'

parse.eploy = (html, board) => {
  if (typeof html !== 'string') return null
  // Grid view (OCS) or list view (Anabas, Bidvest Noonan)
  const parts = html.split(/<div id="[^"]*_pnl(?:Grid|List)" class="vsr-(?:grid-job|job-big)">/).slice(1)
  if (!parts.length) return null
  return parts.map((card) => {
    const link = /<h2 class="vsr-job__title[^"]*">\s*<a[^>]*href="(\d+)\/([^"]+)"[^>]*>([\s\S]*?)<\/a>/.exec(card)
    if (!link) return null
    const lines = htmlText(card)
    const hours = Number.parseFloat(after(lines, 'Hours Per Week'))
    return {
      id: `eploy:${board}:${link[1]}`, title: htmlText(link[3]).join(' '), location: after(lines, 'All Locations') || '',
      url: `https://${board}/vacancies/${link[1]}/${link[2]}`, published: null,
      hours: Number.isFinite(hours) ? hours : null, pay: after(lines, 'Advertising Salary'), licence: after(lines, 'Is a Driving License Required?'),
    }
  }).filter(Boolean)
}

export function eployPostback(html, n) {
  const body = new URLSearchParams()
  for (const [, name, value] of String(html).matchAll(/<input type="hidden" name="(__[A-Z]+)"[^>]*?value="([^"]*)"/g)) body.set(name, value.replace(/&amp;/g, '&'))
  body.set('__EVENTTARGET', EPLOY_PAGER)
  body.set('__EVENTARGUMENT', String(n))
  return body
}

export function eployLastPage(html) {
  const pages = [...String(html).matchAll(/VacancyPager(?:&#39;|')\s*,\s*(?:&#39;|')(\d+)/g)].map((m) => Number(m[1]))
  return pages.length ? Math.max(...pages) : 1
}

// Read pages until one holds nothing new (opts.known: ids already seen) or the last page. 1.5 s between pages.
async function eployAll(board, opts = {}) {
  const url = `https://${board}/vacancies/vacancy-search-results.aspx`
  const known = opts.known || {}
  const cookies = new Map()
  const fetchPage = async (body) => {
    try {
      const r = await fetch(url, { method: body ? 'POST' : 'GET', body,
        headers: { ...HEADERS, accept: 'text/html', ...(body ? { 'content-type': 'application/x-www-form-urlencoded' } : {}),
          ...(cookies.size ? { cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; ') } : {}) },
        signal: AbortSignal.timeout(30000) })
      for (const c of r.headers.getSetCookie?.() || []) { const [kv] = c.split(';'); const i = kv.indexOf('='); cookies.set(kv.slice(0, i), kv.slice(i + 1)) }
      return r.ok ? await r.text() : null
    } catch { return null }
  }
  let html = await fetchPage()
  const first = parse.eploy(html, board)
  if (!first) return null
  const all = [...first]
  const last = Math.min(eployLastPage(html), opts.maxPages || 150)
  const anyKnown = Object.keys(known).length > 0
  for (let n = 2; n <= last; n++) {
    const prev = all.slice(-12)
    if (anyKnown && prev.every((j) => known[j.id])) break
    await new Promise((r) => setTimeout(r, opts.pauseMs ?? 1500))
    let jobs = null
    for (let attempt = 1; attempt <= 2 && !jobs?.length; attempt++) {
      if (attempt > 1) await new Promise((r) => setTimeout(r, opts.retryMs ?? 5000))
      const next = await fetchPage(eployPostback(html, n))
      jobs = parse.eploy(next, board)
      if (jobs?.length) html = next
    }
    if (!jobs?.length) { all.stopped = `page ${n} of ${last} gave no results twice; stopped after ${all.length} roles`; break }
    all.push(...jobs)
  }
  all.pages = last
  return all
}

// Rules a source can add beyond title and place: a minimum of hours a week (unknown hours stay in, assess reads the
// advert) and dropping roles that need a driving licence the person does not hold.
export function keepJob(f, j) {
  if (f.min_hours && j.hours != null && j.hours < f.min_hours) return false
  if (f.drop_driving_licence && j.licence && /required/i.test(j.licence) && !/not required/i.test(j.licence)) return false
  return true
}

const workdayAll = async (board) => {
  const [host, tenant, site] = String(board).split('/')
  const url = `https://${host}.myworkdayjobs.com/wday/cxs/${tenant}/${site}/jobs`
  const page = (offset) => get(url, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: '' }) })
  const first = await page(0)
  if (!first) return null
  const all = [...(first.jobPostings || [])]
  for (let off = 20; off < Math.min(first.total || 0, 200); off += 20) all.push(...((await page(off))?.jobPostings || []))
  return { jobPostings: all }
}

export const ATS = {
  ashby: async (b) => parse.ashby(await get(`https://api.ashbyhq.com/posting-api/job-board/${b}`)),
  greenhouse: async (b) => parse.greenhouse(await get(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs`)),
  lever: async (b) => parse.lever((await get(`https://api.lever.co/v0/postings/${b}?mode=json`)) || (await get(`https://api.eu.lever.co/v0/postings/${b}?mode=json`))),
  workable: async (b) => parse.workable(await get(`https://apply.workable.com/api/v1/widget/accounts/${b}`)),
  pinpoint: async (b) => parse.pinpoint(await get(`https://${b}.pinpointhq.com/postings.json`)),
  recruitee: async (b) => parse.recruitee(await get(`https://${b}.recruitee.com/api/offers/`)),
  smartrecruiters: async (b) => parse.smartrecruiters(await get(`https://api.smartrecruiters.com/v1/companies/${b}/postings?limit=100`), b),
  bamboohr: async (b) => parse.bamboohr(await get(`https://${b}.bamboohr.com/careers/list`), b),
  // board: a Teamtailor subdomain ("paysend") or the employer's own careers host ("careers.gumtree.com")
  teamtailor: async (b) => parse.teamtailor(await get(`https://${b.includes('.') ? b : `${b}.teamtailor.com`}/jobs.rss`, {}, 'text')),
  workday: async (b) => parse.workday(await workdayAll(b), b),
  eploy: async (b, opts) => eployAll(b, opts),
}

// The watch tower's filters (sources.json "filters"). A location is split on "/" (our join) and ";" (Greenhouse's
// list of places), not on "|" (Grafana writes "Central US | Remote"). One part is enough: a UK place, or a remote
// part that names no other country or US state.
export function matcher(f) {
  const rx = (s) => new RegExp(s, 'i')
  const inc = rx(f.title_include), exc = rx(f.title_exclude)
  const uk = rx(f.location_include), remote = rx(f.remote || 'Remote'), notUk = rx(f.remote_not_uk || '(?!)')
  return {
    title: (t) => inc.test(t) && !exc.test(t),
    location: (l) => String(l || '').split(/\s*[/;]\s*/).some((p) => uk.test(p) || (remote.test(p) && !notUk.test(p))),
  }
}

// Run fn over items, at most n at a time, keeping the order of results.
export async function mapLimit(items, n, fn) {
  const out = new Array(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i) }
  }))
  return out
}

// From the timeline's text, a lookup: a posting address to "already in the timeline: <app_id>, <latest event> (<verdict>)",
// or null. Addresses match without the scheme and, for Eploy, without the slug after the vacancy id. A
// timeline/corrected line's "set" changes the verdict it corrects.
export function timelineIndex(text) {
  // Plan 042 watch fix: the shared URL key, with the Eploy vacancy slug still removed after the id.
  const key = (u) => { const k = urlKey(u); return k ? k.replace(/\/vacancies\/(\d+)\/.*$/, '/vacancies/$1') : null }
  const byUrl = new Map(), state = new Map()
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue
    let e; try { e = JSON.parse(line) } catch { continue }
    if (e.url) byUrl.set(key(e.url), e.app_id)
    const was = state.get(e.app_id) || {}
    state.set(e.app_id, e.event === 'timeline/corrected' ? { ...was, ...(e.set || {}) } : { ...was, event: e.event, ...(e.verdict ? { verdict: e.verdict } : {}) })
  }
  return (url) => {
    const app = byUrl.get(key(url))
    if (!app) return null
    const s = state.get(app)
    return `already in the timeline: ${app}, ${s.event}${s.verdict ? ` (${s.verdict})` : ''}`
  }
}
