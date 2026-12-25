// Which mailbox a mail tool works on, and the provider that reaches it. Shared by tools.mjs and compose.mjs.
import { paths } from '../root.mjs'
import { loadAccounts } from './store.mjs'
import { getProvider } from './provider.mjs'

/** Resolves the account: a label string, an account object, or null for the first Gmail account else the first. */
export function accountFor(root, ref) {
  const accounts = loadAccounts(paths(root).mail)
  if (ref && typeof ref === 'object') return ref
  if (typeof ref === 'string' && ref.trim()) {
    const found = accounts.find((a) => a.label === ref)
    if (!found) throw new Error(`mail: no account labelled "${ref}" in accounts.json`)
    return found
  }
  const chosen = accounts.find((a) => a.provider === 'gmail') ?? accounts[0]
  if (!chosen) throw new Error('mail: no accounts in accounts.json; connect your email first')
  return chosen
}

/** The provider for a tool call: an injected Provider object or factory for tests, else getProvider. */
export async function providerFor(root, account, { provider = null } = {}) {
  if (typeof provider === 'function') {
    const made = await provider(account)
    if (made && typeof made === 'object') return made
  } else if (provider && typeof provider === 'object') {
    return provider
  }
  return getProvider(root, account)
}
