#!/usr/bin/env node
// Public boundary check: no real campaign data, machine paths, secrets or private material in the public repository.
// Run from the repository root: node scripts/boundary-scan.mjs [--history]
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const root = process.cwd()
const history = process.argv.includes('--history')
const git = (args, options = {}) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20, ...options })
const forbiddenPaths = [
  /(^|\/)campaign\/(mail|secrets|applications|watch\/inbox|network\/export)\//,
  /(^|\/)people\//,
  /^logs\//, /^worklog\//, /^deliverables\//, /^model\//, /^advisor-plans\//, /^state\/data\.lease\.json$/,
  /(^|\/)\.env(\.|$)/, /(^|\/)\.secrets\.env$/, /(^|\/)secrets\.env$/,
  /\.(pdf|docx|zip|pem|key|p12|pfx)$/i,
  /(^|\/)lab\/dsh-test\/results\//, /(^|\/)lab\/playwright\/output\//,
  /(^|\/)harness\/browser\/compare\/runs\.jsonl$/,
  /(^|\/)harness\/dsh\/dsh-releases\.json$/,
  /(^|\/)hj\/sites\/[^/]+\.proven\.json$/,
  // The private development material removed from this repository. It does not belong in the public tree or its history.
  /^(?:base_cvs|cv_variants|application_templates|plans|research|adapter_research|haxjobs_agent_lab|discussion|deliverables|diagram|infographic)\//,
  /^profile(\/|\.json$)/,
  /^(?:\.pi-subagents|\.mimocode|\.haxaml)\//,
  /^tests\/cv\//,
  /^src\/haxjobs\/(?:cv_variants|application_templates|profile)\//,
  /^harness\/dsh\/haxapp\/profile\//,
  /^(?:cv_profile\.typed\.json|cv_template\.html|cv_profile_helper\.py|cv_generate\.py|cv_validator\.py|haxjobs\.toml|haxjobs_config\.py|CV_FRAME_GOVERNANCE\.md|HANDOFF\.md|PI_HANDOFF\.md)$/,
  /^docs\/(?:PRIVATE_|archive\/|Job_Site_Feasibility_Research_Report\.pdf|diagrams\/)/,
]
const forbiddenContent = [
  [/\/home\/haxsys/, 'a machine-specific /home/haxsys path'],
  [/\/opt\/haxjobs/, 'a hard-coded checkout path /opt/haxjobs'],
  [/\/opt\/hax-tools/, 'a hard-coded tools path /opt/hax-tools'],
  [/\/home\/user\/HJHarness/, 'a hard-coded checkout path'],
  [/\/Users\/haxsy/, 'a machine-specific /Users/haxsy path'],
  [/\\Users\\haxsy(?![A-Za-z0-9_.-])/, 'a machine-specific Windows user path'],
  [/elenasuluarinze@gmail\.com/i, 'the private owner email address'],
  [/replay-2026-11/, 'a real-campaign replay fixture'],
  [/-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, 'a private key'],
  [/\bghp_[A-Za-z0-9]{20,}\b/, 'a GitHub token'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}\b/, 'a GitHub fine-grained token'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'an AWS access key'],
  [/\bsk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}\b/, 'an API key'],
  [/\b(?:api[_-]?key|secret[_-]?key)\s*[:=]\s*['"][A-Za-z0-9_-]{20,}['"]/i, 'an API key assignment'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, 'a Slack token'],
]
// The packaging test deliberately looks for the owner's home path to prove packed packages do not carry it.
const allowContent = new Set(['LICENSE', 'scripts/boundary-scan.mjs', 'lab/fixtures/test/packaging.test.mjs'])
// Synthetic test fixtures may contain fake campaign folders and fake secrets to test the guards; they are not real data.
const syntheticFixture = (file) => /^(hj\/test\/fixtures\/|hj\/model\/test\/fixtures\/|lab\/fixtures\/)/.test(file)
const testFile = (file) => /(^|\/)(test|tests)\//.test(file) || /\.test\.mjs$/.test(file)
const tokenProblem = /token|key|private key|AWS|Slack/
const files = git(['ls-files', '-z']).split('\0').filter(Boolean)
const problems = []
for (const file of files) {
  if (!syntheticFixture(file) && forbiddenPaths.some((re) => re.test(file))) problems.push(`${file}: private path in the public tree`)
  if (allowContent.has(file)) continue
  let text = ''
  try { text = readFileSync(file).toString('latin1') } catch { continue }
  for (const [re, what] of forbiddenContent) {
    if (testFile(file) && tokenProblem.test(what)) continue
    if (re.test(text)) problems.push(`${file}: ${what}`)
  }
}

if (history) {
  const seen = new Set()
  const historyProblem = (message) => {
    if (seen.has(message)) return
    seen.add(message)
    problems.push(message)
  }
  const log = git(['log', '--all', '--format=%H%x09%an%x09%ae%x09%cn%x09%ce%x09%B%x00'])
  // No AI attribution: the owner's rule is that commits carry only the human author, in identity and trailers.
  const aiIdentity = /claude|anthropic|openai|github copilot|noreply@openai\.com/i
  const aiTrailer = /^\s*(?:co-authored-by|co-authored|generated-by|generated with|authored-by)\s*:?\s*.*(?:claude|anthropic|openai|copilot)/im
  for (const entry of log.split('\0')) {
    const parts = entry.split('\t')
    if (!parts[0] || parts.length < 6) continue
    const [hash, author, authorEmail, committer, committerEmail, message = ''] = parts
    if (aiIdentity.test(`${author} ${authorEmail} ${committer} ${committerEmail}`)) historyProblem(`${hash.slice(0, 8)}: AI identity in commit attribution (${author} <${authorEmail}> / ${committer} <${committerEmail}>)`)
    if (aiTrailer.test(message) || /noreply@anthropic\.com/i.test(message)) historyProblem(`${hash.slice(0, 8)}: AI attribution in a commit message`)
    if (/\/home\/haxsys/.test(message)) historyProblem(`${hash.slice(0, 8)}: /home/haxsys in a commit message`)
    if (/elenasuluarinze@gmail\.com/i.test(message)) historyProblem(`${hash.slice(0, 8)}: private owner email in a commit message`)
  }

  // Every commit tree, not only the current one: paths, then the content of every blob those paths point at.
  const trees = [...new Set(git(['log', '--all', '--format=%T']).split('\n').filter(Boolean))]
  const blobPaths = new Map()
  for (const tree of trees) {
    const entries = git(['ls-tree', '-r', '-z', tree]).split('\0').filter(Boolean)
    for (const entry of entries) {
      const tab = entry.indexOf('\t')
      if (tab < 0) continue
      const [mode, type, sha] = entry.slice(0, tab).split(' ')
      const path = entry.slice(tab + 1)
      if (type !== 'blob') continue
      if (!syntheticFixture(path) && forbiddenPaths.some((re) => re.test(path))) historyProblem(`${path}: private path in history`)
      let paths = blobPaths.get(sha)
      if (!paths) { paths = new Set(); blobPaths.set(sha, paths) }
      paths.add(path)
    }
  }
  const shas = [...blobPaths.keys()]
  for (let start = 0; start < shas.length; start += 200) {
    const chunk = shas.slice(start, start + 200)
    const out = execFileSync('git', ['cat-file', '--batch'], { cwd: root, input: chunk.join('\n') + '\n', maxBuffer: 512 << 20 })
    let at = 0
    while (at < out.length) {
      const nl = out.indexOf(10, at)
      if (nl < 0) break
      const header = out.subarray(at, nl).toString('latin1')
      at = nl + 1
      const [sha, type, sizeText] = header.split(' ')
      const size = Number(sizeText)
      if (type !== 'blob' || !Number.isFinite(size)) continue
      const text = out.subarray(at, at + size).toString('latin1')
      at += size + 1
      for (const [re, what] of forbiddenContent) {
        if (!re.test(text)) continue
        for (const path of blobPaths.get(sha) ?? []) {
          if (allowContent.has(path)) continue
          if (testFile(path) && tokenProblem.test(what)) continue
          historyProblem(`${path}: ${what} in history`)
        }
      }
    }
  }
}

if (problems.length) {
  console.error(`boundary scan: ${problems.length} problem(s)`)
  for (const p of problems.slice(0, 80)) console.error('  ' + p)
  if (problems.length > 80) console.error(`  ... and ${problems.length - 80} more`)
  process.exit(1)
}
console.log(`boundary scan: ok (${files.length} tracked files${history ? ', history paths, content, messages and attribution checked' : ''})`)
