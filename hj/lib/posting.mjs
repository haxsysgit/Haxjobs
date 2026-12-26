// Plan 013.5: save a posting the one checked way (the 20:00 watch tower of 2026-11-26 wrote ten posting.md files with a
// one-off script, because no command did it). Postings disappear, so fit saves each one before reading it: the URL, the
// day, how it was read, and the text as the employer wrote it. A careers system with a public posting API (Ashby,
// Greenhouse, Lever, SmartRecruiters) is read through it; any other page by its job data (JSON-LD JobPosting) or its
// text. A page drawn by script gives too little text: the command refuses and the agent reads it in the browser and
// passes the text with --file.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { paths } from './root.mjs'

const APP_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/
export const MIN_CHARS = 300
const UA = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', pound: '£', euro: '€', bull: '•', middot: '·' }
export const decode = (s) => String(s ?? '').replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10); return Number.isFinite(n) ? String.fromCodePoint(n) : m }
  return ENTITIES[e.toLowerCase()] ?? m
})

/** HTML to plain text with its paragraphs and list items kept as lines; the wording is unchanged. */
export function htmlToText(html) {
  let s = String(html ?? '')
  // An API may send its HTML escaped (Greenhouse "content").
  if (!/<[a-z]/i.test(s) && /&lt;[a-z]/i.test(s)) s = decode(s)
  s = s.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|template|iframe|head)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<\/li>/gi, '').replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(?:p|div|section|article|ul|ol|li|h[1-6]|tr|table|header|footer|main|aside|nav|dl|dt|dd|blockquote|form|fieldset)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '')
  return decode(s).split('\n').map((l) => l.replace(/[ \t ]+/g, ' ').trim()).filter((l, i, a) => l || (a[i - 1] ?? '') !== '')
    .join('\n').replace(/\n{3,}/g, '\n\n').replace(/^- \n/gm, '').trim()
}

/** The JobPosting in a page's JSON-LD, if it has one (Teamtailor, Eploy, Workable, many careers pages). */
export function jobPostingLd(html) {
  for (const m of String(html ?? '').matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data
    try { data = JSON.parse(m[1].trim()) } catch { continue }
    const all = [data, ...(Array.isArray(data) ? data : []), ...(data?.['@graph'] ?? [])].flat()
    const job = all.find((x) => x && [x['@type']].flat().includes('JobPosting'))
    if (job) return job
  }
  return null
}

const place = (loc) => [loc].flat().filter(Boolean).map((l) => {
  const a = l.address ?? l
  return typeof a === 'string' ? a : [a.streetAddress, a.addressLocality, a.addressRegion, a.postalCode, a.addressCountry?.name ?? a.addressCountry].filter((x) => typeof x === 'string' && x).join(', ')
}).filter(Boolean).join('; ')
const pay = (b) => {
  if (!b) return ''
  const v = b.value ?? {}
  const amount = v.minValue != null && v.maxValue != null && v.minValue !== v.maxValue ? `${v.minValue} to ${v.maxValue}` : (v.value ?? v.minValue ?? v.maxValue ?? '')
  return amount === '' ? '' : `${b.currency ?? ''} ${amount}${v.unitText ? ` per ${String(v.unitText).toLowerCase()}` : ''}`.trim()
}

/** A JobPosting as lines: the facts the employer gave as data, then its description. */
export function ldText(job) {
  const head = [
    job.title && `Title: ${decode(job.title)}`,
    job.hiringOrganization?.name && `Employer: ${decode(job.hiringOrganization.name)}`,
    place(job.jobLocation) && `Location: ${place(job.jobLocation)}`,
    job.jobLocationType && `Location type: ${job.jobLocationType}`,
    job.employmentType && `Employment type: ${[job.employmentType].flat().join(', ')}`,
    pay(job.baseSalary) && `Pay: ${pay(job.baseSalary)}`,
    job.datePosted && `Posted: ${job.datePosted}`,
    job.validThrough && `Closes: ${job.validThrough}`,
  ].filter(Boolean)
  return `${head.join('\n')}\n\n${htmlToText(job.description ?? '')}`.trim()
}

/** The public posting API of a careers system, for a posting URL on it, or null. */
export function postingApi(url) {
  let u
  try { u = new URL(url) } catch { return null }
  const host = u.hostname.toLowerCase(), parts = u.pathname.split('/').filter(Boolean)
  if (host === 'jobs.ashbyhq.com' && parts[1]) {
    const [board, id] = parts
    return { how: 'Ashby posting API', api: `https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`,
      pick: (j) => { const p = (j.jobs ?? []).find((x) => x.id === id); return p && [`Title: ${p.title}`, p.location && `Location: ${p.location}`, p.workplaceType && `Workplace: ${p.workplaceType}`, p.employmentType && `Employment type: ${p.employmentType}`, p.compensation?.compensationTierSummary && `Pay: ${p.compensation.compensationTierSummary}`, '', p.descriptionPlain ?? htmlToText(p.descriptionHtml)].filter((x) => x !== undefined && x !== null && x !== false).join('\n') } }
  }
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const i = parts.indexOf('jobs')
    const board = parts[0] === 'embed' ? u.searchParams.get('for') : parts[0], id = i >= 0 ? parts[i + 1] : u.searchParams.get('token')
    if (board && id) return { how: 'Greenhouse job board API', api: `https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?pay_transparency=true`,
      pick: (j) => j?.title && [`Title: ${j.title}`, j.location?.name && `Location: ${j.location.name}`, ...(j.pay_input_ranges ?? []).map((r) => `Pay: ${r.currency_type ?? ''} ${(r.min_cents ?? 0) / 100} to ${(r.max_cents ?? 0) / 100}`), '', htmlToText(j.content)].filter((x) => x !== undefined && x !== null && x !== false).join('\n') }
  }
  if (/(^|\.)lever\.co$/.test(host) && parts[1]) {
    const eu = host.includes('.eu.')
    return { how: 'Lever postings API', api: `https://api${eu ? '.eu' : ''}.lever.co/v0/postings/${parts[0]}/${parts[1]}`,
      pick: (j) => j?.text && [`Title: ${j.text}`, j.categories?.location && `Location: ${j.categories.location}`, j.categories?.commitment && `Commitment: ${j.categories.commitment}`, j.workplaceType && `Workplace: ${j.workplaceType}`, '', j.descriptionPlain ?? htmlToText(j.description),
        ...(j.lists ?? []).flatMap((l) => ['', decode(l.text), htmlToText(l.content)]), '', j.additionalPlain ?? htmlToText(j.additional ?? '')].filter((x) => x !== undefined && x !== null && x !== false).join('\n').trim() }
  }
  if (host === 'jobs.smartrecruiters.com' && parts[1]) {
    const id = parts[1].split('-')[0]
    return { how: 'SmartRecruiters postings API', api: `https://api.smartrecruiters.com/v1/companies/${parts[0]}/postings/${id}`,
      pick: (j) => j?.name && [`Title: ${j.name}`, j.company?.name && `Employer: ${j.company.name}`, j.location && `Location: ${[j.location.city, j.location.region, j.location.country].filter(Boolean).join(', ')}${j.location.remote ? ' (remote)' : ''}`, j.typeOfEmployment?.label && `Employment type: ${j.typeOfEmployment.label}`, '',
        ...Object.values(j.jobAd?.sections ?? {}).filter((x) => x?.text).flatMap((x) => [x.title ? decode(x.title) : null, htmlToText(x.text), ''])].filter((x) => x !== undefined && x !== null && x !== false).join('\n').trim() }
  }
  return null
}

/** The careers-system board and posting id a URL names, or null when it names no known board (Plan 014 S5). */
export function postingBoard(url) {
  let u
  try { u = new URL(url) } catch { return null }
  const host = u.hostname.toLowerCase(), parts = u.pathname.split('/').filter(Boolean)
  if (host === 'jobs.ashbyhq.com' && parts[0]) return { system: 'ashby', board: parts[0], id: parts[1] ?? null }
  if (/(^|\.)lever\.co$/.test(host) && parts[0]) return { system: 'lever', board: parts[0], id: parts[1] ?? null, eu: host.includes('.eu.') }
  if (/(^|\.)greenhouse\.io$/.test(host)) {
    const i = parts.indexOf('jobs')
    const board = parts[0] === 'embed' ? u.searchParams.get('for') : parts[0]
    const id = i >= 0 ? parts[i + 1] : u.searchParams.get('token')
    if (board) return { system: 'greenhouse', board, id: id ?? null }
  }
  if (host === 'jobs.smartrecruiters.com' && parts[0]) return { system: 'smartrecruiters', board: parts[0], id: parts[1] ? parts[1].split('-')[0] : null }
  return null
}

async function getJson(fetchImpl, url) {
  const res = await fetchImpl(url, { headers: { 'user-agent': UA, accept: 'application/json' }, redirect: 'follow', signal: AbortSignal.timeout(20e3) })
  if (res.status === 404 || res.status === 410) return null
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return res.json()
}

/**
 * The postings on the employer's board, for a URL on a careers system with a public list API, or null when the URL
 * names no such board. A 404 means no postings. Used by the trace, which compares titles and places (Plan 014 S5).
 */
export async function listPostings(url, { fetchImpl = fetch } = {}) {
  const b = postingBoard(url)
  if (!b) return null
  if (b.system === 'lever') {
    const data = await getJson(fetchImpl, `https://api${b.eu ? '.eu' : ''}.lever.co/v0/postings/${b.board}?mode=json`)
    return Array.isArray(data) ? data.map((j) => ({ id: j.id, title: j.text, location: j.categories?.location ?? null, url: j.hostedUrl ?? null, published: j.createdAt ? new Date(j.createdAt).toISOString() : null })) : []
  }
  if (b.system === 'ashby') {
    const data = await getJson(fetchImpl, `https://api.ashbyhq.com/posting-api/job-board/${b.board}`)
    return Array.isArray(data?.jobs) ? data.jobs.map((j) => ({ id: j.id, title: j.title, location: j.location ?? null, url: j.jobUrl ?? null, published: j.publishedAt ?? j.publishedDate ?? null })) : []
  }
  if (b.system === 'greenhouse') {
    const data = await getJson(fetchImpl, `https://boards-api.greenhouse.io/v1/boards/${b.board}/jobs`)
    return Array.isArray(data?.jobs) ? data.jobs.map((j) => ({ id: String(j.id), title: j.title, location: j.location?.name ?? null, url: j.absolute_url ?? null, published: j.first_published ?? j.updated_at ?? null })) : []
  }
  if (b.system === 'smartrecruiters') {
    const data = await getJson(fetchImpl, `https://api.smartrecruiters.com/v1/companies/${b.board}/postings?limit=100`)
    return Array.isArray(data?.content) ? data.content.map((j) => ({ id: j.id, title: j.name, location: [j.location?.city, j.location?.country].filter(Boolean).join(', ') || null, url: `https://jobs.smartrecruiters.com/${b.board}/${j.id}` })) : []
  }
  return null
}

async function get(fetchImpl, url, kind) {
  let res
  try { res = await fetchImpl(url, { headers: { 'user-agent': UA, accept: kind === 'json' ? 'application/json' : 'text/html,*/*' }, redirect: 'follow', signal: AbortSignal.timeout(20e3) }) }
  catch (err) { throw new Error(`posting save: ${new URL(url).hostname} did not answer (${err.name === 'TimeoutError' ? 'no answer in 20 seconds' : err.message}); try again later, or read the page in the browser and pass the text with --file`) }
  if (!res.ok) throw new Error(`${url} answered ${res.status}`)
  return kind === 'json' ? res.json() : res.text()
}

/** Reads a posting from its URL: its careers system's API, else the page's job data, else the page's text. */
export async function readPosting(url, { fetchImpl = fetch } = {}) {
  const api = postingApi(url)
  if (api) {
    try {
      const text = api.pick(await get(fetchImpl, api.api, 'json'))
      if (text && text.length >= MIN_CHARS) return { text, how: api.how }
    } catch { /* fall back to the page itself */ }
  }
  const html = await get(fetchImpl, url, 'html')
  const job = jobPostingLd(html)
  if (job && htmlToText(job.description ?? '').length >= MIN_CHARS) return { text: ldText(job), how: "the page's job data (JSON-LD)" }
  const body = html.match(/<body\b[^>]*>([\s\S]*)<\/body>/i)?.[1] ?? html
  const title = decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '').replace(/\s+/g, ' ').trim()
  const text = `${title ? `Title: ${title}\n\n` : ''}${htmlToText(body.replace(/<(nav|footer|header)\b[\s\S]*?<\/\1>/gi, ''))}`.trim()
  return { text, how: "the page's text" }
}

/**
 * Writes `<applications>/<app_id>/posting.md`: source, the day, how it was read, then the text. A saved posting is kept:
 * with `force` the old one is moved aside to posting.<time>.md first, never lost. Text under 300 characters is refused,
 * because a page drawn by script shows only its frame to a plain read.
 */
export async function savePosting(root, appId, { url, text = null, how = null, force = false, dryRun = false, fetchImpl = fetch, now = new Date() } = {}) {
  if (!APP_ID.test(appId ?? '')) throw new Error('posting save: app_id must look like YYYY-MM-DD-company-role')
  if (!/^https?:\/\//.test(url ?? '')) throw new Error('posting save: --url <the posting URL> is required (it goes on the Source line)')
  const dir = join(paths(root).applications, appId)
  const file = join(dir, 'posting.md')
  if (existsSync(file) && !force) throw new Error(`posting save: ${appId} already has a saved posting; postings disappear, so the first copy is kept (pass --force to move it aside and save again)`)
  const read = text != null ? { text: String(text).trim(), how: how ?? 'text read in the browser' } : await readPosting(url, { fetchImpl })
  if (read.text.length < MIN_CHARS) throw new Error(`posting save: only ${read.text.length} characters came back (${read.how}); the page is probably drawn by script (Ashby, Workday). Read it in the browser (page_text) and pass the text with --file`)
  const day = now.toISOString().slice(0, 10)
  const body = `# Posting\n\nSource: ${url}\nFetched: ${day} (${read.how}; wording unchanged)\n\n---\n\n${read.text}\n`
  if (!dryRun) {
    mkdirSync(dir, { recursive: true })
    if (existsSync(file)) renameSync(file, join(dir, `posting.${now.toISOString().replace(/[:.]/g, '-')}.md`))
    writeFileSync(file, body)
  }
  return { file, app_id: appId, how: read.how, chars: read.text.length, dry_run: dryRun, first_lines: read.text.split('\n').filter(Boolean).slice(0, 3), seen_as: seenAs(root, url, appId) }
}

/** Other role folders whose saved posting has the same URL (case, a trailing slash and the query ignored): the role may
 * already be applied for under another id (an employer can list the same vacancy twice). */
export function seenAs(root, url, appId) {
  const key = (u) => String(u ?? '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '')
  const want = key(url)
  const apps = paths(root).applications
  if (!existsSync(apps)) return []
  const out = []
  for (const id of readdirSync(apps).sort()) {
    if (id === appId) continue
    const f = join(apps, id, 'posting.md')
    if (!existsSync(f)) continue
    const m = readFileSync(f, 'utf8').match(/^Source: (\S+)/m)
    if (m && key(m[1]) === want) out.push(id)
  }
  return out
}
