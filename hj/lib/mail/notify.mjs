// Plan 011.5 M0/M1: mail_notify, kept apart from the read path.
//
// The only outbound mail HaxJobs sends goes from the person's own Gmail to the signed-in address, through a fixed
// template. No recipient is accepted from a caller, no mail or advert text is copied into the body, and the read path
// never imports this module. The Gmail connector's permission for mail_notify defaults to Needs approval; the person
// can set it to Always allow or Never. The provider checks the recipient once more before sending.
import { appendFileSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { display, paths } from '../root.mjs'
import { loadAccounts } from './store.mjs'
import { getProvider } from './provider.mjs'
import { requireMailTool } from './tool-permissions.mjs'
import { readUserSettings } from '../user-settings.mjs'
import { zoneFor } from '../place.mjs'
import { mailActionPayload } from './approval.mjs'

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

const partsIn = (zone, date) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date).map((p) => [p.type, p.value]))
const dayOf = (p) => `${p.year}-${p.month}-${p.day}`

/** The person's own limits from Settings: no notice in quiet hours, and no more in one day than their budget. */
function heldBy(root, now) {
  const { quiet_hours: quiet, daily_budget: budget } = readUserSettings(root).notifications
  const zone = zoneFor(root)
  const at = partsIn(zone, now)
  const time = `${at.hour}:${at.minute}`
  const inside = quiet.start <= quiet.end ? time >= quiet.start && time < quiet.end : time >= quiet.start || time < quiet.end
  if (quiet.enabled && inside) return `quiet hours run from ${quiet.start} to ${quiet.end}`
  let sent = 0
  try {
    for (const line of readFileSync(join(paths(root).mail, 'notify.jsonl'), 'utf8').split('\n')) {
      if (line.trim() && dayOf(partsIn(zone, new Date(JSON.parse(line).at))) === dayOf(at)) sent += 1
    }
  } catch (error) { if (error?.code !== 'ENOENT') return 'the list of notices already sent cannot be read' }
  return sent >= budget ? `today's limit of ${budget} ${budget === 1 ? 'notice' : 'notices'} is reached` : null
}

/**
 * Sends one fixed HaxJobs notification to the signed-in address of the person's own Gmail account. Options: kind
 * ('morning' or 'urgent'), account (a label; defaults to the first Gmail account), provider (test injection). No
 * recipient argument exists: the address is the account's own, and the provider checks it again before sending.
 */
export async function mailNotify(root, { kind, account = null, provider = null, dryRun = false, now = new Date() } = {}) {
  if (!NOTIFY_KINDS.includes(kind)) throw new Error(`mail_notify: kind must be ${NOTIFY_KINDS.join(' or ')}`)
  // Checked before the permission, so an approval is never used up on a notice that may not go.
  const held = heldBy(root, now)
  if (held) throw new Error(`mail_notify: not sent, because ${held}. It is the person's choice in Settings; do not retry now.`)
  requireMailTool(root, 'mail_notify', { payload: mailActionPayload('mail_notify', { kind, account }) })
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
    at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    kind,
    subject: tpl.subject,
    ...(messageId ? { message_id: messageId } : {}),
  })
  return { account: chosen.label, kind, sent: { subject: tpl.subject, ...(messageId ? { message_id: messageId } : {}) }, file }
}
