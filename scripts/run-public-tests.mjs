#!/usr/bin/env node
// Public test baseline: deterministic tests that need no DeepSeek Harness, Chrome or a real campaign.
// Synthetic fixtures and temporary folders only. Run from the repository root.
import { spawnSync } from 'node:child_process'
import { readdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { linkPackages } from './link-workspace-packages.mjs'

// Source tests import the packages by their published names; make sure the local links exist first.
linkPackages()

const dirs = ['hj/test', 'lab/fixtures/test', 'harness/dsh/hax/test', 'harness/dsh/haxjobs/test', 'harness/browser/test']
const files = []
for (const dir of dirs) {
  if (!existsSync(dir)) continue
  for (const name of readdirSync(dir).sort()) {
    if (name.endsWith('.test.mjs')) files.push(join(dir, name))
  }
}
if (!files.length) { console.error('no public tests found'); process.exit(2) }
console.log(`running ${files.length} public test files`)
const run = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' })
process.exit(run.status ?? 1)
