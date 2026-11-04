// Plan 005.5 slice 5: hj tidy. Written before the code. Lists first; removes only with yes;
// only folders hj made, directly in the temp folder, and not ones still in use.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, utimesSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { leftovers, tidy } from '../lib/tidy.mjs'

const NOW = new Date('2026-11-04T12:00:00Z')
const OLD = new Date('2026-11-04T08:00:00Z')

function base() {
  const b = mkdtempSync(join(tmpdir(), 'tidy-base-'))
  const dir = (name, when = OLD) => { const p = join(b, name); mkdirSync(p); writeFileSync(join(p, 'f.txt'), 'x'); utimesSync(p, when, when); return p }
  dir('hj-try-aaaa'); dir('hj-dry-pack-bbbb'); dir('hj-chrome-cccc')
  dir('hj-try-fresh', new Date('2026-11-04T11:50:00Z'))
  dir('someone-else-dddd')
  writeFileSync(join(b, 'hj-try-file'), 'not a folder')
  return b
}

test('leftovers: only old folders hj made, directly in the base folder', () => {
  const b = base()
  const names = leftovers(b, { now: NOW }).map((x) => x.name).sort()
  assert.deepEqual(names, ['hj-chrome-cccc', 'hj-dry-pack-bbbb', 'hj-try-aaaa'])
  assert.ok(leftovers(b, { now: NOW, all: true }).some((x) => x.name === 'hj-try-fresh'))
  rmSync(b, { recursive: true, force: true })
})

test('tidy: lists without yes; removes only the listed folders with yes', () => {
  const b = base()
  const dry = tidy(b, { now: NOW })
  assert.equal(dry.removed.length, 0)
  assert.equal(dry.found.length, 3)
  assert.ok(existsSync(join(b, 'hj-try-aaaa')))
  const done = tidy(b, { now: NOW, yes: true })
  assert.equal(done.removed.length, 3)
  assert.equal(existsSync(join(b, 'hj-try-aaaa')), false)
  for (const keep of ['hj-try-fresh', 'someone-else-dddd', 'hj-try-file']) assert.ok(existsSync(join(b, keep)), keep)
  rmSync(b, { recursive: true, force: true })
})

test('tidy: a stale try marker is listed and removed; a live one is left', () => {
  const b = base()
  const root = mkdtempSync(join(tmpdir(), 'tidy-root-'))
  mkdirSync(join(root, 'logs'))
  writeFileSync(join(root, 'logs', '.try-active'), JSON.stringify({ id: 'try-old', started: '2026-11-04T06:00:00Z' }))
  const r = tidy(b, { now: NOW, root, yes: true })
  assert.equal(r.marker, 'removed')
  assert.equal(existsSync(join(root, 'logs', '.try-active')), false)
  writeFileSync(join(root, 'logs', '.try-active'), JSON.stringify({ id: 'try-live', started: '2026-11-04T11:30:00Z' }))
  assert.equal(tidy(b, { now: NOW, root, yes: true }).marker, 'live')
  assert.ok(existsSync(join(root, 'logs', '.try-active')))
  rmSync(b, { recursive: true, force: true }); rmSync(root, { recursive: true, force: true })
})
