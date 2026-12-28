// Plan 053b: the host starts Creator Hax for a routed job and wakes Hax when a card is ready. Tests use fake sessions and
// no model. Hax presents; when no Hax chat can be woken the tested card still reaches Needs you.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { writePerson } from '../../../../hj/test/helpers.mjs'
import { openRouter } from '../../../../hj/lib/agentjobs.mjs'
import { readApprovals } from '../../../../hj/lib/approvals.mjs'
import { createCreatorRunner } from '../hj-data/creator-runner.mjs'

const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })

function box() {
  const dir = mkdtempSync(join(tmpdir(), 'hax-creator-runner-'))
  made.push(dir)
  const person = join(dir, 'person'), home = join(dir, 'home')
  mkdirSync(home, { recursive: true })
  writePerson(person)
  return { person, home }
}

const CARD = {
  noticed: 'I keep contacting recruiters before asking you.',
  change: 'I will ask you before I contact a recruiter.',
  reads: ['Your rules'], contacts: 'Nothing outside HaxJobs', checked: 'I checked a role waits for your yes.',
}
const RULE = { says: 'Ask me before contacting a recruiter.', words: 'Ask me before contacting a recruiter', strength: 'must', applies: ['message'] }

function routeJob(place) {
  const router = openRouter({ appHome: place.home })
  const job = router.submit({ actor: 'hax', person: 'test' }, {
    need: 'Ask before contacting a recruiter.', why: 'The person asked.', shape: 'rule',
    evidence: [{ kind: 'preference', ref: 'chat-1', says: 'Ask me first' }],
    reads: ['The person’s rules'], contacts: [], acceptance: ['A message waits for the person’s yes.'],
  })
  return { router, job }
}

test('the runner starts one Creator Hax session for a waiting job and wakes Hax when it is tested', async () => {
  const place = box()
  const { router, job } = routeJob(place)
  let prompt = ''
  let sessions = 0
  const told = []
  const runner = createCreatorRunner({
    root: place.person, appHome: place.home, person: 'test', ensurePreset: async () => 'creator-hax',
    create: async () => {
      sessions += 1
      const agent = { followup: (message) => {
        prompt = message.content[0].text
        router.accept({ actor: 'creator-hax', person: 'test' }, job.id)
        router.startBuilding({ actor: 'creator-hax', person: 'test' }, job.id)
        router.finishTested({ actor: 'creator-hax', person: 'test' }, job.id, { card: CARD, tests: [{ name: 'A message waits', ok: true }], revision: 'r1', rule: RULE })
      }, whenIdle: () => new Promise(() => {}) }
      return { sessionId: 'creator-1', agent }
    },
    tell: async (text) => { told.push(text); return true },
  })
  const first = await runner.kick()
  assert.equal(first.started, 1)
  assert.equal(sessions, 1)
  assert.match(prompt, /creator_jobs/)
  assert.match(prompt, /accept and start/)
  const second = await runner.kick()
  assert.equal(second.woken, 1)
  assert.equal(told.length, 1)
  assert.match(told[0], /creator_present/)
  assert.equal(JSON.parse(JSON.stringify(router.read({ actor: 'hax', person: 'test' }, job.id))).status, 'tested')
  assert.equal(readApprovals(place.person).requests.length, 0, 'Hax still presents the card, not the runner')
  runner.dispose()
})

test('when Hax cannot be woken, the tested card still reaches Needs you', async () => {
  const place = box()
  const { router, job } = routeJob(place)
  const runner = createCreatorRunner({
    root: place.person, appHome: place.home, person: 'test', ensurePreset: async () => 'creator-hax',
    create: async () => {
      const agent = { followup: () => {
        router.accept({ actor: 'creator-hax', person: 'test' }, job.id)
        router.startBuilding({ actor: 'creator-hax', person: 'test' }, job.id)
        router.finishTested({ actor: 'creator-hax', person: 'test' }, job.id, { card: CARD, tests: [{ name: 'A message waits', ok: true }], revision: 'r1', rule: RULE })
      }, whenIdle: () => new Promise(() => {}) }
      return { sessionId: 'creator-2', agent }
    },
    tell: async () => false,
  })
  await runner.kick()
  await runner.kick()
  const waited = router.read({ actor: 'hax', person: 'test' }, job.id)
  assert.equal(waited.status, 'awaiting_yes')
  assert.equal(readApprovals(place.person).pending.length, 1)
  runner.dispose()
})
