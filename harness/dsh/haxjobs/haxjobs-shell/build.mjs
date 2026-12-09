#!/usr/bin/env node
// Plan 029 slice 2: the window's source is one file per page. This joins parts.js, the pages in order, and apply.js into
// the classic ModuleLoader module the bundle loads as client.js. No dependency; `--check` proves the built file is current.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
export const FILES = ['parts.js', 'pages/rail.js', 'pages/onboarding.js', 'pages/today.js', 'pages/search.js', 'pages/you.js', 'pages/work.js', 'pages/running.js', 'pages/apply.js']
export function source(dir = HERE) {
  return FILES.map((f) => readFileSync(join(dir, f), 'utf8')).join('')
}
const built = join(HERE, 'client.js')
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const next = source()
  if (process.argv.includes('--check')) {
    const now = readFileSync(built, 'utf8')
    if (now !== next) { console.error('haxjobs-shell: client.js is stale; run node harness/dsh/haxjobs/haxjobs-shell/build.mjs'); process.exit(1) }
    console.log('haxjobs-shell: client.js is current')
  } else {
    writeFileSync(built, next)
    console.log(`haxjobs-shell: built client.js from ${FILES.length} source files`)
  }
}
