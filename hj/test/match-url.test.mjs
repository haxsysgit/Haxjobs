// Plan 023 slice 2: one function says the site, the action and its skills for any URL.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { findSite, loadRegistry, matchUrl } from '../lib/sites.mjs'

const REG = loadRegistry()
const sampleHost = (m) => (m.host === '*' ? 'careers.example.co.uk' : m.host.replace(/\*/g, 'acme'))
const samplePath = (p) => p.replace(/\*/g, 'x')

test('023: each match entry finds its own site', () => {
  for (const site of REG.sites) {
    for (const m of site.match) {
      const url = `https://${sampleHost(m)}${m.path ? samplePath(m.path) : '/'}`
      const got = matchUrl(url)
      assert.equal(got?.platform, site.platform, `${url} should be ${site.platform}, got ${got?.platform ?? 'nothing'}`)
    }
  }
})

test('023: each action path picks its action and skills on its own site', () => {
  for (const site of REG.sites) {
    if (!site.match?.length) continue
    const m = site.match.find((x) => x.host !== '*') ?? site.match[0]
    for (const [action, a] of Object.entries(site.actions ?? {})) {
      if (action === 'watch') continue
      for (const prefix of a.paths ?? []) {
        const host = sampleHost(m)
        const paths = [prefix, ...site.match.map((x) => (x.path ? samplePath(x.path) : '')).filter((p) => p.startsWith(prefix))]
        const path = paths.find((p) => matchUrl(`https://${host}${p}`)?.platform === site.platform)
        assert.ok(path, `${site.platform}: no URL matches both a site entry and the ${action} path ${prefix}`)
        const url = `https://${host}${path}`
        const got = matchUrl(url)
        assert.equal(got?.platform, site.platform, url)
        assert.equal(got?.action, action, `${url} should be ${action}, got ${got?.action}`)
        assert.deepEqual(got?.skills, a.skills ?? [], url)
      }
    }
  }
})

test('023: the plan\'s URL table', () => {
  const table = [
    ['https://www.linkedin.com/jobs/view/4012345678/', 'linkedin', 'browse'],
    ['https://www.linkedin.com/in/someone/', 'linkedin', 'connect'],
    ['https://www.linkedin.com/messaging/thread/2-abc/', 'linkedin', 'message'],
    ['https://www.linkedin.com/search/results/people/?keywords=x', 'linkedin', 'people'],
    ['https://www.linkedin.com/feed/', 'linkedin', 'browse'],
    ['https://uk.indeed.com/viewjob?jk=abc', 'indeed', 'browse'],
    ['https://smartapply.indeed.com/beta/indeedapply/form/contact-info', 'indeed', 'apply'],
    ['https://jobs.ashbyhq.com/example-company/123/application', 'ashby', 'apply'],
    ['https://jobs.ashbyhq.com/example-company/123', 'ashby', 'browse'],
    ['https://example.wd3.myworkdayjobs.com/en-US/careers/job/x/apply', 'workday', 'apply'],
    ['https://careers.example.co.uk/vacancies/70972/cleaner.html', 'eploy', 'apply'],
    ['https://careers.someemployer.co.uk/vacancies/1/x.html', 'eploy', 'apply'],
  ]
  for (const [url, platform, action] of table) {
    const got = matchUrl(url)
    assert.equal(got?.platform, platform, url)
    assert.equal(got?.action, action, url)
  }
  assert.equal(matchUrl('https://www.bbc.co.uk/news'), null)
  assert.equal(matchUrl('https://github.com/example'), null)
})

test('056: an employer own page finds the generic own_page site and its action through the person\'s file', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-match-own-page-'))
  try {
    const person = initPerson('Ada Example', { home })
    mkdirSync(join(person.dir, 'campaign', 'sites'), { recursive: true })
    writeFileSync(join(person.dir, 'campaign', 'sites', 'employers.json'), JSON.stringify({
      employers: [{ name: 'Own Example', kind: 'employer', platform: 'own_page', careers_url: 'https://careers.own-example.test/' }],
    }))
    const url = 'https://careers.own-example.test/job/abc'
    assert.equal(matchUrl(url), null, 'the shared registry alone does not name the employer')
    const got = matchUrl(url, { root: person.dir })
    assert.equal(got?.platform, 'own_page')
    assert.equal(got?.via, 'employer')
    assert.equal(got?.action, 'apply')
    assert.deepEqual(got?.skills, ['site-own-page-apply'])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('023: a sensitive site is still found, for every action, with its bot sensitivity', () => {
  for (const site of REG.sites.filter((s) => s.bot_sensitivity === 'high')) {
    const m = site.match.find((x) => x.host !== '*')
    const got = matchUrl(`https://${sampleHost(m)}/`)
    assert.equal(got?.platform, site.platform)
    assert.equal(got?.bot_sensitivity, 'high', site.platform)
  }
})

test('023: an employer careers host finds its platform through the person\'s employers.json', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-match-employer-'))
  try {
    const person = initPerson('Ada Example', { home })
    mkdirSync(join(person.dir, 'campaign', 'sites'), { recursive: true })
    writeFileSync(join(person.dir, 'campaign', 'sites', 'employers.json'), JSON.stringify({
      employers: [{ name: 'Example Ltd', kind: 'employer', platform: 'teamtailor', careers_url: 'https://careers.example.co.uk/jobs' }],
    }))
    const url = 'https://careers.example.co.uk/jobs/123'
    assert.equal(matchUrl(url), null, 'the shared registry alone does not match the employer host')
    const got = matchUrl(url, { root: person.dir })
    assert.equal(got?.platform, 'teamtailor')
    assert.equal(got?.via, 'employer')
    assert.equal(got?.action, 'browse')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('023: an employer record never takes a shared site away (human mode holds on LinkedIn)', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-match-employer-shared-'))
  try {
    const person = initPerson('Ada Example', { home })
    mkdirSync(join(person.dir, 'campaign', 'sites'), { recursive: true })
    writeFileSync(join(person.dir, 'campaign', 'sites', 'employers.json'), JSON.stringify({
      employers: [
        { name: 'Gap Ltd', kind: 'employer', platform: 'teamtailor', careers_url: 'https://www.linkedin.com/company/gap/jobs/' },
        { name: 'Intellect', kind: 'agency', platform: 'recruiterflow', careers_url: 'https://jobs.example-site-5.test/vacancies/' },
      ],
    }))
    const li = matchUrl('https://www.linkedin.com/in/someone/', { root: person.dir })
    assert.equal(li?.platform, 'linkedin')
    assert.equal(li?.bot_sensitivity, 'high')
    assert.equal(li?.via, 'registry')
    assert.equal(matchUrl('https://careers.other-example.org/vacancies/70972/cleaner.html', { root: person.dir })?.platform, 'eploy')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('023: a page called /vacancies/ on any site is not Eploy unless it has Eploy\'s shape', () => {
  assert.equal(matchUrl('https://www.gov.uk/vacancies/x'), null)
  assert.equal(matchUrl('https://www.nhsjobs.com/vacancies/123'), null)
  assert.equal(matchUrl('https://careers.someemployer.co.uk/vacancies/70972/cleaner.html')?.platform, 'eploy')
  assert.equal(matchUrl('https://careers.someemployer.co.uk/vacancies/vacancy-search-results.aspx')?.platform, 'eploy')
})

test('023: a query or fragment never changes the match, and a malformed or non-http URL is null', () => {
  assert.equal(matchUrl('https://www.linkedin.com/in/someone/?utm_source=x#top')?.action, 'connect')
  assert.equal(matchUrl('https://job-boards.greenhouse.io/acme/jobs/123#app')?.action, 'apply')
  assert.equal(matchUrl('https://uk.indeed.com/viewjob?jk=abc')?.platform, 'indeed')
  for (const bad of ['not a url', '', 'mailto:someone@example.test', 'chrome://settings', 'ftp://example.com/x', null, undefined]) {
    assert.equal(matchUrl(bad), null, String(bad))
  }
})

test('023: findSite on a full URL also returns the match', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-findsite-url-'))
  try {
    const person = initPerson('Ada Example', { home })
    const r = findSite(person.dir, { host: 'https://www.linkedin.com/in/someone/' })
    assert.equal(r.sites[0]?.platform, 'linkedin')
    assert.equal(r.match?.action, 'connect')
    assert.deepEqual(r.match?.skills, ['site-linkedin-connect'])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
