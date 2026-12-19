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
import { pipeBackend, browserOf, BROWSERS } from '../lib/pipe-backend.mjs'
import { serveStdio } from '../lib/stdio.mjs'
import { startBrowserControl, serialQueue } from '../lib/control.mjs'

const flags = process.argv.slice(2)
const flag = (name) => flags.filter((f) => f.startsWith(`--${name}=`)).map((f) => f.slice(name.length + 3))
const driver = flag('driver')[0] ?? process.env.HJ_BROWSER_DRIVER ?? 'agent'
const label = flag('label')[0] ?? process.env.HJ_BROWSER_LABEL ?? driver
const roots = [...flag('filesystemRoot'), ...flag('workspace')]

const browser = browserOf(process.env, flag('browser')[0])
const backend = pipeBackend({ browser, driver, label })
const server = createBrowserServer({ backend, roots, driver })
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
