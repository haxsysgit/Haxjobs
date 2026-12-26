// Plan 021: the first session's state, its question budget, and the gaps that close when their path is written.
// Every test builds its own person folder under a temp home.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initPackAt, initPerson } from '../lib/init.mjs'
import { answer, answerNeed, answersOf, ask, asGapsText, BUDGET, finish, firstThree, gaps, needs, needsCards, nextScreen, note, notes, pathTable, read, set, setPath, view } from '../lib/onboard.mjs'
import { modelAdd } from '../lib/modelset.mjs'
import { get as modelGet, loadModel } from '../lib/model.mjs'
import { loadProfiles } from '../lib/profile.mjs'
import { postingGates, rightToWorkDates } from '../lib/gates.mjs'
import { build } from '../model/build.mjs'
import { readUserSettings } from '../lib/user-settings.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

function person() {
  const home = mkdtempSync(join(tmpdir(), 'hj-onboard-'))
  const r = initPerson('Ada Example', { home })
  return { home, dir: r.dir, done: () => rmSync(home, { recursive: true, force: true }) }
}

test('set: the state moves one step forward, never back and never straight to done', () => {
  const p = person()
  try {
    assert.equal(read(p.dir).state, 'material')
    assert.equal(set(p.dir, { state: 'reading' }).state, 'reading')
    assert.equal(set(p.dir, { state: 'questions' }).state, 'questions')
    assert.equal(set(p.dir, { state: 'direction' }).state, 'direction')
    assert.equal(set(p.dir, { state: 'first_score' }).state, 'first_score')
    assert.throws(() => set(p.dir, { state: 'done' }), /finished by hj onboard finish/)
    assert.throws(() => set(p.dir, { state: 'questions' }), /does not go back/)
  } finally {
    p.done()
  }
})

test('set: a state cannot be skipped, and a dry run writes nothing', () => {
  const p = person()
  try {
    assert.throws(() => set(p.dir, { state: 'questions' }), /moves to reading next, not questions/)
    const r = set(p.dir, { state: 'reading', dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(read(p.dir).state, 'material')
    assert.throws(() => set(p.dir, { state: 'nowhere' }), /state must be one of/)
  } finally {
    p.done()
  }
})

test('ask: a question is recorded with its path, line and number, and moves the state to questions', () => {
  const p = person()
  try {
    set(p.dir, { state: 'reading' })
    const r = ask(p.dir, { about: 'experience/excellerate-services.summary', line: 'a corporate building kept to a high cleaning standard', question: 'Who used the building you clean, and what changed for them?' })
    assert.equal(r.n, 1)
    assert.equal(r.questions_asked, 1)
    assert.equal(r.state, 'questions')
    const state = read(p.dir)
    assert.equal(state.questions.length, 1)
    assert.equal(state.questions[0].about, 'experience/excellerate-services.summary')
    assert.match(state.questions[0].asked_at, /^\d{4}-\d{2}-\d{2}T/)
  } finally {
    p.done()
  }
})

test('ask: the material comes first; a bad path or a missing line is refused', () => {
  const p = person()
  try {
    assert.throws(() => ask(p.dir, { about: 'person/identity', line: 'x' }), /read the material first/)
    set(p.dir, { state: 'reading' })
    assert.throws(() => ask(p.dir, { about: 'not a path', line: 'x' }), /--about must be a model path/)
    assert.throws(() => ask(p.dir, { about: 'person/identity', line: '  ' }), /--line/)
  } finally {
    p.done()
  }
})

test('ask: seven questions are allowed and the eighth is refused, with the notes named', () => {
  const p = person()
  try {
    set(p.dir, { state: 'reading' })
    for (let n = 1; n <= BUDGET; n++) ask(p.dir, { about: 'person/identity', line: `line ${n}` })
    assert.equal(read(p.dir).questions_asked, BUDGET)
    assert.throws(() => ask(p.dir, { about: 'person/identity', line: 'one more' }), /at most 7 questions.*hj onboard note/)
  } finally {
    p.done()
  }
})

test('ask: a dry run records nothing', () => {
  const p = person()
  try {
    set(p.dir, { state: 'reading' })
    const r = ask(p.dir, { about: 'person/identity', line: 'x', dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(read(p.dir).questions_asked, 0)
  } finally {
    p.done()
  }
})

test('gaps: an information_missing gap is open until the path in its about resolves', () => {
  const p = person()
  try {
    modelAdd(p.dir, {
      id: 'gap/stakeholders-acme', values: { what: 'No stakeholder work described', kind: 'information_missing', themes: ['stakeholders'], seen_in: [], about: 'experience/acme.summary' },
      source: 'The CV says nothing about who used it', why: 'A role asked for stakeholder work', status: 'document_reported', usage: 'history_only',
    })
    let rows = gaps(p.dir)
    assert.equal(rows.length, 1)
    assert.equal(rows[0].open, true)
    assert.equal(rows[0].about, 'experience/acme.summary')
    assert.match(asGapsText(rows), /^open gap\/stakeholders-acme/)
    modelAdd(p.dir, {
      id: 'experience/acme', values: { employer: 'Acme', title: 'Analyst', summary: 'Worked with the finance team on reporting' },
      source: 'The person, asked on 2026-12-08', why: 'They answered the gap', status: 'user_reported', usage: 'usable',
    })
    rows = gaps(p.dir)
    assert.equal(rows[0].open, false)
    assert.match(asGapsText(rows), /^closed gap\/stakeholders-acme/)
    assert.deepEqual(gaps(p.dir, { theme: 'stakeholders' }).map((r) => r.id), ['gap/stakeholders-acme'])
    assert.deepEqual(gaps(p.dir, { theme: 'security' }), [])
  } finally {
    p.done()
  }
})

test('the onboard skill carries the three tests, the budget and the order (content guard)', () => {
  const file = join(HERE, '..', '..', '.agents', 'skills', 'onboard', 'SKILL.md')
  assert.ok(existsSync(file))
  const text = readFileSync(file, 'utf8')
  assert.match(text, /A question is asked only when all three hold/)
  assert.match(text, /cannot be read from the material/)
  assert.match(text, /About six questions in all\. Seven is the most/)
  assert.match(text, /Do not ask for a phone number, a postal address, equality answers/)
  assert.match(text, /The person has just arrived/)
  assert.match(text, /onboard_ask/)
  // The frontmatter must parse: an unquoted colon-space in the description made the loader drop the skill silently
  // (found in the Dev run of 2026-12-08). The description is one plain scalar with no colon-space in it.
  const description = text.split('\n').find((line) => line.startsWith('description: '))
  assert.ok(description, 'the skill has a description')
  assert.ok(!/: /.test(description.slice('description: '.length)), 'the description may not hold an unquoted colon-space')
})

// ---- Plan 016: the pack from nothing, the first question's paths, and every answer written where the plan says ----

/** A pack made from the template in a temporary folder, and a way to remove it. */
function pack(name = 'Ada Example') {
  const home = mkdtempSync(join(tmpdir(), 'hj-pack-'))
  const root = join(home, 'person')
  const r = initPackAt(root, { name })
  return { home, root, made: r, done: () => rmSync(home, { recursive: true, force: true }) }
}
const W016 = { by: 'owner', model: 'haxjobs-app' }

test('onboard start: a whole pack from nothing, in the folder it is given, and never over one', () => {
  const p = pack()
  try {
    for (const f of ['hax.person.json', 'onboarding.json', 'model/build.json', 'model/names.json', 'bank.json', 'campaign/profiles.json', 'rules.md']) {
      assert.ok(existsSync(join(p.root, f)), f)
    }
    const state = read(p.root)
    assert.equal(state.state, 'material')
    assert.equal(state.path, null)
    assert.equal(state.depth, 'quick')
    assert.deepEqual(state.answers, {})
    assert.deepEqual(loadProfiles(p.root).profiles, [], 'a new pack has no line of work on')
    const built = build({ root: p.root })
    assert.deepEqual(built.problems, [], 'the pack a new person gets has a model that builds')
    assert.equal(readFileSync(join(p.root, 'model', 'build.json'), 'utf8'), built.text, 'and the built file is what the objects build now')
    assert.throws(() => initPackAt(p.root, { name: 'Someone Else' }), /already holds a person's pack/)
    const full = join(p.home, 'not-empty')
    mkdirSync(full)
    writeFileSync(join(full, 'x.txt'), 'x')
    assert.throws(() => initPackAt(full, { name: 'Someone Else' }), /is not empty/)
    assert.throws(() => initPackAt(join(p.home, 'no-name'), {}), /--name/)
    const dry = initPackAt(join(p.home, 'dry'), { name: 'Dry Run', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.ok(!existsSync(join(p.home, 'dry')))
  } finally { p.done() }
})

test('the path: one of the seven, and its own questions follow', () => {
  const p = pack()
  try {
    assert.equal(read(p.root).path, null)
    const out = setPath(p.root, { ...W016, path: 'uni' })
    assert.equal(out.path, 'uni')
    assert.equal(out.next, 'name')
    assert.deepEqual(out.first, ['analysis', 'support'])
    assert.equal(read(p.root).path, 'uni')
    assert.equal(read(p.root).state, 'questions')
    assert.deepEqual(read(p.root).questions.at(-1).key, 'path')
    assert.throws(() => setPath(p.root, { ...W016, path: 'astronaut' }), /is not one of the paths; they are school, uni, grad, better, change, now, back/)
    // a question of a path the person is not on is refused, not silently written
    assert.throws(() => answer(p.root, { ...W016, key: 'notice', value: 'none' }), /is a question on the better path/)
    assert.throws(() => answer(p.root, { ...W016, key: 'nonsense', value: 'x' }), /is not a question in setup/)
  } finally { p.done() }
})

test('the six things land where the plan says, and nothing else appears in the model', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'now' })
    const at = (key, value) => answer(p.root, { ...W016, key, value })
    assert.equal(at('name', 'Ada Example').next, 'where')
    at('email', 'ada@example.test')
    assert.equal(modelGet(p.root, 'person/identity.full_name').value, 'Ada Example')
    assert.equal(modelGet(p.root, 'person/identity.given_name').value, 'Ada')
    assert.equal(modelGet(p.root, 'person/identity.family_name').value, 'Example')
    assert.equal(modelGet(p.root, 'person/contact.email').value, 'ada@example.test')
    at('place', 'Barking')
    at('country', 'Exampleland')
    at('time_zone', 'UTC')
    at('currency', 'USD')
    at('travel', '1-hour')
    assert.equal(modelGet(p.root, 'preference/location.home').value, 'Barking')
    assert.deepEqual(modelGet(p.root, 'preference/location.places').value, ['Barking'])
    assert.deepEqual(modelGet(p.root, 'preference/location.commute_ok').value, ['Up to 1 hour'])
    assert.equal(at('rtw', 'yes').next, 'soon')
    assert.equal(modelGet(p.root, 'person/right-to-work.sponsorship_now').value, false)
    assert.equal(modelGet(p.root, 'person/right-to-work.public_wording').meta.usage, 'usable')
    assert.equal(modelGet(p.root, 'person/right-to-work.route').ok, false, 'nothing is guessed about the route')
    at('soon', 'this-week')
    at('jobcentre', 'yes')
    at('last_role', 'Barista at Costa')
    at('did_what', 'Served customers and closed the till')
    assert.equal(modelGet(p.root, 'experience/barista-at-costa.title').value, 'Barista at Costa')
    assert.equal(modelGet(p.root, 'experience/barista-at-costa.summary').value, 'Served customers and closed the till')
    assert.equal(modelGet(p.root, 'experience/barista-at-costa.summary').meta.usage, 'confirm_first')
    assert.equal(at('want', ['customer-service', 'kitchen']).next, 'when')
    const profiles = loadProfiles(p.root).profiles
    assert.deepEqual(profiles.map((x) => x.id), ['customer-service', 'kitchen'])
    assert.deepEqual(profiles[0].lead_with, ['experience/barista-at-costa'])
    assert.deepEqual(profiles[0].covers.slice(0, 2), ['Customer Service Assistant', 'Retail Assistant'])
    assert.equal(at('when', 'part-time').next, 'when')
    assert.equal(modelGet(p.root, 'person/availability.work_schedule').value, 'Part time')
    at('start', 'now')
    assert.equal(at('wait_days', '14').next, 'when')
    assert.equal(at('checks_per_look', '3').next, 'doors')
    assert.equal(readUserSettings(p.root).waiting.reply_days, 14)
    assert.equal(readUserSettings(p.root).watch.checks_per_look, 3)
    assert.equal(modelGet(p.root, 'person/availability.earliest_start').value, 'Can start now.')
    at('doors', ['food-hygiene'])
    assert.deepEqual(modelGet(p.root, 'person/background.further_qualifications').value, ['Food hygiene'])
    assert.equal(modelGet(p.root, 'person/background.further_qualifications').meta.usage, 'form_only')
    at('never', 'night shifts')
    assert.deepEqual(loadProfiles(p.root).out_of_scope.map((x) => x.covers), [['night shifts']])
    assert.equal(at('understood', true).next, 'may')
    assert.equal(at('may', true).next, 'deck')
    // Only the objects those answers needed: no employer, no date, no route was invented.
    assert.deepEqual(Object.keys(loadModel(p.root).objects).filter((id) => !id.startsWith('source/')).sort(),
      ['experience/barista-at-costa', 'person/availability', 'person/background', 'person/contact', 'person/identity', 'person/right-to-work', 'preference/location'])
    // every value says where it came from, and that source is a short setup id, not a sentence
    for (const id of Object.keys(loadModel(p.root).objects).filter((x) => x.startsWith('source/'))) assert.match(id, /^source\/owner-\d{4}-\d{2}-\d{2}-setup-/)
  } finally { p.done() }
})

test('a bad answer is refused with a sentence, and a dry run writes nothing', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'uni' })
    assert.throws(() => answer(p.root, { ...W016, key: 'rtw', value: 'maybe' }), /takes one of yes, limits, no/)
    assert.throws(() => answer(p.root, { ...W016, key: 'email', value: 'not-an-email' }), /needs an email address/)
    assert.throws(() => answer(p.root, { ...W016, key: 'want', value: [] }), /at least one kind of work/)
    assert.throws(() => answer(p.root, { ...W016, key: 'want', value: ['astronaut'] }), /has no line called/)
    assert.throws(() => answer(p.root, { ...W016, key: 'place', value: '   ' }), /needs an answer/)
    assert.throws(() => answer(p.root, { ...W016, key: 'year', value: 'sixth' }), /takes one of first, second, penultimate, final, masters/)
    assert.throws(() => answer(p.root, { ...W016, key: 'visa_until', value: 'next year' }), /needs a date as YYYY-MM-DD/)
    assert.throws(() => answer(p.root, { ...W016, key: 'cv', value: 'cv.pdf' }), /is not one of the documents kept/)
    const before = readFileSync(join(p.root, 'onboarding.json'), 'utf8')
    const dry = answer(p.root, { ...W016, key: 'name', value: 'Ada', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(readFileSync(join(p.root, 'onboarding.json'), 'utf8'), before)
    assert.equal(read(p.root).answers.name, undefined)
  } finally { p.done() }
})

test('right to work: needing sponsorship fails a posting that offers none; a visa end date stays form-only', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'grad' })
    answer(p.root, { ...W016, key: 'rtw', value: 'no' })
    answer(p.root, { ...W016, key: 'visa_until', value: '2028-10-16' })
    const dates = rightToWorkDates((path) => modelGet(p.root, path))
    assert.equal(dates.sponsorshipNow, true)
    const posting = 'We are sorry, we cannot offer visa sponsorship for this role.'
    const gated = postingGates(posting, dates)
    assert.equal(gated.verdict, 'fail')
    assert.equal(gated.gates[0].gate, 'sponsorship')
    assert.match(gated.gates[0].rule, /needs sponsorship/)
    assert.equal(postingGates(posting, { ...dates, sponsorshipNow: undefined }).verdict, 'pass')
    assert.equal(modelGet(p.root, 'person/right-to-work.valid_until').value, '2028-10-16')
    assert.equal(modelGet(p.root, 'person/right-to-work.valid_until').meta.usage, 'form_only')
    assert.equal(postingGates('You must have the right to work in the UK without sponsorship.', dates).verdict, 'fail')
  } finally { p.done() }
})

test('a person with full right to work is not stopped by a posting that offers none', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'grad' })
    answer(p.root, { ...W016, key: 'rtw', value: 'yes' })
    const dates = rightToWorkDates((path) => modelGet(p.root, path))
    assert.equal(dates.sponsorshipNow, false)
    assert.equal(postingGates('We cannot offer visa sponsorship for this role.', dates).verdict, 'pass')
  } finally { p.done() }
})

test('a reload lands on the same screen, and the view carries the table the page draws from', () => {
  const p = pack()
  try {
    assert.equal(view(p.root).next, 'hello')
    setPath(p.root, { ...W016, path: 'school' })
    assert.equal(view(p.root).next, 'name')
    answer(p.root, { ...W016, key: 'name', value: 'Ada' })
    let v = view(p.root)
    assert.equal(v.next, 'where')
    assert.equal(v.path, 'school')
    assert.equal(v.depth, 'quick')
    assert.equal(v.answers.name, 'Ada')
    assert.equal(v.flow.paths.length, 7)
    assert.equal(v.flow.lines.length, 10)
    assert.ok(v.flow.questions.every((q) => typeof q.question === 'string' && q.question.length > 4))
    for (const q of v.flow.questions) assert.ok(!q.question.includes('\u2014'), 'no em dashes in question text')
    answer(p.root, { ...W016, key: 'place', value: 'Barking' })
    answer(p.root, { ...W016, key: 'country', value: 'Exampleland' })
    answer(p.root, { ...W016, key: 'time_zone', value: 'UTC' })
    answer(p.root, { ...W016, key: 'currency', value: 'USD' })
    answer(p.root, { ...W016, key: 'rtw', value: 'limits' })
    assert.equal(view(p.root).next, 'age18')
    answer(p.root, { ...W016, key: 'age18', value: 'no' })
    assert.equal(view(p.root).next, 'finish')
    answer(p.root, { ...W016, key: 'finish', value: 'next-year' })
    assert.equal(view(p.root).next, 'done')
    // A CV makes the depth standard.
    writeFileSync(join(p.root, 'documents', 'ada-cv.txt'), 'Barista, Costa, 2024 to 2026')
    answer(p.root, { ...W016, key: 'cv', value: 'ada-cv.txt' })
    assert.equal(view(p.root).depth, 'standard')
    assert.equal(view(p.root).next, 'want')
  } finally { p.done() }
})

test('the answers of a pack are the page own map, and the questions list keeps the order they came in', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'back' })
    answer(p.root, { ...W016, key: 'name', value: 'Ada' })
    const state = read(p.root)
    assert.deepEqual(state.questions.map((q) => q.key), ['path', 'name'])
    assert.deepEqual(Object.keys(answersOf(state)), ['path', 'name'])
    assert.equal(answersOf(state).name, 'Ada')
    assert.equal(nextScreen(state), 'where')
  } finally { p.done() }
})

test('the first three: the best roles still to send, and finish accepts them for a person with no CV', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'uni' })
    answer(p.root, { ...W016, key: 'rtw', value: 'yes' })
    answer(p.root, { ...W016, key: 'want', value: ['analysis'] })
    assert.deepEqual(firstThree(p.root).roles, [])
    const line = (app, verdict, score, company, ts) => JSON.stringify({ ts, event: 'role/scored', app_id: app, campaign_id: 'x', model_revision: 1, by: 'agent', model: 'deepseek-flash', company, role: 'Analyst', url: 'https://example.test/' + app, first_seen_at: ts.slice(0, 10), verdict, score, track: 't1' })
    writeFileSync(join(p.root, 'campaign', 'timeline.jsonl'), [
      line('2026-12-11-a', 'APPLY', 80, 'Acme', '2026-12-11T09:00:00Z'),
      line('2026-12-11-b', 'APPLY', 90, 'Bolt', '2026-12-11T10:00:00Z'),
      line('2026-12-11-c', 'MAYBE', 60, 'Cyan', '2026-12-11T11:00:00Z'),
      line('2026-12-11-d', 'SKIP', 10, 'Nope', '2026-12-11T12:00:00Z'),
      line('2026-12-11-e', 'APPLY', 70, 'Done', '2026-12-11T13:00:00Z'),
    ].join('\n') + '\n')
    const first = firstThree(p.root)
    assert.deepEqual(first.roles.map((r) => r.app_id), ['2026-12-11-b', '2026-12-11-a', '2026-12-11-e'])
    assert.equal(first.ready, true)
    assert.equal(first.scored, 5)
    // a sent role is no longer a card
    writeFileSync(join(p.root, 'campaign', 'timeline.jsonl'), [
      line('2026-12-11-a', 'APPLY', 80, 'Acme', '2026-12-11T09:00:00Z'),
      line('2026-12-11-b', 'APPLY', 90, 'Bolt', '2026-12-11T10:00:00Z'),
      line('2026-12-11-c', 'MAYBE', 60, 'Cyan', '2026-12-11T11:00:00Z'),
      JSON.stringify({ ts: '2026-12-11T14:00:00Z', event: 'application/submitted', app_id: '2026-12-11-b', campaign_id: 'x', model_revision: 1, by: 'owner', model: 'haxjobs-app', submitted_at: '2026-12-11', treatment: 'T1', source: 'ashby', first_seen_at: '2026-12-11' }),
    ].join('\n') + '\n')
    assert.deepEqual(firstThree(p.root).roles.map((r) => r.app_id), ['2026-12-11-a', '2026-12-11-c'])
    // finish: the gates are set, one line of work is kept, three roles are scored, so the first session can end
    const done = finish(p.root, { dryRun: true })
    assert.equal(done.state, 'done')
  } finally { p.done() }
})

const UNIFIED_DEFAULTS = { find: 'always', prepare: 'always', submit: 'named', declarations: 'ask', signin: 'ask', messages: 'ask', notes: 'ask', browser: 'ask', away: 'always', docs: 'always' }

test('the permission set: What Hax may do writes the unified hax.permissions/1 rows, and the view carries them', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'grad' })
    assert.equal(read(p.root).answers.may, undefined)
    const before = view(p.root).permissions
    assert.equal(before.schema, 'hax.permissions/1')
    assert.equal(before.state, 'defaults', 'a new pack starts from the documented defaults')
    assert.deepEqual(before.values, UNIFIED_DEFAULTS)
    assert.equal(before.values.submit, 'named')
    assert.equal(before.rows.length, 10)
    const said = answer(p.root, { ...W016, key: 'may', value: true })
    assert.equal(said.key, 'may')
    assert.deepEqual(said.wrote, ['campaign/permissions.json'])
    const file = JSON.parse(readFileSync(join(p.root, 'campaign', 'permissions.json'), 'utf8'))
    assert.equal(file.schema, 'hax.permissions/1')
    assert.equal(file.values.submit, 'named')
    assert.deepEqual(file.values, UNIFIED_DEFAULTS)
    assert.equal(file.schema === 'haxjobs.permissions/1', false)
    const after = view(p.root).permissions
    assert.equal(after.schema, 'hax.permissions/1')
    assert.equal(after.state, 'saved')
    assert.deepEqual(after.values, UNIFIED_DEFAULTS)
    assert.equal(after.rows.length, 10)
    assert.equal(after.rows.find((r) => r.id === 'submit').locked, true)
    assert.equal(after.values.submit, 'named')
  } finally { p.done() }
})

test('the permission set: an old haxjobs.permissions/1 file is read safely and migrated on the may answer', () => {
  const p = pack()
  try {
    writeFileSync(join(p.root, 'campaign', 'permissions.json'), JSON.stringify({
      schema: 'haxjobs.permissions/1',
      mode: 'ask_first',
      ways: { apply: 'tell_me_after', message: 'tell_me_after', chase: 'tell_me_after', smaller_boards: 'ask_first', calendar: 'ask_first' },
    }))
    const before = view(p.root).permissions
    assert.equal(before.schema, 'hax.permissions/1')
    assert.equal(before.state, 'migrated')
    assert.equal(before.closed, false)
    assert.equal(before.values.messages, 'always', 'the old message/chase choice is kept')
    assert.equal(before.values.submit, 'named', 'the old apply choice never moves submit')
    assert.equal(before.migrated.from, 'haxjobs.permissions/1')
    assert.ok(before.migrated.notices.some((n) => /apply and smaller_boards/.test(n)))
    assert.equal(before.ways.message, 'tell_me_after', 'the deprecated read-only view for the old You page still carries it')
    setPath(p.root, { ...W016, path: 'grad' })
    const said = answer(p.root, { ...W016, key: 'may', value: true })
    assert.deepEqual(said.wrote, ['campaign/permissions.json'])
    const file = JSON.parse(readFileSync(join(p.root, 'campaign', 'permissions.json'), 'utf8'))
    assert.equal(file.schema, 'hax.permissions/1')
    assert.equal(file.values.messages, 'always', 'migration keeps the choice')
    assert.equal(file.values.submit, 'named')
    assert.equal(file.values.notes, 'ask')
    const after = view(p.root).permissions
    assert.equal(after.state, 'saved')
    assert.equal(after.values.messages, 'always')
    assert.equal(after.values.submit, 'named')
  } finally { p.done() }
})

test('the permission set: a corrupt or foreign permissions file fails closed in onboarding', () => {
  const p = pack()
  try {
    writeFileSync(join(p.root, 'campaign', 'permissions.json'), '{ not json')
    const bad = view(p.root).permissions
    assert.equal(bad.valid, false)
    assert.equal(bad.closed, true)
    assert.equal(bad.state, 'invalid')
    assert.equal(bad.values.submit, 'named')
    assert.equal(bad.values.messages, 'never')
    assert.equal(bad.values.notes, 'never')
    assert.equal(bad.values.browser, 'never')
    setPath(p.root, { ...W016, path: 'grad' })
    assert.throws(() => answer(p.root, { ...W016, key: 'may', value: true }), /cannot be trusted/)
    assert.equal(readFileSync(join(p.root, 'campaign', 'permissions.json'), 'utf8'), '{ not json', 'the corrupt file is not overwritten')
    writeFileSync(join(p.root, 'campaign', 'permissions.json'), JSON.stringify({ schema: 'someone.else/1', ways: { message: 'tell_me_after' } }))
    const foreign = view(p.root).permissions
    assert.equal(foreign.closed, true)
    assert.equal(foreign.values.messages, 'never')
    assert.equal(foreign.values.submit, 'named')
  } finally { p.done() }
})

// ---- Plan 016 S6: one Hax still needs card a day ----

const D1 = new Date('2026-12-11T10:00:00Z')
const D2 = new Date('2026-12-12T10:00:00Z')

test('one card a day: a note becomes a question today, the same card all day, another tomorrow', () => {
  const p = pack()
  try {
    assert.equal(needs(p.root, { now: D1 }).card, null, 'nothing to ask yet')
    note(p.root, { kind: 'unclear', about: 'experience/costa-coffee-barista', line: 'Barista, Costa Coffee, 2024 to 2026', note: 'No hours or whether it is still running.' })
    note(p.root, { kind: 'thin', about: 'project/python-dashboard', line: 'A Python dashboard of London bus delays', note: 'No outcome.' })
    const a = needs(p.root, { now: D1 })
    assert.ok(a.card, 'a card today')
    assert.match(a.card.question, /\?$/)
    assert.match(a.card.question, /Barista, Costa Coffee|Python dashboard/)
    assert.equal(a.waiting, 2)
    assert.equal(needs(p.root, { now: D1 }).card.id, a.card.id, 'the same card all day')
    const b = needs(p.root, { now: D2 })
    assert.notEqual(b.card.id, a.card.id, 'another card tomorrow')
    assert.equal(needs(p.root, { now: D2 }).waiting, 2)
  } finally { p.done() }
})

test('answering the card writes the words as a view object, and the note stops being a card', () => {
  const p = pack()
  try {
    note(p.root, { kind: 'unclear', about: 'experience/costa-coffee-barista', line: 'Barista, Costa Coffee, 2024 to 2026', note: 'No hours or whether it is still running.' })
    const card = needs(p.root, { now: D1 }).card
    assert.throws(() => answerNeed(p.root, { id: card.id, value: '  ', now: D1 }), /the answer is a sentence/)
    const words = 'It is still running: about 12 hours a week, weekends.'
    const out = answerNeed(p.root, { id: card.id, value: words, now: D1 })
    assert.equal(out.path, 'view/barista-costa-coffee-2024-to-2026-answered')
    assert.equal(modelGet(p.root, out.path + '.words').value, words)
    assert.equal(modelGet(p.root, out.path + '.said_on').value, '2026-12-11')
    assert.equal(modelGet(p.root, out.path + '.topic').value, 'Barista, Costa Coffee, 2024 to 2026')
    assert.equal(notes(p.root)[0].answered_on, '2026-12-11', 'the note keeps its row and says it was answered')
    assert.equal(needsCards(p.root).some((c) => c.id === card.id), false)
    assert.equal(needs(p.root, { now: D2 }).card, null, 'nothing left to ask')
    assert.throws(() => answerNeed(p.root, { id: 'note-9', value: 'x', now: D1 }), /not one of the questions waiting/)
    // a dry run writes nothing
    note(p.root, { kind: 'thin', about: 'project/x', line: 'A dashboard', note: 'No outcome.' })
    const dry = answerNeed(p.root, { id: needs(p.root, { now: D1 }).card.id, value: 'It found the late buses.', now: D1, dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(notes(p.root).filter((n) => n.answered_on).length, 1)
  } finally { p.done() }
})

test('finish accepts a bare beginner with no CV and no roles: setup ends, Hax finds the first role after it', () => {
  const p = pack()
  try {
    setPath(p.root, { ...W016, path: 'uni' })
    answer(p.root, { ...W016, key: 'rtw', value: 'yes' })
    answer(p.root, { ...W016, key: 'want', value: ['analysis'] })
    answer(p.root, { ...W016, key: 'last_role', value: 'Volunteer at a community centre' })
    answer(p.root, { ...W016, key: 'did_what', value: 'Ran the front desk and kept the rota' })
    const done = finish(p.root, { dryRun: true })
    assert.equal(done.state, 'done')
    assert.equal(done.scored, 0)
  } finally { p.done() }
})
