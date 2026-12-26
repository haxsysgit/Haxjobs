// Plan 053b slice 7: watch the next twenty real Hax runs against the twenty before, and put the old version back
// when the change is worse. Every test uses temporary app homes and temporary numbered versions; nothing touches the
// live app, the live runtime or a real person folder.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { currentNumber as releaseCurrentNumber, useVersion as releaseUseVersion } from '../../harness/dsh/bin/release.mjs'
import { registerRule, ruleHash, watchRule } from '../lib/creator/rules.mjs'
import { openStore, readEvents } from '../lib/creator/store.mjs'
import {
  activeWatch, appBusy, checkWatch, cohortMetrics, decideWatch, readWatches, selectAfterCohort, selectBeforeCohort, startWatch,
} from '../lib/creator/watch.mjs'
import { writePerson } from './helpers.mjs'

const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })
const tempDir = (prefix) => { const dir = mkdtempSync(join(tmpdir(), prefix)); made.push(dir); return dir }

const NOW = new Date('2026-12-26T12:00:00Z')
const CHECK_AT = new Date('2026-12-26T14:00:00Z')
const TARGET = { tool: 'draft_company', why: 'refused: missing field "facts"' }
const NEW_FAULT = { tool: 'contact_reach', why: 'refused: no query' }

/** Twenty real Hax runs, one a minute, on one day. */
function cohort(prefix, startIso, build = () => ({})) {
  const start = Date.parse(startIso)
  return Array.from({ length: 20 }, (_, i) => ({
    chat: `${prefix}-${i + 1}`, at: new Date(start + i * 60_000).toISOString(),
    who: 'hax', ended: 'completed', refused: 0, same_again: 0, faults: [], ...build(i),
  }))
}

const beforeRuns = (build = () => ({})) => cohort('before', '2026-12-01T09:00:00Z', build)
const afterRuns = (build = () => ({})) => cohort('after', '2026-12-26T13:00:00Z', build)

const beforeEqual = () => beforeRuns((i) => ({ faults: i < 2 ? [TARGET] : [], refused: i === 5 ? 1 : 0 }))
const afterWorse = () => afterRuns((i) => ({
  faults: i < 4 ? [TARGET] : i < 7 ? [NEW_FAULT] : [],
  refused: i < 5 ? 1 : 0,
  ended: i === 19 ? 'error' : 'completed',
}))
const afterEqual = () => afterRuns((i) => ({ faults: i < 2 ? [TARGET] : [], refused: i === 5 ? 1 : 0 }))

/** Two numbered versions in a temporary runtime, version 2 in use. */
function makeRuntime({ shapes = null } = {}) {
  const runtime = tempDir('hj-creator-watch-runtime-')
  const app = join(runtime, 'app')
  mkdirSync(app, { recursive: true })
  const manifestOf = (number) => ({
    schema: 'haxjobs.version/1', number, commit: `0000000${number}`, made_at: '2026-12-26T10:00:00.000Z',
    dsh: { dsh: '0.3.0', app: 'npm' },
    says: [number === 1 ? 'The version before.' : 'A planted bad change.'],
    tests: 1, shapes: shapes?.[number] ?? { 'hax.strategy': 1 }, files: {},
  })
  for (const number of [1, 2]) {
    const folder = join(app, String(number))
    mkdirSync(folder, { recursive: true })
    writeFileSync(join(folder, 'haxjobs-version.json'), `${JSON.stringify(manifestOf(number))}\n`)
  }
  mkdirSync(join(runtime, 'dsh', '0.3.0_npm'), { recursive: true })
  symlinkSync('2', join(app, 'current'))
  writeFileSync(join(app, 'history.jsonl'), '')
  return { runtime, app, env: { ...process.env, HAXJOBS_RUNTIME: runtime, XDG_CONFIG_HOME: join(runtime, 'config') } }
}

function makeWatchStore() {
  const home = tempDir('hj-creator-watch-home-')
  return { home, store: openStore(home) }
}

/** Real release rollback through the injected functions, with the systemd worker left alone. */
function releaseDeps(calls = []) {
  return {
    currentNumber: (opts) => releaseCurrentNumber(opts),
    useVersion: (number, opts) => { calls.push({ number, opts }); return releaseUseVersion(number, { ...opts, worker: () => false }) },
  }
}

function historyOf(runtime) {
  return readFileSync(join(runtime, 'app', 'history.jsonl'), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
}
const currentLink = (runtime) => readlinkSync(join(runtime, 'app', 'current'))
function setCurrent(runtime, number) {
  const link = join(runtime, 'app', 'current')
  rmSync(link, { force: true })
  symlinkSync(String(number), link)
}

test('a watch needs twenty real Hax runs before it starts, and keeps its snapshot', () => {
  const { store } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  const short = afterRuns().slice(0, 19).map((run) => ({ ...run, at: '2026-12-01T09:00:00Z' }))
  assert.throws(() => startWatch({ store, from: 1, to: 2, rule, runs: short, now: NOW }), /needs 20 real Hax runs before/)
  // A helper run does not count as one of the twenty.
  const withHelper = [...short, { chat: 'helper-1', at: '2026-12-01T09:20:00Z', who: 'helper', ended: 'completed', refused: 0, same_again: 0, faults: [] }]
  assert.throws(() => startWatch({ store, from: 1, to: 2, rule, runs: withHelper, now: NOW }), /needs 20 real Hax runs before/)

  const many = Array.from({ length: 25 }, (_, i) => ({
    chat: `early-${i + 1}`, at: new Date(Date.parse('2026-12-01T08:00:00Z') + i * 60_000).toISOString(),
    who: 'hax', ended: 'completed', refused: 0, same_again: 0, faults: i >= 20 ? [TARGET] : [],
  }))
  const mixed = [
    ...many,
    { chat: 'helper-x', at: '2026-12-01T09:00:00Z', who: 'helper', ended: 'completed', refused: 9, same_again: 0, faults: [] },
    { chat: 'track-x', at: '2026-12-01T09:01:00Z', who: 'track agent', ended: 'completed', refused: 9, same_again: 0, faults: [] },
  ]
  const watch = startWatch({ store, from: 1, to: 2, rule, runs: mixed, now: NOW })
  assert.equal(watch.id, 'watch-1')
  assert.equal(watch.status, 'watching')
  assert.equal(watch.before.length, 20)
  assert.equal(watch.before[0].chat, 'early-6', 'the last twenty real Hax runs are the baseline')
  assert.equal(watch.before.at(-1).chat, 'early-25')
  assert.deepEqual(watch.cursor, { at: watch.before.at(-1).at, chat: 'early-25' })
  assert.equal(watch.before_metrics.target_faults, 5)
  assert.equal(watch.before_metrics.runs, 20)
  assert.equal(watch.rule_hash, ruleHash(rule))
  assert.equal(watch.since, NOW.toISOString())
  assert.equal(activeWatch(store).id, watch.id)
  assert.throws(() => startWatch({ store, from: 1, to: 2, rule, runs: mixed, now: NOW }), /still watching/)

  // The cursor starts the after cohort after the last before run; other agents are left out.
  const after = selectAfterCohort([...mixed, ...afterRuns()], watch)
  assert.equal(after.after.length, 20)
  assert.equal(after.waiting, false)
  assert.ok(after.after.every((run) => run.chat.startsWith('after-')))
  const beforeAgain = selectBeforeCohort([...mixed, ...afterRuns()], { now: NOW })
  assert.equal(beforeAgain.before.at(-1).chat, 'early-25')
})

test('a planted bad change is rolled back automatically, the old version comes back, and the person is told', () => {
  const rt = makeRuntime()
  const { store, home } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), corrections: 0, now: NOW })
  const releaseOpts = { env: rt.env }
  const calls = []
  const told = []
  const deps = releaseDeps(calls)
  const notify = (payload) => { told.push(payload); return { id: 'hax:test:note-1' } }

  // Nineteen runs are not enough: the watch waits and changes nothing.
  const waiting = checkWatch({ store, runs: [...beforeEqual(), ...afterWorse().slice(0, 19)], now: CHECK_AT, deps, releaseOpts, notify })
  assert.equal(waiting.status, 'waiting')
  assert.equal(waiting.needed, 20)
  assert.equal(waiting.have, 19)
  assert.equal(waiting.rolled_back, false)
  assert.equal(calls.length, 0)
  assert.equal(told.length, 0)
  assert.equal(currentLink(rt.runtime), '2')
  assert.equal(activeWatch(store).id, 'watch-1')

  // The twentieth run arrives and the change is worse; the old version comes back by itself.
  const rolled = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: [{ on: '2026-12-26', kind: 'fact corrected', what: 'x' }],
    now: CHECK_AT, deps, releaseOpts, notify,
  })
  assert.equal(rolled.status, 'rolled_back')
  assert.equal(rolled.rolled_back, true)
  assert.equal(rolled.restored, 1)
  assert.equal(rolled.watched, 2)
  assert.equal(currentLink(rt.runtime), '1')
  assert.equal(releaseCurrentNumber(releaseOpts), 1)
  assert.equal(activeWatch(store), null)

  // release.mjs wrote the history entry with how: 'watch'.
  const history = historyOf(rt.runtime)
  assert.equal(history.length, 1)
  assert.equal(history[0].how, 'watch')
  assert.equal(history[0].from, 2)
  assert.equal(history[0].to, 1)
  // The call was injected, used how: 'watch', and never passed knowing.
  assert.equal(calls.length, 1)
  assert.equal(calls[0].number, 1)
  assert.equal(calls[0].opts.how, 'watch')
  assert.equal(calls[0].opts.appHome, home)
  assert.equal(Object.hasOwn(calls[0].opts, 'knowing'), false)

  // The creator log records rolled_back and the reasons, and the person was told in plain words.
  const events = readEvents(store)
  const done = events.find((event) => event.type === 'rolled_back')
  assert.ok(done, 'a rolled_back event is recorded')
  assert.equal(done.watch_id, 'watch-1')
  assert.equal(done.from, 2)
  assert.equal(done.to, 1)
  assert.equal(done.notified, true)
  assert.equal(done.note_id, 'hax:test:note-1')
  assert.equal(done.release.how, 'watch')
  assert.ok(Array.isArray(done.reasons) && done.reasons.length > 0)
  assert.ok(done.reasons.some((r) => r.code === 'target_faults_rose'))
  assert.ok(done.reasons.some((r) => r.code === 'refusals_rose'))
  assert.ok(done.reasons.some((r) => r.code === 'unfinished_rose'))
  assert.ok(done.reasons.some((r) => r.code === 'new_recurring_faults'))
  assert.ok(done.reasons.some((r) => r.code === 'corrections_rose'))
  assert.equal(told.length, 1)
  assert.equal(told[0].kind, 'rolled_back')
  assert.match(told[0].text, /version 1/)
  assert.match(told[0].text, /gone back|back/)
  assert.equal(told[0].go.place, 'you')
  assert.equal(readWatches(store)[0].status, 'rolled_back')
})

test('without an injected notifier the person is told through postForyouNote', () => {
  const rt = makeRuntime()
  const { store } = makeWatchStore()
  const personRoot = tempDir('hj-creator-watch-person-')
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  const calls = []
  const result = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: CHECK_AT,
    releaseOpts: { env: rt.env }, deps: releaseDeps(calls), personRoot,
  })
  assert.equal(result.status, 'rolled_back')
  assert.equal(result.notified, true)
  assert.equal(currentLink(rt.runtime), '1')
  const file = join(personRoot, 'campaign', 'foryou.jsonl')
  assert.ok(existsSync(file), 'the note is written on the person board')
  const note = readFileSync(file, 'utf8').trim().split('\n').map((line) => JSON.parse(line))[0]
  assert.equal(note.event, 'update/added')
  assert.equal(note.source, 'hax')
  assert.match(note.title, /version 1/)
  assert.match(note.text, /version 1/)
  assert.match(note.text, /gone back|back/)
  assert.equal(note.go.place, 'you')
  assert.equal(result.note_id, note.id)
  const done = readEvents(store).find((event) => event.type === 'rolled_back')
  assert.equal(done.note_id, note.id)
})

test('a better or equal change is not rolled back', () => {
  const rt = makeRuntime()
  const { store } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  const calls = []
  const told = []
  const result = checkWatch({
    store, runs: [...beforeEqual(), ...afterEqual()], now: CHECK_AT, releaseOpts: { env: rt.env },
    deps: releaseDeps(calls), notify: (payload) => { told.push(payload) },
  })
  assert.equal(result.status, 'held')
  assert.equal(result.rolled_back, false)
  assert.equal(currentLink(rt.runtime), '2')
  assert.equal(calls.length, 0)
  assert.equal(told.length, 0)
  assert.equal(activeWatch(store), null)
  assert.equal(readWatches(store)[0].status, 'held')
  assert.ok(readEvents(store).some((event) => event.type === 'watch_held'))
  assert.equal(historyOf(rt.runtime).length, 0)
})

test('a busy app is not rolled back, and the rollback waits for the next check', () => {
  const rt = makeRuntime()
  const { store } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  const calls = []
  const told = []
  const busy = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: CHECK_AT, releaseOpts: { env: rt.env },
    deps: releaseDeps(calls), notify: (payload) => { told.push(payload) },
    isBusy: () => ({ busy: true, reason: 'Hax is working on a job' }),
  })
  assert.equal(busy.status, 'busy')
  assert.equal(busy.rolled_back, false)
  assert.equal(busy.reason, 'Hax is working on a job')
  assert.equal(currentLink(rt.runtime), '2')
  assert.equal(calls.length, 0)
  assert.equal(told.length, 0)
  assert.equal(activeWatch(store).id, 'watch-1')
  assert.ok(readEvents(store).some((event) => event.type === 'rollback_deferred'))

  // Once the app is free, the same watch rolls back without starting a new one.
  const rolled = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: CHECK_AT, releaseOpts: { env: rt.env },
    deps: releaseDeps(calls), notify: (payload) => { told.push(payload) }, busy: false,
  })
  assert.equal(rolled.status, 'rolled_back')
  assert.equal(calls.length, 1)
  assert.equal(currentLink(rt.runtime), '1')
  assert.equal(told.length, 1)
})

test('the default busy check sees an active model lease and leaves the version alone', () => {
  const rt = makeRuntime()
  const home = tempDir('hj-creator-watch-busy-')
  writePerson(join(home, 'people', 'test'))
  writeFileSync(join(home, 'haxjobs.json'), JSON.stringify({ schema: 'haxjobs/1', people: [{ id: 'test', full_name: 'Test Person' }], open: 'test' }))
  mkdirSync(join(home, 'people', 'test', 'model'), { recursive: true })
  writeFileSync(join(home, 'people', 'test', 'model', 'LEASE.json'), JSON.stringify({
    schema: 'haxjobs.modellease/1', holder: 'haxjobs-app 99', model: 'haxjobs-app',
    since: '2026-12-26T11:00:00Z', expires: '2026-12-26T12:30:00Z',
  }))
  assert.equal(appBusy({ appHome: home, now: NOW }).busy, true)
  const store = openStore(home)
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  const calls = []
  const result = checkWatch({ store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: NOW, releaseOpts: { env: rt.env }, deps: releaseDeps(calls) })
  assert.equal(result.status, 'busy')
  assert.match(result.reason, /applicant model is in use/)
  assert.equal(currentLink(rt.runtime), '2')
  assert.equal(calls.length, 0)
})

test('a watched version that is no longer current is not rolled back', () => {
  const rt = makeRuntime()
  const { store } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  // The person already went back to version 1 by hand.
  setCurrent(rt.runtime, 1)
  const calls = []
  const told = []
  const result = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: CHECK_AT, releaseOpts: { env: rt.env },
    deps: releaseDeps(calls), notify: (payload) => { told.push(payload) },
  })
  assert.equal(result.status, 'stale')
  assert.equal(result.rolled_back, false)
  assert.equal(result.current, 1)
  assert.equal(result.watched, 2)
  assert.equal(currentLink(rt.runtime), '1')
  assert.equal(calls.length, 0)
  assert.equal(told.length, 0)
  assert.equal(historyOf(rt.runtime).length, 0)
  assert.equal(activeWatch(store), null)
  assert.ok(readEvents(store).some((event) => event.type === 'watch_skipped' && event.reason === 'version_moved'))
})

test('a newer record shape is not bypassed when going back; the refusal is recorded and told', () => {
  const rt = makeRuntime({ shapes: { 1: { 'hax.strategy': 1 }, 2: { 'hax.strategy': 2 } } })
  const { store } = makeWatchStore()
  const rule = registerRule(watchRule({ target: TARGET }))
  startWatch({ store, from: 1, to: 2, rule, runs: beforeEqual(), now: NOW })
  const calls = []
  const told = []
  const result = checkWatch({
    store, runs: [...beforeEqual(), ...afterWorse()], corrections: 1, now: CHECK_AT, releaseOpts: { env: rt.env },
    deps: releaseDeps(calls), notify: (payload) => { told.push(payload) },
  })
  assert.equal(result.status, 'refused')
  assert.equal(result.code, 'records')
  assert.equal(result.rolled_back, false)
  assert.equal(currentLink(rt.runtime), '2', 'the bad version stays in use rather than reading records it cannot read')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].opts.how, 'watch')
  assert.equal(Object.hasOwn(calls[0].opts, 'knowing'), false, 'the watch never passes knowing')
  assert.equal(historyOf(rt.runtime).length, 0)
  const refused = readEvents(store).find((event) => event.type === 'rollback_refused')
  assert.ok(refused)
  assert.equal(refused.code, 'records')
  assert.equal(refused.notified, true)
  assert.equal(told.length, 1)
  assert.equal(told[0].kind, 'rollback_refused')
  assert.match(told[0].text, /version 1/)
  assert.match(told[0].text, /cannot read/)
  assert.equal(activeWatch(store), null)
})

test('the worse rule is strict by default and the owner can set a tolerance', () => {
  const before = beforeEqual()
  const strict = registerRule(watchRule({ target: TARGET }))
  // Equal runs are not worse.
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: afterEqual() }, rule: strict }).decision, 'hold')
  // Better runs are not worse.
  const better = afterRuns((i) => ({ faults: i < 1 ? [TARGET] : [], refused: 0 }))
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: better }, rule: strict }).decision, 'hold')
  // One more refused call rolls back under the strict default.
  const oneMore = afterRuns((i) => ({ faults: i < 2 ? [TARGET] : [], refused: i === 5 ? 2 : 0 }))
  const refused = decideWatch({ before: { runs: before }, after: { runs: oneMore }, rule: strict })
  assert.equal(refused.decision, 'rollback')
  assert.ok(refused.reasons.some((r) => r.code === 'refusals_rose'))
  // The owner may allow one more refused call; two still roll back.
  const tolerant = registerRule(watchRule({ target: TARGET, tolerance: { refusals: 1 }, by: 'owner' }))
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: oneMore }, rule: tolerant }).decision, 'hold')
  const twoMore = afterRuns((i) => ({ faults: i < 2 ? [TARGET] : [], refused: i === 5 || i === 6 ? 2 : 0 }))
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: twoMore }, rule: tolerant }).decision, 'rollback')

  // A new recurring fault (three times on one day) rolls back; the same fault already recurring before is not new.
  const withNew = afterRuns((i) => ({ faults: [...(i < 2 ? [TARGET] : []), ...(i < 3 ? [NEW_FAULT] : [])] }))
  const newResult = decideWatch({ before: { runs: before }, after: { runs: withNew }, rule: strict })
  assert.equal(newResult.decision, 'rollback')
  assert.ok(newResult.reasons.some((r) => r.code === 'new_recurring_faults'))
  const bothRecurringBefore = beforeRuns((i) => ({ faults: [...(i < 2 ? [TARGET] : []), ...(i < 3 ? [NEW_FAULT] : [])] }))
  const bothRecurringAfter = afterRuns((i) => ({ faults: [...(i < 2 ? [TARGET] : []), ...(i < 3 ? [NEW_FAULT] : [])] }))
  assert.equal(decideWatch({ before: { runs: bothRecurringBefore }, after: { runs: bothRecurringAfter }, rule: strict }).decision, 'hold')
  // A recurring fault seen on two days also counts as new.
  const twoDays = afterRuns((i) => ({ faults: [...(i < 2 ? [TARGET] : []), ...([3, 4].includes(i) ? [NEW_FAULT] : [])] }))
  twoDays[3].at = '2026-12-26T13:03:00Z'
  twoDays[4].at = '2026-12-27T13:04:00Z'
  assert.ok(decideWatch({ before: { runs: before }, after: { runs: twoDays }, rule: strict }).reasons.some((r) => r.code === 'new_recurring_faults'))

  // Unfinished runs, errors and person corrections count as worse; tolerance can allow them.
  const unfinished = afterRuns((i) => ({ faults: i < 2 ? [TARGET] : [], ended: i === 19 ? 'not finished' : 'completed' }))
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: unfinished }, rule: strict }).decision, 'rollback')
  const errored = afterRuns((i) => ({ faults: i < 2 ? [TARGET] : [], ended: i === 19 ? 'error' : 'completed' }))
  const errorResult = decideWatch({ before: { runs: before }, after: { runs: errored }, rule: strict })
  assert.equal(errorResult.decision, 'rollback')
  assert.ok(errorResult.reasons.some((r) => r.code === 'errors_rose'))
  const corrections = decideWatch({ before: { runs: before }, after: { runs: afterEqual(), corrections: 1 }, rule: strict })
  assert.equal(corrections.decision, 'rollback')
  assert.ok(corrections.reasons.some((r) => r.code === 'corrections_rose'))
  const toleranceFor = registerRule(watchRule({ target: TARGET, tolerance: { corrections: 1, unfinished: 1 }, by: 'owner' }))
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: afterEqual(), corrections: 1 }, rule: toleranceFor }).decision, 'hold')
  assert.equal(decideWatch({ before: { runs: before }, after: { runs: unfinished }, rule: toleranceFor }).decision, 'hold')
  // Target fault rising is worse even when everything else is equal.
  const targetRose = afterRuns((i) => ({ faults: i < 3 ? [TARGET] : [], refused: i === 5 ? 1 : 0 }))
  assert.ok(decideWatch({ before: { runs: before }, after: { runs: targetRose }, rule: strict }).reasons.some((r) => r.code === 'target_faults_rose'))
})

test('cohort metrics count real Hax runs only and report the numbers the rule uses', () => {
  const before = cohortMetrics(beforeEqual(), { target: TARGET, corrections: 0 })
  assert.equal(before.runs, 20)
  assert.equal(before.target_faults, 2)
  assert.equal(before.refusals, 1)
  assert.equal(before.unfinished, 0)
  const after = cohortMetrics(afterWorse(), { target: TARGET, corrections: 2 })
  assert.equal(after.runs, 20)
  assert.equal(after.target_faults, 4)
  assert.equal(after.refusals, 5)
  assert.equal(after.unfinished, 1)
  assert.equal(after.errors, 1)
  assert.equal(after.corrections, 2)
  assert.deepEqual(after.recurring_faults.map((fault) => fault.key), [
    TARGET.tool + ' | ' + TARGET.why, NEW_FAULT.tool + ' | ' + NEW_FAULT.why,
  ])
  assert.equal(after.recurring_faults.find((fault) => fault.key === NEW_FAULT.tool + ' | ' + NEW_FAULT.why).times, 3)
  // Helpers and track agents are never part of a watch cohort.
  const withOthers = [
    ...beforeEqual(),
    { chat: 'helper-1', at: '2026-12-01T09:30:00Z', who: 'helper', ended: 'error', refused: 9, same_again: 0, faults: [NEW_FAULT] },
  ]
  const mixed = cohortMetrics(withOthers, { target: TARGET })
  assert.equal(mixed.runs, 20)
  assert.equal(mixed.unfinished, 0)
  assert.equal(mixed.refusals, 1)
  assert.equal(mixed.target_faults, 2)
})
