// Plan 015 slice 3: the application form and the extra sources. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { ashbyForm, readForm, isKnockout, formText, saveForm, saveSource } from '../lib/assess/form.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')
const APP = '2026-12-09-humanoid-ai-data-collector'
const URL = 'https://jobs.ashbyhq.com/humanoid/5570dc3e-63cd-44f4-8ff2-b6979c25e868'
const ashby = JSON.parse(readFileSync(join(HERE, 'fixtures', 'assess', 'responses', 'ashby-humanoid-form.json'), 'utf8'))
const greenhouse = JSON.parse(readFileSync(join(HERE, 'fixtures', 'assess', 'responses', 'greenhouse-form.json'), 'utf8'))
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const reply = (body) => ({ ok: true, status: 200, json: async () => body, text: async () => JSON.stringify(body) })

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-assess-form-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, 'campaign', 'applications', APP, 'posting.md'), '# Posting\n\nSource: ' + URL + '\nFetched: 2026-12-09 (Ashby posting API; wording unchanged)\n\n---\n\nTitle: AI Data Collector\n')
  return root
}

test('slice 3: the Ashby form gives every field, options and all', async () => {
  let sent = null
  const fields = await ashbyForm('humanoid', '5570dc3e-63cd-44f4-8ff2-b6979c25e868', { fetchImpl: async (url, init) => { sent = { url, init }; return reply(ashby) } })
  assert.match(sent.url, /jobs\.ashbyhq\.com\/api\/non-user-graphql/)
  assert.match(sent.init.body, /organizationHostedJobsPageName/)
  assert.equal(fields.length, 5)
  assert.deepEqual(fields.map((f) => f.title), ['Name', 'Email', 'Resume', 'What is your work authorization status for the country where this role is based?', 'What are your salary expectations?'])
  assert.equal(fields[3].selectableValues.length, 3)
  assert.equal(fields[3].isRequired, true)
  assert.equal(fields[4].type, 'Number')
})

test('slice 3: the Greenhouse questions API gives its questions', async () => {
  const fields = await readForm('https://job-boards.greenhouse.io/acme/jobs/5035958101', { fetchImpl: async (url) => reply(url.includes('?questions=true') ? greenhouse : {}) })
  assert.equal(fields.how, 'Greenhouse questions API')
  assert.equal(fields.fields.length, 2)
  assert.equal(fields.fields[0].title, 'Do you have the right to work in the UK?')
  assert.deepEqual(fields.fields[0].selectableValues, ['Yes', 'No'])
  assert.equal(fields.fields[1].isRequired, false)
})

test('slice 3: the watch tower still finds its knock-outs among all fields', () => {
  const fields = [
    { title: 'Name' },
    { title: 'Do you have permanent right to work in the UK?' },
    { title: 'What are your salary expectations?' },
    { title: 'Are you currently enrolled in a degree?' },
  ]
  assert.deepEqual(fields.filter(isKnockout).map((f) => f.title), ['Do you have permanent right to work in the UK?', 'Are you currently enrolled in a degree?'])
  assert.equal(isKnockout({ title: 'Why do you want this role?' }), false)
})

test('slice 3: form.md lists one question a line with its options, then the Humanoid fixture has five', async () => {
  const fields = (await readForm(URL, { fetchImpl: async () => reply(ashby) })).fields
  const text = formText(fields, { url: URL, how: 'Ashby application form', day: '2026-12-11' })
  assert.match(text, /^# Application form/m)
  assert.match(text, /Source: https:\/\/jobs\.ashbyhq\.com\/humanoid\//)
  assert.match(text, /Read: 2026-12-11 \(Ashby application form; wording unchanged\)/)
  assert.match(text, /^4\. What is your work authorization status[^\n]*\n   options:\n   - Authorized to work without employer sponsorship\n   - Authorized to work now/m)
  assert.equal(text.split('\n').filter((l) => /^\d+\. /.test(l)).length, 5)
  const fixture = readFileSync(join(HERE, 'fixtures', 'assess', APP, 'assess', 'form.md'), 'utf8')
  assert.equal(fixture, text)
})

test('slice 3: saveForm writes assess/form.md, and a dry run writes nothing', async () => {
  const root = campaign()
  const dry = await saveForm(root, APP, { text: 'Name\nEmail\n', dryRun: true })
  assert.equal(dry.dry_run, true)
  assert.equal(existsSync(join(root, 'campaign', 'applications', APP, 'assess', 'form.md')), false)
  const r = await saveForm(root, APP, { fetchImpl: async () => reply(ashby), now: new Date('2026-12-11T12:00:00Z') })
  assert.equal(r.fields.length, 5)
  const text = readFileSync(r.file, 'utf8')
  assert.match(text, /5 questions/)
  assert.equal(text.split('\n').filter((l) => /^\d+\. /.test(l)).length, 5)
  const browser = await saveForm(root, APP, { text: 'Name\nEmail\n' })
  assert.equal(readFileSync(browser.file, 'utf8').includes('Name\nEmail'), true)
})

test('slice 3: saveSource keeps the text unchanged under sources/<n>-<label>.md', async () => {
  const root = campaign()
  const file = join(root, 'reviews.txt')
  writeFileSync(file, '3.5 out of 5\n\n42% recommend\n')
  const one = await saveSource(root, APP, { file, name: 'glassdoor-reviews', now: new Date('2026-12-11T12:00:00Z') })
  assert.match(one.file, /assess\/sources\/1-glassdoor-reviews\.md$/)
  const text = readFileSync(one.file, 'utf8')
  assert.match(text, /^# Source/m)
  assert.match(text, /Read: 2026-12-11 \(read in the browser; wording unchanged\)/)
  assert.match(text, /3\.5 out of 5\n\n42% recommend/)
  const two = await saveSource(root, APP, { url: 'https://example.com/about', fetchImpl: async () => ({ ok: true, status: 200, text: async () => '<p>They build robots for warehouses.</p>' }), now: new Date('2026-12-11T12:00:00Z') })
  assert.match(two.file, /sources\/2-example-com\.md$/)
  assert.match(readFileSync(two.file, 'utf8'), /They build robots for warehouses\./)
  assert.deepEqual(readdirSync(join(root, 'campaign', 'applications', APP, 'assess', 'sources')).sort(), ['1-glassdoor-reviews.md', '2-example-com.md'])
})

test('slice 3: hj assess form and hj assess source on the command line', () => {
  const root = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  const formFile = join(root, 'form.txt')
  writeFileSync(formFile, 'Name\nEmail\nWhat is your right to work?\n')
  const out = execFileSync('node', [HJ, 'assess', 'form', APP, '--file', formFile], { env, encoding: 'utf8' })
  assert.match(out, /wrote/)
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'assess', 'form.md'), 'utf8'), /What is your right to work/)
  const src = join(root, 'review.txt')
  writeFileSync(src, 'They are a robotics company in London.')
  execFileSync('node', [HJ, 'assess', 'source', APP, '--file', src, '--name', 'about'], { env, encoding: 'utf8' })
  assert.match(readFileSync(join(root, 'campaign', 'applications', APP, 'assess', 'sources', '1-about.md'), 'utf8'), /robotics company in London/)
})
