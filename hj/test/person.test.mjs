// Plan 007 slice 3: the person manifest, hax.person.json. Written before the code.
// hj never names the applicant: every path it needs comes from this file, and a made-up second
// person (hj/test/fixtures/person-ada) proves the tools do not fall back to Arinze's names.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { MANIFEST, PATH_KEYS, SCHEMA, loadPerson } from '../lib/person.mjs'
import { findRoot } from '../lib/root.mjs'

const valid = () => ({
  schema: 'hax.person/1',
  person: { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' },
  campaign: { id: 'c9' },
  paths: {
    applicant_model: 'Test_Person_Applicant_Model.json',
    model_sources: 'model',
    answer_bank: 'Test_Person_Answer_Bank.json',
    targeting: 'campaign/targeting.md',
    decisions: 'campaign/surfaces/DECISIONS.md',
    person_rules: 'campaign/person-rules.md',
    owner_actions: 'campaign/owner-actions.md',
    policy: 'campaign/surfaces/policy.json',
    cv_dir: 'campaign/cv',
    cv_style: 'campaign/cv/cv-style.html',
    applications: 'campaign/applications',
    timeline: 'campaign/timeline.jsonl',
    watch_inbox: 'campaign/watch/inbox',
  },
})

/** A throwaway folder holding a manifest built from `valid()` with the given edits. */
function campaign(edit = (m) => m) {
  const root = mkdtempSync(join(tmpdir(), 'hj-person-'))
  writeFileSync(join(root, MANIFEST), JSON.stringify(edit(valid()), null, 2))
  return root
}

const throws = (root, pattern) => assert.throws(() => loadPerson(root), (err) => {
  assert.match(err.message, pattern)
  return true
})

test('loadPerson: the schema and the constant names the tools rely on', () => {
  assert.equal(SCHEMA, 'hax.person/1')
  assert.equal(MANIFEST, 'hax.person.json')
  assert.deepEqual(PATH_KEYS, ['applicant_model', 'model_sources', 'answer_bank', 'targeting', 'decisions', 'person_rules', 'owner_actions', 'policy', 'cv_dir', 'cv_style', 'applications', 'timeline', 'watch_inbox'])
})

test('loadPerson: the person and campaign blocks are read as given', () => {
  const root = campaign()
  const p = loadPerson(root)
  assert.equal(p.root, resolve(root))
  assert.deepEqual(p.person, { id: 'test', full_name: 'Test Person', file_stem: 'Test_Person' })
  assert.deepEqual(p.campaign, { id: 'c9' })
  rmSync(root, { recursive: true, force: true })
})

test('loadPerson: every path is resolved against the folder holding the manifest', () => {
  const root = campaign()
  const p = loadPerson(root)
  for (const key of PATH_KEYS) {
    const value = p.paths[key].split(sep).join('/')
    assert.equal(value, `${resolve(root).split(sep).join('/')}/${valid().paths[key]}`, key)
  }
  rmSync(root, { recursive: true, force: true })
})

test('loadPerson: a missing or unreadable manifest is named', () => {
  const empty = mkdtempSync(join(tmpdir(), 'hj-person-'))
  throws(empty, /no hax\.person\.json/)
  rmSync(empty, { recursive: true, force: true })
  const broken = mkdtempSync(join(tmpdir(), 'hj-person-'))
  writeFileSync(join(broken, MANIFEST), '{ not json')
  throws(broken, /not valid JSON/)
  rmSync(broken, { recursive: true, force: true })
})

test('loadPerson: the schema must be hax.person/1', () => {
  for (const schema of [undefined, 'hax.person/2', 1, '']) {
    const root = campaign((m) => ({ ...m, schema }))
    throws(root, /schema/)
    rmSync(root, { recursive: true, force: true })
  }
})

test('loadPerson: every paths key must be present and a non-empty string, and the error names it', () => {
  for (const key of PATH_KEYS) {
    const missing = campaign((m) => { delete m.paths[key]; return m })
    throws(missing, new RegExp(`paths\\.${key}\\b`))
    rmSync(missing, { recursive: true, force: true })
    const blank = campaign((m) => ({ ...m, paths: { ...m.paths, [key]: '   ' } }))
    throws(blank, new RegExp(`paths\\.${key}\\b.*non-empty string`))
    rmSync(blank, { recursive: true, force: true })
    const notText = campaign((m) => ({ ...m, paths: { ...m.paths, [key]: 7 } }))
    throws(notText, new RegExp(`paths\\.${key}\\b.*non-empty string`))
    rmSync(notText, { recursive: true, force: true })
  }
})

test('loadPerson: the name, the file stem and the campaign id are required and named', () => {
  for (const [dot, pattern] of [
    ['person.full_name', /person\.full_name/],
    ['person.file_stem', /person\.file_stem/],
    ['campaign.id', /campaign\.id/],
  ]) {
    const root = campaign((m) => {
      const [outer, inner] = dot.split('.')
      delete m[outer][inner]
      return m
    })
    throws(root, pattern)
    rmSync(root, { recursive: true, force: true })
  }
})

test('loadPerson: a path that leaves the folder is refused, and the key is named', () => {
  for (const bad of ['../timeline.jsonl', '../../etc/passwd', 'campaign/../../outside.jsonl']) {
    const root = campaign((m) => ({ ...m, paths: { ...m.paths, timeline: bad } }))
    throws(root, /paths\.timeline .*leaves the folder/)
    rmSync(root, { recursive: true, force: true })
  }
})

test('loadPerson: an absolute path is refused even when it points inside the folder', () => {
  const root = campaign()
  const inner = join(root, 'campaign', 'timeline.jsonl')
  writeFileSync(join(root, MANIFEST), JSON.stringify({ ...valid(), paths: { ...valid().paths, timeline: inner } }))
  throws(root, /paths\.timeline .*(relative|leaves the folder)/)
  rmSync(root, { recursive: true, force: true })
})

test('loadPerson: a path that only looks odd but stays inside is allowed', () => {
  const root = campaign((m) => ({ ...m, paths: { ...m.paths, timeline: 'campaign/../campaign/timeline.jsonl' } }))
  assert.equal(loadPerson(root).paths.timeline, join(root, 'campaign', 'timeline.jsonl'))
  rmSync(root, { recursive: true, force: true })
})

test('findRoot: walks up to the nearest folder holding the manifest', () => {
  const root = campaign()
  const deep = join(root, 'campaign', 'applications', '2027-01-05-example-engineer')
  mkdirSync(deep, { recursive: true })
  assert.equal(findRoot(deep), resolve(root))
  assert.equal(findRoot(root), resolve(root))
  rmSync(root, { recursive: true, force: true })
})

test('findRoot: HJ_ROOT wins over the walk', () => {
  const here = mkdtempSync(join(tmpdir(), 'hj-person-'))
  const other = campaign()
  const saved = process.env.HJ_ROOT
  try {
    process.env.HJ_ROOT = other
    assert.equal(findRoot(here), resolve(other))
  } finally {
    if (saved === undefined) delete process.env.HJ_ROOT
    else process.env.HJ_ROOT = saved
    rmSync(here, { recursive: true, force: true })
    rmSync(other, { recursive: true, force: true })
  }
})

test('findRoot: with no manifest anywhere the error says so', () => {
  const lonely = mkdtempSync(join(tmpdir(), 'hj-person-'))
  const saved = process.env.HJ_ROOT
  try {
    delete process.env.HJ_ROOT
    assert.throws(() => findRoot(lonely), /no hax\.person\.json was found/)
  } finally {
    if (saved !== undefined) process.env.HJ_ROOT = saved
    rmSync(lonely, { recursive: true, force: true })
  }
})

test('the engine names no person and no person file (Plan 021): a second person needs no code change', () => {
  const dirs = [join(import.meta.dirname, '..', 'lib'), join(import.meta.dirname, '..', 'bin'), join(import.meta.dirname, '..', 'model')]
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const path = join(dir, e.name)
    return e.isDirectory() ? walk(path) : /\.(mjs|json|md)$/.test(e.name) ? [path] : []
  })
  for (const file of dirs.flatMap(walk)) {
    if (file.includes(join('model', 'test'))) continue
    const text = readFileSync(file, 'utf8')
    assert.ok(!/Arinze|Elenasulu/.test(text), `${relative(join(import.meta.dirname, '..', '..'), file)} names the owner; a second person must need no code change`)
  }
})
