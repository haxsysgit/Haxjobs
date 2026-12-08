// Plan 021: the first session's state, its question budget, and the gaps that close when their path is written.
// Every test builds its own person folder under a temp home.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { initPerson } from '../lib/init.mjs'
import { ask, asGapsText, BUDGET, gaps, read, set } from '../lib/onboard.mjs'
import { modelAdd } from '../lib/modelset.mjs'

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
