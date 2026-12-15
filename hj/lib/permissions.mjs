// Plan 033 S5: what Hax may do. Eight plain rows with Always / Ask first / Never; "Send an application" is locked to
// "Only when I name it". The rows are data in campaign/permissions.json; each one maps to the levers in the safety
// policy (harness/dsh/hj-policy/policy.json), which stays unmounted until the public release.
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { paths } from './root.mjs'
import { withLock } from './lock.mjs'

export const PERMISSIONS_FILE = 'campaign/permissions.json'
export const PERMISSIONS_SCHEMA = 'hax.permissions/1'
export const LEVERS = Object.freeze({ always: 'Always', ask: 'Ask first', never: 'Never', named: 'Only when I name it' })
export const PERMISSION_VALUES = Object.freeze(['always', 'ask', 'never'])

// The rows the person sees, their defaults, and the safety-policy levers each one stands for. A locked row never moves.
export const PERMISSION_ROWS = Object.freeze([
  Object.freeze({ id: 'find', label: 'Find and check jobs', say: 'Search boards and agencies, check jobs against you and put aside what does not fit.', value: 'always', policy: ['network.web_tools', 'files.read_tools', 'browser.account_pages'] }),
  Object.freeze({ id: 'prepare', label: 'Prepare CVs and forms', say: 'Write CVs and statements, and fill forms from what you have learned.', value: 'always', policy: ['browser.click_tools', 'browser.keys', 'files.read_tools'] }),
  Object.freeze({ id: 'submit', label: 'Send an application', say: 'Only applications you name, one at a time. This rule never moves.', value: 'named', locked: true, policy: ['browser.supervised_submit', 'browser.never_send_when'] }),
  Object.freeze({ id: 'messages', label: 'Message employers and agencies', say: 'Email or reply to recruiters, and follow up after applying.', value: 'ask', policy: ['browser.send_labels', 'browser.never_send_when'] }),
  Object.freeze({ id: 'notes', label: 'Send connection notes on LinkedIn', say: 'Short notes to people who could help you in, as you agreed on 22 November.', value: 'always', policy: ['browser.send_labels', 'browser.account_pages'] }),
  Object.freeze({ id: 'browser', label: 'Use my browser and sign in', say: 'Fill and read pages through your own Chrome, with you watching.', value: 'ask', policy: ['browser.owner_browser', 'browser.account_pages'] }),
  Object.freeze({ id: 'away', label: 'Keep working while I am away', say: 'Finding, checking and preparing carry on; anything that leaves still asks.', value: 'always', policy: ['browser.scripts', 'network.web_tools', 'files.read_tools'] }),
  Object.freeze({ id: 'docs', label: 'Edit my documents', say: 'Make tailored copies and edit papers in your folder.', value: 'always', policy: ['files.read_tools', 'files.secret_paths'] }),
])

const fileOf = (root) => join(paths(root).root, PERMISSIONS_FILE)
const readFile = (root) => {
  const file = fileOf(root)
  if (!existsSync(file)) return {}
  try { const doc = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, '')); return doc?.values && typeof doc.values === 'object' ? doc.values : {} } catch { return {} }
}

/** The eight rows with their saved values, and the policy levers each stands for. Locked rows always read named. */
export function readPermissions(root, { now = new Date() } = {}) {
  const saved = readFile(root)
  const rows = PERMISSION_ROWS.map((r) => {
    const value = r.locked ? 'named' : (PERMISSION_VALUES.includes(saved[r.id]) ? saved[r.id] : r.value)
    return { ...r, policy: [...r.policy], value, locked: r.locked === true, options: r.locked ? [{ key: 'named', label: LEVERS.named }] : PERMISSION_VALUES.map((key) => ({ key, label: LEVERS[key] })) }
  })
  return { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), schema: PERMISSIONS_SCHEMA, rows, values: Object.fromEntries(rows.map((r) => [r.id, r.value])) }
}

/** Set one row: always, ask or never. The locked send row and unknown rows are refused. */
export function setPermission(root, { id, value, now = new Date(), dryRun = false } = {}) {
  const row = PERMISSION_ROWS.find((r) => r.id === id)
  if (!row) throw new Error(`permission_set: "${id ?? ''}" is not one of the permissions`)
  if (row.locked) throw new Error('permission_set: "Send an application" is locked to Only when I name it; it never moves')
  if (!PERMISSION_VALUES.includes(value)) throw new Error('permission_set: value must be always, ask or never')
  const values = { ...readFile(root), [id]: value }
  if (!dryRun) {
    const file = fileOf(root)
    mkdirSync(dirname(file), { recursive: true })
    withLock(file, () => {
      const temp = `${file}.${process.pid}.tmp`
      writeFileSync(temp, JSON.stringify({ schema: PERMISSIONS_SCHEMA, updated_on: now.toISOString().slice(0, 10), values }, null, 2) + '\n')
      renameSync(temp, file)
    })
  }
  const said = value === 'always' ? `Saved: Hax can do this on its own (${row.label}).` : value === 'ask' ? `Saved: Hax will ask you first (${row.label}).` : `Saved: Hax will not do this (${row.label}).`
  return { said, id, label: row.label, value, file: PERMISSIONS_FILE, policy: [...row.policy], ...(dryRun ? { dry_run: true } : {}) }
}
