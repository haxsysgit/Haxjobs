// Plan 059: the chat job card asks its real view for the words it shows; the stands line must be defined before the
// summary and the card read it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { chatJob } from '../hj-shell/app/v3/chat-job.js'

test('chat job: the stands line is computed before the summary and the returned card', () => {
  const view = {
    ended: null, stateText: 'Worth a look', actions: [{ id: 'aside' }], headerFacts: [], aboutFacts: [],
    checks: {}, fit: null, stageLabel: 'Worth a look', tabLabel: 'Worth a look', story: [], after: [], mail: [], papers: [], flags: [],
  }
  const job = chatJob(view)
  assert.equal(job.stands, 'Worth a look')
  assert.equal(job.summary, 'Worth a look')
  const source = readFileSync(join(import.meta.dirname, '..', 'hj-shell', 'app', 'v3', 'chat-job.js'), 'utf8')
  const at = source.indexOf('const stands =')
  assert.ok(at > 0 && at < source.indexOf('const summary ='), 'stands is defined before summary')
})
