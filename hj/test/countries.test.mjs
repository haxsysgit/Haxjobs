// Plan 056: one remote place reading for the person's saved country. The owner's United Kingdom gate results stay
// and another person's country uses its own names, not a fixed UK list.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inCountry } from '../lib/countries.mjs'

test('056: a remote place follows the person country', () => {
  for (const place of ['Remote in Birmingham', 'Remote in England', 'Remote (UK)', 'Remote in Glasgow']) {
    assert.equal(inCountry(place, 'United Kingdom'), true, place)
  }
  assert.equal(inCountry('Remote in Berlin', 'United Kingdom'), false)
  assert.equal(inCountry('Remote in Birmingham', 'United States'), false)
  assert.equal(inCountry('Remote (USA)', 'United States'), true)
  assert.equal(inCountry('Remote in New York', 'United States'), true)
  assert.equal(inCountry('Remote in Auckland', 'New Zealand'), true)
  assert.equal(inCountry('Remote in Auckland', 'United Kingdom'), false)
})
