// Plan 020: promote.mjs moves dev's work to the live checkout; machine-path files get their paths turned back.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { join } from 'node:path'

const { toLive, SUITES, contractTestsChanged, CONTRACT_TESTS } = await import(join(import.meta.dirname, '..', '..', 'bin', 'promote.mjs'))

test('dev paths become live paths, and only whole folder names are matched', () => {
  const dev = '/home/x/HJharness-dev', live = '/home/x/HJharness'
  const text = "name: file:///home/x/HJharness-dev/harness/a.js\ncwd: /home/x/HJharness-dev\n- '/home/x/HJharness-dev'\nother: /home/x/HJharness-dev2/y"
  assert.equal(toLive(text, dev, live), "name: file:///home/x/HJharness/harness/a.js\ncwd: /home/x/HJharness\n- '/home/x/HJharness'\nother: /home/x/HJharness-dev2/y")
})

test('a promotion runs every suite: hj, the app, the Hax bundle and lint', () => {
  const all = SUITES.map(([, a]) => a.join(' ')).join('\n')
  for (const s of ['hj/test', 'harness/dsh/haxjobs/test', 'harness/dsh/hax/test', 'campaign/bin/lint.mjs']) assert.ok(all.includes(s), s)
})

test('plan 022: --check names the contract tests as not run when plugin rows changed', () => {
  assert.equal(contractTestsChanged(['harness/dsh/haxjobs/haxjobs-data/index.js']), true)
  assert.equal(contractTestsChanged(['harness/dsh/hax/hax/persona.md']), true)
  assert.equal(contractTestsChanged(['lab/fixtures/make.mjs']), false)
  assert.equal(contractTestsChanged([]), false)
  assert.deepEqual(CONTRACT_TESTS, ['harness/dsh/haxjobs/contract/*.contract.mjs'])
})
