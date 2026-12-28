// Plan 043: the first-run Setup gate, seen in a real browser. The copy app is started without its rehearsal label so
// the gate is active. No real DeepSeek credential is used: the API-key field gets a made-up key only in the throwaway copy.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { openSync, mkdirSync, mkdtempSync, readFileSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { copyCode, makeCreatorCopy, startPlan, CODE } from '../../bin/creator-copy.mjs'
import { makeLive } from './creator-fixture.mjs'

const made = []
test.after(() => { for (const d of made) rmSync(d, { recursive: true, force: true }) })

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

test('Setup gate: a clean install asks for a DeepSeek account or key, not a career questionnaire', async (t) => {
  const localBrowsers = join(CODE, 'lab/playwright/browsers')
  if (existsSync(localBrowsers)) process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers
  let chromium
  try { ({ chromium } = await import(pathToFileURL(join(CODE, 'lab/playwright/node_modules/playwright/index.mjs')).href)) } catch { return t.skip('local Playwright is not installed') }
  let browser
  try { browser = await chromium.launch({ headless: true }) } catch { return t.skip('Chromium is not available for the browser suite') }
  const root = mkdtempSync(join(tmpdir(), 'hax-setup-browser-'))
  made.push(root)
  let child = null
  try {
    mkdirSync(join(root, 'runtime', 'app'), { recursive: true })
    copyCode({ from: CODE, to: join(root, 'runtime', 'app', '1') })
    const live = makeLive(root, { code: 'real', version: 1 })
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome, port: 3393 })
    const plan = startPlan({ copyDir: copy.dir, env: { PATH: process.env.PATH ?? '/usr/bin:/bin' }, runtime: live.runtime })
    delete plan.env.HAXJOBS_CREATOR_COPY
    const log = join(root, 'app.log'), fd = openSync(log, 'a')
    child = spawn(process.execPath, plan.args, { cwd: plan.cwd, env: plan.env, stdio: ['ignore', fd, fd], detached: true })
    const link = await waitForLink(log, child)
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    await page.route('**/haxjobs/setup', async (route) => {
      const request = route.request()
      if (request.method() === 'POST' && request.postDataJSON()?.action === 'check_model') return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, action: 'check_model', provider: 'deepseek-official', model: 'deepseek-flash', reply: 'OK' }) })
      return route.continue()
    })
    await page.goto(link)
    await page.getByRole('heading', { name: /Let's get Hax running/ }).waitFor({ timeout: 20000 })
    await page.getByText('Use your DeepSeek account').waitFor()
    await page.getByText('Use an API key').waitFor()
    await page.getByRole('button', { name: 'Sign in with DeepSeek' }).waitFor()
    await page.getByLabel('DeepSeek API key').waitFor()
    assert.equal(await page.getByText(/Tell me about yourself/).count(), 0)
    await page.getByLabel('DeepSeek API key').click()
    await page.getByLabel('DeepSeek API key').pressSequentially('sk-made-up-for-the-test-only', { delay: 5 })
    await page.getByRole('button', { name: 'Use this key' }).waitFor({ state: 'visible' })
    await page.getByRole('button', { name: 'Use this key' }).click({ timeout: 10000 })
    await page.waitForTimeout(500)
    if (await page.getByRole('button', { name: 'Check again' }).count()) await page.getByRole('button', { name: 'Check again' }).click()
    await page.waitForTimeout(800)
    await page.getByRole('heading', { name: /Let's get Hax running/ }).waitFor({ state: 'hidden', timeout: 15000 })
    await context.close()
  } finally {
    try { if (child && child.exitCode === null) child.kill('SIGTERM') } catch {}
    await browser.close().catch(() => {})
  }
})
