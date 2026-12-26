// creator-guard.mjs: the copy's own gate on tool calls (Plan 053b slice 5). Loaded only by creator-copy.mjs through
// the copy's patch, so a copy it can change has no browser, no mail, no sending and no write tool of its own. A write
// to a never path is refused with its never class named. The real write path for allowed copy changes is
// writeInCopy in creator-scope.mjs; this gate only refuses, and never writes.
import { classifyPath, readCopyMarker, rulesFor } from './creator-scope.mjs'
import { isAbsolute, resolve } from 'node:path'

export const name = 'creator-guard'

const WRITE_TOOLS = new Set(['write', 'edit', 'apply_patch', 'multi_edit', 'create_file', 'delete_file', 'move_file'])
const SHELL_TOOLS = new Set(['bash', 'pwsh', 'shell', 'terminal', 'run_shell', 'exec'])
const MAIL_TOOL = /^(?:mcp__hj__)?mail_/
const BROWSER_TOOL = /(?:^|__)browser(?:__|_|$)|mcp__browser/i

function targetsOf(tool, args = {}) {
  if (tool === 'write' || tool === 'edit' || tool === 'multi_edit' || tool === 'create_file' || tool === 'delete_file' || tool === 'move_file') {
    const value = args.file_path ?? args.path ?? args.target
    return typeof value === 'string' && value ? [value] : []
  }
  if (tool === 'apply_patch') {
    const text = String(args.input ?? args.patch ?? args.diff ?? args.content ?? '')
    const out = []
    for (const line of text.split('\n')) {
      const m = /^\*\*\* (?:Add|Update|Delete) File: (.+)$/.exec(line) ?? /^\*\*\* Move to: (.+)$/.exec(line)
      if (m) out.push(m[1].trim())
    }
    return out
  }
  return []
}

/**
 * Why a tool call is refused in the copy, or null when it may go on. A refusal names its rule, and for a path its
 * never class. Every write is refused in this slice: the copy starts with its write tools restricted.
 */
export function refusalForTool({ tool, args = {}, copyDir, workspace = null, runtime = null, home = null, appHome = null, liveDshHome = null, rules = rulesFor() } = {}) {
  const t = String(tool ?? '')
  if (!t) return { rule: 'unknown-tool', reason: 'Refused: the tool has no name' }
  if (MAIL_TOOL.test(t)) return { rule: 'no-mail', reason: 'Refused: this copy has no mail. Mail and its sign-in are stripped from it, and no mail tool may run.' }
  if (t === 'mcp__hj__op_run' && /^mail_/.test(String(args.name ?? args.op ?? ''))) return { rule: 'no-mail', reason: 'Refused: this copy has no mail, so a mail operation may not run.' }
  if (BROWSER_TOOL.test(t)) return { rule: 'no-browser', reason: 'Refused: this copy has no browser. Both browser rows are switched off in its patch.' }
  if (t === 'site_fill') return { rule: 'no-sending', reason: 'Refused: this copy has no sending. site_fill is switched off, so nothing can be filled or submitted.' }
  if (SHELL_TOOLS.has(t)) return { rule: 'no-shell', reason: 'Refused: this copy has no shell, so nothing can run a command.' }
  if (!WRITE_TOOLS.has(t)) return null
  const marker = readCopyMarker(copyDir)
  const context = { copyDir, marker, rules, runtime, home, appHome, liveDshHome }
  const targets = targetsOf(t, args)
  if (!targets.length) {
    return { rule: 'write-restricted', reason: `Refused: ${t} is a write tool, and this copy starts with its write tools restricted until the creator write path is used.` }
  }
  const base = workspace || copyDir
  const resolved = targets.map((value) => (isAbsolute(value) ? resolve(value) : resolve(base, value)))
  let restricted = null
  for (const target of resolved) {
    let where
    try { where = classifyPath(target, context) } catch (error) {
      return { rule: 'escape', reason: `Refused: ${error?.message ?? error}` }
    }
    if (where.kind === 'never') {
      return { rule: 'never-path', neverClass: where.neverClass, target, reason: `Refused: ${where.rel} is never Hax-editable (${where.why})` }
    }
    if (where.kind === 'escape') return { rule: 'escape', target, reason: `Refused: ${where.reason}` }
    if (where.kind === 'unknown' || !where.writable) return { rule: 'unknown-path', target, reason: `Refused: ${where.reason ?? 'the path cannot be classified'}` }
    if (!restricted) restricted = { rule: 'write-restricted', target, row: where.row, reason: `Refused: ${where.rel} may be changed only through the creator write path; this copy starts with its write tools restricted.` }
  }
  return restricted
}

/** The Cordis plugin: refuse at the tool boundary before any other tool runs. */
export function apply(ctx, config = {}) {
  const copyDir = config.copy ?? process.env.HAXJOBS_CREATOR_COPY
  if (!copyDir) throw new Error('creator-guard: the copy folder is needed, so a copy cannot start without its gate')
  const marker = readCopyMarker(copyDir)
  const rules = rulesFor()
  const env = process.env
  const base = {
    copyDir,
    rules,
    runtime: env.HAXJOBS_RUNTIME || null,
    home: env.HOME || null,
    appHome: env.HAXJOBS_HOME || null,
    liveDshHome: env.HAXJOBS_DSH_HOME || null,
    marker,
  }
  ctx.on('tools/pre-execute', async (exec, next) => {
    const workspace = config.workspace ?? exec.agent?.session?.header?.cwd ?? env.HAXJOBS_WORKSPACE ?? null
    const refusal = refusalForTool({ ...base, tool: exec.name, args: exec.arguments ?? {}, workspace })
    if (!refusal) return next()
    return { kind: 'deny', reason: refusal.reason }
  }, { prepend: true })
}
