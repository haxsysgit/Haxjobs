// Plan 038: bot sensitivity mechanically selects fast, medium or human mode; the page result names the site, mode,
// sign-in metadata and skill, and a medium site is paced at the server layer.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createBrowserServer } from '../lib/server.mjs'
import { fakeBrowser } from './fake-page.mjs'
import { loadRegistry, matchUrl, modeFor } from '../../../hj/lib/sites.mjs'

const server = () => createBrowserServer({ backend: fakeBrowser(), human: null, registry: loadRegistry() })
const text = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')

test('038: new_page names the site, bot sensitivity, mode, sign-in and action skill for a low site', async () => {
  const s = server()
  const out = text(await s.call('new_page', { url: 'https://jobs.ashbyhq.com/exampleco3/abc/application' }))
  assert.match(out, /Site: ashby · bot sensitivity low · mode fast · sign-in none · skill site-ashby-apply/)
})

test('038: a medium site runs the medium (paced) mode and names account sign-in', async () => {
  const s = server()
  const t0 = Date.now()
  const out = text(await s.call('new_page', { url: 'https://www.reed.co.uk/jobs/example' }))
  const ms = Date.now() - t0
  assert.match(out, /Site: reed · bot sensitivity medium · mode medium \(paced\) · sign-in account/)
  assert.ok(ms >= 400, `medium new_page should be paced; took ${ms} ms`)
})

test('038: matchUrl activates mode and sign-in from the registry', () => {
  const eploy = matchUrl('https://careers.example-site-2.test/vacancies/136/cleaning-operative-va136.html')
  assert.equal(eploy.mode, 'fast')
  assert.equal(eploy.sign_in, 'google')
  assert.deepEqual(eploy.skills, ['site-eploy-apply'])
  const reed = matchUrl('https://www.reed.co.uk/jobs/example')
  assert.equal(reed.mode, modeFor('medium'))
  assert.equal(reed.sign_in, 'account')
  assert.equal(matchUrl('https://www.linkedin.com/jobs/view/1')?.mode, 'human')
})
