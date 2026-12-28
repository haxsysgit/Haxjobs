// Plan 029: every read is GET /haxjobs/read and every change POST /haxjobs/op, exactly as Hax and the old pages did.
const json = async (r) => {
  const body = await r.json().catch(() => null)
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the app could not read (${r.status})`)
  // A read that has no record answers data: null (an optional morning that is not built yet); keep that null rather
  // than treating the envelope as the value, or Today thinks a morning exists.
  return body && typeof body === 'object' && Object.hasOwn(body, 'data') ? body.data : body
}

export async function read(q, params = '') {
  if (typeof globalThis.fetch !== 'function') throw new Error('the page cannot read')
  return json(await globalThis.fetch(`/haxjobs/read?q=${encodeURIComponent(q)}${params}`, { headers: { accept: 'application/json' } }))
}

export async function op(body) {
  const r = await globalThis.fetch('/haxjobs/op', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Plan 033 UI-4: the owner's credential manager route (reveal, create, update, remove). Only the app screen calls it. */
export async function credentialOwner(body) {
  const r = await globalThis.fetch('/haxjobs/credential', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Plan 041 S2: the owner's runtime default route. Only the app screen calls it. */
export async function runtimeOwner(body) {
  const r = await globalThis.fetch('/haxjobs/runtime', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Plan 041 S4: the owner's approval decision route. Only the app screen calls it. */
export async function teamOwner(body) {
  const r = await globalThis.fetch('/haxjobs/team', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Plan 048 slice 7: the person's own buttons on a strategy or a question about their record. Only the app calls it. */
export async function planOwner(body) {
  const r = await globalThis.fetch('/haxjobs/plan', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Plan 047 S4: the person changes, confirms or puts back one fact on the You page. Only the app calls it. */
export async function youOwner(body) {
  const r = await globalThis.fetch('/haxjobs/you', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

export async function workshopOwner(body) {
  const r = await globalThis.fetch('/haxjobs/workshop', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

export async function appOwner(body) {
  const r = await globalThis.fetch('/haxjobs/app', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** How the parts of HaxJobs are doing, from hj-guard; and one more try for a part that is not working. */
export async function readPartsNow() { return json(await globalThis.fetch('/haxjobs/parts', { headers: { accept: 'application/json' } })) }
export async function retryPart(id) {
  return json(await globalThis.fetch('/haxjobs/parts', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ restart: id }) }))
}

export async function signinAllowOwner(body) {
  const r = await fetch('/haxjobs/signin-allow', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) })
  const data = await r.json().catch(() => ({}))
  if (!r.ok || data.ok === false) throw new Error(data.error || 'That did not go through.')
  return data
}

export async function settingsOwner(body) {
  const r = await globalThis.fetch('/haxjobs/settings', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

export async function approvalOwner(body) {
  const r = await globalThis.fetch('/haxjobs/approval', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

export async function cvLint(name, text) {
  const r = await globalThis.fetch('/haxjobs/cv/lint', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ name, text }) })
  const body = await r.json().catch(() => null)
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the linter could not run (${r.status})`)
  return body?.lint ?? { ok: false, report: 'the linter gave no answer' }
}

/** Plan 033 UI-3: add a document the person picked through the checked hj document add route. */
export async function uploadDocument({ name, base64, what }) {
  const r = await globalThis.fetch('/haxjobs/document', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ name, base64, ...(what ? { what } : {}) }) })
  const body = await r.json().catch(() => null)
  if (!r.ok || body?.ok === false) throw new Error(body?.error || `the document could not be added (${r.status})`)
  return body
}

export async function watchRun() {
  const r = await globalThis.fetch('/haxjobs/watch', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ run: true }) })
  const body = await json(r)
  return body?.watch ?? body
}

/** POST /haxjobs/answer: a reply in a chat, or a structured answer to a waiting question. */
export async function answer(body) {
  const r = await globalThis.fetch('/haxjobs/answer', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) })
  return json(r)
}

/** Answer one waiting For you question through ctx.userQuestions.answer's route. */
export async function answerQuestion({ sessionId, callId, text, selected }) {
  return answer({
    sessionId, callId,
    ...(typeof text === 'string' && text.trim() ? { text } : {}),
    ...(Array.isArray(selected) && selected.length ? { selected } : {}),
  })
}

/** Send a plain reply from a For you need in the person's own words, to the chat the person has open if any. */
export async function sendReply(text, sessionId) {
  return answer({ ...(typeof sessionId === 'string' && sessionId.trim() ? { sessionId } : {}), text })
}

/** One read of everything the window draws. A part that fails is null, never invented. */
export async function loadApp() {
  const brief = await read('brief')
  // The setup view also carries the one table of lines and their names; it is read even when setup is done, so Roles
  // and You use the pack's words. A pack without the file simply has none.
  const onboarding = await read('onboarding').catch(() => null)
  const [today, roles, profiles, people, next, profile, saves, holds, bank, accounts, needs, mail, foryou, jobs] = await Promise.all([
    read('today').catch(() => null), read('roles').catch(() => null), read('profiles').catch(() => null),
    read('people').catch(() => null), read('next').catch(() => null), read('profile').catch(() => null),
    read('saves').catch(() => null), read('holds').catch(() => null), read('bank').catch(() => null),
    read('accounts').catch(() => null), read('needs').catch(() => null), read('mail').catch(() => null),
    read('foryou').catch(() => null), read('jobs').catch(() => null),
  ])
  return { brief, onboarding, today, roles, profiles, people, next, profile, saves, holds, bank, accounts, needs, mail, foryou, jobs }
}

/** The same read of the setup alone, after an answer, so the next card is the pack's own next. */
export async function loadOnboarding() {
  return read('onboarding')
}

/** The mail connection alone, after connecting or disconnecting, so a screen is never left with a stale status. */
export async function loadMail() {
  return read('mail')
}

/** For you alone, after a seen, put away, bring back, dismiss, clear or answer, without reading the rest again. */
export async function loadForyou() {
  return read('foryou')
}

/** One role's papers and story, for a For you answer that opens a paper ("Open your prep"). */
export async function loadRole(appId) {
  return read('role', `&app=${encodeURIComponent(appId)}`)
}

/** Plan 039: the recorded recruiter leads and their case readiness, for the recruiter-lead card on For you. */
export async function loadLeads() {
  return read('leads')
}

/** Plan 032 S4: one tab of Jobs (its watch strip, tab counts and rows); with no tab, the watch strip and counts. */
export async function loadJobs(tab) {
  const suffix = typeof tab === 'string' && tab ? `&tab=${encodeURIComponent(tab)}` : ''
  return read('jobs', suffix)
}

/** Plan 032 S3: one morning by its day id, read live through the app's read route. */
export async function loadMorning(id) {
  return read('morning', `&id=${encodeURIComponent(id)}`)
}

/** Plan 033 S3: read the noted lead talk, so a page load opens the lead rather than the newest run. */
export async function loadHome() {
  try {
    const r = await globalThis.fetch('/haxjobs/home', { headers: { accept: 'application/json' } })
    const out = await json(r)
    return typeof out?.homeId === 'string' && out.homeId ? out.homeId : null
  } catch { return null }
}

/** Plan 032 S3: note the lead talk (the home session) for the host's morning append; never a session event. */
export async function noteHome(sessionId) {
  if (typeof sessionId !== 'string' || !sessionId.trim()) return null
  const r = await globalThis.fetch('/haxjobs/home', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sessionId: sessionId.trim() }),
  })
  return json(r)
}

/** Plan 033: the rollover facts for the lead session (the person's day, Hax instruction stamp, start facts, lead list). */
export async function loadRollover(sessionId, since = null) {
  const params = new URLSearchParams()
  if (typeof sessionId === 'string' && sessionId) params.set('session', sessionId)
  if (typeof since === 'string' && since) params.set('since', since)
  const query = params.toString()
  const r = await globalThis.fetch(`/haxjobs/rollover${query ? `?${query}` : ''}`, { headers: { accept: 'application/json' }, cache: 'no-store' })
  return json(r)
}

/** Plan 033: ask the host to replace the lead session quietly and carry Hax's state into the fresh one. */
export async function rollOverLead(sessionId, since = null, { manual = false } = {}) {
  const r = await globalThis.fetch('/haxjobs/rollover', {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      ...(typeof sessionId === 'string' && sessionId ? { sessionId } : {}),
      ...(typeof since === 'string' && since ? { since } : {}),
      ...(manual ? { manual: true } : {}),
    }),
  })
  return json(r)
}
