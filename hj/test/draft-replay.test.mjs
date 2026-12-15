// Plan 015 slice 18: the draft replay is read-only. Written before the code.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { replayDraft } from '../lib/draft/replay.mjs'

const APP = '2026-12-11-replay-role'
const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

test('slice 18: the replay finds the timing and a CV line not in a base, and writes nothing', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-draft-replay-'))
  made.push(root)
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'cv'), { recursive: true })
  writeFileSync(join(root, 'campaign', 'cv', 'office.md'), '# Test Person\n\nBuilt the pharmacy system.\n')
  const dir = join(root, 'campaign', 'applications', APP)
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'answers.md'), '## Why us?\n\nI built it from August to November.\n')
  writeFileSync(join(dir, 'cv.md'), '# Test Person\n\nBuilt the pharmacy system.\nA line from nowhere.\n')
  const before = readdirSync(dir, { recursive: true }).sort()
  const r = replayDraft(root)
  assert.ok(r.hits.some((h) => /timing/.test(h.rule)))
  assert.ok(r.cv.some((h) => /A line from nowhere/.test(h.line)))
  assert.deepEqual(readdirSync(dir, { recursive: true }).sort(), before)
})
