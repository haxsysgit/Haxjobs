// Plan 032 S4: Jobs and A job. The pure shaping helpers are tested through the built client's shape; the routes and the
// ops the pages call are checked against the sources the app actually loads.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import vm from 'node:vm'

const DIR = join(import.meta.dirname, '..', 'hj-shell')
const SRC = readFileSync(join(DIR, 'client.js'), 'utf8')
const plain = (v) => JSON.parse(JSON.stringify(v))

function loadClient(extra = {}, globals = {}) {
  let mod
  const window = { __ModuleLoader__: { load: (m) => { mod = m } }, ...extra }
  const React = { __esModule: true, createElement: (...a) => a, Fragment: 'F', createContext: () => ({ Provider: 'P', Consumer: 'C' }), useContext: () => null,
    useState: (v) => [typeof v === 'function' ? v() : v, () => {}], useEffect: () => {}, useLayoutEffect: () => {}, useRef: (v) => ({ current: v }),
    useMemo: (f) => f(), useCallback: (f) => f, useReducer: (r, i) => [i, () => {}], useId: () => '', forwardRef: (f) => f, memo: (f) => f,
    Children: { toArray: (x) => Array.isArray(x) ? x : [] }, StrictMode: 'S', Suspense: 'S', cloneElement: (x) => x, isValidElement: () => true, Component: class {}, PureComponent: class {} }
  const jsx = { jsx: (...a) => a, jsxs: (...a) => a, Fragment: 'F' }
  vm.runInNewContext(SRC, { window, globalThis: window, setTimeout, clearTimeout, console, ...globals })
  return mod.factory((name) => name === 'react/jsx-runtime' ? jsx : React)
}

const source = (f) => readFileSync(join(DIR, 'app', f), 'utf8')

const ROLE_ROW = {
  app_id: '2026-12-08-london-ambulance-assistant-digital-support-analyst',
  company: 'London Ambulance Service NHS Trust', role: 'Assistant Digital Support Analyst',
  place: 'London, Waterloo', pay: '£34,186 to £37,389, Band 4',
  closes: '2026-12-16T23:59:00Z', closes_when: 'Closes 16 Dec',
  stage: 'packed', stage_label: 'Packed', stage_n: 4, tab: 'ready',
  path: 'support', path_name: 'Technical support',
  answer: 'Packed and read back; waiting on your referees.',
  flags: [{ kind: 'past_72h', label: 'Past its 72 hours', urgent: true }],
  found: { on: '2026-12-08', when: '8 Dec', via: 'owner', via_label: 'From you', source: null },
  score: 58, verdict: 'APPLY',
}

test('032 S4: shapeJobs keeps the seven stage tabs in order with counts and a line each, and safe empty defaults', () => {
  const { shapeJobs } = loadClient().shape
  const empty = shapeJobs(null)
  assert.deepEqual(plain(empty.tabs.map((t) => t.id)), ['new', 'worth', 'ready', 'sent', 'back', 'later', 'aside'])
  assert.deepEqual(plain(empty.tabs.map((t) => t.label)), ['New', 'Worth it', 'Getting ready', 'Sent', 'Heard back', 'Later', 'Put aside'])
  assert.ok(empty.tabs.every((t) => t.count === 0 && typeof t.about === 'string' && t.about.length > 0))
  assert.equal(empty.watch, null)
  assert.deepEqual(plain(empty.rows), [])
  const shaped = shapeJobs({
    at: '2026-12-14T09:20:00Z',
    watch: { last_run_when: '08:00', next_run_when: '20:00', read: { boards: 194, sites: 15, notices: 3 }, found: 12 },
    tabs: [
      { id: 'new', label: 'New', count: 12, about: 'New since you last looked, not yet checked.' },
      { id: 'worth', label: 'Worth it', count: 15 },
      { id: 'ready', label: 'Getting ready', count: 3 },
    ],
    rows: [ROLE_ROW, null, 'nope'],
  })
  assert.equal(shaped.at, '2026-12-14T09:20:00Z')
  assert.equal(shaped.tabs.find((t) => t.id === 'new').count, 12)
  assert.equal(shaped.tabs.find((t) => t.id === 'worth').about, 'Checked and worth applying.')
  assert.equal(shaped.rows.length, 1, 'bad rows are dropped')
  assert.equal(shaped.watch.found, 12)
})

test('032 S4: the active tab falls back to New, and each tab has a one-line answer and empty state', () => {
  const { activeJobTab, tabEmpty, shapeJobs } = loadClient().shape
  const tabs = shapeJobs(null).tabs
  assert.equal(activeJobTab('ready', tabs), 'ready')
  assert.equal(activeJobTab(undefined, tabs), 'new')
  assert.equal(activeJobTab('nonsense', tabs), 'new')
  assert.equal(activeJobTab('ready', [{ id: 'worth' }]), 'worth')
  assert.ok(tabEmpty('new').includes('Nothing new'))
  assert.ok(tabEmpty('sent').includes('Nothing sent yet'))
  assert.equal(tabEmpty('unknown'), tabEmpty('new'))
})

test('032 S4: the watch strip words the last look, what it read, what it found and the next look', () => {
  const { watchSummary } = loadClient().shape
  assert.equal(watchSummary(null), null)
  assert.equal(watchSummary([]), null)
  const w = watchSummary({ last_run_when: '08:00', next_run_when: '20:00', read: { boards: 194, sites: 15, notices: 3 }, found: 12 })
  assert.deepEqual(plain(w), {
    last: 'Last looked 08:00',
    read: "194 boards, 15 employers' sites, 3 notices",
    found: '12 new',
    next: 'Next look 20:00',
  })
  const bare = watchSummary({ read: { boards: 4 } })
  assert.equal(bare.last, 'Not looked yet')
  assert.equal(bare.read, '4 boards')
  assert.equal(bare.found, '')
  assert.equal(bare.next, 'Next look not set')
})

test('032 S4: row lines and flags are quiet; red is only a deadline or a stopped check', () => {
  const { foundText, rowQuiet, flagHot, rowFlags } = loadClient().shape
  assert.equal(foundText(ROLE_ROW.found), '8 Dec, from you')
  assert.equal(foundText({ when: '8 Dec' }), '8 Dec')
  assert.equal(foundText(null), '')
  assert.equal(rowQuiet(ROLE_ROW), 'London, Waterloo · £34,186 to £37,389, Band 4 · Technical support · 8 Dec, from you')
  assert.equal(rowQuiet({}), '')

  assert.equal(flagHot({ kind: 'past_72h', label: 'Past its 72 hours', urgent: true }), false, 'past 72 hours is not a deadline or a stopped check')
  assert.equal(flagHot({ kind: 'rtw', label: 'Asks right to work', urgent: false }), false)
  assert.equal(flagHot({ kind: 'closes_soon', label: 'Closes today', urgent: true }), true)
  assert.equal(flagHot({ kind: 'stopped_gate', label: 'Stopped at a gate', urgent: true }), true)
  assert.equal(flagHot({ kind: '', label: 'Closes 16 Dec', urgent: false }), true)
  assert.equal(flagHot({ kind: '', label: 'Stopped at a gate', urgent: false }), true)
  assert.equal(flagHot(null), false)

  const flags = rowFlags(ROLE_ROW)
  assert.deepEqual(plain(flags.map((f) => [f.label, f.hot])), [['Past its 72 hours', false], ['Closes 16 Dec', true]])
  const withCloses = rowFlags({ closes_when: 'Closes 16 Dec', flags: [{ kind: 'closes_soon', label: 'Closes 16 Dec', urgent: true }] })
  assert.equal(withCloses.length, 1, 'the deadline is shown once')
  assert.equal(withCloses[0].hot, true)
  const stopped = rowFlags({ flags: [{ kind: 'stopped_gate', label: 'Stopped at a gate', urgent: true }, { kind: 'x', label: '' }] })
  assert.deepEqual(plain(stopped.map((f) => [f.label, f.hot])), [['Stopped at a gate', true]])
})

test('032 S4: each stage tab offers the right answers, and a row without an app_id offers none', () => {
  const { rowActions, opIsTask } = loadClient().shape
  const labels = (tab, row) => plain(rowActions(tab, row).map((a) => a.label))
  const found = { app_id: 'r1', stage: 'found', tab: 'new' }
  const checked = { app_id: 'r1', stage: 'checked', tab: 'new' }
  assert.deepEqual(labels('new', found), ['Check it', 'Not for me'])
  assert.deepEqual(labels('new', checked), ['Get it ready', 'Not for me', 'Later'])
  assert.deepEqual(labels('worth', { app_id: 'r1', stage: 'checked' }), ['Get it ready', 'Not for me', 'Later'])
  assert.deepEqual(labels('ready', { app_id: 'r1', stage: 'packed' }), ['Open'])
  assert.deepEqual(labels('sent', { app_id: 'r1', stage: 'sent' }), ['Open'])
  assert.deepEqual(labels('back', { app_id: 'r1', stage: 'heard_back' }), ['Open'])
  assert.deepEqual(labels('later', { app_id: 'r1' }), ['Bring back'])
  assert.deepEqual(labels('aside', { app_id: 'r1' }), ['Bring back'])
  assert.deepEqual(labels('new', { stage: 'found' }), [], 'no app_id means no dead buttons')
  const ops = Object.fromEntries(rowActions('new', checked).map((a) => [a.label, a.op]))
  assert.deepEqual(ops, { 'Get it ready': 'onboard_pack', 'Not for me': 'not_for_me', Later: 'later' })
  assert.equal(rowActions('new', found)[0].op, 'check_role')
  assert.equal(rowActions('later', { app_id: 'r1' })[0].op, 'bring_back')
  assert.equal(opIsTask('check_role'), true)
  assert.equal(opIsTask('onboard_pack'), true)
  assert.equal(opIsTask('not_for_me'), false)
})

test('032 S4: the track shows Found through Offer with the current stage, and ended roles say how they ended', () => {
  const { stageN, trackSteps, endedLabel } = loadClient().shape
  assert.equal(stageN(ROLE_ROW), 4)
  assert.equal(stageN({ stage: 'heard_back' }), 6)
  assert.equal(stageN({ stage: 'offer' }), 8)
  assert.equal(stageN({ stage: 'started' }), 9)
  assert.equal(stageN({}), 1)
  const track = trackSteps(ROLE_ROW)
  assert.deepEqual(plain(track.map((s) => s.label)), ['Found', 'Checked', 'Drafted', 'Packed', 'People', 'Sent', 'Heard back', 'Interview', 'Offer'])
  assert.deepEqual(plain(track.map((s) => s.state)), ['done', 'done', 'done', 'done', 'now', 'todo', 'todo', 'todo', 'todo'])
  assert.deepEqual(plain(trackSteps({ stage: 'found' }).map((s) => s.state)), ['now', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo', 'todo'])
  assert.ok(trackSteps({ stage: 'started' }).every((s) => s.state === 'done'))
  const handsOn = trackSteps({ stage: 'packed' }, { people: false })
  assert.deepEqual(plain(handsOn.map((s) => s.label)), ['Found', 'Checked', 'Drafted', 'Packed', 'Sent', 'Heard back', 'Interview', 'Offer'])
  assert.deepEqual(plain(handsOn.map((s) => s.state)), ['done', 'done', 'done', 'now', 'todo', 'todo', 'todo', 'todo'])
  assert.equal(endedLabel({ kind: 'rejected', label: 'Rejected on 5 Dec' }), 'Rejected on 5 Dec')
  assert.equal(endedLabel({ kind: 'held' }), 'Put aside')
  assert.equal(endedLabel({ kind: 'not_for_me' }), 'Not for me')
  assert.equal(endedLabel(null), '')
})

test('032 S4: dates in the read are worded for a meta line, and unreadable values are kept as given', () => {
  const { whenText } = loadClient().shape
  assert.equal(whenText(''), '')
  assert.equal(whenText(null), '')
  assert.equal(whenText('2026-12-14'), '14 Dec')
  assert.match(whenText('2026-12-12T01:38:00Z'), /^12 Dec, 01:38$/)
  assert.equal(whenText('8 December'), '8 December')
})

test('032 S4: the four facts come from the read, else from the job row; a missing fact is never invented', () => {
  const { shapeFacts } = loadClient().shape
  const facts = shapeFacts({ facts: [['Where', 'London, Waterloo'], ['Pay', '£34,186 to £37,389, Band 4'], ['Closes', '16 December'], ['Found', '8 Dec, from you']] }, ROLE_ROW)
  assert.deepEqual(plain(facts), [
    { label: 'Where', value: 'London, Waterloo' },
    { label: 'Pay', value: '£34,186 to £37,389, Band 4' },
    { label: 'Closes', value: '16 December' },
    { label: 'Found', value: '8 Dec, from you' },
  ])
  assert.deepEqual(plain(shapeFacts({}, ROLE_ROW).map((f) => f.label)), ['Where', 'Pay', 'Closes', 'Found'])
  assert.deepEqual(plain(shapeFacts({}, {})), [])
  assert.deepEqual(plain(shapeFacts({ facts: [['Where', ''], ['Pay', '£1']] })), [{ label: 'Pay', value: '£1' }])
})

test('032 S4: papers are listed in the order CV, cover, answers, SEND, and only when they exist', () => {
  const { paperOf, outPapers } = loadClient().shape
  const role = {
    papers: [
      { name: 'posting.md', text: 'advert' },
      { name: 'cover.md', text: 'cover' },
      { name: 'cv.md', text: 'cv' },
      { name: 'fit.md', text: 'fit' },
    ],
  }
  assert.equal(paperOf(role, 'cv.md').text, 'cv')
  assert.equal(paperOf(role, 'SEND.md'), null)
  assert.deepEqual(plain(outPapers(role).map((p) => [p.name, p.title, p.text])), [['cv.md', 'CV', 'cv'], ['cover.md', 'Cover letter', 'cover']])
  const send = outPapers({ papers: [{ name: 'SEND.md', text: 'send', cut: true }] })
  assert.equal(send[0].file, 'SEND.md')
  assert.equal(send[0].cut, true)
  assert.equal(outPapers({ pack: { send: 'from the pack' } })[0].text, 'from the pack')
  assert.deepEqual(plain(outPapers(null)), [])
})

test('032 S4: a role names its path from the read or row, else the pack line by id', () => {
  const { rolePathName } = loadClient().shape
  const lines = [{ id: 'support', name: 'Technical support' }]
  assert.equal(rolePathName({ path_name: 'Technical support' }, null, lines), 'Technical support')
  assert.equal(rolePathName({ path: 'support' }, null, lines), 'Technical support')
  assert.equal(rolePathName({}, { path_name: 'Analysis and data' }, lines), 'Analysis and data')
  assert.equal(rolePathName({ path: 'unknown' }, null, lines), 'unknown')
  assert.equal(rolePathName({}, {}, lines), '')
})

test('032 S4: the assess chain reads in order, maps its results, and shows at, by and model', () => {
  const { stepResult, stepLabel, stepMeta, assessSteps } = loadClient().shape
  assert.deepEqual(plain(stepResult({ result: 'pass' })), { key: 'pass', label: 'Passed', glyph: '✓' })
  assert.deepEqual(plain(stepResult({ result: 'fail' })), { key: 'fail', label: 'Stopped here', glyph: '!' })
  assert.deepEqual(plain(stepResult({ result: 'warn' })), { key: 'warn', label: 'A doubt', glyph: '!' })
  assert.deepEqual(plain(stepResult({ result: 'todo' })), { key: 'todo', label: 'Not reached', glyph: '○' })
  assert.deepEqual(plain(stepResult({ result: 'skip' })), { key: 'skip', label: 'Skipped', glyph: '-' })
  assert.deepEqual(plain(stepResult({ result: 'doubt' })), { key: 'warn', label: 'A doubt', glyph: '!' })
  assert.deepEqual(plain(stepResult({ result: 'unknown' })), { key: 'warn', label: 'A doubt', glyph: '!' })
  assert.deepEqual(plain(stepResult({})), { key: 'todo', label: 'Not reached', glyph: '○' })
  assert.equal(stepLabel({ step: 'gates' }), 'Your rules')
  assert.equal(stepLabel({ label: 'A real posting', step: 'posting' }), 'A real posting')
  const meta = stepMeta({ at: '2026-12-12T01:38:00Z', by: 'agent', model: 'deepseek-flash' })
  assert.match(meta, /^12 Dec, 01:38 · Hax · deepseek-flash$/)
  assert.equal(stepMeta({ by: 'owner' }), 'You')
  assert.equal(stepMeta({}), '')

  const foundRole = { stage: 'found', papers: [{ name: 'fit.md', text: 'fit' }] }
  assert.deepEqual(plain(assessSteps(foundRole)), [], 'a found role is not checked yet')
  const oldRole = { stage: 'checked', papers: [{ name: 'fit.md', text: 'fit' }] }
  const oldSteps = assessSteps(oldRole)
  assert.equal(oldSteps.length, 1)
  assert.equal(oldSteps[0].step, 'fit')
  const full = assessSteps({ stage: 'checked', assess: { steps: [{ step: 'posting', result: 'pass' }, { step: 'gates', result: 'fail' }] } })
  assert.deepEqual(plain(full.map((s) => s.step)), ['posting', 'gates'])
})

test('032 S4: a stopped step names its failed gate, its contested words and its record for the fold', () => {
  const { failedGates, contestGateOf, contestedWords, recordOf } = loadClient().shape
  const stopped = {
    step: 'gates', label: 'Your rules', result: 'fail', detail: 'Stopped at place: no workplace given',
    gates: [
      { gate: 'place', label: 'Place', result: 'fail', detail: 'no workplace given is not one of your places' },
      { gate: 'rtw', label: 'Right to work', result: 'pass', detail: 'Silent in the advert' },
    ],
    contested: { words: 'It is in London, the advert says so' },
    record: { gate: 'place', raw: 'no workplace given' },
    file: 'assess/gates.json',
  }
  assert.deepEqual(plain(failedGates(stopped)), [{ id: 'place', label: 'Place' }])
  assert.equal(contestGateOf(stopped), 'place')
  assert.equal(contestedWords(stopped), 'It is in London, the advert says so')
  assert.equal(contestedWords({ contested: 'plain words' }), 'plain words')
  assert.equal(contestedWords({ contested: null }), '')
  const record = recordOf(stopped)
  assert.match(record, /"gate": "place"/)
  assert.match(record, /File: assess\/gates\.json/)
  assert.equal(recordOf({}), '')
  assert.deepEqual(plain(failedGates({ result: 'fail', step: 'legitimacy' })), [{ id: 'legitimacy', label: 'Legitimacy' }])
  assert.deepEqual(plain(failedGates({ result: 'fail', step: 'fit', label: 'The fit check' })), [], 'an old fit step has no gate to contest')
  assert.deepEqual(plain(failedGates({ result: 'fail', step: 'score' })), [], 'a failed record has no gate to contest')
  assert.equal(contestGateOf({ result: 'pass', gates: [] }), null)
})

test('032 S4: the SEND.md table names each field, its answer, and who answers it', () => {
  const { parseSendFields, whoAnswers } = loadClient().shape
  assert.equal(whoAnswers('agent_fills'), 'Hax')
  assert.equal(whoAnswers('agent fills'), 'Hax')
  assert.equal(whoAnswers('agent uploads'), 'Hax')
  assert.equal(whoAnswers('agent_drafts'), 'Hax')
  assert.equal(whoAnswers('owner_confirms'), 'you confirm')
  assert.equal(whoAnswers('owner confirms'), 'you confirm')
  assert.equal(whoAnswers('owner decided'), 'you confirm')
  assert.equal(whoAnswers('owner_only'), 'only you')
  assert.equal(whoAnswers('owner only'), 'only you')
  assert.equal(whoAnswers(''), '')
  const send = [
    '# SEND',
    '',
    '| Field | What goes in | Autonomy |',
    '| --- | --- | --- |',
    '| Name | Arinze | agent fills |',
    '| References | two referees | owner only |',
    '| Convictions | No | owner confirms |',
    '',
    '| Field | Value | Bank | Autonomy |',
    '| --- | --- | --- | --- |',
    '| Salary | 35000 | f01 | owner_confirms |',
  ].join('\n')
  const rows = parseSendFields(send)
  assert.deepEqual(plain(rows.map((r) => [r.field, r.answer, r.who])), [
    ['Name', 'Arinze', 'Hax'],
    ['References', 'two referees', 'only you'],
    ['Convictions', 'No', 'you confirm'],
  ])
  const withBank = parseSendFields('| Field | Value | Bank | Autonomy |\n|---|---|---|---|\n| Email | a@b | p01 | agent_fills |')
  assert.deepEqual(plain(withBank.map((r) => [r.field, r.answer, r.who])), [['Email', 'a@b', 'Hax']])
  const twoCol = parseSendFields('| Question | Answer |\n|---|---|\n| Motivation | Because |')
  assert.deepEqual(plain(twoCol.map((r) => [r.field, r.answer, r.who])), [['Motivation', 'Because', '']])
  assert.deepEqual(plain(parseSendFields('no table here')), [])
  assert.deepEqual(plain(parseSendFields(null)), [])
})

test('032 S4: where each claim comes from counts the claim tags of the outgoing papers only', () => {
  const { claimCounts } = loadClient().shape
  const role = {
    papers: [
      { name: 'cv.md', text: 'A <!-- claims: experience/wework.summary project/weaver --> and <!-- claims: experience/wework.summary -->' },
      { name: 'cover.md', text: 'B <!-- claims: skill/python experience/wework.summary -->' },
      { name: 'posting.md', text: 'advert <!-- claims: not/outgoing -->' },
      { name: 'SEND.md', text: '<!-- claims: project/weaver -->' },
      { name: 'answers.md', text: 'no tags' },
    ],
  }
  const claims = plain(claimCounts(role))
  assert.deepEqual(claims, [
    { path: 'experience/wework.summary', count: 3 },
    { path: 'project/weaver', count: 2 },
    { path: 'skill/python', count: 1 },
  ])
  assert.equal(claims.some((c) => c.path === 'not/outgoing'), false, 'a tag in the advert is not a claim in what goes out')
  assert.deepEqual(plain(claimCounts({ papers: [{ name: 'cv.md', text: 'no tags' }] })), [])
  assert.deepEqual(plain(claimCounts(null)), [])
})

test('032 S4: the applying block says where, the account, how Hax fills it, and each step', () => {
  const { accountText, applyingCards, applyingSteps } = loadClient().shape
  assert.equal(accountText({ exists: false, method: null, created: null }), 'No account yet')
  assert.equal(accountText({ exists: false, method: 'Google' }), 'No account yet (Google)')
  assert.equal(accountText({ exists: true, method: 'password', created: '2026-12-14' }), 'Account exists, password, created 14 Dec')
  assert.equal(accountText(null), '')
  const applying = {
    site: "The Trust's own system (TAL)", platform: 'tal',
    account: { exists: false, method: null, created: null },
    mode: 'walk', mode_label: 'Walked through with you',
    steps: [{ state: 'done', text: 'Filled and read back', when: 'today' }, { state: 'wait', text: 'Referees', when: 'waiting on you' }, { state: 'todo', text: 'You press Submit', when: '' }],
  }
  assert.deepEqual(plain(applyingCards(applying)), [
    { label: 'Where', value: "The Trust's own system (TAL)" },
    { label: 'Form runs on', value: 'tal' },
    { label: 'Account', value: 'No account yet' },
    { label: 'How Hax fills it', value: 'Walked through with you' },
  ])
  assert.deepEqual(plain(applyingCards({ mode: 'walk' })), [{ label: 'How Hax fills it', value: 'walk' }])
  assert.deepEqual(plain(applyingCards(null)), [])
  const steps = plain(applyingSteps(applying))
  assert.deepEqual(steps.map((s) => [s.text, s.label, s.key]), [
    ['Filled and read back', 'Done', 'pass'],
    ['Referees', 'Waiting', 'wait'],
    ['You press Submit', 'To do', 'todo'],
  ])
  assert.deepEqual(plain(applyingSteps(null)), [])
})

test('032 S4: the buttons appear only when the role can take that step', () => {
  const { canCheck, canGetReady, canWalk, canMarkSent } = loadClient().shape
  const role = (stage, extra = {}) => ({ app_id: 'r1', stage, ...extra })
  assert.equal(canCheck(role('found')), true)
  assert.equal(canCheck(role('found', { assess: { steps: [{ step: 'posting', result: 'pass' }] } })), false)
  assert.equal(canCheck(role('checked')), false, 'an old role with no check record is not offered a fresh chain from a stage it has moved past')
  assert.equal(canCheck(role('sent')), false)
  assert.equal(canCheck({ stage: 'found' }), false, 'no app_id, no op')
  assert.equal(canCheck(role('found', { ended: { kind: 'not_for_me' } })), false)
  assert.equal(canGetReady(role('checked')), true)
  assert.equal(canGetReady(role('packed')), true)
  assert.equal(canGetReady(role('sent')), false)
  assert.equal(canGetReady(role('packed', { ended: { kind: 'closed' } })), false)
  assert.equal(canWalk(role('drafted')), true)
  assert.equal(canWalk(role('packed')), true)
  assert.equal(canWalk(role('checked')), false)
  assert.equal(canWalk(role('sent')), false)
  assert.equal(canMarkSent(role('packed')), true)
  assert.equal(canMarkSent(role('drafted')), false)
  assert.equal(canMarkSent(role('sent')), false)
})

test('032 S4: the checked summary is truthful and keeps scores and verdict codes out of the sentence', () => {
  const { assessSummary } = loadClient().shape
  const stopped = assessSummary({ stopped_at: 'gates', verdict: 'fail' }, [
    { step: 'posting', label: 'A real posting', result: 'pass' },
    { step: 'gates', label: 'Your rules', result: 'fail', detail: 'Stopped at place: no workplace given' },
  ])
  assert.match(stopped, /Stopped at Your rules: Stopped at place: no workplace given\./)
  assert.ok(!/fail|APPLY|score|\d+%/i.test(stopped))
  const passed = assessSummary({ verdict: 'apply' }, [
    { step: 'posting', result: 'pass' }, { step: 'gates', result: 'pass' }, { step: 'review', result: 'warn' },
  ])
  assert.match(passed, /2 steps passed, 1 with a doubt/)
  assert.equal(assessSummary(null, []), '')
})

test('032 S4: After lists events with their fields, people by name, story by date and safe links only', () => {
  const { afterEvents, storyLines, personRows, fieldLabel, safeUrl } = loadClient().shape
  const events = plain(afterEvents({
    after: [{
      event: 'interview/scheduled', on: '2026-11-24', when: '24 Nov', kind_label: 'Invited',
      text: 'A 30-minute interview', fields: {
        date: '2026-11-26T12:00', location: 'Amazon DHA2, Wembley NW10', interviewer_role: 'Assistant Manager', empty: '',
        message_id: '<abc@mail>', confidence: 1, decided_by: 'agent', kind: 'interview', subject: 'Interview invitation',
      },
    }, null],
  }))
  assert.equal(events.length, 1)
  assert.equal(events[0].when, '24 Nov')
  assert.equal(events[0].kind, 'Invited')
  assert.equal(events[0].text, 'A 30-minute interview')
  assert.deepEqual(events[0].fields, [
    { label: 'Date', value: '2026-11-26T12:00' },
    { label: 'Where', value: 'Amazon DHA2, Wembley NW10' },
    { label: 'Interviewer', value: 'Assistant Manager' },
    { label: 'Subject', value: 'Interview invitation' },
  ])
  assert.deepEqual(plain(afterEvents(null)), [])
  assert.equal(fieldLabel('interviewer_role'), 'Interviewer')
  assert.equal(fieldLabel('other_key'), 'Other key')

  assert.deepEqual(plain(storyLines({ story: [{ on: '2026-12-08', when: '8 Dec', text: 'Found by you' }, { on: '2026-12-08', text: 'Packed' }, { text: '' }] })), [
    { on: '2026-12-08', when: '8 Dec', text: 'Found by you' },
    { on: '2026-12-08', when: '8 Dec', text: 'Packed' },
  ])
  assert.deepEqual(plain(personRows(['p1', 'p2', ''], [{ id: 'p1', name: 'Victoria Glypti', role: 'Supervisor', company: 'Humanoid' }])), [
    { id: 'p1', name: 'Victoria Glypti', sub: 'Supervisor, Humanoid' },
    { id: 'p2', name: 'p2', sub: '' },
  ])
  assert.equal(safeUrl('https://example.com/job'), 'https://example.com/job')
  assert.equal(safeUrl('javascript:alert(1)'), '')
  assert.equal(safeUrl(''), '')
})

test('032 S4: the Jobs and A job pages call the live reads and ops and keep the riskier buttons honest', () => {
  const jobs = source('Jobs.jsx')
  const job = source('Job.jsx')
  const js = source('jobs.js')
  const css = source('jobs.css')

  // Jobs: reads the tab, opens A job, runs the row's ops, works the active tab into the URL.
  assert.match(jobs, /loadJobs\(which\)/)
  assert.match(jobs, /go\(`\/t\/\$\{encodeURIComponent\(appId\)\}`, select\)/)
  assert.match(jobs, /op\(\{ op: action\.op, app_id: appId \}\)/)
  assert.match(jobs, /event\?\.stopPropagation\?\.\(\)/)
  assert.match(jobs, /nav\(`\/roles\/\$\{t\.id\}`\)/)
  assert.match(jobs, /Where Hax looks/)
  assert.match(jobs, /go\('\/looks', select\)/)
  assert.match(jobs, /role="tablist"/)
  assert.match(jobs, /aria-selected=\{current === t\.id\}/)
  assert.match(jobs, /Filter by path/)
  assert.match(jobs, /role="alert"/)
  assert.match(jobs, /typeof read\.error === 'string'/, 'a read that returns words of error says so plainly')
  assert.match(jobs, /disabled=\{Boolean\(busy\)\}/)
  assert.ok(!/\.score\b|\.verdict\b/.test(jobs), 'no score or verdict on a row')
  assert.ok(!/\u2014/.test(jobs))

  // A job: reads the role, goes back to Jobs, and carries every part of the chain.
  assert.match(job, /loadRole\(appId\)/)
  assert.match(job, /go\(backPath, select\)/)
  assert.match(job, /const backPath = `\/roles\/\$\{backTab\}`/)
  assert.match(job, /trackSteps\(/)
  assert.match(job, /shapeFacts\(/)
  assert.match(job, /assessSteps\(/)
  assert.match(job, /claimCounts\(/)
  assert.match(job, /parseSendFields\(/)
  assert.match(job, /applyingCards\(/)
  assert.match(job, /afterEvents\(/)
  assert.match(job, /storyLines\(/)
  assert.match(job, /personRows\(/)
  for (const label of ['Overview', 'How Hax checked it', 'What goes out', 'Applying', 'After']) assert.ok(job.includes(label), `${label} tab`)
  for (const opName of ['check_role', 'onboard_pack', 'not_for_me', 'contest_gate', 'walk_application', 'mark_sent']) {
    assert.ok(job.includes(opName), `${opName} is called from A job`)
  }
  assert.match(job, /That's not right/)
  assert.match(job, /Show the record/)
  assert.match(job, /recordOf\(/)
  assert.match(job, /failedGates\(/)
  assert.match(job, /contestedWords\(/)
  assert.match(job, /Your words:/)
  assert.match(job, /Not checked yet/)
  assert.match(job, /Where each claim comes from/)
  assert.match(job, /Every form field, and who answers it/)
  assert.match(job, /Walk me through it/)
  assert.match(job, /I sent it/)
  assert.match(job, /What happened/)
  assert.match(job, /Talk about it/)
  assert.match(job, /The advert/)
  assert.match(job, /role="alert"/)
  assert.match(job, /typeof read\.error === 'string'/, 'a read that returns words of error says so plainly')
  assert.ok(!/\.score\b/.test(job), 'no score shown')
  assert.ok(!/verdict/i.test(job), 'no verdict code shown')
  assert.ok(!/\u2014/.test(job))
  assert.ok(!/\u2014/.test(js))
  assert.ok(!/\u2014/.test(css))
  assert.ok(js.includes("Hax is on it. Watch it in At work."), 'the task note is exact')
  assert.match(job, /TASK_NOTE/)
})

test('032 S4: loadJobs asks for the tab, and loadApp carries the jobs read', async () => {
  const live = await import('../hj-shell/app/live.js')
  const original = globalThis.fetch
  const gets = []
  globalThis.fetch = async (url) => {
    gets.push(String(url))
    const body = String(url).includes('q=jobs') ? { at: '2026-12-14T09:20:00Z', watch: { found: 12 }, tabs: [], rows: [] } : {}
    return { ok: true, status: 200, json: async () => ({ ok: true, data: body }) }
  }
  try {
    const ready = await live.loadJobs('ready')
    assert.equal(ready.at, '2026-12-14T09:20:00Z')
    await live.loadJobs()
    assert.deepEqual(gets, ['/haxjobs/read?q=jobs&tab=ready', '/haxjobs/read?q=jobs'])
    gets.length = 0
    const app = await live.loadApp()
    assert.ok(gets.includes('/haxjobs/read?q=jobs'), 'loadApp reads jobs for the watch strip and tab counts')
    assert.equal(app.jobs.at, '2026-12-14T09:20:00Z')
  } finally {
    globalThis.fetch = original
  }
})

test('26 Dec: the decision card leaves no empty slot after an answer, and the Hax in the middle opens the conversation', () => {
  const deck = source('v3/JobDeck.jsx')
  assert.ok(!deck.includes('AnimatePresence'), 'an exit animation that does not finish leaves the answered card in the layout')
  assert.match(deck, /<Card key=\{row\.app_id\} row=\{row\} act=\{act\} busy=\{busy\} error=\{error\} \/>/)
  const orbit = source('v3/Orbit.jsx')
  assert.match(orbit, /export function Orbit\(\{ orbit, busy = false, onJob, onTab, onHax \}\)/)
  assert.match(orbit, /<HaxMascot3D busy=\{busy\} onOpen=\{onHax\}/)
  const mascot = source('v3/HaxMascot3D.jsx')
  assert.match(mascot, /onOpen = null/)
  assert.match(mascot, /boopRef\.current\?\.\(\); onOpen\?\.\(\)/)
  const hub = source('v3/Hub.jsx')
  assert.match(hub, /onHax=\{\(\) => \{ setDeskTarget\(null\); goPlace\('hj-hax'\) \}\}/)
})
