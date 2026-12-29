// Plan 043: a clean person, with no strategy or data, sees a purposeful app and can open the first Hax conversation.
// No seeded jobs, no made-up people and no fake metrics. Local Playwright only; the test skips when Chromium is absent.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { test } from 'node:test'
import { copyCode, makeCreatorCopy, startCopy, CODE } from '../../bin/creator-copy.mjs'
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

test('clean person: For you and Hax show the first conversation with no data', async (t) => {
  const localBrowsers = join(CODE, 'lab/playwright/browsers')
  if (existsSync(localBrowsers)) process.env.PLAYWRIGHT_BROWSERS_PATH = localBrowsers
  let chromium
  try { ({ chromium } = await import(pathToFileURL(join(CODE, 'lab/playwright/node_modules/playwright/index.mjs')).href)) } catch { return t.skip('local Playwright is not installed') }
  let browser
  try { browser = await chromium.launch({ headless: true }) } catch { return t.skip('Chromium is not available for the browser suite') }
  const root = mkdtempSync(join(tmpdir(), 'hax-clean-browser-'))
  made.push(root)
  let child = null
  try {
    mkdirSync(join(root, 'runtime', 'app'), { recursive: true })
    copyCode({ from: CODE, to: join(root, 'runtime', 'app', '1') })
    const live = makeLive(root, { code: 'real', version: 1 })
    const copy = makeCreatorCopy({ home: live.home, env: {}, runtime: live.runtime, appHome: live.appHome, liveDshHome: live.liveDshHome, port: 3392 })
    const log = join(root, 'app.log'), fd = (await import('node:fs')).openSync(log, 'a')
    const started = startCopy({ copyDir: copy.dir, env: { PATH: process.env.PATH ?? '/usr/bin:/bin' }, runtime: live.runtime, detached: true, stdio: ['ignore', fd, fd] })
    child = started.child
    const link = await waitForLink(log, child)
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } })
    const page = await context.newPage()
    const errors = []
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()) })
    page.on('pageerror', (e) => errors.push(String(e?.message ?? e)))
    await page.goto(link)
    await page.getByRole('navigation', { name: 'Places' }).waitFor({ timeout: 15000 })
    await page.getByText('Start with what you have').waitFor({ timeout: 15000 })
    await page.getByText('Start with what you have').waitFor({ timeout: 10000 })
    await page.getByRole('button', { name: 'Talk to Hax' }).first().click()
    await page.getByRole('region', { name: 'Start with what you have' }).waitFor({ timeout: 15000 })
    await page.getByRole('button', { name: 'Upload a CV' }).waitFor()
    await page.getByRole('button', { name: 'Paste a profile' }).waitFor()
    await page.getByRole('button', { name: 'Just talk' }).waitFor()
    await page.evaluate(() => globalThis.dispatchEvent(new CustomEvent('haxjobs:open-learning')))
    await page.getByRole('complementary', { name: 'What Hax is learning' }).waitFor()
    await page.getByText('Nothing here yet.').waitFor()
    assert.ok((await page.getByText('Hax is learning').count()) >= 1)
    await page.getByRole('button', { name: 'Close what Hax is learning' }).click()
    await page.evaluate(() => globalThis.dispatchEvent(new CustomEvent('haxjobs:open-needs')))
    await page.getByText('Nothing needs you').waitFor({ timeout: 10000 })
    await page.keyboard.press('Escape')
    const nav = page.getByRole('navigation', { name: 'Places' })
    await nav.getByRole('button', { name: 'Workshop' }).click()
    await page.getByText('Nothing is being made or in use').waitFor({ timeout: 15000 })
    await nav.getByRole('button', { name: 'Team' }).click()
    await page.getByRole('heading', { name: 'Your team' }).waitFor({ timeout: 15000 })
    await nav.getByRole('button', { name: 'Jobs' }).click()
    await page.getByRole('heading', { name: 'Jobs' }).waitFor({ timeout: 15000 })
    await nav.getByRole('button', { name: 'Network' }).click()
    await page.getByText('No one in your network yet').waitFor({ timeout: 15000 })
    await nav.getByRole('button', { name: 'Workshop' }).click()
    await page.getByText('Nothing is being made or in use').waitFor({ timeout: 15000 })
    await nav.getByRole('button', { name: 'Hax' }).click()
    await page.getByRole('button', { name: /^Notifications:/ }).click()
    await page.getByText('Nothing new', { exact: true }).waitFor({ timeout: 10000 })
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: /your account and settings/ }).click()
    await page.getByRole('menuitem', { name: /You and profile/ }).click()
    // Plan 057: a clean person is not assumed to have Chrome, the extension or email.
    await page.getByRole('button', { name: /your account and settings/ }).click()
    await page.getByRole('menuitem', { name: /Settings/ }).click()
    await page.locator('.hjs-nav-btn').filter({ hasText: 'Connectors' }).click()
    await page.getByRole('heading', { name: 'Chrome', exact: true }).waitFor({ timeout: 10000 })
    await page.getByText('Not connected', { exact: true }).first().waitFor({ timeout: 10000 })
    await page.getByRole('heading', { name: 'Gmail', exact: true }).waitFor({ timeout: 10000 })
    await page.getByText('Not set up', { exact: true }).first().waitFor({ timeout: 10000 })
    await page.getByRole('button', { name: 'Check again' }).click()
    await page.waitForTimeout(300)
    assert.deepEqual(errors, [], 'no console or page errors')
    // Plan 043: the zero-data front door also works in a fresh mobile context and does not overflow sideways.
    const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const mobilePage = await mobileContext.newPage()
    await mobilePage.goto(link)
    await mobilePage.getByRole('navigation', { name: 'Places' }).waitFor({ timeout: 15000 })
    await mobilePage.getByText('Start with what you have').waitFor({ timeout: 15000 })
    const mobileText = await mobilePage.locator('body').innerText()
    assert.doesNotMatch(mobileText, /ENOENT/, 'a clean folder shows no filesystem error')
    const overflow = await mobilePage.evaluate(() => ({ width: document.documentElement.scrollWidth, inner: window.innerWidth }))
    assert.ok(overflow.width <= overflow.inner + 1, `mobile page overflows sideways: ${overflow.width} > ${overflow.inner}`)
    const mobileNav = mobilePage.getByRole('navigation', { name: 'Places' })
    await mobileNav.getByRole('button', { name: 'Workshop' }).click()
    await mobilePage.getByText('Nothing is being made or in use').waitFor({ timeout: 15000 })
    await mobileNav.getByRole('button', { name: 'Team' }).click()
    await mobilePage.getByRole('heading', { name: 'Your team' }).waitFor({ timeout: 15000 })
    await mobileNav.getByRole('button', { name: 'Jobs' }).click()
    await mobilePage.getByRole('heading', { name: 'Jobs' }).waitFor({ timeout: 15000 })
    await mobileNav.getByRole('button', { name: 'Network' }).click()
    await mobilePage.getByText('No one in your network yet').waitFor({ timeout: 15000 })
    await mobileNav.getByRole('button', { name: 'You', exact: true }).click()
    await mobilePage.getByRole('tab', { name: /About you/ }).waitFor({ timeout: 15000 })
    await mobileNav.getByRole('button', { name: 'Hax' }).click()
    await mobilePage.getByRole('region', { name: 'Start with what you have' }).waitFor({ timeout: 15000 })
    await mobilePage.getByRole('button', { name: /^Notifications:/ }).click()
    await mobilePage.getByText('Nothing new', { exact: true }).waitFor({ timeout: 10000 })
    await mobilePage.keyboard.press('Escape')
    await mobileContext.close()
    await context.close()
  } finally {
    try { if (child && child.exitCode === null) child.kill('SIGTERM') } catch {}
    await browser.close().catch(() => {})
  }
})
