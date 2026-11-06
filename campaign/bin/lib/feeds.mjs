// Public job feeds the watch tower reads (2026-11-05). No sign-in, no personal data sent.
// parse.<system>(raw, board, now) turns one feed's raw answer into
//   [{ id, title, location, url, published (ms or null) }], or null when the answer is not that feed.
// ATS.<system>(board) fetches and parses. Board formats are in campaign/sites/registry.json.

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
