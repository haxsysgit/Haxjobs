// Plan 041 P0-4: the app never falls back to the whole app home as the agent workspace.
// Missing or corrupt haxjobs.json, a missing open person, or a person folder without a valid hax.person.json gives an
// empty setup workspace under the home, never HOME itself. Session creation accepts only a valid people/<id> folder or
// that safe setup workspace, and rejects path escapes, symlinked folders and secret paths.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { isPersonWorkspace, isSetupWorkspace, parseProfile, resolveWorkspace, sessionWorkspaceRefusal, workspaceEnv } from '../../bin/serve.mjs'

function home() {
  return mkdtempSync(join(tmpdir(), 'haxjobs-serve-'))
}

function personManifest(id) {
  return {
    schema: 'hax.person/1',
    person: { id, full_name: 'Ada Example', file_stem: 'Ada_Example' },
    campaign: { id: `${id}-1` },
    paths: {
      applicant_model: 'model/build.json',
      model_sources: 'model',
      answer_bank: 'bank.json',
      targeting: 'campaign/targeting.md',
      decisions: 'campaign/decisions.md',
      person_rules: 'rules.md',
      owner_actions: 'campaign/owner-actions.md',
      policy: 'campaign/surfaces/policy.json',
      cv_dir: 'campaign/cv',
      cv_style: 'campaign/cv/cv-style.html',
      applications: 'campaign/applications',
      timeline: 'campaign/timeline.jsonl',
      watch_inbox: 'campaign/watch/inbox',
    },
  }
}

function writePerson(root, id) {
  const dir = join(root, 'people', id)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'hax.person.json'), JSON.stringify(personManifest(id), null, 2))
  return dir
}

function writeSettings(root, settings) {
  writeFileSync(join(root, 'haxjobs.json'), typeof settings === 'string' ? settings : JSON.stringify(settings, null, 2))
}

const settings = (open, people) => ({
  schema: 'haxjobs/1',
  about: 'test',
  people: (people ?? [open]).map((id) => ({ id, full_name: id })),
  open,
})

test('P0-4: a valid open person is the workspace, and the home is never chosen', () => {
  const h = home()
  try {
    const ada = writePerson(h, 'ada')
    writePerson(h, 'grace')
    writeSettings(h, settings('ada', ['ada', 'grace']))
    const r = resolveWorkspace(h)
    assert.equal(r.valid, true)
    assert.equal(r.setup, false)
    assert.equal(r.workspace, ada)
    assert.equal(r.workspace === h, false)
    assert.equal(existsSync(join(h, 'setup')), false, 'no setup folder is made for a valid person')
    assert.equal(sessionWorkspaceRefusal(r.workspace, h), null)
    const { env } = workspaceEnv({ profile: 'Haxjobs', env: { HAXJOBS_HOME: h, HAXJOBS_RUNTIME: join(h, 'runtime') } })
    assert.equal(env.HAXJOBS_HOME, h)
    assert.equal(env.HAXJOBS_WORKSPACE, ada)
    assert.equal(env.HJ_WORKSPACE, ada)
    assert.equal(env.HAXJOBS_WORKSPACE === h, false)
    assert.equal(env.DSH_HOME, join(h, 'runtime', 'dsh-home'))
    const trial = workspaceEnv({ profile: 'Haxjobs', env: { HAXJOBS_HOME: h, HAXJOBS_DSH_HOME: '/tmp/a-trial-home' } }).env
    assert.equal(trial.DSH_HOME, '/tmp/a-trial-home', 'a test or trial keeps the DSH home it named')
  } finally { rmSync(h, { recursive: true, force: true }) }
})

test('P0-4: a missing haxjobs.json uses an empty setup workspace, never the home', () => {
  const h = home()
  try {
    const r = resolveWorkspace(h)
    assert.equal(r.valid, false)
    assert.equal(r.setup, true)
    assert.equal(r.workspace, join(h, 'setup'))
    assert.notEqual(r.workspace, h)
    assert.match(r.reason, /no haxjobs\.json/)
    assert.deepEqual(readdirSync(r.workspace), [])
    // The empty setup workspace may hold a first-run session; the home itself never may.
    assert.equal(isSetupWorkspace(r.workspace, h), true)
    assert.equal(sessionWorkspaceRefusal(r.workspace, h), null)
    assert.match(sessionWorkspaceRefusal(h, h), /people\/<id>/)
    assert.equal(isPersonWorkspace(h, h), false)
    const { env } = workspaceEnv({ profile: 'Haxjobs', env: { HAXJOBS_HOME: h } })
    assert.equal(env.HAXJOBS_WORKSPACE, join(h, 'setup'))
    assert.notEqual(env.HAXJOBS_WORKSPACE, h)
  } finally { rmSync(h, { recursive: true, force: true }) }
})

test('P0-4: a corrupt or foreign haxjobs.json uses the setup workspace and never exposes HOME', () => {
  for (const [name, text] of [
    ['broken JSON', '{broken'],
    ['array', '[]'],
    ['wrong schema', JSON.stringify({ schema: 'other/1', people: [], open: null })],
    ['foreign people', JSON.stringify({ schema: 'haxjobs/1', people: [{ id: 'Ada', full_name: 'Ada' }], open: 'Ada' })],
    ['open not in people', JSON.stringify({ schema: 'haxjobs/1', people: [{ id: 'ada', full_name: 'Ada' }], open: 'mallory' })],
  ]) {
    const h = home()
    try {
      writePerson(h, 'ada')
      writeSettings(h, text)
      const r = resolveWorkspace(h)
      assert.equal(r.valid, false, name)
      assert.equal(r.workspace, join(h, 'setup'), name)
      assert.notEqual(r.workspace, h, name)
      assert.match(r.reason, /haxjobs\.json/, name)
      assert.match(r.reason, /cannot be used/, name)
    } finally { rmSync(h, { recursive: true, force: true }) }
  }
})

test('P0-4: an open person with no hax.person.json uses the setup workspace', () => {
  const h = home()
  try {
    mkdirSync(join(h, 'people', 'ada'), { recursive: true })
    writeSettings(h, settings('ada'))
    const r = resolveWorkspace(h)
    assert.equal(r.valid, false)
    assert.equal(r.workspace, join(h, 'setup'))
    assert.match(r.reason, /hax\.person\.json/)
  } finally { rmSync(h, { recursive: true, force: true }) }
})

test('P0-4: path traversal and symlinked person folders or people folders are rejected', () => {
  const h = home()
  const outside = home()
  try {
    mkdirSync(join(outside, 'escape'), { recursive: true })
    writeFileSync(join(outside, 'escape', 'hax.person.json'), JSON.stringify(personManifest('escape')))
    // A hand-edited haxjobs.json naming a path as the id is invalid settings and must not leave the home.
    writeSettings(h, { schema: 'haxjobs/1', people: [{ id: '../escape', full_name: 'x' }], open: '../escape' })
    const traversal = resolveWorkspace(h)
    assert.equal(traversal.valid, false)
    assert.equal(traversal.workspace, join(h, 'setup'))
    assert.notEqual(traversal.workspace, join(outside, 'escape'))
    assert.match(traversal.reason, /cannot be used/)
    // A symlinked people/<id> pointing outside the home is not a valid person workspace either.
    mkdirSync(join(h, 'people'), { recursive: true })
    symlinkSync(join(outside, 'escape'), join(h, 'people', 'evil'))
    writeSettings(h, settings('evil'))
    const linked = resolveWorkspace(h)
    assert.equal(linked.valid, false)
    assert.equal(linked.workspace, join(h, 'setup'))
    assert.match(linked.reason, /hax\.person\.json|valid people/)
    // A whole people/ folder that is a symlink outside the home is rejected too.
    const h2 = home()
    try {
      writePerson(outside, 'ada')
      symlinkSync(join(outside, 'people'), join(h2, 'people'))
      writeSettings(h2, settings('ada'))
      const linkedPeople = resolveWorkspace(h2)
      assert.equal(linkedPeople.valid, false)
      assert.equal(linkedPeople.workspace, join(h2, 'setup'))
      assert.match(linkedPeople.reason, /valid people/)
    } finally { rmSync(h2, { recursive: true, force: true }) }
  } finally {
    rmSync(h, { recursive: true, force: true })
    rmSync(outside, { recursive: true, force: true })
  }
})

test('P0-4: a setup path that is a symlink or a file is refused rather than used as the workspace', () => {
  for (const make of [
    (h, outside) => symlinkSync(outside, join(h, 'setup')),
    (h) => writeFileSync(join(h, 'setup'), 'not a directory'),
  ]) {
    const h = home()
    const outside = home()
    try {
      make(h, outside)
      assert.throws(() => resolveWorkspace(h), /setup workspace/)
    } finally {
      rmSync(h, { recursive: true, force: true })
      rmSync(outside, { recursive: true, force: true })
    }
  }
})

test('P0-4: a setup workspace holding a secret path or a symlink is refused', () => {
  const outside = home()
  try {
    for (const [name, seed] of [
      ['secret dir', (setup) => mkdirSync(join(setup, 'secrets'))],
      ['env file', (setup) => writeFileSync(join(setup, '.env'), 'X=1')],
      ['secrets env file', (setup) => writeFileSync(join(setup, '.secrets.env'), 'X=1')],
      ['symlink', (setup) => symlinkSync(outside, join(setup, 'link'))],
    ]) {
      const h = home()
      try {
        mkdirSync(join(h, 'setup'), { recursive: true })
        seed(join(h, 'setup'))
        assert.throws(() => resolveWorkspace(h), /setup workspace/, name)
      } finally { rmSync(h, { recursive: true, force: true }) }
    }
  } finally { rmSync(outside, { recursive: true, force: true }) }
})

test('P0-4: the profile comes only from --profile, and only a plain profile name is accepted', () => {
  assert.equal(parseProfile(['--no-open', '--profile', 'HaxjobsDev', '--port', '3182']), 'HaxjobsDev')
  assert.equal(parseProfile(['--profile']), null)
  assert.equal(parseProfile([]), null)
})

test('P0-4: only an exact people/<id> folder or the setup workspace is allowed for a session', () => {
  const h = home()
  try {
    const ada = writePerson(h, 'ada')
    writeSettings(h, settings('ada'))
    assert.equal(isPersonWorkspace(ada, h), true)
    assert.equal(isPersonWorkspace(h, h), false)
    assert.equal(isPersonWorkspace(join(h, 'people'), h), false)
    assert.equal(isPersonWorkspace(join(ada, 'nested'), h), false)
    assert.equal(isPersonWorkspace(join(h, 'setup'), h), false)
    assert.equal(isPersonWorkspace(join(h, 'people', 'missing'), h), false)
    assert.equal(sessionWorkspaceRefusal(ada, h), null)
    assert.match(sessionWorkspaceRefusal(h, h), /people\/<id>/)
    // A setup folder is the first-run workspace: with a valid open person, it is refused.
    mkdirSync(join(h, 'setup'), { recursive: true })
    assert.match(sessionWorkspaceRefusal(join(h, 'setup'), h), /people\/<id>/)
    rmSync(join(h, 'setup'), { recursive: true, force: true })
    // A corrupt manifest is not a valid person workspace; a missing setup folder is not a setup workspace.
    const bad = join(h, 'people', 'bad')
    mkdirSync(bad, { recursive: true })
    writeFileSync(join(bad, 'hax.person.json'), '{broken')
    assert.equal(isPersonWorkspace(bad, h), false)
    assert.match(sessionWorkspaceRefusal(bad, h), /people\/<id>/)
    assert.equal(isSetupWorkspace(join(h, 'setup'), h), false)
  } finally { rmSync(h, { recursive: true, force: true }) }
})
