#!/usr/bin/env node
// Skills live in .agents/skills (read natively by DeepSeek Harness and other agents).
// Claude Code reads .claude/skills, so this copies them across.
//   node campaign/bin/sync-skills.mjs          copy .agents/skills/* to .claude/skills/*
//   node campaign/bin/sync-skills.mjs --check  exit 1 if any copy differs (no writes)
// Edit only the .agents/skills version.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const src = join(root, '.agents/skills')
const dst = join(root, '.claude/skills')
const check = process.argv.includes('--check')

const files = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true })
  .map((f) => join(dir, String(f))).filter((f) => statSync(f).isFile()) : [])

let diffs = 0
for (const name of readdirSync(src)) {
  const a = join(src, name)
  const b = join(dst, name)
  if (!existsSync(join(a, 'SKILL.md'))) continue
  const same = files(a).length === files(b).length && files(a).every((f) => {
    const g = join(b, relative(a, f))
    return existsSync(g) && readFileSync(f).equals(readFileSync(g))
  })
  if (same) continue
  diffs++
  if (check) { console.log(`differs: ${name}`); continue }
  rmSync(b, { recursive: true, force: true })
  cpSync(a, b, { recursive: true })
  console.log(`synced: ${name}`)
}
if (check && diffs) process.exit(1)
console.log(check ? 'skills in sync' : `done (${diffs} updated)`)
