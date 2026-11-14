// Plan 009 slice 4: the owner's look check, run where the owner can watch it. It drives the owner's
// Chrome through the real path (tool server, pipe, helper, extension) as "Claude Code (look check)":
// opens a plain white page in today's HaxJobs group, moves the cursor over things, brings the
// Isembard form forward if it is still in the group and moves over its fields, then waits for the
// owner to press Stop. It never types, clicks, uploads or submits: hovering only.
//   node harness/browser/demo/look-check.mjs [--browser=edge|brave]
import { pipeBackend, browserOf, BROWSERS } from '../lib/pipe-backend.mjs'
import { createBrowserServer } from '../lib/server.mjs'

const WAIT_MIN = Number(process.env.LOOK_WAIT_MIN || 5)
const say = (m) => console.log(`[${new Date().toLocaleTimeString('en-GB')}] ${m}`)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// --browser=edge or brave runs the same check in that browser (slice 6); Chrome by default.
const browser = browserOf(process.env, process.argv.find((a) => a.startsWith('--browser='))?.slice(10))
const backend = pipeBackend({ browser, driver: 'claude-code-look', label: 'Claude Code (look check)' })
const server = createBrowserServer({ backend })
const text = (r) => r.content.filter((c) => c.type === 'text').map((c) => c.text).join('\n')
async function call(name, args = {}) {
  const r = await server.call(name, args)
  if (r.isError) throw new Error(text(r))
  return text(r)
}
const uid = (snap, label) => snap.match(new RegExp(`uid=(\\S+) \\S+ "${label.replace(/[*?]/g, '\\$&')}"`))?.[1]
async function hoverAll(pageId, labels) {
  const snap = await call('take_snapshot', { pageId })
  for (const label of labels) {
    const u = uid(snap, label)
    if (!u) { say(`  (no "${label}" on this page, skipped)`); continue }
    say(`  cursor to "${label}"`)
    await call('hover', { pageId, uid: u })
    await sleep(1400)
  }
}

try {
  say(`Step 1. Connecting to the HaxJobs extension in ${BROWSERS[browser].name} as "Claude Code (look check)".`)
  const before = await call('list_pages')
  say('  Connected.')

  say('Step 2. Opening https://example.com in a new tab in today\'s "Hax: DD/MM/YYYY" group.')
  say(`  Look for: the blue edge glow, the pill at the bottom centre, and ${BROWSERS[browser].name}'s own debugging bar.`)
  const opened = await call('new_page', { url: 'https://example.com' })
  const ids = (s) => [...s.matchAll(/^(\d+): (\S+)/gm)].map((m) => ({ id: Number(m[1]), url: m[2] }))
  const plain = ids(opened).find((p) => p.url.includes('example.com') && !ids(before).some((b) => b.id === p.id))
  await sleep(1500)

  say('Step 3. Moving the cursor over the page, slowly. Nothing is clicked.')
  await hoverAll(plain.id, ['Example Domain', 'Learn more', 'More information...'])

  const form = ids(before).find((p) => p.url.includes('jobs.ashbyhq.com/isembard'))
  if (form) {
    say('Step 4. Bringing the Isembard form forward and moving over its fields. Nothing is typed.')
    await call('select_page', { pageId: form.id, bringToFront: true })
    await sleep(800)
    await hoverAll(form.id, ['Name*', 'Email*', 'Resume*', 'Why Isembard?'])
  } else say('Step 4. Skipped: the Isembard form is no longer in the group.')

  say(`Step 5. Your turn: look at the glow, the pill and the cursor, then press Stop on the pill (I wait up to ${WAIT_MIN} minutes).`)
  const t0 = Date.now()
  let stopped = false
  while (!stopped && Date.now() - t0 < WAIT_MIN * 60e3) {
    await sleep(1000)
    const r = await server.call('list_pages')
    if (r.isError && /Stopped by the owner/.test(text(r))) stopped = true
  }
  if (stopped) say(`  Stop received after ${Math.round((Date.now() - t0) / 1000)} s. The glow and pill should have faded, and ${BROWSERS[browser].name}'s debugging bar gone.`)
  else say('  No Stop within the wait. Letting go of the tabs now, which fades the glow the same way.')
  say('Done. The tabs stay open in the group, as agreed.')
} catch (e) {
  say(`Stopped early: ${e.message}`)
  process.exitCode = 1
} finally {
  backend.close()
  await sleep(300)
}
