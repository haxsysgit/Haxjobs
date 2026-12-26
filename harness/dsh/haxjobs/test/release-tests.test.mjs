// The public checkout has fewer test folders than the full workspace; cutting a version must skip absent ones.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { testGroups } from '../../bin/release.mjs'

test('a checkout with only some test folders and files still lists the tests it has', () => {
  const dir = mkdtempSync(join(tmpdir(), 'haxjobs-release-tests-'))
  try {
    mkdirSync(join(dir, 'hj/test'), { recursive: true })
    writeFileSync(join(dir, 'hj/test/one.test.mjs'), '')
    const groups = testGroups(dir, [['hj/test', 'missing/test'], ['harness/dsh/hj-policy/test', 'campaign/test/feeds.test.mjs'], ['harness/dsh/hax/test']])
    assert.deepEqual(groups, [['hj/test/one.test.mjs']])
    assert.deepEqual(testGroups(dir, [['not-here/test']]), [])
  } finally { rmSync(dir, { recursive: true, force: true }) }
})
