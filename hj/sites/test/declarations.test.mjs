// Plan 038 S6: boxes split auto / review / person. The approval token that was tested here left with Plan 041: a host
// approval card binds the role, site and labels now (harness/dsh/haxjobs/test/site-declaration.test.mjs).
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { boxes } from '../adapter.mjs'

test('038 S6: boxes separates factual auto boxes, review declarations and person-only bindings', () => {
  const out = boxes([
    { ref: 'r1', kind: 'checkbox', label: 'I confirm I have the right to work in the UK' },
    { ref: 'r2', kind: 'checkbox', label: 'I agree to the privacy policy' },
    { ref: 'r3', kind: 'checkbox', label: 'I confirm the information is true and accurate' },
    { ref: 'r4', kind: 'checkbox', label: 'I consent to a credit check' },
    { ref: 'r5', kind: 'checkbox', label: 'I have a licence for this scheme' },
    { ref: 'r6', kind: 'checkbox', label: 'I agree to receive marketing emails' },
    { ref: 'r7', kind: 'checkbox', label: 'I am at least 18 (minimum age)' },
  ])
  assert.deepEqual(out.auto.sort(), ['r1', 'r7'])
  assert.deepEqual(out.review.sort(), ['r2', 'r3'])
  assert.deepEqual(out.person.sort(), ['I consent to a credit check', 'I have a licence for this scheme'])
  assert.deepEqual(out.tick.sort(), ['r1', 'r2', 'r3', 'r7'], 'tick remains auto + review for the legacy auto path')
})
