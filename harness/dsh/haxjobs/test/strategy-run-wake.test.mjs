// Plan 058 slice 2: the host wakes Hax for a due step only under the run it claimed, and the active context is cleared
// when that turn ends.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { addStrategy, agreeStrategy } from '../../../../hj/lib/strategy.mjs'
import { runDueChores } from '../../../../hj/lib/wakeworker.mjs'
import { readRuns, finishActiveRun } from '../../../../hj/lib/strategyrun.mjs'
import { activeRun } from '../../../../hj/lib/runcontext.mjs'
import { createTeamMail } from '../hj-data/team-mail.mjs'

const NOW = new Date(Date.now() - 60 * 60_000)
const AFTER = new Date(NOW.getTime() + 1000)

test('058: team mail claims a due step run before waking Hax and clears it at turn end', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'hj-run-wake-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  writePerson(root)
  addStrategy(root, {
    id: 'research-plan', title: 'Research plan', goal: 'Find work', tracks: ['test'],
    why: {
      kind: 'research', says: 'Roles are advertised.', confidence: 'medium',
      sources: [{ title: 'Guide', url: 'https://example.test/guide', date: '2026-12-01', claim: 'Roles are advertised.' }],
    },
    fit: { relies_on: ['Has experience'], missing: [], not_when: [] },
    parts: [{ name: 'Work', steps: [{ id: 'look-up', label: 'Look up employers', actor: 'agent', ability: 'research', starts: { on: 'agreed' } }] }],
    signs: [{ id: 'interviews', label: 'Interviews', rung: 'interview', proof: { by: 'person' } }],
    review: { on: '2027-01-15', change_if: [], stop_if: [] },
  }, { now: NOW, by: 'hax', model: 'test-model' })
  agreeStrategy(root, 'research-plan', { now: AFTER, by: 'person', model: null, words: 'Yes.' })

  const woken = []
  const mail = createTeamMail({
    root,
    file: join(root, 'team-mail.json'),
    now: () => new Date(),
    openChat: async () => undefined,
    startChat: async () => { throw new Error('no agent chat expected') },
    hax: async () => ({ status: 'idle', followup: (message) => woken.push(message), inject: () => {} }),
  })
  await mail.deliver()
  runDueChores(root, { now: AFTER })
  const [run] = readRuns(root, { strategy: 'research-plan', status: 'open' })
  assert.ok(run)
  await mail.deliver()
  assert.equal(woken.length, 1)
  assert.match(woken[0].content[0].text, new RegExp(`Run ${run.id} is open for this step`))
  assert.equal(activeRun(root, { now: new Date() })?.run_id, run.id)

  const ended = finishActiveRun(root, { now: new Date(), reason: 'completed' })
  assert.equal(ended.status, 'incomplete', 'Hax did nothing before the turn ended')
  assert.equal(ended.outcome.kind, 'incomplete')
  assert.equal(activeRun(root, { now: new Date() }), null)
  await mail.deliver()
  assert.equal(woken.length, 1, 'the same due note is not delivered twice')
})
