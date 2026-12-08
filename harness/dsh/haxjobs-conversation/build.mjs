#!/usr/bin/env node
// build.mjs: builds HaxJobs' conversation plugin (Plan 018 slice 3) from src/ into lib/client.js with the shared fork
// builder (harness/dsh/bin/fork-build.mjs). Lexical and esbuild are pinned in package.json, Lexical at 0.49.0, the
// version DSH 0.2.2-rc.5 bundles.
//
//   npm run build            (in harness/dsh/haxjobs-conversation)
import { build } from 'esbuild'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { compileFork, main, SHARED } from '../bin/fork-build.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
export { SHARED }

/** Packages read from the installed DSH; the build copies each into .vendor/ before bundling. */
const FROM_DSH = [
  '@deepseek-ai/schemastery', '@deepseek-ai/cosmokit', '@deepseek-ai/dsh-util-values', '@deepseek-ai/dsh-util-workspace-path',
  '@deepseek-ai/dsh-util-crypto', '@deepseek-ai/dsh-session', '@deepseek-ai/dsh-file-reference',
  '@deepseek-ai/dsh-api-workspace-controller', '@deepseek-ai/dsh-api-session-controller', '@deepseek-ai/dsh-attachment',
  '@deepseek-ai/dsh-llm', '@deepseek-ai/dsh-client-ui-session', '@deepseek-ai/dsh-client-product-analytics',
  '@deepseek-ai/dsh-agent', '@deepseek-ai/dsh-workspace', '@deepseek-ai/dsh-goal', '@deepseek-ai/dsh-commands',
  '@deepseek-ai/dsh-plan-mode', 'clsx',
]

export function compile({ outFile } = {}) {
  return compileFork({ here: HERE, build, fromDsh: FROM_DSH, ...(outFile ? { outFile } : {}) })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main(import.meta.url, { here: HERE, build, fromDsh: FROM_DSH })
