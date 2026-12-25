// A fake IMAP server for the mail tests (Plan 011): no real mailbox is touched in tests.

export const raw = ({ id, from = 'Acme Talent <no-reply@ashbyhq.com>', subject = 'Thanks for applying to Acme', date = 'Mon, 10 Nov 2026 09:00:00 +0000', body = 'Hi Arinze, thank you for applying for the AI Engineer role at Acme.', html = null }) => [
  `From: ${from}`, 'To: applicant@example.com', `Subject: ${subject}`, `Date: ${date}`, `Message-ID: <${id}@mail.example>`, 'MIME-Version: 1.0',
  html ? 'Content-Type: text/html; charset=utf-8' : 'Content-Type: text/plain; charset=utf-8', '', html ?? body, '',
].join('\r\n')

/** A fake ImapFlow: one INBOX, messages by uid, and a record of every call. */
export class FakeImap {
  constructor(messages, { uidValidity = 7n } = {}) { this.messages = messages; this.uidValidity = uidValidity; this.calls = []; this.opened = [] }
  async connect() { this.calls.push('connect') }
  async status() { return { unseen: 4 } }
  async logout() { this.calls.push('logout') }
  async getMailboxLock(path, opts) {
    this.opened.push({ path, opts })
    this.mailbox = { path, uidValidity: this.uidValidity, exists: this.messages.length }
    return { release: () => this.calls.push('release') }
  }
  async search(q) {
    this.calls.push(['search', q])
    if (q.uid) { const lo = Number(q.uid.split(':')[0]); const all = this.messages.map((m) => m.uid); return all.filter((u) => u >= lo).concat(all.length ? [Math.max(...all)] : []) }
    return this.messages.filter((m) => !q.since || m.internalDate >= q.since).map((m) => m.uid)
  }
  async *fetch(uids) { for (const m of this.messages) if (uids.includes(m.uid)) yield { uid: m.uid, source: Buffer.from(m.source), internalDate: m.internalDate } }
  async messageFlagsAdd() { this.calls.push('WRITE') }
  async messageDelete() { this.calls.push('WRITE') }
  async append() { this.calls.push('WRITE') }
}
