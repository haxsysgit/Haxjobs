// Plan 014 S2: agency branches as records (Plan 014 Part C). The call sheet becomes data, `hj agency` writes it, and
// `hj next` names the branches due a call with a short script. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { writePerson } from './helpers.mjs'
import { loadAgencies, checkAgencies, addBranch, recordCall, setRegistration, dueCalls, branchScript } from '../lib/agency.mjs'
import { nextSteps, asNextText } from '../lib/next.mjs'
import { setUserSettings } from '../lib/user-settings.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const SCHEMA = 'hax.agencies/1'
const branch = (over = {}) => ({
  id: 'exampleco28-lewisham', agency: 'Exampleco28', branch: 'Lewisham',
  desks: ['cleaning', 'facilities'], phone: '020 8852 7494', email: 'lewisham@bluearrow.co.uk',
  checked_at: '2026-11-30', checked_url: 'https://www.bluearrow.co.uk/our-branches/lewisham/',
  registration: { status: 'registered', account: null, step: null, documents_asked: [] },
  calls: [], put_forward: [], ...over,
})

function campaign({ branches = [branch()], lines = [], file = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'hj-agency-'))
  made.push(root)
  writePerson(root)
  setUserSettings(root, { agency: { questions: 'Which shifts are open now? Is there work that is not advertised? What do you need from me to put me forward this week?' } })
  const dir = join(root, 'campaign', 'network')
  mkdirSync(dir, { recursive: true })
  if (file) writeFileSync(join(dir, 'agencies.json'), JSON.stringify({ schema: SCHEMA, reminders: { on: true }, branches }, null, 2) + '\n')
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + (lines.length ? '\n' : ''))
  return { root, file: join(dir, 'agencies.json') }
}

const event = (e) => ({ campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', ...e })

test('S2: checkAgencies refuses a branch without a phone, a bad id, an empty desk and a bad date', () => {
  assert.deepEqual(checkAgencies({ schema: SCHEMA, branches: [branch()] }), [])
  const problems = (b) => checkAgencies({ schema: SCHEMA, branches: [b] }).join('; ')
  assert.match(problems(branch({ phone: '' })), /phone/)
  assert.match(problems(branch({ id: 'Exampleco28 Lewisham' })), /id/)
  assert.match(problems(branch({ id: 'exampleco28-london' })), /id/) // an id that is not this agency and branch
  assert.match(problems(branch({ desks: [''] })), /desk/)
  assert.match(problems(branch({ checked_at: '30/11/2026' })), /checked_at/)
  assert.match(problems(branch({ checked_at: '2026-02-30' })), /checked_at/)
  assert.match(problems(branch({ calls: [{ date: 'soon', answered_by: null, said: 'x', next_step: null }] })), /date/)
  assert.match(problems(branch({ registration: { status: 'maybe', account: null, step: null, documents_asked: [] } })), /status/)
})

test('S2: addBranch refuses a duplicate id; recordCall appends and never rewrites earlier calls', () => {
  const { root } = campaign()
  assert.throws(() => addBranch(root, { agency: 'Exampleco28', branch: 'Lewisham', phone: '020 0000 0000' }), /already/)
  const added = addBranch(root, { agency: 'Exampleco14', branch: 'Barking', phone: '020 8594 9225', desks: ['cleaning', 'industrial'], checkedUrl: null })
  assert.equal(added.id, 'exampleco14-barking')
  const data = loadAgencies(root)
  assert.equal(data.branches.length, 2)
  assert.equal(data.branches.find((b) => b.id === 'exampleco14-barking').registration.status, 'none')
  recordCall(root, 'exampleco28-lewisham', { date: '2026-11-30', said: 'no roles available' })
  recordCall(root, 'exampleco28-lewisham', { date: '2026-12-01', answered_by: 'Jo', said: 'ring back next week', next_step: 'ring 2026-12-08' })
  const calls = loadAgencies(root).branches.find((b) => b.id === 'exampleco28-lewisham').calls
  assert.equal(calls.length, 2)
  assert.deepEqual(calls[0], { date: '2026-11-30', answered_by: null, said: 'no roles available', next_step: null })
  assert.equal(calls[1].said, 'ring back next week')
  assert.throws(() => recordCall(root, 'nobody-nowhere', { date: '2026-12-01', said: 'x' }), /no branch/)
})

test('S2: setRegistration changes the registration and keeps the calls', () => {
  const { root } = campaign({ branches: [branch({ registration: { status: 'none', account: null, step: null, documents_asked: [] } })] })
  setRegistration(root, 'exampleco28-lewisham', { status: 'started', account: 'MyAdecco (a@b.co)', step: 'Step 3 of 6', documents_asked: ['passport', 'CV'] })
  const r = loadAgencies(root).branches[0].registration
  assert.equal(r.status, 'started')
  assert.equal(r.step, 'Step 3 of 6')
  assert.deepEqual(r.documents_asked, ['passport', 'CV'])
  assert.throws(() => setRegistration(root, 'exampleco28-lewisham', { status: 'done' }), /status/)
})

test('047: call reminders come only when the person turns them on, at the gaps they set', () => {
  const old = branch({ calls: [{ date: '2026-11-13', answered_by: null, said: 'no roles', next_step: null }] })
  const off = { schema: SCHEMA, branches: [old] }
  assert.deepEqual(dueCalls(off, { now: new Date('2026-11-30T12:00:00Z'), events: [] }), [], 'no reminders unless turned on')
  assert.deepEqual(dueCalls({ ...off, reminders: { on: false } }, { now: new Date('2026-11-30T12:00:00Z'), events: [] }), [])
  const slow = dueCalls({ ...off, reminders: { on: true, call_after_working_days: 15 } }, { now: new Date('2026-11-30T12:00:00Z'), events: [] })
  assert.deepEqual(slow, [], 'their own gap of 15 working days is not reached')
  assert.match(checkAgencies({ ...off, reminders: { on: true, call_after_working_days: 0 } }).join('; '), /whole number of working days/)
  assert.match(checkAgencies({ ...off, reminders: 'yes' }).join('; '), /reminders must be/)
})

test('S2: dueCalls counts working days, not calendar days, and never calls a weekend a call day', () => {
  const old = branch({ calls: [{ date: '2026-11-13', answered_by: null, said: 'no roles', next_step: null }] }) // 10 working days before 30 Nov
  const three = branch({ id: 'exampleco14-barking', agency: 'Exampleco14', branch: 'Barking', phone: '020 8594 9225', calls: [{ date: '2026-11-25', answered_by: null, said: 'no answer', next_step: null }] }) // 3 working days
  const friday = branch({ id: 'exampleco14-london', agency: 'Exampleco14', branch: 'London', phone: '020 7300 9000', calls: [{ date: '2026-11-20', answered_by: null, said: 'no answer', next_step: null }] }) // 6 working days, 10 calendar
  const c = campaign({ branches: [old, three, friday] })
  const due = dueCalls(loadAgencies(c.root), { now: new Date('2026-11-30T12:00:00Z') })
  assert.deepEqual(due.map((d) => d.id), ['exampleco28-lewisham'])
  assert.match(due[0].reason, /a call every 10/)
  const none = dueCalls(loadAgencies(c.root), { now: new Date('2026-11-26T12:00:00Z') })
  assert.deepEqual(none, [], '13 November is not yet 10 working days on 26 November')
})

test('S2: a registered branch with no call is due, and the script names the registration and the person\'s questions', () => {
  const b = branch({ registration: { status: 'started', account: 'MyAdecco (owner@example.test)', step: 'Step 3 of 6, blocked on the expected hourly rate and annual salary', documents_asked: [] } })
  const c = campaign({ branches: [b] })
  const due = dueCalls(loadAgencies(c.root), { now: new Date('2026-11-30T12:00:00Z') })
  assert.equal(due.length, 1)
  assert.match(due[0].reason, /no call/)
  assert.match(due[0].script, /started registering with Exampleco28 Lewisham under MyAdecco/)
  assert.match(due[0].script, /Step 3 of 6/)
  assert.match(due[0].script, /Which shifts are open now\?/)
  assert.match(due[0].script, /Is there work that is not advertised\?/)
  assert.match(due[0].script, /What do you need from me to put me forward this week\?/)
})

test('S2: a role put forward with no reply 5 working days after sending is due with that reason; a real reply ends it, an acknowledgement does not', () => {
  const app = '2026-11-20-acme-cleaner'
  const lines = [
    event({ ts: '2026-11-20T10:00:00Z', event: 'role/scored', app_id: app, company: 'Acme', role: 'Cleaner', url: 'https://x.test/1', first_seen_at: '2026-11-20', profile: 'cleaning', verdict: 'APPLY', score: 70 }),
    event({ ts: '2026-11-20T10:05:00Z', event: 'application/submitted', app_id: app, submitted_at: '2026-11-20', submitted_time: '2026-11-20T10:05:00Z', treatment: 'T4', source: 'agency:exampleco28', first_seen_at: '2026-11-20' }),
  ]
  const b = branch({ registration: { status: 'none', account: null, step: null, documents_asked: [] }, put_forward: [app] })
  const c = campaign({ branches: [b], lines })
  const due = dueCalls(loadAgencies(c.root), { now: new Date('2026-11-30T12:00:00Z') })
  assert.equal(due.length, 1)
  assert.match(due[0].reason, /put forward/)
  assert.match(due[0].reason, new RegExp(app))
  assert.match(due[0].reason, /no reply/)
  const early = dueCalls(loadAgencies(c.root), { now: new Date('2026-11-26T12:00:00Z') })
  assert.deepEqual(early, [], 'the 5 working days are not up on 26 November')
  const ack = event({ ts: '2026-11-24T09:00:00Z', event: 'response/received', app_id: app, kind: 'acknowledged', received_at: '2026-11-24' })
  writeFileSync(join(c.root, 'campaign', 'timeline.jsonl'), lines.concat([ack]).map((l) => JSON.stringify(l)).join('\n') + '\n')
  assert.equal(dueCalls(loadAgencies(c.root), { now: new Date('2026-11-30T12:00:00Z') }).length, 1, 'an automatic acknowledgement is not word from the consultant')
  const reply = event({ ts: '2026-11-25T09:00:00Z', event: 'response/received', app_id: app, kind: 'rejection', received_at: '2026-11-25' })
  writeFileSync(join(c.root, 'campaign', 'timeline.jsonl'), lines.concat([ack, reply]).map((l) => JSON.stringify(l)).join('\n') + '\n')
  assert.deepEqual(dueCalls(loadAgencies(c.root), { now: new Date('2026-11-30T12:00:00Z') }), [], 'a real reply ends the put-forward reminder')
})

test('S2: hj next shows the agency calls due after the roles, and leaves the section out when none is due', () => {
  const due = campaign({ branches: [branch()] })
  const r = nextSteps(due.root, { now: new Date('2026-11-30T12:00:00Z') })
  assert.equal(r.agencies.length, 1)
  const text = asNextText(r)
  assert.match(text, /Agency calls due \(1\):/)
  // Tidy (2026-12-01): next names the call and the tool; the phone and the script are hj agency show's.
  assert.match(text, /- Exampleco28 Lewisham: .*; hj agency show exampleco28-lewisham$/m)
  assert.doesNotMatch(text, /020 8852 7494|Which contracts/)
  assert.deepEqual(Object.keys(r.agencies[0]).sort(), ['agency', 'branch', 'id', 'reason'])
  const none = campaign({ branches: [branch({ calls: [{ date: '2026-11-30', answered_by: null, said: 'no roles', next_step: null }] })] })
  assert.doesNotMatch(asNextText(nextSteps(none.root, { now: new Date('2026-11-30T12:00:00Z') })), /Agency calls due/)
})

test('S2: the agency command writes, lists, shows, records and reports due, and --dry-run writes nothing', () => {
  const { root, file } = campaign()
  const env = { ...process.env, HJ_ROOT: root }
  const run = (...a) => execFileSync('node', [HJ, 'agency', ...a], { env, encoding: 'utf8' })
  assert.match(run('list'), /exampleco28-lewisham.*Exampleco28 Lewisham/)
  assert.match(run('show', 'exampleco28-lewisham'), /registered/)
  assert.match(run('due'), /no call|10 working days/)
  const before = readFileSync(file, 'utf8')
  assert.match(run('add', '--agency', 'Exampleco14', '--branch', 'Barking', '--phone', '020 8594 9225', '--desks', 'cleaning,industrial', '--dry-run'), /dry run/)
  assert.equal(readFileSync(file, 'utf8'), before)
  assert.match(run('call', 'exampleco28-lewisham', '--said', 'no roles available', '--date', '2026-11-30', '--dry-run'), /dry run/)
  assert.equal(readFileSync(file, 'utf8'), before)
  assert.equal(existsSync(join(root, 'campaign', 'network', 'agencies.json.lock')), false)
  run('call', 'exampleco28-lewisham', '--said', 'no roles available', '--date', '2026-11-30')
  assert.match(readFileSync(file, 'utf8'), /no roles available/)
  run('register', 'exampleco28-lewisham', '--status', 'started', '--account', 'MyAdecco', '--step', 'Step 3 of 6', '--documents', 'passport,CV')
  const saved = JSON.parse(readFileSync(file, 'utf8')).branches[0]
  assert.equal(saved.registration.status, 'started')
  assert.deepEqual(saved.registration.documents_asked, ['passport', 'CV'])
})

test('047: what the script says about starting comes from the record, and is left out when nobody has said', () => {
  const words = (b, p) => branchScript(b, p)
  assert.doesNotMatch(words(branch(), { full_name: 'Ada Sample' }), /short notice|full time or part time/)
  assert.match(words(branch(), { full_name: 'Ada Sample', starts: 'Two weeks after an offer.' }), /When I can start: two weeks after an offer\./)
})
