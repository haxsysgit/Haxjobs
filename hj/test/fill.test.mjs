// Plan 008 slice 2: a fill record. `hj fill record` writes one fill.json into a role's
// application folder, so a restart costs one step instead of a rebuild. Written before the
// code: the schema, the writer, and the refusals that stop a wrong role or a sent one.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { recordFill, readFill, fillPath, FILL_SCHEMA } from '../lib/fill.mjs'
import { writePerson } from './helpers.mjs'

const NOW = new Date('2026-11-08T22:40:00Z')
const APP = '2026-11-06-makers-software-engineer'
const SENT = '2026-11-02-elevenlabs-fullstack-backend'
const MISSING = '2026-11-08-nowhere-engineer'
const URL = 'https://jobs.ashbyhq.com/makers/1234/application'

function campaign() {
  const root = mkdtempSync(join(tmpdir(), 'hj-fill-'))
  writePerson(root, { revision: 22 })
  const apps = join(root, 'campaign', 'applications')
  mkdirSync(join(apps, APP), { recursive: true })
  mkdirSync(join(apps, SENT), { recursive: true })
  return root
}

const line = (e) => JSON.stringify(e) + '\n'
const scored = (app) => ({
  ts: '2026-11-06T09:00:00Z', event: 'role/scored', app_id: app, campaign_id: 'c1', model_revision: 22,
  by: 'agent', model: 'deepseek-flash', company: 'Makers', role: 'Software Engineer',
  url: 'https://jobs.ashbyhq.com/makers/1234', first_seen_at: '2026-11-06', verdict: 'APPLY', score: 70,
})
const sent = (app) => ({
  ts: '2026-11-07T10:00:00Z', event: 'application/submitted', app_id: app, campaign_id: 'c1',
  model_revision: 22, by: 'owner', model: 'owner', submitted_at: '2026-11-07', treatment: 'T1',
  source: 'ashby', first_seen_at: '2026-11-02',
})
const timeline = (root, ...events) => appendFileSync(join(root, 'campaign', 'timeline.jsonl'), events.map(line).join(''))

test('fill record: writes one record into the role folder, in the order the fields were filled', () => {
  const root = campaign()
  try {
    timeline(root, scored(APP))
    const r = recordFill(root, {
      appId: APP, url: URL, pageTitle: 'Software Engineer at Makers', site: 'ashby',
      skill: 'site-ashby-apply', skillVersion: '1',
      fields: ['Full name=Sam Okafor', 'Email=owner@example.test'], now: NOW,
    })
    assert.equal(r.file, `campaign/applications/${APP}/fill.json`)
    const raw = JSON.parse(readFileSync(join(root, r.file), 'utf8'))
    assert.equal(raw.schema, FILL_SCHEMA)
    assert.equal(raw.app_id, APP)
    assert.equal(raw.url, URL)
    assert.equal(raw.page_title, 'Software Engineer at Makers')
    assert.equal(raw.site, 'ashby')
    assert.equal(raw.skill, 'site-ashby-apply')
    assert.equal(raw.skill_version, '1')
    assert.equal(raw.filled_at, '2026-11-08T22:40:00Z')
    assert.deepEqual(raw.timeline_event, { event: 'role/scored', ts: '2026-11-06T09:00:00Z' })
    assert.deepEqual(raw.fields, [
      { label: 'Full name', value: 'Sam Okafor' },
      { label: 'Email', value: 'owner@example.test' },
    ])
    assert.equal(readFileSync(join(root, r.file), 'utf8').endsWith('\n'), true)
    assert.deepEqual(readFill(root, APP), raw)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: refuses without an app_id, and without the role id shape', () => {
  const root = campaign()
  try {
    assert.throws(() => recordFill(root, { url: URL }), /app_id is required/)
    assert.throws(() => recordFill(root, { appId: '   ', url: URL }), /app_id is required/)
    assert.throws(() => recordFill(root, { appId: 'makers', url: URL }), /YYYY-MM-DD-company-role/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: refuses without a URL, and without an http or https address', () => {
  const root = campaign()
  try {
    assert.throws(() => recordFill(root, { appId: APP }), /url is required/)
    assert.throws(() => recordFill(root, { appId: APP, url: '  ' }), /url is required/)
    assert.throws(() => recordFill(root, { appId: APP, url: 'jobs.ashbyhq.com/makers/1234' }), /http/)
    assert.equal(existsSync(fillPath(root, APP)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: refuses a role that was already submitted, and writes nothing', () => {
  const root = campaign()
  try {
    timeline(root, scored(SENT), sent(SENT))
    assert.throws(() => recordFill(root, { appId: SENT, url: URL }), /already submitted/)
    assert.equal(existsSync(fillPath(root, SENT)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: refuses an app_id with no role folder, because the record lives with its role', () => {
  const root = campaign()
  try {
    timeline(root, scored(MISSING))
    assert.throws(() => recordFill(root, { appId: MISSING, url: URL }), /no folder/)
    assert.equal(readFill(root, MISSING), null)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: a dry run returns the record and writes nothing', () => {
  const root = campaign()
  try {
    const r = recordFill(root, { appId: APP, url: URL, fields: ['Full name=Someone'], now: NOW, dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(r.record.url, URL)
    assert.equal(existsSync(fillPath(root, APP)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('fill record: fields need a label, a repeated label is refused, and claim tags never reach the file', () => {
  const root = campaign()
  try {
    assert.throws(() => recordFill(root, { appId: APP, url: URL, fields: ['=no label'] }), /needs a label/)
    assert.throws(() => recordFill(root, { appId: APP, url: URL, fields: ['Name=a', 'Name=b'] }), /share the label/)
    assert.throws(() => recordFill(root, { appId: APP, url: URL, fields: ['no equals sign'] }), /label=value/)
    const r = recordFill(root, {
      appId: APP, url: URL, now: NOW,
      fields: [{ label: 'Why this role', value: 'I build <!-- claims: p01 -->systems' }, 'Salary='],
    })
    assert.deepEqual(r.record.fields, [
      { label: 'Why this role', value: 'I build systems' },
      { label: 'Salary', value: '' },
    ])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('cli: hj fill record writes the file, and a dry run leaves the role folder alone', () => {
  const root = campaign()
  const hj = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
  const run = (args) => execFileSync(process.execPath, [hj, ...args], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' })
  try {
    const dry = run(['fill', 'record', APP, '--url', URL, '--field', 'Full name=A', '--dry-run'])
    assert.match(dry, /dry run/)
    assert.equal(existsSync(fillPath(root, APP)), false)
    const done = run(['fill', 'record', APP, '--url', URL, '--title', 'Software Engineer', '--site', 'ashby', '--field', 'Full name=A'])
    assert.match(done, /fill\.json/)
    const raw = JSON.parse(readFileSync(fillPath(root, APP), 'utf8'))
    assert.equal(raw.url, URL)
    assert.equal(raw.page_title, 'Software Engineer')
    assert.equal(raw.fields.length, 1)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('cli: a refusal exits 1 with one plain sentence, and writes nothing', () => {
  const root = campaign()
  const hj = join(import.meta.dirname, '..', 'bin', 'hj.mjs')
  try {
    let err
    try { execFileSync(process.execPath, [hj, 'fill', 'record', APP], { cwd: root, env: { ...process.env, HJ_ROOT: '' }, encoding: 'utf8' }) } catch (e) { err = e }
    assert.equal(err?.status, 1)
    assert.match(err.stderr, /url is required/)
    assert.equal(existsSync(fillPath(root, APP)), false)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
