// Plan 053b: the real Hax flow in a browser test. A scripted Messages-protocol model drives the real Hax agent and
// the real Creator Hax agent against a copy app: Hax routes one rule job, Creator Hax builds and tests it, Hax puts
// the plain card on Needs you, and the host approval route activates the rule. No route interception and no paid call.
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync, openSync, writeFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { copyCode, makeCreatorCopy, startPlan, CODE } from '../../bin/creator-copy.mjs'
import { makeLive } from './creator-fixture.mjs'
import { startHaxFlowModel } from './hax-flow-model.mjs'
import { rulesList } from '../../../../hj/lib/person-rules.mjs'
import { readExtensionRecords } from '../../../../hj/lib/creator-extensions.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

async function waitForLink(log, child) {
  for (let i = 0; i < 160; i++) {
    await new Promise((r) => setTimeout(r, 500))
    const text = existsSync(log) ? readFileSync(log, 'utf8') : ''
    const link = (text.match(/dsh web: (http:\/\/[^\s]+)/) ?? [])[1]
    if (link) return link
    if (child.exitCode !== null) throw new Error(`copy app exited before ready:\n${text.slice(-2000)}`)
  }
  throw new Error('copy app did not print a sign-in link')
}

test('Workshop browser: real Hax routes, Creator Hax builds, the card is approved and the rule is in use', async (t) => {
  const localBrowsers = join(CODE, 'lab/playwright/browsers')
  if (existsSync(localBrowsers)) process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers
  let chromium
  try { ({ chromium } = await import(pathToFileURL(join(CODE, 'lab/playwright/node_modules/playwright/index.mjs')).href)) } catch { return t.skip('local Playwright is not installed') }
  let browser
  try { browser = await chromium.launch({ headless: true }) } catch { return t.skip('Chromium is not available for the browser suite') }
  const root = mkdtempSync(join(tmpdir(), 'hax-workshop-real-hax-'))
  made.push(root)
  const model = await startHaxFlowModel()
  let child = null
  try {
    mkdirSync(join(root, 'runtime', 'app'), { recursive: true })
    copyCode({ from: CODE, to: join(root, 'runtime', 'app', '1') })
    const live = makeLive(root, { code: 'real', version: 1 })
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome, port: 3394 })
    const log = join(root, 'app.log'), fd = openSync(log, 'a')
    const modelPatch = join(root, 'model.patch.yml')
    writeFileSync(modelPatch, "- id: agent-default-model\n  name: '@deepseek-ai/dsh-agent-default-model'\n  config:\n    provider: deepseek-official\n    model: deepseek-flash\n")
    const plan = startPlan({ copyDir: copy.dir, env: { PATH: process.env.PATH ?? '/usr/bin:/bin', DEEPSEEK_BASE_URL: model.url, DEEPSEEK_API_KEY: 'stand-in' }, runtime: live.runtime })
    const args = [...plan.args]
    args.splice(args.indexOf('--no-open'), 0, '--patch', modelPatch)
    child = spawn(process.execPath, args, { cwd: plan.cwd, env: plan.env, detached: true, stdio: ['ignore', fd, fd] })
    const link = await waitForLink(log, child)
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } })
    const page = await context.newPage()
    const consoleErrors = []
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) consoleErrors.push(m.text()) })
    await page.goto(link)
    await page.getByRole('navigation', { name: 'Places' }).waitFor({ timeout: 15000 })
    await page.locator('.hub-page .hub-headline').waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Workshop' }).click()
    await page.getByRole('heading', { name: 'The bench is clear' }).waitFor({ timeout: 15000 })
    await page.locator('#ws-ask-text').fill('Ask me before contacting a recruiter.')
    await page.locator('form.ws-ask-form button[type="submit"]').click()
    await page.getByText('Hax has it.').waitFor({ timeout: 12000 })
    await page.getByText('Waiting for your yes').first().waitFor({ timeout: 90000 })
    await page.getByRole('button', { name: 'Open Needs you' }).click()
    // Plan 059: the approval is inline in Hax; Needs you links to it and no longer holds a second card.
    await page.getByRole('button', { name: 'Review in Hax' }).first().waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Review in Hax' }).first().click()
    await page.getByRole('button', { name: 'Yes, add it' }).first().waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Yes, add it' }).first().click()
    const person = join(copy.home, 'people', 'ada')
    let active = []
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 200))
      active = rulesList(person).rules.filter((r) => r.state === 'active')
      if (active.length) break
    }
    assert.equal(active.length, 1)
    assert.equal(active[0].says, 'Ask before contacting a recruiter.')
    const records = readExtensionRecords(copy.home, { person: 'ada' })
    assert.equal(records.some((r) => r.state === 'in_use' && r.shape === 'rule'), true)
    assert.equal(model.seen.calls > 0, true)
    assert.equal(model.seen.agents.some((a) => a.creator && /creator_work/.test(String(a.code ?? ''))), true)
    assert.equal(model.seen.agents.some((a) => !a.creator && /creator_route/.test(String(a.code ?? ''))), true)
    assert.deepEqual(consoleErrors, [])
    await context.close()
  } finally {
    try { child?.kill('SIGTERM') } catch { /* gone */ }
    try { await model.close() } catch { /* gone */ }
    try { await browser.close() } catch { /* gone */ }
  }
})
