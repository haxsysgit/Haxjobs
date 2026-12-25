// Plan 047 (owner, 23 December): an email or a reply in the person's name. Hax writes it here; nothing is sent. The person
// reads it on a card, changes what they like and presses Send, and the app sends it (hj/lib/outbox.mjs).
import { paths } from '../root.mjs'
import { addresses, cardFor, changedCard } from '../outbox.mjs'
import { findFiles, filesFor } from './files.mjs'
import { accountFor, providerFor } from './account.mjs'
import { mailToolPermission } from './tool-permissions.mjs'
import { accountStatus, formatAddress, gmailId } from './provider.mjs'

const TOOL = 'mail_compose'

/** The mailbox a card sends from, as the app's Send button needs it. Says plainly when it cannot send. */
export function mailboxFor(root, { provider = null } = {}) {
  return async (label) => {
    const refuse = (message) => { throw Object.assign(new Error(message), { status: 409 }) }
    if (mailToolPermission(root, TOOL) === 'never') refuse('Send an email is set to Never in Connectors, Gmail. Change it there first.')
    const account = accountFor(root, label)
    if (!provider && !accountStatus(root, account).connected) refuse('Your mailbox needs to be connected again. Open Connectors, Gmail, then press Send again.')
    const mail = await providerFor(root, account, { provider })
    if (typeof mail.send !== 'function') refuse('This mailbox can only be read. Connect it through Google to send from here.')
    const name = String(paths(root).person?.full_name ?? '').trim()
    return { getMessage: (...a) => mail.getMessage(...a), send: (m) => mail.send({ ...m, from_name: name }) }
  }
}

export async function mailCompose(root, {
  to = null, cc = null, subject = '', body, reply_to_message_id: replyTo = null, why = '', app_id: appId = null, account = null, files = null,
  provider = null, now = new Date(), dryRun = false,
} = {}) {
  if (mailToolPermission(root, TOOL) === 'never') throw new Error(`${TOOL}: the person set Send an email to Never in the Gmail connector. It is off, so nothing was written.`)
  const acct = accountFor(root, account)
  const mail = await providerFor(root, acct, { provider })
  if (typeof mail.send !== 'function') throw new Error(`${TOOL}: this mailbox can only be read, so an email cannot go from it`)
  let toList = addresses(to, `${TOOL}: to`), replying = null, heading = String(subject ?? '').trim()
  const messageId = typeof replyTo === 'string' && replyTo.trim() ? gmailId(replyTo.trim()) : null
  if (messageId) {
    // Who wrote, and where a reply goes, come from the message itself and never from what Hax says about it.
    const m = await mail.getMessage(messageId, { format: 'metadata' })
    const from = m.from?.address ?? '', back = m.reply_to || from
    if (!toList.length) toList = m.own ? addresses(m.to, `${TOOL}: to`) : addresses(back, `${TOOL}: to`)
    if (!heading) heading = /^re:/i.test(m.subject.trim()) ? m.subject.trim() : `Re: ${m.subject}`.trim()
    replying = { from: formatAddress(m.from), address: from, date: m.date, subject: m.subject, view_url: m.view_url ?? null }
  }
  if (!toList.length) throw new Error(`${TOOL}: say who it goes to in \`to\`, or give reply_to_message_id`)
  const text = String(body ?? '').replace(/\r\n?/g, '\n').trim()
  if (!text) throw new Error(`${TOOL}: body must hold the words of the email`)
  if (/[\r\n]/.test(heading)) throw new Error(`${TOOL}: subject must be one line`)
  // Asked to change one: what the person set on it themselves stays, unless Hax was asked to change that too.
  const before = changedCard(root, { channel: 'email', to: toList, subject: heading, reply_to_message_id: messageId }, { now })
  if (before && messageId && !addresses(to, `${TOOL}: to`).length) toList = before.to
  let attached
  if (files === null || files === undefined) { try { attached = filesFor(root, before?.files) } catch { attached = [] } } else attached = findFiles(root, files, { app_id: appId })
  const payload = {
    channel: 'email', account: acct.label, from: String(acct.user ?? ''), to: toList, cc: (cc === null || cc === undefined ? before?.cc ?? [] : addresses(cc, `${TOOL}: cc`)).filter((a) => !toList.includes(a)), subject: heading, body: text,
    reply_to_message_id: messageId, replying, why: String(why ?? '').replace(/\s+/g, ' ').trim().slice(0, 240) || null, app_id: appId || before?.app_id || null, files: attached,
  }
  const shown = { to: payload.to, cc: payload.cc, subject: payload.subject, reply: Boolean(messageId), files: attached.map((f) => f.name) }
  if (dryRun) return { dry_run: true, would_show: shown }
  const card = cardFor(root, payload, { now })
  if (card.state === 'declined') return { ok: false, stopped: 'declined', ...shown, said: 'They have already said no to this exact email. Do not write it again unless they ask.' }
  return { waiting: true, card: card.request.id, ...shown, said: 'It is on a card for them to read, change and send. Nothing has been sent, and only they can send it. Tell them it is ready, in one line; do not paste it again.' }
}
