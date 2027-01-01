// Plan 041 S3: HaxJobs' permission rows at the tool boundary. Mounted by hj-policy when the bundle passes the
// person's workspace; reads campaign/permissions.json and the submit freeze. It only adds HaxJobs refusals, with one
// exception the owner chose (23 December): a connection note may pass the base browser-send refusal when Send connection
// notes is Always, inside the person's limits (hj/lib/connection-notes.mjs). A message typed and sent in one step (compose)
// passes when the messages row is Always, or on Ask first when the person pressed Send on the card that showed it. An invalid or unreadable permissions file closes every tool.
import { readPermissions } from '@haxsys/hj/lib/permissions.mjs'
import { ensureActionApproval, consumeActionGrant, signInSpec } from '@haxsys/hj/lib/approval-actions.mjs'
import { defaultBankPath, readBank, parseMask } from '@haxsys/hj/lib/cred.mjs'
import { isSigninAllowed, isCoveredBySigninAllow } from '@haxsys/hj/lib/signin-rules.mjs'
import { submitFrozen } from '@haxsys/hj/lib/freeze.mjs'
import { noteAllowed, noteStep, recordPress } from '@haxsys/hj/lib/connection-notes.mjs'
import { messageGate } from '@haxsys/hj/lib/outbox.mjs'
import { OPS } from '@haxsys/hj/lib/ops.mjs'

const READ_BROWSER = new Set(['take_snapshot', 'list_pages', 'get_console_message', 'list_console_messages', 'wait_for', 'get_css_styles', 'resize_page', 'select_page', 'close_page', 'navigate_page', 'new_page', 'hover'])
const PREPARE_BROWSER = new Set(['fill', 'fill_form', 'type_text', 'select_option', 'upload_file', 'press_key', 'drag', 'evaluate_script', 'handle_dialog'])
const SUBMIT_LABEL = /\b(?:submit(?:\s+(?:application|form|application\s+now))?|send\s+application|finish\s+application|complete\s+application|confirm\s+application|apply\s+now)\b/i
const MESSAGE_SEND = /^send(?: now| message| reply| email)?$/i
const PUBLIC_BOX = /\b(?:comments?|posts?|talk about|invitation|invite|note)\b/i
const CONNECT_LABEL = /\b(?:connect|invite|invitation|connection\s+request)\b/i

/** Why the person's permissions cannot be trusted, or null. Every tool is closed while there is a reason. */
export function permissionsClosed(root, now = new Date()) {
  let perm
  try { perm = readPermissions(root, { now }) } catch (error) { return String(error?.message ?? error) }
  return !perm || perm.closed || perm.valid === false ? perm?.error || 'closed' : null
}

export function createHaxPermissionsGate({ root, now: clock = () => new Date() } = {}) {
  const nowOf = clock
  const now = () => nowOf()
  if (!root) throw new Error('the HaxJobs permission gate needs the person workspace')
  const deny = (rule, reason) => ({ kind: 'deny', rule, reason: `Denied by HaxJobs permissions (${rule}): ${reason}` })
  const read = () => {
    try { return readPermissions(root, { now: nowOf() }) } catch (error) { return { closed: true, valid: false, error: String(error?.message ?? error) } }
  }
  const decide = (tool, args = {}, base = { kind: 'allow' }) => {
    const perm = read()
    if (!perm || perm.closed || perm.valid === false) {
      return deny('permissions-closed', `the permissions file cannot be trusted (${perm?.error || 'closed'}); every tool is closed until the owner repairs it.`)
    }
    const value = (id) => perm.values?.[id]
    const label = (id) => perm.rows?.find((r) => r.id === id)?.label || id
    const block = (id, what) => {
      const v = value(id)
      if (v === 'never') return deny(`permission-${id}-never`, `${label(id)} is set to Never; ${what} is off.`)
      if (v === 'ask') return deny(`permission-${id}-ask`, `${label(id)} is set to Ask first; ${what} needs the owner's yes, and this path has no approval card yet. Set the row to Always or Never in Settings.`)
      return null
    }
    const name = String(tool || '')
    if (name.startsWith('mcp__browser__')) return browser(name.slice('mcp__browser__'.length), args, base, { value, label, block, deny, root, now: nowOf })
    if (name === 'web_fetch' || name === 'web_search') return block('find', `using ${name}`)
    if (name === 'site_fill') return block('prepare', 'filling an application form')
    if (name.startsWith('mcp__hj__')) {
      const hj = name.slice('mcp__hj__'.length)
      if (/^mail_/.test(hj)) return null // mail functions enforce the Gmail policy and consume host grants
      if (hj === 'document_add') return block('docs', 'editing documents')
      if (hj === 'op_run') {
        // The tool names the operation `name`; this read `op`, so these rows never applied to a real call (22 December).
        const opName = String(args.name ?? args.op ?? '')
        // What Hax may do is the owner's Settings choice. Hax may ask for connection notes only, with app_set: a card goes
        // to the person and the app makes the change on their yes (hj/lib/app-control.mjs).
        if (opName === 'permission_set') return deny('permission-owner-only', 'Permissions are changed by the owner in Settings. For connection notes only, ask with app_set (permissions.notes).')
        // Gmail tool permissions are the owner's choice in Connectors; Hax may never widen what it may do with mail.
        if (opName === 'mail_tool_permission_set') return deny('permission-owner-only', 'Gmail permissions are changed by the owner in Connectors. Ask them to change the row there.')
        const op = OPS[opName]
        if (op && op.kind === 'task') return block('away', 'background work while you are away')
        return null
      }
      return null
    }
    return null
  }
  return { decide, root }
}

function browser(t, args, base, { value, label, block, deny, root, now }) {
  if (value('browser') === 'never') return deny('permission-browser-never', `${label('browser')} is set to Never; browser use is off.`)
  if (t === 'credential_request') {
    const spec = signInSpec({ name: args.name, host: args.host, login: args.login })
    const found = ensureActionApproval(root, { ...spec, now: now() })
    if (!found.ok) return deny('permission-signin', found.error || 'the approval record cannot be used')
    if (found.state === 'declined') return deny('permission-signin-declined', 'The owner declined this sign-in prompt. Do not retry.')
    if (found.state !== 'granted') return deny('permission-signin-pending', `Sign in to ${args.host || 'this site'} needs the owner's yes. The app shows the approval card${found.request?.id ? ` (${found.request.id})` : ''} inline in the conversation; tell the person what needs their yes and carry on with other work. Do not wait for it, and retry this sign-in only after the app hosts the grant.`)
    let used
    try { used = consumeActionGrant(root, spec, { grant_id: found.grant.grant_id, now: now() }) } catch (err) { return deny('permission-signin', String(err?.message ?? err)) }
    if (!used.ok) return deny('permission-signin-expired', `The sign-in approval is no longer valid (${used.reason || 'expired'}); ask the owner again.`)
    return null
  }
  if (READ_BROWSER.has(t)) return block('find', `browsing (${t})`)
  // Plan 042 S7: a saved-login mask fill is a sign-in. It needs the owner's sign-in card unless the exact host is on the
  // saved sign-in allow list for a saved login. Registering the mask through the helper is not a way round the card.
  if (t === 'fill' || t === 'fill_form') {
    const masks = []
    if (t === 'fill') { const m = parseMask(args.value); if (m) masks.push(m) }
    if (t === 'fill_form' && Array.isArray(args.elements)) for (const el of args.elements) { const m = parseMask(el?.value); if (m) masks.push(m) }
    if (masks.length) {
      let bank
      try { bank = readBank(defaultBankPath()) } catch { return deny('permission-signin', 'the saved-login list cannot be read, so Hax cannot sign in with a saved password; nothing was filled') }
      for (const name of masks) {
        const entry = bank?.entries?.[name]
        const hosts = Array.isArray(entry?.hosts) ? entry.hosts.filter(Boolean) : []
        if (!entry || !hosts.length) return deny('permission-signin', `there is no saved login named "${name}" for this sign-in; nothing was filled`)
        const allowedSite = hosts.every((h) => { try { return isSigninAllowed(root, h) && isCoveredBySigninAllow(h, 'sign_in') } catch { return false } })
        if (allowedSite) continue
        const host = hosts[0]
        const spec = signInSpec({ name, host, login: entry.login ?? null, save_credential: false })
        const found = ensureActionApproval(root, { ...spec, now: now() })
        if (!found.ok) return deny('permission-signin', found.error || 'the approval record cannot be used')
        if (found.state === 'declined') return deny('permission-signin-declined', 'The owner declined this sign-in. Do not retry.')
        if (found.state !== 'granted') return deny('permission-signin-pending', `Using a saved login on ${host} needs the owner's yes. The app shows the approval card${found.request?.id ? ` (${found.request.id})` : ''} inline in the conversation; tell the person what needs their yes and carry on with other work. Do not wait for it, and retry this sign-in only after the app hosts the grant.`)
        let used
        try { used = consumeActionGrant(root, spec, { grant_id: found.grant.grant_id, now: now() }) } catch (err) { return deny('permission-signin', String(err?.message ?? err)) }
        if (!used.ok) return deny('permission-signin-expired', `The sign-in approval is no longer valid (${used.reason || 'expired'}); ask the owner again.`)
      }
    }
  }
  // Typing a message and pressing its Send is one tool, compose; naming a button in `send` is a press like any other.
  if (t === 'click' || t === 'double_click' || (t === 'compose' && base?.actionLabel)) {
    const action = String(base?.actionLabel ?? '').trim()
    if (action && SUBMIT_LABEL.test(action)) {
      const frozen = submitFrozen(root)
      return deny('permission-submit-locked', `"${action}" would submit; Send an application is locked to Only when I name it${frozen ? ' and live submits are frozen' : ''}. Submit through HaxJobs with an owner approval grant.`)
    }
    if (base?.kind === 'deny' && base?.rule === 'browser-send') {
      const step = noteStep({ url: base.page, label: action, box: base.box })
      const row = step || CONNECT_LABEL.test(action) ? 'notes' : 'messages'
      if (value(row) === 'never') return deny(`permission-${row}-never`, `${label(row)} is set to Never; "${action || 'that control'}" is off.`)
      if (step && t !== 'double_click') {
        const at = now(), may = noteAllowed(root, { step, now: at })
        if (!may.ok) return deny(may.rule, may.reason)
        // Written before the press, so a send can never go uncounted; one that cannot be written does not go.
        try { recordPress(root, step, { now: at }) } catch (error) { return deny('permission-notes-closed', `the note cannot be counted (${String(error?.message ?? error)}), so it does not go.`) }
        return { kind: 'allow', over: 'browser-send' }
      }
      if (row === 'notes' && value('notes') === 'always' && !base.page) return deny('permission-notes-page', `it is not clear which page "${action}" is on. Call list_pages, find the button again, then press it.`)
      // A message typed and sent in one go follows the messages row. Only a plain Send in a message box is that: a post, a
      // comment, an invitation without its note and every other send stay refused by the base rule, whatever the row says.
      if (t === 'compose' && row === 'messages' && MESSAGE_SEND.test(action) && !PUBLIC_BOX.test(base.box ?? '')) return value('messages') === 'always' ? { kind: 'allow', over: 'browser-send' } : askMessage(root, base, args, { deny, now: now() })
      return null
    }
    if (t === 'compose') return block('prepare', 'typing a message')
    return block('prepare', `clicking (${t})`)
  }
  if (PREPARE_BROWSER.has(t)) return block('prepare', `changing a page (${t})`)
  return null
}

/** Ask first: the person sees the exact message on a card, and their Send lets this one press through, once. */
function askMessage(root, base, args, { deny, now }) {
  const out = messageGate(root, { url: base.page, to: args.to, text: args.text, now })
  if (out.ok) return { kind: 'allow', over: 'browser-send' }
  if (out.state === 'pending') return deny('permission-messages-card', 'the app is showing them a card with this exact message. Nothing was typed or sent. Stop here and tell them, in one line, that it is waiting for their Send. When they say it may go, make this same call again.')
  if (out.state === 'declined') return deny('permission-messages-declined', 'they said no to this message. Do not send it or ask again unless they bring it up.')
  if (out.state === 'edited') return deny('permission-messages-edited', `they changed the message before saying yes. Make the same call with exactly this text and nothing else: ${JSON.stringify(out.text)}`)
  return deny('permission-messages-unclear', `${out.error}. Nothing was typed or sent.`)
}
