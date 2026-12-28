// Plan 053b slice 6a: the real host read route for the Workshop.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { openRouter } from '../../../../hj/lib/agentjobs.mjs'
import { runRead, READS } from '../hj-data/index.js'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })
const CODE = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..')

test('the host read answers the open person workshop from real creator jobs', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'hax-workshop-read-'))
  made.push(dir)
  const person = join(dir, 'people', 'ada'), home = join(dir, 'home')
  mkdirSync(join(person, 'campaign'), { recursive: true })
  mkdirSync(home, { recursive: true })
  writePerson(person)
  openRouter({ appHome: home }).submit({ actor: 'hax', person: 'test' }, {
    need: 'Ask before contacting a recruiter.', why: 'The person asked.', shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [],
    acceptance: ['A message waits for the person before it goes out.'],
  })
  assert.ok(READS.workshop, 'workshop is a named read')
  const old = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const out = await runRead('workshop', { root: person, code: CODE })
    assert.equal(out.schema, 'haxjobs.workshop/1')
    assert.equal(out.bench.length, 1)
    assert.equal(out.bench[0].stage, 'Hax has asked the workshop for this')
  } finally {
    if (old === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = old
  }
})
