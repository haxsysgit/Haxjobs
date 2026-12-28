// Plan 053b: a real browser behaviour suite for the Workshop. It starts a copy app with made-up jobs and a scripted
// Hax stand-in for the Ask Hax route, then drives the rendered page at desktop, light, and mobile sizes.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync, openSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { copyCode, makeCreatorCopy, startCopy, CODE } from '../../bin/creator-copy.mjs'
import { makeLive } from './creator-fixture.mjs'
import { openRouter } from '../../../../hj/lib/agentjobs.mjs'
import { creatorPresent } from '../../../../hj/lib/creator-mode.mjs'
import { addRecipe } from '../../../../hj/lib/watchrecipes.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

const CARD = { noticed: 'You keep checking the example board.', change: 'Watch the example board for roles.', reads: ['Your rules'], contacts: 'Nobody', checked: 'Checked on a made-up board.' }
const SOURCE = { id: 'example-board', title: 'Example board', purpose: 'Reads a made-up board.', sources: [{ type: 'page', id: 'example', location: 'https://example.com/jobs' }], searches: [], filters: {}, limits: { max_results: 5, search_budget: 2 }, stop_rules: {}, evidence: [{ why: 'Made-up example.', url: 'https://example.com/jobs', date: '2026-12-28' }] }
const RULE = { says: 'Ask me before contacting a recruiter.', words: 'Ask me first.', strength: 'must', applies: ['message'] }

function seed(copy) {
  const home = copy.home, person = 'ada'
  const router = openRouter({ appHome: home, verifyGrant: (g) => g?.id === 'grant-ui' })
  const h = { actor: 'hax', person }, c = { actor: 'creator-hax', person }
  const active = router.submit(h, { need: 'Watch the example board for roles.', why: 'The person asked.', shape: 'source', evidence: [{ kind: 'preference', ref: 'chat-1' }], reads: ['campaign/person-rules.md'], contacts: [], acceptance: ['A made-up board reads.'] })
  router.accept(c, active.id); router.startBuilding(c, active.id)
  router.finishTested(c, active.id, { card: CARD, tests: [{ name: 'A made-up board reads', ok: true, says: 'It reads the sample roles.' }], revision: 'r1', recipe: SOURCE })
  router.awaitYes({ actor: 'host', person }, active.id); router.activate({ actor: 'host', person }, active.id, { grant: { id: 'grant-ui' } })
  addRecipe(join(home, 'people', person), SOURCE, { by: 'hax', model: 'haxjobs-creator', summary: 'Added for the browser test.' })
  const bench = router.submit(h, { need: 'Ask me before I contact any recruiter.', why: 'You have asked twice.', shape: 'rule', evidence: [{ kind: 'preference', ref: 'chat-2' }], reads: ['campaign/person-rules.md'], contacts: [], acceptance: ['A message waits for the person before it goes out.'] })
  router.accept(c, bench.id)
  const waiting = router.submit(h, { need: 'Never show me roles under my pay floor.', why: 'You keep correcting the recommendations.', shape: 'rule', evidence: [{ kind: 'preference', ref: 'chat-3' }], reads: ['campaign/person-rules.md'], contacts: [], acceptance: ['A role under the floor is left out.'] })
  router.accept(c, waiting.id); router.startBuilding(c, waiting.id)
  router.finishTested(c, waiting.id, { card: { noticed: 'You keep seeing roles under your floor.', change: 'Leave out roles under your pay floor.', reads: ['Your rules'], contacts: 'Nobody', checked: 'Checked on a made-up role.' }, tests: [{ name: 'A low-pay role is left out', ok: true }], revision: 'r1', rule: { ...RULE, says: 'Leave out roles under my pay floor.', words: 'Never show me roles under my pay floor.', applies: ['find'] } })
  creatorPresent(join(home, 'people', person), person, { id: waiting.id, appHome: home })
  return { router, bench, active, waiting }
}

async function waitForLink(log, child) {
  for (let i = 0; i < 150; i++) {
    await new Promise((r) => setTimeout(r, 500))
    const text = existsSync(log) ? readFileSync(log, 'utf8') : ''
    const link = (text.match(/dsh web: (http:\/\/[^\s]+)/) ?? [])[1]
    if (link) return link
    if (child.exitCode !== null) throw new Error(`copy app exited before ready:\n${text}`)
  }
  throw new Error('copy app did not print a sign-in link')
}

test('Workshop browser behaviour: live stage, Needs you, ask Hax stand-in, check again, themes and keyboard', async (t) => {
  const localBrowsers = join(CODE, 'lab/playwright/browsers')
  if (existsSync(localBrowsers)) process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers
  let chromium
  try { ({ chromium } = await import(pathToFileURL(join(CODE, 'lab/playwright/node_modules/playwright/index.mjs')).href)) } catch { return t.skip('local Playwright is not installed') }
  let browser
  try { browser = await chromium.launch({ headless: true }) } catch { return t.skip('Chromium is not available for the browser suite') }
  const root = mkdtempSync(join(tmpdir(), 'hax-workshop-browser-'))
  made.push(root)
  let child = null
  try {
    mkdirSync(join(root, 'runtime', 'app'), { recursive: true })
    copyCode({ from: CODE, to: join(root, 'runtime', 'app', '1') })
    const live = makeLive(root, { code: 'real', version: 1 })
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome, port: 3391 })
    const seeded = seed(copy)
    const log = join(root, 'app.log'), fd = openSync(log, 'a')
    const started = startCopy({ copyDir: copy.dir, env: { PATH: process.env.PATH ?? '/usr/bin:/bin' }, runtime: live.runtime, detached: true, stdio: ['ignore', fd, fd] })
    child = started.child
    const link = await waitForLink(log, child)
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
    const page = await context.newPage()
    const consoleErrors = []
    const badResponses = []
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text()) })
    page.on('response', (r) => { if (r.status() >= 400) badResponses.push(r.url()) })
    await page.goto(link)
    await page.getByRole('navigation', { name: 'Places' }).waitFor({ timeout: 15000 })
    await page.getByText(/Good (morning|afternoon|evening)/).waitFor({ timeout: 15000 })
    const gate = page.locator('.hjs-gate')
    try { await gate.waitFor({ state: 'visible', timeout: 5000 }); await page.keyboard.press('Escape'); await gate.waitFor({ state: 'hidden', timeout: 5000 }) } catch { /* no auto-open gate */ }
    await page.getByRole('button', { name: 'Workshop' }).click()
    await page.getByRole('heading', { name: 'What Hax is making for you' }).waitFor({ timeout: 15000 })
    const rail = await page.getByRole('navigation', { name: 'Places' }).getByRole('button').allTextContents()
    assert.deepEqual(rail, ['For you', 'Hax', 'Workshop', 'Team', 'Jobs', 'Network'])
    await page.getByText('Watch the example board for roles.').waitFor()
    await page.getByText('The workshop has picked it up').waitFor()
    const shots = join(CODE, 'lab/playwright/output')
    mkdirSync(shots, { recursive: true })
    await page.screenshot({ path: join(shots, 'workshop-browser-1440-dark.png'), fullPage: false })

    // A stage changes while the page is open: the live read and poll must update the slip.
    seeded.router.startBuilding({ actor: 'creator-hax', person: 'ada' }, seeded.bench.id)
    await page.getByText('Being made').waitFor({ timeout: 12000 })

    // The waiting slip opens Needs you by keyboard, with the real host approval card.
    const needsButton = page.getByRole('button', { name: 'Open Needs you' })
    await needsButton.focus()
    assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), 'Open Needs you')
    await page.keyboard.press('Enter')
    await page.getByText('Add this rule for you?').waitFor({ timeout: 10000 })
    await page.keyboard.press('Escape')
    await page.getByRole('heading', { name: 'What Hax is making for you' }).waitFor()

    // Ask Hax: the scripted stand-in receives the exact form request.
    let asked = null
    await page.route('**/haxjobs/workshop', async (route) => {
      const request = route.request()
      if (request.method() === 'POST') {
        const body = request.postDataJSON()
        if (body?.action === 'ask') {
          asked = body
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, action: 'ask', sent: true }) })
        }
      }
      return route.continue()
    })
    const askInput = page.getByLabel('What do you need Hax to look at?')
    await askInput.focus()
    await page.keyboard.type('Ask me before contacting a recruiter.')
    await page.keyboard.press('Enter')
    await page.getByText('Hax has it.').waitFor({ timeout: 10000 })
    assert.equal(asked?.action, 'ask')
    assert.equal(asked?.text, 'Ask me before contacting a recruiter.')
    await page.unroute('**/haxjobs/workshop')

    // Check it again goes through the real copy app route and returns the real check.
    await page.getByRole('button', { name: 'Check it again' }).click()
    await page.getByText('Checked again on a made-up example. Nothing in your search changed.').waitFor({ timeout: 15000 })

    // 1280 and light theme.
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.screenshot({ path: join(shots, 'workshop-browser-1280-dark.png'), fullPage: false })
    await page.getByRole('button', { name: 'Appearance and theme' }).click()
    await page.getByRole('radio', { name: /Editorial/i }).click()
    await page.keyboard.press('Escape')
    await page.getByRole('heading', { name: 'What Hax is making for you' }).waitFor({ timeout: 15000 })
    assert.equal(await page.locator('.hj3').first().getAttribute('data-theme'), 'light')
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(shots, 'workshop-browser-1280-light.png'), fullPage: false })

    // Mobile: the page is still readable and does not overflow sideways.
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('heading', { name: 'What Hax is making for you' }).waitFor()
    await page.waitForTimeout(600)
    await page.screenshot({ path: join(shots, 'workshop-browser-390-dark.png'), fullPage: false })
    const overflow = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    assert.ok(overflow.width <= overflow.inner + 1, `mobile page overflows sideways: ${overflow.width} > ${overflow.inner}`)
    assert.ok(await page.getByRole('button', { name: 'Open Needs you' }).isVisible())
    // Plan 053b slice 7: change, repair and turn off on the rendered in-use slip.
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.waitForTimeout(400)
    const askedMore = []
    await page.route('**/haxjobs/workshop', async (route) => {
      const request = route.request()
      if (request.method() === 'POST') {
        const body = request.postDataJSON()
        if (body?.action === 'change' || body?.action === 'repair') {
          askedMore.push(body)
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, action: body.action, sent: true }) })
        }
      }
      return route.continue()
    })
    await page.getByRole('button', { name: 'Ask Hax to change this' }).click()
    await page.getByLabel('What should Hax change?').fill('Ask me before contacting a recruiter.')
    await page.getByRole('button', { name: 'Send to Hax' }).click()
    await page.getByText('Hax has it. The card stays on Needs you.', { exact: true }).waitFor({ timeout: 10000 })
    await page.getByRole('button', { name: 'Ask Hax to repair it' }).click()
    await page.getByText('Hax has it. The card stays on Needs you.', { exact: true }).waitFor({ timeout: 10000 })
    assert.equal(askedMore.length, 2)
    assert.equal(askedMore[0].action, 'change')
    assert.equal(askedMore[0].jobId, seeded.active.id)
    assert.equal(askedMore[0].text, 'Ask me before contacting a recruiter.')
    assert.equal(askedMore[1].action, 'repair')
    assert.equal(askedMore[1].jobId, seeded.active.id)
    await page.unroute('**/haxjobs/workshop')
    await page.screenshot({ path: join(shots, 'workshop-browser-controls-1280.png'), fullPage: false })
    await page.getByRole('button', { name: 'Turn off' }).click()
    await page.getByRole('button', { name: 'Yes, turn it off' }).click()
    await page.getByText('Turned off', { exact: true }).waitFor({ timeout: 15000 })
    assert.equal(await page.getByRole('button', { name: 'Check it again' }).count(), 0)
    // Only the fixture's documents/profiles reads fail; the Workshop itself must be clear.
    assert.deepEqual(badResponses.filter((url) => !/\/haxjobs\/read\?q=(documents|profiles)/.test(url)), [])
    assert.deepEqual(consoleErrors, [])
    await context.close()
  } finally {
    try { child?.kill('SIGTERM') } catch { /* gone */ }
    try { await browser.close() } catch { /* gone */ }
  }
})
