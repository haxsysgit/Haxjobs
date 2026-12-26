// Plan 032 S4: contesting a stopped gate (person only), check_role for a role not yet in the timeline, and the
// "Get it ready" brief that drafts before it packs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import { writePerson } from './helpers.mjs'
import { readTimeline } from '../lib/timeline.mjs'
import { listOps, planOp, runOp } from '../lib/ops.mjs'
import { readJobs, jobDetail, inboxAppId } from '../lib/jobs.mjs'
import { writeWatchInbox } from '../lib/watchinbox.mjs'
import { readContests } from '../lib/assess/contest.mjs'
import { check as timelineCheck } from '../lib/timeline.mjs'
import { contestedChecks } from '../lib/assess/contest.mjs'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
const MCP = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const NOW = new Date('2026-12-14T09:20:00Z')
const W = { by: 'owner', model: 'haxjobs-app', now: NOW }
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const ev = (event, app_id, ts, extra = {}) => ({ ts, event, app_id, campaign_id: 'c1', model_revision: 1, by: 'agent', model: 'deepseek-flash', ...extra })

function assessRole(root, appId, { gatesVerdict = 'fail', stoppedAt = 'place' } = {}) {
  const dir = join(root, 'campaign', 'applications', appId)
  mkdirSync(join(dir, 'assess'), { recursive: true })
  writeFileSync(join(dir, 'posting.md'), `# Posting\n\nSource: https://jobs.ac.uk/job/${appId}\nFetched: 2026-12-13\n\n---\n\nData Engineer at Middlesex University. London.\n`)
  const write = (name, data, ts = '2026-12-13T08:10:00Z') => writeFileSync(join(dir, 'assess', name), JSON.stringify({
    schema: 'hax.assess/1', app_id: appId, step: name.replace('.json', ''), ts, by: 'agent', model: 'deepseek-flash', data,
  }, null, 2) + '\n')
  write('facts.json', {
    employer: { name: 'Middlesex University' }, title: 'Data Engineer',
    workplace: { kind: 'office', city: 'London' }, location: { city: 'London' }, place: { city: 'London', quote: 'Location: London' },
    pay: { quote: '£43,811', min: 43811, max: 43811, unit: 'year' }, hours: { quote: null, per_week: null },
    duties: [{ text: 'Build data pipelines', type: 'build' }], requirements: [], needs_second: [],
  })
  write('legitimacy.json', { verdict: 'pass', rules: [{ id: 'posting_rules', result: 'pass', evidence: 'the posting check found nothing' }], failed: [], flags: [] })
  write('class.json', { class: 'career', because: ['4 of 5 duties are career work'], shares: { career: 1 } })
  write('gates.json', {
    verdict: gatesVerdict, stopped_at: gatesVerdict === 'fail' ? stoppedAt : null,
    gates: [
      { gate: 'out_of_scope', result: 'pass', detail: 'the title is not ruled out' },
      { gate: 'right_to_work', result: 'pass', detail: 'nothing in the posting asks' },
      { gate: 'place', result: gatesVerdict === 'fail' ? 'fail' : 'pass', detail: gatesVerdict === 'fail' ? 'no workplace given is not one of your places' : 'office in London, a listed place' },
    ],
    open_questions: [],
  })
  return dir
}

function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'hj-contest-'))
  made.push(root)
  writePerson(root)
  writeFileSync(join(root, 'campaign', 'profiles.json'), JSON.stringify({
    schema: 'hax.profiles/1',
    profiles: [
      { id: 'analysis', name: 'Analysis and data', kind: 'office', covers: ['Data Analyst'], lead_with: [], setup: true },
      { id: 'software', name: 'Software engineering', kind: 'office', covers: ['Data Engineer'], lead_with: [], setup: true },
    ],
  }, null, 2))
  const STOPPED = '2026-12-13-stopped-engineer'
  const FOLDER = '2026-12-12-folder-engineer'
  const lines = [
    ev('role/scored', STOPPED, '2026-12-13T08:00:00Z', {
      company: 'Middlesex University', role: 'Data Engineer', url: 'https://jobs.ac.uk/job/1', first_seen_at: '2026-12-13',
      verdict: 'SKIP', score: 20, profile: 'software', found_via: 'feed:greenhouse', city: 'London',
      class: 'career', parts: { E: 20 }, weights_version: 'test-weights', assess_sha: 'test-sha',
    }),
  ]
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
  assessRole(root, STOPPED)
  assessRole(root, FOLDER)
  // an inbox role with no timeline line yet
  writeWatchInbox(root, '2026-12-14', {
    run: 'morning', at: '2026-12-14T08:00:00Z', read: { boards: 100, sites: 0, notices: 0 },
    roles: [{ app_id: null, company: 'example-site-6.test', role: 'Data Analyst, Operations Analytics', url: 'https://jobs.ashbyhq.com/example-site-6.test/7c43', place: 'London', pay: null, hours: null, first_look: 'fits', note: '', source: 'ashby:checkout' }],
    dropped: [],
  })
  return { root, STOPPED, FOLDER }
}

test('032 S4: contest_gate is a person-only instant op; every task op names its result file', () => {
  const ops = listOps()
  const contest = ops.find((o) => o.name === 'contest_gate')
  assert.equal(contest.kind, 'instant')
  assert.equal(contest.caller, 'person')
  assert.deepEqual(contest.needs, ['app_id', 'gate', 'words'])
  const check = ops.find((o) => o.name === 'check_role')
  assert.equal(check.kind, 'task')
  assert.equal(check.label, 'Check it')
  assert.deepEqual(check.needs, ['app_id'])
  assert.equal(check.result, 'assess.md')
  assert.equal(check.caller, undefined)
})

test('032 S4: contest_gate records the contested gate and the owner\'s line, and the role becomes checked and worth it', () => {
  const { root, STOPPED } = fixture()
  const before = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events.length
  const plan = planOp(root, 'contest_gate', { app_id: STOPPED, gate: 'place', words: 'The advert says London, so the place gate is wrong.' }, { now: NOW })
  assert.equal(plan.kind, 'instant')
  assert.equal(plan.gate, 'place')
  assert.equal(plan.label, 'Place')
  assert.match(plan.says, /place gate for Middlesex University, Data Engineer/)

  const out = runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'place', words: 'The advert says London, so the place gate is wrong.' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.gate, 'place')
  assert.equal(out.verdict, 'MAYBE')
  assert.equal(out.file, `campaign/applications/${STOPPED}/assess/contests.json`)
  assert.match(out.said, /Recorded your words on the place gate/)
  const lines = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events
  assert.equal(lines.length, before + 1)
  const line = lines.at(-1)
  assert.equal(line.event, 'role/scored')
  assert.equal(line.app_id, STOPPED)
  assert.equal(line.by, 'owner')
  assert.equal(line.model, 'owner')
  assert.equal(line.override, true)
  assert.equal(line.verdict, 'MAYBE')
  assert.equal(line.owner_words, 'The advert says London, so the place gate is wrong.')
  // the timeline accepts its own owner line
  assert.deepEqual(timelineCheck(join(root, 'campaign', 'timeline.jsonl'), 'c1').errors, [])
  const contests = readContests(root, STOPPED)
  assert.equal(contests.length, 1)
  assert.equal(contests[0].gate, 'place')
  assert.equal(contests[0].words, 'The advert says London, so the place gate is wrong.')
  assert.equal(contests[0].by, 'owner')
  assert.equal(contests[0].verdict, 'MAYBE')
  assert.equal(contests[0].line_ts, line.ts)

  const jobs = readJobs(root, { tab: 'worth', now: NOW })
  const row = jobs.rows.find((r) => r.app_id === STOPPED)
  assert.ok(row, 'the contested role is now in Worth it')
  assert.equal(row.stage, 'checked')
  assert.equal(row.tab, 'worth')
  assert.equal(row.verdict, 'MAYBE')
  assert.equal(row.ended, null)
  assert.ok(!row.flags.some((f) => f.kind === 'stopped_at_gate'), 'a contested gate is no longer a stopped-check flag')

  const d = jobDetail(root, STOPPED, { now: NOW })
  assert.equal(d.stage, 'checked')
  assert.equal(d.tab, 'worth')
  assert.equal(d.ended, null)
  assert.equal(d.assess.verdict, 'MAYBE')
  assert.equal(d.assess.stopped_at, 'gates')
  const gates = d.assess.steps.find((s) => s.step === 'gates')
  assert.equal(gates.result, 'fail')
  assert.equal(gates.contested.gate, 'place')
  assert.equal(gates.contested.words, 'The advert says London, so the place gate is wrong.')
  const place = gates.gates.find((g) => g.gate === 'place')
  assert.deepEqual(place.contested, { words: 'The advert says London, so the place gate is wrong.', at: contests[0].at, by: 'owner' })
  assert.ok(!('contested' in gates.gates.find((g) => g.gate === 'right_to_work')))
  const commit = d.assess.steps.find((s) => s.step === 'commit')
  assert.equal(commit.result, 'pass')
  assert.equal(commit.record.override, true)
  assert.match(commit.detail, /^Your word: The advert says London/)
})

test('032 S4: contest_gate works on a stopped chain that has no timeline line yet, and a dry run writes nothing', () => {
  const { root, FOLDER } = fixture()
  const beforeTimeline = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const dry = runOp(root, 'contest_gate', { app_id: FOLDER, gate: 'place', words: 'London is in the advert.' }, { ...W, dryRun: true })
  assert.equal(dry.wrote, false)
  assert.equal(dry.dry_run, true)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), beforeTimeline)
  assert.equal(readContests(root, FOLDER).length, 0)
  const out = runOp(root, 'contest_gate', { app_id: FOLDER, gate: 'place', words: 'London is in the advert.' }, W)
  assert.equal(out.wrote, true)
  const lines = readTimeline(join(root, 'campaign', 'timeline.jsonl')).events
  assert.equal(lines.at(-1).app_id, FOLDER)
  assert.equal(lines.at(-1).verdict, 'MAYBE')
  assert.equal(lines.at(-1).company, 'Middlesex University')
  assert.equal(lines.at(-1).role, 'Data Engineer')
  const d = jobDetail(root, FOLDER, { now: NOW })
  assert.equal(d.stage, 'checked')
  assert.equal(d.assess.steps.find((s) => s.step === 'gates').gates.find((g) => g.gate === 'place').contested.words, 'London is in the advert.')
})

test('032 S4: contest_gate refuses a passed gate, an unknown gate, empty words, an agent caller, and a role with no gate record', () => {
  const { root, STOPPED } = fixture()
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  assert.throws(() => runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'right_to_work', words: 'No' }, W), /passed/)
  assert.throws(() => runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'banana', words: 'No' }, W), /not a stopped or doubtful gate/)
  assert.throws(() => runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'place', words: '   ' }, W), /--words is what the person said/)
  assert.throws(() => runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'Place!', words: 'London' }, W), /--gate must name a gate/)
  assert.throws(() => runOp(root, 'contest_gate', { app_id: STOPPED, gate: 'place', words: 'London' }, { ...W, by: 'agent' }), /person's own press/)
  // a timeline role with no assess folder at all
  const bare = '2026-12-12-bare-analyst'
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), before + JSON.stringify(ev('role/scored', bare, '2026-12-12T10:00:00Z', {
    company: 'BareCo', role: 'Analyst', url: 'https://bare.test/1', first_seen_at: '2026-12-12', verdict: 'SKIP', score: 20, profile: 'analysis', found_via: 'owner',
  })) + '\n')
  assert.throws(() => runOp(root, 'contest_gate', { app_id: bare, gate: 'place', words: 'Wrong' }, W), /has no gate record to contest/)
  assert.equal(readContests(root, STOPPED).length, 0)
})

test('032 S4: CLI hj op plan/run contest_gate parses --gate and --words and logs the write; Hax\'s MCP op_run refuses it', async () => {
  const { root, STOPPED } = fixture()
  const env = { ...process.env, HJ_ROOT: root, HAXJOBS_HOME: join(root, 'home') }
  delete env.HJ_DRY_RUN
  const cli = (...args) => spawnSync(process.execPath, [HJ, ...args], { cwd: root, encoding: 'utf8', env })
  const plan = cli('op', 'plan', 'contest_gate', '--app', STOPPED, '--gate', 'place', '--words', 'The advert says London.', '--json')
  assert.equal(plan.status, 0, plan.stderr)
  const planOut = JSON.parse(plan.stdout)
  assert.equal(planOut.gate, 'place')
  assert.equal(planOut.words, 'The advert says London.')
  assert.equal(readContests(root, STOPPED).length, 0)
  const run = cli('op', 'run', 'contest_gate', '--app', STOPPED, '--gate', 'place', '--words', 'The advert says London.', '--by', 'owner', '--model', 'haxjobs-app', '--client', 'HaxJobs app', '--json')
  assert.equal(run.status, 0, run.stderr)
  const out = JSON.parse(run.stdout)
  assert.equal(out.wrote, true)
  assert.equal(out.gate, 'place')
  assert.equal(out.words, 'The advert says London.')
  const day = new Date().toISOString().slice(0, 10)
  const logFile = join(root, 'worklog', `${day}.md`)
  assert.ok(existsSync(logFile))
  assert.match(readFileSync(logFile, 'utf8'), /tool write: op_run \(owner, haxjobs-app, via HaxJobs app\)/)

  // MCP: op_list marks it person only, and op_run refuses it
  const p = spawn(process.execPath, [MCP], { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map()
  createInterface({ input: p.stdout }).on('line', (l) => {
    let m
    try { m = JSON.parse(l) } catch { return }
    const w = waiting.get(m.id)
    if (w) { waiting.delete(m.id); w(m) }
  })
  let next = 1
  const send = (method, params) => new Promise((res) => {
    const id = next++
    waiting.set(id, res)
    p.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n')
  })
  try {
    await send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
    const list = await send('tools/call', { name: 'op_list', arguments: {} })
    const ops = JSON.parse(list.result.content[0].text).ops
    assert.equal(ops.find((o) => o.name === 'contest_gate').caller, 'person')
    const refused = await send('tools/call', { name: 'op_run', arguments: { name: 'contest_gate', app_id: STOPPED, gate: 'place', words: 'Hax should not press this', by: 'owner', model: 'haxjobs-app' } })
    assert.equal(refused.result.isError, true)
    assert.match(refused.result.content[0].text, /person's own press/)
    assert.equal(readContests(root, STOPPED).length, 1)
  } finally {
    p.kill()
  }
})

test('032 S4: check_role is the assess-only task for an inbox role not yet in the timeline, and nothing is written', () => {
  const { root } = fixture()
  const id = inboxAppId('2026-12-14', 'example-site-6.test', 'Data Analyst, Operations Analytics')
  const before = readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8')
  const plan = planOp(root, 'check_role', { app_id: id }, { now: NOW })
  assert.equal(plan.kind, 'task')
  assert.equal(plan.label, 'Check it')
  assert.equal(plan.title, 'Checking example-site-6.test, Data Analyst, Operations Analytics')
  assert.equal(plan.result, `campaign/applications/${id}/assess.md`)
  assert.equal(plan.exists, false)
  assert.match(plan.prompt, /^Check Test's role example-site-6\.test, Data Analyst, Operations Analytics/)
  assert.match(plan.prompt, /posting_save 2026-12-14-example-site-6-test-data-analyst-operations-analytics --url/)
  assert.match(plan.prompt, /assess_status/)
  assert.match(plan.prompt, /assess_facts/)
  assert.match(plan.prompt, /assess_second/)
  assert.match(plan.prompt, /assess_legitimacy/)
  assert.match(plan.prompt, /assess_class/)
  assert.match(plan.prompt, /assess_gates/)
  assert.match(plan.prompt, /assess_evidence/)
  assert.match(plan.prompt, /assess_score/)
  assert.match(plan.prompt, /assess_against/)
  assert.match(plan.prompt, /assess_review/)
  assert.match(plan.prompt, /assess_commit 2026-12-14-example-site-6-test-data-analyst-operations-analytics --found-via feed:ashby --model/)
  assert.match(plan.prompt, /Do not draft, pack, apply for or send anything/)
  assert.match(plan.prompt, /never subagent_fork/)
  assert.match(plan.prompt, /End with log_entry/)
  assert.doesNotMatch(plan.prompt, /draft_plan|pack_cv/)
  const run = runOp(root, 'check_role', { app_id: id }, W)
  assert.equal(run.wrote, false)
  assert.equal(run.prompt, plan.prompt)
  assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), before)
  // a folder-only role (not inbox, not timeline) resolves too
  const folderPlan = planOp(root, 'check_role', { app_id: '2026-12-12-folder-engineer' }, { now: NOW })
  assert.equal(folderPlan.kind, 'task')
  assert.match(folderPlan.title, /Middlesex University, Data Engineer/)
  // an id in neither the timeline nor a folder or inbox is still refused
  assert.throws(() => planOp(root, 'check_role', { app_id: '2026-12-05-nobody-here' }, { now: NOW }), /not in the timeline/)
})

test('032 S4: Get it ready drafts a checked role before it packs', () => {
  const { root, STOPPED } = fixture()
  const plan = planOp(root, 'onboard_pack', { app_id: STOPPED }, { now: NOW })
  assert.equal(plan.kind, 'task')
  assert.equal(plan.label, 'Get it ready')
  assert.equal(plan.result, `campaign/applications/${STOPPED}/SEND.md`)
  assert.match(plan.prompt, /If the role is checked but not yet drafted, draft it first: draft_plan; draft_company/)
  assert.match(plan.prompt, /draft_write/)
  assert.match(plan.prompt, /draft_read/)
  assert.match(plan.prompt, /draft_commit/)
  assert.match(plan.prompt, /pack_cv/)
  assert.match(plan.prompt, /pack_tailor/)
  assert.match(plan.prompt, /pack_reword/)
  assert.match(plan.prompt, /pack_commit/)
  assert.match(plan.prompt, /Run the pack skill/)
  assert.match(plan.prompt, /Nothing is applied for, nothing is sent/)
})

test('032 S4: a found inbox role can be put aside or kept for later, and brought back, before it is checked', () => {
  const { root } = fixture()
  const id = inboxAppId('2026-12-14', 'example-site-6.test', 'Data Analyst, Operations Analytics')
  const aside = runOp(root, 'not_for_me', { app_id: id }, W)
  assert.equal(aside.wrote, true)
  assert.deepEqual(aside.held, [id])
  let row = readJobs(root, { tab: 'aside', now: NOW }).rows.find((r) => r.app_id === id)
  assert.ok(row, 'the inbox role is in Put aside')
  assert.equal(row.ended.kind, 'not_for_me')
  assert.equal(row.company, 'example-site-6.test')
  const back = runOp(root, 'bring_back', { app_id: id }, W)
  assert.equal(back.wrote, true)
  row = readJobs(root, { tab: 'new', now: NOW }).rows.find((r) => r.app_id === id)
  assert.ok(row, 'Bring back puts the found role back in New')
  assert.equal(row.stage, 'found')
  assert.equal(row.found.via, 'feed')

  const kept = runOp(root, 'later', { app_id: id }, W)
  assert.equal(kept.wrote, true)
  assert.deepEqual(kept.saved, [id])
  row = readJobs(root, { tab: 'later', now: NOW }).rows.find((r) => r.app_id === id)
  assert.ok(row, 'the inbox role is in Later')
  assert.equal(row.stage, 'found')
  const returned = runOp(root, 'bring_back', { app_id: id }, W)
  assert.equal(returned.wrote, true)
  assert.ok(readJobs(root, { tab: 'new', now: NOW }).rows.some((r) => r.app_id === id))
})

test('033 S4: check_dispute is the app\'s name for the same person-only "That\'s not right" on a failed check', () => {
  const { root, STOPPED } = fixture()
  const plan = planOp(root, 'check_dispute', { app_id: STOPPED, gate: 'place', words: 'The advert says London, so the check is wrong.' }, { now: NOW })
  assert.equal(plan.kind, 'instant')
  assert.equal(plan.gate, 'place')
  assert.equal(plan.label, 'Place')
  const out = runOp(root, 'check_dispute', { app_id: STOPPED, gate: 'place', words: 'The advert says London, so the check is wrong.' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.gate, 'place')
  assert.equal(out.verdict, 'MAYBE')
  assert.match(out.said, /Recorded your words on the place/)
  assert.throws(() => runOp(root, 'check_dispute', { app_id: STOPPED, gate: 'place', words: 'Again' }, { ...W, by: 'agent' }), /the person/)
})


test('033 S4: check_dispute records a non-gate failed check (the MDX-style score fail), and the check reads as contested', () => {
  const { root, FOLDER } = fixture()
  const dir = join(root, 'campaign', 'applications', FOLDER, 'assess')
  writeFileSync(join(dir, 'score.json'), JSON.stringify({
    schema: 'hax.assess/1', app_id: FOLDER, step: 'score', ts: '2026-12-13T08:15:00Z', by: 'agent', model: 'deepseek-flash',
    data: { class: 'career', profile: 'software', kind: 'career', score: 15, verdict: 'SKIP', parts: { E: { points: 10, why: 'no requirement to answer' }, S: { points: 0, why: 'no title overlap' } }, open_questions: ['what is the pay?', 'the posting gives no requirements to match'], gate_fail: false, legitimacy_fail: false },
  }, null, 2))
  const before = jobDetail(root, FOLDER)
  const scoreBefore = before.assess.steps.find((s) => s.step === 'score')
  assert.equal(scoreBefore.result, 'fail')
  assert.match(scoreBefore.detail, /Not for you; 2 questions left open/)
  assert.equal(scoreBefore.contested, undefined, 'not disputed at first')

  const plan = planOp(root, 'check_dispute', { app_id: FOLDER, check: 'score', words: 'The pay is £43,811 in the advert; the score is wrong.' }, { now: NOW })
  assert.equal(plan.check, 'score')
  assert.equal(plan.kind, 'instant')
  const out = runOp(root, 'check_dispute', { app_id: FOLDER, check: 'score', words: 'The pay is £43,811 in the advert; the score is wrong.' }, W)
  assert.equal(out.wrote, true)
  assert.equal(out.check, 'score')
  assert.equal(out.verdict, 'MAYBE')
  assert.match(out.said, /worth applying check/)
  const after = jobDetail(root, FOLDER)
  const scoreAfter = after.assess.steps.find((s) => s.step === 'score')
  assert.equal(scoreAfter.contested.words, 'The pay is £43,811 in the advert; the score is wrong.')
  assert.equal(contestedChecks(root, FOLDER).get('score').words, 'The pay is £43,811 in the advert; the score is wrong.')
  // Errors: unknown check, a gate sent to the check path, empty words, and an agent caller.
  assert.throws(() => runOp(root, 'check_dispute', { app_id: FOLDER, check: 'nonsense', words: 'x' }, W), /not a check this path records/)
  assert.throws(() => runOp(root, 'check_dispute', { app_id: FOLDER, check: 'gates', words: 'x' }, W), /a gate is contested/)
  assert.throws(() => runOp(root, 'check_dispute', { app_id: FOLDER, check: 'score', words: '   ' }, W), /words is what the person said/)
  assert.throws(() => runOp(root, 'check_dispute', { app_id: FOLDER, check: 'score', words: 'x' }, { ...W, by: 'agent' }), /the person/)
})
