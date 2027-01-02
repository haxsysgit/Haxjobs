// Plan 053b slice 4: Hax can see what it is made of. A part with no row in the what-Hax-may-change table is an error.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { selfParts, heldIn, SCHEMA } from '../hj-guard/self.mjs'
import { STILL_ALLOWED } from '../hj-guard/index.js'

const HERE = fileURLToPath(new URL('.', import.meta.url))
const ROOT = join(HERE, '..', '..', '..', '..')
const surfaces = JSON.parse(readFileSync(join(ROOT, 'harness', 'dsh', 'surfaces.json'), 'utf8'))
const authority = JSON.parse(readFileSync(join(ROOT, 'harness', 'dsh', 'creator-authority.json'), 'utf8'))

test('every part says which file or package holds it and which row of the table it falls under', () => {
  assert.equal(authority.schema, SCHEMA)
  assert.equal(authority.rows.length, 5)
  const view = selfParts({ surfaces, authority, states: { 'hj-guard': 'working' } })
  assert.equal(view.parts.length, surfaces.rows.length)
  for (const part of view.parts) {
    assert.ok(part.file, `${part.id} has no file`)
    assert.ok(part.file_kind === 'file' || part.file_kind === 'package', `${part.id} has no file kind`)
    assert.ok(part.authority, `${part.id} has no row in the table`)
    assert.ok(part.authority_title && part.who_decides, `${part.id} has no row words`)
    assert.ok(part.name, `${part.id} has no label`)
  }
  const guard = view.parts.find((part) => part.id === 'hj-guard')
  assert.equal(guard.authority, 'never')
  assert.equal(guard.file, 'harness/dsh/haxjobs/hj-guard/index.js')
  assert.equal(guard.file_kind, 'file')
  assert.equal(guard.state, 'working')
  assert.equal(view.parts.find((part) => part.id === 'hj-data').authority, 'candidate')
  assert.equal(view.parts.find((part) => part.id === 'hax-activity').authority, 'never')
  assert.equal(view.parts.find((part) => part.id === 'tools').file_kind, 'package')
  assert.match(view.note, /cordis_inspect/)
})

test('a part of Hax with no row in the table is an error', () => {
  const broken = structuredClone(authority)
  delete broken.parts['hj-guard']
  assert.throws(() => selfParts({ surfaces, authority: broken }), /no row in the table for part hj-guard/)
  const stranger = { rows: [{ id: 'mystery', name: 'harness/dsh/mystery.js', kind: 'core', label: 'A new part' }] }
  assert.throws(() => selfParts({ surfaces: stranger, authority }), /no row in the table for part mystery/)
})

test('a broken row, a part with no file and an extra mapping are errors', () => {
  const badRow = structuredClone(authority)
  badRow.parts['hj-guard'] = 'not-a-row'
  assert.throws(() => selfParts({ surfaces, authority: badRow }), /part hj-guard names row not-a-row, which is not in the table/)
  const noFile = { rows: [{ ...surfaces.rows[0], name: '' }] }
  const one = { ...authority, parts: { [surfaces.rows[0].id]: 'never' } }
  assert.throws(() => selfParts({ surfaces: noFile, authority: one }), /does not say which file holds it/)
  const extra = { ...authority, parts: { ...authority.parts, ghost: 'never' } }
  assert.throws(() => selfParts({ surfaces, authority: extra }), /not in the list of parts: ghost/)
  assert.deepEqual(heldIn('@deepseek-ai/dsh-tools'), { file: '@deepseek-ai/dsh-tools', file_kind: 'package' })
  assert.equal(heldIn(''), null)
})

test('the tool stays available while Hax is limited, and the guard registers it', () => {
  assert.ok(STILL_ALLOWED.has('haxjobs_self'))
  assert.ok(STILL_ALLOWED.has('ask'), 'Plan 059 3C: a limited Hax can still ask the person through the HaxJobs card')
  assert.ok(!STILL_ALLOWED.has('ask_user_question'), 'the retired DSH ask tool is not allowed back')
  assert.match(readFileSync(join(HERE, '..', 'hj-guard', 'index.js'), 'utf8'), /name: 'haxjobs_self'/)
})
