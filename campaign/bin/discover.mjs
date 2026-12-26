#!/usr/bin/env node
// Plan 015 Part B: the board sweep, and Plan 014 S7: public contract award notices. Reads the boards nobody picked on the careers systems the watch tower already reads.
//   node campaign/bin/discover.mjs boards [--ats ashby,greenhouse] [--crawl CC-MAIN-2026-47] [--from <file of urls>]
//        list every board Common Crawl knows on each system into campaign/watch/boards.json; --from adds the boards named
//        by careers addresses in a file (Google site: results, a list someone sent), each marked with where it came from
//   node campaign/bin/discover.mjs sweep [--ats ashby] [--limit <n>] [--dry-run]
//        read every listed board not already in sources.json, and write new roles to today's inbox (found via sweep:<ats>)
//   node campaign/bin/discover.mjs workable [--dry-run]     Workable's job search (found via board:workable)
//   node campaign/bin/discover.mjs hn [--dry-run]           the latest Hacker News "Who is hiring" (found via board:hn)
//   node campaign/bin/discover.mjs traverse [<id> ...] [--limit <n>] [--refilter] [--dry-run]
//        read each sitemap-jsonld site in campaign/watch/careers-sites.json (an employer's own careers site that
//        publishes a sitemap and schema.org JobPostings), follow a sitemap index one level, fetch the new job pages and
//        write the roles that fit to today's inbox (found via traverse:<id>); a browser site is named, not read. Every
//        posting read is kept as public job data in careers-postings.json; the titles kept are the person's own profiles'
//        (profiles.json covers) or the watch tower's career filter. --refilter runs that filter again over the stored
//        postings with no network, after a profile changes
//   node campaign/bin/discover.mjs notices [--days <n>] [--dry-run]
//        read the last days of public contract award notices from Contracts Finder and Find a Tender, keep the winners
//        whose CPV or title matches a query in campaign/watch/notices.json and whose place fits (that file's places
//        expression, else the watch filter), and write them to today's inbox as employers to watch (found via
//        notice:<source>); notices already in campaign/watch/notices-seen.json are dropped
//   node campaign/bin/discover.mjs recon plan              the searches due now, numbered, inside today's budget
//   node campaign/bin/discover.mjs recon record <question id> --search "<query>"
//        [--found "<name>|<url>|<kind>|<note>" ...] --by agent|owner --model <id> [--dry-run]
//        append one recorded search to recon-runs.jsonl; refuses an unknown question, a search not listed under it,
//        or one beyond today's budget. A search that found nothing is a line with found: [].
//   node campaign/bin/discover.mjs recon found [--since YYYY-MM-DD]
//        every name found so far, and its next step: on file, or the source check and probe for a new employer
//   node campaign/bin/discover.mjs probe <careers url>     read an employer's sitemaps and job pages and suggest a
//        careers-sites.json entry for it; writes nothing
//   node campaign/bin/discover.mjs all [--dry-run]          boards when the list is older than a week, then the others
// Settings in campaign/watch/sweep.json, campaign/watch/careers-sites.json and campaign/watch/notices.json. Public pages
// and APIs only; nothing is applied for or sent.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ATS, mapLimit, matcher, timelineIndex } from './lib/feeds.mjs'
import { checkListing } from './lib/posting.mjs'
import { SYSTEMS, boardFromUrl, boardsFromCdx, cdxUrl, placeOk, pickNew, workableSearchRows, hnRows, inboxSection, AGENT_TITLE, notAnAgentRole } from './lib/discover.mjs'
import { parseSitemap, jobPosting, blocked, checkSites, keepPosting, probe, profileTitleMatcher, postingRecord, fromRecord } from './lib/careers.mjs'
import { releasesOf, noticeOf, noticeKey, matchQueries, placeOk as noticePlaceOk, checkNotices, noticeSection, awardedSince } from './lib/notices.mjs'
import { checkRecon, plan as reconPlan, foundSoFar, runLine, nextStep } from './lib/recon.mjs'
import { mergeWatchInbox } from '../../hj/lib/watchinbox.mjs'
import { readPlace } from '../../hj/lib/place.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const personCountry = (() => { try { return readPlace(root).country } catch { return null } })()
const dir = join(root, 'campaign/watch')
// A temp folder holding recon.json and recon-runs.jsonl lets the record command be tested without touching the real
// files; the real run leaves it unset.
const reconDir = process.env.HJ_RECON_DIR ?? dir
const F = { sources: join(dir, 'sources.json'), sweep: join(dir, 'sweep.json'), boards: join(dir, 'boards.json'), seen: join(dir, 'sweep-seen.json'), careers: join(dir, 'careers-sites.json'), careersStore: join(dir, 'careers-postings.json'), notices: join(dir, 'notices.json'), noticesSeen: join(dir, 'notices-seen.json'), recon: join(reconDir, 'recon.json'), reconRuns: join(reconDir, 'recon-runs.jsonl') }
const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)
const [cmd, ...rest] = process.argv.slice(2)
const flag = (k) => rest.includes(`--${k}`)
const opt = (k) => (rest.includes(`--${k}`) ? rest[rest.indexOf(`--${k}`) + 1] : null)
const opts = (k) => rest.flatMap((v, i) => (v === `--${k}` ? [rest[i + 1]] : []))
const dry = flag('dry-run')
// The arguments that are not flags: site ids for traverse, the address for probe. A flag's value ("--limit 400") is not
// one of them.
const positional = () => {
  const out = []
  for (let i = 0; i < rest.length; i++) {
    if (rest[i] === '--limit') { i++; continue }
    if (!rest[i].startsWith('--')) out.push(rest[i])
  }
  return out
}
const now = Date.now()
const conf = load(F.sweep, {})
const sources = load(F.sources, { filters: {}, companies: [] })
const notAJob = new RegExp(conf.title_exclude_more ?? '(?!)', 'i')
const watchTitle = matcher(sources.filters).title
// A title that names another country is that country's role whatever its location says ("AI Training - Sacramento, US").
const abroad = new RegExp(sources.filters.remote_not_uk ?? '(?!)', 'i')
const title = (t) => watchTitle(t) && !notAJob.test(t) && !notAnAgentRole(t) && !abroad.test(t), place = placeOk(sources.filters)
const UA = { 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36', accept: 'application/json, text/plain, */*' }
const HTML_HEADERS = { ...UA, accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8' }
// Common Crawl's index answers 502 or 503 at busy times: up to five tries, waiting longer each time.
const get = async (url, as = 'json', tries = /commoncrawl/.test(url) ? 5 : 3) => {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(30000) })
      if (r.ok) return as === 'json' ? await r.json() : await r.text()
      if (r.status < 500 && r.status !== 429) return null
    } catch { /* retried */ }
    if (i < tries - 1) await new Promise((s) => setTimeout(s, (/commoncrawl/.test(url) ? 6000 : 2000) * (i + 1)))
  }
  return null
}
// A board's remembered ids are kept short (the last 12 characters of a role id) so a first read of thousands of boards
// stays a few megabytes.
const short = (id) => String(id).slice(-12)
const seenAll = load(F.seen, {})
const known = (key) => new Set((seenAll[key] ?? []).map(String))
const remember = (key, ids) => { seenAll[key] = [...new Set([...(seenAll[key] ?? []), ...ids.map(short)])] }
const asKnown = (key) => { const s = known(key); return { has: (id) => s.has(short(id)) } }

const employers = load(join(root, 'campaign/sites/employers.json'), { employers: [] }).employers
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const timelineFile = join(root, 'campaign/timeline.jsonl')
const knownRole = timelineIndex(existsSync(timelineFile) ? readFileSync(timelineFile, 'utf8') : '')
const today = new Date(now).toISOString().slice(0, 10)
function annotate(j) {
  const employer = employers.find((e) => (e.board && norm(e.board) === norm(j.board ?? j.company)) || norm(e.name) === norm(j.company))
  const r = checkListing({ company: j.company, employer, sourceKind: j.sourceKind ?? 'ats', postedAt: j.published ? new Date(j.published).toISOString().slice(0, 10) : null, today })
  return { ...j, source: r.verdict === 'verified' ? 'verified' : `${r.verdict.toUpperCase()} (${r.evidence.join('; ') || 'employer not checked yet'})`, known: knownRole(j.url) }
}
const atIso = () => new Date(now).toISOString().replace(/\.\d{3}Z$/, 'Z')
function inboxRolesOf(rows, source = null) {
  return rows.map((r) => ({
    app_id: null,
    company: r.company ?? null,
    role: r.title ?? r.role ?? null,
    url: r.url ?? null,
    place: r.location ?? r.place ?? null,
    pay: r.pay ?? (Array.isArray(r.extra) ? r.extra[0] ?? null : null),
    hours: r.hours ?? (Array.isArray(r.extra) ? r.extra[1] ?? null : null),
    first_look: 'fits',
    note: r.contact ? `contact ${r.contact}` : (r.known ? `already in the timeline: ${r.known}` : ''),
    source: typeof source === 'function' ? source(r) : (source ?? r.found_via ?? null),
  }))
}
function emit(heading, rows, meta = {}) {
  const section = inboxSection(`${new Date(now).toISOString()} (${heading})`, rows)
  if (dry) { process.stdout.write(section); return }
  mkdirSync(join(dir, 'inbox'), { recursive: true })
  appendFileSync(join(dir, 'inbox', `${today}.md`), section)
  // Plan 032 S4: the day's JSON inbox beside the markdown, merged so watch, traverse, sweep and notices share a day.
  mergeWatchInbox(root, {
    day: today,
    run: meta.run ?? null,
    at: atIso(),
    read: meta.read ?? {},
    roles: inboxRolesOf(rows, meta.source ?? null),
    dropped: meta.dropped ?? [],
  })
}
function write(heading, rows, meta = {}) {
  emit(heading, rows.map(annotate), meta)
  if (!dry) writeFileSync(F.seen, JSON.stringify(seenAll) + '\n')
}

async function latestCrawl() {
  const c = await get('https://index.commoncrawl.org/collinfo.json')
  return c?.[0]?.id ?? null
}

// boards.json keeps each system's boards grouped by where they came from ({ via, added, slugs }), one group per line of
// slugs, so ten thousand boards stay a small file; in memory a board is boards[ats][slug] = { via, added }.
function readBoards() {
  const raw = load(F.boards, null)
  if (!raw) return null
  const boards = {}
  for (const [ats, groups] of Object.entries(raw.boards ?? {})) {
    boards[ats] = {}
    for (const g of Array.isArray(groups) ? groups : []) for (const slug of g.slugs ?? []) boards[ats][slug] = { via: g.via, added: g.added }
  }
  return { ...raw, boards }
}
function saveBoards(list) {
  const boards = {}
  for (const [ats, map] of Object.entries(list.boards)) {
    const groups = new Map()
    for (const [slug, b] of Object.entries(map).sort(([a], [b]) => (a < b ? -1 : 1))) {
      const k = `${b.via}|${b.added}`
      if (!groups.has(k)) groups.set(k, { via: b.via, added: b.added, slugs: [] })
      groups.get(k).slugs.push(slug)
    }
    boards[ats] = [...groups.values()]
  }
  writeFileSync(F.boards, JSON.stringify({ ...list, boards }, null, 1).replace(/"slugs": \[\n\s+([\s\S]*?)\n\s+\]/g, (m, inner) => `"slugs": [${inner.replace(/\n\s+/g, ' ')}]`) + '\n')
}

async function boards() {
  const list = readBoards() ?? ({ about: 'Plan 015 Part B: every board the sweep reads, per careers system, with where it was found (commoncrawl or a file of addresses). Built by campaign/bin/discover.mjs boards; the watch tower\'s own boards (sources.json) are skipped at sweep time.', boards: {} })
  for (const ats of Object.keys(SYSTEMS)) list.boards[ats] ??= {}
  const from = opt('from')
  if (from) {
    let added = 0
    for (const u of readFileSync(from, 'utf8').match(/https?:\/\/[^\s"'<>|)]+/g) ?? []) {
      const b = boardFromUrl(u)
      if (b && !list.boards[b.ats][b.slug]) { list.boards[b.ats][b.slug] = { via: `file:${from.split('/').pop()}`, added: today }; added++ }
    }
    console.log(`${added} boards added from ${from}`)
  } else {
    const crawl = opt('crawl') ?? (await latestCrawl())
    if (!crawl) { console.error('Common Crawl did not say which crawl is latest; pass --crawl CC-MAIN-YYYY-WW'); process.exit(1) }
    const systems = opt('ats') ? opt('ats').split(',') : conf.systems ?? Object.keys(SYSTEMS)
    for (const ats of systems) {
      let found = 0, failed = 0
      for (const host of SYSTEMS[ats].hosts) {
        const pages = (await get(cdxUrl(crawl, host, 0).replace(/&fl=url&page=0$/, '&showNumPages=true')))?.pages ?? 0
        if (!pages) { failed++; console.log(`${ats} ${host}: Common Crawl gave no page count (it sometimes answers 502; run again later)`); continue }
        for (let p = 0; p < pages; p++) {
          const t = await get(cdxUrl(crawl, host, p), 'text')
          if (!t) { failed++; continue }
          for (const slug of boardsFromCdx(t, ats)) if (!list.boards[ats][slug]) { list.boards[ats][slug] = { via: `commoncrawl:${crawl}`, added: today }; found++ }
        }
      }
      console.log(`${ats}: ${found} boards added (${Object.keys(list.boards[ats]).length} listed)${failed ? `, ${failed} index pages unread` : ''}`)
    }
    list.crawl = crawl
  }
  list.updated = new Date(now).toISOString()
  if (!dry) saveBoards(list)
}

async function sweep() {
  const list = readBoards()
  if (!list) { console.error('no boards listed yet: run node campaign/bin/discover.mjs boards'); process.exit(1) }
  const watched = new Set(sources.companies.map((c) => `${c.ats}:${String(c.slug).toLowerCase()}`))
  const systems = opt('ats') ? opt('ats').split(',') : conf.systems ?? Object.keys(SYSTEMS)
  // Common Crawl lists some boards twice in different case; the systems read them alike.
  const once = new Set()
  let todo = systems.flatMap((ats) => Object.keys(list.boards[ats] ?? {}).filter((slug) => !watched.has(`${ats}:${slug.toLowerCase()}`))
    .filter((slug) => !once.has(`${ats}:${slug.toLowerCase()}`) && once.add(`${ats}:${slug.toLowerCase()}`)).map((slug) => ({ ats, slug })))
  if (opt('limit')) todo = todo.slice(0, Number(opt('limit')))
  const report = []
  let read = 0, withRoles = 0, unread = 0, firsts = 0
  // A board that does not answer is tried once more at the end, two at a time: a system that slows a fast reader down
  // (the second sweep of 2026-11-27 read 800 boards fewer than the first) answers a slow one.
  const missed = []
  const readOne = async ({ ats, slug }, last) => {
    const jobs = await ATS[ats](slug)
    if (!jobs) { if (last) unread++; else missed.push({ ats, slug }); return }
    read++
    const key = `${ats}:${slug}`
    const firstRead = !seenAll[key]
    if (firstRead) firsts++
    if (jobs.length) withRoles++
    const r = pickNew(jobs, { known: asKnown(key), firstRead, now, firstReadDays: conf.first_read_days ?? 7, laterDays: conf.later_days ?? 30, title, place })
    remember(key, r.seen)
    for (const j of r.report) report.push({ ...j, company: slug, board: slug, found_via: `sweep:${ats}` })
  }
  await mapLimit(todo, conf.concurrency ?? 8, (b) => readOne(b, false))
  await mapLimit(missed, 2, (b) => readOne(b, true))
  write(`sweep: ${read} boards read, ${firsts} for the first time, ${withRoles} with roles${unread ? `, ${unread} gave no board (closed, or not a board)` : ''}; ${report.length} new, ${report.filter((j) => AGENT_TITLE.test(j.title)).length} AI or agent`, report, { run: 'sweep', read: { boards: read }, source: (r) => r.found_via ?? null })
  console.log(`${read}/${todo.length} boards read (${firsts} for the first time), ${report.length} new roles, ${report.filter((j) => AGENT_TITLE.test(j.title)).length} with AI or agent titles${unread ? `; ${unread} gave no board (closed, or not a board)` : ''}`)
}

async function workable() {
  const w = conf.workable_search ?? {}
  const key = 'board:workable'
  const firstRead = !seenAll[key]
  const rows = new Map()
  const pairs = (w.keywords ?? []).flatMap((k) => (w.places ?? []).map((p) => [k, p]))
  let failed = 0
  await mapLimit(pairs, 4, async ([k, p]) => {
    let tok = null
    for (let i = 0; i < (w.pages ?? 4); i++) {
      const d = await get(`https://jobs.workable.com/api/v1/jobs?query=${encodeURIComponent(k)}&location=${encodeURIComponent(p)}${tok ? `&pageToken=${encodeURIComponent(tok)}` : ''}`)
      if (!d) { failed++; break }
      for (const r of workableSearchRows(d)) rows.set(r.id, r)
      tok = d.nextPageToken
      if (!tok || !d.jobs?.length) break
    }
  })
  const r = pickNew([...rows.values()], { known: asKnown(key), firstRead, now, firstReadDays: conf.first_read_days ?? 7, laterDays: conf.later_days ?? 30, title, place })
  remember(key, r.seen)
  const out = r.report.map((j) => ({ ...j, company: rows.get(j.id).company, found_via: 'board:workable', sourceKind: 'board' }))
  write(`Workable job search: ${pairs.length} searches, ${rows.size} roles read${failed ? `, ${failed} searches failed` : ''}; ${out.length} new, ${out.filter((j) => AGENT_TITLE.test(j.title)).length} AI or agent`, out, { run: 'workable', source: (r) => r.found_via ?? 'board:workable' })
  console.log(`Workable search: ${rows.size} roles read, ${out.length} new${failed ? `; ${failed} searches failed` : ''}`)
}

async function hn() {
  const s = await get('https://hn.algolia.com/api/v1/search_by_date?tags=story,author_whoishiring&hitsPerPage=10')
  const thread = s?.hits?.find((h) => /who is hiring/i.test(h.title))
  if (!thread) { console.error('no "Who is hiring" thread found'); process.exit(1) }
  const item = await get(`https://hn.algolia.com/api/v1/items/${thread.objectID}`)
  const key = 'board:hn'
  const rows = hnRows(item)
  const r = pickNew(rows, { known: asKnown(key), firstRead: !seenAll[key], now, firstReadDays: conf.hn?.first_read_days ?? 31, laterDays: 45, title, place })
  remember(key, r.seen)
  const out = r.report.map((j) => ({ ...j, found_via: 'board:hn', sourceKind: 'board' }))
  write(`Hacker News, ${thread.title}: ${rows.length} posts; ${out.length} new in his places`, out, { run: 'hn', source: (r) => r.found_via ?? 'board:hn' })
  console.log(`${thread.title}: ${rows.length} posts, ${out.length} new in his places`)
}

// A page read with the status kept, so a bot check can be told from an empty page: 30 s timeout, 3 tries. A 403, 429 or
// a challenge page is returned at once, never retried: the site is stopped for this run.
async function readPage(url) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: HTML_HEADERS, signal: AbortSignal.timeout(30000) })
      const body = await r.text()
      if (blocked(r.status, body)) return { status: r.status, body }
      if (r.ok || (r.status < 500 && r.status !== 429)) return { status: r.status, body }
    } catch { /* retried */ }
    if (i < 2) await new Promise((s) => setTimeout(s, 2000 * (i + 1)))
  }
  return null
}

// Starts are 300 ms apart whatever the concurrency: an employer's site is read at a person's pace.
let nextStart = 0
async function pace() {
  const at = Math.max(Date.now(), nextStart)
  nextStart = at + 300
  if (at > Date.now()) await new Promise((s) => setTimeout(s, at - Date.now()))
}

// A site's sitemap: the pages of a urlset, or one level of a sitemap index followed to the pages under it.
async function sitemapPages(address) {
  const top = await readPage(address)
  if (!top) return { unread: address }
  if (blocked(top.status, top.body)) return { blockedAt: address }
  const first = parseSitemap(top.body)
  if (!first.sitemaps.length) return { urls: first.urls }
  const urls = []
  for (const child of first.sitemaps) {
    const r = await readPage(child)
    if (!r) continue
    if (blocked(r.status, r.body)) return { blockedAt: child }
    urls.push(...parseSitemap(r.body).urls)
  }
  return { urls }
}

const rowOf = (p, k, site) => ({
  company: p.employer ?? site.employer,
  title: p.title,
  location: k.location,
  url: p.url,
  published: p.posted ? Date.parse(p.posted) || null : null,
  ageDays: p.posted && Date.parse(p.posted) ? (now - Date.parse(p.posted)) / 864e5 : null,
  sourceKind: 'company_careers',
  found_via: site.found_via,
  extra: [p.pay, p.hours, p.contract].filter(Boolean),
})

// Plan 014 S3: employers' own careers sites that publish a sitemap and a JobPosting on each job page. A site's reader,
// sitemap and job-page expression are data in careers-sites.json; the title and place rules are the person's filters.
async function traverse() {
  const conf = load(F.careers, { schema: 'hax.careers-sites/1', sites: [] })
  const problems = checkSites(conf)
  for (const p of problems) console.error(`careers-sites.json: ${p}`)
  const all = conf.sites ?? []
  const want = positional()
  for (const id of want.filter((id) => !all.some((s) => s.id === id))) console.error(`no careers site "${id}" in campaign/watch/careers-sites.json`)
  const sites = (want.length ? all.filter((s) => want.includes(s.id)) : all).filter((s) => !problems.some((p) => p.startsWith(`${s.id}:`)))
  // Every posting read is kept as public job data (careers-postings.json), so the person's filter can run again over it.
  const store = load(F.careersStore, {})
  const seen = new Set(Object.keys(store))
  const limit = opt('limit') ? Number(opt('limit')) : Infinity
  const refilter = flag('refilter')
  // The titles: the person's own profiles, or the career filter the watch tower already uses.
  const manifest = load(join(root, 'hax.person.json'), { paths: {} })
  const profiles = load(join(root, manifest.paths?.profiles ?? 'campaign/profiles.json'), { profiles: [] })
  const profileTitle = profileTitleMatcher(profiles)
  const wanted = (t) => profileTitle(t) || title(t)
  // A role already in any inbox file is not written again (a refilter reads roles seen on earlier days).
  const inboxDir = join(dir, 'inbox')
  const inboxText = existsSync(inboxDir) ? readdirSync(inboxDir).filter((f) => f.endsWith('.md')).map((f) => readFileSync(join(inboxDir, f), 'utf8')).join('\n') : ''
  const known = (u) => knownRole(u) || (inboxText.includes(u) ? 'already in an inbox' : null)
  const rows = [], report = []
  for (const site of sites) {
    if (site.reader === 'browser') { console.log(`${site.employer}: read in the browser (${site.note})`); continue }
    if (site.reader !== 'sitemap-jsonld') continue
    if (refilter) {
      // no network: the stored postings of this site, run through the person's filter again
      const postings = Object.entries(store).filter(([u]) => new RegExp(site.job_url).test(u)).map(([u, rec]) => fromRecord(u, rec))
      let kept = 0
      for (const p of postings) {
        const k = keepPosting(p, { title: wanted, place, seen: new Set(), timeline: known, country: personCountry })
        if (!k.keep) continue
        kept++
        rows.push(rowOf(p, k, site))
      }
      report.push(`${site.id}: ${postings.length} stored postings refiltered, ${kept} kept`)
      continue
    }
    const found = await sitemapPages(site.sitemap)
    if (found.blockedAt) { console.log(`${site.id}: blocked at ${found.blockedAt}: read it in the browser`); continue }
    if (found.unread || !found.urls) { console.log(`${site.id}: sitemap unread (${site.sitemap})`); continue }
    const matches = new RegExp(site.job_url)
    const listed = [...new Set(found.urls)].filter((u) => matches.test(u))
    const fresh = listed.filter((u) => !seen.has(u) && !knownRole(u))
    const take = fresh.slice(0, Number.isFinite(limit) ? limit : fresh.length)
    let blockedAt = null
    const fetchedUrls = [], postings = []
    await mapLimit(take, 4, async (u) => {
      if (blockedAt) return
      await pace()
      const r = await readPage(u)
      fetchedUrls.push(u)
      if (r && blocked(r.status, r.body)) { blockedAt = u; return }
      if (!r) return
      const p = jobPosting(r.body, u)
      if (p) postings.push(p)
    })
    if (!dry) for (const p of postings) store[p.url] ??= postingRecord(p, today)
    let kept = 0
    for (const p of postings) {
      const k = keepPosting(p, { title: wanted, place, seen: new Set(), timeline: known, country: personCountry })
      if (!k.keep) continue
      kept++
      rows.push(rowOf(p, k, site))
    }
    report.push(`${site.id}: ${listed.length} job pages listed, ${fresh.length} new, ${fetchedUrls.length} fetched, ${kept} kept${blockedAt ? `; blocked at ${blockedAt}: read it in the browser` : ''}`)
  }
  if (!dry && !refilter && report.length) {
    const out = {}
    for (const u of Object.keys(store).sort()) out[u] = store[u]
    writeFileSync(F.careersStore, JSON.stringify(out) + '\n')
  }
  for (const line of report) console.log(line)
  if (!report.length) return
  // Pay, hours and contract ride in the line's source part, so one inbox line says everything the brief asks for.
  const shown = rows.map((r) => { const row = annotate(r); row.source = [row.source, ...r.extra].filter(Boolean).join(' | '); return row })
  emit(`traverse: ${sites.filter((s) => s.reader === 'sitemap-jsonld').map((s) => s.id).join(', ')}`, shown, { run: 'traverse', read: { sites: sites.filter((s) => s.reader === 'sitemap-jsonld').length }, source: (r) => r.found_via ?? null })
}

// Plan 014 S7: contract awards, jobs before the advert. Contracts Finder (below the threshold too) and Find a Tender
// (above it) answer OCDS award releases; notices.json's queries and places decide which winners are employers to watch.
const NOTICE_SOURCES = [
  {
    id: 'contracts-finder', name: 'Contracts Finder', base: 'https://www.contractsfinder.service.gov.uk',
    url: (from, to) => `https://www.contractsfinder.service.gov.uk/Published/Notices/OCDS/Search?publishedFrom=${encodeURIComponent(from)}&publishedTo=${encodeURIComponent(to)}&stages=award&limit=100`,
  },
  {
    id: 'find-a-tender', name: 'Find a Tender', base: 'https://www.find-tender.service.gov.uk',
    url: (from, to) => `https://www.find-tender.service.gov.uk/api/1.0/ocdsReleasePackages?stages=award&updatedFrom=${encodeURIComponent(from)}&limit=100`,
  },
]
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function notices() {
  const conf = load(F.notices, null)
  if (!conf) { console.error(`no ${F.notices}: it names the queries and places`); process.exit(1) }
  const manifest = load(join(root, 'hax.person.json'), { paths: {} })
  const profiles = load(join(root, manifest.paths?.profiles ?? 'campaign/profiles.json'), { profiles: [] })
  const profileIds = (profiles.profiles ?? []).map((p) => p.id)
  const problems = checkNotices(conf, profileIds)
  for (const p of problems) console.error(`notices.json: ${p}`)
  if (problems.length) { console.error('notices.json has problems: fix them and run again'); process.exit(1) }
  const days = opt('days') ? Number(opt('days')) : conf.days ?? 7
  if (!Number.isInteger(days) || days < 1) { console.error('--days must be a whole number of days, 1 or more'); process.exit(1) }
  const from = new Date(now - days * 864e5).toISOString()
  const to = new Date(now).toISOString()
  const seen = load(F.noticesSeen, {})
  const placeRe = conf.places ? new RegExp(conf.places, 'i') : null
  const watchPlace = placeOk(sources.filters)
  const placeTest = placeRe ? (n) => noticePlaceOk(n, placeRe) : (n) => watchPlace(n.place)
  const rows = [], freshIds = new Set(), counts = []
  for (const source of NOTICE_SOURCES) {
    let url = source.url(from, to), pages = 0, read = 0, matched = 0, fresh = 0, failed = false
    const ids = new Set()
    // The public APIs page by links.next; 20 pages is the cap this run will follow, 300 ms apart.
    while (url && pages < 20) {
      if (pages) await pause(300)
      const answer = await get(url)
      pages++
      if (!answer) { failed = true; break }
      for (const release of releasesOf(answer)) {
        read++
        const n = noticeOf(release, source.id)
        const key = n ? noticeKey(n) : null
        if (!n || ids.has(key)) continue
        const queries = matchQueries(n, conf.queries)
        // a release updated lately but awarded before the window is not news (Find a Tender returns years-old awards)
        if (!queries.length || !placeTest(n) || !awardedSince(n, from)) continue
        ids.add(key)
        matched++
        if (seen[key] || freshIds.has(key)) continue
        freshIds.add(key)
        fresh++
        rows.push({ ...n, queries })
      }
      url = answer.links?.next ? new URL(answer.links.next, source.base).href : null
    }
    counts.push({ source, pages, read, matched, fresh, failed })
    console.log(`${source.name}: ${read} notices read in ${pages} page(s), ${matched} matched, ${fresh} new${failed ? '; a page was unreadable' : ''}`)
  }
  const total = counts.reduce((n, c) => n + c.fresh, 0)
  // A failed read is not "nothing new": when no source could be read, say so and write no section that hides it.
  if (!rows.length && counts.every((c) => c.failed)) {
    console.error('no contract notice source could be read; nothing written (try again later)')
    process.exitCode = 1
    return
  }
  const heading = `${new Date(now).toISOString()} (notices: contract winners to watch, not roles; last ${days} day${days === 1 ? '' : 's'})`
  const section = noticeSection(heading, rows)
  if (dry) process.stdout.write(section)
  else {
    mkdirSync(join(dir, 'inbox'), { recursive: true })
    appendFileSync(join(dir, 'inbox', `${today}.md`), section)
    // Notices name employers to watch, not roles; the day's JSON records the count read and no role rows.
    mergeWatchInbox(root, { day: today, run: 'notices', at: atIso(), read: { boards: 0, sites: 0, notices: total }, roles: [], dropped: [] })
    for (const id of freshIds) seen[id] = today
    writeFileSync(F.noticesSeen, JSON.stringify(seen) + '\n')
  }
  console.log(`${total} new contract winner${total === 1 ? '' : 's'} to watch${dry ? ' (dry run: nothing written)' : ''}`)
}

// Plan 014 S4: the recon loop. recon.json holds the questions and the run budget; recon-runs.jsonl holds one line per
// search actually run, with what it named. The searches happen in the HaxJobs browser under the discover-recon skill;
// these commands plan them, record them and say what to check next. No search is made here.
function readRuns(file) {
  if (!existsSync(file)) return []
  const out = []
  readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
    if (!line.trim()) return
    try { out.push(JSON.parse(line)) } catch { throw new Error(`${file}: line ${i + 1} is not JSON`) }
  })
  return out
}

// "<name>|<url>|<kind>|<note>": the note may hold a pipe.
function parseFound(s) {
  const [name, url, kind, ...note] = String(s ?? '').split('|').map((x) => x.trim())
  return { name, url, kind, note: note.join('|') }
}

function profileIds() {
  const manifest = load(join(root, 'hax.person.json'), { paths: {} })
  const profiles = load(join(root, manifest.paths?.profiles ?? 'campaign/profiles.json'), { profiles: [] })
  return (profiles.profiles ?? []).map((p) => p.id)
}

async function recon() {
  // The positional words after "recon", with every flag's value left out (a search is not a subcommand).
  const takesValue = new Set(['--search', '--found', '--by', '--model', '--since'])
  const words = []
  for (let i = 0; i < rest.length; i++) {
    if (rest[i].startsWith('--')) { if (takesValue.has(rest[i])) i++; continue }
    words.push(rest[i])
  }
  const sub = words[0]
  if (!['plan', 'record', 'found'].includes(sub)) {
    console.error('usage: discover.mjs recon plan|record|found (see the head of this file)')
    process.exit(1)
  }
  let runs
  try { runs = readRuns(F.reconRuns) } catch (e) { console.error(e.message); process.exit(1) }

  // found reads the runs and the employer records only: it still works if the questions file is being edited.
  if (sub === 'found') {
    const since = opt('since')
    if (since && !/^\d{4}-\d{2}-\d{2}$/.test(since)) { console.error('--since must be a date like 2026-11-30'); process.exit(1) }
    // A temp recon folder may hold its own employers.json, so the test never reads the real one.
    const employersFile = existsSync(join(reconDir, 'employers.json')) ? join(reconDir, 'employers.json') : join(root, 'campaign/sites/employers.json')
    const employers = load(employersFile, { employers: [] }).employers ?? []
    const found = foundSoFar(runs).filter((f) => !since || (f.date !== null && f.date >= since))
    if (!found.length) { console.log(since ? `nothing found since ${since}` : 'nothing found yet'); return }
    for (const f of found) {
      console.log(`\n${f.name} | ${f.kind ?? 'kind ?'} | ${f.date ?? 'date ?'} | question ${f.question}`)
      if (f.url) console.log(`  ${f.url}`)
      if (f.note) console.log(`  ${f.note}`)
      console.log(`  -> ${nextStep(f, employers)}`)
    }
    console.log(`\n${found.length} name${found.length === 1 ? '' : 's'} found${since ? ` since ${since}` : ''}`)
    return
  }

  const data = load(F.recon, null)
  if (!data) { console.error(`no ${F.recon}: it holds the recon questions`); process.exit(1) }
  const problems = checkRecon(data, profileIds())
  for (const p of problems) console.error(`recon.json: ${p}`)
  if (problems.length) { console.error('recon.json has problems: fix them and run again'); process.exit(1) }

  if (sub === 'plan') {
    const p = reconPlan(data, runs, now)
    console.log(`${p.budget} searches a run; ${p.usedToday} recorded today; ${p.left} left`)
    if (!p.searches.length) {
      console.log(p.left === 0 ? 'today\'s budget is spent: carry the questions to the next run' : 'no question is due: the map is as current as its questions allow')
      return
    }
    p.searches.forEach((s, i) => console.log(`${String(i + 1).padStart(2, ' ')}. ${s.search}\n    question ${s.question}: ${s.questionText}`))
    return
  }

  if (sub === 'record') {
    const question = words[1]
    const search = opt('search')
    const by = opt('by')
    const model = opt('model')
    if (!question || !search || !by || !model) {
      console.error('usage: discover.mjs recon record <question id> --search "<query>" [--found "<name>|<url>|<kind>|<note>" ...] --by agent|owner --model <id> [--dry-run]')
      process.exit(1)
    }
    const found = opts('found').filter((v) => v !== undefined).map(parseFound)
    const r = runLine(data, runs, { question, search, found, by, model, now })
    if (!r.ok) { for (const p of r.problems) console.error(`recon record: ${p}`); process.exit(1) }
    if (dry) { console.log(`would record: ${JSON.stringify(r.line)}`); return }
    appendFileSync(F.reconRuns, `${JSON.stringify(r.line)}\n`)
    console.log(`recorded ${question}: "${search}" (${r.line.found.length} named)`)
  }
}

// Plan 014 S3: suggest an entry for any employer's careers address. It writes nothing.
async function probeCmd() {
  const url = positional()[0]
  if (!url || !/^https?:\/\//.test(url)) { console.error('usage: discover.mjs probe <careers url>'); process.exit(1) }
  const r = await probe(readPage, url)
  if (r.blockedAt) { console.log(r.message); return }
  console.log(`${r.origin}: ${r.sitemaps.length} sitemap(s), ${r.candidates.length} job-like page(s), ${r.postings.length} with a JobPosting`)
  for (const c of r.checked) console.log(`  ${c.job ? 'JobPosting' : 'no JobPosting'}  ${c.url}`)
  if (r.entry) {
    console.log('\nsuggested entry for campaign/watch/careers-sites.json:')
    console.log(JSON.stringify(r.entry, null, 2))
  } else {
    console.log('no JobPosting found: list it as a browser site, or try another address')
  }
}

const age = (f) => (existsSync(f) ? (now - Date.parse(load(f, {}).updated ?? 0)) / 864e5 : Infinity)
const run = { boards, sweep, workable, hn, traverse, notices, recon, probe: probeCmd, async all() {
  if (age(F.boards) > (conf.boards_max_age_days ?? 7)) await boards()
  await sweep(); await workable(); await hn(); await traverse(); await notices()
} }
if (!run[cmd]) { console.error('usage: discover.mjs boards|sweep|workable|hn|traverse|notices|recon|probe|all [--dry-run] (see the head of this file)'); process.exit(1) }
await run[cmd]()
