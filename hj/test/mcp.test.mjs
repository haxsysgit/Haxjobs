// Plan 005 slice 5: the hj MCP server (stdio, JSON-RPC 2.0, one message per line).
// Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, parse as parsePath } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createInterface } from 'node:readline'
import { writePerson } from './helpers.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const SERVER = join(ROOT, 'hj', 'bin', 'hj-mcp.mjs')

function start(env = {}) {
  const p = spawn(process.execPath, [SERVER], { cwd: ROOT, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] })
  const waiting = new Map(), stray = []
  createInterface({ input: p.stdout }).on('line', (l) => {
    let m
    try { m = JSON.parse(l) } catch { stray.push(l); return }
    const w = waiting.get(m.id)
    if (w) { waiting.delete(m.id); w(m) } else stray.push(l)
  })
  let next = 1
  const send = (method, params, raw) => new Promise((res) => {
    const id = next++
    waiting.set(raw ? null : id, res)
    p.stdin.write((raw ?? JSON.stringify({ jsonrpc: '2.0', id, method, params })) + '\n')
  })
  const notify = (method, params) => p.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n')
  return { p, send, notify, stray, stop: () => p.kill() }
}

const init = async (s) => {
  const r = await s.send('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } })
  s.notify('notifications/initialized')
  return r
}
const call = (s, name, args = {}) => s.send('tools/call', { name, arguments: args })
const body = (r) => JSON.parse(r.result.content[0].text)

test('initialize and tools/list: the hj tools with schemas (the old ledger names retired)', async () => {
  const s = start()
  try {
    const r = await init(s)
    assert.equal(r.result.protocolVersion, '2025-06-18')
    assert.equal(r.result.serverInfo.name, 'haxjobs-mcp')
    assert.ok(r.result.capabilities.tools)
    const t = await s.send('tools/list', {})
    const names = t.result.tools.map((x) => x.name).sort()
    assert.deepEqual(names, ['agency', 'answer', 'assess_against', 'assess_class', 'assess_commit', 'assess_evidence', 'assess_facts', 'assess_form', 'assess_gates', 'assess_legitimacy', 'assess_override', 'assess_review', 'assess_score', 'assess_second', 'assess_source', 'assess_status', 'bank_add', 'bank_seen', 'bank_set', 'brief', 'case_audit', 'case_build', 'case_check', 'case_critic', 'case_ready', 'case_show', 'contact_add', 'contact_due', 'contact_reach', 'contact_research', 'contact_route', 'contact_show', 'contact_stage', 'cv_edit', 'document_add', 'document_list', 'document_text', 'draft_commit', 'draft_company', 'draft_plan', 'draft_read', 'draft_write', 'fill_record', 'foryou_tell', 'handoff', 'hold_lift', 'hold_list', 'hold_set', 'lead_add', 'lint', 'log_entry', 'mail_apply', 'mail_attachment', 'mail_decide', 'mail_draft', 'mail_file', 'mail_label_create', 'mail_labels', 'mail_live', 'mail_message', 'mail_notify', 'mail_propose', 'mail_review', 'mail_search', 'mail_thread', 'map_check', 'map_where', 'model_add', 'model_audit', 'model_check', 'model_find', 'model_get', 'model_history', 'model_lease', 'model_merge', 'model_migrate', 'model_names', 'model_names_write', 'model_rename', 'model_set', 'model_status', 'modelling_agree', 'modelling_check', 'modelling_due', 'modelling_merge', 'modelling_plan', 'modelling_set', 'modelling_show', 'next', 'onboard_ask', 'onboard_finish', 'onboard_gaps', 'onboard_note', 'onboard_notes', 'onboard_positioning', 'onboard_set', 'onboard_view', 'op_list', 'op_run', 'pack', 'pack_commit', 'pack_cv', 'pack_reword', 'pack_tailor', 'posting_gates', 'posting_save', 'profile_add', 'profile_cut', 'profile_gate', 'profile_gates', 'profile_list', 'profile_route', 'refill_plan', 'review_check', 'review_record', 'save_role', 'saved_list', 'scripts', 'site_find', 'site_set', 'source_check', 'source_posting', 'surface_check', 'surface_due', 'timeline_add', 'timeline_check', 'timeline_status', 'unsave_role', 'way_plan', 'way_show'])
    for (const x of t.result.tools) { assert.equal(x.inputSchema.type, 'object'); assert.ok(x.description.length > 20) }
    assert.deepEqual((await s.send('ping', {})).result, {})
    assert.deepEqual(s.stray, []) // nothing but JSON-RPC on stdout
  } finally { s.stop() }
})

test('tools/call answer and model_find (one finder since 2026-12-01) work on the real campaign files', async () => {
  const s = start()
  try {
    await init(s)
    const a = await call(s, 'answer', { question: 'What are your salary expectations?' })
    assert.equal(a.result.isError, false)
    assert.equal(body(a).best.id, 'question/salary-expectations')
    assert.deepEqual(body(a).best.answer, { 'preference/pay.on_forms': 'Open to discussion' })
    const m = await call(s, 'model_find')
    assert.ok(body(m).total > 50 && !body(m).items, 'a summary when nothing is given')
    assert.ok(body(await call(s, 'model_find', { all: true })).items.length > 50)
    assert.ok(body(await call(s, 'model_find', { type: 'experience' })).items.every((i) => i.path.startsWith('experience/')))
    const gone = await call(s, 'model_usable')
    assert.match(gone.error?.message ?? '', /folded into model_find/)
    const g = await call(s, 'model_get', { path: 'person/right-to-work.public_wording' })
    assert.equal(body(g).value, 'full right to work in the UK')
    const f = await call(s, 'model_find', { theme: 'evaluation' })
    assert.ok(body(f).details.some((d) => d.path === 'achievement/weaver-evaluation#golden-set'))
    const bad = await call(s, 'model_get', { path: 'person/nothing' })
    assert.equal(bad.result.isError, true)
  } finally { s.stop() }
})

test('timeline tools on a scratch campaign: add, refuse, status, check', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    // The role must be inside its 72-hour window to count as open, so the date is today's, not a fixed one
    // (fixed 2026-11-04 made this test fail on 2026-11-07, when the role became overdue).
    const today = new Date().toISOString().slice(0, 10)
    // ts is stamped by the timeline and may not be passed in fields; this owner override is a valid post-cutover line
    // without an assess chain.
    const good = await call(s, 'timeline_add', { event: 'role/scored', app_id: `${today}-acme-ai-engineer`, by: 'owner', model: 'owner',
      fields: { company: 'Acme', role: 'AI Engineer', url: 'https://jobs.example.com/1', first_seen_at: today, verdict: 'APPLY', score: 80, profile: 'ai-agents', found_via: 'feed:ashby',
        override: true, owner_words: 'test owner override', assess_sha: 'test' } })
    assert.equal(good.result.isError, false, good.result.content[0].text)
    const bad = await call(s, 'timeline_add', { event: 'role/scored', app_id: '2026-11-04-x-role', by: 'agent', model: 'deepseek-flash', fields: {} })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /company/)
    assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8').trim().split('\n').length, 1)
    // Tidy (2026-12-01): status answers for the roles named; with none, counts only.
    assert.equal(body(await call(s, 'timeline_status')).counts.to_send, 1)
    assert.equal(body(await call(s, 'timeline_status')).roles, undefined)
    assert.equal(body(await call(s, 'timeline_status', { state: 'to_send' })).roles.length, 1)
    assert.equal(body(await call(s, 'timeline_status', { url: 'https://jobs.example.com/1' })).roles[0].app_id, `${today}-acme-ai-engineer`)
    assert.equal(body(await call(s, 'timeline_check')).errors.length, 0)
  } finally { s.stop() }
})

test('Plan 041 S0: timeline_add refuses envelope overrides and legacy timestamps, and normal fields still write', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const base = { event: 'strategy/observed', app_id: '2026-12-01-acme-ai', by: 'agent', model: 'deepseek-flash' }
    for (const [k, v] of [['ts', '2026-11-04T00:00:00Z'], ['event', 'role/scored'], ['app_id', '2026-12-01-other-role'], ['by', 'owner'], ['model', 'other-model'], ['campaign_id', 'c2'], ['model_revision', 99]]) {
      const r = await call(s, 'timeline_add', { ...base, fields: { observation: 'x', [k]: v } })
      assert.equal(r.result.isError, true, k)
      assert.match(r.result.content[0].text, /protected envelope field/i, k)
      assert.ok(r.result.content[0].text.includes(k), k)
    }
    // A pre-cutover timestamp is a protected caller timestamp and cannot skip the later checks.
    const old = await call(s, 'timeline_add', { ...base, fields: { ts: '2026-11-01T00:00:00Z', observation: 'x' } })
    assert.equal(old.result.isError, true)
    assert.match(old.result.content[0].text, /protected envelope field/i)
    assert.equal(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8'), '')
    // A normal add still works: the envelope is filled by the call and the timeline, not by fields.
    const good = await call(s, 'timeline_add', { ...base, fields: { observation: 'a clean note' } })
    assert.equal(good.result.isError, false, good.result.content[0].text)
    const line = JSON.parse(readFileSync(join(root, 'campaign', 'timeline.jsonl'), 'utf8').trim())
    assert.equal(line.event, 'strategy/observed')
    assert.equal(line.app_id, '2026-12-01-acme-ai')
    assert.equal(line.by, 'agent')
    assert.equal(line.model, 'deepseek-flash')
    assert.equal(line.campaign_id, 'c1')
    assert.equal(line.model_revision, 18)
    assert.match(line.ts, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)
    assert.equal(body(await call(s, 'timeline_check')).errors.length, 0)
  } finally { s.stop(); rmSync(root, { recursive: true, force: true }) }
})

test("a write tool records itself in the day's work log; a dry run, a refusal and a read do not (2026-12-01)", async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const today = new Date().toISOString().slice(0, 10)
    const day = join(root, 'worklog', `${today}.md`)
    const fields = { observation: 'logged from a test' }
    await call(s, 'timeline_add', { event: 'strategy/observed', app_id: `${today}-acme-ai-engineer`, by: 'agent', model: 'deepseek-flash', fields, dry_run: true })
    await call(s, 'timeline_add', { event: 'role/scored', app_id: '2026-11-04-x-role', by: 'agent', model: 'deepseek-flash', fields: {} })
    await call(s, 'timeline_status')
    assert.equal(existsSync(day), false, 'a dry run, a refusal and a read leave no record')
    const good = await call(s, 'timeline_add', { event: 'strategy/observed', app_id: `${today}-acme-ai-engineer`, by: 'agent', model: 'deepseek-flash', fields })
    assert.equal(good.result.isError, false, good.result.content[0].text)
    const text = readFileSync(day, 'utf8')
    assert.match(text, /tool write: timeline_add \(agent, deepseek-flash, via test\)/)
    assert.match(text, new RegExp(`strategy/observed for ${today}-acme-ai-engineer`))
    assert.match(text, /File: campaign\/timeline\.jsonl/)
    assert.match(text, /Undo: .*timeline\/corrected/)
    await call(s, 'timeline_add', { event: 'strategy/observed', app_id: `${today}-acme-ai-engineer`, by: 'agent', model: 'deepseek-flash', fields: { observation: 'x' } })
    const index = readFileSync(join(root, 'WORKLOG.md'), 'utf8')
    assert.equal(index.split('\n').filter((l) => l.includes('tool writes')).length, 1, 'one index line a day, however many writes')
    assert.equal((readFileSync(day, 'utf8').match(/tool write:/g) ?? []).length, 2)
  } finally { s.stop(); rmSync(root, { recursive: true, force: true }) }
})

test('lint takes plain text, names each problem, and leaves no file behind (2026-12-01 eval)', async () => {
  const s = start()
  try {
    await init(s)
    const bad = await call(s, 'lint', { text: "I'm passionate about AI \u2014 and I build agents." })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /text: ERROR: banned word: passionate/)
    assert.match(bad.result.content[0].text, /em dash/)
    assert.doesNotMatch(bad.result.content[0].text, /hj-lint-/)
    const good = await call(s, 'lint', { text: 'I build agents that run real operations.' })
    assert.equal(good.result.isError, false, good.result.content[0].text)
  } finally { s.stop() }
})

test('brief and handoff: the state survives a tool round trip, and a dry run writes nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const b = body(await call(s, 'brief'))
    assert.equal(b.person.full_name, 'Test Person')
    assert.equal(b.handoff, null)
    const h = await call(s, 'handoff', { doing: 'Drafting', next: 'Packing', questions: ['Which CV?'], files: ['a.md'] })
    assert.equal(h.result.isError, false, h.result.content[0].text)
    assert.equal(body(h).record.doing, 'Drafting')
    const dry = await call(s, 'handoff', { doing: 'x', next: 'y', dry_run: true })
    assert.equal(body(dry).dry_run, true)
    const b2 = body(await call(s, 'brief'))
    assert.equal(b2.handoff.doing, 'Drafting')
    assert.deepEqual(b2.handoff.open_questions, ['Which CV?'])
    const bad = await call(s, 'handoff', { doing: 'x' })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /next is required/)
  } finally { s.stop() }
})

test('fill_record: records a fill, refuses a sent role and a missing URL, and a dry run writes nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const APP = '2026-11-06-makers-software-engineer'
  const SENT = '2026-11-02-elevenlabs-fullstack-backend'
  const URL = 'https://jobs.ashbyhq.com/makers/1234/application'
  const apps = join(root, 'campaign', 'applications')
  mkdirSync(join(apps, APP), { recursive: true })
  mkdirSync(join(apps, SENT), { recursive: true })
  const scored = (app) => ({ ts: '2026-11-06T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'deepseek-flash', company: 'Makers', role: 'Software Engineer', url: 'https://jobs.ashbyhq.com/makers/1234', first_seen_at: '2026-11-06', verdict: 'APPLY', score: 70 })
  const sent = { ts: '2026-11-07T10:00:00Z', event: 'application/submitted', app_id: SENT, campaign_id: 'c1', model_revision: 18, by: 'owner', model: 'owner', submitted_at: '2026-11-07', treatment: 'T1', source: 'ashby', first_seen_at: '2026-11-02' }
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), JSON.stringify(scored(APP)) + '\n' + JSON.stringify(scored(SENT)) + '\n' + JSON.stringify(sent) + '\n')
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const dry = await call(s, 'fill_record', { app_id: APP, url: URL, fields: [{ label: 'Full name', value: 'A' }], dry_run: true })
    assert.equal(dry.result.isError, false, dry.result.content[0].text)
    assert.equal(body(dry).dry_run, true)
    assert.equal(existsSync(join(apps, APP, 'fill.json')), false)
    const ok = await call(s, 'fill_record', { app_id: APP, url: URL, page_title: 'Software Engineer', fields: [{ label: 'Full name', value: 'A' }, { label: 'Email', value: 'a@b.co' }] })
    assert.equal(ok.result.isError, false, ok.result.content[0].text)
    const raw = JSON.parse(readFileSync(join(apps, APP, 'fill.json'), 'utf8'))
    assert.equal(raw.page_title, 'Software Engineer')
    assert.deepEqual(raw.fields.map((f) => f.label), ['Full name', 'Email'])
    assert.deepEqual(raw.timeline_event, { event: 'role/scored', ts: '2026-11-06T09:00:00Z' })
    const noUrl = await call(s, 'fill_record', { app_id: APP })
    assert.equal(noUrl.result.isError, true)
    assert.match(noUrl.result.content[0].text, /url is required/)
    const already = await call(s, 'fill_record', { app_id: SENT, url: URL })
    assert.equal(already.result.isError, true)
    assert.match(already.result.content[0].text, /already submitted/)
    assert.equal(existsSync(join(apps, SENT, 'fill.json')), false)
    // The plan the agent fills from, read-only, straight after recording.
    const plan = await call(s, 'refill_plan', { app_id: APP })
    assert.equal(plan.result.isError, false, plan.result.content[0].text)
    assert.equal(body(plan).url, URL)
    assert.deepEqual(body(plan).fields.map((f) => f.label), ['Full name', 'Email'])
    const noPlan = await call(s, 'refill_plan', { app_id: '2026-11-06-nobody-engineer' })
    assert.equal(noPlan.result.isError, true)
    assert.match(noPlan.result.content[0].text, /no fill record/)
  } finally { s.stop() }
})

test('initialize names the person from the manifest, not from the code', async () => {  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root, { fullName: 'Ada Example', campaignId: 't1' })
  const s = start({ HJ_ROOT: root })
  try {
    const r = await init(s)
    assert.match(r.result.instructions, /Campaign tools for Ada Example's job search/)
    assert.doesNotMatch(r.result.instructions, /Sam/)
  } finally { s.stop() }
  const real = start()
  try {
    const r = await init(real)
    assert.match(r.result.instructions, /Campaign tools for /)
  } finally { real.stop() }
})

test('bad input: unknown tool, bad app_id, out of bounds, unknown method, broken JSON', async () => {
  // A temp campaign root: the code checkout's campaign is archived read-only (Plan 035), so write-tool validation runs on
  // an ordinary person folder as it does for the app.
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-bad-'))
  writePerson(root, { revision: 18 })
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    assert.equal((await call(s, 'nope')).error.code, -32602)
    const bad = await call(s, 'pack', { app_id: '../../etc' })
    assert.equal(bad.result.isError, true)
    assert.match(bad.result.content[0].text, /app_id/)
    // Outside the campaign and temp folders on every OS: the filesystem root. 'C:/Windows/hj-test' was a
    // relative path on Linux, so the refusal never ran and a CV pack was written into the repo (2026-11-18).
    const outside = join(parsePath(process.cwd()).root, 'hj-test-outside')
    const far = await call(s, 'pack', { app_id: '2026-11-02-lendable-ai-engineer', out: outside })
    assert.equal(far.result.isError, true)
    assert.match(far.result.content[0].text, /out/)
    assert.equal(existsSync(outside), false, 'nothing was written outside')
    const lintFar = await call(s, 'lint', { files: [join(outside, 'win.ini')] })
    assert.equal(lintFar.result.isError, true)
    assert.equal((await s.send('no/such/method', {})).error.code, -32601)
    const parse = await s.send(null, null, '{broken')
    assert.equal(parse.error.code, -32700)
  } finally { s.stop(); rmSync(root, { recursive: true, force: true }) }
})

test('fill_record takes title as page_title; bank_seen records the fields with how they were answered', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  const m = writePerson(root)
  const APP = '2026-11-14-faculty-ml-engineer'
  const URL = 'https://jobs.ashbyhq.com/faculty/1d3f/application'
  mkdirSync(join(root, 'campaign', 'applications', APP), { recursive: true })
  writeFileSync(join(root, m.paths.answer_bank), JSON.stringify({ revision: 1, entries: [
    { id: 'question/notice-period', wordings: ['What is your current notice period?'], answer_from: 'rule', rule: 'test', autonomy: 'agent_fills', seen_in: [] },
  ] }))
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    // Hax's first call in the 2026-11-14 drill used title and lost the page title.
    const ok = await call(s, 'fill_record', { app_id: APP, url: URL, title: 'Machine Learning Engineer @ Faculty',
      fields: [{ label: 'What is your current notice period?', value: 'Immediately', kind: 'text', bank: 'question/notice-period' }] })
    assert.equal(ok.result.isError, false, ok.result.content[0].text)
    const raw = JSON.parse(readFileSync(join(root, 'campaign', 'applications', APP, 'fill.json'), 'utf8'))
    assert.equal(raw.page_title, 'Machine Learning Engineer @ Faculty')
    const seen = await call(s, 'bank_seen', { app_id: APP })
    assert.equal(seen.result.isError, false, seen.result.content[0].text)
    assert.deepEqual(body(seen).recorded, [{ id: 'question/notice-period', question: 'What is your current notice period?' }])
    const bank = JSON.parse(readFileSync(join(root, m.paths.answer_bank), 'utf8'))
    assert.equal(bank.entries[0].occurrences[0].given_as, 'typed')
  } finally { s.stop() }
})

test('Plan 013.5: profile_list and profile_route on the campaign, and a posting file outside it refused', async () => {
  const s = start()
  try {
    await init(s)
    const l = await call(s, 'profile_list')
    assert.equal(l.result.isError, false, l.result.content[0].text)
    assert.equal(body(l).profiles.length, 10)
    const one = body(await call(s, 'profile_list', { id: 'cleaning' }))
    assert.equal(one.gates.min_hours_per_week, 20)
    const r = await call(s, 'profile_route', { title: 'Cleaning Operative', text: 'Vacuuming and mopping offices.' })
    assert.equal(r.result.isError, false, r.result.content[0].text)
    assert.equal(body(r).pick, 'cleaning')
    const out = await call(s, 'profile_route', { title: 'Cleaner', file: '../../etc/passwd' })
    assert.equal(out.result.isError, true)
    assert.match(out.result.content[0].text, /inside the campaign/)
    const g = body(await call(s, 'profile_gate', { profile: 'cleaning', hours: 40, rate: 12.71, contract: 'permanent' }))
    assert.equal(g.verdict, 'pass', 'owner, 2026-11-28: £12.71 from 35 hours a week')
    const low = body(await call(s, 'profile_gate', { profile: 'cleaning', hours: 30, rate: 12.71, contract: 'permanent' }))
    assert.equal(low.verdict, 'fail')
  } finally { s.stop() }
})

test('Plan 014 S2: agency add, register, due and list over MCP, and a dry run writes nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-'))
  writePerson(root)
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const add = await call(s, 'agency', { action: 'add', agency: 'Blue Arrow', branch: 'Lewisham', phone: '020 8852 7494', desks: ['cleaning', 'facilities'], checked_url: 'https://www.bluearrow.co.uk/our-branches/lewisham/' })
    assert.equal(add.result.isError, false, add.result.content[0].text)
    assert.equal(body(add).id, 'blue-arrow-lewisham')
    const reg = await call(s, 'agency', { action: 'register', id: 'blue-arrow-lewisham', status: 'started', step: 'Step 3 of 6', documents: ['passport'] })
    assert.equal(reg.result.isError, false, reg.result.content[0].text)
    assert.deepEqual(body(reg).registration.documents_asked, ['passport'])
    const due = await call(s, 'agency', { action: 'due' })
    assert.equal(due.result.isError, false, due.result.content[0].text)
    assert.equal(body(due).due.length, 1)
    assert.match(body(due).due[0].script, /Which contracts are you recruiting for now\?/)
    const list = await call(s, 'agency', { action: 'list' })
    assert.equal(body(list).branches.length, 1)
    const dry = await call(s, 'agency', { action: 'call', id: 'blue-arrow-lewisham', said: 'no roles', dry_run: true })
    assert.equal(body(dry).dry_run, true)
    assert.equal(body(await call(s, 'agency', { action: 'show', id: 'blue-arrow-lewisham' })).branch.calls.length, 0)
  } finally { s.stop() }
})

// Plan 017k: Hax's op_run is the same operation as the app's button. An instant op writes and records itself; a task op
// returns its brief and leaves the work log alone.
test('op_run: an instant op writes and is logged with its caller; a task op returns the brief and logs nothing', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-op-'))
  writePerson(root)
  const line = (event, app_id, ts, extra) => JSON.stringify({ ts, event, app_id, campaign_id: 'c1', model_revision: 18, by: 'agent', model: 'm', ...extra })
  writeFileSync(join(root, 'campaign', 'timeline.jsonl'), [
    line('role/scored', '2026-12-05-acme-analyst', '2026-12-05T10:00:00Z', { company: 'Acme', role: 'Analyst', url: 'https://x.test/a', first_seen_at: '2026-12-05', verdict: 'APPLY', score: 70, track: 't_operations' }),
    line('role/scored', '2026-12-01-kroo-analyst', '2026-12-01T10:00:00Z', { company: 'Kroo', role: 'Analyst', url: 'https://x.test/k', first_seen_at: '2026-12-01', verdict: 'APPLY', score: 70, track: 't_operations' }),
  ].join('\n') + '\n')
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    assert.ok(body(await call(s, 'op_list')).ops.some((o) => o.name === 'not_for_me'))
    const task = body(await call(s, 'op_run', { name: 'prepare_interview', app_id: '2026-12-01-kroo-analyst', by: 'agent', model: 'deepseek-flash' }))
    assert.equal(task.wrote, false)
    assert.match(task.prompt, /^Prepare Test for the interview with Kroo/)
    const day = new Date().toISOString().slice(0, 10)
    assert.equal(existsSync(join(root, 'worklog', `${day}.md`)), false)
    const done = body(await call(s, 'op_run', { name: 'not_for_me', app_id: '2026-12-05-acme-analyst', by: 'owner', model: 'deepseek-flash' }))
    assert.equal(done.wrote, true)
    assert.match(readFileSync(join(root, 'worklog', `${day}.md`), 'utf8'), /tool write: op_run[\s\S]*operation not_for_me/)
    const bad = await call(s, 'op_run', { name: 'send_it', app_id: '2026-12-05-acme-analyst', by: 'agent', model: 'm' })
    assert.equal(bad.result.isError, true)
  } finally { s.stop(); rmSync(root, { recursive: true, force: true }) }
})

// Plan 011.5 M0/M1: the new mail_* tools over MCP, served by the fixture stub provider; reads are safe, writes are
// refused before any provider mutation until their switch is on, and a switched-on write records itself.
test('011.5: mail_* MCP tools read the stub inbox, keep writes off by default, and file once switched on', async () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-mcp-mail-'))
  writePerson(root)
  const mailDir = join(root, 'campaign', 'mail')
  mkdirSync(mailDir, { recursive: true })
  writeFileSync(join(mailDir, 'accounts.json'), JSON.stringify([{ label: 'apply', user: 'ada@example.test', provider: 'stub', mailboxes: ['INBOX'] }]))
  const s = start({ HJ_ROOT: root })
  try {
    await init(s)
    const labels = body(await call(s, 'mail_labels'))
    assert.ok(labels.labels.some((l) => l.name === 'INBOX'))
    const found = body(await call(s, 'mail_search', { q: 'Acme' }))
    assert.ok(found.threads.some((t) => t.id === 't-acme-ai-engineer'))
    const thread = body(await call(s, 'mail_thread', { thread_id: 't-acme-ai-engineer' }))
    assert.equal(thread.thread.messages.length, 4)
    const msg = body(await call(s, 'mail_message', { message_id: 'msg-helio-task' }))
    assert.match(msg.message.text, /assessment/i)
    const att = body(await call(s, 'mail_attachment', { message_id: 'msg-helio-task', attachment_id: 'att-helio-1' }))
    assert.ok(existsSync(att.path), 'the attachment is saved locally')
    // All write tools default to Needs approval: refused before any provider call, and no Gmail mutation can happen.
    for (const [name, args] of [
      ['mail_file', { thread_id: 't-acme-ai-engineer', add_labels: ['HaxJobs/Applied'] }],
      ['mail_label_create', { name: 'HaxJobs/New' }],
      ['mail_draft', { to: 'ada@example.test', body: 'A draft' }],
      ['mail_notify', { kind: 'morning' }],
    ]) {
      const r = await call(s, name, args)
      assert.equal(r.result.isError, true, name)
      assert.match(r.result.content[0].text, /Needs approval|off/i, name)
    }
    // Allow mail_file only: it works and logs itself, while drafts and notify stay at Needs approval.
    writeFileSync(join(mailDir, 'tool-permissions.json'), JSON.stringify({ schema: 'hax.mail-tool-permissions/1', tools: { mail_file: 'always' } }))
    const filed = body(await call(s, 'mail_file', { thread_id: 't-acme-ai-engineer', add_labels: ['HaxJobs/Applied'], archive: true }))
    assert.ok(filed.added.includes('Label_1') || filed.added.some((x) => x === 'Label_1' || String(x).includes('HaxJobs')), JSON.stringify(filed))
    assert.ok(filed.removed.includes('INBOX'), JSON.stringify(filed))
    assert.match(readFileSync(join(root, 'worklog', `${new Date().toISOString().slice(0, 10)}.md`), 'utf8'), /tool write: mail_file/)
    const draftOff = await call(s, 'mail_draft', { to: 'ada@example.test', body: 'A draft' })
    assert.equal(draftOff.result.isError, true)
    assert.match(draftOff.result.content[0].text, /Needs approval|off/i)
    const notifyOff = await call(s, 'mail_notify', { kind: 'morning' })
    assert.equal(notifyOff.result.isError, true)
    assert.match(notifyOff.result.content[0].text, /Needs approval|off/i)
  } finally { s.stop(); rmSync(root, { recursive: true, force: true }) }
})
