#!/usr/bin/env node
// build.mjs: builds HaxJobs' conversation fork (Plan 033) from src/ into lib/client.js with the shared fork builder
// (harness/dsh/bin/fork-build.mjs). The source is DSH 0.3.0-rc.1's own @deepseek-ai/dsh-client-ui-conversation; only
// the HaxJobs edits in src/client/skeleton/ and locales differ. esbuild and Lexical 0.49.0 are pinned in package.json;
// DSH's internal packages are read from the installed app.asar into .vendor/ by the builder.
//
//   node build.mjs            build lib/client.js
//   node build.mjs --check    fail when lib/client.js is stale
import { build } from 'esbuild'
import { readFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileFork, main } from '../bin/fork-build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
/** esbuild's CSS-module source comments and relative paths stay anchored to this fork, whatever the caller's cwd. */
const buildInFork = (options) => build({ absWorkingDir: HERE, ...options })

/** DSH packages read from the installed DSH into .vendor/ before bundling. */
const FROM_DSH = [
  '@deepseek-ai/schemastery', '@deepseek-ai/cosmokit', '@deepseek-ai/dsh-util-values', '@deepseek-ai/dsh-util-crypto',
  '@deepseek-ai/dsh-util-workspace-path', '@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-llm-retry',
  '@deepseek-ai/dsh-file-reference', '@deepseek-ai/dsh-api-workspace-controller', '@deepseek-ai/dsh-api-session-controller',
  '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-session-store', '@deepseek-ai/dsh-client-ui-session',
  '@deepseek-ai/dsh-client-product-analytics', '@deepseek-ai/dsh-client-shortcuts', '@deepseek-ai/dsh-client-ui-session-status',
  '@deepseek-ai/dsh-agent', '@deepseek-ai/dsh-workspace', '@deepseek-ai/dsh-goal', '@deepseek-ai/dsh-commands',
  '@deepseek-ai/dsh-plan-mode', '@deepseek-ai/dsh-attachment', '@deepseek-ai/dsh-settings', '@deepseek-ai/dsh-brand',
  '@deepseek-ai/dsh-session-projection', '@deepseek-ai/dsh-session-data-persisted', '@deepseek-ai/dsh-tool-todo',
  '@deepseek-ai/dsh-token-meter', 'clsx',
]

export function compile({ outFile } = {}) {
  return compileFork({ here: HERE, build: buildInFork, fromDsh: FROM_DSH, ...(outFile ? { outFile } : {}) })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const tmp = join(HERE, '.out', 'check.js')
    compile({ outFile: tmp })
      .then(() => {
        const now = readFileSync(join(HERE, 'lib', 'client.js'), 'utf8')
        const next = readFileSync(tmp, 'utf8')
        rmSync(join(HERE, '.out'), { recursive: true, force: true })
        if (now !== next) { console.error('hj-conversation: lib/client.js is stale; run node harness/dsh/hj-conversation/build.mjs'); process.exit(1) }
        console.log('hj-conversation: lib/client.js is current')
      })
      .catch((error) => { console.error(error.message); process.exit(1) })
  } else {
    main(import.meta.url, { here: HERE, build: buildInFork, fromDsh: FROM_DSH })
  }
}
