// The upcoming events read: real-shaped bullets, folder matching, file headings, missing files and the CLI.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
import { readEvents, asEventsText, EVENTS_FILE } from '../lib/events.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')

const UPCOMING = `# Upcoming events

Prologue paragraph that is not an event.

- Tue 15 Dec 2026, 18:00 to 21:00. AICamp Enterprise AI Meetup (December) and end-of-year mixer, London (address shown after registration). https://luma.com/crg9sa16. Run by AICamp with Dremio; talks from Will Martin (Data and AI Evangelist, SAP/Dremio) on open storage and Hugh Evans (Senior Developer, Aiven) on running agents; no hiring stated. Free registration. Worth it: practitioners shipping agents, and an hour of open mixer. (Found by the watch tower, 2026-12-02.)
- Wed 9 Dec 2026, 10:00 to 12:00. AI + Good Company, Founders and Coders offices, London. https://luma.com/anrn9b4a (listing https://allai.events/event/ai--good-company-2). Run by Codefully with Founders and Coders and People Behind Brands; no speakers or sponsors named, no hiring stated. Free, registration open, 31 going. Worth it: a small daytime networking room of builders and founders. (Found by the watch tower, 2026-11-27.)
- Sat 12 Dec 2026, 10:00 to 16:00. East London AI Summit 2026 and £3,000 AI Challenge, Barking. https://luma.com/edvvq1a0 (listing https://allai.events/event/east-london-ai-summit-2026--3000-ai-challenge). Run by The Program Layer; a community summit with a build challenge.
  No speakers or sponsors named, no hiring stated. Free, 9 going. Worth it: a finished, pitched build is a story for interviews.
  (Found by the watch tower, 2026-11-30.)
- Tue 15 Dec 2026, 17:30 to 20:30. What Your Evals Miss: Health LLMs at Flo, London. https://luma.com/p0c080b4 (listing https://allai.events/event/what-your-evals-miss-health-llms-at-flo). Engineering and data science leads from Flo Health on shipping health LLMs. Flo is a London health-tech that hires engineers. Free. Worth it: evaluation and health-tech are both his lines. (Found by the watch tower, 2026-11-30.)
`

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'hj-events-'))
  mkdirSync(join(root, 'campaign', 'events', 'east-london-ai-summit-2026'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'events', 'upcoming.md'), UPCOMING)
  writeFileSync(join(root, 'campaign', 'events', 'east-london-ai-summit-2026', 'challenge-research.md'),
    '# East London AI Summit 2026: the challenge\n\nPRIVATE BODY TEXT MUST NOT LEAK\n')
  writeFileSync(join(root, 'campaign', 'events', 'east-london-ai-summit-2026', 'notes.md'), 'no heading here\nPRIVATE\n')
  return root
}

test('events read parses real-shaped bullets, sorts by date and joins continuation lines', () => {
  const root = makeRoot()
  try {
    const out = readEvents(root)
    assert.equal(out.file, EVENTS_FILE)
    assert.equal(out.exists, true)
    assert.deepEqual(out.events.map((e) => e.date), ['2026-12-09', '2026-12-12', '2026-12-15', '2026-12-15'])
    assert.deepEqual(out.events.map((e) => e.name), [
      'AI + Good Company',
      'East London AI Summit 2026 and £3,000 AI Challenge',
      'AICamp Enterprise AI Meetup (December) and end-of-year mixer',
      'What Your Evals Miss: Health LLMs at Flo',
    ])

    const good = out.events.find((e) => e.name === 'AI + Good Company')
    assert.equal(good.date_text, 'Wed 9 Dec 2026')
    assert.equal(good.time, '10:00 to 12:00')
    assert.equal(good.venue, 'Founders and Coders offices, London')
    assert.equal(good.link, 'https://luma.com/anrn9b4a')
    assert.equal(good.listing, 'https://allai.events/event/ai--good-company-2')
    assert.deepEqual(good.speakers, [])
    assert.deepEqual(good.sponsors, [])
    assert.equal(good.hiring, 'No hiring stated')
    assert.equal(good.hires, false)
    assert.equal(good.cost, 'Free')
    assert.match(good.why, /small daytime networking room/)
    assert.equal(good.found_via, 'the watch tower')
    assert.equal(good.found_on, '2026-11-27')
    assert.equal(good.folder, null)
    assert.ok(good.id.startsWith('2026-12-09-'))
    assert.ok(good.details.includes('Run by Codefully'))

    const camp = out.events.find((e) => e.name.startsWith('AICamp'))
    assert.equal(camp.listing, null)
    assert.deepEqual(camp.speakers, ['Will Martin', 'Hugh Evans'])
    assert.equal(camp.speakers_note, null)
    assert.deepEqual(camp.sponsors, ['Dremio'])
    assert.equal(camp.hiring, 'No hiring stated')
    assert.equal(camp.hires, false)
    assert.equal(camp.cost, 'Free registration')

    const flo = out.events.find((e) => e.name.includes('Health LLMs at Flo'))
    assert.equal(flo.hires, true)
    assert.match(flo.hiring, /hires engineers/)
    assert.equal(flo.cost, 'Free')
    assert.equal(flo.listing, 'https://allai.events/event/what-your-evals-miss-health-llms-at-flo')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('events read ignores the Worth it section for cost and captures who speaks in words when no names are given', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-events-cost-'))
  try {
    mkdirSync(join(root, 'campaign', 'events'), { recursive: true })
    writeFileSync(join(root, 'campaign', 'events', 'upcoming.md'), `# Upcoming events

- Wed 9 Dec 2026, 12:30 arrival, talks 13:30 to evening. OWASP GenAI Security Project Agentic AI Security Summit Europe 2026, Crowne Plaza London Docklands. https://genai.owasp.org/event/example/ (listing https://allai.events/example). Run by the OWASP GenAI Security Project; the leads of the OWASP Top 10 for LLM and agentic applications, security researchers and engineering leaders for AI systems; speakers not announced yet, no hiring stated, and no ticket link or price on the page yet (last year's was registration on the OWASP site). Worth it only if tickets are free or cheap: the room is security and engineering leads who ship agents. (Found by the watch tower, 2026-12-01.)
- Tue 15 Dec 2026, 17:30 to 20:30. What Your Evals Miss: Health LLMs at Flo, London. https://luma.com/p0c080b4. Engineering and data science leads from Flo Health and Keido Labs on shipping health LLMs after the benchmarks: real-world engagement, cost of hosting fine-tuned models, psychological safety. Flo is a London health-tech that hires engineers. Free. Worth it: evaluation and health-tech are both his lines. (Found by the watch tower, 2026-11-30.)
- Sat 19 Dec 2026, 10:00 to 16:00. Prize Night, London. https://luma.com/prize. £1,500, £1,000 and £500 for the top three pitches. Worth it: practice pitches. (Found by the watch tower, 2026-12-03.)
`)
    const out = readEvents(root)
    const owasp = out.events.find((e) => e.name.startsWith('OWASP'))
    assert.equal(owasp.cost, null, 'the Worth it sentence about free or cheap tickets is not a cost')
    assert.equal(owasp.hires, false)
    assert.deepEqual(owasp.speakers, [])
    assert.equal(owasp.speakers_note, null)
    assert.match(owasp.details, /no ticket link or price/)

    const flo = out.events.find((e) => e.name.includes('Health LLMs at Flo'))
    assert.deepEqual(flo.speakers, [])
    assert.equal(flo.speakers_note, 'Engineering and data science leads from Flo Health and Keido Labs')
    assert.equal(flo.cost, 'Free')
    assert.equal(flo.hires, true)
    assert.match(asEventsText(out), /speakers: Engineering and data science leads from Flo Health and Keido Labs/)

    const prize = out.events.find((e) => e.name === 'Prize Night')
    assert.equal(prize.cost, null, 'prize money is not a ticket cost')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('events read matches the event folder and lists file names and first headings only', () => {
  const root = makeRoot()
  try {
    const out = readEvents(root)
    const summit = out.events.find((e) => e.name.startsWith('East London'))
    assert.equal(summit.folder, 'campaign/events/east-london-ai-summit-2026')
    assert.deepEqual(summit.files, [
      { name: 'challenge-research.md', title: 'East London AI Summit 2026: the challenge' },
      { name: 'notes.md', title: 'notes' },
    ])
    assert.equal(summit.time, '10:00 to 16:00')
    assert.equal(summit.venue, 'Barking')
    assert.equal(summit.link, 'https://luma.com/edvvq1a0')
    assert.equal(summit.listing, 'https://allai.events/event/east-london-ai-summit-2026--3000-ai-challenge')
    assert.equal(summit.hires, false)
    assert.equal(summit.hiring, 'No hiring stated')
    assert.match(summit.why, /finished, pitched build/)
    assert.match(summit.details, /community summit/)
    assert.ok(!JSON.stringify(out).includes('PRIVATE'), 'the file body never reaches the read')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a missing events file answers with exists false and never throws', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-events-missing-'))
  try {
    assert.deepEqual(readEvents(root), { file: EVENTS_FILE, exists: false, events: [] })
    assert.match(asEventsText(readEvents(root)), /No events file/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the CLI answers events list --json, events --json and plain text from HJ_ROOT', () => {
  const root = makeRoot()
  try {
    const env = { ...process.env, HJ_ROOT: root }
    const listed = spawnSync(process.execPath, [HJ, 'events', 'list', '--json'], { cwd: root, env, encoding: 'utf8' })
    assert.equal(listed.status, 0, listed.stderr)
    const out = JSON.parse(listed.stdout)
    assert.equal(out.file, 'campaign/events/upcoming.md')
    assert.equal(out.exists, true)
    assert.equal(out.events.length, 4)

    const plainList = spawnSync(process.execPath, [HJ, 'events', '--json'], { cwd: root, env, encoding: 'utf8' })
    assert.equal(plainList.status, 0, plainList.stderr)
    assert.equal(JSON.parse(plainList.stdout).events.length, 4)

    const text = spawnSync(process.execPath, [HJ, 'events'], { cwd: root, env, encoding: 'utf8' })
    assert.equal(text.status, 0, text.stderr)
    assert.match(text.stdout, /AI \+ Good Company/)
    assert.match(text.stdout, /East London AI Summit 2026/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
