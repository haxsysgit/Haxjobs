// Plan 011.5 M0/M1: mail_notify, kept apart from the read path.
//
// The only outbound mail HaxJobs sends goes from the person's own Gmail to the signed-in address, through a fixed
// template. No recipient is accepted from a caller, no mail or advert text is copied into the body, and the read path
// never imports this module. The Gmail connector's permission for mail_notify defaults to Needs approval; the person
// can set it to Always allow or Never. The provider checks the recipient once more before sending.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { display, paths } from '../root.mjs'
import { loadAccounts } from './store.mjs'
import { getProvider } from './provider.mjs'
import { requireMailTool } from './tool-permissions.mjs'

export const NOTIFY_KINDS = ['morning', 'urgent']

/** The two fixed messages. Nothing from a mail, an advert or a tool caller reaches these strings. */
export const NOTIFY_TEMPLATES = Object.freeze({
  morning: Object.freeze({
    subject: 'HaxJobs: your morning',
    text: 'Good morning. Your HaxJobs morning is ready in the app.\n\nThis is a fixed HaxJobs notification. Open HaxJobs to see what needs you.\n',
  }),
  urgent: Object.freeze({
    subject: 'HaxJobs: something needs you',
    text: 'Something in HaxJobs needs you today.\n\nThis is a fixed HaxJobs notification. Open HaxJobs to see what needs you.\n',
  }),
})

function accountFor(accounts, label) {
  if (label) {
    const found = accounts.find((a) => a.label === label)
    if (!found) throw new Error(`mail_notify: no account labelled "${label}"`)
    if (found.provider !== 'gmail') throw new Error(`mail_notify: ${label} is not a Gmail account; the notification goes from the person's own Gmail`)
    return found
  }
  const found = accounts.find((a) => a.provider === 'gmail')
  if (!found) throw new Error('mail_notify: no Gmail account is connected; the notification goes from the person\'s own Gmail')
  return found
}

function audit(root, entry) {
  const p = paths(root)
  const file = join(p.mail, 'notify.jsonl')
  mkdirSync(dirname(file), { recursive: true })
  appendFileSync(file, JSON.stringify(entry) + '\n')
  return display(root, file)
}

/**
 * Sends one fixed HaxJobs notification to the signed-in address of the person's own Gmail account. Options: kind
 * ('morning' or 'urgent'), account (a label; defaults to the first Gmail account), provider (test injection). No
 * recipient argument exists: the address is the account's own, and the provider checks it again before sending.
 */
export async function mailNotify(root, { kind, account = null, provider = null, dryRun = false, ownerApproved = false } = {}) {
  if (!NOTIFY_KINDS.includes(kind)) throw new Error(`mail_notify: kind must be ${NOTIFY_KINDS.join(' or ')}`)
  requireMailTool(root, 'mail_notify', { ownerApproved })
  const accounts = loadAccounts(paths(root).mail)
  const chosen = accountFor(accounts, account)
  const tpl = NOTIFY_TEMPLATES[kind]
  const to = String(chosen.user ?? '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error('mail_notify: the account has no valid signed-in address to send to')
  if (dryRun) return { account: chosen.label, kind, dry_run: true, would_send: { subject: tpl.subject, to: 'the signed-in address' } }
  const using = typeof provider === 'function' ? provider(chosen) : provider
  const mail = using ?? await getProvider(root, chosen)
  const sent = await mail.sendFixed({ to, subject: tpl.subject, text: tpl.text })
  const messageId = sent?.message_id ?? sent?.id ?? null
  const file = audit(root, {
    at: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
    kind,
    subject: tpl.subject,
    ...(messageId ? { message_id: messageId } : {}),
  })
  return { account: chosen.label, kind, sent: { subject: tpl.subject, ...(messageId ? { message_id: messageId } : {}) }, file }
}
