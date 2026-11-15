// Plan 011: the mail commands every harness calls the same way (hj mail ..., and the MCP tools in slice 7).
// Outputs are counts, labels and dates: no subject, address or text leaves the mail store through them.
import { paths } from '../root.mjs'
import { loadAccounts, hasSecret, readCursor, listRecords } from './store.mjs'
import { fetchAccount, imapClient } from './fetch.mjs'

/** Each inbox: its label, whether a password is set, when it was last read, how many records are kept. */
export function mailAccounts(root) {
  const dir = paths(root).mail
  const accounts = loadAccounts(dir)
  return {
    mail_folder: dir,
    accounts: accounts.map((a) => {
      const c = readCursor(dir, a.label)
      return { label: a.label, host: a.host, mailboxes: a.mailboxes, password_set: hasSecret(dir, a.label), synced_at: c?.synced_at ?? null, records: listRecords(dir, a.label).length }
    }),
    note: accounts.length ? undefined : 'No accounts yet: the owner writes accounts.json and .secrets.env in the mail folder (Plan 011, slice 3).',
  }
}

/** Reads new mail for one account or all of them. A login failure stops that account at once (no retry). */
export async function mailSync(root, { account = null, since = null, dryRun = false, makeClient = imapClient } = {}) {
  const dir = paths(root).mail
  const all = loadAccounts(dir)
  const chosen = account ? all.filter((a) => a.label === account) : all
  if (account && !chosen.length) throw new Error(`mail: no account labelled "${account}" in accounts.json`)
  const results = []
  for (const a of chosen) {
    try {
      results.push(await fetchAccount({ mailDir: dir, account: a, since, dryRun, makeClient }))
    } catch (err) {
      results.push({ account: a.label, error: String(err.message ?? err).replace(/[\w.+-]+@[\w.-]+/g, '<address>'), stopped: true })
    }
  }
  return { results }
}
