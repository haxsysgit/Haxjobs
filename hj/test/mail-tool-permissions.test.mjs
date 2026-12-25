// Plan 011.5, 16 December 2026: the Gmail connector's per-tool permissions (Always allow, Needs approval, Never).
// Defaults: read-only and sorting tools Always allow; tools that change Gmail Needs approval. A tool set to ask
// refuses until the owner's host-issued mail_action grant is consumed; no owner_approved flag works. Never refuses.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writePerson } from './helpers.mjs'
import { requestApproval, decideApproval, readApprovals } from '../lib/approvals.mjs'
import {
  MAIL_TOOL_IDS, MAIL_TOOL_ROWS, TOOL_PERMISSION_LABELS, TOOL_PERMISSION_VALUES, TOOL_GROUPS,
  mailToolPolicy, mailToolPermission, mailApprovalSpec, setMailToolPermission, requireMailTool, switchesFromPermissions,
  toolPermissionsPath, TOOL_PERMISSIONS_SCHEMA,
} from '../lib/mail/tool-permissions.mjs'

function person() {
  const root = mkdtempSync(join(tmpdir(), 'hj-mail-perm-'))
  writePerson(root)
  mkdirSync(join(root, 'campaign', 'mail'), { recursive: true })
  return { root, done: () => rmSync(root, { recursive: true, force: true }) }
}

test('the Gmail connector catalog: groups, names and defaults', () => {
  assert.deepEqual(TOOL_GROUPS.map((g) => g.label), ['Read-only tools', 'Write tools', 'Sorting and recording'])
  assert.deepEqual(TOOL_PERMISSION_VALUES, ['always', 'ask', 'never'])
  assert.deepEqual(TOOL_PERMISSION_LABELS, { always: 'Always allow', ask: 'Needs approval', never: 'Never' })
  assert.equal(MAIL_TOOL_IDS.length, 15)
  assert.equal(new Set(MAIL_TOOL_IDS).size, 15)
  for (const id of ['mail_search', 'mail_thread', 'mail_message', 'mail_attachment', 'mail_labels', 'mail_label_create', 'mail_file', 'mail_draft', 'mail_notify', 'mail_live', 'mail_review', 'mail_propose', 'mail_decide', 'mail_apply']) assert.ok(MAIL_TOOL_IDS.includes(id), id)
  const p = person()
  try {
    const policy = mailToolPolicy(p.root)
    assert.equal(policy.schema, TOOL_PERMISSIONS_SCHEMA)
    assert.equal(policy.exists, false)
    assert.equal(policy.file, 'campaign/mail/tool-permissions.json')
    const value = (id) => policy.tools.find((t) => t.id === id).value
    for (const id of ['mail_search', 'mail_thread', 'mail_message', 'mail_attachment', 'mail_labels']) assert.equal(value(id), 'always', id)
    for (const id of ['mail_label_create', 'mail_file', 'mail_draft', 'mail_compose', 'mail_notify']) assert.equal(value(id), 'ask', id)
    for (const id of ['mail_live', 'mail_review', 'mail_propose', 'mail_decide', 'mail_apply']) assert.equal(value(id), 'always', id)
    assert.deepEqual(policy.groups.map((g) => [g.id, g.value, g.tools.length]), [['read', 'always', 5], ['write', 'ask', 5], ['sort', 'always', 5]])
    assert.ok(policy.tools.every((t) => t.options.length === (t.id === 'mail_compose' ? 2 : 3) && t.name && t.description))
  } finally { p.done() }
})

test('set: saves one tool, keeps defaults for the rest, refuses unknown tools and values, and dry-run writes nothing', () => {
  const p = person()
  try {
    const file = toolPermissionsPath(p.root)
    const r = setMailToolPermission(p.root, { tool: 'mail_file', value: 'always' })
    assert.equal(r.tool, 'mail_file')
    assert.equal(r.value, 'always')
    assert.match(r.said, /Hax may use File mail on its own/)
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    assert.equal(doc.schema, TOOL_PERMISSIONS_SCHEMA)
    assert.equal(doc.tools.mail_file, 'always')
    assert.equal(doc.tools.mail_draft, 'ask')
    assert.equal(mailToolPermission(p.root, 'mail_file'), 'always')
    setMailToolPermission(p.root, { tool: 'mail_draft', value: 'never' })
    assert.equal(mailToolPermission(p.root, 'mail_draft'), 'never')
    assert.throws(() => setMailToolPermission(p.root, { tool: 'mail_nope', value: 'always' }), /not a Gmail connector tool/)
    assert.throws(() => setMailToolPermission(p.root, { tool: 'mail_file', value: 'yes' }), /always, ask or never/)
    const dry = setMailToolPermission(p.root, { tool: 'mail_file', value: 'never', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(mailToolPermission(p.root, 'mail_file'), 'always')
    writeFileSync(file, '{broken')
    assert.throws(() => mailToolPolicy(p.root), /not valid JSON/)
    assert.throws(() => mailToolPermission(p.root, 'mail_file'), /not valid JSON/)
    writeFileSync(file, JSON.stringify({ schema: TOOL_PERMISSIONS_SCHEMA, tools: { mail_file: 'sometimes' } }))
    assert.throws(() => mailToolPolicy(p.root), /must be always, ask or never/)
  } finally { p.done() }
})

function grantMail(root, tool, input = {}) {
  const spec = mailApprovalSpec(tool, input)
  const req = requestApproval(root, { ...spec, ...spec.bindings }).request
  const out = decideApproval(root, { id: req.id, decision: 'allow', by: 'owner' })
  assert.equal(out.ok, true)
  return out.grant
}

test('041 S3 requireMailTool: Never refuses; Needs approval consumes a host-issued grant once; owner_approved is ignored', () => {
  const p = person()
  try {
    assert.deepEqual(requireMailTool(p.root, 'mail_search'), { tool: 'mail_search', value: 'always' })
    assert.throws(() => requireMailTool(p.root, 'mail_file'), /Needs approval|off/i)
    assert.throws(() => requireMailTool(p.root, 'mail_file', { ownerApproved: true }), /Needs approval|off/i, 'a model flag never stands in for the owner grant')
    const grant = grantMail(p.root, 'mail_file')
    const used = requireMailTool(p.root, 'mail_file')
    assert.equal(used.value, 'ask')
    assert.equal(used.grant_id, grant.grant_id)
    assert.throws(() => requireMailTool(p.root, 'mail_file'), /Needs approval|off/i, 'the grant is single use')
    setMailToolPermission(p.root, { tool: 'mail_file', value: 'never' })
    assert.throws(() => requireMailTool(p.root, 'mail_file'), /Never/)
    setMailToolPermission(p.root, { tool: 'mail_file', value: 'always' })
    assert.doesNotThrow(() => requireMailTool(p.root, 'mail_file'))
    setMailToolPermission(p.root, { tool: 'mail_search', value: 'ask' })
    assert.throws(() => requireMailTool(p.root, 'mail_search'), /Needs approval|off/i)
    grantMail(p.root, 'mail_search')
    assert.doesNotThrow(() => requireMailTool(p.root, 'mail_search'))
    assert.throws(() => requireMailTool(p.root, 'mail_nope'), /not a Gmail connector tool/)
  } finally { p.done() }
})

test('switchesFromPermissions: scopes cover every tool not set to Never', () => {
  const p = person()
  try {
    assert.deepEqual(switchesFromPermissions(p.root), { filing: 'on', drafts: 'on', notify: 'on', calendar: 'off' })
    for (const tool of ['mail_file', 'mail_label_create', 'mail_draft', 'mail_compose', 'mail_notify']) setMailToolPermission(p.root, { tool, value: 'never' })
    assert.deepEqual(switchesFromPermissions(p.root), { filing: 'off', drafts: 'off', notify: 'off', calendar: 'off' })
    setMailToolPermission(p.root, { tool: 'mail_file', value: 'ask' })
    assert.equal(switchesFromPermissions(p.root).filing, 'on')
  } finally { p.done() }
})

test('set one group: every tool in it changes in one write, and an unknown group is refused', () => {
  const p = person()
  try {
    const out = setMailToolPermission(p.root, { group: 'write', value: 'always' })
    assert.equal(out.group, 'write')
    assert.deepEqual(out.tools, ['mail_label_create', 'mail_file', 'mail_draft', 'mail_compose', 'mail_notify'])
    for (const id of out.tools) assert.equal(mailToolPermission(p.root, id), id === 'mail_compose' ? 'ask' : 'always', id)
    assert.equal(mailToolPolicy(p.root).groups.find((g) => g.id === 'write').value, 'always')
    assert.equal(mailToolPermission(p.root, 'mail_search'), 'always')
    assert.equal(mailToolPermission(p.root, 'mail_search'), 'always')
    assert.equal(mailToolPermission(p.root, 'mail_live'), 'always')
    setMailToolPermission(p.root, { group: 'read', value: 'never' })
    for (const id of ['mail_search', 'mail_thread', 'mail_message', 'mail_attachment', 'mail_labels']) assert.equal(mailToolPermission(p.root, id), 'never', id)
    assert.throws(() => setMailToolPermission(p.root, { group: 'nope', value: 'always' }), /not a Gmail connector group/)
    assert.throws(() => setMailToolPermission(p.root, { tool: 'mail_file', group: 'write', value: 'always' }), /name a tool or a group, not both/)
    const dry = setMailToolPermission(p.root, { group: 'sort', value: 'ask', dryRun: true })
    assert.equal(dry.dry_run, true)
    assert.equal(mailToolPermission(p.root, 'mail_live'), 'always')
  } finally { p.done() }
})
