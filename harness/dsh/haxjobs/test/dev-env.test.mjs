// Plan 055: the synthetic development seed, the visible mark, the reset and the test services at the edges.
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { assertDevHome, devStatus, resetDev, startDevServices } from '../../../../hj/lib/dev-env.mjs'
import { listMadeTools } from '../../../../hj/lib/made-tools.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

test('reset makes a made-up development app with two people, a made tool, a stub mailbox and a visible mark; live is refused', async () => {
  const home = mkdtempSync(join(tmpdir(), 'hax-dev-env-')); made.push(home)
  assert.throws(() => assertDevHome(join(homedir(), '.haxjobs')), /live search folder/)
  const out = resetDev({ home, test: true })
  assert.equal(out.open, 'dev-example')
  assert.equal(out.people.includes('sam-new'), true)
  assert.equal(out.mark, 'Development, made-up data')
  assert.equal(existsSync(join(home, 'people', 'dev-example', 'hax.person.json')), true)
  assert.equal(existsSync(join(home, 'people', 'sam-new', 'hax.person.json')), true)
  assert.equal(existsSync(join(home, 'people', 'dev-example', 'campaign', 'mail', 'accounts.json')), true)
  assert.deepEqual(existsSync(join(home, 'secrets')) ? readdirSync(join(home, 'secrets')) : [], [], 'a fresh synthetic home holds no secret files')
  const tools = listMadeTools(join(home, 'people', 'dev-example'))
  assert.deepEqual(tools.map((t) => [t.id, t.state]), [['echo-note', 'in_use']])
  const status = devStatus({ home, test: true })
  assert.equal(status.synthetic, true)
  assert.equal(status.mark, 'Development, made-up data')
  assert.match(readFileSync(new URL('../dev.patch.yml', import.meta.url), 'utf8'), /label: Development, made-up data/)
})

test('the local test service serves the made-up job feed, form shell, mailbox view, send sink and submit sink', async () => {
  const home = mkdtempSync(join(tmpdir(), 'hax-dev-services-')); made.push(home)
  resetDev({ home, test: true })
  const svc = await startDevServices({ home, port: 0 })
  try {
    const health = await fetch(`${svc.url}/health`).then((r) => r.json())
    assert.equal(health.synthetic, true)
    const jobs = await fetch(`${svc.url}/jobs`).then((r) => r.json())
    assert.equal(jobs.jobs.length > 0, true)
    assert.equal(jobs.jobs.every((j) => j.fake === true), true)
    const form = await fetch(`${svc.url}/apply/example-support-analyst`).then((r) => r.text())
    assert.match(form, /Send test application/)
    assert.match(form, /records only/)
    const sent = await fetch(`${svc.url}/send`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ to: 'recruiter@example.test', subject: 'A made-up note' }) }).then((r) => r.json())
    assert.equal(sent.recorded, true)
    assert.equal(sent.delivered, false)
    assert.equal((await fetch(`${svc.url}/sent`).then((r) => r.json())).sends.length, 1)
    const submitted = await fetch(`${svc.url}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ job: 'example-support-analyst', name: 'Dev Example', answer: 'A made-up answer.' }) }).then((r) => r.json())
    assert.equal(submitted.recorded, true)
    assert.equal(submitted.submitted, false)
    assert.equal((await fetch(`${svc.url}/submissions`).then((r) => r.json())).submissions.length, 1)
    assert.equal((await fetch(`${svc.url}/mail`).then((r) => r.json())).synthetic, true)
  } finally { await svc.close() }
})
