// The repo map that keeps itself true (owner, 2026-12-01, of the hand-written REPO-MAP.md of Plan 013.5 J: "this is
// useless and will drift very fast and become stale ... it will drift very quickly unless we set up a proper manager in
// the haxjobs system").
//
// Two halves. Intent, which only a person can say, lives in repo-map.json: what each path is for and how it may be
// changed. Everything the system already declares is read from the code every time: the hj commands, the hj MCP tools,
// the browser tools, the skills, the campaign scripts and what .gitignore keeps out. REPO-MAP.md is written from both by
// `hj map --write`, so the page is never edited by hand. `hj map check` names every drift: a path with no line, a line
// for a path that is gone, a generated file whose writer no longer names it, a task that names a command or path that
// does not exist, and a page that differs from what would be written. `hj map where <path>` answers for one path.
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, basename, normalize } from 'node:path'
import { execFileSync } from 'node:child_process'

const INTENT = 'repo-map.json'
const PAGE = 'REPO-MAP.md'
const WALK_SKIP = new Set(['.git', 'node_modules'])

const read = (root, rel) => readFileSync(join(root, rel), 'utf8')
const tryRead = (root, rel) => { try { return read(root, rel) } catch { return '' } }
const firstSentence = (s) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); const m = t.match(/^.*?[.!?](?=\s|$)/); const f = m ? m[0] : t; return f.length > 180 ? `${f.slice(0, 180).replace(/\s+\S*$/, '')} ...` : f }
const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')
const unq = (s) => s.replace(/\\(.)/g, '$1')
export const cleanPath = (p) => normalize(String(p).replace(/\\/g, '/')).replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '').replace(/^\.$/, '')

export function loadIntent(root) {
  const f = join(root, INTENT)
  if (!existsSync(f)) throw new Error(`no ${INTENT} at the root: the repo map has nothing to say what paths are for`)
  const intent = JSON.parse(readFileSync(f, 'utf8'))
  return { edit_kinds: {}, describe: [''], skip: [], paths: {}, tasks: [], ...intent }
}

// .gitignore, with the comment above each pattern as its reason.
function ignoredList(root) {
  const out = []
  let why = ''
  let after = false // a comment after a pattern starts a new reason; comments in a row add up
  for (const raw of tryRead(root, '.gitignore').split('\n')) {
    const line = raw.trim()
    if (!line) { why = ''; after = false; continue }
    if (line.startsWith('#')) { const c = line.replace(/^#\s*/, ''); why = after || !why ? c : `${why} ${c}`; after = false; continue }
    out.push({ pattern: line, why })
    after = true
  }
  return out
}
function ignoreRegex(pattern) {
  const dir = pattern.endsWith('/')
  let p = pattern.replace(/\/$/, '')
  const anchored = p.includes('/')
  p = p.replace(/^\//, '').replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')
  return new RegExp(`${anchored ? '^' : '(?:^|/)'}${p}${dir ? '(?:/|$)' : '(?:/|$)'}`)
}
export function isIgnored(root, path, list = ignoredList(root)) {
  const p = cleanPath(path)
  return list.some((i) => ignoreRegex(i.pattern).test(p))
}

// Files in git or about to be (untracked but not ignored); outside a git checkout (a test fixture, a copy), every file not kept out by .gitignore.
function trackedFiles(root) {
  try {
    if (existsSync(join(root, '.git'))) return execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8', maxBuffer: 64 << 20 }).split('\0').filter(Boolean)
  } catch { /* not a usable checkout: walk instead */ }
  const ign = ignoredList(root)
  const out = []
  const walk = (rel) => {
    for (const name of readdirSync(join(root, rel || '.'))) {
      if (WALK_SKIP.has(name)) continue
      const r = rel ? `${rel}/${name}` : name
      if (isIgnored(root, r, ign)) continue
      if (statSync(join(root, r)).isDirectory()) walk(r)
      else out.push(r)
    }
  }
  walk('')
  return out
}

/** What the system declares, read from the code. */
export function mapFacts(root) {
  const hj = tryRead(root, 'hj/bin/hj.mjs')
  const commands = [...new Set(hj.split('\n').filter((l) => !/renamed|retired/.test(l)).flatMap((l) => [...l.matchAll(/cmd === '([a-z][a-z-]*)'/g)].map((m) => m[1])))].sort()
  const mcp = tryRead(root, 'hj/bin/hj-mcp.mjs')
  const mcpTools = [...mcp.matchAll(/name: '([a-z_]+)',\s*\n\s*description:\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`([^`]*)`)/g)]
    .map((m) => ({ name: m[1], about: firstSentence(unq(m[2] ?? m[3] ?? m[4] ?? '')) })).sort((a, b) => a.name.localeCompare(b.name))
  const browserTools = [...tryRead(root, 'harness/browser/lib/tools.mjs').matchAll(/tool\('([a-z_]+)',\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/g)]
    .map((m) => ({ name: m[1], about: firstSentence(unq(m[2] ?? m[3] ?? '')) })).sort((a, b) => a.name.localeCompare(b.name))
  const skillDirs = [join(root, 'skills'), join(root, '.agents', 'skills')]
  const seenSkills = new Set()
  const skills = []
  for (const skillsDir of skillDirs) {
    if (!existsSync(skillsDir)) continue
    for (const d of readdirSync(skillsDir).sort()) {
      if (seenSkills.has(d)) continue
      const f = join(skillsDir, d, 'SKILL.md')
      if (!existsSync(f)) continue
      const front = readFileSync(f, 'utf8').match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
      const name = front.match(/^name:\s*(.+)$/m)?.[1].trim() ?? d
      seenSkills.add(d)
      skills.push({ name, about: firstSentence(front.match(/^description:\s*(.+)$/m)?.[1] ?? '') })
    }
  }
  skills.sort((a, b) => a.name.localeCompare(b.name))
  const binDir = join(root, 'campaign', 'bin')
  const scripts = existsSync(binDir) ? readdirSync(binDir).filter((f) => f.endsWith('.mjs')).sort().map((f) => {
    const line = readFileSync(join(binDir, f), 'utf8').split('\n').find((l) => l.startsWith('// ')) ?? ''
    return { path: `campaign/bin/${f}`, about: line.replace(/^\/\/\s*/, '').trim() }
  }) : []
  return { commands, mcpTools, browserTools, skills, scripts, ignored: ignoredList(root), tracked: trackedFiles(root) }
}

// The paths the intent must describe: each tracked child of each described folder.
function children(tracked, folder) {
  const pre = folder ? `${folder}/` : ''
  return [...new Set(tracked.filter((f) => f.startsWith(pre)).map((f) => f.slice(pre.length).split('/')[0]).map((c) => pre + c))]
}

const PATH_IN_TEXT = /(?:^|[\s,(])((?:campaign|hj|harness|model|plans|deliverables|lab|logs|state|worklog|skills|\.agents|\.claude)\/[^\s,()]*)/g

/** Every way the map has drifted from the repo, one plain line each. */
export function mapProblems(root, intent = loadIntent(root), facts = mapFacts(root)) {
  const out = []
  const ign = facts.ignored
  const kinds = intent.edit_kinds ?? {}
  const skip = new Set(intent.skip ?? [])
  for (const folder of intent.describe) {
    for (const c of children(facts.tracked, folder)) {
      if (!intent.paths[c] && !skip.has(c)) out.push(`\`${c}\` has no line in repo-map.json: say what it is for and how it may change, then hj map --write`)
    }
  }
  for (const [p, e] of Object.entries(intent.paths)) {
    if (!kinds[e.edit]) out.push(`\`${p}\`: the edit kind "${e.edit}" is not one of ${Object.keys(kinds).join(', ')}`)
    if (e.edit === 'local') {
      if (!isIgnored(root, p, ign)) out.push(`\`${p}\` is marked local but .gitignore does not keep it out of git`)
      continue
    }
    if (p !== PAGE && !existsSync(join(root, p))) out.push(`\`${p}\` is in repo-map.json but not there: remove its line or fix the path`)
    if (e.edit === 'generated') {
      if (!e.written_by) out.push(`\`${p}\` is generated but names no writer (written_by)`)
      else if (!existsSync(join(root, e.written_by))) out.push(`\`${p}\`: its writer ${e.written_by} is not there`)
      else if (!read(root, e.written_by).includes(basename(p))) out.push(`\`${p}\`: its writer ${e.written_by} does not name it any more; find what writes it now`)
    }
  }
  const cmds = new Set(facts.commands)
  for (const t of intent.tasks ?? []) {
    const text = `${t.reads ?? ''} ${t.writes ?? ''}`
    for (const [, c] of text.matchAll(/\bhj ([a-z][a-z-]*)/g)) if (!cmds.has(c)) out.push(`task "${t.task}" names hj ${c}, which is not an hj command`)
    for (const [, raw] of text.matchAll(PATH_IN_TEXT)) {
      const p = raw.replace(/<.*$/, '').replace(/[.:;]+$/, '').replace(/\/+$/, '')
      if (p && !existsSync(join(root, p)) && !isIgnored(root, p, ign)) out.push(`task "${t.task}" names ${p}, which is not there`)
    }
  }
  return out
}

function changeText(intent, e) {
  const rule = intent.edit_kinds?.[e.edit] ?? e.edit
  if (e.edit === 'generated') return `${rule} \`${e.written_by}\`${e.how ? `, ${e.how}` : ''}`
  return e.how ? `${rule}: ${e.how}` : rule
}

/** REPO-MAP.md as hj map writes it. */
export function renderMap(root, intent = loadIntent(root), facts = mapFacts(root)) {
  const L = []
  const row = (...c) => L.push(`| ${c.map(cell).join(' | ')} |`)
  L.push('# Repo map', '')
  L.push('<!-- generated by `hj map --write` from repo-map.json and the code; never edit this page by hand -->', '')
  L.push('Where everything is and how each part may change. This page is generated by `hj map --write`: what a path is for',
    'comes from `repo-map.json`, and the commands, tools, skills and scripts are read from the code. `hj map check` fails on',
    'any drift (the campaign tests run it), and `hj map where <path>` answers for one path. The rules are in `AGENTS.md`.', '')
  for (const folder of intent.describe) {
    const here = Object.entries(intent.paths).filter(([p]) => (folder ? p.startsWith(`${folder}/`) && !p.slice(folder.length + 1).includes('/') : !p.includes('/')))
    if (!here.length) continue
    L.push(folder ? `## Inside \`${folder}/\`` : '## Top level', '', '| Path | What it is | How it changes |', '|---|---|---|')
    for (const [p, e] of here) row(`\`${p}\``, e.what, changeText(intent, e))
    L.push('')
  }
  L.push('## Kept out of git', '', 'From `.gitignore`, with its own reason for each.', '', '| Pattern | Why |', '|---|---|')
  for (const i of facts.ignored) row(`\`${i.pattern}\``, i.why)
  L.push('', '## Which files a task touches', '', '| Task | Reads | Writes |', '|---|---|---|')
  for (const t of intent.tasks ?? []) row(t.task, t.reads, t.writes)
  L.push('', `## hj commands (${facts.commands.length})`, '', 'Run as `node hj/bin/hj.mjs <command>`, read from `hj/bin/hj.mjs`.', '', facts.commands.map((c) => `\`${c}\``).join(', '), '')
  L.push(`## hj MCP tools (${facts.mcpTools.length})`, '', 'The same work as MCP tools, read from `hj/bin/hj-mcp.mjs`.', '', '| Tool | What it does |', '|---|---|')
  for (const t of facts.mcpTools) row(`\`${t.name}\``, t.about)
  L.push('', `## Browser tools (${facts.browserTools.length})`, '', 'The HaxJobs browser, read from `harness/browser/lib/tools.mjs`.', '', '| Tool | What it does |', '|---|---|')
  for (const t of facts.browserTools) row(`\`${t.name}\``, t.about)
  L.push('', `## Skills (${facts.skills.length})`, '', 'Read from `skills/*/SKILL.md` (shipped for Hax) and `.agents/skills/*/SKILL.md` (developer skills).', '', '| Skill | When |', '|---|---|')
  for (const s of facts.skills) row(`\`${s.name}\``, s.about)
  L.push('', `## Campaign scripts (${facts.scripts.length})`, '', 'Read from the first comment of each file in `campaign/bin/`.', '', '| Script | What it does |', '|---|---|')
  for (const s of facts.scripts) row(`\`${s.path}\``, s.about)
  L.push('')
  return L.join('\n')
}

/** Writes REPO-MAP.md and returns the problems left (a page can be written while lines are still missing). */
export function writeMap(root) {
  const intent = loadIntent(root)
  const facts = mapFacts(root)
  writeFileSync(join(root, PAGE), renderMap(root, intent, facts))
  return { path: PAGE, problems: mapProblems(root, intent, facts) }
}

/** The check the tests, the brief and `hj map check` run. */
export function checkMap(root) {
  const intent = loadIntent(root)
  const facts = mapFacts(root)
  const problems = mapProblems(root, intent, facts)
  const stale = tryRead(root, PAGE) !== renderMap(root, intent, facts)
  if (stale) problems.push(`${PAGE} is stale: it differs from what the code and repo-map.json say now; run hj map --write`)
  return { ok: problems.length === 0, stale, problems }
}

/** What one path is for and how it may change: its own line, else the nearest folder's. */
export function where(root, path, intent = loadIntent(root)) {
  const p = cleanPath(path)
  let line = null
  for (let q = p; q; q = q.includes('/') ? q.slice(0, q.lastIndexOf('/')) : '') if (intent.paths[q]) { line = q; break }
  const inGit = !isIgnored(root, p)
  if (!line) return { path: p, line: null, what: null, edit: inGit ? null : 'local', rule: inGit ? 'no line in repo-map.json covers it' : intent.edit_kinds?.local ?? 'not in git', how: null, written_by: null, in_git: inGit }
  const e = intent.paths[line]
  return { path: p, line, what: e.what, edit: inGit ? e.edit : 'local', rule: intent.edit_kinds?.[inGit ? e.edit : 'local'] ?? e.edit, how: e.how ?? null, written_by: e.written_by ?? null, in_git: inGit }
}

export function asWhereText(r) {
  if (!r.line) return `${r.path}: ${r.rule}.`
  const by = r.written_by ? ` Written by ${r.written_by}.` : ''
  return `${r.path} (under ${r.line}): ${r.what}. How it changes: ${r.rule}${r.how ? `; ${r.how}` : ''}.${by}${r.in_git ? '' : ' Not in git.'}`
}
