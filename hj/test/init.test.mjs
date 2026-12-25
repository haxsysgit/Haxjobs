// Plan 021: `hj init` makes one person's folder under the app's home: manifest, model at revision 0,
// documents, bank, rules, campaign, onboarding state and a local history. Every test makes its own home
// in the temp folder; the owner's ~/.haxjobs is never touched.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadPerson } from '../lib/person.mjs'
import { findRoot, modelRevision, paths } from '../lib/root.mjs'
import { loadModel } from '../lib/model.mjs'
import { read as readOnboarding } from '../lib/onboard.mjs'
import { initPerson, personId, fileStem } from '../lib/init.mjs'
import { agentRules, agentRulesSource } from '../lib/instructions.mjs'
import { readSettings } from '../lib/home.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const HJ = join(HERE, '..', 'bin', 'hj.mjs')

/** A throwaway home, removed afterwards. */
function home() {
  return mkdtempSync(join(tmpdir(), 'hj-init-home-'))
}

const run = (cwd, args, env) => {
  try {
    return { ok: true, out: execFileSync(process.execPath, [HJ, ...args], { cwd, env: { ...process.env, HJ_ROOT: '', HAXJOBS_HOME: '', ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) }
  } catch (err) {
    return { ok: false, out: `${err.stdout ?? ''}${err.stderr ?? ''}`, status: err.status }
  }
}

test('personId and fileStem: the first name makes the folder, the full name the file stem', () => {
  assert.equal(personId('Arinze Elenasulu'), 'arinze')
  assert.equal(personId('Chloé Dupont'), 'chloe')
  assert.equal(personId("O'Brien Smith"), 'o-brien')
  assert.equal(personId('   '), 'person')
  assert.equal(fileStem('Arinze Elenasulu'), 'Arinze_Elenasulu')
  assert.equal(fileStem('Chloé Dupont'), 'Chloe_Dupont')
  assert.equal(fileStem("O'Brien Smith"), 'O_Brien_Smith')
})

test('initPerson: a whole person folder, its manifest and its model at revision 0', () => {
  const h = home()
  try {
    const r = initPerson('Ada Example', { home: h })
    assert.equal(r.id, 'ada')
    assert.equal(r.dir, join(h, 'people', 'ada'))
    const p = loadPerson(r.dir)
    assert.deepEqual(p.person, { id: 'ada', full_name: 'Ada Example', file_stem: 'Ada_Example' })
    assert.equal(p.paths.applicant_model, join(r.dir, 'model', 'build.json'))
    assert.equal(modelRevision(r.dir), 0)
    const model = loadModel(r.dir)
    assert.equal(model.revision, 0)
    assert.deepEqual(Object.keys(model.objects), [])
    for (const rel of ['hax.person.json', 'PERSON.md', 'AGENTS.md', 'onboarding.json', 'bank.json', 'rules.md', 'WORKLOG.md', '.gitignore',
      'model/model.json', 'model/build.json', 'model/CHANGES.jsonl', 'campaign/timeline.jsonl', 'campaign/targeting.md',
      'campaign/decisions.md', 'campaign/owner-actions.md', 'campaign/surfaces/policy.json', 'documents/README.md', 'campaign/cv/cv-style.html']) {
      assert.ok(existsSync(join(r.dir, rel)), `${rel} should exist`)
    }
    for (const type of ['person', 'experience', 'education', 'project', 'skill', 'achievement', 'preference', 'gap', 'source']) {
      assert.ok(existsSync(join(r.dir, 'model', type)), `model/${type}/ should exist`)
    }
    // Plan 021: the person's rules file is the code's person-facing rules, because DSH reads the instruction chain
    // from the folder holding .git, which is this folder.
    assert.equal(agentRules(r.dir).current, true)
    assert.equal(readFileSync(join(r.dir, 'AGENTS.md'), 'utf8'), readFileSync(agentRulesSource(), 'utf8'))
    const onboarding = readOnboarding(r.dir)
    assert.equal(onboarding.state, 'material')
    assert.equal(onboarding.questions_asked, 0)
    assert.equal(onboarding.person, 'ada')
    // Secrets are outside the folder, by design: resolved from the home the app runs with.
    const before = process.env.HAXJOBS_HOME
    process.env.HAXJOBS_HOME = h
    try {
      assert.equal(paths(r.dir).secrets, join(h, 'secrets', 'ada'))
    } finally {
      if (before === undefined) delete process.env.HAXJOBS_HOME
      else process.env.HAXJOBS_HOME = before
    }
    assert.ok(!JSON.stringify(p.paths).includes('secrets'))
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('initPerson: the settings name the person, open, readable by the user only', () => {
  const h = home()
  try {
    initPerson('Ada Example', { home: h })
    const s = readSettings(h)
    assert.equal(s.open, 'ada')
    assert.deepEqual(s.people.map((x) => x.id), ['ada'])
    assert.equal(statSync(join(h, 'haxjobs.json')).mode & 0o777, 0o600)
    assert.equal(statSync(h).mode & 0o777, 0o700)
    // The home's secrets folder is outside every person folder, readable by the user only.
    assert.equal(statSync(join(h, 'secrets')).mode & 0o777, 0o700)
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('initPerson: the folder is its own repository, with one first commit and nothing uncommitted', () => {
  const h = home()
  try {
    const r = initPerson('Ada Example', { home: h })
    assert.ok(existsSync(join(r.dir, '.git')))
    const log = execFileSync('git', ['-C', r.dir, 'log', '--oneline'], { encoding: 'utf8' })
    assert.equal(log.trim().split('\n').length, 1)
    assert.match(log, /hj: init Ada Example/)
    assert.equal(execFileSync('git', ['-C', r.dir, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '')
    assert.equal(execFileSync('git', ['-C', r.dir, 'remote'], { encoding: 'utf8' }).trim(), '')
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('P0-9: the generated .gitignore keeps mail, secrets and env files out of commits', () => {
  const h = home()
  try {
    const r = initPerson('Ada Example', { home: h })
    const ignore = readFileSync(join(r.dir, '.gitignore'), 'utf8').split('\n')
    for (const line of ['campaign/mail/', 'campaign/secrets/', 'secrets/', '.env']) assert.ok(ignore.includes(line), line)
    for (const rel of ['campaign/mail/apply/2026-12/m.json', 'campaign/mail/attachments/msg/a.pdf', 'campaign/mail/.secrets.env',
      'campaign/mail/secrets.env', 'campaign/mail/accounts.json', 'campaign/secrets/key.env', 'secrets/id.txt', '.env', '.env.local']) {
      mkdirSync(dirname(join(r.dir, rel)), { recursive: true })
      writeFileSync(join(r.dir, rel), 'x\n')
    }
    assert.equal(execFileSync('git', ['-C', r.dir, 'status', '--porcelain'], { encoding: 'utf8' }).trim(), '', 'mail, secrets and env files stay uncommitted')
    for (const rel of ['campaign/mail/apply/2026-12/m.json', 'campaign/mail/.secrets.env', 'campaign/mail/accounts.json', '.env']) {
      assert.match(execFileSync('git', ['-C', r.dir, 'check-ignore', rel], { encoding: 'utf8' }), new RegExp(rel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), rel)
    }
    writeFileSync(join(r.dir, 'campaign', 'targeting.md'), '# changed\n')
    assert.match(execFileSync('git', ['-C', r.dir, 'status', '--porcelain'], { encoding: 'utf8' }), /campaign\/targeting\.md/, 'ordinary campaign files still show')
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('initPerson: a second person with the same first name is ada-2, and becomes the open one', () => {
  const h = home()
  try {
    initPerson('Ada Example', { home: h })
    const second = initPerson('Ada Lovelace', { home: h })
    assert.equal(second.id, 'ada-2')
    assert.equal(second.dir, join(h, 'people', 'ada-2'))
    const s = readSettings(h)
    assert.deepEqual(s.people.map((x) => x.id), ['ada', 'ada-2'])
    assert.equal(s.open, 'ada-2')
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('initPerson: dry run writes nothing, and a nameless person is refused', () => {
  const h = home()
  try {
    const r = initPerson('Ada Example', { home: h, dryRun: true })
    assert.equal(r.dry_run, true)
    assert.equal(existsSync(r.dir), false)
    assert.equal(existsSync(join(h, 'haxjobs.json')), false)
    assert.throws(() => initPerson('   ', { home: h }), /needs the person's full name/)
    assert.throws(() => initPerson('a'.repeat(121), { home: h }), /longer than 120/)
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test("initPerson: PERSON.md is generated from the new person's own pack", () => {
  const h = home()
  try {
    const r = initPerson('Ada Example', { home: h })
    const text = readFileSync(join(r.dir, 'PERSON.md'), 'utf8')
    assert.match(text, /Generated by `hj instructions --write`/)
    assert.match(text, /Ada Example/)
    assert.match(text, /What this person is going for/)
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('hj init: the command writes the folder, names it open, and exits 0', () => {
  const h = home()
  try {
    const r = run(h, ['init', 'Ada', 'Example'], { HAXJOBS_HOME: h })
    assert.equal(r.ok, true, r.out)
    assert.match(r.out, /Made .*people\/ada/)
    assert.match(r.out, /names ada as the open person/)
    assert.ok(existsSync(join(h, 'people', 'ada', 'hax.person.json')))
    const dry = run(h, ['init', 'Grace Hopper', '--dry-run'], { HAXJOBS_HOME: h })
    assert.equal(dry.ok, true, dry.out)
    assert.match(dry.out, /dry run: would make/)
    assert.equal(existsSync(join(h, 'people', 'grace')), false)
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})

test('findRoot: the open person is found from outside the folder when HAXJOBS_HOME is set', () => {
  const h = home()
  const before = process.env.HAXJOBS_HOME
  try {
    const r = initPerson('Ada Example', { home: h })
    process.env.HAXJOBS_HOME = h
    assert.equal(findRoot(tmpdir()), r.dir)
  } finally {
    if (before === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = before
    rmSync(h, { recursive: true, force: true })
  }
})

test('findRoot: without HAXJOBS_HOME, a folder with no manifest still refuses and says both ways in', () => {
  const before = process.env.HAXJOBS_HOME
  try {
    delete process.env.HAXJOBS_HOME
    const empty = mkdtempSync(join(tmpdir(), 'hj-no-person-'))
    try {
      assert.throws(() => findRoot(empty), /set HJ_ROOT to the folder that holds it, or HAXJOBS_HOME to the app's home folder/)
    } finally {
      rmSync(empty, { recursive: true, force: true })
    }
  } finally {
    if (before !== undefined) process.env.HAXJOBS_HOME = before
  }
})

test('022: an explicit id is used as given, and a taken or badly formed one is refused', () => {
  const h = home()
  try {
    const r = initPerson('Sam Okafor', { home: h, id: 'sam-okafor' })
    assert.equal(r.id, 'sam-okafor')
    assert.equal(r.dir, join(h, 'people', 'sam-okafor'))
    assert.throws(() => initPerson('Sam Okafor', { home: h, id: 'sam-okafor' }), /taken/)
    assert.throws(() => initPerson('Ada Example', { home: h, id: 'Ada Example' }), /lowercase letters/)
  } finally {
    rmSync(h, { recursive: true, force: true })
  }
})
