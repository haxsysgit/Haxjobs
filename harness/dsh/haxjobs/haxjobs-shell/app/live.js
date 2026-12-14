// Plan 029: every read is GET /haxjobs/read and every change POST /haxjobs/op, exactly as Hax and the old pages did.
const json = async (r) => {
  const body = await r.json().catch(() => null)
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the app could not read (${r.status})`)
  return body?.data ?? body
}

export async function read(q, params = '') {
  if (typeof globalThis.fetch !== 'function') throw new Error('the page cannot read')
  return json(await globalThis.fetch(`/haxjobs/read?q=${encodeURIComponent(q)}${params}`, { headers: { accept: 'application/json' } }))
}

export async function op(body) {
  const r = await globalThis.fetch('/haxjobs/op', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** One read of everything the window draws. A part that fails is null, never invented. */
export async function loadApp() {
  const brief = await read('brief')
  // The setup view also carries the one table of lines and their names; it is read even when setup is done, so Roles
  // and You use the pack's words. A pack without the file simply has none.
  const onboarding = await read('onboarding').catch(() => null)
  const [today, roles, profiles, people, next, profile, saves, holds, bank, accounts, needs, mail] = await Promise.all([
    read('today').catch(() => null), read('roles').catch(() => null), read('profiles').catch(() => null),
    read('people').catch(() => null), read('next').catch(() => null), read('profile').catch(() => null),
    read('saves').catch(() => null), read('holds').catch(() => null), read('bank').catch(() => null),
    read('accounts').catch(() => null), read('needs').catch(() => null), read('mail').catch(() => null),
  ])
  return { brief, onboarding, today, roles, profiles, people, next, profile, saves, holds, bank, accounts, needs, mail }
}

/** The same read of the setup alone, after an answer, so the next card is the pack's own next. */
export async function loadOnboarding() {
  return read('onboarding')
}

/** The mail connection alone, after connecting or disconnecting, so a screen is never left with a stale status. */
export async function loadMail() {
  return read('mail')
}
