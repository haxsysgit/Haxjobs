// The public synthetic demo person: a valid person folder that makes the CLI, instructions and model usable without
// any real campaign data.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { instructions, personInstructions } from '../../../hj/lib/instructions.mjs'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')
const DEMO = join(REPO, 'lab', 'fixtures', 'demo')
const CLI = join(REPO, 'hj', 'bin', 'hj.mjs')

test('044: the synthetic demo person is a valid pack for the CLI and instructions', () => {
  assert.equal(instructions(DEMO).current, true, 'PERSON.md is current for the demo person')
  assert.match(personInstructions(DEMO), /Demo Person/)
  const home = mkdtempSync(join(tmpdir(), 'hj-demo-home-'))
  const env = { ...process.env, HAXJOBS_HOME: home }
  try {
    const brief = JSON.parse(execFileSync(process.execPath, [CLI, 'brief', '--json'], { cwd: DEMO, env, encoding: 'utf8' }))
    assert.equal(brief.person.id, 'demo')
    assert.equal(brief.person.full_name, 'Demo Person')
    const usable = JSON.parse(execFileSync(process.execPath, [CLI, 'model', 'build', '--usable'], { cwd: DEMO, env, encoding: 'utf8' }))
    assert.equal(usable.revision, 0)
    assert.deepEqual(usable.items, [])
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
