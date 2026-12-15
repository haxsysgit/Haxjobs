// 9 December: site_fill and the site guidance were built and tested, but the real app and the headless Hax runs never
// loaded them: only the contract tests inserted the two plugins, so a live run had no site_fill. These tests read the
// files the app and the runs actually load, and fail if either plugin is missing or points outside this checkout.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..', '..', '..')
const NEEDED = ['haxjobs-sites', 'haxjobs-context']
const read = (rel) => readFileSync(join(REPO, rel), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

/** The plugin rows a patch file loads by id, with the file each names. */
function plugins(text) {
  const out = {}
  for (const m of text.matchAll(/- id: ([\w-]+)\n\s+name: file:\/\/(\S+)/g)) out[m[1]] = m[2]
  return out
}

function assertLoads(rel) {
  const rows = plugins(read(rel))
  for (const id of NEEDED) {
    assert.ok(rows[id], `${rel} does not load ${id}`)
    assert.ok(rows[id].startsWith(REPO + '/'), `${rel} loads ${id} from ${rows[id]}, not this checkout`)
    assert.ok(existsSync(rows[id]), `${rel} loads ${id} from ${rows[id]}, which does not exist`)
  }
}

test('the app (the HaxJobs bundle) loads site_fill and the site guidance from this checkout', () => {
  assertLoads('harness/dsh/haxjobs/cordis.patch.yml')
})

test('HaxjobsDev loads site_fill and the site guidance from this checkout', () => {
  assertLoads('harness/dsh/haxjobs/dev.patch.yml')
})

test('a headless Hax live run (hax-live.sh) loads site_fill and the site guidance', () => {
  const script = readFileSync(join(REPO, 'lab', 'dsh-test', 'hax-live.sh'), 'utf8')
  const patches = [...script.matchAll(/--patch (\S+)/g)].map((m) => m[1])
  const loaded = Object.assign({}, ...patches.map((p) => plugins(read(p))))
  for (const id of NEEDED) assert.ok(loaded[id], `hax-live.sh passes no patch that loads ${id} (patches: ${patches.join(', ')})`)
})

test('one working copy: no launch entry or patch points at the retired dev worktree', () => {
  for (const rel of ['harness/dsh/haxjobs/cordis.patch.yml', 'harness/dsh/haxjobs/dev.patch.yml', 'lab/dsh-test/overlay-hj.yml', '.claude/launch.json']) {
    assert.ok(!readFileSync(join(REPO, rel), 'utf8').includes('/HJharness-dev/'), `${rel} still names $HAXJOBS_ROOT-dev`)
  }
})
