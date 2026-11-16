// Plan 011 slice 3: stages 1 and 2 of the mail pipeline. Fetch new mail for one account over IMAP, read-only, and
// keep each message as a record in the mail store. Nothing here decides what a message is (stage 3) or writes to
// the timeline (stage 6).
import { readOnly } from './readonly.mjs'
import { secretFor, readCursor, writeCursor, recordId, writeRecord } from './store.mjs'

export const CAMPAIGN_START = '2026-10-21'
const TEXT_LIMIT = 20000
const LINK_LIMIT = 50

/** The real client, loaded only when mail is actually read, so the other hj tools need no install. */
export async function imapClient(account, pass) {
  const { ImapFlow } = await import('imapflow')
  return new ImapFlow({ host: account.host, port: account.port, secure: account.secure, auth: { user: account.user, pass }, logger: false })
}

const domainOf = (address) => (address?.split('@')[1] ?? '').toLowerCase()

function links(html, text) {
  const found = new Set()
  for (const m of (html ?? '').matchAll(/href\s*=\s*["']([^"']+)["']/gi)) if (/^https?:/i.test(m[1])) found.add(m[1])
  for (const m of (text ?? '').matchAll(/https?:\/\/[^\s<>()[\]"']+/gi)) found.add(m[0].replace(/[.,;:]+$/, ''))
  return [...found].slice(0, LINK_LIMIT)
}

const stripHtml = (html) => (html ?? '').replace(/<style[\s\S]*?<\/style>|<script[\s\S]*?<\/script>/gi, ' ')
  .replace(/<br\s*\/?>|<\/p>|<\/div>|<\/tr>|<\/li>/gi, '\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim()

/** Turns a raw message into a record: who, when, what, and the plain text. No decision yet. */
export async function toRecord(source, { account, mailbox, uid, uidValidity, internalDate, now = new Date() }) {
  const { simpleParser } = await import('mailparser')
  const p = await simpleParser(source, { skipImageLinks: true })
  const from = p.from?.value?.[0] ?? {}
  const text = (p.text && p.text.trim()) ? p.text : stripHtml(typeof p.html === 'string' ? p.html : '')
  const date = (p.date ?? internalDate ?? now)
  return {
    id: recordId(p.messageId, `${account.label}|${mailbox}|${uidValidity}|${uid}`),
    account: account.label,
    mailbox,
    uid,
    uid_validity: String(uidValidity),
    message_id: p.messageId ?? null,
    date: new Date(date).toISOString(),
    from: { address: (from.address ?? '').toLowerCase(), name: from.name ?? '', domain: domainOf(from.address) },
    reply_to: p.replyTo?.value?.[0]?.address?.toLowerCase() ?? null,
    to: (p.to?.value ?? []).map((x) => x.address?.toLowerCase()).filter(Boolean),
    subject: p.subject ?? '',
    text: text.slice(0, TEXT_LIMIT),
    text_cut: text.length > TEXT_LIMIT,
    links: links(typeof p.html === 'string' ? p.html : '', text),
    attachments: (p.attachments ?? []).map((a) => a.filename).filter(Boolean),
    own: (from.address ?? '').toLowerCase() === account.user.toLowerCase(),
    bulk: Boolean(p.headers?.has?.('list-unsubscribe') || /bulk|list/i.test(String(p.headers?.get?.('precedence') ?? ''))),
    fetched_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
    recognised: null,
    match: null,
  }
}

/**
 * Reads new mail for one account. With a cursor from the last run (same UIDVALIDITY), only messages after it; with no
 * cursor, or `since` given, everything since that date (the backfill). `dryRun` reads and counts, and writes nothing.
 * `makeClient(account, pass)` is injectable for tests. Returns counts only: subjects and addresses stay in the store.
 */
export async function fetchAccount({ mailDir, account, since = null, dryRun = false, makeClient = imapClient, now = new Date() }) {
  const client = readOnly(await makeClient(account, secretFor(mailDir, account.label)))
  const summary = { account: account.label, mailboxes: [], fetched: 0, new_records: 0, already_kept: 0, dry_run: dryRun }
  const cursor = readCursor(mailDir, account.label) ?? { mailboxes: {} }
  await client.connect()
  try {
    for (const mailbox of account.mailboxes) {
      // The proof that reading changed nothing: the unread count before and after (Plan 011, proof floor 1).
      const unseen = async () => { try { return (await client.status(mailbox, { unseen: true })).unseen ?? null } catch { return null } }
      const unseenBefore = await unseen()
      const lock = await client.getMailboxLock(mailbox, { readOnly: true })
      try {
        const box = client.mailbox
        const uidValidity = String(box.uidValidity)
        const prev = cursor.mailboxes?.[mailbox]
        const fresh = !prev || prev.uid_validity !== uidValidity || since
        let uids
        if (fresh) {
          const from = new Date(`${since ?? CAMPAIGN_START}T00:00:00Z`)
          uids = await client.search({ since: from }, { uid: true })
        } else {
          uids = (await client.search({ uid: `${prev.last_uid + 1}:*` }, { uid: true })).filter((u) => u > prev.last_uid)
        }
        uids = [...(uids || [])].sort((a, b) => a - b)
        let last = fresh ? 0 : prev.last_uid
        if (uids.length) {
          for await (const msg of client.fetch(uids, { uid: true, source: true, internalDate: true }, { uid: true })) {
            summary.fetched++
            const record = await toRecord(msg.source, { account, mailbox, uid: msg.uid, uidValidity, internalDate: msg.internalDate, now })
            if (!dryRun) { if (writeRecord(mailDir, record)) summary.new_records++; else summary.already_kept++ }
            last = Math.max(last, msg.uid)
          }
        }
        summary.mailboxes.push({ mailbox, uid_validity: uidValidity, from_scratch: Boolean(fresh), messages: uids.length, unseen_before: unseenBefore })
        cursor.mailboxes = { ...(cursor.mailboxes ?? {}), [mailbox]: { uid_validity: uidValidity, last_uid: Math.max(last, prev && !fresh ? prev.last_uid : 0) } }
      } finally { lock.release() }
      const entry = summary.mailboxes.at(-1)
      if (entry?.mailbox === mailbox) { entry.unseen_after = await unseen(); entry.unread_unchanged = entry.unseen_before === entry.unseen_after }
    }
  } finally {
    await client.logout().catch(() => {})
  }
  if (!dryRun) writeCursor(mailDir, account.label, { ...cursor, synced_at: now.toISOString().replace(/\.\d{3}Z$/, 'Z') })
  return summary
}
