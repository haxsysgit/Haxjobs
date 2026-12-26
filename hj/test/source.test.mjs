// Plan 012 slice 2: the employer and agency check. Written before hj/lib/source.mjs. No network: every page is a
// fixture in the shape Companies House, gov.uk and a company website served on 2026-11-16.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, cpSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { normaliseName, parseSearch, parseCompany, chooseMatch, namesCompany, companyNumberIn, parseSponsors, sponsorMatch, judge, checkSource } from '../lib/source.mjs'

const item = (n, name, crumb, addr = 'London') => `<li class="type-company"><h3><a class="govuk-link" href="/company/${n}" title="View company">
  ${name}
  </a></h3><p class="meta crumbtrail"> ${n} - ${crumb} </p><p>${addr}</p></li>`
const SEARCH = `<ul id="results" class="results-list">${[
  item('09712230', 'INTELLECT GROUP LTD', 'Dissolved on 16 September 2025', '25 Quentin House Gray Street, London'),
  item('04767698', 'INTELLECT GROUP LIMITED', 'Dissolved on 11 January 2011'),
  item('15253322', 'INTELLECT UK GROUP LIMITED', 'Incorporated on 1 November 2023 - Liquidation'),
  item('16354256', 'HIGHER INTELLECT MUSIC GROUP LTD', 'Incorporated on 31 March 2025'),
].join('')}</ul>`
const COMPANY = (status, created, sic) => `<dd class="text data" id="company-status">
  ${status}
  </dd><dd class="text data" id="company-creation-date">${created}</dd>
  ${sic.map((s, i) => `<span id="sic${i}">${s}</span>`).join('')}`
const CSV = '"Organisation Name","Town/City","County","Type & Rating","Route"\n' +
  '"Acme Robotics Ltd","London","","Worker (A rating)","Skilled Worker"\n' +
  '"ACME ROBOTICS LIMITED","Leeds","West Yorkshire","Worker (A rating)","Global Business Mobility: Senior or Specialist Worker"\n' +
  '"Other, Company Ltd","Manchester","","Worker (A rating)","Skilled Worker"\n'

test('names compare without legal suffixes, punctuation or case', () => {
  assert.equal(normaliseName('INTELLECT GROUP LTD'), 'intellect group')
  assert.equal(normaliseName('Intellect Group'), 'intellect group')
  assert.equal(normaliseName('Acme Robotics Limited.'), 'acme robotics')
  assert.equal(normaliseName('Smith & Jones PLC'), 'smith and jones')
  assert.equal(normaliseName('The Hut Group'), 'hut group')
})

test('the search page: number, name, status, the date, and the address of each result', () => {
  const r = parseSearch(SEARCH)
  assert.equal(r.length, 4)
  assert.deepEqual(r[0], { number: '09712230', name: 'INTELLECT GROUP LTD', status: 'dissolved', date: '2025-09-16', address: '25 Quentin House Gray Street, London' })
  assert.equal(r[2].status, 'liquidation')
  assert.equal(r[3].status, 'active')
  assert.equal(r[3].date, '2025-03-31')
})

test('the company page: status, creation date and business codes', () => {
  const c = parseCompany(COMPANY('Active', '1 March 2019', ['78109 - Other activities of employment placement agencies', '62012 - Business and domestic software development']))
  assert.deepEqual(c, { name: null, status: 'active', created: '2019-03-01', sic: ['78109', '62012'] })
  assert.equal(parseCompany(COMPANY('Dissolved', '31 July 2015', ['99999 - Dormant Company'])).status, 'dissolved')
})

test('a match is an exact name after normalising; an active one wins over a dissolved one; none is none', () => {
  const r = parseSearch(SEARCH)
  assert.equal(chooseMatch(r, 'Intellect Group').match.number, '09712230')
  assert.equal(chooseMatch(r, 'Intellect Group').others, 1)
  const mixed = [...r, { number: '1', name: 'INTELLECT GROUP LTD', status: 'active', date: '2024-01-01', address: '' }]
  assert.equal(chooseMatch(mixed, 'Intellect Group').match.number, '1')
  assert.equal(chooseMatch(r, 'Nobody Here').match, null)
})

test('a website names the company when its text holds the registered name or number', () => {
  assert.equal(namesCompany('<footer>© 2026 Acme Robotics Limited, company number 01234567</footer>', { name: 'ACME ROBOTICS LTD', number: '01234567' }), true)
  assert.equal(namesCompany('<p>registered in England no. 01234567</p>', { name: 'X LTD', number: '01234567' }), true)
  assert.equal(namesCompany('<footer>© 2023 Intellect Group. All Rights Reserved.</footer>', { name: 'INTELLECT GROUP LTD', number: '09712230' }), false)
})

test('a company number on a website, in the wordings sites use (Orbis, 2026-11-16: "Company Registration No. 09749682")', () => {
  assert.equal(companyNumberIn('We are Orbis Consultants LTD ("Orbis"), Company Registration No. 09749682, VAT No. 171647009'), '09749682')
  assert.equal(companyNumberIn('Registered in England and Wales with company number 01234567.'), '01234567')
  assert.equal(companyNumberIn('Company No: SC123456'), 'SC123456')
  assert.equal(companyNumberIn('Registered number 7000001'), '07000001')
  assert.equal(companyNumberIn('VAT No. 171647009 and phone 020 7946 0000'), null)
})

test('the company page gives its name from the heading, or from the title', () => {
  assert.equal(parseCompany('<title>GOV.UK</title><h1 class="heading-xlarge" style="display: inline;">WE ARE ORBIS GROUP LIMITED</h1>' + COMPANY('Active', '26 August 2015', ['78200 - x'])).name, 'WE ARE ORBIS GROUP LIMITED')
  assert.equal(parseCompany('<title>ORBIS CONSULTANTS LTD overview - Find and update company information - GOV.UK</title>' + COMPANY('Active', '1 September 2015', ['78109 - x'])).name, 'ORBIS CONSULTANTS LTD')
})

test('the sponsor register: a quoted CSV, matched by normalised name, every route listed', () => {
  const rows = parseSponsors(CSV)
  assert.equal(rows.length, 3)
  assert.equal(rows[2].name, 'Other, Company Ltd')
  const m = sponsorMatch(rows, 'Acme Robotics')
  assert.equal(m.length, 2)
  assert.deepEqual(m.map(x => x.town), ['London', 'Leeds'])
  assert.deepEqual(sponsorMatch(rows, 'Nobody'), [])
})

test('the verdict: dissolved or in liquidation fails; not found, new, no company on the site or not recruitment warns an agency', () => {
  const today = '2026-11-16'
  const fail = judge({ kind: 'agency', ch: { status: 'dissolved', date: '2025-09-16', number: '09712230', name: 'INTELLECT GROUP LTD' }, site: false, today })
  assert.equal(fail.verdict, 'fail')
  assert.match(fail.reasons[0], /dissolved on 16 September 2025/)
  assert.equal(judge({ kind: 'employer', ch: { status: 'liquidation' }, today }).verdict, 'fail')
  const nf = judge({ kind: 'agency', ch: null, today })
  assert.equal(nf.verdict, 'warn')
  assert.match(nf.reasons[0], /not found on Companies House/)
  const young = judge({ kind: 'agency', ch: { status: 'active', created: '2026-06-01', sic: ['78109'] }, site: true, today })
  assert.equal(young.verdict, 'warn')
  assert.match(young.reasons.join(' '), /formed less than a year ago/)
  const notRec = judge({ kind: 'agency', ch: { status: 'active', created: '2015-01-01', sic: ['62012'] }, site: true, today })
  assert.match(notRec.reasons.join(' '), /not registered as a recruitment business/)
  const unnamed = judge({ kind: 'agency', ch: { status: 'active', created: '2015-01-01', sic: ['78109'] }, site: false, today })
  assert.match(unnamed.reasons.join(' '), /website names no registered company/)
  const ok = judge({ kind: 'agency', ch: { status: 'active', created: '2015-01-01', sic: ['78109'] }, site: true, today })
  assert.deepEqual(ok, { verdict: 'pass', reasons: [] })
  assert.equal(judge({ kind: 'employer', ch: { status: 'active', created: '2026-06-01', sic: ['62012'] }, site: false, today }).verdict, 'pass')
  const odd = judge({ kind: 'agency', ch: { status: 'dissolved', date: '2010-08-10', name: 'ORBIS CONSULTANTS LIMITED', number: '02987362', by: 'name' }, sponsorListed: true, today })
  assert.equal(odd.verdict, 'warn')
  assert.match(odd.reasons[0], /sponsor register/)
})

function fakeFetch(pages) {
  const calls = []
  const f = async (url) => {
    calls.push(String(url))
    for (const [pat, body] of pages) if (String(url).includes(pat)) return { ok: true, status: 200, text: async () => body }
    return { ok: false, status: 404, text: async () => '' }
  }
  f.calls = calls
  return f
}

function campaign() {
  const dir = mkdtempSync(join(tmpdir(), 'hj-source-'))
  mkdirSync(join(dir, 'campaign', 'sites'), { recursive: true })
  writeFileSync(join(dir, 'campaign', 'sites', 'employers.json'), JSON.stringify({ fields: {}, employers: [
    { name: 'Intellect Group', kind: 'agency', relevance: 'none', status: 'unverified', website: 'https://intellectgroup.co.uk', platform: 'recruiterflow', watch: 'none', evidence: 'x' },
  ] }, null, 2) + '\n')
  return dir
}

test('checkSource: reads the register, the company page, the website and the sponsor list, and writes the verified block only when asked', async () => {
  const dir = campaign()
  try {
    const fetchImpl = fakeFetch([
      ['/search/companies', SEARCH],
      ['/company/09712230', COMPANY('Dissolved', '31 July 2015', ['99999 - Dormant Company'])],
      ['intellectgroup.co.uk', '<footer>© 2023 Intellect Group. All Rights Reserved.</footer>'],
      ['register-of-licensed-sponsors', '<a href="https://assets.example/SP_-_Worker_2026-11-12.csv">csv</a>'],
      ['.csv', CSV],
    ])
    const dry = await checkSource({ sites: join(dir, 'campaign', 'sites'), secrets: join(dir, 'campaign', 'secrets') }, 'Intellect Group', { fetchImpl, today: '2026-11-16' })
    assert.equal(dry.verdict, 'fail')
    assert.equal(dry.verified.companies_house.number, '09712230')
    assert.equal(dry.verified.site_names_company, false)
    assert.deepEqual(dry.verified.sponsor_licence, { listed: false })
    assert.equal(dry.written, false)
    assert.equal(JSON.parse(readFileSync(join(dir, 'campaign', 'sites', 'employers.json'), 'utf8')).employers[0].verified, undefined)
    const wrote = await checkSource({ sites: join(dir, 'campaign', 'sites'), secrets: join(dir, 'campaign', 'secrets') }, 'Intellect Group', { fetchImpl, today: '2026-11-16', write: true })
    assert.equal(wrote.written, true)
    const saved = JSON.parse(readFileSync(join(dir, 'campaign', 'sites', 'employers.json'), 'utf8')).employers[0]
    assert.equal(saved.verified.verdict, 'fail')
    assert.equal(saved.verified.checked_at, '2026-11-16')
    assert.match(saved.verified.by, /hj source check/)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('checkSource: --add records a new agency with its kind; a name not in the file and no --add writes nothing', async () => {
  const dir = campaign()
  const where = { sites: join(dir, 'campaign', 'sites'), secrets: join(dir, 'campaign', 'secrets') }
  try {
    const search = `<ul class="results-list">${item('07000001', 'BRIGHT TALENT LIMITED', 'Incorporated on 2 May 2012')}</ul>`
    const fetchImpl = fakeFetch([
      ['/search/companies', search],
      ['/company/07000001', COMPANY('Active', '2 May 2012', ['78109 - Other activities of employment placement agencies'])],
      ['brighttalent.example', '<p>Bright Talent Limited is registered in England, no. 07000001</p>'],
      ['register-of-licensed-sponsors', '<a href="https://assets.example/SP_.csv">csv</a>'],
      ['.csv', CSV],
    ])
    const none = await checkSource(where, 'Bright Talent', { fetchImpl, today: '2026-11-16', write: true, website: 'https://brighttalent.example' })
    assert.equal(none.verdict, 'pass')
    assert.equal(none.written, false)
    assert.match(none.note, /not in employers\.json/)
    const added = await checkSource(where, 'Bright Talent', { fetchImpl, today: '2026-11-16', write: true, add: 'agency', website: 'https://brighttalent.example', why: 'AI and data recruiter, Manchester' })
    assert.equal(added.written, true)
    const e = JSON.parse(readFileSync(join(where.sites, 'employers.json'), 'utf8')).employers.find(x => x.name === 'Bright Talent')
    assert.equal(e.kind, 'agency')
    assert.equal(e.website, 'https://brighttalent.example')
    assert.equal(e.verified.verdict, 'pass')
    assert.equal(e.why, 'AI and data recruiter, Manchester')
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('the API is used when the owner\'s key file exists, with the key never in the result', async () => {
  const dir = campaign()
  const where = { sites: join(dir, 'campaign', 'sites'), secrets: join(dir, 'campaign', 'secrets') }
  mkdirSync(where.secrets, { recursive: true })
  writeFileSync(join(where.secrets, 'companies-house.env'), 'COMPANIES_HOUSE_API_KEY=abc123secret\n')
  try {
    const seen = []
    const fetchImpl = async (url, init = {}) => {
      seen.push({ url: String(url), auth: init.headers?.authorization ?? null })
      if (String(url).includes('api.company-information.service.gov.uk/search/companies')) return { ok: true, status: 200, text: async () => JSON.stringify({ items: [{ company_number: '09712230', title: 'INTELLECT GROUP LTD', company_status: 'dissolved', date_of_cessation: '2025-09-16', date_of_creation: '2015-07-31', address_snippet: 'London' }] }) }
      if (String(url).includes('api.company-information.service.gov.uk/company/09712230')) return { ok: true, status: 200, text: async () => JSON.stringify({ company_status: 'dissolved', date_of_creation: '2015-07-31', sic_codes: ['99999'] }) }
      if (String(url).includes('register-of-licensed-sponsors')) return { ok: true, status: 200, text: async () => '<a href="https://assets.example/SP_.csv">x</a>' }
      if (String(url).endsWith('.csv')) return { ok: true, status: 200, text: async () => CSV }
      return { ok: false, status: 404, text: async () => '' }
    }
    const r = await checkSource(where, 'Intellect Group', { fetchImpl, today: '2026-11-16' })
    assert.equal(r.verdict, 'fail')
    assert.equal(r.verified.companies_house.via, 'api')
    assert.ok(seen.some(s => s.auth && s.auth.startsWith('Basic ')))
    assert.ok(!JSON.stringify(r).includes('abc123secret'))
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('checkSource: a company number on the website wins over a same-named dissolved company (Orbis, 2026-11-16)', async () => {
  const dir = campaign()
  const where = { sites: join(dir, 'campaign', 'sites'), secrets: join(dir, 'campaign', 'secrets') }
  try {
    const search = `<ul class="results-list">${item('02987362', 'ORBIS CONSULTANTS LIMITED', 'Dissolved on 10 August 2010')}</ul>`
    const fetchImpl = fakeFetch([
      ['/search/companies', search],
      ['/company/09749682', '<title>ORBIS CONSULTANTS LTD overview - GOV.UK</title>' + COMPANY('Active', '1 September 2015', ['78109 - placement'])],
      ['/company/02987362', COMPANY('Dissolved', '7 November 1994', ['9305 - x'])],
      ['weareorbis.example/privacy', 'We are Orbis Consultants LTD, Company Registration No. 09749682'],
      ['weareorbis.example', '<a href="/privacy-policy/">Privacy</a>'],
      ['register-of-licensed-sponsors', '<a href="https://assets.example/SP_.csv">csv</a>'],
      ['.csv', CSV],
    ])
    const r = await checkSource(where, 'Orbis Consultants', { fetchImpl, today: '2026-11-16', kind: 'agency', website: 'https://weareorbis.example' })
    assert.equal(r.verdict, 'pass')
    assert.equal(r.verified.companies_house.number, '09749682')
    assert.equal(r.verified.companies_house.found_by, 'website number')
    assert.equal(r.verified.site_names_company, true)
  } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('registry host patterns match: <board>, * and wd<N> stand for one label; prose and a whole-host placeholder match nothing (2026-11-26: Teamtailor postings read as source unknown)', async () => {
  const { hostMatches } = await import('../lib/source.mjs')
  assert.equal(hostMatches('example-board-1.teamtailor.com', '<board>.teamtailor.com'), true)
  assert.equal(hostMatches('clarion.wd3.myworkdayjobs.com', '*.wd<N>.myworkdayjobs.com'), true)
  assert.equal(hostMatches('acme.workable.com', '<board>.workable.com'), true)
  assert.equal(hostMatches('apply.workable.com', 'apply.workable.com'), true)
  assert.equal(hostMatches('jobs.ashbyhq.com', 'ashbyhq.com'), true, 'a plain host still matches its subdomains')
  assert.equal(hostMatches('recruiting2.ultipro.com', 'recruiting.ultipro.com / recruiting2.ultipro.com'), true)
  assert.equal(hostMatches('teamtailor.com.evil.test', '<board>.teamtailor.com'), false)
  assert.equal(hostMatches('careers.exampleco10.tech', 'careers pages served by Teamtailor'), false)
  assert.equal(hostMatches('careers.example-site-2.test', '<employer careers host>/vacancies/<id>/<slug>.html'), false)
})
