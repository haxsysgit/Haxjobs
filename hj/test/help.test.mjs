// Plan 020 slice 1: `hj --help` (and `help`, `-h`) prints the usage and exits 0; Hax asked for it on its first run and
// got "unknown command" first.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const HJ = join(import.meta.dirname, '..', 'bin', 'hj.mjs')

for (const arg of ['--help', 'help', '-h']) {
  test(`hj ${arg} prints the usage and exits 0`, () => {
    const r = spawnSync(process.execPath, [HJ, arg], { encoding: 'utf8' })
    assert.equal(r.status, 0)
    assert.match(r.stdout, /^usage:/)
    assert.doesNotMatch(r.stderr, /unknown command/)
  })
}
