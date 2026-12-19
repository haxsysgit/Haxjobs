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
const read = (rel) => readFileSync(join(REPO, rel), 'utf8').split('\n').filter((l) => !/^\s*#/.test(l)).join('\n')

/** The plugin rows a patch file loads by id and the name each gives. */
function plugins(text) {
  const out = {}
  for (const m of text.matchAll(/- id: ([\w-]+)\n\s+name: '?([^'\n]+)'?/g)) out[m[1]] = m[2]
  return out
}

/** Resolve a row name to the local source it loads: @local package subpath or a path beside the patch file. */
function sourceOf(patchRel, name) {
  const local = [
    [/^@local\/dsh-haxjobs\/([\w-]+)$/, (id) => join(REPO, 'harness', 'dsh', 'haxjobs', id, 'index.js')],
    [/^@local\/dsh-hax\/([\w-]+)$/, (id) => join(REPO, 'harness', 'dsh', 'hax', id, 'index.js')],
  ]
  for (const [re, fn] of local) {
    const m = name.match(re)
    if (m) return fn(m[1])
  }
  if (name.startsWith('.')) return resolve(dirname(join(REPO, patchRel)), name)
  return null
}

function assertLoads(rel) {
  const rows = plugins(read(rel))
  for (const id of NEEDED) {
    assert.ok(rows[id], `${rel} does not load ${id}`)
    const file = sourceOf(rel, rows[id])
    assert.ok(file, `${rel} names ${id} as ${rows[id]}, which is not a local source`)
    assert.ok(existsSync(file), `${rel} loads ${id} from ${file}, which does not exist`)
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
  const loaded = {}
  for (const p of patches) {
    if (!existsSync(join(REPO, p))) continue
    for (const [id, name] of Object.entries(plugins(read(p)))) {
      if (!loaded[id]) loaded[id] = { patch: p, name }
    }
  }
  for (const id of NEEDED) {
    assert.ok(loaded[id], `hax-live.sh passes no patch that loads ${id} (patches: ${patches.join(', ')})`)
    const file = sourceOf(loaded[id].patch, loaded[id].name)
    assert.ok(file && existsSync(file), `hax-live.sh loads ${id} from ${loaded[id].name}, which does not exist`)
  }
})

test('one working copy: no patch points at a fixed checkout or a retired dev worktree', () => {
  for (const rel of ['harness/dsh/haxjobs/cordis.patch.yml', 'harness/dsh/haxjobs/dev.patch.yml', 'lab/dsh-test/overlay-hj.yml', 'lab/dsh-test/overlay-sites.yml']) {
    const text = readFileSync(join(REPO, rel), 'utf8')
    assert.doesNotMatch(text, /\/home\/|\/opt\/haxjobs|\/opt\/hax-tools|\/HJharness-dev\//, rel)
  }
})
