// 9 December: site_fill and the site guidance were built and tested, but the real app and the headless Hax runs never
// loaded them: only the contract tests inserted the two plugins, so a live run had no site_fill. These tests read the
// files the app and the runs actually load, and fail if either plugin is missing or points outside this checkout.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const HERE = dirname(fileURLToPath(import.meta.url))
const REPO = join(HERE, '..', '..', '..', '..')
const NEEDED = ['hj-sites', 'hj-context']
const APP_NEEDED = ['hj-sites', 'hj-context', 'hj-artifacts']
const read = (rel) => readFileSync(join(REPO, rel), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

/** The plugin rows of ours a patch file loads by id, with the file each names, read from beside the patch as DSH does. */
function plugins(rel) {
  const out = {}
  for (const m of read(rel).matchAll(/- id: ([\w-]+)\n\s+name: '?(\.\.?\/[^'\n]+)/g)) out[m[1]] = resolve(REPO, dirname(rel), m[2])
  return out
}

function assertLoads(rel, needed = NEEDED) {
  const rows = plugins(rel)
  for (const id of needed) {
    assert.ok(rows[id], `${rel} does not load ${id}`)
    assert.ok(existsSync(rows[id]), `${rel} loads ${id} from ${rows[id]}, which does not exist`)
  }
}

test('the app (the HaxJobs bundle) loads site_fill, the site guidance and artifacts from this checkout', () => {
  assertLoads('harness/dsh/haxjobs/cordis.patch.yml', APP_NEEDED)
})

test('a headless Hax live run (hax-live.sh) loads site_fill and the site guidance', () => {
  const script = readFileSync(join(REPO, 'lab', 'dsh-test', 'hax-live.sh'), 'utf8')
  const patches = [...script.matchAll(/--patch (\S+)/g)].map((m) => m[1])
  const loaded = Object.assign({}, ...patches.map((p) => plugins(p)))
  for (const id of NEEDED) assert.ok(loaded[id], `hax-live.sh passes no patch that loads ${id} (patches: ${patches.join(', ')})`)
})
