// Plan 012.6 slice 3: the writes agents used to script by hand (one-off Python and heredocs, 50 to 159 a day,
// 18 to 20 Nov): a site record, a new answer-bank entry, and a work-log entry with its index line. Written before
// the code. Each command checks what it writes with the checker the file already has, and refuses rather than
// writing something that checker would reject.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { siteSet, bankAdd, bankSet, logEntry } from '../lib/write.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-writes-'))
  made.push(root)
  const m = writePerson(root)
  mkdirSync(join(root, 'campaign', 'sites'), { recursive: true })
  mkdirSync(join(root, '.agents', 'skills', 'site-eploy-apply'), { recursive: true })
  // Plan 021: the site registry is shared code now, so a test gives siteSet its own copy and never edits the repo's.
  const registry = join(root, 'registry.json')
  writeFileSync(registry, JSON.stringify({ sites: [
    { platform: 'eploy', kind: 'ats', hosts: ['jobs.example-site-5.test'], access: 'public', bot_sensitivity: 'low', watch: 'feed', apply: 'account_form', skills: ['site-eploy-apply'], evidence: 'Example Co 2026-11-19' },
  ] }, null, 2) + '\n')
  writeFileSync(join(root, 'campaign', 'sites', 'employers.json'), JSON.stringify({ updated: '2026-11-05', employers: [
    { name: 'Exampleco26', kind: 'employer', platform: 'eploy', website: 'https://example-site-5.test', evidence: 'seen 2026-11-19' },
  ] }, null, 2) + '\n')
  writeFileSync(join(root, m.paths.answer_bank), JSON.stringify({ revision: 3, as_of: '2026-11-19', entries: [
    { id: 'question/notice-period', category: 'availability', answer_type: 'short_text', wordings: ['What is your notice period?'], answer_from: 'rule', rule: 'owner: immediately', render: 'Immediately', autonomy: 'agent_fills' },
  ], change_log: [] }, null, 2) + '\n')
  return { root, registry, read: (p) => JSON.parse(readFileSync(join(root, p), 'utf8')), bank: () => JSON.parse(readFileSync(join(root, m.paths.answer_bank), 'utf8')) }
}

test('site set: changes an employer by name, parses JSON values, and appends with +=', () => {
  const c = campaign()
  const r = siteSet(c.root, { registryFile: c.registry,  name: 'exampleco26', sets: ['watched=true', 'careers_url=https://jobs.example-site-5.test/', 'evidence+=2 roles 2026-11-20', 'contacts=["careers@example-site-5.test"]'] })
  assert.equal(r.entry, 'Exampleco26')
  const e = c.read('campaign/sites/employers.json').employers[0]
  assert.equal(e.watched, true)
  assert.equal(e.careers_url, 'https://jobs.example-site-5.test/')
  assert.equal(e.evidence, 'seen 2026-11-19; 2 roles 2026-11-20')
  assert.deepEqual(e.contacts, ['careers@example-site-5.test'])
  assert.deepEqual(r.changed.map((x) => x.key), ['watched', 'careers_url', 'evidence', 'contacts'])
})

test('site set: += after a finished sentence joins with a space, not "; " (DSH proof run, 2026-11-20: "not).; 2026")', () => {
  const c = campaign()
  siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco26', sets: ['evidence=Checked (pass, not agency).', 'evidence+=2026-11-20: VA111 is 20 h/wk.'] })
  assert.equal(c.read('campaign/sites/employers.json').employers[0].evidence, 'Checked (pass, not agency). 2026-11-20: VA111 is 20 h/wk.')
})

test('site set: adds an employer with --add and a platform entry by --platform, hosts appended once', () => {
  const c = campaign()
  siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco16', add: 'employer', sets: ['platform=eploy', 'website=https://exampleco16.example-site-4.test'] })
  assert.equal(c.read('campaign/sites/employers.json').employers[1].name, 'Exampleco16')
  siteSet(c.root, { registryFile: c.registry,  platform: 'eploy', sets: ['hosts+=careers.example-site-2.test', 'hosts+=careers.example-site-2.test'] })
  assert.deepEqual(JSON.parse(readFileSync(c.registry, 'utf8')).sites[0].hosts, ['jobs.example-site-5.test', 'careers.example-site-2.test'])
})

test('site set: refuses an unknown name, a duplicate add, and a change the source check rejects, writing nothing', () => {
  const c = campaign()
  const before = readFileSync(join(c.root, 'campaign', 'sites', 'employers.json'), 'utf8')
  assert.throws(() => siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco8', sets: ['watched=true'] }), /no employer named "Exampleco8".*--add/)
  assert.throws(() => siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco26', add: 'employer', sets: [] }), /already/)
  assert.throws(() => siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco26', sets: ['platform=nosuchsystem'] }), /not in the registry/)
  assert.throws(() => siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco26', sets: ['oops'] }), /key=value/)
  assert.equal(readFileSync(join(c.root, 'campaign', 'sites', 'employers.json'), 'utf8'), before)
})

test('site set --dry-run says what would change and writes nothing', () => {
  const c = campaign()
  const r = siteSet(c.root, { registryFile: c.registry,  name: 'Exampleco26', sets: ['watched=true'], dryRun: true })
  assert.equal(r.dry_run, true)
  assert.equal(c.read('campaign/sites/employers.json').employers[0].watched, undefined)
})

test('bank add: a new entry passes the bank check, raises the revision and logs the change', () => {
  const c = campaign()
  const r = bankAdd(c.root, { id: 'question/drug-test', wordings: ['Are you willing to take a drug test?'], answerFrom: 'rule', rule: 'owner, 2026-11-20: Yes', render: 'Yes', autonomy: 'agent_fills', category: 'other', answerType: 'yes_no', now: new Date('2026-11-20T10:00:00Z') })
  assert.equal(r.revision, 4)
  const b = c.bank()
  assert.equal(b.revision, 4)
  assert.equal(b.as_of, '2026-11-20')
  assert.equal(b.entries.at(-1).id, 'question/drug-test')
  assert.equal(b.entries.at(-1).answer_from, 'rule')
  assert.match(b.change_log.at(-1).summary, /question\/drug-test added/)
})

test('bank add: an existing id gains new wordings only; a shared wording and a bad entry are refused', () => {
  const c = campaign()
  const r = bankAdd(c.root, { id: 'question/notice-period', wordings: ['How much notice do you need to give?'] })
  assert.equal(r.added_wordings, 1)
  assert.deepEqual(c.bank().entries[0].wordings, ['What is your notice period?', 'How much notice do you need to give?'])
  assert.throws(() => bankAdd(c.root, { id: 'question/notice', wordings: ['What is your notice period?'], answerFrom: 'rule', rule: 'x', autonomy: 'agent_fills' }), /share the wording/)
  assert.throws(() => bankAdd(c.root, { id: 'question/x', wordings: ['A?'], answerFrom: 'rule', autonomy: 'agent_fills' }), /needs rule/)
  assert.throws(() => bankAdd(c.root, { id: 'question/y', wordings: ['B?'], answerFrom: 'person/contact.nothing', autonomy: 'agent_fills' }), /answer_from/)
  assert.throws(() => bankAdd(c.root, { id: 'Bad Id', wordings: ['C?'], answerFrom: 'rule', rule: 'r', autonomy: 'agent_fills' }), /question\/<slug>/)
  assert.throws(() => bankAdd(c.root, { id: 'question/notice-period', render: 'Now' }), /exists/)
  assert.equal(c.bank().revision, 4)
})

test('log: appends the entry to the day file, the index line, and a replication line', () => {
  const c = campaign()
  writeFileSync(join(c.root, 'WORKLOG.md'), '# Work log\n')
  mkdirSync(join(c.root, 'lab'))
  writeFileSync(join(c.root, 'lab', 'REPLICATION.md'), '# Replication\n\n## Part E. Session records\n')
  const r = logEntry(c.root, {
    date: '2026-11-20', title: 'Example Co 69155 sent', agent: 'Claude Code, claude-opus-5-5',
    asked: 'the owner, "apply for the 2 new london roles"', done: ['Filled the form', 'Submitted; line 212'],
    files: ['campaign/timeline.jsonl'], check: 'hj timeline check', undo: 'nothing to undo; the timeline is append-only',
    notDone: 'nothing committed', replication: 'Eploy: the CV dialog sits in a same-site iframe.',
  })
  const day = readFileSync(join(c.root, 'worklog', '2026-11-20.md'), 'utf8')
  assert.match(day, /^# Work log, 2026-11-20\n/)
  assert.match(day, /## 2026-11-20, Example Co 69155 sent \(Claude Code, claude-opus-5-5\)\n\nAsked: the owner/)
  assert.match(day, /Done:\n1\. Filled the form\n2\. Submitted; line 212\n/)
  assert.match(day, /Files: campaign\/timeline.jsonl\nCheck: hj timeline check\nUndo: .*\nNot done: nothing committed\n/)
  assert.match(readFileSync(join(c.root, 'WORKLOG.md'), 'utf8'), /\n- 2026-11-20, Claude Code \(claude-opus-5-5\): Example Co 69155 sent\n$/)
  assert.match(readFileSync(join(c.root, 'lab', 'REPLICATION.md'), 'utf8'), /\*\*2026-11-20, Claude Code \(claude-opus-5-5\), Example Co 69155 sent\.\*\* Eploy: the CV dialog/)
  assert.equal(r.files.length, 3)
  logEntry(c.root, { date: '2026-11-20', title: 'Second', agent: 'Hax', asked: 'x', done: ['y'] })
  assert.equal((readFileSync(join(c.root, 'worklog', '2026-11-20.md'), 'utf8').match(/^# Work log/gm) ?? []).length, 1)
})

test('log: refuses a missing title, agent, asked or done, and an em dash, writing nothing', () => {
  const c = campaign()
  const base = { date: '2026-11-20', title: 'T', agent: 'Hax', asked: 'a', done: ['d'] }
  for (const bad of [{ title: '' }, { agent: '' }, { asked: '' }, { done: [] }, { title: 'A — B' }]) {
    assert.throws(() => logEntry(c.root, { ...base, ...bad }))
  }
  assert.equal(existsSync(join(c.root, 'worklog')), false)
})

test('site set: += on a list reports the list as it was before, not after (2026-11-22: skills showed the new value both sides)', () => {
  const c = campaign()
  const r = siteSet(c.root, { registryFile: c.registry,  platform: 'eploy', sets: ['hosts+=careers.alzheimers.org.uk'], dryRun: true })
  assert.deepEqual(r.changed[0].from, ['jobs.example-site-5.test'])
  assert.deepEqual(r.changed[0].to, ['jobs.example-site-5.test', 'careers.alzheimers.org.uk'])
})

test('bank set: changes autonomy and render on the owner\'s word, logs the reason, and refuses without one', () => {
  const c = campaign()
  assert.throws(() => bankSet(c.root, { id: 'question/notice-period', autonomy: 'owner_confirms' }), /--why/)
  const r = bankSet(c.root, { id: 'question/notice-period', autonomy: 'owner_confirms', render: 'Immediately, check first', why: 'owner, 2026-11-22: "check it each time"' })
  const b = c.bank()
  const e = b.entries.find((x) => x.id === 'question/notice-period')
  assert.equal(e.autonomy, 'owner_confirms')
  assert.equal(e.render, 'Immediately, check first')
  assert.equal(b.revision, 4)
  assert.match(b.change_log.at(-1).summary, /autonomy agent_fills -> owner_confirms/)
  assert.match(b.change_log.at(-1).summary, /check it each time/)
  assert.deepEqual(r.changed.sort(), ['autonomy', 'render'])
  assert.throws(() => bankSet(c.root, { id: 'question/notice-period', autonomy: 'whenever', why: 'x' }), /autonomy must be one of/)
  assert.throws(() => bankSet(c.root, { id: 'question/nope', autonomy: 'owner_only', why: 'x' }), /no entry/)
})

test('bank set: removes a wording and moves its occurrences to another entry (the cover-letter split, 2026-11-22)', () => {
  const c = campaign()
  const file = join(c.root, JSON.parse(readFileSync(join(c.root, 'hax.person.json'), 'utf8')).paths.answer_bank)
  const b = c.bank()
  b.entries.push(
    { id: 'question/cv-upload', category: 'documents', answer_type: 'file', wordings: ['Resume / CV', 'Cover letter'], answer_from: 'rule', rule: 'the CV', render: 'Upload', autonomy: 'agent_fills', seen_in: ['a0', 'a1', 'a2'], occurrences: [
      { app_id: 'a1', date: '2026-11-20', site: 'ashby', question: 'Resume / CV', kind: 'file', given: 'cv.pdf', by: 'agent' },
      { app_id: 'a2', date: '2026-11-22', site: 'teamtailor', question: 'Cover letter', kind: 'text', given: 'cover.md', by: 'agent' },
    ] },
    { id: 'question/cover-letter', category: 'documents', answer_type: 'long_text', wordings: ['Cover letter (typed)'], answer_from: 'rule', rule: 'the role\'s cover note', render: 'Paste', autonomy: 'agent_drafts' },
  )
  writeFileSync(file, JSON.stringify(b, null, 2) + '\n')
  bankSet(c.root, { id: 'question/cv-upload', removeWordings: ['Cover letter'], moveTo: 'question/cover-letter', why: 'a typed box is not an upload' })
  const after = c.bank()
  const cv = after.entries.find((x) => x.id === 'question/cv-upload'), cl = after.entries.find((x) => x.id === 'question/cover-letter')
  assert.deepEqual(cv.wordings, ['Resume / CV'])
  assert.deepEqual(cv.occurrences.map((o) => o.app_id), ['a1'])
  assert.deepEqual(cv.seen_in, ['a0', 'a1'], 'a role seen before occurrences were kept stays listed')
  assert.deepEqual(cl.occurrences.map((o) => o.app_id), ['a2'])
  assert.deepEqual(cl.seen_in, ['a2'])
  assert.ok(!cl.wordings.includes('Cover letter'), 'the wording itself is not moved unless asked')
  assert.throws(() => bankSet(c.root, { id: 'question/cv-upload', removeWordings: ['Resume / CV'], why: 'x' }), /last wording/)
  assert.throws(() => bankSet(c.root, { id: 'question/cv-upload', removeWordings: ['Not there'], why: 'x' }), /has no wording/)
})

test('bank set --dry-run writes nothing', () => {
  const c = campaign()
  const before = readFileSync(join(c.root, JSON.parse(readFileSync(join(c.root, 'hax.person.json'), 'utf8')).paths.answer_bank), 'utf8')
  const r = bankSet(c.root, { id: 'question/notice-period', autonomy: 'owner_only', why: 'test', dryRun: true })
  assert.equal(r.dry_run, true)
  assert.equal(readFileSync(join(c.root, JSON.parse(readFileSync(join(c.root, 'hax.person.json'), 'utf8')).paths.answer_bank), 'utf8'), before)
})
