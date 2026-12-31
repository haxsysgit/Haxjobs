// Plan 058 slice 4: a model change made inside a host run carries its run id on the history entry and as a run action.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { initPerson } from '../lib/init.mjs'
import { build } from '../model/build.mjs'
import { paths } from '../lib/root.mjs'
import { claimOwnerRun, finishActiveRun, readRun, startOwnerRun } from '../lib/strategyrun.mjs'

const SERVER = join(import.meta.dirname, '..', 'bin', 'hj-mcp.mjs')
const ROLE = '2026-12-31-example-role'

test('058: model history and the run record both carry the run id for a change inside the run', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-model-run-'))
  const previous = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const made = initPerson('Ada Example', { home })
    const meta = { default: { source: 'source/new', status: 'user_reported', usage: 'usable' } }
    const object = (id, values) => ({ id, values, meta, history: [] })
    const objects = {
      'source/new.json': { id: 'source/new', values: { kind: 'owner_said', date: '2026-11-30', where: 'a note', summary: 'a fresh source' }, meta, history: [] },
      'person/identity.json': object('person/identity', { full_name: 'Ada Example', given_name: 'Ada', family_name: 'Example' }),
      'person/contact.json': object('person/contact', { email: 'ada@example.com', city: 'Manchester', country: 'United Kingdom' }),
      'person/right-to-work.json': object('person/right-to-work', { public_wording: 'full right to work in the UK' }),
      'preference/location.json': object('preference/location', { home: 'Manchester', places: ['Manchester'] }),
      'track/one.json': object('track/one', { name: 'Test work' }),
      'experience/acme.json': object('experience/acme', { employer: 'Acme', title: 'Engineer', summary: 'Built the thing.' }),
      'skill/javascript.json': object('skill/javascript', { name: 'JavaScript', kind: 'language', themes: ['llm-applications'] }),
      'view/direction.json': object('view/direction', { topic: 'direction', words: 'I want to build things that are used.', said_on: '2026-12-01' }),
    }
    for (const [rel, obj] of Object.entries(objects)) {
      const file = join(made.dir, 'model', rel)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, JSON.stringify(obj, null, 2))
    }
    const built = build({ root: made.dir })
    assert.deepEqual(built.problems, [])
    writeFileSync(paths(made.dir).model, built.text)

    const started = startOwnerRun(made.dir, { subject: { kind: 'job', id: ROLE, name: 'Example role' }, action: 'check_role', abilities: ['check-fit'], now: new Date() })
    assert.equal(started.ok, true)
    assert.equal(claimOwnerRun(made.dir, started.run.id, { sessionId: 'model-session', now: new Date() }).ok, true)
    const input = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'model_set', arguments: { path: 'person/contact.city', value: 'Leeds', expect: 'Manchester', source: 'The person said Leeds.', source_name: 'Owner', why: 'Moved for a role.', model: 'deepseek-flash' } } }) + '\n'
    const out = spawnSync(process.execPath, [SERVER], { input, encoding: 'utf8', cwd: made.dir, env: { ...process.env, HJ_ROOT: made.dir, HAXJOBS_HOME: home }, timeout: 60_000 })
    const msg = JSON.parse((out.stdout ?? '').trim().split('\n').filter(Boolean).at(-1))
    assert.equal(Boolean(msg.result?.isError), false, msg.result?.content?.[0]?.text ?? out.stderr)

    const contact = JSON.parse(readFileSync(join(made.dir, 'model', 'person', 'contact.json'), 'utf8'))
    assert.equal(contact.values.city, 'Leeds')
    assert.equal(contact.history.at(-1).run, started.run.id)

    assert.equal(finishActiveRun(made.dir, { now: new Date(), sessionId: 'model-session' }).status, 'acted')
    const run = readRun(made.dir, started.run.id)
    assert.equal(run.status, 'acted')
    assert.ok(run.actions.some((a) => a.tool === 'model_set'))
    assert.ok(run.evidence.some((e) => e.kind === 'tool' && e.tool === 'model_set'))
  } finally {
    if (previous === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = previous
    rmSync(home, { recursive: true, force: true })
  }
})
