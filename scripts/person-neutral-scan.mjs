#!/usr/bin/env node
// Person-neutral scan: report any of one person's search terms in the product repository.
//
// The terms come from a file outside this repository (one term per line, # starts a comment). Nothing in this script
// knows a real person, employer or job. `--root` is for tests and defaults to the current repository.
//
//   node scripts/person-neutral-scan.mjs --terms <file> [--root <dir>]
//
// Recorded public site pages under lab/fixtures/pages are public employer pages, not product copy, so they are skipped.
// The synthetic own-page and synthetic Eploy fixtures are product test fixtures and are still scanned.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, resolve, sep } from 'node:path'

const arg = (name) => {
  const at = process.argv.indexOf(name)
  return at >= 0 ? process.argv[at + 1] : null
}
const all = process.argv.includes('--all')
const root = resolve(arg('--root') ?? process.cwd())
const termsFile = arg('--terms')
if (!termsFile) {
  console.error('person-neutral scan: --terms <file> is needed; the file holds one term per line and stays outside the repository')
  process.exit(2)
}
let raw = ''
try { raw = readFileSync(termsFile, 'utf8') } catch (error) {
  console.error(`person-neutral scan: the terms file could not be read: ${error.message}`)
  process.exit(2)
}
const terms = [...new Set(raw.split(/\r?\n/).map((line) => line.replace(/#.*$/, '').trim()).filter((line) => line.length >= 2))]
if (!terms.length) {
  console.error('person-neutral scan: the terms file has no terms of two characters or more')
  process.exit(2)
}
const termsHash = createHash('sha256').update(raw).digest('hex').slice(0, 12)
const SKIP = [
  /^LICENSE$/,
  /^lab\/fixtures\/pages\/(?!own-page\/|synthetic\/)/,
  /^hj\/model\/schema\//,
  /^harness\/browser\/compare\//,
  /^harness\/dsh\/haxjobs\/hj-shell\/node_modules\//,
]
const skip = (file) => SKIP.some((re) => re.test(file))
let files = []
try {
  files = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20 })
    .split('\0').filter(Boolean).filter((file) => !skip(file))
} catch (error) {
  console.error(`person-neutral scan: ${root} is not a git checkout: ${error.message.split('\n')[0]}`)
  process.exit(2)
}
// Whole-word match, case-insensitively: "King" must not match "making", and a host or job id stays one term.
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const matchers = terms.map((term) => ({ term, re: new RegExp(`(?<![a-z0-9])${escape(term.toLowerCase())}(?![a-z0-9])`) }))
const hits = []
let scanned = 0
for (const file of files) {
  const full = join(root, file)
  if (!existsSync(full)) continue
  const lowerPath = file.toLowerCase()
  for (const { term, re } of matchers) if (re.test(lowerPath)) hits.push({ file, line: 0, term })
  let text = ''
  try {
    if (statSync(full).size > 12 << 20) continue
    const bytes = readFileSync(full)
    if (bytes.includes(0)) continue
    text = bytes.toString('utf8')
  } catch { continue }
  scanned++
  const lines = text.split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].toLowerCase()
    for (const { term, re } of matchers) if (re.test(line)) hits.push({ file, line: i + 1, term })
  }
}
if (hits.length) {
  console.error(`person-neutral scan: ${hits.length} personal hit${hits.length === 1 ? '' : 's'} in ${scanned} files (terms ${termsHash})`)
  for (const hit of all ? hits : hits.slice(0, 200)) console.error(`  ${hit.file}:${hit.line}: ${hit.term}`)
  if (!all && hits.length > 200) console.error(`  ... and ${hits.length - 200} more (use --all)`)
  process.exit(1)
}
console.log(`person-neutral scan: clean in ${scanned} tracked files (terms ${termsHash})`)
