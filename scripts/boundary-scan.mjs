#!/usr/bin/env node
// Public boundary check: no real campaign data, machine paths, secrets or private material in the public repository.
// Run from the repository root: node scripts/boundary-scan.mjs [--history]
import { execFileSync } from 'node:child_process'
import { readFileSync, statSync } from 'node:fs'

const root = process.cwd()
const history = process.argv.includes('--history')
const git = (args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 })
const forbiddenPaths = [
  /(^|\/)campaign\/(mail|secrets|applications|watch\/inbox|network\/export)\//,
  /(^|\/)people\//,
  /^logs\//, /^worklog\//, /^deliverables\//, /^model\//, /^advisor-plans\//, /^state\/data\.lease\.json$/,
  /(^|\/)\.env(\.|$)/, /(^|\/)\.secrets\.env$/, /(^|\/)secrets\.env$/,
  /\.(pdf|docx|zip|pem|key|p12|pfx)$/i,
  /(^|\/)lab\/dsh-test\/results\//, /(^|\/)lab\/playwright\/output\//,
]
const forbiddenContent = [
  [/\/home\/haxsys/, 'a machine-specific /home/haxsys path'],
  [/\/opt\/haxjobs/, 'a hard-coded checkout path /opt/haxjobs'],
  [/\/opt\/hax-tools/, 'a hard-coded tools path /opt/hax-tools'],
  [/\/home\/user\/HJHarness/, 'a hard-coded checkout path'],
  [/\/Users\/haxsy/, 'a machine-specific /Users/haxsy path'],
  [/elenasuluarinze@gmail\.com/i, 'the private owner email address'],
  [/replay-2026-11/, 'a real-campaign replay fixture'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'a private key'],
  [/\bghp_[A-Za-z0-9]{20,}\b/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/, 'a GitHub fine-grained token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\bsk-[A-Za-z0-9]{20,}\b/, 'an API key'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, 'a Slack token'],
]
const allowContent = new Set(['LICENSE', 'scripts/boundary-scan.mjs'])
// Synthetic test fixtures may contain fake campaign folders and fake secrets to test the guards; they are not real data.
const syntheticFixture = (file) => /^(hj\/test\/fixtures\/|hj\/model\/test\/fixtures\/|lab\/fixtures\/)/.test(file)
const testFile = (file) => /(^|\/)(test|tests)\//.test(file) || /\.test\.mjs$/.test(file)
const files = git(['ls-files', '-z']).split('\0').filter(Boolean)
const problems = []
for (const file of files) {
  if (!syntheticFixture(file) && forbiddenPaths.some((re) => re.test(file))) problems.push(`${file}: private path in the public tree`)
  if (allowContent.has(file)) continue
  let size = 0
  try { size = statSync(file).size } catch { continue }
  if (size > 2_000_000) continue
  let text = ''
  try { text = readFileSync(file, 'utf8') } catch { continue }
  if (text.includes('\u0000')) continue
  for (const [re, what] of forbiddenContent) {
    if (testFile(file) && /token|key|private key|AWS|Slack/.test(what)) continue
    if (re.test(text)) problems.push(`${file}: ${what}`)
  }
}
if (history) {
  const log = git(['log', '--all', '--format=%H%x09%B%x00'])
  for (const entry of log.split('\0')) {
    const [hash, message = ''] = entry.split('\t', 2)
    if (!hash) continue
    if (/\/home\/haxsys/.test(message)) problems.push(`${hash.slice(0, 8)}: /home/haxsys in a commit message`)
    if (/elenasuluarinze@gmail\.com/i.test(message)) problems.push(`${hash.slice(0, 8)}: private owner email in a commit message`)
  }
}
if (problems.length) {
  console.error(`boundary scan: ${problems.length} problem(s)`)
  for (const p of problems.slice(0, 80)) console.error('  ' + p)
  if (problems.length > 80) console.error(`  ... and ${problems.length - 80} more`)
  process.exit(1)
}
console.log(`boundary scan: ok (${files.length} tracked files${history ? ', history messages checked' : ''})`)
