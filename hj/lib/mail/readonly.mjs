// Plan 011 slice 3: the mail client can only read. The owner chose an app password over IMAP (2026-11-15), and an
// app password can do anything in the mailbox, so the limit is enforced here, in code, not left to the agent: the
// client is wrapped so that every method that changes a mailbox throws before anything reaches the server, and
// every mailbox is opened read-only (IMAP EXAMINE), so no message is marked as read either.

/** The client methods a read needs. Anything else that is a function is refused. */
export const ALLOWED = new Set([
  'connect', 'logout', 'close',
  'getMailboxLock', 'mailboxOpen', 'mailboxClose',
  'status', 'list', 'search', 'fetch', 'fetchOne', 'fetchAll', 'download', 'noop',
  'on', 'once', 'off', 'removeListener', 'removeAllListeners', 'emit',
])

/** Methods named here are refused with a plain reason; the list is for the message and the tests. */
export const WRITES = [
  'messageFlagsAdd', 'messageFlagsRemove', 'messageFlagsSet', 'setFlagColor', 'messageDelete', 'messageMove',
  'messageCopy', 'append', 'mailboxCreate', 'mailboxDelete', 'mailboxRename', 'mailboxSubscribe',
  'mailboxUnsubscribe', 'idle', 'exec',
]

export class WriteRefused extends Error {}

/**
 * Wraps an ImapFlow-like client. Reads pass through; a mailbox is always opened read-only; any other method throws
 * WriteRefused without calling the client.
 */
export function readOnly(client) {
  return new Proxy(client, {
    get(target, prop, receiver) {
      const value = Reflect.get(target, prop, receiver)
      const refuse = typeof prop === 'string' && (WRITES.includes(prop) || (typeof value === 'function' && !ALLOWED.has(prop)))
      if (!refuse && (typeof value !== 'function' || typeof prop !== 'string')) return value
      if (refuse) {
        return () => { throw new WriteRefused(`mail: ${prop} is refused; HaxJobs only reads mail (Plan 011)`) }
      }
      if (prop === 'getMailboxLock' || prop === 'mailboxOpen') {
        return (path, opts = {}) => value.call(target, path, { ...opts, readOnly: true })
      }
      // fetch needs no change: in a mailbox opened with EXAMINE the server sets no flag, \Seen included.
      return value.bind(target)
    },
  })
}
