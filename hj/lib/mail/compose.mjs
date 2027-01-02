// Plan 047 (owner, 23 December): an email or a reply in the person's name. Hax writes it here; nothing is sent. The person
// reads it on a card, changes what they like and presses Send, and the app sends it (hj/lib/outbox.mjs).
// Plan 059 slice 3D: the card is one persistent draft artifact. A new compose makes a draft; a later call with draft_id
// edits that same draft, carries the omitted fields from its latest snapshot and appends a version.
import { paths } from '../root.mjs'
import { decideApproval, revokeGrant } from '../approvals.mjs'
import { readDraft, sameDraftPayload, saveNewComposeDraft, updateDraft } from '../artifacts.mjs'
import { addresses, cardFor, changedCard, DRAFT_REASONS } from '../outbox.mjs'
import { findFiles, filesFor } from './files.mjs'
import { accountFor, providerFor } from './account.mjs'
import { mailToolPermission } from './tool-permissions.mjs'
import { accountStatus, formatAddress, gmailId } from './provider.mjs'

const TOOL = 'mail_compose'
const SAID = 'It is on a card for them to read, change and send. Nothing has been sent, and only they can send it. Tell them it is ready, in one line; do not paste it again.'
const SAID_EDIT = 'The same draft is updated on its card for them to read, change and send. Nothing has been sent, and only they can send it. Tell them what changed, in one line; do not paste it again.'
const SAID_DECLINED = 'They have already said no to this exact email. Do not write it again unless they ask.'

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

/** Close the old pending card before Hax writes a newer version, with the plain reason the draft was updated. */
function closeOldCard(root, request, now) {
  if (!request) return
  if (request.state === 'pending') {
    const declined = decideApproval(root, { id: request.id, decision: 'decline', by: 'hax', reason: DRAFT_REASONS.update, now })
    if (!declined.ok) throw new Error(`${TOOL}: the earlier card could not be closed (${declined.reason})`)
  } else if (request.state === 'active' && request.grant_id) {
    const revoked = revokeGrant(root, { grant_id: request.grant_id, by: 'hax', reason: DRAFT_REASONS.update, now })
    if (!revoked.ok) throw new Error(`${TOOL}: the earlier send grant could not be closed (${revoked.reason})`)
  }
}

const variantList = (value, fallbackSubject) => {
  if (value === null || value === undefined) return null
  if (!Array.isArray(value) || value.length < 2 || value.length > 4) throw new Error(`${TOOL}: give two to four variants, each with a short label and a body`)
  return value.map((variant, index) => {
    const label = String(variant?.label ?? '').trim().slice(0, 40) || String.fromCharCode(65 + index)
    const body = String(variant?.body ?? '').replace(/\r\n?/g, '\n').trim()
    if (!body) throw new Error(`${TOOL}: variant ${label} has no body`)
    const subject = variant?.subject !== undefined && variant?.subject !== null ? String(variant.subject).trim() : fallbackSubject
    if (/[\r\n]/.test(subject)) throw new Error(`${TOOL}: variant subject must be one line`)
    return { label, subject, body }
  })
}

export async function mailCompose(root, {
  to = null, cc = null, subject = null, body, reply_to_message_id: replyTo = null, why = '', app_id: appId = null, account = null, files = null, variants = null,
  draft_id: draftId = null, provider = null, now = new Date(), dryRun = false, dry_run: dryRunAlias = null,
} = {}) {
  if (mailToolPermission(root, TOOL) === 'never') throw new Error(`${TOOL}: the person set Send an email to Never in the Gmail connector. It is off, so nothing was written.`)
  const draftRef = typeof draftId === 'string' && draftId.trim() ? draftId.trim() : null
  const draft = draftRef ? readDraft(root, draftRef, { now }) : null
  if (draftRef && !draft) throw new Error(`${TOOL}: there is no draft with that id`)
  if (draft) {
    if (draft.record.state === 'cancelled' || draft.record.state === 'withdrawn') throw new Error(`${TOOL}: that draft has been put aside; write a new one, or ask the person to restore it from History`)
    if (draft.state === 'sent') throw new Error(`${TOOL}: that draft has already been sent`)
    if (!draft.payload) throw new Error(`${TOOL}: that draft has no email on it to edit`)
  }
  const snap = draft?.payload ?? null
  const given = (value) => value !== null && value !== undefined
  const acct = accountFor(root, account ?? snap?.account ?? null)
  const mail = await providerFor(root, acct, { provider })
  if (typeof mail.send !== 'function') throw new Error(`${TOOL}: this mailbox can only be read, so an email cannot go from it`)
  const messageId = given(replyTo) && String(replyTo).trim() ? gmailId(String(replyTo).trim()) : (snap?.reply_to_message_id ?? null)
  let replying = snap?.replying ?? null
  let fetched = null
  if (messageId) {
    // Who wrote, and where a reply goes, come from the message itself and never from what Hax says about it.
    const keepReply = Boolean(replying && snap && snap.reply_to_message_id === messageId)
    if (!keepReply) {
      const m = await mail.getMessage(messageId, { format: 'metadata' })
      const from = m.from?.address ?? '', back = m.reply_to || from
      fetched = { m, from, back }
      replying = { from: formatAddress(m.from), address: from, date: m.date, subject: m.subject, view_url: m.view_url ?? null }
    }
  }
  let toList = given(to) ? addresses(to, `${TOOL}: to`) : (draft && Array.isArray(snap.to) ? [...snap.to] : [])
  if (!toList.length && messageId && fetched) {
    const m = fetched.m
    toList = m.own ? addresses(m.to, `${TOOL}: to`) : addresses(fetched.back, `${TOOL}: to`)
  }
  let heading = given(subject) ? String(subject).trim() : (draft && typeof snap.subject === 'string' ? snap.subject.trim() : '')
  if (!heading && messageId && fetched) {
    const m = fetched.m
    heading = /^re:/i.test(m.subject.trim()) ? m.subject.trim() : `Re: ${m.subject}`.trim()
  }
  if (!toList.length) throw new Error(`${TOOL}: say who it goes to in \`to\`, or give reply_to_message_id`)
  // A draft edit that changes only the recipient or CC keeps the words already on the draft.
  const rawBody = (body === undefined || body === null) && draft ? snap.body : body
  const text = String(rawBody ?? '').replace(/\r\n?/g, '\n').trim()
  if (!text) throw new Error(`${TOOL}: body must hold the words of the email`)
  if (/[\r\n]/.test(heading)) throw new Error(`${TOOL}: subject must be one line`)
  // A new compose keeps the person's own changes to the card; an edit of one draft carries them from its snapshot.
  let before = null
  if (!draft) {
    before = changedCard(root, { channel: 'email', to: toList, subject: heading, reply_to_message_id: messageId }, { now })
    if (before && messageId && !addresses(to, `${TOOL}: to`).length) toList = before.to
  }
  let attached
  if (!given(files)) {
    if (draft) attached = filesFor(root, snap.files ?? [])
    else { try { attached = filesFor(root, before?.files) } catch { attached = [] } }
  } else attached = findFiles(root, files, { app_id: appId ?? snap?.app_id ?? null })
  const ccList = given(cc) ? addresses(cc, `${TOOL}: cc`) : (draft && Array.isArray(snap.cc) ? [...snap.cc] : (before?.cc ?? []))
  const variantsList = variants !== null && variants !== undefined ? variantList(variants, heading) : (draft && Array.isArray(snap.variants) ? snap.variants : null)
  const whyText = String(why ?? '').replace(/\s+/g, ' ').trim().slice(0, 240)
  const carriedWhy = draft && typeof snap.why === 'string' ? snap.why : null
  const payload = {
    channel: 'email', account: acct.label, from: String(acct.user ?? ''), to: toList, cc: ccList.filter((a) => !toList.includes(a)), subject: heading, body: text,
    reply_to_message_id: messageId, replying, why: whyText || carriedWhy || null,
    app_id: appId || (draft ? snap.app_id ?? null : before?.app_id || null), files: attached,
    ...(variantsList ? { variants: variantsList } : {}),
  }
  const shown = { to: payload.to, cc: payload.cc, subject: payload.subject, reply: Boolean(messageId), files: attached.map((f) => f.name) }
  if (dryRun || dryRunAlias === true) return { dry_run: true, would_show: shown, ...(draft ? { draft: draft.record.id } : {}) }
  if (draft) {
    const record = draft.record
    if (sameDraftPayload(draft.payload, payload)) {
      if (draft.request?.state === 'pending') {
        return { waiting: true, card: draft.request.id, draft: record.id, version: record.version, ...shown, said: SAID_EDIT }
      }
      // A card that ran out is asked again; a real no stays a no and the same draft is kept.
      if (draft.request?.state === 'active') closeOldCard(root, draft.request, now)
      const card = cardFor(root, payload, { now })
      if (card.state === 'declined') return { ok: false, stopped: 'declined', draft: record.id, ...shown, said: SAID_DECLINED }
      if (!(card.state === 'pending' && card.request?.id)) throw new Error(`${TOOL}: the send card could not be prepared`)
      const saved = updateDraft(root, { id: record.id, requestId: card.request.id, payload, now, by: 'hax' })
      if (!saved.ok) throw new Error(`${TOOL}: the draft could not be saved (${saved.reason})`)
      return { waiting: true, card: card.request.id, draft: record.id, version: saved.version, ...shown, said: SAID_EDIT }
    }
    closeOldCard(root, draft.request, now)
    const card = cardFor(root, payload, { now })
    if (card.state === 'declined') return { ok: false, stopped: 'declined', draft: record.id, ...shown, said: SAID_DECLINED }
    if (!(card.state === 'pending' && card.request?.id)) throw new Error(`${TOOL}: the send card could not be prepared`)
    const saved = updateDraft(root, { id: record.id, requestId: card.request.id, payload, now, by: 'hax' })
    if (!saved.ok) throw new Error(`${TOOL}: the draft could not be saved (${saved.reason})`)
    return { waiting: true, card: card.request.id, draft: record.id, version: saved.version, ...shown, said: SAID_EDIT }
  }
  const card = cardFor(root, payload, { now })
  if (card.state === 'declined') return { ok: false, stopped: 'declined', ...shown, said: SAID_DECLINED }
  if (!(card.state === 'pending' && card.request?.id)) throw new Error(`${TOOL}: the send card could not be prepared`)
  const saved = saveNewComposeDraft(root, { requestId: card.request.id, payload, now, by: 'hax' })
  if (!saved.ok) throw new Error(`${TOOL}: the draft could not be saved (${saved.reason})`)
  return { waiting: true, card: card.request.id, draft: saved.id, version: saved.version, ...shown, said: SAID }
}
