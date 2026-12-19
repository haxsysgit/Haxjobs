// Plan 021: the app's home folder, haxjobs.json, and the person the app has open. Written before the code
// was tried on a real folder: every test builds its own home in the temp folder, so the owner's ~/.haxjobs
// is never read or written.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  ABOUT, SCHEMA, SETTINGS, ensureHome, homeDir, isHome, isUnderHome, openPerson, personDir, readSettings, secretsDir, settingsPath, writeSettings,
} from '../lib/home.mjs'

/** A throwaway home, with HAXJOBS_HOME pointed at it for the length of the test. */
function withHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'hj-home-'))
  const before = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    return fn(home)
  } finally {
    if (before === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = before
    rmSync(home, { recursive: true, force: true })
  }
}

const settings = (people = [], open = null) => ({ schema: SCHEMA, about: ABOUT, people, open })

test('homeDir: HAXJOBS_HOME decides, and ~/.haxjobs is the default', () => {
  const before = process.env.HAXJOBS_HOME
  try {
    process.env.HAXJOBS_HOME = '/tmp/somewhere-else'
    assert.equal(homeDir(), '/tmp/somewhere-else')
    process.env.HAXJOBS_HOME = ''
    assert.match(homeDir(), /\.haxjobs$/)
    delete process.env.HAXJOBS_HOME
    assert.match(homeDir(), /\.haxjobs$/)
  } finally {
    if (before === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = before
  }
})

test('isHome and isUnderHome: a person folder is under the home, never the home itself', () => {
  assert.equal(isHome('/tmp/h', '/tmp/h'), true)
  assert.equal(isUnderHome('/tmp/h', '/tmp/h'), false)
  assert.equal(isUnderHome('/tmp/h/people/ada', '/tmp/h'), true)
  assert.equal(isUnderHome('/tmp/h2/people/ada', '/tmp/h'), false)
  assert.equal(isUnderHome('/tmp/h-other', '/tmp/h'), false)
})

test('ensureHome: makes the folder and a settings file no one else can read', () => {
  withHome((home) => {
    ensureHome(home)
    const file = settingsPath(home)
    assert.ok(existsSync(file))
    assert.equal(statSync(home).mode & 0o777, 0o700)
    assert.equal(statSync(file).mode & 0o777, 0o600)
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), settings())
    assert.equal(readSettings(home).people.length, 0)
  })
})

test('readSettings: nothing set up yet is null; a broken file names itself', () => {
  withHome((home) => {
    assert.equal(readSettings(home), null)
    writeFileSync(join(home, SETTINGS), '{ not json')
    assert.throws(() => readSettings(home), /is not valid JSON/)
    writeFileSync(join(home, SETTINGS), JSON.stringify({ schema: 'other/1', people: [] }))
    assert.throws(() => readSettings(home), /schema must be "haxjobs\/1"/)
    writeFileSync(join(home, SETTINGS), JSON.stringify({ schema: SCHEMA, people: [{ id: 'Ada', full_name: 'Ada' }] }))
    assert.throws(() => readSettings(home), /not a folder name/)
    writeFileSync(join(home, SETTINGS), JSON.stringify(settings([{ id: 'ada', full_name: 'Ada' }], 'ada-2')))
    assert.throws(() => readSettings(home), /no person has that id/)
  })
})

test('writeSettings and openPerson: one open person, found by id', () => {
  withHome((home) => {
    assert.equal(openPerson(home), null)
    writeSettings(settings([{ id: 'ada', full_name: 'Ada Example', created: '2026-12-08' }], 'ada'), home)
    const open = openPerson(home)
    assert.equal(open.id, 'ada')
    assert.equal(open.full_name, 'Ada Example')
    assert.equal(open.dir, personDir('ada', home))
    assert.equal(secretsDir('ada', home), join(home, 'secrets', 'ada'))
  })
})

test('openPerson: closing the app (no open person) is not an error', () => {
  withHome((home) => {
    ensureHome(home)
    const s = readSettings(home)
    s.people.push({ id: 'ada', full_name: 'Ada Example', created: '2026-12-08' })
    writeSettings(s, home)
    assert.equal(openPerson(home), null)
  })
})

test('settings: an id that is not a folder name, a repeated id and a bad open are refused', () => {
  withHome((home) => {
    mkdirSync(home, { recursive: true })
    assert.throws(() => writeSettings(settings([{ id: 'Ada Lovelace', full_name: 'Ada' }]), home), /not a folder name/)
    assert.throws(() => writeSettings(settings([{ id: 'ada', full_name: 'Ada' }, { id: 'ada', full_name: 'Ada 2' }]), home), /two people with the id ada/)
    assert.throws(() => writeSettings(settings([{ id: 'ada', full_name: 'Ada' }], 'rinze'), home), /no person has that id/)
    assert.throws(() => writeSettings(settings([{ id: 'ada', full_name: '' }]), home), /no full name/)
  })
})
