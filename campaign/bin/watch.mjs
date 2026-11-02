#!/usr/bin/env node
// Watch tower: poll company job boards, report roles not seen before.
//   node campaign/bin/watch.mjs            check every source, report new matching roles
//   node campaign/bin/watch.mjs --seed     first run: mark everything seen, report only roles under 72h old
//   node campaign/bin/watch.mjs --probe a b c   find which ATS each company slug uses, add hits to sources
// Reads campaign/watch/sources.json, keeps campaign/watch/seen.json, appends to campaign/watch/inbox/<date>.md.
// Public board APIs only (Ashby, Greenhouse, Lever). No sign-in, no personal data sent.
import { readFileSync, writeFileSync, mkdirSync, existsSync, appendFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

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

// Each fetcher returns [{id, title, location, url, published (ms or null)}]
const ATS = {
  ashby: async (slug) => (await getJson(`https://api.ashbyhq.com/posting-api/job-board/${slug}`))?.jobs?.map((j) => ({
    id: `ashby:${j.id}`, jobId: j.id, title: j.title, url: j.jobUrl, published: Date.parse(j.publishedAt) || null,
    location: [j.location, ...(j.secondaryLocations || []).map((s) => s.location)].join(' / '),
  })),
  greenhouse: async (slug) => (await getJson(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`))?.jobs?.map((j) => ({
    id: `gh:${j.id}`, title: j.title, url: j.absolute_url, location: j.location?.name || '',
    published: Date.parse(j.first_published || j.updated_at) || null,
  })),
  lever: async (slug) => {
    const list = (await getJson(`https://api.lever.co/v0/postings/${slug}?mode=json`)) || (await getJson(`https://api.eu.lever.co/v0/postings/${slug}?mode=json`))
    return Array.isArray(list) ? list.map((j) => ({
      id: `lever:${j.id}`, title: j.text, url: j.hostedUrl, location: [j.categories?.location, ...(j.categories?.allLocations || [])].filter(Boolean).join(' / '),
      published: j.createdAt || null,
    })) : null
  },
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
    for (const [ats, fn] of Object.entries(ATS)) {
      const jobs = await fn(slug)
      if (jobs && jobs.length) { sources.companies.push({ name: slug, ats, slug }); console.log(`+ ${slug} (${ats}, ${jobs.length} jobs)`); break }
    }
  }
  writeFileSync(sourcesFile, JSON.stringify(sources, null, 2) + '\n')
  process.exit(0)
}

const f = sources.filters
const inc = new RegExp(f.title_include, 'i'), exc = new RegExp(f.title_exclude, 'i'), loc = new RegExp(f.location_include, 'i')
const seen = load(seenFile, {})
const seed = args.includes('--seed')
const fresh = []
let checked = 0, failed = []

await Promise.all(sources.companies.map(async (c) => {
  const jobs = await ATS[c.ats](c.slug)
  if (!jobs) { failed.push(c.slug); return }
  checked++
  for (const j of jobs) {
    if (!inc.test(j.title) || exc.test(j.title) || !loc.test(j.location)) continue
    const firstSeen = !seen[j.id]
    if (firstSeen) seen[j.id] = new Date(now).toISOString()
    const ageH = j.published ? (now - j.published) / 36e5 : null
    if (firstSeen && (!seed || (ageH !== null && ageH <= (f.seed_max_age_hours || 72)))) fresh.push({ ...j, company: c.name, ats: c.ats, slug: c.slug, ageH })
  }
}))

for (const j of fresh) if (j.ats === 'ashby') j.knockouts = await ashbyForm(j.slug, j.jobId)
fresh.sort((a, b) => (a.ageH ?? 1e9) - (b.ageH ?? 1e9))

writeFileSync(seenFile, JSON.stringify(seen, null, 1) + '\n')
const day = new Date(now).toISOString().slice(0, 10)
mkdirSync(join(dir, 'inbox'), { recursive: true })
const lines = fresh.map((j) => `- [ ] ${j.company}: ${j.title} | ${j.location} | ${j.ageH === null ? 'age ?' : `${j.ageH.toFixed(1)}h old`}${j.knockouts?.length ? ` | KNOCKOUT? ${j.knockouts.join(' ; ').slice(0, 160)}` : ''} | ${j.url}`)
appendFileSync(join(dir, 'inbox', `${day}.md`), `\n## ${new Date(now).toISOString()} (${checked} boards, ${fresh.length} new${failed.length ? `, unreachable: ${failed.join(' ')}` : ''})\n${lines.join('\n') || '- nothing new'}\n`)
console.log(`${checked}/${sources.companies.length} boards checked, ${fresh.length} new matching roles${failed.length ? `; unreachable: ${failed.join(', ')}` : ''}`)
for (const l of lines) console.log(l)
