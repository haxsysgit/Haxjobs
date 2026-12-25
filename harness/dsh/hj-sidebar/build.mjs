#!/usr/bin/env node
// build.mjs: builds HaxJobs' sidebar fork (Plan 033) from src/ into lib/client.js with the shared fork builder
// (harness/dsh/bin/fork-build.mjs). The source is DSH 0.3.0-rc.1's own @deepseek-ai/dsh-client-ui-sidebar; this fork
// removes every New session control. esbuild and clsx are pinned in package.json; DSH's internal packages are read from the
// installed app.asar into .vendor/ by the builder.
//
//   node build.mjs            build lib/client.js
//   node build.mjs --check    fail when lib/client.js is stale
import { build } from 'esbuild'
import { readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileFork, main } from '../bin/fork-build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const buildInFork = (options) => build({ absWorkingDir: HERE, ...options })

/** DSH packages read from the installed DSH into .vendor/ before bundling. */
const FROM_DSH = []

/** DSH's page does not define Node's process; the sidebar only reads its local build version at boot. */
const DEFINE = {
  'process.env.DSH_CLIENT_VERSION': 'undefined',
  'process.env.DSH_CLIENT_COMMIT_HASH': 'undefined',
  'process.env.DSH_CLIENT_GIT_DIRTY': 'undefined',
}

export function compile({ outFile } = {}) {
  return compileFork({ here: HERE, build: buildInFork, fromDsh: FROM_DSH, define: DEFINE, ...(outFile ? { outFile } : {}) })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const tmp = join(HERE, '.out', 'check.js')
    compile({ outFile: tmp })
      .then(() => {
        const now = readFileSync(join(HERE, 'lib', 'client.js'), 'utf8')
        const next = readFileSync(tmp, 'utf8')
        rmSync(join(HERE, '.out'), { recursive: true, force: true })
        if (now !== next) { console.error('hj-sidebar: lib/client.js is stale; run node harness/dsh/hj-sidebar/build.mjs'); process.exit(1) }
        console.log('hj-sidebar: lib/client.js is current')
      })
      .catch((error) => { console.error(error.message); process.exit(1) })
  } else {
    main(import.meta.url, { here: HERE, build: buildInFork, fromDsh: FROM_DSH, define: DEFINE })
  }
}
