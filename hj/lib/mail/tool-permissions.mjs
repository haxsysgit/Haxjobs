// Plan 011.5, 16 December 2026: which Gmail connector tools Hax may use on its own, which wait for the person's yes,
// and which are off. The person sets each tool in You > Connectors > Gmail > Permissions, modelled on Claude's Gmail
// connector page (the owner's images of 16 December).
//
// Values: always (Always allow), ask (Needs approval), never (Never). Read-only tools and sorting tools start at
// always; tools that change Gmail or send a notice start at ask.
//
// A tool set to ask refuses until the person says yes: Hax asks, then calls the same tool again with
// owner_approved: true. A tool set to never refuses every time. This is a rule gate for Hax, not a security boundary
// against someone who can edit the person's files: Hax's instructions and every tool check read the same setting.
//
// The settings live in campaign/mail/tool-permissions.json. This replaces the earlier on/off mail switches for tools;
// the old switches module stays for anything that reads it, and scopesFor still receives the same shape from
// switchesFromPermissions.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from '../root.mjs'
import { withLock } from '../lock.mjs'

export const TOOL_PERMISSIONS_SCHEMA = 'hax.mail-tool-permissions/1'
export const TOOL_PERMISSIONS_FILE = 'tool-permissions.json'
export const TOOL_PERMISSION_VALUES = Object.freeze(['always', 'ask', 'never'])
export const TOOL_PERMISSION_LABELS = Object.freeze({ always: 'Always allow', ask: 'Needs approval', never: 'Never' })

export const TOOL_GROUPS = Object.freeze([
  Object.freeze({ id: 'read', label: 'Read-only tools', note: 'Search, read and save what is in your inbox. These never change Gmail.' }),
  Object.freeze({ id: 'write', label: 'Write tools', note: 'Changes in Gmail. HaxJobs has no tool that deletes, replies or sends a message to an employer.' }),
  Object.freeze({ id: 'sort', label: 'Sorting and recording', note: 'What Hax does with mail in your search. These never change Gmail.' }),
])

/**
 * Every mail tool, in the two sections of Claude's connector page plus a third for the tools that sort mail into the
 * search. The ids are the MCP tool names; the labels are the person's words in the Permissions tab.
 */
export const MAIL_TOOL_ROWS = Object.freeze([
  Object.freeze({ id: 'mail_search', name: 'Search mail', group: 'read', default: 'always', description: 'Search your Gmail threads by sender, subject or words.' }),
  Object.freeze({ id: 'mail_thread', name: 'Read a thread', group: 'read', default: 'always', description: 'Read every message in one Gmail thread.' }),
  Object.freeze({ id: 'mail_message', name: 'Read a message', group: 'read', default: 'always', description: 'Read one Gmail message and its headers.' }),
  Object.freeze({ id: 'mail_attachment', name: 'Save an attachment', group: 'read', default: 'always', description: 'Save an attachment from a message to this computer.' }),
  Object.freeze({ id: 'mail_labels', name: 'List labels', group: 'read', default: 'always', description: 'See the labels in your Gmail account.' }),
  Object.freeze({ id: 'mail_label_create', name: 'Create a label', group: 'write', default: 'ask', description: 'Add a new label in Gmail for filing mail.' }),
  Object.freeze({ id: 'mail_file', name: 'File mail', group: 'write', default: 'ask', description: 'Add or remove labels, or archive a thread or message in Gmail.' }),
  Object.freeze({ id: 'mail_draft', name: 'Write a draft', group: 'write', default: 'ask', description: 'Create a Gmail draft for you to check and send yourself. Hax never sends it.' }),
  Object.freeze({ id: 'mail_notify', name: 'Email me a notice', group: 'write', default: 'ask', description: 'Send one fixed HaxJobs notice from your Gmail to your own address.' }),
  Object.freeze({ id: 'mail_live', name: 'Read new mail', group: 'sort', default: 'always', description: 'Read new mail and write the clean matches to your jobs.' }),
  Object.freeze({ id: 'mail_review', name: 'Sort mail', group: 'sort', default: 'always', description: 'Recognise what each kept message is and match it to your jobs.' }),
  Object.freeze({ id: 'mail_propose', name: 'Prepare reply lines', group: 'sort', default: 'always', description: 'Write the timeline lines replies would make, ready for your yes.' }),
  Object.freeze({ id: 'mail_decide', name: 'Decide a message', group: 'sort', default: 'always', description: 'Settle what a message is and which job it belongs to.' }),
  Object.freeze({ id: 'mail_apply', name: 'Write mail into your search', group: 'sort', default: 'always', description: 'Write approved reply lines from a proposal into your timeline.' }),
])

export const MAIL_TOOL_IDS = Object.freeze(MAIL_TOOL_ROWS.map((r) => r.id))
export const MAIL_TOOL_GROUP_IDS = Object.freeze(TOOL_GROUPS.map((g) => g.id))
const BY_ID = new Map(MAIL_TOOL_ROWS.map((r) => [r.id, r]))
const DEFAULTS = Object.freeze(Object.fromEntries(MAIL_TOOL_ROWS.map((r) => [r.id, r.default])))

/** The file the settings live in, under the person's mail folder. */
export const toolPermissionsPath = (root) => join(paths(root).mail, TOOL_PERMISSIONS_FILE)

function readRaw(root) {
  const file = toolPermissionsPath(root)
  if (!existsSync(file)) return { exists: false, tools: {} }
  let raw
  try { raw = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) {
    throw new Error(`mail: ${TOOL_PERMISSIONS_FILE} is not valid JSON (${err.message}); every tool keeps its default until it is fixed`)
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(`mail: ${TOOL_PERMISSIONS_FILE} must hold a JSON object of tool names to always, ask or never`)
  if (raw.schema !== undefined && raw.schema !== TOOL_PERMISSIONS_SCHEMA) throw new Error(`mail: ${TOOL_PERMISSIONS_FILE} has an unknown schema; expected "${TOOL_PERMISSIONS_SCHEMA}"`)
  const tools = {}
  for (const [id, value] of Object.entries(raw.tools ?? {})) {
    if (!BY_ID.has(id)) continue
    if (!TOOL_PERMISSION_VALUES.includes(value)) throw new Error(`mail: ${TOOL_PERMISSIONS_FILE} sets ${id} to "${String(value)}"; it must be always, ask or never`)
    tools[id] = value
  }
  return { exists: true, tools }
}

/** The current value of one tool, defaulting when the file or the tool is absent. */
export function mailToolPermission(root, tool) {
  if (!BY_ID.has(tool)) throw new Error(`mail: "${String(tool)}" is not a Gmail connector tool`)
  return readRaw(root).tools[tool] ?? DEFAULTS[tool]
}

/** The settings, shaped for the app and `hj mail permissions --json`. No secret, no account detail. */
export function mailToolPolicy(root) {
  const raw = readRaw(root)
  const tools = MAIL_TOOL_ROWS.map((row) => ({
    id: row.id,
    name: row.name,
    group: row.group,
    description: row.description,
    default: row.default,
    value: raw.tools[row.id] ?? row.default,
    options: TOOL_PERMISSION_VALUES.map((key) => ({ key, label: TOOL_PERMISSION_LABELS[key] })),
  }))
  const groups = TOOL_GROUPS.map((g) => {
    const rows = tools.filter((t) => t.group === g.id)
    const values = new Set(rows.map((t) => t.value))
    return { ...g, tools: rows.map((t) => t.id), value: values.size === 1 ? [...values][0] : null }
  })
  return {
    schema: TOOL_PERMISSIONS_SCHEMA,
    file: `campaign/mail/${TOOL_PERMISSIONS_FILE}`,
    exists: raw.exists,
    values: Object.fromEntries(tools.map((t) => [t.id, t.value])),
    tools,
    groups,
  }
}

/** Saves one tool's permission, or every tool in one group. Returns what changed; dry-run writes nothing. */
export function setMailToolPermission(root, { tool = null, group = null, value, now = new Date(), dryRun = false } = {}) {
  if (tool !== null && group !== null) throw new Error('mail_tool_permission_set: name a tool or a group, not both')
  const g = group === null || group === undefined ? null : TOOL_GROUPS.find((x) => x.id === group)
  if (group !== null && group !== undefined && !g) throw new Error(`mail_tool_permission_set: "${String(group)}" is not a Gmail connector group`)
  const row = g ? null : BY_ID.get(tool)
  if (!g && !row) throw new Error(`mail_tool_permission_set: "${String(tool ?? '')}" is not a Gmail connector tool`)
  if (!TOOL_PERMISSION_VALUES.includes(value)) throw new Error('mail_tool_permission_set: value must be always, ask or never')
  const raw = readRaw(root)
  const ids = g ? MAIL_TOOL_ROWS.filter((r) => r.group === g.id).map((r) => r.id) : [row.id]
  const before = Object.fromEntries(ids.map((id) => [id, raw.tools[id] ?? DEFAULTS[id]]))
  const changed = ids.some((id) => before[id] !== value)
  if (!dryRun && changed) {
    const file = toolPermissionsPath(root)
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => {
      const fresh = readRaw(root)
      const next = { ...fresh.tools }
      for (const id of ids) next[id] = value
      const doc = { schema: TOOL_PERMISSIONS_SCHEMA, updated_on: now.toISOString().slice(0, 10), tools: Object.fromEntries(MAIL_TOOL_ROWS.map((r) => [r.id, next[r.id] ?? r.default])) }
      const temp = `${file}.${process.pid}.tmp`
      writeFileSync(temp, `${JSON.stringify(doc, null, 2)}\n`)
      renameSync(temp, file)
    })
  }
  const label = TOOL_PERMISSION_LABELS[value]
  const what = g ? g.label : row.name
  const said = value === 'always' ? `Saved: Hax may use ${what} on its own.` : value === 'ask' ? `Saved: ${what} waits for your yes.` : `Saved: ${what} is off.`
  return {
    said, ...(g ? { group: g.id, label: g.label, tools: ids } : { tool: row.id, label: row.name }), value,
    file: `campaign/mail/${TOOL_PERMISSIONS_FILE}`, ...(dryRun ? { dry_run: true } : {}),
  }
}

/**
 * The gate every mail tool calls before it touches an account or a file. Returns the value; throws a plain refusal
 * that tells Hax what to do instead.
 */
export function requireMailTool(root, tool, { ownerApproved = false } = {}) {
  const row = BY_ID.get(tool)
  if (!row) throw new Error(`mail: "${String(tool)}" is not a Gmail connector tool`)
  const value = mailToolPermission(root, tool)
  if (value === 'never') throw new Error(`${tool}: the person set this tool to Never in the Gmail connector. It is off, so nothing was done.`)
  if (value === 'ask' && ownerApproved !== true) throw new Error(`${tool}: the Gmail connector sets this tool to Needs approval, so it is off until the person says yes. Ask them first; after they say yes, call again with owner_approved: true. Nothing was done.`)
  return { tool, value }
}

/**
 * The old switches shape, derived from the tool permissions, so the OAuth scope request covers every tool the person
 * has not turned off. A write tool set to Always allow or Needs approval needs its Google scope; Never does not.
 */
export function switchesFromPermissions(root) {
  const p = (tool) => mailToolPermission(root, tool)
  const on = (tool) => p(tool) !== 'never'
  const filing = on('mail_file') || on('mail_label_create')
  const drafts = on('mail_draft')
  const notify = on('mail_notify')
  return {
    filing: filing ? 'on' : 'off',
    drafts: drafts ? 'on' : 'off',
    notify: notify ? 'on' : 'off',
    calendar: 'off',
  }
}
