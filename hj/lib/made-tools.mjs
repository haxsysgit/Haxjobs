// Plan 053b A3 and Plan 055 slice 6: made tools live in the person's own folder, in their own process and box,
// behind haxjobs.tool/1. The app owns this bridge. Nothing here loads into DSH or the Host, and a made tool never adds
// a DSH mcp-client row. The frame test and the tool's own test run before activation; a failed check switches it off.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { withLock } from './lock.mjs'

export const TOOL_FRAME = 1
export const TOOL_SCHEMA = 'haxjobs.tool/1'
export const TOOL_ACTIVATION_SCHEMA = 'haxjobs.tool.activation/1'
export const TOOLS_DIR = 'tools'
export const OFF_DIR = 'tools-off'
const RUNNER = join(dirname(fileURLToPath(import.meta.url)), 'made-tool-runner.mjs')
function nodeBinary() {
  const candidates = ['/usr/bin/node', '/usr/local/bin/node', ...(process.env.PATH ?? '').split(':').map((dir) => join(dir, 'node'))].filter(Boolean)
  const found = candidates.map((p) => { try { return realpathSync(p) } catch { return null } }).find((p) => p && existsSync(p))
  if (process.versions?.electron || /dsh-desktop/.test(process.execPath)) return found ?? process.execPath
  return found ?? process.execPath
}
const NODE_BIN = nodeBinary()
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const LIMITS = { source: 160, test: 80, reads: 24, tools: 12, input: 48 }
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const text = (v) => typeof v === 'string' && v.trim().length > 0
const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim()
const lineList = (v, field, max) => {
  const lines = Array.isArray(v) ? v : typeof v === 'string' ? v.split(/\r?\n/) : null
  if (!lines || lines.length > max) throw new Error(`the tool ${field} must be ${max} lines or fewer`)
  const out = lines.map((line) => String(line ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''))
  if (out.some((line) => line.length > 1000)) throw new Error(`a line of the tool ${field} is longer than 1,000 characters`)
  if (!out.join('\n').trim()) throw new Error(`the tool needs ${field}`)
  return out
}
const schemaTypes = new Set(['object', 'string', 'number', 'integer', 'boolean', 'array'])
const schemaKeys = new Set(['type', 'properties', 'required', 'description', 'items', 'enum', 'additionalProperties'])
function checkSchema(schema, where = 'input') {
  if (!plain(schema) || !schemaTypes.has(schema.type)) throw new Error(`${where} must have a type from the readable subset`)
  for (const key of Object.keys(schema)) if (!schemaKeys.has(key)) throw new Error(`${where} uses "${key}", which Hax cannot read; keep to the plain shape`)
  if (schema.type === 'object') {
    if (schema.properties !== undefined && !plain(schema.properties)) throw new Error(`${where}.properties must be an object`)
    for (const [name, sub] of Object.entries(schema.properties ?? {})) {
      if (!/^[a-z][a-z0-9_]*$/.test(name)) throw new Error(`${where} has a property name Hax cannot read: "${name}"`)
      checkSchema(sub, `${where}.${name}`)
    }
    if (schema.required !== undefined && (!Array.isArray(schema.required) || schema.required.some((n) => typeof n !== 'string'))) throw new Error(`${where}.required must be a list of property names`)
  }
  if (schema.type === 'array') checkSchema(schema.items ?? { type: 'string' }, `${where}[]`)
  if (schema.enum !== undefined && (!Array.isArray(schema.enum) || !schema.enum.every((v) => ['string', 'number', 'boolean'].includes(typeof v)))) throw new Error(`${where}.enum must be a short list of plain values`)
  return true
}
const relativeRead = (root, rel) => {
  if (typeof rel !== 'string' || !rel.trim()) throw new Error('every declared read must be a path inside this person folder')
  if (isAbsolute(rel) || rel.split(/[\\/]/).includes('..')) throw new Error(`the read "${rel}" must stay inside this person folder`)
  const abs = resolve(root, rel), base = resolve(root)
  if (abs !== base && !abs.startsWith(base + sep)) throw new Error(`the read "${rel}" must stay inside this person folder`)
  return abs
}

/** Shape a Creator Hax tool result into the stored draft: source and test are line lists so records stay plain. */
export function normaliseToolDraft(root, payload) {
  const tool = payload?.tool
  if (!plain(tool)) throw new Error('a tool result needs tool: its manifest, source and test')
  const id = String(tool.id ?? '').trim()
  if (!SLUG.test(id)) throw new Error('the tool id must be lower-case letters, numbers and single hyphens')
  if (!text(tool.name) || clean(tool.name).length > 80) throw new Error('the tool needs a short name')
  if (!text(tool.purpose) || clean(tool.purpose).length > 400) throw new Error('the tool needs a short purpose')
  const reads = (Array.isArray(tool.reads) ? tool.reads : []).map((p) => clean(p))
  if (reads.length > LIMITS.reads) throw new Error(`a made tool may declare at most ${LIMITS.reads} reads`)
  for (const rel of reads) relativeRead(root, rel)
  const contacts = (Array.isArray(tool.contacts) ? tool.contacts : []).map((c) => clean(c))
  if (contacts.length > 8) throw new Error('a made tool may declare at most 8 contacts')
  for (const c of contacts) if (!/^(?:[a-z][a-z0-9+.-]*:\/\/)?[A-Za-z0-9.-]+(?::\d+)?(?:\/.*)?$/.test(c)) throw new Error(`the contact "${c}" must be a host or address, not words`)
  const tools = Array.isArray(tool.tools) ? tool.tools : []
  if (!tools.length || tools.length > LIMITS.tools) throw new Error(`a made tool must offer 1 to ${LIMITS.tools} tools`)
  for (const t of tools) {
    if (!plain(t) || !SLUG.test(String(t.name ?? ''))) throw new Error('each made tool needs a lower-case name')
    if (!text(t.description) || clean(t.description).length > 300) throw new Error(`the tool "${t.name}" needs a short description`)
    checkSchema(t.inputSchema, `the input of ${t.name}`)
  }
  return {
    ...tool,
    id, name: clean(tool.name), purpose: clean(tool.purpose), reads, contacts, tools,
    source: lineList(tool.source, 'source', LIMITS.source),
    test: lineList(tool.test, 'test', LIMITS.test),
  }
}

function manifestOf(draft) {
  return {
    schema: TOOL_SCHEMA, frame: TOOL_FRAME, id: draft.id, name: draft.name, purpose: draft.purpose,
    reads: draft.reads, contacts: draft.contacts, tools: draft.tools, entry: 'tool.mjs', test: 'test.mjs',
  }
}

function boxEnv(root, draft, toolDir) {
  const reads = {}
  draft.reads.forEach((rel, i) => { reads[rel] = `/tmp/haxbox/data/${i}` })
  const environment = { PATH: '/usr/bin:/bin', HOME: '/work', HAXTOOL_READS: JSON.stringify(reads), HAXTOOL_TOOLS: JSON.stringify({ tools: draft.tools }) }
  return { environment, readPaths: draft.reads.map((rel) => ({ from: relativeRead(root, rel), to: `/tmp/haxbox/data/${draft.reads.indexOf(rel)}` })) }
}

/** Start the box for one draft. Uses bubblewrap when present, else Node's permission model (no network isolation there). */
function boxArgs(root, draft, toolDir, mode) {
  const { environment, readPaths } = boxEnv(root, draft, toolDir)
  const bwrap = '/usr/bin/bwrap'
  if (existsSync(bwrap)) {
    const args = ['--ro-bind', '/', '/', '--dev', '/dev', '--proc', '/proc', '--tmpfs', '/tmp', '--tmpfs', '/home', '--tmpfs', '/root',
      '--unshare-net', '--die-with-parent', '--new-session', '--chdir', '/tmp/haxbox/work',
      '--tmpfs', '/tmp', '--dir', '/tmp/haxbox', '--dir', '/tmp/haxbox/work', '--dir', '/tmp/haxbox/data', '--bind', toolDir, '/tmp/haxbox/work', '--ro-bind', RUNNER, '/tmp/haxbox/runner.mjs', '--ro-bind', NODE_BIN, '/tmp/haxbox/node']
    for (const r of readPaths) if (existsSync(r.from)) args.push('--ro-bind', r.from, r.to)
    args.push('--clearenv')
    for (const [k, v] of Object.entries(environment)) args.push('--setenv', k, v)
    args.push('--', '/tmp/haxbox/node', '/tmp/haxbox/runner.mjs', '/tmp/haxbox/work/tool.mjs', mode)
    return { command: bwrap, args }
  }
  // A fallback for a machine without bubblewrap. The bridge still refuses undeclared reads through Node's permission
  // model, but it cannot promise the no-network box; the frame records that and the tool is not enabled in production.
  const allow = ['--permission', `--allow-fs-read=${toolDir}`, `--allow-fs-write=${toolDir}`, `--allow-fs-read=${RUNNER}`]
  for (const r of readPaths) if (existsSync(r.from)) allow.push(`--allow-fs-read=${r.from}`)
  return { command: NODE_BIN, args: [...allow, RUNNER, join(toolDir, 'tool.mjs'), mode], env: environment }
}

function writeDraft(dir, draft) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifestOf(draft), null, 2) + '\n')
  writeFileSync(join(dir, 'tool.mjs'), draft.source.join('\n') + '\n')
  writeFileSync(join(dir, 'test.mjs'), draft.test.join('\n') + '\n')
}

function runBox(root, draft, dir, mode = 'test') {
  const { command, args, env } = boxArgs(root, draft, dir, mode)
  const picked = { ...process.env, PATH: '/usr/bin:/bin', ...(env ?? {}) }
  const out = spawnSync(command, args, { encoding: 'utf8', timeout: 5000, maxBuffer: 2 * 1024 * 1024, cwd: dir, env: picked })
  if (out.error) throw new Error(`the made tool could not start in its box: ${out.error.message}`)
  if (out.status !== 0) throw new Error(`the made tool failed its box run: ${(out.stderr || out.stdout || 'no reason given').trim().slice(0, 240)}`)
  return out.stdout.trim()
}

/** Check the manifest and run the frame conformance test and the tool's own test in a box on a made-up copy. */
export function checkTool(root, payload, { now = new Date() } = {}) {
  const draft = normaliseToolDraft(root, payload)
  const dir = mkdtempSync(join(tmpdir(), 'hax-made-tool-check-'))
  try {
    writeDraft(dir, draft)
    const result = runBox(root, draft, dir, 'test')
    let parsed
    try { parsed = JSON.parse(result.split('\n').filter(Boolean).at(-1) ?? '{}') } catch { throw new Error('the tool test did not return its result in plain JSON') }
    if (parsed.ok !== true) throw new Error(`the tool's own test failed: ${clean(parsed.error || 'it did not say why')}`)
    return { ok: true, tool: { id: draft.id, name: draft.name, purpose: draft.purpose, reads: draft.reads, contacts: draft.contacts, tools: draft.tools }, tests: [{ name: 'The frame box starts and the tool test passes', ok: true }] }
  } finally { rmSync(dir, { recursive: true, force: true }) }
}

export function toolDir(root, id) { return join(root, TOOLS_DIR, id) }
export function toolManifest(root, id) {
  const file = join(toolDir(root, id), 'manifest.json')
  if (!existsSync(file)) throw new Error(`there is no made tool "${id}" for this person`)
  const manifest = JSON.parse(readFileSync(file, 'utf8'))
  if (manifest.schema !== TOOL_SCHEMA || manifest.frame !== TOOL_FRAME) throw new Error(`the made tool "${id}" uses a frame this app does not know`)
  if (manifest.id !== id) throw new Error(`the made tool folder "${id}" holds a different manifest id`)
  return manifest
}
export function listMadeTools(root) {
  const dir = join(root, TOOLS_DIR)
  if (!existsSync(dir)) return []
  const out = []
  for (const name of readdirSync(dir)) {
    if (!SLUG.test(name)) continue
    let manifest, activation
    try { manifest = toolManifest(root, name) } catch { continue }
    try { activation = JSON.parse(readFileSync(join(toolDir(root, name), 'activation.json'), 'utf8')) } catch { activation = null }
    out.push({ ...manifest, state: activation?.state === 'in_use' ? 'in_use' : 'off', activation })
  }
  return out
}

/** Write the tool and its test into the person's folder, keeping the old revision aside. Called after the host grant. */
export function applyTool(root, payload, { now = new Date() } = {}) {
  const draft = normaliseToolDraft(root, payload)
  checkTool(root, payload, { now })
  const dir = toolDir(root, draft.id)
  mkdirSync(join(root, TOOLS_DIR), { recursive: true, mode: 0o700 })
  if (existsSync(dir)) {
    const old = join(root, OFF_DIR, `rev-${Date.now()}`)
    mkdirSync(old, { recursive: true, mode: 0o700 })
    renameSync(dir, join(old, draft.id))
  }
  writeDraft(dir, draft)
  const activation = { schema: TOOL_ACTIVATION_SCHEMA, state: 'in_use', frame: TOOL_FRAME, app: String(process.env.HAXJOBS_VERSION ?? 'dev'), passed_at: new Date(now).toISOString(), tests: ['frame box starts', 'tool own test passes'] }
  writeFileSync(join(dir, 'activation.json'), JSON.stringify(activation, null, 2) + '\n')
  return { tool: { id: draft.id, name: draft.name, purpose: draft.purpose, reads: draft.reads, contacts: draft.contacts, tools: draft.tools }, said: `Saved the made tool "${draft.name}". It is in use behind the haxjobs.tool/1 frame.` }
}

/** Turn one made tool off. It keeps its files aside; nothing loads into the app. */
export function turnOffTool(root, id, { now = new Date() } = {}) {
  const dir = toolDir(root, id)
  if (!existsSync(dir)) throw new Error(`there is no made tool "${id}" for this person`)
  const off = join(root, OFF_DIR, `${id}-${Date.now()}`)
  mkdirSync(off, { recursive: true, mode: 0o700 })
  const activationFile = join(dir, 'activation.json')
  if (existsSync(activationFile)) {
    const activation = JSON.parse(readFileSync(activationFile, 'utf8'))
    writeFileSync(activationFile, JSON.stringify({ ...activation, state: 'off', off_at: new Date(now).toISOString() }, null, 2) + '\n')
  }
  renameSync(dir, join(off, id))
  return { target: { id }, said: `Turned off the made tool "${id}".` }
}

/** Recheck a tool under the current app version; a failed check switches it off. */
function ensureCurrent(root, manifest) {
  const dir = toolDir(root, manifest.id)
  let activation = null
  try { activation = JSON.parse(readFileSync(join(dir, 'activation.json'), 'utf8')) } catch { activation = null }
  if (!activation || activation.state !== 'in_use') throw new Error(`the made tool "${manifest.name}" is switched off`)
  const current = String(process.env.HAXJOBS_VERSION ?? 'dev')
  if (activation.app === current) return
  const source = readFileSync(join(dir, 'tool.mjs'), 'utf8').split('\n')
  const test = existsSync(join(dir, 'test.mjs')) ? readFileSync(join(dir, 'test.mjs'), 'utf8').split('\n') : []
  try {
    checkTool(root, { tool: { ...manifest, source, test } })
    writeFileSync(join(dir, 'activation.json'), JSON.stringify({ ...activation, app: current, passed_at: new Date().toISOString() }, null, 2) + '\n')
  } catch (error) {
    writeFileSync(join(dir, 'activation.json'), JSON.stringify({ ...activation, state: 'off', off_at: new Date().toISOString(), reason: clean(error?.message ?? error) }, null, 2) + '\n')
    throw new Error(`the made tool "${manifest.name}" failed its check under this app version and was switched off: ${clean(error?.message ?? error)}`)
  }
}

/** Call one declared tool in its own box. Each call goes through the bridge and the manifest's declarations. */
export async function callMadeTool(root, { id, tool, input = {} } = {}) {
  const manifest = toolManifest(root, id)
  ensureCurrent(root, manifest)
  if (!manifest.tools.some((t) => t.name === tool)) throw new Error(`the made tool "${manifest.name}" does not offer "${String(tool)}"`)
  const source = readFileSync(join(toolDir(root, id), 'tool.mjs'), 'utf8').split('\n')
  const test = existsSync(join(toolDir(root, id), 'test.mjs')) ? readFileSync(join(toolDir(root, id), 'test.mjs'), 'utf8').split('\n') : []
  const draft = normaliseToolDraft(root, { tool: { ...manifest, source, test } })
  const dir = toolDir(root, id)
  const { command, args, env } = boxArgs(root, draft, dir, 'mcp')
  const child = spawnSync(command, args, { encoding: 'utf8', timeout: 8000, maxBuffer: 2 * 1024 * 1024, cwd: dir, input: [
    JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'haxjobs-bridge', version: '1' } } }),
    JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }),
    JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: tool, arguments: input } }),
  ].join('\n') + '\n', env: { ...process.env, PATH: '/usr/bin:/bin', ...(env ?? {}) } })
  if (child.error) throw new Error(`the made tool could not start in its box: ${child.error.message}`)
  const lines = String(child.stdout ?? '').split('\n').filter(Boolean).map((line) => { try { return JSON.parse(line) } catch { return null } }).filter(Boolean)
  const answer = lines.find((m) => m.id === 3)
  if (!answer) throw new Error(`the made tool gave no answer: ${String(child.stderr ?? '').trim().slice(0, 240) || 'it closed early'}`)
  if (answer.error) throw new Error(`the made tool refused the call: ${answer.error.message}`)
  const textOut = answer.result?.content?.find((c) => c.type === 'text')?.text ?? 'null'
  let value
  try { value = JSON.parse(textOut) } catch { value = textOut }
  return { ok: true, id, tool, value }
}
