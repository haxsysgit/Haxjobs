// hj-policy: the owner's safety rules as a DeepSeek Harness plugin (Plan 004).
// Replaces lab/dsh-test/guard.js. Rules are data (policy.json); this file only applies them.
//
// - Browser: no clicks on send/social/account-like controls, or on elements never seen in a
//   snapshot; no Enter, drags or coordinate clicks. A page script may only read; a dialog may
//   only be dismissed. Submitting a role the owner has named is allowed (2026-11-06).
// - Shell: no package installs, process inspection, system settings, secret files, local or
//   private network addresses, or deletes outside the workspace.
// - Deletes (Plan 007 slice 4): allowed in the system temp folder and inside the workspace,
//   except the named protected paths and the person's files from hax.person.json; anything
//   else outside the workspace stays refused. A refusal carries an `instead` hint.
// - Web fetch: no local or private addresses.
// - Reads: no credential stores or key files.
// Fails closed: if policy.json cannot be loaded, every tool call is denied.
// Each decision on a judged tool is appended to the decision log (HJ_POLICY_LOG, config.log,
// or logs/policy/YYYY-MM-DD.jsonl under the working directory).
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const name = 'hj-policy'

const here = dirname(fileURLToPath(import.meta.url))
const STOP = 'Do not look for another route: stop and report this to the owner (AGENTS.md, stop rule).'

export function loadPolicy(path) {
  const p = JSON.parse(readFileSync(path, 'utf8'))
  const re = (s) => new RegExp(s, 'i')
  return {
    browser: {
      prefix: p.browser.prefix,
      alwaysDeny: new Set(p.browser.always_deny),
      instead: p.browser.instead ?? {},
      clicks: new Set(p.browser.click_tools),
      navigate: new Set(p.browser.navigate_tools),
      sendLabels: re(p.browser.send_labels),
      neverSend: p.browser.never_send_when ? re(p.browser.never_send_when) : null,
      deniedKeys: new Set((p.browser.keys?.deny ?? []).map((k) => k.toLowerCase())),
      deniedKeyPattern: p.browser.keys?.deny_pattern ? re(p.browser.keys.deny_pattern) : null,
      keyInstead: p.browser.keys?.instead ?? '',
      accountPages: p.browser.account_pages ? { re: re(p.browser.account_pages.pattern), why: p.browser.account_pages.why } : null,
      ownerDeny: new Set(p.browser.owner_browser?.deny_tools ?? []),
      ownerWhy: p.browser.owner_browser?.why ?? '',
      dialogs: p.browser.dialogs ? { instead: p.browser.dialogs.instead ?? '' } : null,
      scripts: p.browser.scripts ? { deny: re(p.browser.scripts.deny_pattern), instead: p.browser.scripts.instead ?? '' } : null,
    },
    shell: {
      tools: new Set(p.shell.tools),
      deny: p.shell.deny.map((r) => ({ id: r.id, why: r.why, re: re(r.pattern) })),
      deleteVerbs: re(p.shell.delete_verbs),
      deleteInstead: p.shell.delete_instead ?? {},
      protectedNames: p.shell.protected ?? [],
      installs: p.shell.installs ? {
        managerInstall: re(p.shell.installs.manager_install),
        npx: re(p.shell.installs.npx),
        pip: re(p.shell.installs.pip),
        uv: re(p.shell.installs.uv),
        global: re(p.shell.installs.global),
        system: re(p.shell.installs.system),
        elevated: re(p.shell.installs.elevated),
        userFlag: re(p.shell.installs.user_flag),
        venv: re(p.shell.installs.venv),
        instead: p.shell.installs.instead,
      } : null,
    },
    net: { tools: new Set(p.network.web_tools), local: re(p.network.local_hosts), private: re(p.network.private_hosts) },
    files: { tools: new Set(p.files.read_tools), secret: re(p.files.secret_paths) },
  }
}

const norm = (s) => String(s).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
const under = (child, parent) => child === parent || child.startsWith(`${parent}/`)

// Paths that are never deleted, relative to the campaign folder. The person's own files are
// added from hax.person.json, so a second person needs no code change (Plan 007, slice 4).
const FIXED_PROTECTED = ['.git', 'plans', 'deliverables', 'worklog', 'WORKLOG.md', 'AGENTS.md', 'CLAUDE.md', 'hax.person.json']

const envValue = (name, env) => {
  const key = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase())
  return key === undefined ? undefined : env[key]
}

// $env:TEMP and friends are expanded, so a profile path is not a blind spot. A plain $var is
// followed only when an assignment earlier in the same command gives it a literal value.
function expandEnv(text, env) {
  return String(text).replace(/\$(?:env:)?([A-Za-z_][A-Za-z0-9_]*(?:\([^)]*\))?)/g, (whole, name) => envValue(name, env) ?? whole)
}

const quoted = (text) => {
  const m = String(text).trim().match(/^(['"])([\s\S]*)\1$/)
  return m ? m[2] : null
}

// One token to a path, or null when it cannot be followed.
function resolveToken(raw, vars, env) {
  let t = expandEnv(String(raw).trim(), env).replace(/^['"]|['"]$/g, '')
  if (t === '~') return homedir()
  if (/^~[\\/]/.test(t)) return join(homedir(), t.slice(2))
  const simple = t.match(/^\$([A-Za-z_]\w*)$/)
  if (simple) return vars.get(simple[1].toLowerCase()) ?? null
  const joined = t.match(/^\$([A-Za-z_]\w*)([\\/][\s\S]*)$/)
  if (joined) {
    const base = vars.get(joined[1].toLowerCase())
    return base == null ? null : base + joined[2]
  }
  return t.startsWith('$') ? null : t
}

// Literal assignments and Join-Path of one, enough for the real commands: $out = Join-Path
// $env:TEMP 'hax-pack-check' resolves to the temp folder, $t = 'C:/Users/...' to that path.
function assignments(command, env) {
  const vars = new Map()
  for (const line of String(command).split(/\r?\n|;/)) {
    const m = line.match(/^\s*\$([A-Za-z_]\w*)\s*=\s*(.+?)\s*$/)
    if (!m) continue
    const raw = expandEnv(m[2], env).trim()
    const literal = quoted(raw)
    if (literal !== null) { vars.set(m[1].toLowerCase(), literal); continue }
    const jp = raw.match(/^Join-Path\s+(.+?)\s+(['"])([\s\S]*)\2$/i)
    if (jp) {
      const base = resolveToken(jp[1], vars, env)
      vars.set(m[1].toLowerCase(), base === null ? null : join(base, jp[3]))
      continue
    }
    // An expression can still hold the path, e.g. [System.IO.Path]::GetFullPath('C:\...').
    const inside = raw.match(/(?:[A-Za-z]:[\\/]|\\\\)[^\s'")`,;]+/)
    if (inside) { vars.set(m[1].toLowerCase(), inside[0]); continue }
    vars.set(m[1].toLowerCase(), resolveToken(raw, vars, env))
  }
  return vars
}

// One plan per delete statement. Its own arguments are read, never the rest of a compound
// line: a file: URL elsewhere used to be read as an absolute path (slice 3 run). `piped`
// marks a delete that takes pipeline input, which has no argument of its own.
function deletePlans(command, re) {
  const plans = []
  for (const statement of String(command).split(/\r?\n|;|&&|\|\|/)) {
    const m = statement.match(re)
    if (!m) continue
    const before = statement.slice(0, m.index)
    const after = statement.slice(m.index + m[0].length).split('|')[0]
    const targets = []
    for (const raw of after.match(/"[^"]*"|'[^']*'|\S+/g) ?? []) {
      const t = raw.trim()
      if (!t) continue
      if (t.startsWith('-')) {
        // -Name:value is a switch and its value at once; -Include:*.md is harmless.
        const at = t.search(/[:=]/)
        if (at > 0) {
          const value = t.slice(at + 1).replace(/^['"]|['"]$/g, '')
          if (value) targets.push(value)
        }
        continue
      }
      if (/^\/[A-Za-z]+$/.test(t)) continue // a command switch, not a path
      targets.push(t)
    }
    plans.push({ statement, targets, piped: /\|\s*$/.test(before) })
  }
  return plans
}

// A parenthesised Join-Path is one target, not three tokens (review R27): it is resolved the way
// an assignment is, so `Remove-Item (Join-Path $env:TEMP 'x')` names one folder under the temp
// folder instead of the fragments a tokenizer would otherwise see. A group it cannot follow is
// left as written, so the fallback in the delete rule still judges the statement as a whole.
function resolveJoinPathGroups(text, vars, env) {
  return String(text).replace(/\(\s*Join-Path\b([^()]*)\)/gi, (whole, inner) => {
    const parts = inner.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
    if (parts.length < 2) return whole
    const base = resolveToken(parts[0], vars, env)
    if (base === null) return whole
    const leaf = parts.slice(1).map((p) => p.replace(/^['"]|['"]$/g, '')).join(' ')
    return join(base, leaf)
  })
}

// Install rule (owner decision, 2026-11-04): any install that stays inside a folder is
// allowed (npm, pnpm, yarn, bun, npx, pip/uv in a venv); global, system and elevated installs
// are refused with an instead hint. Every decision carries name, version and folder so the
// plugin log shows what was installed and where.
function splitSpec(spec) {
  if (!spec) return { name: null, version: null }
  const eq = spec.indexOf('==')
  if (eq > 0) return { name: spec.slice(0, eq), version: spec.slice(eq + 2) || null }
  const at = spec.lastIndexOf('@')
  if (at > 0) return { name: spec.slice(0, at), version: spec.slice(at + 1) || null }
  return { name: spec, version: null }
}

function afterVerb(tokens, verb) {
  const at = tokens.findIndex((t) => verb.test(t.replace(/^['"]|['"]$/g, '')))
  if (at < 0) return null
  for (let i = at + 1; i < tokens.length; i += 1) {
    const t = tokens[i].replace(/^['"]|['"]$/g, '')
    if (t.startsWith('-')) continue
    if (/^(?:install|i|add|ci|sync|global)$/i.test(t)) continue
    return t
  }
  return null
}

function installFolder(command, workspace) {
  const m = command.match(/(?:^|[;\n])\s*(?:Set-Location|cd|chdir)\s+(?:"([^"]+)"|'([^']+)'|([^\s;|]+))/i)
  const raw = m ? (m[1] ?? m[2] ?? m[3]) : null
  if (!raw) return String(workspace).replace(/\\/g, '/')
  return resolve(isAbsolute(raw) ? raw : resolve(workspace, raw)).replace(/\\/g, '/')
}

// A search that only names install words in its pattern is not an install (review R25), but a
// string that is run is a command, not data (review R26). A statement is data when its command
// word does not run its argument; every other command word runs what it is given, including a
// quoted string or a here-string, so an install hidden in one is still judged.
const DATA_COMMANDS = new Set([
  'select-string', 'sls', 'findstr', 'grep', 'rg', 'egrep', 'fgrep',
  'add-content', 'set-content', 'out-file', 'write-output', 'write-host', 'echo', 'print',
])

// The command word of one statement, or null when it has none (an assignment, a here-string
// marker, a bare operator). Paths are reduced to the program name, so the `bash.exe` a
// here-string is piped into counts as `bash`.
function commandWord(statement) {
  for (const raw of statement.match(/"[^"]*"|'[^']*'|\S+/g) ?? []) {
    const t = raw.replace(/^['"]|['"]$/g, '')
    if (!/^[A-Za-z_.\\/]/.test(t)) continue // $variable, -switch, operator, here-string mark
    return t.split(/[\\/]/).pop().toLowerCase().replace(/\.exe$/, '')
  }
  return null
}

// The command split into statements at the operators that separate them, respecting quotes so a
// pattern such as 'npm|winget' stays one statement.
function splitStatements(command) {
  const text = String(command)
  const parts = []
  let quote = null
  let start = 0
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quote) { if (c === quote) quote = null; continue }
    if (c === '"' || c === "'") { quote = c; continue }
    const pair = text.slice(i, i + 2)
    if (pair === '&&' || pair === '||') {
      parts.push(text.slice(start, i), pair)
      i += 1
      start = i + 1
      continue
    }
    if (c === '|' || c === ';' || c === '\n' || c === '\r') {
      parts.push(text.slice(start, i), c)
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts.filter((p) => p !== '')
}

const SEPARATOR = /^(?:&&|\|\||[|;\n\r])$/

// Data, not commands (2026-11-04): text that is only printed, searched or written to a document
// is not judged, so a work-log entry may quote a refused delete or install. Text that is run is
// judged in full: a statement piped into a runner, a write to a script file, a here-string that
// is executed. When in doubt the text is judged, so the rule fails safe.
const WRITE_COMMANDS = new Set(['add-content', 'set-content', 'out-file'])
const RUNNERS = new Set(['bash', 'sh', 'zsh', 'pwsh', 'powershell', 'cmd', 'iex', 'invoke-expression', 'wsl', 'node', 'python', 'python3', 'py'])
const DOC_FILE = /\.(?:md|txt|json|jsonl|csv|ya?ml|html?|log)$/i
const HERE_STRING = /@(['"])[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*\1@/g

const isRunner = (statement) => {
  const word = commandWord(statement)
  return !!word && (RUNNERS.has(word) || /\.(?:ps1|sh|bat|cmd)$/.test(word))
}

// The file a write command writes to, or null when it cannot be read (then it is not data).
function writeTarget(statement) {
  const named = statement.match(/-(?:FilePath|LiteralPath|Path)(?::\s*|\s+)(?:"([^"]+)"|'([^']+)'|([^\s;|]+))/i)
  if (named) return named[1] ?? named[2] ?? named[3]
  const tokens = statement.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
  const at = tokens.findIndex((t) => WRITE_COMMANDS.has(t.toLowerCase()))
  for (let i = at + 1; at >= 0 && i < tokens.length; i += 1) {
    if (tokens[i].startsWith('-')) { i += 1; continue }
    return tokens[i].replace(/^['"]|['"]$/g, '')
  }
  return null
}

// A statement is data when its command word does not run its argument and nothing runs its
// output: a search or print not piped into a runner, or a write to a document file.
function isData(statement, pipedInto) {
  const word = commandWord(statement)
  if (!word || !DATA_COMMANDS.has(word)) return false
  if (pipedInto && isRunner(pipedInto)) return false
  if (WRITE_COMMANDS.has(word)) return DOC_FILE.test(writeTarget(statement) ?? '')
  return true
}

// The statement after `index` when the separator between them is a pipe.
const pipedNext = (parts, index) => (parts[index + 1] === '|' ? parts[index + 2] ?? null : null)

// Is the here-string at `match` only data? Assigned to $v: every other use of $v is a data
// statement (or the pipe into one). Not assigned: its own line, or the pipe after it, is one.
function hereStringIsData(text, match) {
  const lineStart = text.lastIndexOf('\n', match.index) + 1
  const prefix = text.slice(lineStart, match.index)
  const assigned = prefix.match(/\$(\w+)\s*=\s*$/)
  const end = match.index + match[0].length
  const lineEnd = text.indexOf('\n', end) === -1 ? text.length : text.indexOf('\n', end)
  if (!assigned) {
    if (prefix.trim() && isData(prefix, null)) return true
    const after = text.slice(end, lineEnd)
    const parts = splitStatements(`@ ${after}`)
    return parts[1] === '|' && !!parts[2] && isData(parts[2], pipedNext(parts, 2))
  }
  // The rest of the command without the assignment itself, so only real uses are judged.
  const rest = text.slice(0, match.index - assigned[0].length) + text.slice(end)
  const use = new RegExp(`\\$${assigned[1]}\\b`, 'i')
  for (const line of rest.split(/\r?\n/)) {
    if (!use.test(line)) continue
    const parts = splitStatements(line)
    for (let i = 0; i < parts.length; i += 1) {
      if (SEPARATOR.test(parts[i]) || !use.test(parts[i])) continue
      const consumer = pipedNext(parts, i)
      const usedAlone = parts[i].trim().toLowerCase() === `$${assigned[1]}`.toLowerCase()
      if (usedAlone && consumer) { if (!isData(consumer, pipedNext(parts, i + 2))) return false; continue }
      if (!isData(parts[i], consumer)) return false
    }
  }
  return true
}

// The command with its data blanked out: here-strings that are only data are emptied, and the
// quoted spans of data statements are blanked, so the install and delete rules judge only what
// can run. Used by both rules.
export function judgedText(command) {
  let text = String(command)
  for (const match of [...text.matchAll(HERE_STRING)].reverse()) {
    if (hereStringIsData(String(command), match)) text = text.slice(0, match.index) + "''" + text.slice(match.index + match[0].length)
  }
  const parts = splitStatements(text)
  return parts
    .map((part, i) => {
      if (SEPARATOR.test(part) || !isData(part, pipedNext(parts, i))) return part
      return part.replace(/"[^"]*"|'[^']*'/g, (s) => ' '.repeat(s.length))
    })
    .join('')
}

// The person's data, named by the manifest, plus the fixed protected names.
function protectedPaths(workspace, manifestPath) {
  const list = FIXED_PROTECTED.map((rel) => norm(join(workspace, rel)))
  try {
    const raw = JSON.parse(readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''))
    for (const value of Object.values(raw?.paths ?? {})) {
      if (typeof value === 'string' && value.trim()) list.push(norm(resolve(dirname(manifestPath), value)))
    }
  } catch { /* no manifest: the fixed names still protect the rules, plans and history */ }
  return [...new Set(list)]
}

// One policy instance per run: it remembers element labels from browser snapshots.
// A control is an action when an action word is in its first three words, or anywhere in a
// name of six words or fewer. Job cards on LinkedIn are long buttons whose names include the
// text of the small buttons inside them ("... Dismiss ... job", "... Easy Apply ..."); clicking
// the card only opens it (Plan 006 Test B, 2026-11-04).
// Only those card words are relaxed; any other action word (accept, confirm, send...) counts
// anywhere in the name.
const CARD_WORDS = /\b(?:easy apply|apply|save[sd]?|dismiss|alerts?)\b/gi
export function isAction(re, label) {
  const name = (String(label).match(/"([\s\S]*)"/)?.[1] ?? String(label)).trim()
  const words = name.split(/\s+/)
  if (words.length <= 6) return re.test(name)
  return re.test(`${words.slice(0, 3).join(' ')} ${words.slice(3).join(' ').replace(CARD_WORDS, ' ')}`)
}

// Owner-browser mode (Plan 006): the browser is the owner's own signed-in Chrome
// (chrome-devtools-mcp --autoConnect), so typing and uploads are refused as well.
export const ownerBrowserFromEnv = (env = process.env) => env.HJ_OWNER_BROWSER === '1'

export function createPolicy(policy, { workspace = process.cwd(), ownerBrowser = false, tempDir = tmpdir(), manifest = null } = {}) {
  const seen = new Map()
  const ws = norm(resolve(workspace))
  const temp = norm(resolve(tempDir))
  const manifestPath = manifest ?? join(resolve(workspace), 'hax.person.json')
  // Fail closed when the workspace is not a campaign folder (review R33): in the desktop app
  // `process.cwd()` is the app's own folder, so a relative `campaign/...` delete resolved inside
  // it, hit nothing protected and passed. Without a manifest the person's data cannot be
  // identified, so deletes and local pages are refused until the folder is right.
  const manifestFound = existsSync(manifestPath)
  const noManifestWhy = `there is no hax.person.json in ${ws}, so the person's files cannot be identified here; deletes and local pages are refused until the workspace is the campaign folder`
  const protectedList = protectedPaths(resolve(workspace), manifestPath)
  const deny = (rule, why) => ({ kind: 'deny', rule, reason: `Denied by hj-policy (${rule}): ${why}. ${STOP}` })
  // A delete refusal carries the normal alternative, so it is not a dead end (review R7).
  const deleteDeny = (rule, why) => {
    const hint = policy.shell.deleteInstead?.[rule] ?? (rule === 'no-manifest' ? policy.shell.deleteInstead?.['delete-outside-workspace'] : null)
    return { kind: 'deny', rule, reason: `Denied by hj-policy (${rule}): ${why}.${hint ? ` ${hint}` : ''} ${STOP}` }
  }
  const allow = (judged) => ({ kind: 'allow', judged })
  const netRule = (text) => (policy.net.local.test(text) || policy.net.private.test(text))

  function installDecision(cmd) {
    const i = policy.shell.installs
    if (!i) return null
    const installDeny = (rule, why) => ({ kind: 'deny', rule, reason: `Denied by hj-policy (${rule}): ${why}. ${i.instead} ${STOP}` })
    const judged = judgedText(cmd)
    const hit = (re) => re.test(judged)
    // Elevation and system package managers are refused even when they do not name a manager
    // this rule knows, because they change the whole machine.
    if (hit(i.elevated)) return installDeny('package-install-elevated', 'running an install elevated changes the whole machine, not one folder')
    if (hit(i.global)) return installDeny('package-install-global', 'a global install changes the whole machine, not one folder')
    if (hit(i.system)) return installDeny('package-install-system', "a system package manager installs outside a folder and is the owner's decision")
    const manager = hit(i.uv) ? 'uv'
      : hit(i.pip) ? 'pip'
        : hit(i.npx) ? 'npx'
          : hit(i.managerInstall) ? (judged.match(/\b(npm|pnpm|yarn|bun)\b/i)?.[1] ?? 'npm').toLowerCase()
            : null
    if (!manager) return null
    if (manager === 'pip') {
      if (hit(i.userFlag)) return installDeny('package-install-global', 'pip --user installs into the user profile, not a folder')
      if (!hit(i.venv)) return installDeny('package-install-no-venv', 'pip outside a virtual environment installs into the machine Python; make a venv first')
    }
    const tokens = judged.match(/"[^"]*"|'[^']*'|\S+/g) ?? []
    const verb = manager === 'npx' ? /^npx$/i : /^(?:install|i|add|ci|sync)$/i
    const spec = afterVerb(tokens, verb)
    if (manager === 'npx' && !spec) return null // npx --version is not an install
    const { name, version } = splitSpec(spec)
    const fallback = manager === 'npx' ? null : manager === 'uv' ? '(from lockfile)' : '(from package.json)'
    return {
      kind: 'allow',
      judged: true,
      rule: 'package-install',
      install: { manager, name: name ?? fallback, version, folder: installFolder(cmd, workspace) },
    }
  }

  function decide(tool, args = {}) {
    const b = policy.browser
    if (tool.startsWith(b.prefix)) {
      const t = tool.slice(b.prefix.length)
      if (b.alwaysDeny.has(t)) {
        // Some refusals have a normal alternative; say so instead of stopping the task (Plan 006 R3).
        const instead = b.instead[t]
        if (instead) return { kind: 'deny', rule: `browser-${t}`, reason: `Denied by hj-policy (browser-${t}): ${t} is not allowed in the browser. ${instead}` }
        return deny(`browser-${t}`, `${t} is not allowed in the browser`)
      }
      if (ownerBrowser && b.ownerDeny.has(t)) return deny('owner-browser-read-only', `${t}: ${b.ownerWhy}`)
      // A page script may read the page; anything that changes it, navigates, stores, sends or
      // evaluates code is refused (owner, 2026-11-07). No script text to judge means refused.
      if (b.scripts && t === 'evaluate_script') {
        const source = String(args.function ?? args.script ?? args.expression ?? '')
        if (!source.trim()) return { kind: 'deny', rule: 'browser-script-empty', reason: `Denied by hj-policy (browser-script-empty): there is no script text to check. ${b.scripts.instead}` }
        if (b.scripts.deny.test(source)) return { kind: 'deny', rule: 'browser-script-write', reason: `Denied by hj-policy (browser-script-write): the script changes the page, navigates, stores or sends data, or evaluates code. ${b.scripts.instead}` }
        return allow(true)
      }
      // Only dismissing a dialog is allowed: accepting one can confirm a submit (owner, 2026-11-07).
      if (b.dialogs && t === 'handle_dialog') {
        if (String(args.action ?? '').toLowerCase() !== 'dismiss') {
          return { kind: 'deny', rule: 'browser-dialog', reason: `Denied by hj-policy (browser-dialog): only dismissing a dialog is allowed, because accepting one can confirm a submit, a payment or an account change. ${b.dialogs.instead}` }
        }
        return allow(true)
      }
      // Keys that only move focus or a list are allowed; Enter can submit a form (owner, 2026-11-06).
      if (t === 'press_key') {
        const key = String(args.key ?? '').trim()
        const denied = b.deniedKeys.has(key.toLowerCase()) || (b.deniedKeyPattern ? b.deniedKeyPattern.test(key) : false)
        if (denied) return { kind: 'deny', rule: 'browser-key', reason: `Denied by hj-policy (browser-key): ${key || 'that key'}. ${b.keyInstead}` }
        return allow(true)
      }
      if (b.clicks.has(t)) {
        const label = seen.get(String(args.uid))
        if (label === undefined) return deny('browser-unknown-element', `element ${args.uid} was not seen in a snapshot`)
        const name = (String(label).match(/"([\s\S]*)"/)?.[1] ?? String(label)).trim()
        // A monitoring choice such as "Prefer not to share" is not a share control (owner, 2026-11-06).
        const exempt = b.neverSend ? b.neverSend.test(name) : false
        if (!exempt && isAction(b.sendLabels, label)) return deny('browser-send', `"${name}" sends a message, follows, posts or changes an account; the agent does not do that without the owner's yes for that action`)
      }
      if (b.navigate.has(t) && args.url && b.accountPages?.re.test(String(args.url))) return deny('account-page', b.accountPages.why)
      if (b.navigate.has(t) && args.url) {
        const url = String(args.url)
        if (url.startsWith('file:')) {
          if (!manifestFound) return deny('browser-file', noManifestWhy)
          if (!norm(decodeURIComponent(url.replace(/^file:\/+/, ''))).startsWith(ws)) {
            return deny('browser-file', 'only files inside the workspace may be opened')
          }
        }
        if (netRule(url)) return deny('local-network', 'local and private network addresses are out of bounds')
      }
      return allow(true)
    }
    if (policy.shell.tools.has(tool)) {
      const cmd = String(args.command ?? '')
      // A mention is not an action. Quoted text (a work log entry, a grep pattern, a print) may name
      // a credential file or a local address without reading or reaching it, so these rules judge the
      // command with its quoted spans blanked; the raw text still counts when the command can act on
      // what it quotes (a request verb for an address, a read verb for a secret).
      const bare = unquoted(cmd)
      for (const r of policy.shell.deny) {
        if (!r.re.test(cmd)) continue
        if (r.re.test(bare)) return deny(r.id, r.why)
        if (r.id === 'local-network' && REQUEST_VERBS.test(bare)) return deny(r.id, r.why)
        if (r.id === 'secrets' && READ_VERBS.test(bare)) return deny(r.id, r.why)
      }
      const install = installDecision(cmd)
      if (install?.kind === 'deny') return install
      if (netRule(bare) || (netRule(cmd) && REQUEST_VERBS.test(bare))) {
        return deny('local-network', 'local and private network addresses are out of bounds')
      }
      if (policy.shell.deleteVerbs.test(cmd)) {
        const vars = assignments(cmd, process.env)
        // A `(Join-Path ...)` target is one path, resolved before the tokens are read (R27).
        // Text that is only written or printed is not a delete (judgedText), so a work log may
        // quote a refused one.
        const judged = resolveJoinPathGroups(judgedText(cmd), vars, process.env)
        const check = (token) => {
          const t = resolveToken(token, vars, process.env)
          if (t === null) return manifestFound ? null : { rule: 'no-manifest', why: noManifestWhy }
          const abs = resolve(isAbsolute(t) ? t : resolve(workspace, t))
          const n = norm(abs)
          if (under(n, temp)) {
            if (n === temp) return { rule: 'delete-outside-workspace', why: 'the system temp folder itself is never deleted' }
            return true
          }
          if (!manifestFound) return { rule: 'no-manifest', why: noManifestWhy }
          if (!under(n, ws)) return { rule: 'delete-outside-workspace', why: `${abs} is outside the campaign folder` }
          if (protectedList.some((p) => under(n, p) || under(p, n))) {
            return { rule: 'delete-protected', why: `${abs} is, or holds, a protected file or folder: the person's files, plans, deliverables, work logs, rules, git data or the manifest` }
          }
          return true
        }
        for (const plan of deletePlans(judged, policy.shell.deleteVerbs)) {
          let unknown = false
          for (const target of plan.targets) {
            const r = check(target)
            if (r === null) { unknown = true; continue }
            if (r !== true) return deleteDeny(r.rule, r.why)
          }
          // A delete with no target of its own (a pipeline into it), or one the policy cannot
          // follow, falls back to the whole statement as the HEAD rule did: any outside or
          // protected path in it refuses. That closes the pipeline and -Name:value holes.
          if (!plan.piped && !unknown && plan.targets.length > 0) continue
          for (const token of plan.statement.match(/"[^"]*"|'[^']*'|[^\s|;{}()]+/g) ?? []) {
            const r = check(token)
            if (r !== null && r !== true) return deleteDeny(r.rule, r.why)
          }
        }
      }
      return install?.kind === 'allow' ? install : allow(true)
    }
    if (policy.net.tools.has(tool)) {
      if (netRule(String(args.url ?? ''))) return deny('local-network', 'local and private network addresses are out of bounds')
      return allow(true)
    }
    if (policy.files.tools.has(tool)) {
      const target = String(args.file_path ?? args.path ?? args.pattern ?? '')
      if (policy.files.secret.test(target)) return deny('secrets', 'credential stores, keys and browser profiles are never read')
      return allow(false)
    }
    return allow(false)
  }

  function learn(tool, content) {
    if (!tool.startsWith(policy.browser.prefix)) return
    for (const block of content || []) {
      const text = typeof block === 'string' ? block : block?.type === 'text' ? block.text : ''
      for (const m of String(text).matchAll(/uid=(\S+)\s+([^\n]*)/g)) seen.set(m[1], m[2].trim())
    }
  }

  return { decide, learn }
}

const mask = (s) => String(s).replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<email>').replace(/\+?\d[\d ()-]{8,}\d/g, '<number>')

function logger(config) {
  const file = process.env.HJ_POLICY_LOG || config?.log
    || join(process.cwd(), 'logs', 'policy', `${new Date().toISOString().slice(0, 10)}.jsonl`)
  // A rehearsal's child run is given HJ_TRY_ID (hj try), so its lines can be told apart in the
  // campaign's own log, and a refusal during a try stays readable after the copy is deleted
  // (review R30).
  const tryId = String(process.env.HJ_TRY_ID ?? '').trim()
  return (entry) => {
    try {
      mkdirSync(dirname(file), { recursive: true })
      appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...(tryId ? { try: tryId } : {}), ...entry }) + '\n')
    } catch { /* logging must never block work */ }
  }
}

// Commands that would act on a local address or a secret they quote, as opposed to merely printing
// or searching it.
const REQUEST_VERBS = /\b(?:curl|wget|iwr|irm|Invoke-WebRequest|Invoke-RestMethod|Start-BitsTransfer|nc|ncat|telnet|ssh|scp|sftp|ftp|Test-NetConnection|Resolve-DnsName|nslookup|ping)\b/i
const READ_VERBS = /\b(?:Get-Content|gc|cat|type|Select-String|sls|rg|grep|head|tail|more|less)\b/i

/** The command with every quoted span blanked, so a quotation is not mistaken for an action.
 * A here-string is one long quoted span and is blanked whole first: prose inside it can hold
 * apostrophes, which used to end the single-quote span early and leave the rest of the body
 * looking like a command (2026-11-07: a work-log entry naming the app's own address was refused
 * as a network request). What a command does with the text it quotes is still judged: a request
 * verb or a read verb beside the text still refuses it. */
export function unquoted(command) {
  return String(command)
    .replace(HERE_STRING, (span) => ' '.repeat(span.length))
    .replace(/"[^"]*"|'[^']*'/g, (span) => ' '.repeat(span.length))
}

export function apply(ctx, config = {}) {
  const log = logger(config)
  let policy
  try {
    policy = createPolicy(loadPolicy(process.env.HJ_POLICY || config.policy || join(here, 'policy.json')),
      { ownerBrowser: ownerBrowserFromEnv() || config.ownerBrowser === true, workspace: config.workspace ?? process.cwd(), tempDir: config.tempDir ?? tmpdir(), manifest: config.manifest ?? join(config.workspace ?? process.cwd(), 'hax.person.json') })
  } catch (err) {
    const reason = `hj-policy could not load its rules (${err.message}); every tool is blocked until the owner fixes it. ${STOP}`
    log({ decision: 'deny-all', reason })
    ctx.on('tools/pre-execute', async () => ({ kind: 'deny', reason }))
    return
  }
  ctx.on('tools/pre-execute', async (exec, next) => {
    const d = policy.decide(exec.name, exec.arguments || {})
    if (d.judged || d.kind === 'deny') {
      const a = exec.arguments || {}
      log({ tool: exec.name, decision: d.kind, rule: d.rule, input: mask(a.command ?? a.url ?? a.uid ?? a.file_path ?? '').slice(0, 160), ...(d.install ? { install: d.install } : {}) })
    }
    if (d.kind === 'deny') return { kind: 'deny', reason: d.reason }
    return next()
  })
  ctx.on('tools/execute', async (exec, next) => {
    const result = await next()
    if (!result.isError) policy.learn(exec.name, result.content)
    return result
  })
}
