// Plan 011.5, 16 December 2026: the Gmail connector's view shaping, pure over the mail and mail_permissions reads.
// The connector page follows Claude's Gmail connector (the owner's images): a status for the account, the tools
// grouped read-only, write and sorting, and each tool's permission (Always allow, Needs approval, Never).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const clean = (value) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')
const asList = (value) => (Array.isArray(value) ? value : [])

/** "16 Dec 13:31" in London, from an ISO time; null when there is none. */
export function lastReadLabel(iso) {
  const ms = Date.parse(String(iso ?? ''))
  if (!Number.isFinite(ms)) return null
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(ms))
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]))
    return `${Number(p.day)} ${MONTHS[Number(p.month) - 1]} ${p.hour}:${p.minute}`
  } catch {
    const d = new Date(ms)
    return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`
  }
}

/**
 * The Gmail connection's state, from the `mail` read (`hj mail accounts --json`). A Gmail account is the one with
 * provider gmail; an old IMAP account is not the connector. `canConnect` is false while the Desktop app OAuth client
 * is not set up on this computer.
 */
export function connectorStatus(mail = null) {
  const accounts = asList(mail?.accounts).filter((a) => a && typeof a === 'object')
  const gmail = accounts.find((a) => a.provider === 'gmail') ?? null
  const clientReady = mail ? mail.gmail_client_ready !== false : true
  if (gmail) {
    const lastRead = lastReadLabel(gmail.synced_at)
    const records = Number.isFinite(Number(gmail.records)) ? Number(gmail.records) : null
    if (gmail.needs_reconnect === true) {
      const reason = clean(gmail.reconnect_reason) || 'sign-in needed'
      return {
        key: 'reconnect', label: 'Sign-in needed', tone: 'warn', accountText: 'Sign-in needed',
        detail: `Google sign-in needs renewing (${reason}). Reconnect to start reading mail again.`,
        canConnect: clientReady, canDisconnect: true, connected: false, lastRead, records,
      }
    }
    if (gmail.connected === true) {
      return {
        key: 'connected', label: 'Connected', tone: 'ok', accountText: 'Connected',
        detail: null, canConnect: true, canDisconnect: true, connected: true, lastRead, records,
      }
    }
    return {
      key: 'not_connected', label: 'Not connected', tone: 'muted', accountText: 'Not connected',
      detail: clientReady ? 'Connect your Gmail to let Hax read replies, job alerts and interview invites.' : 'Google sign-in is not set up on this computer yet.',
      canConnect: clientReady, canDisconnect: true, connected: false, lastRead, records,
    }
  }
  return {
    key: clientReady ? 'none' : 'not_set_up',
    label: clientReady ? 'Not connected' : 'Not set up',
    tone: 'muted',
    accountText: clientReady ? 'Not connected' : 'Not set up',
    detail: clientReady ? 'Connect your Gmail to let Hax read replies, job alerts and interview invites.' : 'Google sign-in is not set up on this computer yet.',
    canConnect: clientReady,
    canDisconnect: false,
    connected: false,
    lastRead: null,
    records: null,
  }
}

/** The tools of one permission group, shaped from the `mail_permissions` read. */
export function toolsOfGroup(policy = null, groupId = null) {
  const rows = asList(policy?.tools).filter((t) => t && typeof t === 'object')
  return groupId ? rows.filter((t) => t.group === groupId) : rows
}

/** The names shown in the connector card's three tool lists, in catalog order. */
export function overviewTools(policy = null) {
  const rows = toolsOfGroup(policy)
  const ids = (group) => rows.filter((t) => t.group === group).map((t) => t.id)
  return { read: ids('read'), write: ids('write'), sort: ids('sort') }
}

/** The permission rows grouped for the Permissions tab: every group keeps its tools in catalog order. */
export function permissionGroups(policy = null) {
  const groups = asList(policy?.groups).filter((g) => g && typeof g === 'object')
  const rows = toolsOfGroup(policy)
  return groups.map((g) => {
    const tools = rows.filter((t) => t.group === g.id)
    const values = new Set(tools.map((t) => t.value))
    return { id: g.id, label: clean(g.label), note: clean(g.note), tools, value: values.size === 1 ? [...values][0] : null }
  })
}
