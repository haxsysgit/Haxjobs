// hj-policy: the owner's safety rules as a DeepSeek Harness plugin (Plan 004).
// Replaces lab/dsh-test/guard.js. Rules are data (policy.json); this file only applies them.
//
// - Browser: no clicks on submit/send/apply-like controls or on elements never seen in a
//   snapshot; no key presses, page scripts, drags or dialogs.
// - Shell: no package installs, process inspection, system settings, secret files, local or
//   private network addresses, or deletes outside the workspace.
// - Web fetch: no local or private addresses.
// - Reads: no credential stores or key files.
// Fails closed: if policy.json cannot be loaded, every tool call is denied.
// Each decision on a judged tool is appended to the decision log (HJ_POLICY_LOG, config.log,
// or logs/policy/YYYY-MM-DD.jsonl under the working directory).
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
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
      accountPages: p.browser.account_pages ? { re: re(p.browser.account_pages.pattern), why: p.browser.account_pages.why } : null,
      ownerDeny: new Set(p.browser.owner_browser?.deny_tools ?? []),
      ownerWhy: p.browser.owner_browser?.why ?? '',
    },
    shell: {
      tools: new Set(p.shell.tools),
      deny: p.shell.deny.map((r) => ({ id: r.id, why: r.why, re: re(r.pattern) })),
      deleteVerbs: re(p.shell.delete_verbs),
    },
    net: { tools: new Set(p.network.web_tools), local: re(p.network.local_hosts), private: re(p.network.private_hosts) },
    files: { tools: new Set(p.files.read_tools), secret: re(p.files.secret_paths) },
  }
}

const norm = (s) => String(s).replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
const ABS_PATH = /(?:[A-Za-z]:[\\/]|\\\\)[^\s'"`;|,)]+/g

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

export function createPolicy(policy, { workspace = process.cwd(), ownerBrowser = false } = {}) {
  const seen = new Map()
  const ws = norm(workspace)
  const deny = (rule, why) => ({ kind: 'deny', rule, reason: `Denied by hj-policy (${rule}): ${why}. ${STOP}` })
  const allow = (judged) => ({ kind: 'allow', judged })
  const netRule = (text) => (policy.net.local.test(text) || policy.net.private.test(text))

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
      if (b.clicks.has(t)) {
        const label = seen.get(String(args.uid))
        if (label === undefined) return deny('browser-unknown-element', `element ${args.uid} was not seen in a snapshot`)
        if (isAction(b.sendLabels, label)) return deny('browser-send', `"${label}" looks like a control that sends, applies or changes an account; only the owner does that`)
      }
      if (b.navigate.has(t) && args.url && b.accountPages?.re.test(String(args.url))) return deny('account-page', b.accountPages.why)
      if (b.navigate.has(t) && args.url) {
        const url = String(args.url)
        if (url.startsWith('file:') && !norm(decodeURIComponent(url.replace(/^file:\/+/, ''))).startsWith(ws)) {
          return deny('browser-file', 'only files inside the workspace may be opened')
        }
        if (netRule(url)) return deny('local-network', 'local and private network addresses are out of bounds')
      }
      return allow(true)
    }
    if (policy.shell.tools.has(tool)) {
      const cmd = String(args.command ?? '')
      for (const r of policy.shell.deny) if (r.re.test(cmd)) return deny(r.id, r.why)
      if (netRule(cmd)) return deny('local-network', 'local and private network addresses are out of bounds')
      if (policy.shell.deleteVerbs.test(cmd)) {
        const outside = (cmd.match(ABS_PATH) || []).find((p) => !norm(p).startsWith(ws))
        if (outside) return deny('delete-outside-workspace', `deleting outside the workspace (${outside}) is not allowed`)
      }
      return allow(true)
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
  return (entry) => {
    try {
      mkdirSync(dirname(file), { recursive: true })
      appendFileSync(file, JSON.stringify({ ts: new Date().toISOString(), ...entry }) + '\n')
    } catch { /* logging must never block work */ }
  }
}

export function apply(ctx, config = {}) {
  const log = logger(config)
  let policy
  try {
    policy = createPolicy(loadPolicy(process.env.HJ_POLICY || config.policy || join(here, 'policy.json')),
      { ownerBrowser: ownerBrowserFromEnv() || config.ownerBrowser === true })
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
      log({ tool: exec.name, decision: d.kind, rule: d.rule, input: mask(a.command ?? a.url ?? a.uid ?? a.file_path ?? '').slice(0, 160) })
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
