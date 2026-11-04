#!/usr/bin/env node
// haxjobs-mcp: the hj tools as an MCP server over stdio (Plan 005 slice 5), so DeepSeek on
// DSH, Claude Code and any other harness call the same code. No dependencies: MCP over stdio
// is JSON-RPC 2.0, one message per line. Nothing here submits, sends or publishes.
// stdout carries protocol messages only; diagnostics go to stderr.
import { createInterface } from 'node:readline'
import { tmpdir } from 'node:os'
import { resolve, relative, isAbsolute, join } from 'node:path'
import { realpathSync } from 'node:fs'
import { findRoot, paths, modelRevision } from '../lib/root.mjs'
import { append, readLedger, inFlight, status, check } from '../lib/ledger.mjs'
import { pack } from '../lib/pack.mjs'
import { loadBank, answer } from '../lib/answer.mjs'
import { lint } from '../lib/lint.mjs'
import { usable } from '../lib/model.mjs'

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']
const APP_ID = '^\\d{4}-\\d{2}-\\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$'
const ENV_DRY = process.env.HJ_DRY_RUN === '1' // set for rehearsals: no tool writes to the campaign
const dryRun = { type: 'boolean', description: 'Rehearse: run every check and report what would happen, but write nothing to the campaign (always on when the server runs with HJ_DRY_RUN=1)' }
const appId = { type: 'string', pattern: APP_ID, description: 'Role id, YYYY-MM-DD-company-role, as in campaign/applications/' }

const TOOLS = [
  {
    name: 'ledger_add',
    description: 'Append one event to campaign/ledger.jsonl after checking it (targeting §7 events plus role/scored). Fills ts, campaign_id and model_revision. Refuses, and writes nothing, if a field is missing or wrong, or if it repeats the role\'s latest event. Never edits old lines.',
    inputSchema: { type: 'object', required: ['event', 'app_id', 'by', 'model'], properties: {
      event: { type: 'string', enum: ['role/scored', 'application/staged', 'application/submitted', 'outreach/sent', 'response/received', 'interview/scheduled', 'outcome/recorded', 'strategy/observed'] },
      app_id: appId,
      by: { type: 'string', enum: ['agent', 'owner'], description: '"owner" when logging something the owner did or reported' },
      model: { type: 'string', description: 'Your model id (for example deepseek-flash), or "owner" when by is owner' },
      fields: { type: 'object', description: 'The event\'s own fields, e.g. for role/scored: company, role, url, first_seen_at, verdict (APPLY/MAYBE/SKIP), score (0-100)' },
      dry_run: dryRun,
    } },
  },
  {
    name: 'ledger_status',
    description: 'Roles in the ledger: the latest event for each, APPLY or MAYBE roles past the 72-hour deadline and not sent, and those still open. Read-only.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'ledger_check',
    description: 'Check every ledger line against the event rules. Read-only; reports problems by line number.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'pack',
    description: 'Build the send files for one role: lint the outgoing text (cv, cover, answers, outreach above "Questions for owner"), then write send/ copies without claim tags, Word files, cv.html and a one-page CV PDF printed by Chrome. Stops before writing if lint fails. Use this instead of pandoc or Chrome commands.',
    inputSchema: { type: 'object', required: ['app_id'], properties: {
      app_id: appId,
      out: { type: 'string', description: 'Optional output folder inside the campaign or the temp folder; default the role\'s send/ folder' },
      pdf: { type: 'boolean', description: 'Make the PDF (default true)' },
      dry_run: { ...dryRun, description: 'Rehearse: build in a temp folder, report the files and PDF pages, then delete it (or leave them in out, if given). The role folder is not touched. Always on when the server runs with HJ_DRY_RUN=1' },
    } },
  },
  {
    name: 'answer',
    description: 'Find the answer-bank entry for an application form question and say what to do: fill it, draft it for the owner, prefill for the owner to re-check, or leave it blank. Pass the form\'s options for multiple-choice questions to get the option to pick.',
    inputSchema: { type: 'object', required: ['question'], properties: {
      question: { type: 'string' },
      options: { type: 'array', items: { type: 'string' }, description: 'The choices the form offers, if any' },
    } },
  },
  {
    name: 'lint',
    description: 'Lint campaign text: give app_id to lint a role\'s outgoing text, or files (paths inside the campaign or temp folder). Checks banned words, British spelling, em dashes, emoji, forbidden values, claim ids and numbers.',
    inputSchema: { type: 'object', properties: { app_id: appId, files: { type: 'array', items: { type: 'string' } } } },
  },
  {
    name: 'model_usable',
    description: 'The applicant-model claims that outgoing text may use (id, entity, field, value, usage note). The only source of facts about the applicant.',
    inputSchema: { type: 'object', properties: {} },
  },
]

class ToolError extends Error {}
const fail = (msg) => { throw new ToolError(msg) }
const checkApp = (a) => (typeof a === 'string' && new RegExp(APP_ID).test(a)) || fail(`app_id must look like YYYY-MM-DD-company-role, got ${JSON.stringify(a)}`)

const real = (p) => { try { return realpathSync(p) } catch { return resolve(p) } }
function inside(p, root) {
  const target = resolve(root, p)
  return [root, tmpdir()].some((base) => {
    const rel = relative(real(base), target)
    return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel))
  })
}

async function run(name, a = {}) {
  const root = findRoot()
  switch (name) {
    case 'ledger_add': {
      checkApp(a.app_id)
      const e = { ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'), event: a.event, app_id: a.app_id, campaign_id: 'c1',
        model_revision: modelRevision(root), by: a.by, model: a.model, ...(a.fields ?? {}) }
      const dry = ENV_DRY || a.dry_run === true
      try {
        const line = JSON.parse(append(paths(root).ledger, e, { dryRun: dry }))
        return dry ? { dry_run: true, would_add: line, note: 'passes every check; nothing written' } : { added: line }
      } catch (err) { fail(err.message) }
      break
    }
    case 'ledger_status': {
      const { events, bad } = readLedger(paths(root).ledger)
      return { in_flight: inFlight(events), ...status(events), unreadable_lines: bad }
    }
    case 'ledger_check': return check(paths(root).ledger)
    case 'pack': {
      checkApp(a.app_id)
      if (a.out !== undefined && !inside(a.out, root)) fail('out must be a folder inside the campaign folder or the temp folder')
      const r = await pack(a.app_id, { root, out: a.out === undefined ? undefined : resolve(root, a.out), pdf: a.pdf !== false, dryRun: ENV_DRY || a.dry_run === true })
      if (!r.ok) fail(`${r.error}${r.files?.length ? `\nFiles written so far: ${r.files.join(', ')}` : ''}`)
      return r
    }
    case 'answer':
      if (typeof a.question !== 'string' || !a.question.trim()) fail('question is required')
      return answer(loadBank(root), a.question, Array.isArray(a.options) ? a.options.map(String) : [])
    case 'lint': {
      let args
      if (a.app_id !== undefined) { checkApp(a.app_id); args = [a.app_id] }
      else if (Array.isArray(a.files) && a.files.length) {
        for (const f of a.files) if (!inside(f, root)) fail(`files must be inside the campaign folder or the temp folder: ${f}`)
        args = a.files.map((f) => resolve(root, f))
      } else fail('give app_id or files')
      const r = lint(root, args)
      if (!r.ok) fail(r.report)
      return r
    }
    case 'model_usable': return usable(root)
  }
  return undefined
}

const out = (m) => process.stdout.write(JSON.stringify(m) + '\n')
const reply = (id, result) => out({ jsonrpc: '2.0', id, result })
const error = (id, code, message) => out({ jsonrpc: '2.0', id, error: { code, message } })

async function handle(m) {
  if (!m || typeof m !== 'object' || m.jsonrpc !== '2.0' || typeof m.method !== 'string') {
    if (m && m.id !== undefined) error(m.id, -32600, 'invalid request')
    return
  }
  const isRequest = m.id !== undefined && m.id !== null
  switch (m.method) {
    case 'initialize': {
      const asked = m.params?.protocolVersion
      return reply(m.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'haxjobs-mcp', version: '0.1.0' },
        instructions: 'Campaign tools for Sam Okafor\'s job search (AGENTS.md). Use them instead of hand-written jq, pandoc or Chrome commands. Nothing here submits or sends anything.',
      })
    }
    case 'ping': return isRequest && reply(m.id, {})
    case 'tools/list': return reply(m.id, { tools: TOOLS })
    case 'tools/call': {
      const name = m.params?.name
      if (!TOOLS.some((t) => t.name === name)) return error(m.id, -32602, `unknown tool: ${name}`)
      try {
        const result = await run(name, m.params?.arguments ?? {})
        return reply(m.id, { content: [{ type: 'text', text: JSON.stringify(result, null, 1) }], isError: false })
      } catch (err) {
        if (!(err instanceof ToolError)) process.stderr.write(`haxjobs-mcp: ${name}: ${err.stack ?? err}\n`)
        return reply(m.id, { content: [{ type: 'text', text: `${name} refused: ${err.message}` }], isError: true })
      }
    }
    default:
      if (m.method.startsWith('notifications/')) return
      if (isRequest) error(m.id, -32601, `method not found: ${m.method}`)
  }
}

let pending = Promise.resolve()
createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  let msg
  try { msg = JSON.parse(line) } catch { error(null, -32700, 'parse error'); return }
  pending = pending.then(() => Promise.all((Array.isArray(msg) ? msg : [msg]).map(handle))).catch((err) => process.stderr.write(`haxjobs-mcp: ${err.stack ?? err}\n`))
})
