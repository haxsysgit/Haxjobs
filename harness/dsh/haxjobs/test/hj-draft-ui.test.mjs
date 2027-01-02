// Plan 059 slice 3D: a draft email or message as a clean card in the turn. Pure shaping for the draft words and
// versions, plus source guards that keep ComposeCard the only editor and sender and the host outbox the only sender.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { artifactLabelOf, turnArtifacts, versionsOf } from '../hj-shell/app/artifact-format.js'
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

  // No expiry means the card says it is not sent yet, never an invented time.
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

  // After "Ask Hax to change it" the old request is declined for a change: the card says Hax is changing it, not put aside.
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

test('3D draft history shaping: a short real diff of To, Cc, Subject, Files and wording, then what can be restored', () => {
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
  assert.equal(canRestoreDraft(draft()), false, 'an open draft is already in the turn')
  assert.equal(canRestoreDraft(draft({ state: 'sent', active: false })), false)
  assert.equal(canRestoreDraft(draft({ state: 'inactive', active: false, approval: request({ state: 'declined', declined_reason: 'Asked for a change: Shorter' }) })), false, 'no restore beside Hax changing it')
  assert.equal(versionByWords({ by: 'hax' }), 'Hax')
  assert.equal(versionByWords({ by: 'person' }), 'You')
  assert.equal(versionByWords({ by: 'owner' }), 'You')
  assert.equal(versionByWords({}), '')
})

test('3D clean draft card: ComposeCard clean with trust rails, Gmail connect and a quiet More menu', () => {
  const host = src('artifact-host.jsx')
  assert.match(host, /draft: \{ TurnCard: DraftTurnCard \}/)
  assert.match(host, /<ComposeCard key=\{request\.id\} request=\{request\} inline composeKey=\{artifact\.id\} showDiscard=\{false\} clean variants=\{variants\} \/>/)
  assert.ok(!host.includes('DraftArtifact'), 'the old draft sheet renderer is gone')
  assert.ok(!host.includes('job: { TurnCard') && !host.includes('pack: { TurnCard'), 'one-off job and pack records never reach the turn renderers')
  assert.ok(!host.includes('DraftShelfCard') && !host.includes('DraftArtifactSheet'), 'no shelf card or sheet export')
  assert.equal(existsSync(join(DIR, 'v3', 'DraftArtifact.jsx')), false, 'DraftArtifact.jsx is deleted')
  assert.equal(existsSync(join(DIR, 'v3', 'draft-artifact.css')), false, 'draft-artifact.css is deleted')

  const compose = src('v3/ComposeCard.jsx')
  for (const needed of [
    'composeKey = null', 'showDiscard = true', 'const storeKey = composeKey || request.id', 'keep(storeKey',
    'artifactSnapshot', 'refreshArtifacts', "approvalOwner({ action: 'send'", "approvalOwner({ action: 'change'",
    'const hosted = (artifactSnapshot().artifacts ?? []).some', 'showDiscard ?', 'openCard(back.id)',
    // Trust rails in clean mode.
    'const labelProps = clean', "'aria-label': view.title", 'aria-labelledby',
    'clean && (aside || missing || stop)', '<p className="cmp-say" role="status">{aside}</p>', '<p className="cmp-say" role="status">{missing}</p>',
    '<p className="cmp-say cmp-blocked" role="status">{stop}</p>', 'cmp-notes',
    // Cc and files stay reachable in clean mode.
    '{cc ? null : <button type="button" className="cmp-cc" onClick={() => setCc(true)}>Cc</button>}',
    '{cc ? <Addresses label="Cc"', '<Files request={request} value={draft.files}',
    // Gmail connect through the real connector.
    "import { connectorStatus } from './connectors.js'", 'const gmail = mail ? connectorStatus(mail) : null',
    'const connectGmail = view.email && gmail !== null && gmail.connected !== true',
    "openConnector('gmail')", 'Connect Gmail', 'Gmail is not connected yet. Connect it to send from your account.',
    "view.email ? 'Send via Gmail' : view.send", 'cmp-connect',
    // A quiet More menu holds the secondary routes.
    'cmp-more-btn', 'aria-haspopup="menu"', 'cmp-menu', 'role="menuitem"',
    '>History<', '>Put aside<', '>Open job<',
    'DraftHistoryPanel', 'draftDiff(version.snapshot, current)', 'canRestoreVersion(artifact, version.version)',
    'restoreVersionAction(draftCard.id, version)', 'cancelDraftAction(draftCard.id)', 'restoreDraftAction(draftCard.id)',
    'draftJobLink(draftCard)', 'openJob(jobLink.id)',
    'const canAskHax = Boolean(!draftCard && request.type === \'send\')',
    'Ask Hax to change it',
  ]) assert.ok(compose.includes(needed), `ComposeCard.jsx carries ${needed}`)
  assert.match(compose, /const send = \(\) => run\('send'[\s\S]*?await refresh\(\)/)
  assert.match(compose, /const ask = \(text\) => run\('ask'[\s\S]*?await refresh\(\)/)
  assert.match(compose, /const refresh = \(\) => Promise\.allSettled\(\[\s*Promise\.resolve\(\)\.then\(\(\) => reloadV3\(\[[^\]]*\]\)\),\s*refreshArtifacts\(\),/)
  assert.ok(!compose.includes('owner_approved') && !compose.includes('approval_token'), 'no approval flag is forged in ComposeCard')
  assert.ok(!compose.includes('Nothing is sent until you press Send'), 'no mechanism note in the clean card')
  assert.ok(!compose.includes('cmp-clean-space'), 'Copy and Send sit together, with no spacer between them')
  assert.ok(compose.indexOf('className="cmp-copy"') < compose.indexOf('className="cmp-send"'), 'Copy comes before Send')
  assert.match(compose, /className="cmp-foot cmp-foot-clean"/)
  assert.match(compose, /\{clean \? null : \[aside, missing\]/)
  const cleanFootAt = compose.indexOf('cmp-foot-clean')
  const cleanFoot = compose.slice(cleanFootAt, compose.indexOf(')) : (askForm ?? (', cleanFootAt))
  assert.ok(!cleanFoot.includes('cmp-quiet') && !cleanFoot.includes('Discard'), 'the clean footer has no mechanism controls')
  assert.ok(cleanFoot.includes('aria-expanded={menuOpen}') && cleanFoot.includes('className="cmp-menu"'), 'secondary routes sit in the closed-by-default More menu')
  assert.match(compose, /\{canAskHax \? <button type="button" role="menuitem" onClick=\{\(\) => \{ setMenuOpen\(false\); setAsking\(true\) \}\}>Ask Hax to change it<\/button> : null\}/, 'ask Hax only shows for a legacy send approval, not a draft')
  assert.match(compose, /const \[menuOpen, setMenuOpen\] = useState\(false\)/, 'the menu starts closed')

  const css = src('turn-artifacts.css')
  for (const needed of ['.hja-turn .cmp.clean .cmp-notes', '.hja-turn .cmp.clean .cmp-more', '.hja-turn .cmp.clean .cmp-menu', '.hja-turn .cmp.clean .cmp-history', '.hja-turn .cmp.clean .cmp-versions', '.hja-turn .cmp.clean .cmp-diff', '.hja-turn .cmp.clean .cmp-note', '@media (pointer: coarse)']) {
    assert.ok(css.includes(needed), `turn-artifacts.css carries ${needed}`)
  }
  assert.ok(!css.includes('hja-draft-'), 'no retired draft sheet styles')
  assert.ok(!emDash.test(css), 'no em dash in the draft card CSS')
})

test('3D draft no ghost: a sent or cancelled draft leaves the turn and one send request never draws two cards', () => {
  const renderers = { plan: { TurnCard: () => null }, approval: { TurnCard: () => null }, draft: { TurnCard: () => null } }
  assert.deepEqual(turnArtifacts([draft({ active: false, state: 'sent' })], renderers), [])
  assert.deepEqual(turnArtifacts([draft({ active: false, state: 'cancelled' })], renderers), [])
  const live = turnArtifacts([draft()], renderers)
  assert.deepEqual(live.map((a) => a.id), ['draft:abc123'])
  const both = turnArtifacts([
    draft(),
    { id: 'approval:apr-1', kind: 'approval', active: true, compose: true, approval: { id: 'apr-1', type: 'send', payload: payload() } },
    { id: 'approval:apr-legacy', kind: 'approval', active: true, compose: true, approval: { id: 'apr-legacy', type: 'send', payload: payload({ to: ['other@example.test'] }) } },
  ], renderers)
  assert.deepEqual(both.map((a) => a.id), ['draft:abc123', 'approval:apr-legacy'], 'a draft-owned send request is never doubled by its approval card')
  assert.equal(draftPayload(draft({ approval: null, payload: payload({ subject: 'Kept words' }) })).subject, 'Kept words')
  assert.equal(draftRequest(draft())?.id, 'apr-1')
})
