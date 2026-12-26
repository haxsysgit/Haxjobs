// node --test "model/test/*.test.mjs"
// Plan 010 B5: the owner's objects. They pass every schema check, every claim of revision 28 has a path that
// resolves, and the person's private values stay in the private fields.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadObjects, checkObjects, checkChanges, buildModel, resolve, find } from '../lib/objects.mjs'

const MODEL = join(import.meta.dirname, '..', '..', '..', 'model')
const SCHEMA = join(import.meta.dirname, '..', 'schema')
const themes = JSON.parse(readFileSync(join(SCHEMA, 'themes.json'), 'utf8')).themes.map((t) => t.id)
const header = JSON.parse(readFileSync(join(MODEL, 'model.json'), 'utf8'))
const changes = readFileSync(join(MODEL, 'CHANGES.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
const list = loadObjects(MODEL)
const model = buildModel({ header, list, changes, themes })
const renames = JSON.parse(readFileSync(join(MODEL, 'renames.json'), 'utf8'))

test('the owner\'s objects pass every schema check, and the change log matches the revision', () => {
  assert.deepEqual(checkObjects(list, { themes }), [])
  assert.deepEqual(checkChanges(changes, header.revision), [])
})

test('every claim of revision 28 maps to paths that resolve', () => {
  const claims = Object.values(renames.claims)
  assert.equal(claims.length, 138)
  for (const id of claims) {
    const paths = renames.claims_to_paths[id]
    assert.ok(paths?.length, `${id} has no path`)
    for (const p of paths) assert.ok(resolve(model, p).ok, `${id} -> ${p}: ${resolve(model, p).error}`)
  }
})

test('positioning cites paths that resolve', () => {
  const tracks = JSON.parse(readFileSync(join(MODEL, '..', 'campaign', 'positioning', 'positioning.json'), 'utf8'))
  for (const b of tracks.draft_bullets) for (const p of b.cites) assert.ok(resolve(model, p).ok, p)
  for (const t of tracks.history_tracks) for (const p of t.lead_with) assert.ok(model.objects[p], p)
})

test('the walkthroughs hold: an applied AI posting finds the agent, not the OCR', () => {
  const agents = find(model, { theme: 'llm-applications' }).map((d) => d.path)
  assert.ok(agents.includes('achievement/vigilis-operations-system#embedded-agent'))
  assert.ok(!agents.includes('achievement/vigilis-operations-system#ocr'))
  assert.ok(find(model, { theme: 'document-processing' }).some((d) => d.path.endsWith('#ocr')))
  assert.equal(resolve(model, 'person/equality.ethnic_origin').value, 'Black / African')
  assert.equal(resolve(model, 'person/contact.phone').meta.usage, 'form_only')
  assert.equal(resolve(model, 'project/pharmax').meta.usage, 'history_only')
})
