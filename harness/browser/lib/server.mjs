// The HaxJobs browser tool server (Plan 009 slice 2): the 24 tools of lib/tools.mjs over a backend
// that a test can fake (test/fake-page.mjs) and that the extension implements through the native
// helper (lib/pipe-backend.mjs). The server keeps the uid map and the rules that hold whichever
// harness calls it, with or without hj-policy in front:
//   - only pages in the HaxJobs tab group (proof 5);
//   - uploads and saved files only inside the folders it was started with (proof 4);
//   - a password field is never filled; a dialog is dismissed, never accepted;
//   - no injected scripts, and page scripts never read cookies, storage or credentials.
import { tmpdir } from 'node:os'
import { resolve, isAbsolute, dirname, sep, join } from 'node:path'
import { existsSync, realpathSync, mkdirSync, writeFileSync, appendFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { RECORDING_PLAYER } from './player.mjs'
import { TOOLS } from './tools.mjs'
import { render } from './snapshot.mjs'
import { createHuman, HumanRefusal, searchOf } from './human.mjs'
import { homeDir } from '../../../hj/lib/home.mjs'
import { parseMask, looksLikeMask, maskOf, normalizeHost, isValidName, isDeniedHost } from '../../../hj/lib/cred.mjs'
import { takeCredentialResult } from '../../../hj/lib/credential-results.mjs'
import { loadRegistry, matchUrl } from '../../../hj/lib/sites.mjs'

export class ToolRefusal extends Error {}
// Errors the link raises (not running, busy, went away, stopped by the owner) are already one plain line.
export class LinkError extends Error {}

// Plan 041 S0 P0-8: direct, optional-chaining and computed reads of cookies/storage/credentials are refused, as
// are reflective reads that name one of them. A script that aliases document or computes a key some other way is
// still a remaining S2 gap (a narrow read-only API replaces the regex check).
const SECRET_READS = new RegExp([
  '\\bdocument\\s*\\??\\.\\s*cookie\\b',
  '\\bcookieStore\\b',
  '\\b(?:local|session)Storage\\b',
  '\\bindexedDB\\b',
  '\\bcaches\\s*\\.',
  '\\bnavigator\\s*\\??\\.\\s*credentials\\b',
  '\\b(?:document|window|globalThis|self|top|parent|navigator|this)\\s*\\??\\.?\\s*\\[',
  '\\bReflect\\s*\\.\\s*get\\s*\\([^)]*(?:cookie|localStorage|sessionStorage|indexedDB|cookieStore|caches|credentials)',
  '\\bObject\\s*\\.\\s*getOwnPropertyDescriptor[s]?\\s*\\([^)]*(?:cookie|localStorage|sessionStorage|indexedDB|cookieStore|caches|credentials)',
].join('|'), 'i')
// Tools that do not act on the page itself (tab listing/management, recording control, credential metadata and the
// retired lighthouse tool) may run on a high site without a human handler. Any other tool without one is refused,
// never silently passed to the generic handler.
const HUMAN_PASSTHROUGH = new Set(['list_pages', 'select_page', 'close_page', 'screencast_start', 'screencast_stop', 'credential_list', 'credential_request', 'lighthouse_audit'])
// Plan 012.6: what an interactive snapshot keeps, and what a batch may hold.
const INTERACTIVE = new Set(['button', 'link', 'textbox', 'searchbox', 'combobox', 'listbox', 'option', 'checkbox', 'radio', 'switch', 'menuitem', 'menuitemcheckbox', 'menuitemradio', 'tab', 'spinbutton', 'slider'])
const BATCHABLE = new Set(['click', 'fill', 'hover', 'press_key', 'type_text', 'wait_for', 'upload_file'])
const NOT_HERE = 'is not available in the HaxJobs browser extension; use take_snapshot to read a page and take_screenshot to see it'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const norm = (p) => {
  const n = resolve(p)
  return process.platform === 'win32' ? n.toLowerCase() : n
}
const under = (p, root) => { const a = norm(p), b = norm(root); return a === b || a.startsWith(b.endsWith(sep) ? b : b + sep) }
const refuse = (msg) => { throw new ToolRefusal(msg) }

// Plan 013.5 L: recordings of watched runs stay on this machine, beside the logs, and out of git.
export const recordingsDir = () => join(homeDir(), 'recordings')
const hasFfmpeg = () => { try { return spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0 } catch { return false } }

export function createBrowserServer({ backend, roots = [], workspace = null, tempDir = tmpdir(), human, recordDir = recordingsDir(), sessionId = process.env.HJ_SESSION_ID || process.env.DSH_SESSION_ID || 'session', pullMs = 5000, minFrameMs = 250, ffmpeg = hasFfmpeg, now = () => new Date(), driver = 'agent', registry = null } = {}) {
  // Plan 012.5: human mode on the high sites of the registry; `human: null` turns it off (tests of other things).
  const H = human === undefined ? createHuman() : human
  // Plan 038: the registry also activates fast/medium/human mode and carries the sign-in metadata for site_fill and
  // Hax. A null registry keeps the recorded/unit tests that inject no registry fast without loading a real one.
  let REGISTRY = registry
  try { if (REGISTRY === null) REGISTRY = loadRegistry() } catch { REGISTRY = null }
  const byName = new Map(TOOLS.map((t) => [t.name, t]))
  const snaps = new Map() // pageId -> uid map of the latest snapshot
  const digests = new Map() // pageId -> last snapshot digest, for wait_for_change (Plan 038 S5)
  const credentialTabs = new Map() // pageId -> document key when a password was filled (only a new document clears it)
  let snapNo = 0

  async function inGroup(pageId) {
    const pages = await backend.pages()
    if (!pages.some((p) => p.pageId === pageId)) refuse(`page ${pageId} is not in the HaxJobs tab group; list_pages shows the pages that are`)
    return pages
  }
  const pagesText = (pages) => ['## Pages', ...pages.map((p) => `${p.pageId}: ${p.url}${p.selected ? ' [selected]' : ''}`)].join('\n')
  async function snapshot(pageId) { return (await read(pageId)).shown }
  // Plan 012.6: a snapshot that can be narrowed. `full` is the whole page (for the check-page test in human mode),
  // `shown` what the agent gets. Every uid of the page stays valid whichever view was shown.
  async function read(pageId, o = {}) {
    const rootRef = o.root_uid !== undefined ? element(pageId, o.root_uid).ref : undefined
    const s = await backend.snapshot(pageId)
    const { text, uids, rows } = render(++snapNo, s.root)
    snaps.set(pageId, uids)
    if (typeof backend.digest === 'function') { try { digests.set(pageId, await backend.digest(pageId)) } catch { /* a fake backend may not support digests */ } }
    if (o.query !== undefined) return { full: text, shown: found(pageId, rows, o.query, o.limit) }
    if (rootRef === undefined && !o.interactive && !o.max_lines) return { full: text, shown: text }
    let view = rows
    const notes = []
    if (rootRef !== undefined) {
      const at = rows.findIndex((r) => r.node.ref === rootRef)
      if (at < 0) refuse(`element ${o.root_uid} is no longer on page ${pageId}; take_snapshot again`)
      const end = rows.findIndex((r, i) => i > at && r.depth <= rows[at].depth)
      view = rows.slice(at, end < 0 ? rows.length : end)
      notes.push(`inside ${o.root_uid}`)
    }
    const lines = o.interactive
      ? view.filter((r) => INTERACTIVE.has(r.node.role) || r.node.role === 'heading').map((r) => r.line)
      : view.map((r) => `${'  '.repeat(r.depth - (view[0]?.depth ?? 0))}${r.line}`)
    if (o.interactive) notes.push('controls and headings only')
    let shown = lines
    if (o.max_lines && lines.length > o.max_lines) {
      shown = lines.slice(0, o.max_lines)
      shown.push(`... ${lines.length - o.max_lines} more lines. Narrow it with interactive, root_uid or the find tool.`)
    }
    return { full: text, shown: [`## Latest page snapshot (${notes.join(', ') || 'cut'})`, ...shown].join('\n') }
  }
  function found(pageId, rows, query, limit = 15) {
    const words = String(query).toLowerCase().split(/\s+/).filter(Boolean)
    const hay = (r) => `${r.node.role} ${r.node.name ?? ''} ${r.node.props?.value ?? ''}`.toLowerCase()
    const hits = rows.filter((r) => r.depth > 0 && words.every((w) => hay(r).includes(w)))
    if (!hits.length) return `Nothing on page ${pageId} matches "${query}". Try other words, or take_snapshot with interactive: true.`
    const shown = hits.slice(0, limit).map((r) => r.line)
    const more = hits.length - shown.length
    return [`## Found ${hits.length} element(s) for "${query}" on page ${pageId} (uids from this latest snapshot)`, ...shown, ...(more > 0 ? [`... ${more} more; add words to narrow it.`] : [])].join('\n')
  }
  // The page's readable text: one element's, else the main part's, else the body's. It only reads.
  const PAGE_TEXT = `(el) => { const t = el ?? document.querySelector('main, [role=main], article') ?? document.body; return t ? t.innerText : '' }`
  async function pageText(pageId, a, extra = {}) {
    const refs = a.uid !== undefined ? [element(pageId, a.uid).ref] : []
    const r = await backend.evaluate(pageId, { fn: PAGE_TEXT, format: 'function', args: refs, ...extra })
    let text = String(r?.value ?? '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
    const max = a.maxChars ?? 20000
    if (text.length > max) text = `${text.slice(0, max)}\n[cut at ${max} characters; pass a larger maxChars or a uid]`
    if (a.filePath) { const file = allowedFile(a.filePath, 'the text file'); writeFileSync(file, text + '\n'); return { text, out: `Saved the text of page ${pageId} (${text.length} characters) to ${file}.` } }
    return { text, out: `## Text of page ${pageId}\n${text}` }
  }
  function element(pageId, uid) {
    const hit = snaps.get(pageId)?.get(String(uid))
    if (!hit) refuse(`element ${uid} is not in the latest snapshot of page ${pageId}; call take_snapshot and use a uid from it`)
    return hit
  }
  const fillable = (pageId, uid) => {
    const hit = element(pageId, uid)
    if (hit.node.props?.password) refuse(`element ${uid} ("${hit.node.name}") is a password field; HaxJobs never types into one, the owner does`)
    return hit
  }
  // Plan 013.6: a credential mask may go only into a password field, and a plain value never may. The mask reaches
  // the helper as the value; only the helper resolves it, for this page's host.
  function fillTarget(pageId, uid, value) {
    const hit = element(pageId, uid)
    const raw = String(value)
    const mask = parseMask(raw)
    if (looksLikeMask(raw) && !mask) refuse('a credential mask must be exactly {{cred:name}} with a lower-case name; nothing was typed')
    if (mask) {
      if (!hit.node.props?.password) refuse(`a credential mask (${maskOf(mask)}) may only go into a password field; "${hit.node.name}" is a ${hit.node.role}, not one. Nothing was typed`)
      return { hit, mask }
    }
    if (hit.node.props?.password) refuse(`element ${uid} ("${hit.node.name}") is a password field; HaxJobs never types a plain value into one. Save the password with the owner's prompt or hj cred set and use {{cred:name}}`)
    return { hit, mask: null }
  }
  // After a password fill a script, style read or batch could carry the value out past the scrubber; none is allowed
  // on that page until it navigates (Plan 013.6).
  function credentialGuard(pageId, what) {
    if (credentialTabs.has(pageId)) refuse(`a password was just filled on page ${pageId}; navigate or reload before ${what}, so the password cannot be read out. Nothing was done`)
  }
  // Plan 041 S0 P0-8: the guard follows document identity, not the URL. A hash or SPA URL change keeps the same
  // document (and the same guard); only a new document clears it. Backends that cannot report a document id fall
  // back to the URL without its fragment.
  async function documentKey(pageId, pages) {
    if (typeof backend.documentId === 'function') {
      try {
        const id = await backend.documentId(pageId)
        if (id !== undefined && id !== null && String(id) !== '') return `doc:${id}`
      } catch { /* fall back to the URL without its fragment */ }
    }
    const p = pages?.find((x) => x.pageId === pageId) ?? (await backend.pages()).find((x) => x.pageId === pageId)
    let u = String(p?.url ?? '')
    try { const x = new URL(u); x.hash = ''; u = x.toString() } catch { u = u.replace(/#.*$/, '') }
    return `url:${u}`
  }
  async function refreshCredentialGuard(pageId, pages) {
    if (!credentialTabs.has(pageId)) return
    const key = await documentKey(pageId, pages)
    if (credentialTabs.get(pageId) !== key) credentialTabs.delete(pageId)
  }
  async function pageHost(pageId, pages) {
    let page = pages?.find((p) => p.pageId === pageId)
    if (!page) page = (await backend.pages()).find((p) => p.pageId === pageId)
    return { page, host: normalizeHost(page?.url) }
  }
  function allowedFile(p, what) {
    const folders = [...roots, tempDir]
    if (!isAbsolute(String(p)) || !folders.some((r) => under(p, r))) refuse(`${what} ${p} is outside the folders it may be written to (${folders.join(', ')})`)
    mkdirSync(dirname(resolve(p)), { recursive: true })
    return resolve(p)
  }
  function uploadable(p) {
    if (!roots.length) refuse('no upload folder is configured, so uploads are refused; the server is started with --filesystemRoot=<campaign>/campaign/applications')
    const given = String(p)
    const outside = () => refuse(`${given} is outside the folders uploads may come from (${roots.join(', ')})`)
    if (!isAbsolute(given) || !roots.some((r) => under(given, r))) outside()
    if (!existsSync(given)) refuse(`${given} does not exist`)
    const real = realpathSync(given) // a link inside the folder must not lead out of it
    if (!roots.some((r) => under(real, existsSync(r) ? realpathSync(r) : r))) outside()
    return real
  }
  // Plan 013.5 H: compose, one call that types a message and reads it back. `site` is null outside human mode.
  const normText = (s) => String(s ?? '').replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').trim()
  const nodeOf = (node, ref) => {
    if (node.ref === ref) return node
    for (const c of node.children ?? []) { const f = nodeOf(c, ref); if (f) return f }
    return null
  }
  const nodesWhere = (node, ok, out = []) => { if (ok(node)) out.push(node); for (const c of node.children ?? []) nodesWhere(c, ok, out); return out }
  async function boxNow(pageId, ref, uid) {
    const node = nodeOf((await backend.snapshot(pageId)).root, ref)
    if (!node) refuse(`element ${uid} is no longer on page ${pageId}; find the box again`)
    return { focused: !!node.props?.focused, value: node.props?.value ?? '' }
  }
  const urlOf = async (pageId, pages) => pages?.find((p) => p.pageId === pageId)?.url ?? (await pageOf(pageId)).url
  async function compose(site, a, pages) {
    const hit = fillable(a.pageId, a.uid)
    const name = hit.node.name
    if (!['textbox', 'searchbox', 'combobox'].includes(hit.node.role)) refuse(`element ${a.uid} is a ${hit.node.role} ("${name}"), not a text box; compose types only into a text box`)
    const text = String(a.text ?? '')
    if (looksLikeMask(text)) refuse('a credential mask cannot be typed into a message box; use fill on the password field instead')
    if (!normText(text)) refuse('compose needs the text of the message')
    const sendName = a.send === undefined ? null : String(a.send).trim()
    if (site && sendName) H.ownerPresses(site, sendName, { box: name, url: await urlOf(a.pageId, pages), text }) // refused before anything is typed
    const forWhom = normText(a.to).toLowerCase()
    if (sendName && forWhom && !nodesWhere((await backend.snapshot(a.pageId)).root, (n) => normText(n.name).toLowerCase().includes(forWhom)).length) refuse(`this page does not show the name "${a.to}", so nothing was typed. Check it is their conversation that is open`)
    const input = site ? { human: H.input(site) } : {} // never undefined: over the pipe it arrives as null
    const act = async (fn, scale = 1) => { if (site) { H.gate(site); await H.pause(site, scale) } const r = await fn(); if (site) H.count(site); return r }
    const clear = async (why) => {
      await act(() => backend.pressKey(a.pageId, 'Control+a', input), 0.5)
      await act(() => backend.pressKey(a.pageId, 'Backspace', input), 0.3)
      const now = await boxNow(a.pageId, hit.ref, a.uid)
      if (normText(now.value)) refuse(`the box "${name}" could not be cleared ${why}; it still holds "${now.value}". Nothing was sent`)
    }
    const lines = []
    let box
    for (let i = 0; i < 2; i += 1) {
      await act(() => backend.click(a.pageId, hit.ref, input))
      box = await boxNow(a.pageId, hit.ref, a.uid)
      if (box.focused) break
    }
    if (!box.focused) refuse(`the box "${name}" did not take focus after two clicks, so nothing was typed. Find the box again, click it, and check the find shows it focused`)
    if (normText(box.value)) { await clear('before typing'); lines.push(`Cleared ${normText(box.value).length} character(s) already in the box.`) }
    for (let attempt = 1; ; attempt += 1) {
      await act(() => backend.typeText(a.pageId, text, undefined, input))
      box = await boxNow(a.pageId, hit.ref, a.uid)
      if (normText(box.value) === normText(text)) break
      if (attempt === 2) refuse(`the message was typed twice and the box still does not match, so it was not sent. The box holds: "${box.value}"`)
      lines.push(`The first read-back did not match (the box held ${normText(box.value).length} of ${normText(text).length} characters); cleared it and typed again.`)
      await clear('after a mismatch')
    }
    lines.push(`Typed ${text.length} character(s) into ${hit.node.role} "${name}" (uid=${a.uid})${site ? ' key by key, in human mode' : ''}. Read back: matches.`)
    if (!sendName) return `${lines.join('\n')}\nNot sent: no send button was named.`
    const buttons = nodesWhere((await backend.snapshot(a.pageId)).root, (n) => n.role === 'button' && String(n.name ?? '').trim() === sendName)
    if (buttons.length !== 1) refuse(`the message is typed and checked, but ${buttons.length ? `${buttons.length} buttons are` : 'no button is'} named "${sendName}", so nothing was pressed. Find the button and click it`)
    const before = pages?.find((p) => p.pageId === a.pageId)?.url ?? (await pageOf(a.pageId)).url
    if (site) { H.gate(site, ['actions', 'page_views']); await H.pause(site) }
    const r = await backend.click(a.pageId, buttons[0].ref, site ? { human: H.input(site) } : {})
    lines.push(`Clicked button "${sendName}".`)
    if (r?.dialog) { if (site) H.count(site); lines.push(`A dialog opened: "${r.dialog}". Dismiss it with handle_dialog, or ask the owner if it needs a yes.`); return lines.join('\n') }
    const stop = site ? await afterAction(site, a.pageId, before) : ''
    snaps.delete(a.pageId)
    return `${lines.join('\n')}\nThe page has changed: find before the next click.${stop}`
  }
  // Plan 013.5 L: screen recording of a watched run. Frames are taken from the extension every few seconds and
  // written as they come, with a player page (index.html) that works even if the run ends without a stop. Off by
  // default: a recording starts only when screencast_start is called for a run the owner asked to record.
  const casts = new Map() // pageId -> { dir, n, t0, timer, until, stopped, dropped }
  const stamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\..*$/, '').replace('T', '-')
  const safe = (x) => String(x).replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 60)
  function writeFrames(c, frames) {
    for (const f of frames) {
      // About four frames a second at most: a page that repaints all the time sends dozens (3,224 in 46 s, 2026-11-30).
      if (c.lastT != null && f.t - c.lastT < minFrameMs) { c.thinned = (c.thinned ?? 0) + 1; continue }
      c.lastT = f.t
      c.n += 1
      c.t0 ??= f.t
      const file = `${String(c.n).padStart(6, '0')}.jpg`
      writeFileSync(join(c.dir, file), Buffer.from(f.data, 'base64'))
      c.list.push([file, f.t - c.t0])
    }
    if (frames.length || !c.listed) { writeFileSync(join(c.dir, 'frames.js'), `window.FRAMES = ${JSON.stringify(c.list)}\n`); c.listed = true }
  }
  async function pull(pageId) {
    const c = casts.get(pageId)
    if (!c || c.stopped || c.pulling) return
    c.pulling = true
    try {
      const r = await backend.screencastFrames(pageId)
      c.dropped += r?.dropped ?? 0
      writeFrames(c, r?.frames ?? [])
      if (now() >= c.until) await finish(pageId, 'the time limit was reached')
    } catch (err) { c.error = err?.message ?? String(err) } finally { c.pulling = false }
  }
  async function finish(pageId, why) {
    const c = casts.get(pageId)
    if (!c || c.stopped) return c
    c.stopped = true
    clearInterval(c.timer)
    try { const r = await backend.screencastStop(pageId); c.dropped += r?.dropped ?? 0; writeFrames(c, r?.frames ?? []) } catch (err) { c.error = err?.message ?? String(err) }
    const secs = c.list.length ? Math.round(c.list[c.list.length - 1][1] / 1000) : 0
    if (c.list.length > 1 && ffmpeg()) {
      const lines = c.list.flatMap(([file, t], i) => [`file '${file}'`, `duration ${(((c.list[i + 1]?.[1] ?? t + 1000) - t) / 1000).toFixed(3)}`])
      writeFileSync(join(c.dir, 'frames.txt'), [...lines, `file '${c.list[c.list.length - 1][0]}'`].join('\n') + '\n')
      const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'frames.txt', '-vsync', 'vfr', '-pix_fmt', 'yuv420p', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2', 'recording.mp4'], { cwd: c.dir, encoding: 'utf8' })
      c.video = r.status === 0 ? join(c.dir, 'recording.mp4') : null
    }
    c.summary = `Recording of page ${pageId} stopped (${why}): ${c.n} frame(s), about ${secs} s${c.dropped ? `, ${c.dropped} frame(s) dropped while the page changed fast` : ''}${c.thinned ? `, ${c.thinned} left out to keep about ${Math.round(1000 / minFrameMs)} a second` : ''}. Open ${join(c.dir, 'index.html')} to play it${c.video ? `, or ${c.video}` : ''}. It stays on this machine.${c.error ? ` Last error: ${c.error}.` : ''}`
    mkdirSync(recordDir, { recursive: true })
    appendFileSync(join(recordDir, 'recordings.jsonl'), JSON.stringify({ at: now().toISOString(), session: sessionId, page: pageId, dir: c.dir, frames: c.n, seconds: secs, dropped: c.dropped, why, video: c.video ?? null }) + '\n')
    return c
  }
  async function screencastStart(a, pages) {
    if (casts.get(a.pageId) && !casts.get(a.pageId).stopped) refuse(`page ${a.pageId} is already being recorded; screencast_stop it first`)
    const page = pages?.find((p) => p.pageId === a.pageId)
    const t = now()
    let dir
    if (a.filePath) {
      const p = String(a.filePath)
      if (!isAbsolute(p) || ![...roots, tempDir, recordDir].some((r) => under(p, r))) refuse(`the recording folder ${p} is outside the folders it may be written to (${[...roots, tempDir, recordDir].join(', ')})`)
      dir = resolve(p)
    } else dir = join(recordDir, `${stamp(t)}-${safe(sessionId)}-page${a.pageId}`)
    mkdirSync(dir, { recursive: true })
    const minutes = Math.min(Math.max(Number(a.maxMinutes) || 30, 1), 120)
    const c = { dir, n: 0, t0: null, list: [], dropped: 0, stopped: false, until: new Date(t.getTime() + minutes * 60000) }
    writeFileSync(join(dir, 'index.html'), RECORDING_PLAYER({ title: `HaxJobs recording, ${sessionId}, ${t.toISOString().slice(0, 16).replace('T', ' ')} UTC`, url: page?.url ?? '' }))
    writeFrames(c, [])
    await backend.screencastStart(a.pageId, { quality: 60, maxWidth: 1280 })
    c.timer = setInterval(() => { pull(a.pageId) }, pullMs)
    c.timer.unref?.()
    casts.set(a.pageId, c)
    return `Recording page ${a.pageId} into ${dir} (stops by itself after ${minutes} minutes). The page sees nothing of it, and it never leaves this machine. Call screencast_stop when the run is done.`
  }
  async function screencastStop(a) {
    const c = casts.get(a.pageId)
    if (!c) refuse(`page ${a.pageId} is not being recorded`)
    await pull(a.pageId)
    await finish(a.pageId, 'asked to stop')
    casts.delete(a.pageId)
    return c.summary
  }
  const withSnapshot = async (pageId, args, line) => args.includeSnapshot ? `${line}\n${await snapshot(pageId)}` : line

  const handlers = {
    async list_pages() { return pagesText(await backend.pages()) },
    async new_page(a) {
      await backend.newPage({ url: a.url, background: a.background, timeout: a.timeout })
      return pagesText(await backend.pages()) + siteSuffix(siteMeta('new_page', a))
    },
    async select_page(a) {
      await backend.selectPage(a.pageId, { bringToFront: a.bringToFront })
      const list = await backend.pages()
      return pagesText(list) + siteSuffix(siteMeta('select_page', { pageId: a.pageId }, list))
    },
    async close_page(a, pages) {
      if (pages.length <= 1) refuse('this is the last page in the HaxJobs group; the group stays open, so the last page is not closed')
      await backend.closePage(a.pageId)
      snaps.delete(a.pageId)
      credentialTabs.delete(a.pageId)
      return pagesText(await backend.pages())
    },
    async navigate_page(a) {
      if (a.initScript) refuse('initScript is not supported: HaxJobs injects no script into a page')
      const type = a.type ?? 'url'
      if (type === 'url' && !a.url) refuse('navigate_page needs url when type is url')
      const r = await backend.navigate(a.pageId, { type, url: a.url, ignoreCache: a.ignoreCache, handleBeforeUnload: a.handleBeforeUnload, timeout: a.timeout, leaveForm: !!a.leaveForm })
      snaps.delete(a.pageId)
      await refreshCredentialGuard(a.pageId)
      return `Page ${a.pageId} is now at ${r?.url ?? a.url}.\n${pagesText(await backend.pages())}${siteSuffix(siteMeta('navigate_page', { url: r?.url ?? a.url }))}`
    },
    async find(a) { return (await read(a.pageId, { query: a.query, limit: a.limit })).shown },
    async page_text(a) { return (await pageText(a.pageId, a)).out },
    async select_option(a) {
      const hit = element(a.pageId, a.uid)
      if (hit.node.props?.password) refuse('a password field is never chosen with select_option')
      if (typeof backend.selectOption !== 'function') refuse('select_option is not available in this browser backend')
      const r = await backend.selectOption(a.pageId, hit.ref, String(a.value ?? ''), { timeout: Number(a.timeout ?? 5000) })
      if (!r || (!r.selected && !r.plain)) refuse(`no option matches "${a.value}"`)
      return JSON.stringify({ kind: r.kind ?? 'combobox', selected: r.selected, label: r.label ?? r.selected, verified: r.verified === true, plain: r.plain === true, optionsSeen: (r.optionsSeen ?? []).slice(0, 12) })
    },
    async credential_list() {
      if (typeof backend.credentialList !== 'function') refuse('credential_list is not available in this browser backend')
      const out = await backend.credentialList()
      const entries = Array.isArray(out?.entries) ? out.entries : []
      if (!entries.length) return 'No credentials are saved yet. The owner can add one in HaxJobs > You > Credentials, or ask with credential_request when a sign-up needs a password.'
      return ['## Saved credentials (names, sites and logins only; never a password)', ...entries.map((e) => `- ${maskOf(e.name)}: ${(e.hosts ?? []).join(', ')}${e.login ? ` (login ${e.login})` : ''}${e.last_used_at ? ` · last used ${String(e.last_used_at).slice(0, 10)}` : ' · never used'}`)].join('\n')
    },
    async credential_request(a) {
      if (driver === 'claude-code' || driver === 'claude') refuse('credential_request is for Hax only: Claude Code does not ask for or use passwords')
      if (typeof backend.credentialRequest !== 'function') refuse('the credential prompt is not available in this browser backend')
      const name = String(a.name ?? '').trim()
  if (!isValidName(name)) refuse('name must be lower-case letters, digits and hyphens (at most 64 characters), for example example-site')
      const host = normalizeHost(a.host)
  if (!host) refuse('host must be a site host name or web address, for example careers.example.com')
      if (isDeniedHost(host)) refuse(`HaxJobs never signs in or signs up on ${host}; that account is the owner's own. Ask the owner to sign in there.`)
      const login = typeof a.login === 'string' && a.login.trim() ? a.login.trim().slice(0, 200) : null
      // Plan 041 S4 follow-up: if the owner saved this sign-in inside the app's one-window approval card, return
      // that result once and do not open the extension prompt. The marker holds no password.
      if (workspace) {
        let done = null
        try { done = takeCredentialResult(workspace, { name, host, now: now() }) } catch { done = null }
        if (done) {
          const who = done.status === 'generated' ? 'made and saved' : 'saved'
          return `The owner ${who} a password for ${host} as ${maskOf(name)}${done.login ? ` (login ${done.login})` : ''}. The password is not shown here and never reaches this chat. Fill the password field with ${maskOf(name)}.`
        }
      }
      const out = await backend.credentialRequest(name, host, login)
      if (out?.status === 'set' || out?.status === 'generated') {
        return `The owner ${out.status === 'generated' ? 'made and saved' : 'saved'} a password for ${host} as ${maskOf(name)}${out.login ? ` (login ${out.login})` : ''}. The password is not shown here and never reaches this chat. Fill the password field with ${maskOf(name)}.`
      }
      if (out?.status === 'cancelled') {
        return `The owner did not save a password for ${host} (${out.reason === 'timed out' ? 'the prompt timed out' : 'the prompt was cancelled or closed'}). Nothing was saved. Stop and ask the owner how to sign in there.`
      }
      refuse('the credential prompt gave no answer')
    },
    async batch(a, pages) {
      const steps = Array.isArray(a.actions) ? a.actions : []
      if (!steps.length) refuse('batch needs at least one action')
      credentialGuard(a.pageId, 'a batch')
      // Checked as a whole first, like fill_form: a bad step means nothing runs.
      steps.forEach((st, i) => {
        const at = `step ${i + 1} (${st?.tool})`
        if (!BATCHABLE.has(st?.tool)) refuse(`${at}: a batch may hold ${[...BATCHABLE].join(', ')} only`)
        for (const r of byName.get(st.tool).inputSchema.required) if (r !== 'pageId' && st[r] === undefined) refuse(`${at} needs ${r}`)
        if (st.tool === 'fill') fillTarget(a.pageId, st.uid, st.value)
        else if (st.uid !== undefined) element(a.pageId, st.uid)
        if (st.tool === 'type_text' && looksLikeMask(st.text)) refuse(`${at}: a credential mask cannot be typed with type_text; use fill on the password field`)
      })
      const done = []
      for (const [i, st] of steps.entries()) {
        let line
        try { line = await handlers[st.tool]({ ...st, pageId: a.pageId, includeSnapshot: false }, pages) } catch (err) {
          const why = err?.message ?? String(err)
          return { content: [{ type: 'text', text: [`${done.length} of ${steps.length} steps done; step ${i + 1} (${st.tool}) failed: ${why}. The steps after it were not run.`, ...done].join('\n') }], isError: true }
        }
        done.push(`${i + 1}. ${line}`)
        if (/A dialog opened/.test(line)) return [`${done.length} of ${steps.length} steps done; stopped at a dialog.`, ...done].join('\n')
      }
      return withSnapshot(a.pageId, a, [`${done.length} of ${steps.length} steps done.`, ...done].join('\n'))
    },
    async take_snapshot(a) {
      const text = (await read(a.pageId, a)).shown
      if (!a.filePath) return text
      const file = allowedFile(a.filePath, 'the snapshot file')
      writeFileSync(file, text)
      return `Saved the snapshot of page ${a.pageId} to ${file}.`
    },
    async click(a) {
      const { ref, node } = element(a.pageId, a.uid)
      const r = await backend.click(a.pageId, ref, { dblClick: !!a.dblClick })
      const line = `${a.dblClick ? 'Double-clicked' : 'Clicked'} ${node.role} "${node.name}" (uid=${a.uid}).`
      // The page is frozen behind a dialog, so no snapshot is taken until it is dismissed.
      if (r?.dialog) return `${line} A dialog opened: "${r.dialog}". Dismiss it with handle_dialog, or ask the owner if it needs a yes.`
      return withSnapshot(a.pageId, a, line)
    },
    async hover(a) {
      const { ref, node } = element(a.pageId, a.uid)
      await backend.hover(a.pageId, ref)
      return withSnapshot(a.pageId, a, `Hovered over ${node.role} "${node.name}" (uid=${a.uid}).`)
    },
    async drag(a) {
      const from = element(a.pageId, a.from_uid), to = element(a.pageId, a.to_uid)
      await backend.drag(a.pageId, from.ref, to.ref)
      return withSnapshot(a.pageId, a, `Dragged "${from.node.name}" onto "${to.node.name}".`)
    },
    async fill_secret(a, pages) {
      // Host-only protected fill. Not in TOOLS, so the model cannot call it through the browser tools; site_identity
      // calls it through the local control bridge for a card password or a one-time code. The page origin is checked
      // here on the real open page and again in the extension on the field's frame; snapshots never show the value.
      if (typeof a.value !== 'string' || !a.value.length || a.value.length > 512) refuse('fill_secret needs a value of 1 to 512 characters')
      if (a.kind !== 'password' && a.kind !== 'code') refuse('fill_secret needs kind password or code')
      const list = pages ?? await backend.pages()
      const page = list.find((p) => p.pageId === a.pageId)
      if (!page) refuse(`page ${a.pageId} is not open`)
      let at
      try { at = new URL(String(page.url)) } catch { refuse('the open page address could not be checked, so nothing was typed') }
      if (a.origin) {
        if (at.origin !== String(a.origin)) refuse(`the open page is not the approved origin (${String(a.origin)}); nothing was typed`)
      } else if (a.host) {
        const want = normalizeHost(a.host)
        if (!want || at.hostname.toLowerCase() !== want) refuse(`the open page is not ${want || 'the approved site'}; nothing was typed`)
      } else refuse('fill_secret needs the approved host or origin; nothing was typed')
      const { ref, node } = element(a.pageId, a.uid)
      const isPassword = node.props?.password === true
      if (a.kind === 'password' && !isPassword) refuse('a protected password may only go into a password field')
      if (a.kind === 'code') {
        if (isPassword) refuse('a one-time code may not go into a password field')
        if (!/code|passcode|\bpin\b|verification|security|one[-\s]?time/i.test(String(node.name ?? ''))) refuse(`"${node.name}" is not a code field; nothing was typed`)
      }
      const host = at.hostname.toLowerCase()
      await backend.fill(a.pageId, ref, a.value, { secret: true, host, hosts: [host], code: a.kind === 'code' })
      credentialTabs.set(a.pageId, await documentKey(a.pageId, pages))
      return `Typed into ${node.role} "${node.name}" (uid=${a.uid}) securely; the value is not shown here.`
    },
    async fill(a, pages) {
      const { hit, mask } = fillTarget(a.pageId, a.uid, a.value)
      const raw = String(a.value)
      let host = null
      if (mask) {
        const at = await pageHost(a.pageId, pages)
        host = at.host
        if (!host) refuse(`page ${a.pageId} has no host, so the credential cannot be matched to its site; nothing was typed`)
      }
      const res = mask ? await backend.fill(a.pageId, hit.ref, raw, { host }) : await backend.fill(a.pageId, hit.ref, raw)
      if (mask) {
        credentialTabs.set(a.pageId, await documentKey(a.pageId, pages))
        const chars = res?.credential?.length ? ` (${res.credential.length} characters)` : ''
        return withSnapshot(a.pageId, a, `Filled password field "${hit.node.name}" (uid=${a.uid}) with ${maskOf(mask)}${chars}.`)
      }
      return withSnapshot(a.pageId, a, `Filled ${hit.node.role} "${hit.node.name}" (uid=${a.uid}).`)
    },
    async fill_form(a, pages) {
      if (!Array.isArray(a.elements) || !a.elements.length) refuse('fill_form needs at least one element')
      const plan = a.elements.map((e) => ({ ...fillTarget(a.pageId, e.uid, e.value), value: String(e.value), uid: e.uid }))
      const anyMask = plan.some((p) => p.mask)
      let host = null
      if (anyMask) {
        host = (await pageHost(a.pageId, pages)).host
        if (!host) refuse(`page ${a.pageId} has no host, so the credential cannot be matched to its site; nothing was typed`)
      }
      for (const p of plan) {
        if (p.mask) await backend.fill(a.pageId, p.hit.ref, p.value, { host })
        else await backend.fill(a.pageId, p.hit.ref, p.value)
      }
      if (anyMask) credentialTabs.set(a.pageId, await documentKey(a.pageId, pages))
      const names = plan.map((p) => (p.mask ? `"${p.hit.node.name}" with ${maskOf(p.mask)}` : `"${p.hit.node.name}"`)).join(', ')
      return withSnapshot(a.pageId, a, `Filled ${plan.length} element(s): ${names}.`)
    },
    async upload_file(a) {
      const { ref, node } = element(a.pageId, a.uid)
      const files = (Array.isArray(a.filePaths) ? a.filePaths : [a.filePaths]).map(uploadable)
      if (a.drop === true) {
        await backend.upload(a.pageId, ref, files, { drop: true })
        return withSnapshot(a.pageId, a, `Dropped ${files.length} file(s) on "${node.name}" (uid=${a.uid}).`)
      }
      await backend.upload(a.pageId, ref, files)
      return withSnapshot(a.pageId, a, `Uploaded ${files.length} file(s) through "${node.name}" (uid=${a.uid}).`)
    },
    async type_text(a) {
      if (looksLikeMask(a.text)) refuse('type_text types into the focused element, which may be a password field; use fill with the field uid and a {{cred:name}} mask instead. Nothing was typed')
      await backend.typeText(a.pageId, String(a.text), a.submitKey)
      return `Typed ${String(a.text).length} character(s) into the focused element${a.submitKey ? ` and pressed ${a.submitKey}` : ''}.`
    },
    async press_key(a) { await backend.pressKey(a.pageId, String(a.key)); return withSnapshot(a.pageId, a, `Pressed ${a.key}.`) },
    async wait_for(a) {
      const texts = Array.isArray(a.text) ? a.text.map(String) : [String(a.text)]
      if (typeof backend.waitFor !== 'function') refuse('wait_for is not available in this browser backend')
      const r = await backend.waitFor(a.pageId, texts, { timeout: a.timeout, visible: a.visible, frameId: a.frameId ?? null })
      return `Found "${r.found}" on page ${a.pageId}${r.frameId ? ` in frame ${r.frameId}` : ''}.`
    },
    async wait_for_element(a) {
      if (typeof backend.waitForElement !== 'function') refuse('wait_for_element is not available in this browser backend')
      const r = await backend.waitForElement(a.pageId, { selector: a.selector ?? '', text: a.text ?? '', timeout: Number(a.timeout ?? 8000), frameId: a.frameId ?? null, visible: a.visible !== false })
      return `Appeared: ${r.tag ? `<${String(r.tag).toLowerCase()}> ` : ''}"${r.text}"${r.frameId ? ` in frame ${r.frameId}` : ''}. Take a snapshot to act on it.`
    },
    async wait_for_change(a) {
      if (typeof backend.waitForChange !== 'function') refuse('wait_for_change is not available in this browser backend')
      const before = a.before ?? digests.get(a.pageId) ?? null
      const r = await backend.waitForChange(a.pageId, { before, timeout: Number(a.timeout ?? 8000), frameId: a.frameId ?? null })
      if (r?.after) digests.set(a.pageId, r.after)
      return `The page changed${a.frameId ? ` in frame ${a.frameId}` : ''}. Take a snapshot to see the new state.`
    },
    async network_requests(a) {
      if (typeof backend.networkRequests !== 'function') refuse('network_requests is not available in this browser backend')
      const r = await backend.networkRequests(a.pageId, { limit: a.limit, type: a.type, failedOnly: !!a.failedOnly })
      const lines = ['## Network requests (redacted metadata; no headers, cookies or bodies)']
      for (const e of r.requests ?? []) lines.push(`- ${e.failed ? 'FAILED' : e.status ?? 'pending'} ${e.method} ${e.url} (${e.type || 'other'}${e.durationMs != null ? `, ${e.durationMs} ms` : ''}${e.failed ? `, ${e.failed}` : ''})`)
      if (!r.requests?.length) lines.push('(none recorded since the page opened)')
      if (r.omitted) lines.push(`(${r.omitted} older request(s) omitted; ${r.total} match, showing the newest ${r.requests.length})`)
      return lines.join('\n')
    },
    async take_screenshot(a) {
      const ref = a.uid !== undefined ? element(a.pageId, a.uid).ref : undefined
      const file = a.filePath ? allowedFile(a.filePath, 'the screenshot file') : null
      const shot = await backend.screenshot(a.pageId, { format: a.format, quality: a.quality, ref, fullPage: a.fullPage })
      if (file) { writeFileSync(file, Buffer.from(shot.data, 'base64')); return `Saved a screenshot of page ${a.pageId} to ${file}.` }
      return { content: [{ type: 'text', text: `A screenshot of page ${a.pageId}.` }, { type: 'image', data: shot.data, mimeType: shot.mimeType }] }
    },
    async handle_dialog(a) {
      if (String(a.action).toLowerCase() !== 'dismiss') refuse('only dismissing a dialog is allowed, because accepting one can confirm a submit, a payment or an account change; ask the owner')
      const r = await backend.dialog(a.pageId, { action: 'dismiss' })
      return `Dismissed the dialog${r?.message ? `: "${r.message}"` : ''}.`
    },
    async evaluate_script(a) {
      credentialGuard(a.pageId, 'running a script')
      if (a.sourcePath) refuse('sourcePath is not supported here: give the function inline, so the script can be checked')
      if (a.dialogAction && String(a.dialogAction).toLowerCase() !== 'dismiss') refuse('dialogAction may only be "dismiss"')
      const fn = String(a.function ?? '')
      if (!fn.trim()) refuse('evaluate_script needs function')
      if (SECRET_READS.test(fn)) refuse('the script reads cookies, storage or credentials, which HaxJobs never reads')
      const refs = (a.args ?? []).map((u) => element(a.pageId, u).ref)
      const file = a.filePath ? allowedFile(a.filePath, 'the result file') : null
      const r = await backend.evaluate(a.pageId, { fn, format: a.format ?? 'function', args: refs, frameId: a.frameId ?? null, waitForStableDom: a.waitForStableDom })
      const json = JSON.stringify(r?.value ?? null, null, 1)
      if (file) { writeFileSync(file, json); return `Saved the script result to ${file}.` }
      return `Script ran on page ${a.pageId}. Returned:\n${json}`
    },
    async list_console_messages(a) {
      const all = await backend.consoleMessages(a.pageId, { types: a.types, includePreservedMessages: a.includePreservedMessages })
      const size = a.pageSize ?? all.length, from = (a.pageIdx ?? 0) * size
      const shown = all.filter((m) => !a.types?.length || a.types.includes(m.type)).slice(from, from + size)
      return ['## Console messages', ...shown.map((m) => `msgid=${m.msgid} [${m.type}] ${m.text}`)].join('\n')
    },
    async get_console_message(a) {
      const m = await backend.consoleMessage(a.pageId, a.msgid)
      return `msgid=${m.msgid} [${m.type}] ${m.text}${m.stack ? `\n${m.stack}` : ''}`
    },
    async get_css_styles(a) {
      credentialGuard(a.pageId, 'reading styles')
      const { ref } = element(a.pageId, a.uid)
      const r = await backend.cssStyles(a.pageId, ref, { pageSize: a.pageSize, pageIdx: a.pageIdx })
      return JSON.stringify(r.styles, null, 1)
    },
    async compose(a, pages) { return compose(null, a, pages) },
    async lighthouse_audit() { refuse(`lighthouse_audit ${NOT_HERE}`) },
    async screencast_start(a, pages) { return screencastStart(a, pages) },
    async screencast_stop(a) { return screencastStop(a) },
  }

  // Human mode (Plan 012.5). The site a call acts on: the URL it opens, or the page it acts on.
  function humanSite(name, a, pages) {
    if (!H) return null
    if ((name === 'navigate_page' && (a.type ?? 'url') === 'url') || name === 'new_page') return a.url ? H.siteOf(a.url) : null
    const page = pages?.find((p) => p.pageId === a.pageId)
    return page ? H.siteOf(page.url) : null
  }
  // Plan 038: the three modes come from the site registry's bot_sensitivity. High is already H's human mode; medium
  // gets gentle pacing below; low runs at full speed. The sign-in metadata and action skill are shown to Hax when it
  // opens or selects a page, so the right skill is loaded from the page itself.
  function siteMeta(name, a, pages) {
    if (!REGISTRY) return null
    let url = null
    if (name === 'new_page' || (name === 'navigate_page' && (a.type ?? 'url') === 'url')) url = a.url ?? null
    else { const page = pages?.find((p) => p.pageId === a.pageId); url = page?.url ?? null }
    if (!url) return null
    try { return matchUrl(url, { registry: REGISTRY }) } catch { return null }
  }
  function siteLine(meta) {
    if (!meta) return ''
    const mode = meta.mode === 'human' ? 'human (automatic)' : meta.mode === 'medium' ? 'medium (paced)' : 'fast'
    return `Site: ${meta.platform} · bot sensitivity ${meta.bot_sensitivity ?? 'unknown'} · mode ${mode} · sign-in ${meta.sign_in}${meta.skills?.length ? ` · skill ${meta.skills.join(', ')}` : ''}`
  }
  const siteSuffix = (meta) => (meta ? `\n${siteLine(meta)}` : '')
  const MEDIUM_PACED = new Set(['new_page', 'navigate_page', 'click', 'fill', 'fill_form', 'upload_file', 'type_text', 'press_key', 'compose', 'drag', 'select_option', 'batch'])
  const pageOf = async (pageId) => (await backend.pages()).find((p) => (pageId === undefined ? p.selected : p.pageId === pageId)) ?? {}
  const stopLine = (site, reason) => reason ? `\nSTOP: human mode stopped ${site.platform} for today (${reason}). Hand it to the owner; nothing more is done on ${site.platform} today unless the owner clears it and says carry on.` : ''
  // A page is counted as viewed when it is read (LinkedIn changes the page after a click has returned, so a URL
  // read right after the click undercounted: live run, 2026-11-17). `seen` keeps the last URL counted per page.
  // A search counts once: opening postings from its results changes the URL but not the search (live Indeed run).
  const seen = new Map(), searched = new Map()
  function viewed(site, pageId, url) {
    if (!url || seen.get(pageId) === url) return
    seen.set(pageId, url)
    H.count(site, H.kindsOf(url, searched.get(pageId)), { acted: false })
    const q = searchOf(url)
    if (q) searched.set(pageId, q)
  }
  // Reading in human mode: time for the words shown, the page counted as viewed, and the check-page test on all of it.
  async function humanRead(site, pageId, full, shown) {
    H.read(site, String(shown).split(/\s+/).length)
    const page = await pageOf(pageId)
    viewed(site, pageId, page.url)
    return stopLine(site, H.inspect(site, { url: page.url ?? '', title: page.title ?? '', text: full }))
  }
  // Page tools that read rather than act (a screenshot, a wait, network metadata): a person looking at the page
  // would still be reading it, and a check page must still stop the site.
  async function humanPageCheck(site, pageId) {
    H.read(site, 100)
    const page = await pageOf(pageId)
    viewed(site, pageId, page.url)
    // Plan 045: inspect the page text, not only its URL and title, so a check or warning in the body stops the run.
    let text = ''
    try { text = (await read(pageId, { full: true })).full } catch { text = '' }
    return stopLine(site, H.inspect(site, { url: page.url ?? '', title: page.title ?? '', text }))
  }
  async function afterAction(site, pageId, before, kinds = ['actions']) {
    void before
    const now = await pageOf(pageId)
    H.count(site, kinds)
    let text = ''
    try { text = (await read(pageId, { full: true })).full } catch { text = '' }
    return stopLine(site, H.inspect(site, { url: now.url ?? '', title: now.title ?? '', text }))
  }
  async function humanType(site, pageId, hit, value) {
    const input = { human: H.input(site) }
    await backend.click(pageId, hit.ref, input)
    if (hit.node.props?.value) { await backend.pressKey(pageId, 'Control+a', input); await backend.pressKey(pageId, 'Backspace', input) }
    if (value !== '') await backend.typeText(pageId, value, undefined, input)
  }
  async function humanFill(site, pageId, hit, value) {
    const role = hit.node.role
    if (['checkbox', 'radio', 'switch'].includes(role)) {
      if ((value === 'true') !== !!hit.node.props?.checked) await backend.click(pageId, hit.ref, { human: H.input(site) })
      return
    }
    await humanType(site, pageId, hit, value)
  }
  const humanHandlers = {
    async compose(site, a, pages) { return compose(site, a, pages) },
    async evaluate_script(site, a) {
      // Plan 045: source-regex checks cannot stop aliasing or reflective reads, so human mode refuses script evaluation
      // outright. Read the page with take_snapshot, find or page_text; act with click, fill or type_text.
      credentialGuard(a.pageId, 'running a script')
      refuse(`evaluate_script is off in human mode on ${site.platform}; read the page with take_snapshot, find or page_text, and act by clicking, filling or typing at the site's pace`)
    },
    async find(site, a) {
      const { full, shown } = await read(a.pageId, { query: a.query, limit: a.limit })
      return shown + await humanRead(site, a.pageId, full, shown)
    },
    async page_text(site, a) {
      const { text, out } = await pageText(a.pageId, a, { isolated: true })
      return out + await humanRead(site, a.pageId, text, text)
    },
    async select_option(site, a) {
      refuse(`select_option is not used in human mode on ${site.platform}; choose the option by clicking it and typing at the site's pace`)
    },
    async take_snapshot(site, a) {
      const { full, shown: text } = await read(a.pageId, a)
      const stop = await humanRead(site, a.pageId, full, text)
      if (!a.filePath) return text + stop
      const file = allowedFile(a.filePath, 'the snapshot file')
      writeFileSync(file, text)
      return `Saved the snapshot of page ${a.pageId} to ${file}.${stop}`
    },
    async navigate_page(site, a, pages) {
      if (a.initScript) refuse('initScript is not supported: HaxJobs injects no script into a page')
      const type = a.type ?? 'url'
      if (type === 'url') H.navigable(site, a.url)
      H.gate(site, ['actions', ...(type === 'url' ? H.kindsOf(a.url) : ['page_views'])])
      await H.pause(site)
      const before = pages?.find((p) => p.pageId === a.pageId)?.url ?? (await pageOf(a.pageId)).url
      const r = await backend.navigate(a.pageId, { type, url: a.url, ignoreCache: a.ignoreCache, handleBeforeUnload: a.handleBeforeUnload, timeout: a.timeout, leaveForm: !!a.leaveForm })
      snaps.delete(a.pageId)
      await refreshCredentialGuard(a.pageId)
      const stop = await afterAction(site, a.pageId, before)
      viewed(site, a.pageId, (await pageOf(a.pageId)).url)
      return `Page ${a.pageId} is now at ${r?.url ?? a.url}.\n${pagesText(await backend.pages())}${siteSuffix(siteMeta('navigate_page', { url: r?.url ?? a.url }))}${stop}`
    },
    async new_page(site, a) {
      H.navigable(site, a.url)
      H.gate(site, ['actions', ...H.kindsOf(a.url)])
      await H.pause(site)
      const r = await backend.newPage({ url: a.url, background: a.background, timeout: a.timeout })
      const stop = await afterAction(site, r?.pageId, '')
      viewed(site, r?.pageId, (await pageOf(r?.pageId)).url || a.url)
      return pagesText(await backend.pages()) + siteSuffix(siteMeta('new_page', a)) + stop
    },
    async click(site, a, pages) {
      const { ref, node } = element(a.pageId, a.uid)
      H.ownerPresses(site, node.name, { url: await urlOf(a.pageId, pages) })
      H.gate(site, ['actions', 'page_views'])
      await H.pause(site)
      const before = pages?.find((p) => p.pageId === a.pageId)?.url ?? (await pageOf(a.pageId)).url
      const r = await backend.click(a.pageId, ref, { dblClick: !!a.dblClick, human: H.input(site) })
      const line = `${a.dblClick ? 'Double-clicked' : 'Clicked'} ${node.role} "${node.name}" (uid=${a.uid}), in human mode.`
      if (r?.dialog) { H.count(site); return `${line} A dialog opened: "${r.dialog}". Dismiss it with handle_dialog, or ask the owner if it needs a yes.` }
      const stop = await afterAction(site, a.pageId, before)
      return stop ? line + stop : withSnapshot(a.pageId, a, line)
    },
    async hover(site, a) {
      const { ref, node } = element(a.pageId, a.uid)
      H.gate(site)
      await H.pause(site, 0.3)
      await backend.hover(a.pageId, ref, { human: H.input(site) })
      H.count(site)
      return withSnapshot(a.pageId, a, `Hovered over ${node.role} "${node.name}" (uid=${a.uid}), in human mode.`)
    },
    async fill(site, a) {
      if (looksLikeMask(a.value)) refuse('a credential mask is not used in human mode on a bot-sensitive site; nothing was typed')
      const hit = fillable(a.pageId, a.uid)
      H.gate(site)
      await H.pause(site)
      await humanFill(site, a.pageId, hit, String(a.value))
      H.count(site)
      return withSnapshot(a.pageId, a, `Typed into ${hit.node.role} "${hit.node.name}" (uid=${a.uid}) key by key, in human mode.`)
    },
    async fill_form(site, a) {
      if (!Array.isArray(a.elements) || !a.elements.length) refuse('fill_form needs at least one element')
      if (a.elements.some((e) => looksLikeMask(e.value))) refuse('a credential mask is not used in human mode on a bot-sensitive site; nothing was typed')
      const plan = a.elements.map((e) => ({ hit: fillable(a.pageId, e.uid), value: String(e.value) }))
      for (const p of plan) {
        H.gate(site)
        await H.pause(site)
        await humanFill(site, a.pageId, p.hit, p.value)
        H.count(site)
      }
      return withSnapshot(a.pageId, a, `Typed into ${plan.length} element(s) key by key, in human mode: ${plan.map((p) => `"${p.hit.node.name}"`).join(', ')}.`)
    },
    async take_screenshot(site, a) {
      const out = await handlers.take_screenshot(a)
      const stop = await humanPageCheck(site, a.pageId)
      if (!stop) return out
      if (typeof out === 'string') return out + stop
      if (out?.content?.[0]?.type === 'text') out.content[0].text += stop
      return out
    },
    async network_requests(site, a) {
      const out = await handlers.network_requests(a)
      return out + await humanPageCheck(site, a.pageId)
    },
    async wait_for(site, a) {
      const out = await handlers.wait_for(a)
      return out + await humanPageCheck(site, a.pageId)
    },
    async wait_for_element(site, a) {
      const out = await handlers.wait_for_element(a)
      return out + await humanPageCheck(site, a.pageId)
    },
    async wait_for_change(site, a) {
      const out = await handlers.wait_for_change(a)
      return out + await humanPageCheck(site, a.pageId)
    },
    async handle_dialog(site, a) {
      if (String(a.action).toLowerCase() !== 'dismiss') refuse('only dismissing a dialog is allowed, because accepting one can confirm a submit, a payment or an account change; ask the owner')
      H.gate(site)
      await H.pause(site)
      const out = await handlers.handle_dialog(a)
      H.count(site)
      return out
    },
    async type_text(site, a, pages) {
      if (looksLikeMask(a.text)) refuse('type_text raises a credential mask into plain text; use fill on the password field in normal mode')
      if (a.submitKey) {
        H.ownerPresses(site, a.submitKey) // a site that names the key as the owner's refuses it first
        H.submitKey(site, a.submitKey)
        refuse(`type_text does not press a key after typing in human mode on ${site.platform}; type the text, then use press_key for a non-submit key, or leave the control to the owner`)
      }
      H.gate(site)
      await H.pause(site)
      const before = pages?.find((p) => p.pageId === a.pageId)?.url ?? (await pageOf(a.pageId)).url
      await backend.typeText(a.pageId, String(a.text), a.submitKey, { human: H.input(site) })
      const stop = await afterAction(site, a.pageId, before)
      return `Typed ${String(a.text).length} character(s) into the focused element key by key${a.submitKey ? ` and pressed ${a.submitKey}` : ''}, in human mode.${stop}`
    },
    async press_key(site, a, pages) {
      H.ownerPresses(site, a.key)
      H.submitKey(site, a.key)
      H.gate(site)
      await H.pause(site, 0.5)
      const before = pages?.find((p) => p.pageId === a.pageId)?.url ?? (await pageOf(a.pageId)).url
      await backend.pressKey(a.pageId, String(a.key), { human: H.input(site) })
      const stop = await afterAction(site, a.pageId, before)
      return stop ? `Pressed ${a.key}.${stop}` : withSnapshot(a.pageId, a, `Pressed ${a.key}, in human mode.`)
    },
  }

  async function call(name, args = {}) {
    const fail = (text) => ({ content: [{ type: 'text', text }], isError: true })
    if (name === 'fill_secret') {
      try {
        if (args.pageId === undefined || args.pageId === null || args.uid === undefined || args.uid === null || typeof args.value !== 'string') return fail('fill_secret needs pageId, uid and value')
        const pages = await inGroup(args.pageId)
        for (const p of pages) await refreshCredentialGuard(p.pageId, pages)
        // A bot-sensitive or human-mode site keeps the owner takeover; never type a protected secret there.
        const site = humanSite('fill', { ...args, value: 'x' }, pages)
        if (site) refuse('human mode is on for this site, so protected fills are refused; the owner handles this step')
        const out = await handlers.fill_secret(args, pages)
        return { content: [{ type: 'text', text: out }], isError: false }
      } catch (err) {
        if (err instanceof ToolRefusal || err instanceof HumanRefusal) return fail(`fill_secret refused: ${err.message}`)
        return fail(`fill_secret failed: ${err?.message ?? err}`)
      }
    }
    const t = byName.get(name)
    if (!t) return fail(`unknown tool: ${name}`)
    for (const r of t.inputSchema.required) if (args[r] === undefined || args[r] === null) return fail(`${name} needs ${r}`)
    try {
      const pages = 'pageId' in args && name !== 'new_page' ? await inGroup(args.pageId) : null
      if (pages) for (const p of pages) await refreshCredentialGuard(p.pageId, pages)
      const site = humanSite(name, args, pages)
      if (site) H.refuseTool(site, name)
      const meta = siteMeta(name, args, pages)
      if (!site && meta?.mode === 'medium' && MEDIUM_PACED.has(name)) await sleep(450 + Math.round(Math.random() * 900))
      let out
      if (site && humanHandlers[name]) out = await humanHandlers[name](site, args, pages)
      else if (site && !HUMAN_PASSTHROUGH.has(name)) refuse(`${name} has no human-mode handler on ${site.platform}, so it is refused rather than run without the human gate`)
      else out = await handlers[name](args, pages)
      return typeof out === 'string' ? { content: [{ type: 'text', text: out }], isError: false } : { isError: false, ...out }
    } catch (err) {
      if (err instanceof ToolRefusal || err instanceof HumanRefusal) return fail(`${name} refused: ${err.message}`)
      if (err instanceof LinkError || err?.link) return fail(err.message)
      return fail(`${name} failed: ${err?.message ?? err}`)
    }
  }

  return { tools: TOOLS, call }
}
