// Plan 042 S7: protected mailbox lookup for one-time codes. It searches recent mail for the site's own sender, lets the
// shared lookup find one recent code, and returns only an opaque reference, expiry and host-only token. The code value
// and message bodies never leave this module. Mail tools are injected so tests use fakes; real calls use the Gmail
// connector and its own permissions.
import { lookupOneTimeCode } from './code-lookup.mjs'
import { createCodeVault } from './code-vault.mjs'

export const CODE_MAIL_SCHEMA = 'hax.codeLookupMail/1'
const clean = (v) => (typeof v === 'string' ? v.trim() : '')

function messageOf(raw) {
  if (!raw || typeof raw !== 'object') return null
  const headers = raw.headers && typeof raw.headers === 'object' ? raw.headers : {}
  const from = clean(raw.from ?? headers.from ?? headers.From ?? raw.sender)
  const text = clean(raw.text ?? raw.plain ?? raw.body ?? raw.snippet ?? raw.preview ?? '')
  const subject = clean(raw.subject ?? headers.subject ?? headers.Subject ?? '')
  let received = raw.received_at ?? raw.date ?? headers.date ?? headers.Date ?? null
  if (!received && raw.internalDate !== undefined && raw.internalDate !== null) { const ms = Number(raw.internalDate); if (Number.isFinite(ms)) received = new Date(ms).toISOString() }
  return { id: clean(raw.id ?? raw.message_id ?? raw.messageId), from, subject, text: [subject, text].filter(Boolean).join('\n'), received_at: received }
}

/**
 * Search recent mail for the site's own code message and hold one code in the vault. Returns
 * `{ ok, reference, expires_at, purpose, host, token? }`; the caller keeps the token host-side and gives the model only
 * the reference and expiry. `search`/`thread` default to the mail tools; `messages` may be given directly in tests.
 */
export async function lookupCodeFromMail(root, {
  origin,
  purpose = 'one_time',
  now = new Date(),
  vault = null,
  account = null,
  search = null,
  thread = null,
  messages = null,
  withinMs = 15 * 60_000,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const box = vault ?? createCodeVault({ now: () => at })
  let list = messages
  if (!Array.isArray(list)) {
    if (typeof search !== 'function' || typeof thread !== 'function') throw new Error('code mail lookup: mail search and thread readers are not available')
    const host = (() => { try { return new URL(String(origin)).hostname.toLowerCase() } catch { return '' } })()
    const q = `from:${host} ${purpose === 'reset' ? 'reset password' : 'verification'} code`
    let found
    try { found = await search({ q, account, max: 5 }) } catch (error) { return { ok: false, error: `The mailbox could not be searched: ${String(error?.message ?? error).slice(0, 160)}`, purpose } }
    const threads = Array.isArray(found?.threads) ? found.threads : []
    list = []
    for (const t of threads.slice(0, 5)) {
      const id = clean(t?.id ?? t?.thread_id ?? t?.threadId)
      if (!id) continue
      let got
      try { got = await thread({ thread_id: id, format: 'plain', account }) } catch { continue }
      const threadValue = got?.thread ?? got
      const msgs = Array.isArray(threadValue?.messages) ? threadValue.messages : Array.isArray(threadValue) ? threadValue : []
      for (const m of msgs) { const mapped = messageOf(m); if (mapped) list.push(mapped) }
    }
  }
  const out = lookupOneTimeCode(list, { origin, purpose, now: at, withinMs, vault: box, keepToken: true })
  if (!out.ok) return { ok: false, error: out.error, purpose }
  const token = out.vault_token
  return { schema: CODE_MAIL_SCHEMA, ok: true, reference: out.reference, expires_at: out.expires_at, purpose: out.purpose, host: out.host, ...(token ? { token } : {}) }
}


/**
 * Look up a recent one-time sign-in link (a magic link) for the site. The link is held in the shared vault under
 * purpose `link`; only the opaque reference, expiry and host-only token come back. The link is never returned to the
 * model. `search`/`thread` are injected as in lookupCodeFromMail; `messages` may be given directly in tests.
 */
export async function lookupSignInLinkFromMail(root, {
  origin,
  purpose = 'link',
  now = new Date(),
  vault = null,
  account = null,
  search = null,
  thread = null,
  messages = null,
  withinMs = 10 * 60_000,
} = {}) {
  const at = now instanceof Date ? now : new Date(now)
  const box = vault ?? createCodeVault({ now: () => at })
  let target
  try { target = new URL(String(origin)) } catch { return { ok: false, error: 'The sign-in link lookup needs an exact HTTPS origin.', purpose } }
  if (target.protocol !== 'https:' || target.pathname !== '/' || target.search || target.hash) return { ok: false, error: 'The sign-in link lookup needs an exact HTTPS origin such as https://elexon.teamtailor.com.', purpose }
  const host = target.hostname.toLowerCase()
  const brand = host.split('.')[0]
  let list = messages
  if (!Array.isArray(list)) {
    if (typeof search !== 'function' || typeof thread !== 'function') throw new Error('code mail lookup: mail search and thread readers are not available')
    const q = `from:${brand} (log in OR sign in OR login)`
    let found
    try { found = await search({ q, account, max: 10 }) } catch (error) { return { ok: false, error: `The mailbox could not be searched: ${String(error?.message ?? error).slice(0, 160)}`, purpose } }
    const threads = Array.isArray(found?.threads) ? found.threads : []
    list = []
    for (const t of threads.slice(0, 8)) {
      const id = clean(t?.id ?? t?.thread_id ?? t?.threadId)
      if (!id) continue
      let got
      try { got = await thread({ thread_id: id, format: 'plain', account }) } catch { continue }
      const threadValue = got?.thread ?? got
      const msgs = Array.isArray(threadValue?.messages) ? threadValue.messages : Array.isArray(threadValue) ? threadValue : []
      for (const m of msgs) { const mapped = messageOf(m); if (mapped) list.push(mapped) }
    }
  }
  const LINK_PATH = /(session|signin|sign-in|login|log-in|magic|auth|verify|confirm|token)/i
  const nowMs = at.getTime()
  for (const m of list) {
    // A sign-in link is short-lived: only a message that arrived inside the window can start a sign-in.
    const got = Date.parse(String(m?.received_at ?? ''))
    if (!Number.isFinite(got) || nowMs - got > withinMs || got > nowMs + 60_000) continue
    const urls = String(m?.text ?? '').match(/https?:\/\/[^\s"'<>()]+/g) ?? []
    for (const raw of urls) {
      let u
      try { u = new URL(raw) } catch { continue }
      if (u.protocol !== 'https:' || u.hostname.toLowerCase() !== host) continue
      if (!LINK_PATH.test(u.pathname)) continue
      const created = box.create({ value: u.href, origin: target.origin, purpose: 'link', ttlMs: withinMs })
      return { schema: CODE_MAIL_SCHEMA, ok: true, reference: created.reference, expires_at: created.expires_at, purpose: 'link', host, token: created.token }
    }
  }
  return { ok: false, error: 'No recent sign-in link from this site was found.', purpose }
}
