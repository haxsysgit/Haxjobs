// Plan 015 Part B: the board sweep. The watch tower reads 194 boards picked by hand; the careers systems it already reads
// host thousands more. This module finds those boards (Common Crawl's public index, and any careers address a search
// turned up), decides which of a board's roles are new and worth a line, and reads two boards' own searches (Workable's
// job search, the Hacker News "Who is hiring" thread). Pure functions; campaign/bin/discover.mjs does the reading and
// writing. Public pages and public APIs only, no sign-in, nothing personal in any address (AGENTS.md).

// Where each system's boards live, and how a board's slug is read from an address (the reader in feeds.mjs takes it).
export const SYSTEMS = {
  ashby: { hosts: ['jobs.ashbyhq.com'], slug: 'path' },
  greenhouse: { hosts: ['boards.greenhouse.io', 'job-boards.greenhouse.io', 'job-boards.eu.greenhouse.io'], slug: 'path' },
  lever: { hosts: ['jobs.lever.co', 'jobs.eu.lever.co'], slug: 'path' },
  workable: { hosts: ['apply.workable.com'], slug: 'path' },
  recruitee: { hosts: ['*.recruitee.com'], slug: 'subdomain' },
}
const NOT_A_BOARD = new Set(['embed', 'www', 'api', 'app', 'jobs', 'careers', 'j', 'static', 'assets', 'cdn', 'favicon.ico', 'robots.txt', 'sitemap.xml', 'v1', 'boards'])

/** A careers address to its system and board, or null: https://jobs.ashbyhq.com/solve.ai/<id> is ashby, solve.ai. */
export function boardFromUrl(url) {
  let u
  try { u = new URL(url) } catch { return null }
  for (const [ats, s] of Object.entries(SYSTEMS)) {
    for (const h of s.hosts) {
      if (h.startsWith('*.') ? u.hostname.endsWith(h.slice(1)) && u.hostname.split('.').length === h.split('.').length : u.hostname === h) {
        const slug = s.slug === 'subdomain' ? u.hostname.split('.')[0] : decodeURIComponent(u.pathname.split('/')[1] ?? '')
        if (!slug || NOT_A_BOARD.has(slug.toLowerCase()) || !/^[\w.-]+$/.test(slug)) return null
        return { ats, slug }
      }
    }
  }
  return null
}

/** The address of Common Crawl's index query for one host, and page; a "*.host" asks for every subdomain. */
export const cdxUrl = (crawl, host, page) => (host.startsWith('*.')
  ? `https://index.commoncrawl.org/${crawl}-index?url=${host.slice(2)}&matchType=domain&output=json&fl=url&page=${page}`
  : `https://index.commoncrawl.org/${crawl}-index?url=${host}/*&output=json&fl=url&page=${page}`)

/** Common Crawl's answer (one JSON object per line) to the boards it names for one system. */
export function boardsFromCdx(text, ats) {
  const out = new Set()
  for (const line of String(text ?? '').split('\n')) {
    let url
    try { url = JSON.parse(line).url } catch { continue }
    const b = boardFromUrl(url)
    if (b && b.ats === ats) out.add(b.slug)
  }
  return [...out].sort()
}

/**
 * The place rule for boards nobody picked: a part of the location names one of his places, or is remote with nothing
 * but the UK, Europe or anywhere beside it. "Remote - Poland" and "Nationwide Remote" are someone else's remote; the
 * watch tower's looser rule lets them through because it lists the countries to refuse, and a sweep meets them all.
 */
export function placeOk(filters) {
  const uk = new RegExp(filters.location_include, 'i')
  const ok = /\b(uk|united kingdom|gb|great britain|england|scotland|wales|europe|emea|worldwide|global|anywhere)\b/i
  const words = /\b(fully|100%|remote|work from home|wfh|hybrid|anywhere|first|only|flexible|optional)\b|[-–,()|:.]/gi
  return (location) => String(location ?? '').split(/\s*[/;]\s*/).some((p) =>
    uk.test(p) || (/remote|work from home|anywhere/i.test(p) && (ok.test(p) || !p.replace(words, '').trim())))
}

// AI and agent engineering titles go first in the inbox (owner, 2026-11-27: "most building agents roles wont come from
// there"); the rest of the watch tower's titles follow.
export const AGENT_TITLE = /\b(AI|LLMs?|Gen ?AI|generative|agentic|machine learning|ML|applied ai|forward[- ]deployed|conversational|prompt)\b|\bagents? (engineer|developer|platform|builder)/i

// "Agent" in a title is a person's job far more often than software's (Ground Handling Agent, Reservations Agent,
// Insurance Web Agent: Workable's search, 2026-11-27): it counts only beside AI or an engineering word.
export const notAnAgentRole = (t) => /\bagents?\b/i.test(t) && !/\b(AI|agentic|LLMs?|engineer|developer|platform|software)\b/i.test(t)

/**
 * Which of one board's roles get an inbox line. A board read for the first time reports only roles posted within
 * firstReadDays (older ones are what everyone has already seen), later reads report every role not seen before, and
 * every role read is remembered either way. Returns { report, seen } with seen the ids to remember.
 */
export function pickNew(jobs, { known, firstRead, now, firstReadDays = 7, laterDays = 30, title, place }) {
  const report = [], seen = []
  for (const j of jobs ?? []) {
    if (!j?.id) continue
    const was = known.has(j.id)
    seen.push(j.id)
    if (was || !title(j.title) || !place(j.location)) continue
    const ageDays = j.published ? (now - j.published) / 864e5 : null
    const limit = firstRead ? firstReadDays : laterDays
    if (ageDays !== null && ageDays > limit) continue
    if (ageDays === null && firstRead) continue // no date and never read: cannot tell fresh from stale
    report.push({ ...j, ageDays })
  }
  return { report, seen }
}

/** Workable's job search answer to rows like a feed's: { id, title, location, url, published, company }. */
export function workableSearchRows(d) {
  return (d?.jobs ?? []).map((j) => ({
    id: `wjs:${j.id}`, title: j.title, url: j.url, published: Date.parse(j.created) || null,
    company: typeof j.company === 'object' ? j.company?.title : j.company,
    location: [...(j.locations ?? []), j.workplace === 'remote' ? 'Remote' : null].filter(Boolean).join(' / '),
  }))
}

const unhtml = (s) => String(s ?? '').replace(/<p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&#x2F;/g, '/').replace(/&#x27;/g, "'")
  .replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&')

/**
 * The posts of a Hacker News "Who is hiring" thread (Algolia's item answer) to rows. A post's first line is
 * "Company | Role | Place | ...": the company is its first part, the title the part that reads as a role, the location
 * the rest of the line (where posters write the place, the pay and the terms), and the contact the first email or link in the post, kept so Plan 016
 * can write to a person.
 */
export function hnRows(item) {
  return (item?.children ?? []).filter((c) => c?.text && !c.deleted).map((c) => {
    const text = unhtml(c.text)
    const head = text.split('\n')[0].trim()
    const parts = head.split('|').map((s) => s.trim()).filter(Boolean)
    const email = /[\w.+-]+@[\w-]+\.[\w.-]+/.exec(text.replace(/\s*\[at\]\s*|\s+at\s+(?=\w+\s*(?:\.|dot)\s*\w)/gi, '@').replace(/\s*\[dot\]\s*|\s+dot\s+/gi, '.'))?.[0] ?? null
    const link = /href="([^"]+)"/.exec(c.text)?.[1]?.replace(/&#x2F;/g, '/') ?? null
    const role = parts.slice(1).find((p) => /engineer|developer|founding|builder|scientist|analyst/i.test(p)) ?? parts[1] ?? head
    const cap = (x) => (x.length > 140 ? `${x.slice(0, 137)}...` : x)
    return {
      id: `hn:${c.id}`, company: cap(parts[0] ?? 'unknown'), title: cap(role),
      location: cap(parts.slice(1).filter((p) => p !== role).join(' | ')), url: `https://news.ycombinator.com/item?id=${c.id}`, published: Date.parse(c.created_at) || null, contact: email ?? link,
    }
  })
}

/** One inbox line, the watch tower's shape plus how the role was found. */
export function inboxLine(j) {
  return `- [ ] ${j.company}: ${j.title} | ${j.location} | ${j.ageDays === null || j.ageDays === undefined ? 'age ?' : `${(j.ageDays * 24).toFixed(1)}h old`}` +
    `${j.source ? ` | ${j.source}` : ''}${j.known ? ` | ${j.known}` : ''}${j.contact ? ` | contact ${j.contact}` : ''} | found via ${j.found_via} | ${j.url}`
}

/**
 * An inbox section: the AI and agent titles first, then the others, freshest first within each. An employer with more
 * than massAt new roles in one run goes in its own group at the end (United Media posted 37 "AI Growth" roles at once,
 * 2026-11-27): check that employer before reading them one by one.
 */
export function inboxSection(heading, rows, { massAt = 8 } = {}) {
  const fresh = (a, b) => (a.ageDays ?? 1e9) - (b.ageDays ?? 1e9)
  const per = new Map()
  for (const r of rows) per.set(r.company, (per.get(r.company) ?? 0) + 1)
  const mass = rows.filter((r) => per.get(r.company) > massAt).sort((a, b) => (a.company < b.company ? -1 : a.company > b.company ? 1 : fresh(a, b)))
  const rest = rows.filter((r) => per.get(r.company) <= massAt)
  const agent = rest.filter((r) => AGENT_TITLE.test(r.title)).sort(fresh), other = rest.filter((r) => !AGENT_TITLE.test(r.title)).sort(fresh)
  const out = [`\n## ${heading}`]
  if (!rows.length) out.push('- nothing new')
  if (agent.length) out.push(`### AI and agent titles (${agent.length})`, ...agent.map(inboxLine))
  if (other.length) out.push(`### Other titles in scope (${other.length})`, ...other.map(inboxLine))
  if (mass.length) out.push(`### Many roles at once from one employer (${mass.length}; check the employer first)`, ...mass.map(inboxLine))
  return out.join('\n') + '\n'
}
