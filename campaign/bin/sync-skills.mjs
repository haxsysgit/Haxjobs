#!/usr/bin/env node
// Skills layout (owner, 2 January 2027):
//   skills/            shipped Hax skills: published as @haxsys/skills and installed into the app home
//   .agents/skills/    developer skills: build, design and plugin work, never shipped or sent to Hax
//   .claude/skills/    the synced copy of .agents/skills for Claude Code
//   node campaign/bin/sync-skills.mjs          copy .agents/skills/* to .claude/skills/*
//   node campaign/bin/sync-skills.mjs --check  exit 1 on a split, mirror or site-registry problem (no writes)
// Edit developer skills only in .agents/skills/. Hax skills are edited in skills/.
import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEV_SKILLS } from '../../hj/lib/skill-install.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const shipped = join(root, 'skills')
const src = join(root, '.agents/skills')
const dst = join(root, '.claude/skills')
const check = process.argv.includes('--check')

const existsDir = (dir) => existsSync(dir) && statSync(dir).isDirectory()
const files = (dir) => (existsDir(dir) ? readdirSync(dir, { recursive: true })
  .map((f) => String(f)).filter((f) => statSync(join(dir, f)).isFile()).sort() : [])
const skillNames = (dir) => (existsDir(dir) ? readdirSync(dir).sort().filter((name) => existsDir(join(dir, name)) && existsSync(join(dir, name, 'SKILL.md'))) : [])
const sameTree = (a, b) => {
  const left = files(a)
  const right = files(b)
  return left.length === right.length && left.every((f, i) => right[i] === f && readFileSync(join(a, f)).equals(readFileSync(join(b, f))))
}

/** Problems with the split itself: what belongs where, and that every site skill is shipped. */
function splitProblems() {
  const errs = []
  const shippedNames = skillNames(shipped)
  const devNames = skillNames(src)
  if (!shippedNames.length) errs.push('skills/ has no shipped Hax skills')
  for (const name of readdirSync(shipped).sort()) {
    if (['LICENSE', 'package.json', 'README.md'].includes(name)) continue
    if (existsDir(join(shipped, name)) && !existsSync(join(shipped, name, 'SKILL.md'))) errs.push(`skills/${name} has no SKILL.md`)
  }
  for (const name of shippedNames) if (DEV_SKILLS.includes(name)) errs.push(`skills/${name} is a developer skill and must not be shipped`)
  for (const name of devNames) if (!DEV_SKILLS.includes(name)) errs.push(`.agents/skills/${name} is not a known developer skill; a Hax skill belongs in skills/`)
  for (const name of devNames) if (shippedNames.includes(name)) errs.push(`${name} is in both skills/ and .agents/skills`)
  try {
    const pkg = JSON.parse(readFileSync(join(shipped, 'package.json'), 'utf8'))
    if (pkg.name !== '@haxsys/skills') errs.push(`skills/package.json names ${pkg.name}, expected @haxsys/skills`)
    if (pkg.repository?.directory !== 'skills') errs.push('skills/package.json must name repository.directory "skills"')
  } catch { errs.push('skills/package.json is missing or unreadable') }
  try {
    const registry = JSON.parse(readFileSync(join(root, 'hj/data/sites/registry.json'), 'utf8'))
    const needed = new Set()
    for (const site of registry.sites ?? []) {
      for (const skill of [...(site.skills ?? []), ...Object.values(site.actions ?? {}).flatMap((a) => a.skills ?? [])]) needed.add(skill)
    }
    for (const skill of [...needed].sort()) if (!shippedNames.includes(skill)) errs.push(`site registry names skill "${skill}", but skills/${skill}/SKILL.md is missing`)
  } catch (error) { errs.push(`hj/data/sites/registry.json cannot be checked: ${error.message}`) }
  return errs
}

/** What differs between .agents/skills and .claude/skills. */
function mirrorProblems() {
  const errs = []
  const devNames = skillNames(src)
  const claudeNames = existsDir(dst) ? readdirSync(dst).sort() : []
  for (const name of devNames) {
    const a = join(src, name)
    const b = join(dst, name)
    if (!existsDir(b) || !existsSync(join(b, 'SKILL.md'))) errs.push(`missing in .claude/skills: ${name}`)
    else if (!sameTree(a, b)) errs.push(`differs: ${name}`)
  }
  for (const name of claudeNames) {
    if (!devNames.includes(name)) errs.push(`not in .agents/skills: .claude/skills/${name}`)
  }
  return errs
}

const split = splitProblems()
if (split.length) {
  console.error('skills layout:')
  for (const e of split) console.error(`  ${e}`)
  process.exit(1)
}

if (check) {
  const errs = mirrorProblems()
  if (errs.length) {
    console.error('skills mirror:')
    for (const e of errs) console.error(`  ${e}`)
    process.exit(1)
  }
  console.log('skills in sync')
  process.exit(0)
}

const devNames = skillNames(src)
let updated = 0
if (existsDir(dst)) {
  for (const name of readdirSync(dst)) {
    if (!devNames.includes(name)) {
      rmSync(join(dst, name), { recursive: true, force: true })
      console.log(`removed: ${name}`)
      updated++
    }
  }
}
for (const name of devNames) {
  const a = join(src, name)
  const b = join(dst, name)
  if (sameTree(a, b)) continue
  rmSync(b, { recursive: true, force: true })
  cpSync(a, b, { recursive: true })
  console.log(`synced: ${name}`)
  updated++
}
console.log(`done (${updated} updated)`)
