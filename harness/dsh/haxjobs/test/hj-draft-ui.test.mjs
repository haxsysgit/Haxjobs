// Plan 059 slice 3D: the draft email or message as an app-owned artifact. Pure shaping for the shelf card, the sheet
// and History, plus source guards that keep ComposeCard the only editor and sender and the host outbox the only sender.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { artifactLabelOf, shelfArtifacts, versionsOf } from '../hj-shell/app/artifact-format.js'
import {
  canRestoreDraft, canRestoreVersion, cancelDraftAction, draftChanging, draftDiff, draftDisplayState, draftIsOpen, draftJobLink,
  draftPayload, draftRequest, draftState, draftView, endedDraftWords, latestVersionOf, restoreDraftAction,
  restoreVersionAction, versionByWords, wordingDiff,
} from '../hj-shell/app/v3/draft-artifact.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (name) => readFileSync(join(DIR, name), 'utf8')
const emDash = /\u2014/
const NOW = Date.parse('2027-01-02T11:50:00Z')

const payload = (over = {}) => ({
  channel: 'email', to: ['dana@example.test'], cc: [], subject: 'Warehouse shift',
  body: 'Hello Dana,\nCan we talk?', why: 'Reply to Dana', files: [], ...over,
})

const request = (over = {}) => ({
  id: 'apr-1', type: 'send', state: 'pending', requested_at: '2027-01-02T10:00:00Z',
  expires_at: '2027-01-02T12:00:00Z', payload: payload(), ...over,
})

const draft = (over = {}) => ({
  schema: 'haxjobs.artifact/1', id: 'draft:abc123', kind: 'draft', mode: 'persistent', owner: 'app',
  title: 'Your email to dana@example.test', active: true, state: 'open', compose: true, request_id: 'apr-1',
  approval: request(), payload: payload(), links: [{ kind: 'job', id: '2026-11-20-example-job-13' }],
  versions: [
    { version: 1, at: '2027-01-02T10:00:00Z', by: 'hax', summary: 'Wrote the first draft', snapshot: { payload: payload({ body: 'Hi Dana,\nCan we talk?' }) } },
    { version: 2, at: '2027-01-02T10:30:00Z', by: 'hax', summary: 'Changed the opening line', snapshot: { payload: payload() }, request_id: 'apr-1' },
  ],
  ...over,
})

test('3D draft view: the real kind, title and waiting or expiry words come from the real request', () => {
  const view = draftView(draft(), { now: NOW })
  assert.equal(view.email, true)
  assert.equal(view.kindLabel, 'Draft email')
  assert.equal(view.title, 'Your email to dana@example.test')
  assert.equal(view.statusLabel, 'Waiting for you')
  assert.equal(view.expiry, 'Expires at 12:00')
  assert.equal(view.meta, 'Expires at 12:00 · Can be put aside')
  assert.equal(view.line, 'Warehouse shift · dana@example.test')
  assert.equal(view.live, true)
  assert.equal(view.state, 'open')
  assert.equal(artifactLabelOf(draft()), 'Draft email')

  // A reply is named by the person who wrote, not the address.
  const reply = draft({
    approval: request({ payload: payload({ subject: 'Re: Warehouse shift', replying: { from: 'Dana Smith <dana@example.test>', address: 'dana@example.test', date: '2027-01-01T09:00:00Z' } }) }),
  })
  assert.equal(draftView(reply, { now: NOW }).title, 'Your reply to Dana Smith')

  // A site message is a Draft message, never a Draft email.
  const messagePayload = { channel: 'message', site: 'linkedin.com', page: 'https://www.linkedin.com/messaging/', to: 'Maya Chen', text: 'Hello Maya, I would like to talk about the role.', why: 'Reach out to Maya' }
  const message = draft({ approval: request({ id: 'apr-2', payload: messagePayload }), payload: messagePayload, request_id: 'apr-2' })
  const messageView = draftView(message, { now: NOW })
  assert.equal(messageView.email, false)
  assert.equal(messageView.kindLabel, 'Draft message')
  assert.equal(messageView.title, 'Your message to Maya Chen')
  assert.equal(messageView.line, 'Maya Chen · Hello Maya, I would like to talk about the role.')
  assert.equal(artifactLabelOf(message), 'Draft message')

  // No expiry means the shelf says it is not sent yet, never an invented time.
  const noExpiry = draft({ approval: request({ expires_at: undefined }) })
  assert.equal(draftView(noExpiry, { now: NOW }).expiry, '')
  assert.equal(draftView(noExpiry, { now: NOW }).meta, 'Not sent yet · Can be put aside')
})

test('3D draft states: only an active draft with a real send request is open; ended states are honest', () => {
  assert.equal(draftState(draft()), 'open')
  assert.equal(draftState({ active: true }), 'open')
  assert.equal(draftState({ active: false }), 'inactive')
  assert.equal(draftState({ state: 'sent', active: false }), 'sent')
  assert.equal(draftState({ state: 'cancelled', active: false }), 'cancelled')
  assert.equal(draftIsOpen(draft()), true)
  assert.equal(draftIsOpen(draft({ approval: null })), false, 'an open draft with no real host request is not editable')
  assert.equal(draftIsOpen(draft({ active: false })), false)
  assert.equal(draftDisplayState(draft({ approval: null })), 'inactive')
  assert.equal(draftDisplayState(draft({ active: false, state: 'open' })), 'inactive')

  const sent = draft({ active: false, state: 'sent', versions: [{ version: 2, at: '2027-01-02T10:30:00Z', snapshot: { payload: payload() } }] })
  assert.equal(draftView(sent, { now: NOW }).live, false)
  assert.deepEqual(endedDraftWords(sent), { title: 'Sent', say: 'This draft was sent. Nothing more will go from it.' })

  const cancelled = draft({ active: false, state: 'cancelled', approval: request({ state: 'declined', declined_reason: 'Draft put aside' }) })
  assert.equal(draftView(cancelled, { now: NOW }).live, false)
  assert.deepEqual(endedDraftWords(cancelled), { title: 'Put aside', say: 'You put this draft aside. Nothing was sent.' })
  assert.equal(draftView(cancelled, { now: NOW }).statusLabel, 'Put aside')

  // After "Ask Hax to change it" the old request is declined for a change: the sheet says Hax is changing it, not put aside.
  const changing = draft({
    active: false, state: 'inactive',
    approval: request({ state: 'declined', declined_reason: 'Asked for a change: Shorter' }),
  })
  assert.equal(draftChanging(changing), true)
  assert.equal(draftView(changing, { now: NOW }).changing, true)
  assert.equal(draftView(changing, { now: NOW }).statusLabel, 'Hax is changing it')
  assert.deepEqual(endedDraftWords(changing), { title: 'Hax is changing it', say: 'Hax is changing the wording. The new version will open here.' })

  const idle = draft({ active: false, state: 'inactive', approval: null })
  assert.equal(draftChanging(idle), false)
  assert.equal(endedDraftWords(idle).title, 'Not waiting')
  assert.equal(draftDisplayState(draft({ active: false, state: 'sent' })), 'sent')
})

test('3D draft links and actions: the real job link, put aside, bring back and restore a version', () => {
  assert.deepEqual(draftJobLink(draft()), { kind: 'job', id: '2026-11-20-example-job-13' })
  assert.equal(draftJobLink(draft({ links: [] })), null)
  assert.equal(draftJobLink(draft({ links: [{ kind: 'mail', id: 'x' }] })), null)
  assert.equal(draftJobLink(null), null)

  assert.deepEqual(cancelDraftAction('draft:abc123'), { action: 'cancel', id: 'draft:abc123' })
  assert.deepEqual(restoreDraftAction('draft:abc123'), { action: 'restore', id: 'draft:abc123' })
  assert.deepEqual(restoreVersionAction('draft:abc123', 1), { action: 'restore_version', id: 'draft:abc123', version: 1 })
  assert.deepEqual(restoreVersionAction('draft:abc123', '2'), { action: 'restore_version', id: 'draft:abc123', version: 2 })
  assert.equal(restoreVersionAction('', 1), null)
  assert.equal(restoreVersionAction('draft:abc123', 0), null)
  assert.equal(restoreVersionAction('draft:abc123', 'one'), null)
})

test('3D draft History: a short real diff of To, Cc, Subject, Files and wording, then what can be restored', () => {
  const before = payload()
  const after = payload({
    to: ['dana@example.test', 'sam@example.test'], cc: ['hr@example.test'],
    subject: 'Warehouse shift on Monday', body: 'Hello Dana,\nCan we talk on Monday?',
    files: [{ name: 'CV.pdf', path: '/tmp/cv.pdf' }],
  })
  assert.deepEqual(draftDiff(before, after), [
    { key: 'to', label: 'To', from: 'dana@example.test', to: 'dana@example.test, sam@example.test' },
    { key: 'cc', label: 'Cc', from: null, to: 'hr@example.test' },
    { key: 'subject', label: 'Subject', from: 'Warehouse shift', to: 'Warehouse shift on Monday' },
    { key: 'files', label: 'Files', from: null, to: 'CV.pdf' },
    { key: 'wording', label: 'Wording', from: 'Can we talk?', to: 'Can we talk on Monday?' },
  ])
  assert.deepEqual(draftDiff(before, before), [])
  // A version snapshot is wrapped in `{ payload }`; the draft now is a plain payload.
  const versions = versionsOf(draft())
  assert.deepEqual(draftDiff(versions[0].snapshot, draftPayload(draft())), [])
  assert.deepEqual(draftDiff(versions[1].snapshot, draftPayload(draft())), [
    { key: 'wording', label: 'Wording', from: 'Hi Dana,', to: 'Hello Dana,' },
  ])
  // A message compares its own wording, and a long line is clipped short for the quiet view.
  assert.deepEqual(draftDiff({ channel: 'message', to: 'Maya Chen', text: 'Hello Maya' }, { channel: 'message', to: 'Maya Chen', text: 'Hello Maya, can we talk?' }), [
    { key: 'wording', label: 'Message', from: 'Hello Maya', to: 'Hello Maya, can we talk?' },
  ])
  const long = 'x'.repeat(140)
  assert.equal(wordingDiff('short', long).to.length, 90)
  assert.deepEqual(wordingDiff('a\nb\n', 'a\nb\n\n'), { from: '', to: '' }) // blank lines only: no wording row
  assert.deepEqual(draftDiff({ channel: 'email', body: 'a\nb\n' }, { channel: 'email', body: 'a\nb\n\n' }), [])

  assert.equal(latestVersionOf(draft()), 2)
  assert.equal(latestVersionOf({ versions: [] }), 0)
  assert.equal(canRestoreVersion(draft(), 1), true)
  assert.equal(canRestoreVersion(draft(), 2), false, 'the current version is not restored over itself')
  assert.equal(canRestoreVersion(draft(), 3), false)
  assert.equal(canRestoreVersion(draft({ state: 'cancelled', active: false }), 1), true, 'a put-aside draft can restore an older version')
  assert.equal(canRestoreVersion(draft({ state: 'sent', active: false }), 1), false, 'a sent draft keeps old versions for reading only')
  assert.equal(canRestoreDraft(draft({ state: 'cancelled', active: false })), true, 'a put-aside draft can be brought back')
  assert.equal(canRestoreDraft(draft({ state: 'inactive', active: false, approval: request({ state: 'expired' }) })), true, 'an expired draft can be brought back')
  assert.equal(canRestoreDraft(draft()), false, 'an open draft is already on the shelf')
  assert.equal(canRestoreDraft(draft({ state: 'sent', active: false })), false)
  assert.equal(canRestoreDraft(draft({ state: 'inactive', active: false, approval: request({ state: 'declined', declined_reason: 'Asked for a change: Shorter' }) })), false, 'no restore beside Hax changing it')
  assert.equal(versionByWords({ by: 'hax' }), 'Hax')
  assert.equal(versionByWords({ by: 'person' }), 'You')
  assert.equal(versionByWords({ by: 'owner' }), 'You')
  assert.equal(versionByWords({}), '')
})

test('3D draft shelf and sheet: one renderer in the artifact host, ComposeCard inline, History and Put aside with Undo', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /import \{ DraftShelfCard, DraftArtifactSheet, draftArtifactTitle \} from '\.\/v3\/DraftArtifact\.jsx'/)
  assert.match(host, /draft: \{ Card: DraftShelfCard, Sheet: DraftArtifactSheet \}/)
  assert.ok(!/job: \{ Card|pack: \{ Card/.test(host), 'one-off job and pack records never reach the shelf')
  assert.match(host, /const shown = Boolean\(record\) && \(record\.active === true \|\| record\.kind === 'draft'\)/)
  assert.match(host, /if \(record && record\.kind === 'draft'\) \{ probed\.current = null; return \}/, 'an ended draft keeps its honest sheet open')
  assert.match(host, /if \(!shown \|\| !onConversation\) return null/)
  assert.match(host, /if \(onConversation\) return\s*if \(!record \|\| record\.kind !== 'draft' \|\| record\.active === true\) return\s*closeArtifact\(\)/, 'leaving the conversation closes an ended draft sheet, so it never reopens as a ghost')
  assert.match(host, /const approvalOwnedByDraft = \(draft, artifactId\) =>/)
  assert.match(host, /const owned = next\.artifacts\.find\(\(a\) => approvalOwnedByDraft\(a, probed\.current\)\)/)
  assert.match(host, /if \(owned\) openArtifact\(owned\.id\)/, 'a Needs you link to a draft-owned send request opens the draft')
  assert.match(host, /record\.kind === 'draft' \? draftArtifactTitle\(record\) \|\| record\.title : record\.title/)

  const sheet = src('v3/DraftArtifact.jsx')
  for (const needed of [
    'export function DraftShelfCard', 'export function DraftArtifactSheet', 'export function draftArtifactTitle',
    'ComposeCard', 'request={request} inline composeKey={artifact.id} showDiscard={false}',
    '<summary>History</summary>', 'Restore this version', 'Put aside', 'Restore draft', 'Open job',
    'canRestoreDraft(artifact)', 'showUndo', 'artifactAction', 'cancelDraftAction', 'restoreDraftAction', 'restoreVersionAction',
    'openJob(jobLink.id)', 'data-hj-artifact-card={artifact.id}', 'data-hj-artifact-sheet={artifact.id}',
    'Nothing is sent until you press Send. Hax cannot send it for you.', 'CardHead', 'useFold', 'versionsOf',
  ]) assert.ok(sheet.includes(needed), `DraftArtifact.jsx carries ${needed}`)
  assert.match(sheet, /if \(!artifact\?\.id \|\| artifact\.kind !== 'draft' \|\| artifact\.active !== true\) return null/, 'an inactive draft never draws a ghost shelf card')
  assert.match(sheet, /undo: async \(\) => \{\s*await artifactAction\(restoreDraftAction\(artifact\.id\)\)/, 'Undo restores the put-aside draft through the host')
  assert.match(sheet, /onRestore=\{restoreVersion\}/)
  assert.ok(!sheet.includes("action: 'send'") && !sheet.includes("action: 'decide'"), 'the draft sheet never sends or decides by itself')
  assert.ok(!sheet.includes('approval_token') && !sheet.includes('owner_approved') && !sheet.includes('approved: true'), 'no approval flag is invented')
  assert.ok(!emDash.test(sheet), 'no em dash in the draft renderer')

  const compose = src('v3/ComposeCard.jsx')
  for (const needed of [
    'composeKey = null', 'showDiscard = true', 'const storeKey = composeKey || request.id', 'keep(storeKey',
    'artifactSnapshot', 'refreshArtifacts', "approvalOwner({ action: 'send'", "approvalOwner({ action: 'change'",
    'const hosted = (artifactSnapshot().artifacts ?? []).some', 'showDiscard ?', 'openCard(back.id)',
  ]) assert.ok(compose.includes(needed), `ComposeCard.jsx carries ${needed}`)
  assert.match(compose, /const send = \(\) => run\('send'[\s\S]*?await refresh\(\)/)
  assert.match(compose, /const ask = \(text\) => run\('ask'[\s\S]*?await refresh\(\)/)
  assert.match(compose, /const refresh = \(\) => Promise\.allSettled\(\[\s*Promise\.resolve\(\)\.then\(\(\) => reloadV3\(\[[^\]]*\]\)\),\s*refreshArtifacts\(\),/)
  assert.ok(!compose.includes('owner_approved') && !compose.includes('approval_token'), 'no approval flag is forged in ComposeCard')

  const css = src('v3/draft-artifact.css')
  for (const needed of ['.hja-draft-card-body', '.hja-draft-sheet', '.hja-draft-ended', '.hja-draft-history', '.hja-draft-foot', 'prefers-reduced-motion: reduce', 'var(--card)', 'var(--ink)']) {
    assert.ok(css.includes(needed), `draft-artifact.css carries ${needed}`)
  }
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'draft-artifact.css uses tokens, not literal colours')
  assert.ok(!css.includes('!important'), 'no !important in draft-artifact.css')
  assert.ok(!emDash.test(css), 'no em dash in draft-artifact.css')
  for (const file of ['v3/draft-artifact.js', 'v3/DraftArtifact.jsx']) assert.ok(!emDash.test(src(file)), `${file} has no em dash`)
})

test('3D draft no ghost: a sent or cancelled draft leaves the shelf and one send request never draws two cards', () => {
  const renderers = { plan: { Card: () => null, Sheet: () => null }, approval: { Card: () => null, Sheet: () => null }, draft: { Card: () => null, Sheet: () => null } }
  assert.deepEqual(shelfArtifacts([draft({ active: false, state: 'sent' })], renderers), [])
  assert.deepEqual(shelfArtifacts([draft({ active: false, state: 'cancelled' })], renderers), [])
  const live = shelfArtifacts([draft()], renderers)
  assert.deepEqual(live.map((a) => a.id), ['draft:abc123'])
  const both = shelfArtifacts([
    draft(),
    { id: 'approval:apr-1', kind: 'approval', active: true, compose: true, approval: { id: 'apr-1', type: 'send', payload: payload() } },
    { id: 'approval:apr-legacy', kind: 'approval', active: true, compose: true, approval: { id: 'apr-legacy', type: 'send', payload: payload({ to: ['other@example.test'] }) } },
  ], renderers)
  assert.deepEqual(both.map((a) => a.id), ['draft:abc123', 'approval:apr-legacy'], 'a draft-owned send request is never doubled by its approval card')
  assert.equal(draftPayload(draft({ approval: null, payload: payload({ subject: 'Kept words' }) })).subject, 'Kept words')
  assert.equal(draftRequest(draft())?.id, 'apr-1')
})
