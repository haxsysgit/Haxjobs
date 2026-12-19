// Plan 011.5 M0: the IMAP adapter behind the common provider interface.
//
// It wraps Plan 011's read-only fetch (`fetchAccount`) unchanged, so existing IMAP behaviour and tests stay exactly
// as they were: the same cursor, the same read-only client, the same unread-count proof. IMAP only reads new mail;
// the read and write tools beyond listNew throw MailUnsupported instead of pretending they work.
import { fetchAccount, imapClient } from '../fetch.mjs'
import { MailUnsupported } from '../provider.mjs'

export function createImapProvider(account, { mailDir = null, root = null, options = {} } = {}) {
  if (!mailDir) throw new Error('mail: the imap provider needs a mailDir')
  const makeClient = options.makeClient ?? imapClient
  const unsupported = (method) => async () => {
    throw new MailUnsupported(`mail: the imap provider has no ${method} (IMAP accounts only read new mail; connect Gmail for this tool)`)
  }
  return {
    name: 'imap',
    account,
    async listNew({ since = null, dryRun = false, now = new Date() } = {}) {
      const summary = await fetchAccount({ mailDir, account, since, dryRun, makeClient, now })
      return { provider: 'imap', ...summary }
    },
    search: unsupported('search'),
    getThread: unsupported('getThread'),
    getMessage: unsupported('getMessage'),
    getAttachment: unsupported('getAttachment'),
    listLabels: unsupported('listLabels'),
    createLabel: unsupported('createLabel'),
    file: unsupported('file'),
    createDraft: unsupported('createDraft'),
    sendFixed: unsupported('sendFixed'),
  }
}
