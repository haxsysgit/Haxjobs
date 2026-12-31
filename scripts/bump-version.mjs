#!/usr/bin/env node
// Set one version on all ten HaxJobs packages, their internal dependency pins and the lockfiles they own.
//
//   node scripts/bump-version.mjs 0.1.1 [--dry-run]
//
// The change is committed and pushed before the publish workflow runs; this script touches no registry.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PACKAGES, REPO } from './pack-packages.mjs'

const args = process.argv.slice(2)
const version = args.find((arg) => !arg.startsWith('--'))
const dry = args.includes('--dry-run')
if (!version || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version)) {
  console.error('bump-version: pass a version such as 0.1.1')
  process.exit(2)
}
const names = new Set(PACKAGES.map((pkg) => pkg.name))
const write = (file, text) => {
  if (!dry) writeFileSync(file, text)
  console.log(`${dry ? 'would update' : 'updated'} ${file}`)
}

for (const pkg of PACKAGES) {
  const file = join(REPO, pkg.folder, 'package.json')
  const json = JSON.parse(readFileSync(file, 'utf8'))
  json.version = version
  for (const dep of Object.keys(json.dependencies ?? {})) {
    if (names.has(dep)) json.dependencies[dep] = version
  }
  write(file, JSON.stringify(json, null, 2) + '\n')
}

const locks = ['hj/package-lock.json', 'harness/dsh/hj-conversation/package-lock.json', 'harness/dsh/hj-sidebar/package-lock.json']
for (const at of locks) {
  const file = join(REPO, at)
  if (!existsSync(file)) continue
  const json = JSON.parse(readFileSync(file, 'utf8'))
  json.version = version
  if (json.packages?.['']) json.packages[''].version = version
  write(file, JSON.stringify(json, null, 2) + '\n')
}
