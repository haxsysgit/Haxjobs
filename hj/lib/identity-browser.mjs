// Plan 042 S7: the separate browser worker that fills a sign-in, sign-up, code or reset page and reads what the page
// says. It talks to the HaxJobs browser through an injected tool caller, never to the model. Passwords and codes go in
// as values for the password/code boxes only; results and evidence never carry them. It never solves a CAPTCHA or a
// security check: the page outcome says check_page and the run stops for the owner.
export const BROWSER_WORKER_SCHEMA = 'hax.browserWorker/1'

const clean = (v) => (typeof v === 'string' ? v.trim() : '')
const LABEL_UID = /uid=([^\s]+)\s+\S+\s+"([^"]+)"/g
const normal = (s) => clean(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

function nodesOf(text) {
  const out = []
  LABEL_UID.lastIndex = 0
  let m
  while ((m = LABEL_UID.exec(text))) out.push({ uid: m[1], label: m[2], key: normal(m[2]) })
  return out
}
function findField(nodes, names) {
  for (const name of names) {
    const key = normal(name)
    const hit = nodes.find((n) => n.key === key || n.key.includes(key) || key.includes(n.key) && n.key.length > 2)
    if (hit) return hit
  }
  return null
}
function findButton(nodes) {
  const words = ['submit', 'send application', 'sign in', 'log in', 'create account', 'verify', 'continue', 'reset password', 'reset', 'confirm']
  for (const w of words) { const hit = nodes.find((n) => n.key === w || n.key.includes(w)); if (hit) return hit }
  return null
}

/**
 * Make the browser worker for one page. `call(name, args)` calls the HaxJobs browser tools; `savedNameFor(host, login)`
 * returns the password-bank entry name for a saved login (the helper resolves the mask; the worker never sees the saved
 * password). `pageId` is the open page. The result of every method is plain and scrubbed of values filled here.
 */
export function makeIdentityBrowser({ call, pageId, host = null, pageUrl = null, savedNameFor = null, callTool = null, secretFill = null } = {}) {
  let startUrl = pageUrl
  const invoke = typeof call === 'function' ? call : typeof callTool === 'function' ? callTool : null
  if (!invoke) throw new Error('browser worker: a browser tool caller is required')
  if (pageId === undefined || pageId === null || pageId === '') throw new Error('browser worker: a page id is required')
  const secrets = new Set()
  const scrub = (text) => {
    let s = String(text ?? '')
    for (const v of secrets) if (v && s.includes(v)) s = s.split(v).join('[hidden]')
    return s.replace(/\b\d{6,8}\b/g, '[code]').slice(0, 300)
  }
  async function callTool(name, args = {}) {
    let r
    try { r = await invoke(name, { pageId, ...args }) } catch (error) { throw new Error(`the browser could not ${name.replace(/_/g, ' ')}: ${scrub(error?.message ?? error)}`) }
    if (!r) return ''
    if (r.isError === true) throw new Error(`the browser refused ${name.replace(/_/g, ' ')}: ${scrub(r.text ?? r.error ?? 'unknown error')}`)
    return String(r.text ?? r.value ?? r)
  }
  async function currentUrl() {
    try {
      const text = await callTool('list_pages', {})
      const lines = String(text).split('\n').filter((l) => l.includes(String(pageId)))
      const line = lines[0] ?? ''
      const m = /url[=:]\s*"?([^\s"]+)/i.exec(line) ?? /(https?:\/\/[^\s"']+)/.exec(line)
      if (m) return m[1]
    } catch { /* fall through to the start URL or fail closed */ }
    return startUrl
  }
  async function requirePage({ origin = null } = {}) {
    const wantHost = clean(host).toLowerCase()
    if (!wantHost && !origin) throw new Error('the browser worker lacks the expected site host for this step')
    const actual = await currentUrl()
    let u
    try { u = new URL(actual) } catch { throw new Error('the open page address could not be checked, so nothing was filled') }
    if (origin) {
      if (u.origin !== origin) throw new Error(`the open page is not the approved origin (${origin}); nothing was filled`)
    } else if (u.hostname.toLowerCase() !== wantHost) throw new Error(`the open page is not ${wantHost}; nothing was filled`)
  }
  async function snapshot() { const text = await callTool('take_snapshot', {}); return { text, nodes: nodesOf(text) } }
  async function fill(uid, value, { secret = false } = {}) {
    if (secret) secrets.add(String(value))
    await callTool('fill', { uid, value: String(value) })
  }
  async function fillLabel(names, value, opts = {}) {
    const { nodes } = await snapshot()
    const field = findField(nodes, names)
    if (!field) throw new Error(`the page has no ${names[0]} box`)
    await fill(field.uid, value, opts)
    return field.uid
  }
  return {
    schema: BROWSER_WORKER_SCHEMA,
    async fillOrdinary(fields = {}) {
      await requirePage()
      const done = []
      for (const [label, value] of Object.entries(fields ?? {})) {
        const l = normal(label)
        if (!l || l.includes('password') || l.includes('passcode') || l === 'code' || l.includes('verification code')) continue
        await fillLabel([label], value)
        done.push(clean(label))
      }
      return { filled: done }
    },
    async fillSaved({ host: h = host, login = null } = {}) {
      await requirePage({ origin: null })
      const site = clean(h) || clean(host)
      if (!site) throw new Error('the browser worker lacks the site host for a saved login')
      const name = typeof savedNameFor === 'function' ? savedNameFor(site, login) : null
      if (!name) throw new Error(`no saved login entry name was given for ${site}`)
      if (login) { try { await fillLabel(['email', 'email address', 'user name', 'username', 'login'], login) } catch { /* some pages only ask for a password */ } }
      await fillLabel(['password'], `{{cred:${name}}}`)
      return { ok: true, host: site }
    },
    async fillPassword({ host: h = host, login = null, password = null } = {}) {
      await requirePage({ origin: null })
      const site = clean(h) || clean(host) || null
      if (typeof password !== 'string' || !password) throw new Error('the browser worker got no password to fill')
      if (login) { try { await fillLabel(['email', 'email address', 'user name', 'username', 'login'], login) } catch { /* password-only page */ } }
      secrets.add(password)
      if (typeof secretFill === 'function') {
        const { nodes } = await snapshot(); const field = findField(nodes, ['password']); if (!field) throw new Error('the page has no password box')
        await secretFill({ kind: 'password', uid: field.uid, value: password, host: site })
      } else await fillLabel(['password'], password, { secret: true })
      return { ok: true, host: site }
    },
    async enterCode({ reference, origin, value } = {}) {
      const wantedOrigin = clean(origin)
      if (wantedOrigin) await requirePage({ origin: wantedOrigin })
      else await requirePage()
      if (typeof value !== 'string' || !value) throw new Error('the browser worker got no code to fill')
      secrets.add(value)
      if (typeof secretFill === 'function') {
        const { nodes } = await snapshot(); const field = findField(nodes, ['verification code', 'security code', 'one-time code', 'code', 'passcode', 'pin']); if (!field) throw new Error('the page has no code box')
        await secretFill({ kind: 'code', uid: field.uid, value, origin: clean(origin) || null, host: clean(host) || null })
      } else await fillLabel(['verification code', 'security code', 'one-time code', 'code', 'passcode', 'pin'], value, { secret: true })
      return { ok: true, reference: clean(reference) || null, origin: clean(origin) || null }
    },
    // Plan 042 S7 follow-up: click the site's Google sign-in control once under the owner's card; if Google shows an
    // account chooser, pick the saved login when one was given. No password is typed and no page script is run.
    async clickGoogle({ host: h = host, login = null } = {}) {
      await requirePage()
      let snap = await snapshot()
      const pick = () => {
        const email = clean(login).toLowerCase()
        return snap.nodes.find((n) => /continue with google|sign in with google|google/i.test(n.label) && !email) ??
          snap.nodes.find((n) => /continue with google|sign in with google|google/i.test(n.label)) ??
          (email ? snap.nodes.find((n) => n.label.toLowerCase().includes(email)) : null)
      }
      let node = pick()
      if (!node) throw new Error('the page has no Continue with Google control')
      await callTool('click', { uid: node.uid })
      // Google may load its account chooser a moment later; wait for it before reading, then pick the saved login.
      try { await callTool('wait_for', { text: ['Choose an account', 'Use another account', 'Sign in - Google Accounts'], timeout: 8000 }) } catch { /* not a chooser */ }
      snap = await snapshot()
      const email = clean(login).toLowerCase()
      const chooser = /choose an account|use another account|accounts\.google/i.test(snap.text) || (email && snap.nodes.some((n) => n.label.toLowerCase().includes(email)))
      if (chooser) {
        const account = email ? snap.nodes.find((n) => n.label.toLowerCase().includes(email)) : null
        if (account) {
          await callTool('click', { uid: account.uid })
          try { await callTool('wait_for', { text: ['Sign Out', 'Sign out', 'Candidate Home', 'My Account', 'My account'], timeout: 12000 }) } catch { /* the finish read decides */ }
          snap = await snapshot()
        }
      }
      return { ok: true, host: clean(h) || clean(host) || null, page: snap.text.slice(0, 80) }
    },
    // Plan 042 S7: a one-time sign-in link (magic link) held by the host. Open it once for the approved origin, and
    // follow a "Log in" button on a "Welcome back" page when the site asks for one more click. The link never goes to
    // the model; it is scrubbed from anything returned and only kept in memory for the scrub list.
    async openLink({ reference, origin, value } = {}) {
      const wantedOrigin = clean(origin)
      if (wantedOrigin) await requirePage({ origin: wantedOrigin })
      else await requirePage()
      if (typeof value !== 'string' || !value) throw new Error('the browser worker got no sign-in link to open')
      let parsed
      try { parsed = new URL(value) } catch { throw new Error('the sign-in link is not a web address') }
      if (parsed.protocol !== 'https:') throw new Error('the sign-in link is not an HTTPS address')
      if (wantedOrigin && parsed.origin !== wantedOrigin) throw new Error('the sign-in link is for a different site')
      secrets.add(value)
      await callTool('navigate_page', { type: 'url', url: value })
      let snap = await snapshot()
      if (/welcome back|click .*log in|automatically redirected/i.test(snap.text)) {
        const btn = findButton(snap.nodes)
        if (btn && /log in|sign in|continue/i.test(btn.key)) {
          await callTool('click', { uid: btn.uid })
          snap = await snapshot()
        }
      }
      return { ok: true, reference: clean(reference) || null, origin: wantedOrigin || null, page: snap.text.slice(0, 80) }
    },
    async submitPage() {
      await requirePage()
      const { nodes } = await snapshot()
      const button = findButton(nodes)
      if (!button) throw new Error('the page has no clear button to continue or submit')
      await callTool('click', { uid: button.uid })
      return { ok: true }
    },
    async readOutcome() {
      const { text } = await snapshot()
      const lower = text.toLowerCase()
      const outcome = (kind, evidence, message) => ({ kind, evidence: scrub(evidence), message: scrub(message) })
      const checks = [
        ['check_page', /captcha|verify you are human|security check|unusual activity|not a robot|bot check/, 'the page asks for a human check'],
        ['wrong_password', /incorrect password|wrong password|password is incorrect|password was incorrect/, 'the page says the password was wrong'],
        ['account_exists', /already exists|already have an account|email is already in use/, 'the page says an account already exists'],
        ['no_account', /no account|account was not found|couldn.t find (?:your|an) account|email does not exist/, 'the page says no account was found'],
        ['code_rejected', /code (?:is )?(?:invalid|incorrect|expired)|invalid code|incorrect code|expired code/, 'the page says the code was not accepted'],
        ['verification_needed', /check your email|verify your email|enter the code|we sent (?:you )?a code|verification code/, 'the page asks for a code from email'],
        ['account_created', /account (?:was )?created|welcome to|your account is ready|you.re all set/, 'the page says the account was created'],
        ['code_accepted', /code accepted|code verified|email verified|you.re verified|successfully verified/, 'the page says the code was accepted'],
        ['signed_in', /sign out|log out|my account|dashboard|welcome back|candidate home|you.re signed in/, 'the page shows a signed-in view'],
      ]
      for (const [kind, re, message] of checks) { const m = re.exec(lower); if (m) return outcome(kind, m[0], message) }
      return outcome('error', lower.slice(0, 120), 'the page gave no clear sign-in outcome')
    },
    secretCount: () => secrets.size,
  }
}
