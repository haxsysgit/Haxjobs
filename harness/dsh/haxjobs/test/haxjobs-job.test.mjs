// Plan 033 S4: the Jobs tabs and rows, and A job's shaping: fixtures for every stage, the MDX-style failed check and
// its contested state. No real role, person or sandbox value is copied here.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { V3_TABS, rowStatus, checksOf, actionsOf, jobView, statusLine, stateWords, leadPersonForJob } from '../hj-shell/app/v3/job.js'
import { JOB_TRACK, jobPeopleStatus } from '../hj-shell/app/jobs.js'

const base = (over = {}) => ({
  app_id: '2026-12-12-acme-data-engineer', company: 'Acme', role: 'Data Engineer', url: 'https://acme.test/jobs/1',
  stage: 'found', stage_n: 1, tab: 'new', state: 'Found by the watch.', path: 'analysis', path_name: 'Analysis and data',
  facts: [['Where', 'London'], ['Pay', '£40,000'], ['Closes', '10 Jan'], ['Found', '12 Dec, from the watch']],
  papers: [], assess: { steps: [] }, ...over,
})
const passStep = (step, label) => ({ step, label, result: 'pass', detail: `${label} passed`, at: null, by: null, model: null, record: null })
const gateStep = (gates, over = {}) => ({ step: 'gates', label: 'Your rules', result: 'fail', detail: 'Stopped at place', gates, ...over })

test('033 S4: Hax opens Jobs, or one of its lists, by a name that does not change', () => {
  assert.deepEqual(V3_TABS.map((t) => [t.id, t.label, t.main]), [
    ['decide', 'To decide', true], ['ready', 'Getting ready', true], ['sent', 'Sent', true], ['back', 'Replies', true],
    ['later', 'Later', false], ['aside', 'Put aside', false],
  ])
})

test('033 S4: a row shows a spinner while Hax works, red for a deadline, words for needs-you and none for quiet work', () => {
  const quiet = rowStatus({ app_id: 'a', answer: 'Found by the watch; not checked yet.' })
  assert.equal(quiet.kind, 'none', 'a tab\'s default state says nothing on the row')
  assert.equal(quiet.title, 'Found by the watch; not checked yet.', 'the full words stay the tooltip')
  assert.equal(rowStatus({}, { running: true, taskLabel: 'Checking it' }).kind, 'running')
  assert.equal(rowStatus({}, { running: true }).label, 'Being checked')
  assert.equal(rowStatus({}, { queued: true }).kind, 'queued')
  assert.equal(rowStatus({}, { queued: true }).label, 'Waiting to check')
  const deadline = rowStatus({ flags: [{ kind: 'deadline', label: 'Closes 6 Jan' }], answer: 'Found' })
  assert.equal(deadline.kind, 'urgent')
  assert.equal(deadline.urgent, true)
  assert.equal(deadline.label, 'Closes 6 Jan')
  const needs = rowStatus({ answer: 'A check looks wrong' })
  assert.equal(rowStatus({ answer: 'Packed and read back; waiting for you to send it.' }).label, 'Ready to send')
  assert.equal(needs.kind, 'needs')
  assert.equal(rowStatus({ tab: 'aside', answer: 'Not for you', verdict: 'SKIP' }).kind, 'none')
  assert.equal(rowStatus({ tab: 'aside', answer: 'They said no.' }).label, 'Said no')
  // Put aside is decided: the gate that stopped it is said quietly there, and stays red where it still needs a look.
  const gate = { kind: 'stopped', label: 'Stopped at a gate', urgent: true }
  assert.deepEqual([rowStatus({ tab: 'aside', flags: [gate] }).kind, rowStatus({ tab: 'aside', flags: [gate] }).label], ['quiet', 'Stopped at a gate'])
  assert.equal(rowStatus({ tab: 'worth', flags: [gate] }).kind, 'urgent')
  assert.equal(rowStatus({ answer: 'Checked against you: worth applying.', verdict: 'APPLY' }).label, 'Worth applying')
  assert.equal(rowStatus({ answer: 'Checked against you: worth a look.', verdict: 'MAYBE' }).label, 'Worth a look')
  assert.deepEqual(rowStatus(null), { kind: 'none', label: '', title: '' })
})

test('033 S4 / 037: actions cover every stage: check, get ready, apply for me, aside, and bring back when ended', () => {
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'found' }).map((a) => [a.id, a.op, a.kind, a.primary]), [['check', 'check_role', 'task', true], ['aside', 'job_aside', 'instant', undefined]])
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'checked' }).map((a) => [a.id, a.op, a.kind]), [['ready', 'job_get_ready', 'task'], ['aside', 'job_aside', 'instant']])
  assert.equal(actionsOf({ app_id: 'a', stage: 'drafted' })[0].op, 'job_get_ready', 'a draft with no finished papers cannot be sent yet')
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'packed' }).map((a) => [a.id, a.op, a.kind]), [['apply', 'job_apply', 'task'], ['aside', 'job_aside', 'instant']])
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'sent' }), [])
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'heard_back' }), [])
  assert.deepEqual(actionsOf({ app_id: 'a', stage: 'checked', ended: { kind: 'not_for_me' } }).map((a) => [a.id, a.op, a.primary]), [['restore', 'job_restore', true]])
  assert.deepEqual(actionsOf(null), [])
})

test('033 S4: the MDX-style failed check: place gate failed with detail, dispute offered; contested clears the alert', () => {
  const mdx = base({
    app_id: '2026-12-12-middlesex-university-data-engineer', company: 'Middlesex University', role: 'Data Engineer', stage: 'checked', stage_n: 2, tab: 'worth',
    assess: { verdict: 'MAYBE', stopped_at: 'gates', steps: [
      passStep('posting', 'A real posting'), passStep('facts', 'The advert, read into facts'), passStep('second', 'Second reader'),
      passStep('legitimacy', 'Legitimacy'), passStep('class', 'Class of work'),
      gateStep([{ gate: 'out_of_scope', result: 'pass', label: 'Title', detail: 'the title is not ruled out' }, { gate: 'place', result: 'fail', label: 'Place', detail: 'no workplace given is not one of your places (London, Remote UK)' }]),
    ] },
    papers: [{ name: 'assess.md', text: '# Assess\n' }, { name: 'fit.md', text: 'Why it fits\n' }],
  })
  const checks = checksOf(mdx)
  assert.equal(checks.alert.stepLabel, 'Your rules')
  assert.deepEqual(checks.alert.gate, { id: 'place', label: 'Place' })
  assert.match(checks.alert.detail, /no workplace given is not one of your places/)
  const gates = checks.steps.find((s) => s.step === 'gates')
  assert.equal(gates.result.key, 'fail')
  assert.equal(gates.showDispute, true, 'That\'s not right is offered on the failed gate')
  assert.equal(gates.gates.find((g) => g.id === 'place').result.key, 'fail')
  // The same check after the person's words: the alert clears, the words show, and there is nothing left to dispute.
  const contested = base({
    ...mdx,
    assess: { ...mdx.assess, steps: mdx.assess.steps.map((s) => (s.step === 'gates' ? { ...s, contested: { gate: 'place', words: 'The facts record says the workplace is an office in London.' } } : s)) },
  })
  const c = checksOf(contested)
  assert.equal(c.alert, null)
  assert.match(c.contested.words, /office in London/)
  assert.equal(c.steps.find((s) => s.step === 'gates').showDispute, false)
  const view = jobView(mdx)
  assert.equal(view.company, 'Middlesex University')
  assert.equal(view.pathName, 'Analysis and data')
  assert.equal(view.checks.alert.gate.id, 'place')
  assert.equal(view.stageLabel, 'Checked')
  assert.equal(view.stepOf, 2)
})

test('033 S4: a job view for each stage: found, checked, packed, sent and ended; facts, papers, applying, story and history', () => {
  const found = jobView(base())
  assert.equal(found.notChecked, true)
  assert.equal(found.track[0].state, 'now')
  assert.equal(found.track[1].state, 'todo')
  assert.deepEqual(found.facts.map((f) => f.label), ['Where', 'Pay', 'Closes', 'Found'])
  assert.deepEqual(found.actions.map((a) => a.id), ['check', 'aside'])
  assert.equal(found.stageLabel, 'Found')
  const withPath = jobView(base({ owner: { id: 'income-hands-on', name: 'Hands-on and soft FM income', agent: 'hax-track-income-hands-on' }, job_path: { strategy_id: 'cleaning-agency-portals', strategy_version: 1, owner_agent: 'hax-track-income-hands-on', steps: [{ id: 'eligibility', label: 'Check right to work', status: 'done', actor: 'agent' }, { id: 'apply', label: 'Apply', status: 'agent', actor: 'agent' }], blockers: [], outcome: null } }))
  assert.equal(withPath.owner.id, 'income-hands-on')
  assert.equal(withPath.jobPath.strategy_id, 'cleaning-agency-portals')
  assert.equal(withPath.jobPath.steps.length, 2)

  const packed = jobView(base({
    stage: 'packed', stage_n: 4, tab: 'ready', state: 'Ready to send.',
    papers: [{ name: 'cv.md', text: '# CV\n' }, { name: 'cover.md', text: 'Cover\n' }, { name: 'answers.md', text: 'Answers\n' }, { name: 'SEND.md', text: '| Field | Answer | Autonomy |\n| --- | --- | --- |\n| Name | Arinze | Agent fills |\n' }],
  }))
  assert.equal(packed.stageLabel, 'People')
  assert.equal(packed.stepOf, 5)
  // Plan 037 Block 0: a hands-on/income job has no People step; packed means Packed, not People.
  const packedHandsOn = jobView(base({ stage: 'packed', stage_n: 4, profile: 'cleaning', tab: 'ready', state: 'Ready to send.' }), null, [], null, { people: false })
  assert.equal(packedHandsOn.stageLabel, 'Packed')
  assert.equal(packedHandsOn.stepOf, 4)
  assert.deepEqual(packedHandsOn.track.map((s) => s.label), ['Found', 'Checked', 'Drafted', 'Packed', 'Sent', 'Heard back', 'Interview', 'Offer'])
  assert.deepEqual(packedHandsOn.track.map((s) => s.state), ['done', 'done', 'done', 'now', 'todo', 'todo', 'todo', 'todo'])
  assert.deepEqual(packed.papers.map((p) => p.name), ['cv.md', 'cover.md', 'answers.md', 'SEND.md'])
  assert.deepEqual(packed.actions.map((a) => a.id), ['apply', 'aside'])
  assert.equal(packed.actions[0].label, 'Apply for me')
  assert.equal(packed.actions[0].op, 'job_apply')
  assert.equal(packed.actions[0].kind, 'task')
  assert.ok(packed.claims.length >= 0)

  const sent = jobView(base({ stage: 'sent', stage_n: 5, tab: 'sent', story: [{ when: '12 Dec, 10:00', text: 'Sent' }, { when: '13 Dec', text: 'Acknowledged' }] }))
  assert.equal(sent.stageLabel, 'Sent')
  assert.equal(sent.stepOf, 6)
  assert.deepEqual(sent.story.map((s) => s.text), ['Sent', 'Acknowledged'])
  assert.deepEqual(sent.actions, [])

  const ended = jobView(base({ stage: 'checked', stage_n: 2, ended: { kind: 'not_for_me', label: 'Not for you', on: '2026-12-13T10:00:00Z' } }))
  assert.equal(ended.ended.words, 'Not for you')
  assert.match(ended.ended.when, /13 Dec/)
  assert.deepEqual(ended.actions.map((a) => a.id), ['restore'])

  const empty = jobView(null)
  assert.equal(empty, null)
})

test('034 S5: the step bar has People after Packed, and a Jobs row may say where the job people stand', () => {
  assert.deepEqual(JOB_TRACK.map((s) => s.id), ['found', 'checked', 'drafted', 'packed', 'people', 'sent', 'heard_back', 'interview', 'offer'])
  const packed = jobView(base({ stage: 'packed', stage_n: 4, tab: 'ready', state: 'Ready to send.' })).track
  assert.equal(packed.length, 9)
  assert.equal(packed.find((s) => s.id === 'people').state, 'now')
  const sent = jobView(base({ stage: 'sent', stage_n: 5, tab: 'sent', state: 'Sent and waiting.' })).track
  assert.equal(sent.find((s) => s.id === 'people').state, 'done')
  assert.equal(sent.find((s) => s.id === 'sent').state, 'now')
  assert.equal(jobPeopleStatus({ state: 'open', people: [], plan: null }), 'People to find')
  assert.equal(jobPeopleStatus({ state: 'open', people: [{ id: 'a' }, { id: 'b' }], plan: null }), '2 people found')
  assert.equal(jobPeopleStatus({ state: 'open', people: [{ id: 'a' }], plan: { first_contact: 'a', opener: 'Hi' } }), 'Opener ready')
  assert.equal(jobPeopleStatus({ state: 'open', people: [{ id: 'a' }], talking: true, plan: null }), 'Talking')
  assert.equal(jobPeopleStatus({ state: 'binned', people: [] }), 'People binned')
  const row = { app_id: 'a', stage: 'sent', answer: 'Sent 12 Dec; waiting for a reply.' }
  const st = rowStatus(row, { way: { state: 'open', people: [{ id: 'a' }], plan: { first_contact: 'a', opener: 'Hi' } } })
  assert.equal(st.kind, 'word')
  assert.match(st.label, /Opener ready/)
  const view = jobView(base({ stage: 'sent', stage_n: 5 }), null, [], { state: 'open', people: [], plan: null })
  assert.equal(view.peopleWords, 'People to find')
})

test('037 Block 0: a saved advert says its closing date once, in About this job', () => {
  const saved = jobView(base({
    state: 'Not checked yet. The advert closes 12 Jan.',
    facts: [['Where', 'London'], ['Pay', '£40,000'], ['Closes', '12 January'], ['Found', '15 Dec, from the watch']],
  }))
  assert.deepEqual(saved.facts.map((f) => f.label), ['Where', 'Pay', 'Closes', 'Found'])
  assert.equal(saved.facts.find((f) => f.label === 'Found').value, '15 Dec, from the watch')
  assert.match(saved.stateText, /The advert closes 12 Jan\./)
  assert.equal(saved.stateWords, 'Not checked yet.')
  // The header line keeps where and pay; every other fact, including the closing date, sits in About this job once.
  assert.deepEqual(saved.headerFacts.map((f) => f.label), ['Where', 'Pay'])
  assert.deepEqual(saved.aboutFacts.map((f) => f.label), ['Closes', 'Found', 'Job family'])
  assert.equal(saved.aboutFacts.find((f) => f.label === 'Closes').value, '12 January')
  assert.equal(saved.aboutFacts.find((f) => f.label === 'Found').value, '15 Dec, from the watch')
  assert.equal(saved.aboutFacts.some((f) => /^(where|pay)$/i.test(f.label)), false)
  assert.equal(saved.headerFacts.some((f) => /^clos/i.test(f.label)), false)
  const ended = jobView(base({ state: '', stage: 'sent', stage_n: 5, tab: 'sent', facts: [['Where', 'London'], ['Closes', '12 January']] }))
  assert.deepEqual(ended.headerFacts.map((f) => f.label), ['Where'])
  assert.equal(ended.aboutFacts.find((f) => f.label === 'Closes').value, '12 January')
  const closesOnly = jobView(base({ facts: [['Where', 'London'], ['Closes', '12 January']] }))
  assert.deepEqual(closesOnly.headerFacts.map((f) => f.label), ['Where'])
  assert.equal(closesOnly.aboutFacts.find((f) => f.label === 'Closes').value, '12 January')
  // With no closing fact and no closing flag, the state line is the only place the date shows, so it stays.
  const only = jobView(base({ state: 'Not checked yet. The advert closes 12 Jan.', facts: [['Where', 'London']], flags: [] }))
  assert.equal(only.stateWords, 'Not checked yet. The advert closes 12 Jan.')
  assert.equal(only.aboutFacts.some((f) => /^clos/i.test(f.label)), false)
})

test('stream C: the state sentence is put in the person\'s words and unknown sentences stay as they are', () => {
  assert.equal(stateWords('Packed and read back; waiting for you to send it.'), 'Ready for you to send.')
  assert.equal(stateWords('Drafted; packing next.'), 'Almost ready to send.')
  assert.equal(stateWords('Checked against you: worth applying.'), 'Worth applying.')
  assert.equal(stateWords('Checked today: worth a look.'), 'Worth a look.')
  assert.equal(stateWords('Not checked yet. Its form asks about your right to work; Hax reads the question when it checks it.'), 'Not checked yet. Its form asks about your right to work.')
  assert.equal(stateWords('Sent 29 Nov; waiting for a reply. The advert closes 12 Jan.'), 'Waiting for a reply.')
  assert.equal(stateWords('8 Dec, source not recorded'), '8 Dec')
  assert.equal(stateWords('source not recorded'), '')
  assert.equal(stateWords('Something entirely new.'), 'Something entirely new.')
  assert.equal(stateWords(''), '')
})

test('037 Block 0: A job has one status line, with no stage badge beside an equivalent sentence', () => {
  const found = jobView(base({ state: 'Found by the watch; not checked yet.' }))
  assert.equal(found.tabLabel, 'To decide')
  assert.equal(statusLine(found), 'Not checked yet.')
  const worth = jobView(base({ stage: 'checked', stage_n: 2, tab: 'worth', state: 'Checked against you: worth a look.' }))
  assert.equal(worth.tabLabel, 'To decide')
  assert.equal(statusLine(worth), 'Worth a look.')
  assert.equal(statusLine(worth).includes('To decide'), false)
  const packed = jobView(base({ stage: 'packed', stage_n: 4, tab: 'ready', state: 'Packed and read back; waiting for you to send it.' }))
  assert.equal(packed.tabLabel, 'Getting ready')
  assert.equal(statusLine(packed), 'Ready for you to send.')
  assert.equal(statusLine(packed).includes('Getting ready'), false)
  const sent = jobView(base({ stage: 'sent', stage_n: 5, tab: 'sent', state: 'Sent 29 Nov; waiting for a reply.' }))
  assert.equal(statusLine(sent), 'Waiting for a reply.')
  const later = jobView(base({ stage: 'found', tab: 'later', state: 'Kept for later by 6 Dec.' }))
  assert.equal(statusLine(later), 'Kept for later by 6 Dec.')
  // Genuinely useful next-step messages stay: what Hax is doing, and a check that stopped partway.
  assert.equal(statusLine(found, { running: true }), 'Hax is checking it now.')
  assert.equal(statusLine(found, { stoppedPartway: true, passed: 2, totalSteps: 12 }), 'Hax stopped before a verdict (2 of 12 checks done).')
  // A failed check's alert is the one status: the sentence does not repeat it.
  const failAssess = { verdict: 'fail', stopped_at: 'gates', steps: [
    passStep('posting', 'A real posting'), passStep('facts', 'The advert, read into facts'),
    gateStep([{ gate: 'place', result: 'fail', label: 'Place', detail: 'no workplace given is not one of your places (London, Remote UK)' }]),
  ] }
  const stopped = jobView(base({
    stage: 'checked', stage_n: 2, tab: 'worth', state: 'Stopped at the place gate: no workplace given is not one of your places.',
    assess: failAssess,
  }))
  assert.equal(stopped.checks.alert.gate.id, 'place')
  assert.equal(statusLine(stopped), '', 'the alert is the one status; no second sentence above it')
  // Outside To decide the sentence carries news the alert does not, so it stays.
  const savedWithAlert = jobView(base({ stage: 'found', stage_n: 1, tab: 'later', state: 'Kept for later by 6 Dec.', assess: failAssess }))
  assert.ok(savedWithAlert.checks.alert)
  assert.equal(statusLine(savedWithAlert), 'Kept for later by 6 Dec.')
  // An ended role keeps its one ended line; a role with no sentence falls back to its tab.
  const ended = jobView(base({ stage: 'checked', stage_n: 2, ended: { kind: 'not_for_me', label: 'Not for you', on: '2026-12-13T10:00:00Z' } }))
  assert.equal(statusLine(ended), 'Ended: Not for you · 13 Dec, 10:00')
  assert.equal(statusLine(jobView(base({ state: '' }))), 'To decide')
  assert.equal(statusLine(null), '')
})

test('stream C: past 72 hours is Hax\'s clock, never urgent; an employer deadline stays red', () => {
  const packedPast = rowStatus({
    tab: 'ready', stage: 'packed', answer: 'Packed and read back; waiting for you to send it.',
    flags: [{ kind: 'past_72h', label: 'Past its 72 hours', urgent: true }],
  })
  assert.equal(packedPast.kind, 'needs')
  assert.equal(packedPast.label, 'Ready to send')
  assert.match(packedPast.title, /Past its 72 hours/)
  const deadline = rowStatus({
    answer: 'Packed and read back; waiting for you to send it.',
    flags: [{ kind: 'closes_soon', label: 'Closes 16 Dec', urgent: true }],
  })
  assert.equal(deadline.kind, 'urgent')
  assert.equal(deadline.label, 'Closes 16 Dec')
  const quiet = rowStatus({ answer: 'Not checked yet.', flags: [{ kind: 'asks_rtw', label: 'Asks right to work', urgent: false }] })
  assert.notEqual(quiet.kind, 'urgent')
  const view = jobView(base({
    stage: 'packed', tab: 'ready', state: 'Packed and read back; waiting for you to send it.',
    flags: [{ kind: 'past_72h', label: 'Past its 72 hours', urgent: true }, { kind: 'asks_rtw', label: 'Asks right to work' }],
  }))
  assert.equal(view.tabLabel, 'Getting ready')
  assert.equal(view.stateWords, 'Ready for you to send.')
  assert.equal(statusLine(view), 'Ready for you to send.', 'one status, not the stage badge beside the sentence')
  assert.deepEqual(view.flags.map((f) => [f.label, f.hot]), [['Past its 72 hours', false], ['Asks right to work', false]])
  assert.equal(jobView(base({ flags: [{ kind: 'closes_soon', label: 'Closes 16 Dec', urgent: true }] })).flags[0].hot, true)
})

test('stream C: About this job holds every fact the header line does not; no fact shows twice', () => {
  const view = jobView(base({
    facts: [['Where', 'London'], ['Pay', '£40,000'], ['Closes', '10 Jan'], ['Found', '12 Dec, from the watch'], ['Shift', 'Days']],
  }))
  assert.deepEqual(view.headerFacts.map((f) => [f.label, f.value]), [['Where', 'London'], ['Pay', '£40,000']])
  assert.deepEqual(view.aboutFacts.map((f) => [f.label, f.value]), [
    ['Closes', '10 Jan'], ['Found', '12 Dec, from the watch'], ['Shift', 'Days'], ['Job family', 'Analysis and data'],
  ])
  const shown = [...view.headerFacts, ...view.aboutFacts].map((f) => f.label.toLowerCase())
  assert.equal(new Set(shown).size, shown.length, 'no fact shows twice')
  const unknown = jobView(base({ facts: [['Where', 'London'], ['Found', 'Not recorded, source not recorded']] }))
  assert.equal(unknown.facts.some((f) => /not recorded/i.test(f.value)), false)
  assert.equal(unknown.aboutFacts.some((f) => /source not recorded/i.test(f.value)), false)
  assert.equal(unknown.aboutFacts.some((f) => !String(f.value ?? '').trim()), false, 'a blank fact never renders')
  // A jobs row's closing date ("Closes 16 Dec") keeps the date only, since About this job labels the row Closes.
  const fromRow = jobView(
    { app_id: 'x', company: 'Acme', role: 'Data Engineer', stage: 'found', tab: 'new', state: '', path_name: 'Analysis and data' },
    { place: 'London', pay: '£40,000', closes_when: 'Closes 16 Dec', found: { when: '12 Dec', via_label: 'from a job board' } },
  )
  assert.deepEqual(fromRow.headerFacts.map((f) => [f.label, f.value]), [['Where', 'London'], ['Pay', '£40,000']])
  assert.equal(fromRow.aboutFacts.find((f) => f.label === 'Closes').value, '16 Dec')
})

test('stream C: the person a job\'s next step is about shows first, else the one who goes first', () => {
  const people = [
    { id: 'p1', name: 'Ann Example', displayName: 'Ann Example', stageKey: 'reach', wayJob: { appId: 'j', first: true } },
    { id: 'p2', name: 'Ben Second', displayName: 'Ben Second', stageKey: 'messaged', wayJob: { appId: 'j', first: false } },
  ]
  assert.equal(leadPersonForJob({ plan: { first_contact: 'p1' }, next: { action: 'Wait for Ben Second to reply' } }, people, 'j').id, 'p2')
  assert.equal(leadPersonForJob({ plan: { first_contact: 'p1' }, next: { action: 'Send the email to Ann Example' } }, people, 'j').id, 'p1')
  assert.equal(leadPersonForJob({ plan: { first_contact: 'p1' }, next: { action: 'Choose who goes first' } }, people, 'j').id, 'p1')
  const talking = people.map((p) => (p.id === 'p2' ? { ...p, stageKey: 'talking' } : p))
  assert.equal(leadPersonForJob({ plan: { first_contact: 'p1' }, next: { action: 'Choose who goes first' } }, talking, 'j').id, 'p2')
  assert.equal(leadPersonForJob({}, [], 'j'), null)
})

test('033 S4: the role read carries the papers, fit, posting, applying and after; the view keeps them for A job', () => {
  const role = base({
    stage: 'packed', stage_n: 4,
    papers: [{ name: 'fit.md', text: 'Three reasons\n' }, { name: 'posting.md', text: '# The advert\n' }, { name: 'interview.md', text: 'Interview notes\n' }],
    applying: { site: 'Acme careers', platform: 'Greenhouse', account: { exists: true, method: 'email', created: '2026-12-12' }, mode_label: 'Hax fills; you submit', steps: [{ state: 'done', text: 'CV attached', when: '12 Dec' }, { state: 'todo', text: 'Submit', when: '' }] },
    after: [{ when: '13 Dec', kind_label: 'Acknowledged', text: 'Acme acknowledged', fields: { location: 'London', confidence: 0.9 } }],
  })
  const v = jobView(role)
  assert.match(v.fitText, /Three reasons/)
  assert.match(v.postingText, /The advert/)
  assert.equal(v.applying.cards.length, 4)
  assert.deepEqual(v.applying.steps.map((s) => [s.text, s.key]), [['CV attached', 'pass'], ['Submit', 'todo']])
  assert.deepEqual(v.after.map((a) => [a.kind, a.text, a.fields.map((f) => f.label)]), [['Acknowledged', 'Acme acknowledged', ['Where']]])
})

test('the row words are short and the age is a mark (owner, 2026-12-15: too much text at a glance)', async () => {
  const { shortStatus, rowAge } = await import('../hj-shell/app/v3/job.js')
  for (const [a, w] of [['Its form asks about your right to work; Hax reads the question when it checks it.', 'Form asks right to work'], ['Its form asks about security clearance; Hax reads the question when it checks it.', 'Form asks clearance'], ['Its form has a question that may rule you out; Hax reads it when it checks it.', 'Form may rule you out'], ['Checked against you: worth applying.', 'Worth applying'], ['Checked today: worth a look.', 'Worth a look'], ['Acknowledged; waiting for a reply.', ''], ['Sent 29 Nov; waiting for a reply.', ''],
    ['Kept for later by 6 Dec.', 'By 6 Dec'], ['Kept for later.', ''], ['Offer received.', 'Offer'], ['Interview on 7 Dec.', 'Interview 7 Dec'], ['You had an interview on 7 Dec.', 'Interviewed 7 Dec'], ['You accepted the offer.', 'Offer accepted'], ['They asked you to an interview.', 'Interview invite'],
    ['A task from them.', 'Task'], ['pays £12.71 an hour, below the owner\'s £14.00 rate for hands-on roles (2026-11-20)', '']]) assert.equal(shortStatus(a), w, a)
  const today = new Date('2026-12-15T12:00:00Z')
  assert.deepEqual(rowAge({ found: { on: '2026-12-15' } }, today), { mark: 'today', title: 'Found today' })
  assert.equal(rowAge({ found: { on: '2026-12-12' } }, today).mark, '3d')
  assert.deepEqual(rowAge({ answer: 'Sent 29 Nov; waiting for a reply.', found: { on: '2026-11-20' } }, today), { mark: '2w', title: 'Sent 16 days ago' })
  assert.equal(rowAge({}, today).mark, '')
})

test('a row\'s place and pay are short: no repeats, no country, a bare rate in pounds', async () => {
  const { setPlace } = await import('../hj-shell/app/place.js')
  setPlace({ country: 'United Kingdom', currency: 'GBP' })
  const { shortPlace, shortPay } = await import('../hj-shell/app/v3/job.js')
  assert.equal(shortPlace('London, United Kingdom / London, United Kingdom'), 'London')
  assert.equal(shortPlace('Melbourn, , United Kingdom'), 'Melbourn')
  assert.equal(shortPlace('Remote, United Kingdom'), 'Remote')
  assert.equal(shortPay('14.8'), '£14.80 an hour')
  assert.equal(shortPay('£15.89 per hour'), '£15.89 per hour')
})

test('033 owner day: fit notes read as a page: no header, no gates, no model paths, no evidence column', async () => {
  const { fitForReading, postingForReading } = await import('../hj-shell/app/v3/job.js')
  const md = [
    '# Fit: Acme, Data Engineer', '', '- app_id: 2026-12-01-acme-data-engineer', '- url: https://x.test', '',
    '## Verdict: APPLY, 70', '', 'Reasons:', '1. Built the pipeline (achievement/vigilis-operations-system#core-stack).', '',
    '## Gates', '', '| Gate | Result |', '|---|---|', '| Pay | not a gate (person rules 1) |', '',
    '## Requirement map', '', '| Requirement | Evidence | State |', '|---|---|---|', '| SQL | achievement/x#y | met |', '',
    '## Open questions for the owner', '', 'None.',
  ].join('\n')
  const out = fitForReading(md)
  assert.match(out, /## Verdict: APPLY, 70/)
  assert.match(out, /## What the role asks/)
  assert.match(out, /\| SQL \| met \|/)
  assert.match(out, /## Open questions\n/)
  assert.doesNotMatch(out, /app_id|Gates|person rules|achievement\/|Evidence|# Fit/)
  assert.match(out, /1\. Built the pipeline\./)
  assert.equal(fitForReading(''), '')
  assert.equal(postingForReading('# Posting\n\nSource: https://x.test\nFetched: today\n\n---\n\nTitle: Data Engineer\n'), 'Title: Data Engineer')
})

test('037: a packed or sent role does not keep an old failed-score alert after the owner overrode it', () => {
  const failedScore = { step: 'score', label: 'Score', result: 'fail', detail: 'not for you; 1 question left open', gates: [], at: null, by: 'agent', model: 'deepseek-flash', record: null }
  const checked = base({ stage: 'found', assess: { verdict: 'SKIP', stopped_at: 'score', steps: [passStep('facts', 'The advert'), failedScore] } })
  assert.equal(checksOf(checked).alert.step, 'score')
  const packed = base({ stage: 'packed', assess: { verdict: 'SKIP', stopped_at: 'score', steps: [passStep('facts', 'The advert'), failedScore] } })
  assert.equal(checksOf(packed).alert, null, 'a packed role has moved past the score alert')
  const sent = base({ stage: 'sent', assess: { verdict: 'SKIP', stopped_at: 'score', steps: [passStep('facts', 'The advert'), failedScore] } })
  assert.equal(checksOf(sent).alert, null, 'a sent role has moved past the score alert')
  const view = jobView(packed)
  assert.equal(view.checks.alert, null)
})

test('Owner 23 Dec: A job lists the linked application once, as a row that opens it, not again in the story', () => {
  const words = 'Carries on your earlier application: Anabas, Evening Cleaning Operative VA2895'
  const view = jobView(base({
    story: [{ on: '2026-12-23', when: '23 Dec', text: words }, { on: '2026-11-26', when: '26 Nov', text: 'Checked: skip' }],
    linked: [{ app_id: '2026-11-23-anabas-evening-cleaning-operative-va2895', relation: 'continues', direction: 'from', words, reason: 'New recruitment system' }, { app_id: 'not an id', words: 'x' }],
  }))
  assert.deepEqual(view.linked, [{ appId: '2026-11-23-anabas-evening-cleaning-operative-va2895', words, reason: 'New recruitment system' }])
  assert.deepEqual(view.story.map((s) => s.text), ['Checked: skip'])
  assert.deepEqual(jobView(base()).linked, [])
})

test('047: the checks are counted as they are listed, and only the whole run says how many there are', async () => {
  const { checkCount } = await import('../hj-shell/app/v3/job.js')
  const steps = [['pass'], ['pass'], ['fail'], ['todo'], ['todo']].map(([key]) => ({ result: { key } }))
  assert.deepEqual(checkCount({ checks: { steps } }), { passed: 2, shown: 3, all: 5 })
  assert.deepEqual(checkCount(null), { passed: 0, shown: 0, all: 0 })
})

test('047: the notes in full carry no codes, scores or file marks', async () => {
  const { fitForReading } = await import('../hj-shell/app/v3/job.js')
  const out = fitForReading(['# x', '## Class', '', 'career: 7 of 8', '', '## Parts', '', '| Part | Points | Why |', '|---|---|---|', '| E | 22 | five |', '',
    '## Evidence', '', '| Requirement or duty | State | Cites | Missing |', '|---|---|---|---|', '| Excel | partial | skill/excel | The model shows no Excel use. |', '',
    '## The case against', '', '1. S is 0 of 25: the title shares nothing with your targets. [part:S]', '2. No payments work is recorded. [part:E] [flag:employer_unconfirmed]', '',
    '## Requirement map', '', '| Requirement | Status | Evidence / gap |', '|---|---|---|', '| Python | met | p11 v07 q6h |', '| Marketing data | gap | no numbers - `information_missing` |', '',
    '## Open questions', '', '', '## The chain', '', '| Step | State | Hash |', '|---|---|---|', '| posting | ok | 8fe3575febbe |'].join('\n'))
  assert.doesNotMatch(out, /\[part|\[flag|Points|Class|chain|Hash|`|q6h|0 of 25|information_missing|The model|## Open questions/)
  assert.match(out, /1\. The title shares nothing with your targets\./)
  assert.match(out, /2\. No payments work is recorded\./)
  assert.match(out, /Your record shows no Excel use\./)
  assert.match(out, /\| Marketing data \| gap \| no numbers - not known yet \|/)
  assert.match(out, /\| Requirement or duty \| State \| What is missing \|/)
})

test('what Hax prepared can be discarded until it is sent: the letter on its own, or all of it', () => {
  const papers = ['SEND.md', 'cv.md', 'cover.md', 'answers.md'].map((name) => ({ name, label: name, text: 'x' }))
  assert.deepEqual(jobView(base({ stage: 'packed', tab: 'ready', papers })).discard, { alone: ['cover.md'], all: true, back: null })
  assert.deepEqual(jobView(base({ stage: 'sent', tab: 'sent', papers })).discard, { alone: [], all: false, back: null })
  assert.deepEqual(jobView(base({ stage: 'packed', papers, ended: { kind: 'aside' } })).discard, { alone: [], all: false, back: null })
  assert.deepEqual(jobView(base({ stage: 'checked', papers: [] })).discard, { alone: [], all: false, back: null })
})

test('a discarded paper can be brought back later, until Hax has made it again or the job has gone', () => {
  const cv = [{ name: 'cv.md', label: 'cv', text: 'x' }], letter = { name: 'cover.md', label: 'c', text: 'x' }, discarded = { paper: 'cover.md', at: '2026-12-25T09:00:00Z' }
  const back = (over) => jobView(base({ stage: 'checked', papers: cv, discarded, ...over })).discard.back
  assert.match(back({}).words, /^You discarded the cover letter on .*25 Dec/)
  assert.equal(back({}).one, true)
  assert.equal(back({ papers: [...cv, letter] }), null)
  assert.equal(back({ stage: 'sent' }), null)
  assert.match(back({ papers: [], discarded: { ...discarded, paper: null } }).words, /what Hax prepared/)
})

test('the job page has Stop while Hax works, and Discard on the papers', () => {
  const page = readFileSync(new URL('../hj-shell/app/v3/Job.jsx', import.meta.url), 'utf8')
  assert.match(page, /running && runSid && typeof runStop === 'function' \? <button[^>]*onClick=\{stopWork\}/)
  assert.match(page, /Discard these/)
  assert.match(readFileSync(new URL('../hj-shell/app/v3/PaperSheet.jsx', import.meta.url), 'utf8'), /Discard it/)
})
