// Plan 013.5: hj posting save, the one checked way to keep a posting (the 20:00 watch tower of 2026-11-26 used a one-off
// script). Pages and API answers are made up; nothing goes to the network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { htmlToText, jobPostingLd, postingApi, readPosting, savePosting } from '../lib/posting.mjs'
import { postingUrl } from '../lib/source.mjs'

const DUTIES = Array.from({ length: 8 }, (_, i) => `<li>Duty ${i + 1}: keep the offices clean and safe for staff, to the site's standard.</li>`).join('')
const fakeFetch = (routes) => async (url) => {
  const hit = Object.entries(routes).find(([k]) => url.startsWith(k))
  if (!hit) return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
  const body = hit[1]
  return { ok: true, status: 200, json: async () => body, text: async () => body }
}
const withRoot = async (fn) => {
  const root = mkdtempSync(join(tmpdir(), 'hj-posting-'))
  try { const m = writePerson(root); return await fn(root, m) } finally { rmSync(root, { recursive: true, force: true }) }
}

test('HTML becomes lines with the wording kept, entities decoded and scripts left out', () => {
  const t = htmlToText('<script>var x=1</script><h2>About &amp; you</h2><p>Pay &pound;14.80 an hour</p><ul><li>Early shifts</li><li>Evenings</li></ul>')
  assert.equal(t, 'About & you\n\nPay £14.80 an hour\n\n- Early shifts\n- Evenings')
})

test('the careers systems with a public API are read through it', () => {
  assert.match(postingApi('https://jobs.ashbyhq.com/exampleco23/a89f-1').api, /api\.ashbyhq\.com\/posting-api\/job-board\/exampleco23/)
  assert.match(postingApi('https://job-boards.eu.greenhouse.io/exampleco22/jobs/5035958101').api, /boards-api\.greenhouse\.io\/v1\/boards\/exampleco22\/jobs\/5035958101/)
  assert.match(postingApi('https://jobs.lever.co/exampleco5/45a2d4fc').api, /api\.lever\.co\/v0\/postings\/exampleco5\/45a2d4fc/)
  assert.match(postingApi('https://jobs.eu.lever.co/spotify/abc').api, /api\.eu\.lever\.co/)
  assert.match(postingApi('https://jobs.smartrecruiters.com/paconsulting/744000163859139-business-analyst').api, /companies\/paconsulting\/postings\/744000163859139$/)
  assert.equal(postingApi('https://careers.example-site-2.test/vacancies/120/cleaning.html'), null)
})

test('an Ashby posting is read from the job board API, its pay included', async () => {
  const desc = 'You will build agents that our lenders use every day. '.repeat(8)
  const r = await readPosting('https://jobs.ashbyhq.com/exampleco23/a89f', { fetchImpl: fakeFetch({ 'https://api.ashbyhq.com/': { jobs: [{ id: 'other' }, { id: 'a89f', title: 'AI Engineer', location: 'London', compensation: { compensationTierSummary: '£60K – £80K' }, descriptionPlain: desc }] } }) })
  assert.equal(r.how, 'Ashby posting API')
  assert.match(r.text, /^Title: AI Engineer\nLocation: London/)
  assert.match(r.text, /Pay: £60K – £80K/)
})

test('a careers page with job data is saved from it, the facts first (Eploy, Teamtailor)', async () => {
  const ld = { '@context': 'https://schema.org', '@type': 'JobPosting', title: 'Cleaning Operative', hiringOrganization: { name: 'Exampleco16' }, employmentType: 'PART_TIME',
    jobLocation: { address: { addressLocality: 'London', postalCode: 'EC2' } }, baseSalary: { currency: 'GBP', value: { value: 14.8, unitText: 'HOUR' } }, description: `<p>Evenings, 25 hours a week.</p><ul>${DUTIES}</ul>` }
  const html = `<html><head><title>Cleaning Operative</title><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body><nav>Home</nav><p>x</p></body></html>`
  assert.equal(jobPostingLd(html).title, 'Cleaning Operative')
  const r = await readPosting('https://careers.example-site-2.test/vacancies/120/x.html', { fetchImpl: fakeFetch({ 'https://careers.example-site-2.test/': html }) })
  assert.match(r.how, /JSON-LD/)
  assert.match(r.text, /Employer: Exampleco16\nLocation: London, EC2\nEmployment type: PART_TIME\nPay: GBP 14.8 per hour/)
  assert.match(r.text, /Evenings, 25 hours a week\./)
})

test('a page without job data is saved from its text, navigation left out', async () => {
  const html = `<html><head><title>Kitchen Porter | Example Co</title></head><body><nav>Jobs Home Login</nav><h1>Kitchen Porter</h1><ul>${DUTIES}</ul><footer>Cookies</footer></body></html>`
  const r = await readPosting('https://jobs.example-site-5.test/vacancies/68947/kp.html', { fetchImpl: fakeFetch({ 'https://jobs.example-site-5.test/': html }) })
  assert.equal(r.how, "the page's text")
  assert.ok(r.text.startsWith('Title: Kitchen Porter | Example Co'))
  assert.ok(!r.text.includes('Login') && !r.text.includes('Cookies'))
})

test('save writes posting.md in the shape assess and the source check read, and keeps a saved copy', async () => withRoot(async (root, m) => {
  const html = `<html><body><h1>Kitchen Porter</h1><ul>${DUTIES}</ul></body></html>`
  const url = 'https://jobs.example-site-5.test/vacancies/68947/kp.html'
  const app = '2026-11-26-example-co-kitchen-porter-68947'
  const r = await savePosting(root, app, { url, fetchImpl: fakeFetch({ 'https://jobs.example-site-5.test/': html }), now: new Date('2026-11-26T21:00:00Z') })
  const text = readFileSync(r.file, 'utf8')
  assert.equal(postingUrl(text), url)
  assert.match(text, /^# Posting\n\nSource: .*\nFetched: 2026-11-26 \(the page's text; wording unchanged\)\n\n---\n\n/)
  await assert.rejects(savePosting(root, app, { url, fetchImpl: fakeFetch({ 'https://jobs.example-site-5.test/': html }) }), /first copy is kept/)
  await savePosting(root, app, { url, text: `Kitchen Porter, read again.\n${'More text. '.repeat(40)}`, force: true, now: new Date('2026-11-27T08:00:00Z') })
  const files = readdirSync(join(root, m.paths.applications, app))
  assert.equal(files.filter((f) => f.startsWith('posting.')).length, 2) // the first copy moved aside, not lost
  assert.match(readFileSync(r.file, 'utf8'), /text read in the browser/)
}))

test('a page drawn by script is refused with what to do instead, and nothing is written', async () => withRoot(async (root, m) => {
  const app = '2026-11-26-relx-software-engineer'
  await assert.rejects(savePosting(root, app, { url: 'https://relx.wd3.myworkdayjobs.com/relx/job/x', fetchImpl: fakeFetch({ 'https://relx.': '<html><body><div id="root"></div></body></html>' }) }), /drawn by script.*--file/)
  assert.ok(!existsSync(join(root, m.paths.applications, app, 'posting.md')))
  await assert.rejects(savePosting(root, 'Bad Id', { url: 'https://x.com' }), /app_id/)
  await assert.rejects(savePosting(root, app, { text: 'x' }), /--url/)
}))

test('a dry run says what it would save and writes nothing', async () => withRoot(async (root, m) => {
  const app = '2026-11-26-acme-analyst'
  const r = await savePosting(root, app, { url: 'https://acme.com/jobs/1', text: 'Analyst. '.repeat(60), dryRun: true })
  assert.equal(r.dry_run, true)
  assert.ok(!existsSync(join(root, m.paths.applications, app)))
}))

test('save names any other role already holding the same posting, so it is not applied for twice', async () => withRoot(async (root, m) => {
  const html = `<html><body><h1>Warehouse Operative</h1><ul>${DUTIES}</ul></body></html>`
  const url = 'https://www.exampleco25.co.uk/job/76669'
  const routes = { 'https://www.exampleco25.co.uk/': html }
  const first = await savePosting(root, '2026-11-28-example-job-23', { url, fetchImpl: fakeFetch(routes) })
  assert.deepEqual(first.seen_as, [])
  const again = await savePosting(root, '2026-12-08-exampleco25-warehouse-operative-sw8', { url: `${url}/`, fetchImpl: fakeFetch(routes) })
  assert.deepEqual(again.seen_as, ['2026-11-28-example-job-23'])
  const other = await savePosting(root, '2026-12-08-exampleco25-hygiene-operative-sw8', { url: 'https://www.exampleco25.co.uk/job/76679', fetchImpl: fakeFetch(routes) })
  assert.deepEqual(other.seen_as, [])
}))
