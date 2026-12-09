// Plan 024 slice 9: the DSH drift check. Pure comparison tests, and one that the recorded versions are this machine's.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { HOOKS, check, formatCheck, readInstalled, readProven } from '../../bin/upstream.mjs'

const same = () => ({
  app: '2.0.24-next',
  dsh: '0.2.2-rc.5',
  packages: Object.fromEntries(HOOKS.map((h) => [h, '0.2.2-rc.5'])),
})

test('024: the same versions are no drift', () => {
  const result = check(same(), same())
  assert.equal(result.changed, false)
  assert.match(formatCheck(result), /DSH drift: ok/)
})

test('024: a hook version difference lists every hook before and after and asks for the contract tests', () => {
  const installed = same()
  installed.packages['dsh-tools'] = '0.2.3'
  const result = check(same(), installed)
  assert.equal(result.changed, true)
  const tools = result.packages.find((p) => p.name === 'dsh-tools')
  assert.deepEqual([tools.before, tools.after, tools.changed], ['0.2.2-rc.5', '0.2.3', true])
  const text = formatCheck(result)
  assert.match(text, /dsh-tools: 0\.2\.2-rc\.5 -> 0\.2\.3/)
  assert.match(text, /contract tests/)
  assert.match(text, /--write/)
})

test('024: a DSH version difference is drift even when every hook is unchanged', () => {
  const installed = same()
  installed.dsh = '0.2.3'
  const result = check(same(), installed)
  assert.equal(result.changed, true)
  assert.equal(result.dsh.changed, true)
  assert.ok(result.packages.every((p) => !p.changed))
  assert.match(formatCheck(result), /dsh: 0\.2\.2-rc\.5 -> 0\.2\.3/)
})

test('024: the recorded versions are the installed ones', () => {
  const result = check(readProven(), readInstalled())
  assert.equal(result.changed, false, formatCheck(result))
})
