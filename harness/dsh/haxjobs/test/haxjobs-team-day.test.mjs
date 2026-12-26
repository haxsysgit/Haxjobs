// Plan 056: a chat use is counted on the person's day, not the UTC day.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chatUsage } from '../hj-data/team-day.mjs'

test('056: team chat use follows the saved time zone day', () => {
  const events = [{ type: 'assistant/message', time: '2026-06-17T23:30:00Z', data: { usage: { inputTokens: 2, outputTokens: 1 } } }]
  assert.equal(chatUsage(events, '2026-06-18', 'Pacific/Auckland').read, 2)
  assert.equal(chatUsage(events, '2026-06-17', 'Pacific/Auckland').read, 0)
  assert.equal(chatUsage(events, '2026-06-17', 'UTC').read, 2)
})
