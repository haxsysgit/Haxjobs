#!/usr/bin/env node
// hax-browser-mcp: the HaxJobs browser tools as an MCP server over stdio (Plan 009 slice 2). It drives
// the owner's own Chrome through the HaxJobs extension's native helper, one session at a time, and
// only in the day's HaxJobs tab group. No dependencies: JSON-RPC 2.0, one message per line; stdout
// carries protocol messages only, diagnostics go to stderr.
//
// Flags: --driver=<id> and --label=<shown on the Stop pill and to a second session>, and
// --filesystemRoot=<folder> (repeatable; the same flag chrome-devtools-mcp takes) for where uploads may
// come from. --browser=chrome|edge|brave (or HJ_BROWSER_APP) picks the browser, Chrome by default.
// HJ_BROWSER_PIPE overrides the helper's pipe.
import { createBrowserServer } from '../lib/server.mjs'
import { createHuman } from '../lib/human.mjs'
import { readPlace } from '../../../hj/lib/place.mjs'
import { readAutomation } from '../../../hj/lib/automation.mjs'
import { noteStep, notesOnAlways } from '../../../hj/lib/connection-notes.mjs'
import { justApproved } from '../../../hj/lib/outbox.mjs'
import { pipeBackend, browserOf, BROWSERS } from '../lib/pipe-backend.mjs'
import { launchOwnerBrowser } from '../lib/launch.mjs'
import { serveStdio } from '../lib/stdio.mjs'
import { startBrowserControl, serialQueue } from '../lib/control.mjs'

const flags = process.argv.slice(2)
const flag = (name) => flags.filter((f) => f.startsWith(`--${name}=`)).map((f) => f.slice(name.length + 3))
const driver = flag('driver')[0] ?? process.env.HJ_BROWSER_DRIVER ?? 'agent'
const label = flag('label')[0] ?? process.env.HJ_BROWSER_LABEL ?? driver
const roots = [...flag('filesystemRoot'), ...flag('workspace')]

const browser = browserOf(process.env, flag('browser')[0])
// Plan 042 S7 follow-up: the live HaxJobs session sets HJ_BROWSER_LAUNCH=1; then a closed Chrome is started by Hax.
const launch = process.env.HJ_BROWSER_LAUNCH === '1' ? () => launchOwnerBrowser({ browser }) : null
const backend = pipeBackend({ browser, driver, label, launch })
let browserPolicy = null
// Read at each press, so turning connection notes off in Settings stops them at once. The limits are kept where the press is
// judged (hj-policy) and again when it is recorded (hj contact stage).
const mayPress = (at) => {
  const root = process.env.HAXJOBS_WORKSPACE || process.cwd()
  return (noteStep(at) !== null && notesOnAlways(root)) || justApproved(root, at)
}
  try { browserPolicy = readAutomation(process.cwd()).browser } catch { browserPolicy = null }
  let zone = 'UTC'
  try { zone = readPlace(process.cwd()).timeZone || 'UTC' } catch { /* no saved place: UTC */ }
  const server = createBrowserServer({ backend, roots, driver, workspace: process.cwd(), human: createHuman({ policy: browserPolicy, mayPress, zone }) })
const enqueue = serialQueue()
const call = (tool, args) => enqueue(() => server.call(tool, args))
const control = process.env.HJ_WORKSPACE || process.env.HAXJOBS_WORKSPACE || flag('control')[0]
  ? await startBrowserControl({ call, server, driver, label })
  : null
process.once('SIGINT', () => { control?.closeSync(); process.exit(130) })
process.once('SIGTERM', () => { control?.closeSync(); process.exit(143) })

serveStdio({
  server,
  backend,
  call,
  instructions: `Browser tools for the owner's own browser, through the HaxJobs extension in ${BROWSERS[browser].name}. They act only on tabs in the day's HaxJobs tab group, one session at a time; the owner can press Stop at any moment. Read pages with take_snapshot and act on elements by uid.`,
})
