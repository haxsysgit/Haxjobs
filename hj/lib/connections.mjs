// Plan 057: a strategy names abilities, an ability names the connection it needs, and the person's real connection
// decides whether that ability is ready. A clean new person has no browser extension and no mail; neither is assumed.
import { existsSync, statSync } from 'node:fs'
import { BROWSERS, defaultPipe, readPipeToken } from '../../harness/browser/lib/pipe-backend.mjs'
import { mailAccounts } from './mail/index.mjs'

export const CONNECTIONS = Object.freeze(['browser', 'mail'])
export const CONNECTION_LABEL = Object.freeze({ browser: 'Chrome', mail: 'Email' })
export const CONNECTION_HELP = Object.freeze({
  browser: 'Install the HaxJobs extension in Chrome, keep Chrome open, then check again. Hax uses one browser for every plan that needs it.',
  mail: 'Connect your email in Connectors, then check again. Hax only reads mail.',
})

const connection = (id, connected, extra = {}) => ({
  id, label: CONNECTION_LABEL[id], connected,
  help: connected ? '' : CONNECTION_HELP[id],
  ...extra,
})

/** True when the native helper's socket and its owner-only token are present. The helper is started by Chrome. */
export function browserConnection({ env = process.env, path = null, token = undefined } = {}) {
  const browser = env.HJ_BROWSER_APP || 'chrome'
  const profile = env.HAXJOBS_PROFILE || ''
  const ownerProfile = !profile || profile === 'Haxjobs'
  const name = BROWSERS[browser]?.name || 'Chrome'
  if (!ownerProfile) {
    const help = profile === 'HaxjobsDev'
      ? 'This development app uses a temporary browser. Chrome is used by the live app; Check again cannot connect it here.'
      : 'This app does not use the owner Chrome connection.'
    return connection('browser', false, { browser, name, profile, help })
  }
  const pipe = path || defaultPipe(env, browser)
  const auth = token !== undefined ? String(token || '') : readPipeToken(pipe, env)
  let connected = Boolean(auth) && existsSync(pipe)
  if (connected) { try { connected = statSync(pipe).isSocket() || statSync(pipe).isFile() } catch { connected = false } }
  return connection('browser', connected, { browser, name, profile })
}

/** True when at least one mail account is connected. */
export function mailConnection(root) {
  try {
    const out = mailAccounts(root)
    const connected = (out.accounts || []).some((a) => a.connected === true)
    return connection('mail', connected, { accounts: (out.accounts || []).length })
  } catch { return connection('mail', false, { accounts: 0 }) }
}

/** The person's connection facts. No secret, address or message content leaves here. */
export function connectionStatus(root, { env = process.env, browserPath = null, browserToken = undefined } = {}) {
  return {
    schema: 'hax.connections/1',
    checked_at: new Date().toISOString(),
    browser: browserConnection({ env, path: browserPath, token: browserToken }),
    mail: mailConnection(root),
  }
}

const connectionNeed = (need) => (typeof need === 'string' ? need : need?.kind === 'connection' ? need.ref : null)
export const abilityNeeds = (ability) => Array.isArray(ability?.needs) ? ability.needs.map(connectionNeed).filter((n) => CONNECTIONS.includes(n)) : []
export const missingConnections = (status) => CONNECTIONS.filter((id) => status?.[id] && status[id].connected !== true).map((id) => status[id])

/** The connections needed by one set of abilities, in a stable order. */
export function connectionsForAbilities(list = []) {
  const out = []
  for (const ability of list) for (const need of abilityNeeds(ability)) if (!out.includes(need)) out.push(need)
  return out
}
