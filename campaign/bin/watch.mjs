#!/usr/bin/env node
// Watch tower: poll company job boards, report roles not seen before.
//   node campaign/bin/watch.mjs            check every source, report new matching roles
//   node campaign/bin/watch.mjs --seed     first run: mark everything seen, report only roles under 72h old
//   node campaign/bin/watch.mjs --probe a b c   try each slug on Ashby, Greenhouse, Lever; add hits to sources
//   node campaign/bin/watch.mjs --only <slug>   check one source only (e.g. --only jobs.ocs.com)
// Reads campaign/watch/sources.json, keeps campaign/watch/seen.json, appends to campaign/watch/inbox/<date>.md.
// Public feeds only (campaign/bin/lib/feeds.mjs: Ashby, Greenhouse, Lever, Workable, Pinpoint, Recruitee,
// SmartRecruiters, BambooHR, Teamtailor, Workday, Eploy). No sign-in, no personal data sent. 12 boards at a time.
// A source may carry its own "filters" (merged over the shared ones, plus min_hours and drop_driving_licence): OCS
// on Eploy watches London cleaning and kitchen porter roles of 20 hours or more (owner, 2026-11-23; 30 from 2026-11-20).
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { ATS, mapLimit, matcher, keepJob, timelineIndex } from './lib/feeds.mjs'
import { checkListing } from './lib/posting.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const dir = join(root, 'campaign/watch')
const sourcesFile = join(dir, 'sources.json')
const seenFile = join(dir, 'seen.json')
const args = process.argv.slice(2)
const now = Date.now()

const getJson = async (url, opts = {}) => {
  try {
    const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) })
    return r.ok ? await r.json() : null
  } catch { return null }
}

// Knock-out questions on Ashby forms (targeting §1, /fit right-to-work gate).
const KNOCKOUT = /long[- ]term|permanent(ly)? right|indefinite|settled|unrestricted|without (visa )?sponsorship|5 years|five years|security clearance|currently enrolled|enrolled in/i
async function ashbyForm(org, jobId) {
  const query = 'query ApiJobPosting($organizationHostedJobsPageName: String!, $jobPostingId: String!) { jobPosting(organizationHostedJobsPageName: $organizationHostedJobsPageName, jobPostingId: $jobPostingId) { applicationForm { sections { fieldEntries { field } } } } }'
  const d = await getJson('https://jobs.ashbyhq.com/api/non-user-graphql?op=ApiJobPosting', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ operationName: 'ApiJobPosting', variables: { organizationHostedJobsPageName: org, jobPostingId: jobId }, query }),
  })
  const fields = d?.data?.jobPosting?.applicationForm?.sections?.flatMap((s) => s.fieldEntries.map((e) => e.field)) || []
  return fields.map((f) => [f.title, ...(f.selectableValues || []).map((v) => v.label)].join(' ')).filter((t) => KNOCKOUT.test(t))
}

const load = (f, d) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d)
const sources = load(sourcesFile, { filters: {}, companies: [] })

if (args[0] === '--probe') {
  const have = new Set(sources.companies.map((c) => c.slug))
  for (const slug of args.slice(1).filter((s) => !have.has(s))) {
    for (const ats of ['ashby', 'greenhouse', 'lever']) {
      const jobs = await ATS[ats](slug)
      if (jobs && jobs.length) { sources.companies.push({ name: slug, ats, slug }); console.log(`+ ${slug} (${ats}, ${jobs.length} jobs)`); break }
    }
  }
  writeFileSync(sourcesFile, JSON.stringify(sources, null, 2) + '\n')
  process.exit(0)
}

const f = sources.filters
const match = matcher(f)
const seen = load(seenFile, {})
const seed = args.includes('--seed')
const fresh = []
let checked = 0, failed = []

const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null
const companies = only ? sources.companies.filter((c) => c.slug === only) : sources.companies
if (only && !companies.length) { console.error(`no source with slug ${only}`); process.exit(1) }
// Plan 020: progress on stderr every 20 boards, so a sweep run as a background job shows it is alive (Hax took a quiet
// three-minute sweep for a dead one and restarted it, 2026-12-08). stdout keeps only the summary and the roles.
let done = 0
const progress = () => { done++; if (done % 20 === 0 || done === companies.length) console.error(`watch: ${done}/${companies.length} boards read, ${Math.round((Date.now() - now) / 1000)}s`) }
await mapLimit(companies, 12, async (c) => { try { await readBoard(c) } finally { progress() } })
async function readBoard(c) {
  const known = c.ats === 'eploy' ? Object.fromEntries(Object.keys(seen).filter((k) => k.startsWith(`eploy:${c.slug}:`)).map((k) => [k, 1])) : undefined
  const jobs = ATS[c.ats] ? await ATS[c.ats](c.slug, { known }) : null
  if (!jobs) { failed.push(c.slug); return }
  checked++
  if (jobs.stopped) failed.push(`${c.slug} (${jobs.stopped})`)
  // Eploy pages stop at the first page with nothing new, so every role read is remembered, matched or not.
  if (c.ats === 'eploy') for (const j of jobs) if (!seen[j.id]) seen[j.id] = new Date(now).toISOString()
  const m = c.filters ? matcher({ ...f, ...c.filters }) : match
  for (const j of jobs) {
    if (!m.title(j.title) || !m.location(j.location) || !keepJob(c.filters || {}, j)) continue
    const firstSeen = c.ats === 'eploy' ? !(known || {})[j.id] : !seen[j.id]
    if (firstSeen) seen[j.id] = seen[j.id] || new Date(now).toISOString()
    const ageH = j.published ? (now - j.published) / 36e5 : null
    if (firstSeen && (!seed || (ageH !== null && ageH <= (f.seed_max_age_hours || 72)))) fresh.push({ ...j, company: c.name, ats: c.ats, slug: c.slug, ageH })
  }
}

for (const j of fresh) if (j.ats === 'ashby') j.knockouts = await ashbyForm(j.slug, j.jobId)
// Plan 012: a verdict per role from what the feed says (the employer's check and the age); fit reads the full posting.
const employers = load(join(root, 'campaign/sites/employers.json'), { employers: [] }).employers
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '')
const today = new Date(now).toISOString().slice(0, 10)
for (const j of fresh) {
  const employer = employers.find((e) => (e.board && norm(e.board) === norm(j.slug)) || norm(e.name) === norm(j.company))
  const r = checkListing({ company: j.company, employer, sourceKind: 'ats', postedAt: j.published ? new Date(j.published).toISOString().slice(0, 10) : null, today })
  j.source = r.verdict === 'verified' ? 'verified' : `${r.verdict.toUpperCase()} (${r.evidence.join('; ')})`
}
fresh.sort((a, b) => (a.ageH ?? 1e9) - (b.ageH ?? 1e9))
// A role already in the timeline says so (OCS, 2026-11-20: a first read of a board is otherwise a page of old roles).
const timelineFile = join(root, 'campaign/timeline.jsonl')
const knownRole = timelineIndex(existsSync(timelineFile) ? readFileSync(timelineFile, 'utf8') : '')
for (const j of fresh) j.known = knownRole(j.url)

writeFileSync(seenFile, JSON.stringify(seen, null, 1) + '\n')
const day = new Date(now).toISOString().slice(0, 10)
mkdirSync(join(dir, 'inbox'), { recursive: true })
const lines = fresh.map((j) => `- [ ] ${j.company}: ${j.title} | ${j.location} | ${j.ageH === null ? 'age ?' : `${j.ageH.toFixed(1)}h old`}${j.hours !== undefined ? ` | ${j.hours ?? '?'} h/wk` : ''}${j.pay ? ` | ${j.pay}` : ''}${j.knockouts?.length ? ` | KNOCKOUT? ${j.knockouts.join(' ; ').slice(0, 160)}` : ''} | ${j.source}${j.known ? ` | ${j.known}` : ''} | ${j.url}`)
appendFileSync(join(dir, 'inbox', `${day}.md`), `\n## ${new Date(now).toISOString()} (${checked} boards, ${fresh.length} new${failed.length ? `, unreachable: ${failed.join(' ')}` : ''})\n${lines.join('\n') || '- nothing new'}\n`)
console.log(`${checked}/${companies.length} boards checked, ${fresh.length} new matching roles${failed.length ? `; unreachable: ${failed.join(', ')}` : ''}`)
for (const l of lines) console.log(l)
