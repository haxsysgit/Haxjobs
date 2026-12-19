#!/usr/bin/env node
// Plan 022 slice 3: the HaxJobs browser tools over recorded pages instead of Chrome, for scenarios and tests.
// The same server, the same 28 tools and the same JSON-RPC as hax-browser-mcp.mjs; the pages come from a folder.
//
// Flags: --pages=<folder> (required; holds pages.json and the recorded trees) and --filesystemRoot=<folder> (repeatable).
import { resolve } from 'node:path'
import { createBrowserServer } from '../lib/server.mjs'
import { recordedBackend } from '../lib/recorded-backend.mjs'
import { serveStdio } from '../lib/stdio.mjs'
import { startBrowserControl, serialQueue } from '../lib/control.mjs'

const flags = process.argv.slice(2)
const flag = (name) => flags.filter((f) => f.startsWith(`--${name}=`)).map((f) => f.slice(name.length + 3))
const pages = flag('pages')[0]
if (!pages) {
  process.stderr.write('haxjobs-browser-recorded: --pages=<folder> is needed\n')
  process.exit(2)
}
const roots = flag('filesystemRoot')

const backend = recordedBackend({ pagesDir: resolve(pages) })
const server = createBrowserServer({ backend, roots, driver: 'recorded' })
const enqueue = serialQueue()
const call = (tool, args) => enqueue(() => server.call(tool, args))
const control = process.env.HJ_WORKSPACE || process.env.HAXJOBS_WORKSPACE || flag('control')[0]
  ? await startBrowserControl({ call, server, driver: 'recorded', label: 'recorded browser' })
  : null
process.once('SIGINT', () => { control?.closeSync(); process.exit(130) })
process.once('SIGTERM', () => { control?.closeSync(); process.exit(143) })

serveStdio({
  server,
  backend,
  call,
  instructions: 'Browser tools over recorded pages for HaxJobs tests and scenarios. No real site is opened. The tools read and fill exactly as they do in the owner\'s browser; a URL with no recording answers with a page titled "Not recorded".',
})
