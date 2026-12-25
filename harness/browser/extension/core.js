// The HaxJobs extension's core (Plan 009 slice 3): every browser tool the server asks for, done
// through the Chrome DevTools Protocol on tabs in the day's HaxJobs tab group only. It knows nothing of
// `chrome.*`: the background worker gives it a `browser` object over chrome.tabs, chrome.tabGroups and
// chrome.debugger, and the tests give it one over a headless Chrome, so the same code is tested.
//
// browser = {
//   listTabs() -> [{ tabId, url, title, groupId, active }], listGroups() -> [{ groupId, title }],
//   createTab({ url, active }) -> tabId, addToGroup(tabId, groupId | null, { title, color }) -> groupId,
//   activate(tabId), closeTab(tabId), attach(tabId), detach(tabId), send(tabId, method, params)
// }
// Rules kept here as well as in the server: no tab outside the group, no password field typed into,
// a dialog is never accepted.
//
// Slice 4: on every tab it drives, the core draws the overlay (overlay.js) in a private script world:
// the blue glow, the pill naming the driver with Stop, and the cursor that glides to each element before
// the action lands. Stop, or Cancel on Chrome's debugging bar, ends the session: every tab is let go of
// and nothing reattaches until the helper says a new session has started.
import { OVERLAY_SOURCE } from './overlay.js'

export const GROUP_COLOR = 'blue' // Chrome's named colour nearest the HaxJobs Sky (#0EA5E9)
export const DAY_GROUP = /^Hax: \d{2}\/\d{2}\/\d{4}$/
// How many fields hold something on the page: text, a picked option, a ticked box, a chosen file. A page's own
// prefill counts too, so the bar is two fields. Hidden fields and passwords do not count.
// A page that says the form was sent counts as none (owner, 2026-12-07, of the summit entry that stayed open after
// its Submit: "make the extension close submitted form tabs"), so a sent form's tab closes on a new day and can be
// left without leaveForm. Only plain statements of a sending count, never instructions about pressing Submit.
export const SUBMITTED = [
  /^\s*(submitted|(application|entry|form) (submitted|sent|received))\s*[.!]?\s*$/im, // a bare "Sent" is a mail folder
  /\b(application|entry|form|submission)\s+(has been|was)\s+(successfully\s+)?(submitted|received|sent)\b/i,
  /\bthank(s| you) for (applying|your application|submitting)\b/i,
]
export const FILLED_FIELDS = `(() => [${SUBMITTED.map(String).join(', ')}].some((re) => re.test(document.body?.innerText ?? '')) ? 0 : [...document.querySelectorAll('input, textarea, select')].filter((e) => {
  if (e.disabled || ['hidden', 'password', 'search', 'submit', 'button'].includes(e.type)) return false
  if (e.type === 'file') return e.files && e.files.length > 0
  const r = e.getBoundingClientRect()
  if (!r.width && !r.height) return false
  if (e.type === 'checkbox' || e.type === 'radio') return e.checked
  if (e.tagName === 'SELECT') return e.selectedIndex > 0
  // Not compared with defaultValue: React keeps defaultValue equal to what was typed (Gem, 2026-11-29).
  return e.value.trim() !== ''
}).length)()`
export const dayTitle = (d = new Date()) => `Hax: ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`

const DROP = new Set(['InlineTextBox', 'LineBreak', 'none', 'presentation', 'generic', 'ListMarker'])
const QUIET = new Set(['paragraph', 'group', 'list', 'listitem', 'section', 'Section', 'div', 'LabelText', 'form', 'Iframe', 'IframePresentational'])
const DESCRIBE = new Set(['textbox', 'button', 'combobox', 'searchbox', 'spinbutton', 'checkbox'])
const PROPS = ['required', 'multiline', 'checked', 'selected', 'disabled', 'expanded', 'level', 'invalid', 'readonly', 'focused', 'url', 'valuetext']
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const centre = (q) => ({ x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4 })

const KEYS = {
  Tab: [9, 'Tab'], Enter: [13, 'Enter', '\r'], Escape: [27, 'Escape'], Backspace: [8, 'Backspace'], Delete: [46, 'Delete'],
  ArrowUp: [38, 'ArrowUp'], ArrowDown: [40, 'ArrowDown'], ArrowLeft: [37, 'ArrowLeft'], ArrowRight: [39, 'ArrowRight'],
  Home: [36, 'Home'], End: [35, 'End'], PageUp: [33, 'PageUp'], PageDown: [34, 'PageDown'], Space: [32, 'Space', ' '], ' ': [32, 'Space', ' '],
  Shift: [16, 'ShiftLeft'], Control: [17, 'ControlLeft'], Alt: [18, 'AltLeft'], Meta: [91, 'MetaLeft'],
}
const MODS = { Alt: 1, Control: 2, Ctrl: 2, Meta: 4, Shift: 8 }
// Plan 041 S0 P0-8: Enter and its aliases submit forms and chat messages. Human mode never presses one; the owner does.
const ENTER_KEY = /^(?:enter|return|numpad ?enter|kp_enter|numpadenter)$/i
const isSubmitCombo = (combo) => String(combo ?? '').split('+').map((k) => k.trim()).filter(Boolean).some((k) => ENTER_KEY.test(k))
// Plan 041 S0 P0-8: normalise a host or origin the same way the credential store does, so the destination frame's
// actual origin can be checked against the credential's host. Opaque origins ("null") and non-web schemes never match.
const frameHost = (input) => {
  let s = String(input ?? '').trim()
  if (!s || s === 'null') return null
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`
  let u
  try { u = new URL(s) } catch { return null }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
  let h = u.hostname.toLowerCase().replace(/\.$/, '')
  if (h.startsWith('www.')) h = h.slice(4)
  if (!h || h.length > 253 || !/^[a-z0-9.-]+$/.test(h) || h.includes('..') || h.startsWith('.') || h.endsWith('.')) return null
  return h
}

export const STOPPED = 'Stopped by the owner. The agent has let go and waits for your next instruction.'

// Plan 012.5 (human mode). The sites marked bot_sensitivity high in the shared site registry, by domain;
// test/human.test.mjs checks this list against the registry. On them no overlay is drawn (owner, 2026-11-17:
// a page can find <haxjobs-overlay> by name), and the server asks for human input (below).
export const HUMAN_DOMAINS = ['linkedin.com', 'indeed.com', 'glassdoor.co.uk', 'glassdoor.com', 'totaljobs.com']
export const isHumanUrl = (url) => {
  try { const h = new URL(url).hostname; return HUMAN_DOMAINS.some((d) => h === d || h.endsWith(`.${d}`)) } catch { return false }
}
export const HIDDEN_WAIT = 'Chrome is covered, minimised or the screen is locked, so human mode waits: a click or key on a page nobody can see is a giveaway. Put Chrome where it can be seen (sharing the screen with another window is fine) and call again.'
const rand = (a, b) => a + Math.random() * (b - a)
const pick = (r, skew = 1) => r[0] + (r[1] - r[0]) * Math.random() ** skew
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v) }
const SHIFTED = new Set('~!@#$%^&*()_+{}|:"<>?£'.split(''))
// Defaults when the server sends `human: true` with no numbers; the pace block in the registry overrides them.
export const HUMAN_INPUT = {
  typing: { gap_ms: [150, 380], pause_ms: [450, 1000], pause_chance: 0.12, hold_ms: [40, 110] },
  pointer: { step_px: 18, steps: [10, 40], move_ms: [250, 700], hesitate_ms: [60, 220], press_ms: [50, 130], land: [0.22, 0.78] },
  scroll: { step_px: [90, 260], gap_ms: [60, 180], margin_px: 90 },
  visible_wait_ms: 30000,
}
const humanOf = (h) => (h ? { ...HUMAN_INPUT, ...(h === true ? {} : h), typing: { ...HUMAN_INPUT.typing, ...(h.typing ?? {}) }, pointer: { ...HUMAN_INPUT.pointer, ...(h.pointer ?? {}) }, scroll: { ...HUMAN_INPUT.scroll, ...(h.scroll ?? {}) } } : null)
// 2026-11-19, after the hang: how long the extension waits for a command before it answers with the reason. A
// base for the work itself, plus the waits the command was asked for: its own load or wait timeout, and in human
// mode the wait for the window to be seen and a person's pace for every character typed. It catches a command
// that will never finish; it is not a target.
const LIMITED = ['newPage', 'selectPage', 'closePage', 'navigate', 'snapshot', 'click', 'hover', 'drag', 'fill', 'selectOption', 'upload', 'typeText', 'pressKey', 'waitFor', 'waitForElement', 'waitForChange', 'screenshot', 'dialog', 'consoleMessages', 'consoleMessage', 'networkRequests', 'cssStyles']
const OWN_TIMEOUT = { newPage: (a) => a[0]?.timeout ?? 15000, navigate: (a) => a[1]?.timeout ?? 15000, waitFor: (a) => a[2]?.timeout ?? 10000, waitForElement: (a) => a[1]?.timeout ?? 10000, waitForChange: (a) => a[1]?.timeout ?? 10000, selectOption: (a) => a[2]?.timeout ?? 5000 }
const HUMAN_ARG = { click: 2, hover: 2, typeText: 3, pressKey: 2 }
export function commandLimit(name, args = [], { baseMs = 60000 } = {}) {
  let ms = baseMs + (OWN_TIMEOUT[name]?.(args) ?? 0)
  const h = humanOf(args[HUMAN_ARG[name]]?.human)
  if (h) ms += h.visible_wait_ms
  if (name === 'typeText') {
    const chars = [...String(args[1] ?? '')].length
    ms += chars * (h ? h.typing.gap_ms[1] + h.typing.hold_ms[1] + h.typing.pause_ms[1] + 100 : 20)
  }
  return ms
}
// Frames a recording keeps between two takes by the server (about two minutes of a busy page); more are counted, not kept.
const CAST_BUFFER = 600
// The least time between two frames kept (Plan 013.5 L, 2026-11-30): about four a second.
const CAST_GAP_MS = 250
const WORLD = 'haxjobs'
const STOP_BINDING = '__hjStop'

export function createCore({ browser: raw, now = () => new Date(), onStopped = () => {}, slowMs = 800, scriptLimitMs = 30000, commandLimitMs = 60000 }) {
  // Every browser call is timed; one over slowMs is kept until the background worker takes it, so the
  // helper log names the call that held a command up (slice 8: "fill 5071 ms" said nothing more).
  let slowCalls = []
  const browser = Object.create(raw)
  browser.send = async (tabId, method, params, sessionId) => {
    const t0 = Date.now()
    try { return await raw.send(tabId, method, params, sessionId) } finally {
      const ms = Date.now() - t0
      if (ms >= slowMs) slowCalls.push({ method: params?.type ? `${method} ${params.type}` : method, ms })
    }
  }
  const attached = new Set()
  const worlds = new Map() // tabId -> execution context id of the overlay's private world
  const session = { label: null, stopped: false, waiting: '' }
  const dialogs = new Map() // tabId -> message
  const choosers = new Map() // tabId -> resolves with the backendNodeId of a caught file chooser's input
  const dialogWaiters = new Map() // tabId -> [resolve] for a click waiting to see whether a dialog opens
  const consoles = new Map() // tabId -> [{ msgid, type, text }]
  const urls = new Map() // tabId -> top frame URL, so a high site gets no overlay
  const documents = new Map() // tabId -> top frame loaderId: changes on a new document, not on a hash or SPA URL change
  const pointers = new Map() // tabId -> where human mode left the pointer
  const casts = new Map() // tabId -> { frames: [{ data, t }], dropped } while a recording runs (Plan 013.5 L)
  const childFrames = new Map() // tabId -> Map<sessionId, { parentSessionId, url, targetId }> (Plan 038 S3: OOPIFs)
  const framesAuto = new Set() // tabs where Target.setAutoAttach has been sent
  const objectSessions = new Map() // CDP objectId -> child session id, so callFunctionOn returns to the right target
  // Plan 038 S5: console messages survive navigation (tagged with the load number); network capture keeps only
  // redacted request metadata, bounded per tab. No headers, cookies, post bodies or response bodies are stored.
  const consoleLoads = new Map() // tabId -> current load number
  const networks = new Map() // tabId -> { reqs: Map<requestId, entry>, order: [] }
  const NET_MAX = 200
  const redactNetUrl = (raw) => {
    let out = ''
    try { const u = new URL(String(raw)); u.username = ''; u.password = ''; u.search = ''; u.hash = ''; out = u.toString() } catch { out = String(raw ?? '').replace(/[?#].*$/, '') }
    out = out.replace(/[A-Za-z0-9_-]{32,}/g, '[redacted]').replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[email]')
    return out.length > 240 ? out.slice(0, 237) + '...' : out
  }
  function netOf(tabId) {
    let n = networks.get(tabId)
    if (!n) { n = { reqs: new Map(), order: [] }; networks.set(tabId, n) }
    return n
  }
  function noteNetwork(tabId, method, params) {
    if (method === 'Network.clear') { networks.delete(tabId); return }
    const n = netOf(tabId)
    const id = params?.requestId
    if (!id) return
    if (method === 'Network.requestWillBeSent') {
      const raw = params.request?.url ?? ''
      if (!/^https?:/i.test(raw)) return
      const type = String(params.type ?? '').toLowerCase()
      if (['websocket', 'eventsource'].includes(type)) return
      const entry = { id, method: params.request?.method ?? 'GET', url: redactNetUrl(raw), type, startedAt: Date.now(), status: null, failed: null, durationMs: null }
      if (n.reqs.has(id)) Object.assign(n.reqs.get(id), { method: entry.method, url: entry.url, type: entry.type ?? n.reqs.get(id).type })
      else { n.reqs.set(id, entry); n.order.push(id) }
      while (n.order.length > NET_MAX) { const old = n.order.shift(); n.reqs.delete(old) }
      return
    }
    const e = n.reqs.get(id)
    if (!e) return
    if (method === 'Network.responseReceived') { e.status = params.response?.status ?? null; if (params.type) e.type = String(params.type).toLowerCase() }
    else if (method === 'Network.loadingFailed') e.failed = String(params.errorText ?? 'failed').slice(0, 120)
    else if (method === 'Network.loadingFinished') { if (e.startedAt) e.durationMs = Date.now() - e.startedAt }
  }
  const FRAME_DOCS = `const docs = [document]; try { for (const f of document.querySelectorAll('iframe')) { try { if (f.contentDocument) docs.push(f.contentDocument) } catch {} } } catch {}`
  const digestProbe = `(() => { ${FRAME_DOCS} const txt = docs.map((d) => d.body ? d.body.innerText : '').join('\\n'); let h = 0; for (let i = 0; i < txt.length; i++) h = ((h * 31) + txt.charCodeAt(i)) | 0; return [location.href, document.title, txt.length, h].join('|') })()`
  async function frameTargets(tabId, frameId = null) {
    const kids = [...(childFrames.get(tabId)?.entries() ?? [])].filter(([, info]) => info.frameId).map(([sid, info]) => ({ sid, frameId: info.frameId, url: info.url ?? '' }))
    if (frameId) {
      const hit = kids.find((k) => k.frameId === frameId)
      if (hit) return [{ sid: hit.sid, frameId, url: hit.url }]
      return [{ sid: null, frameId, url: '' }]
    }
    return [{ sid: null, frameId: null, url: '' }, ...kids]
  }
  let msgid = 0
  const say = (m) => { throw new Error(m) }
  // Plan 038 S3: refs from a cross-origin frame carry the flat CDP session id: s|<sessionId>|<backendNodeId>.
  // Top-document and same-process frame refs stay plain backendNodeIds.
  const refInfo = (ref) => {
    const m = typeof ref === 'string' ? ref.match(/^s\|([^|]+)\|(\d+)$/) : null
    return m ? { sessionId: m[1], backendNodeId: Number(m[2]) } : { sessionId: null, backendNodeId: ref }
  }
  const makeRef = (sessionId, id) => (sessionId ? `s|${sessionId}|${id}` : id)
  // Plan 038 S4: option matching for native selects and ARIA comboboxes (same words, option holding the answer, or
  // the longest option the answer holds), kept in step with adapter.mjs pickOption.
  const plainText = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const pickLabel = (options, wanted) => {
    const w = plainText(wanted)
    if (!w) return null
    const list = (options ?? []).filter((o) => plainText(o))
    const exact = list.find((o) => plainText(o) === w)
    if (exact) return exact
    const holds = list.find((o) => new RegExp(`\\b${w}\\b`).test(plainText(o)))
    if (holds) return holds
    const ws = w.split(' ').filter((x) => x.length >= 3)
    const scored = list.map((o) => ({ o, n: ws.filter((x) => plainText(o).includes(x)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.o.length - a.o.length)
    return scored[0]?.o ?? null
  }
  const collectOptions = `function () {
    const out = []; const seen = new Set()
    const add = (el) => {
      if (!el || seen.has(el)) return; seen.add(el)
      if (el.disabled || el.getAttribute('aria-disabled') === 'true') return
      const r = el.getBoundingClientRect()
      if (!(r.width > 0 && r.height > 0)) return
      const label = String(el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim()
      if (label) out.push({ label, selected: el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true' })
    }
    const walk = (root) => {
      for (const el of root.querySelectorAll('[role="option"], [role="menuitem"], [role="menuitemradio"]')) add(el)
      for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot)
    }
    walk(this.ownerDocument)
    return out
  }`
  const clickOption = `function (label) {
    const want = String(label || '').replace(/\s+/g, ' ').trim()
    const all = []; const seen = new Set()
    const add = (el) => { if (!el || seen.has(el)) return; seen.add(el); if (el.disabled || el.getAttribute('aria-disabled') === 'true') return; const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return; const t = String(el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim(); if (t === want) all.push(el) }
    const walk = (root) => { for (const el of root.querySelectorAll('[role="option"], [role="menuitem"], [role="menuitemradio"]')) add(el); for (const el of root.querySelectorAll('*')) if (el.shadowRoot) walk(el.shadowRoot) }
    walk(this.ownerDocument)
    const el = all[0]; if (!el) return null
    el.scrollIntoView({ block: 'center', inline: 'center' })
    const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) return null
    return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }
  }`
  const optionState = `function () {
    const val = typeof this.value === 'string' ? this.value : ''
    const txt = String(this.innerText || this.textContent || '').replace(/\s+/g, ' ').trim()
    let active = ''
    const id = this.getAttribute && this.getAttribute('aria-activedescendant')
    if (id) { const el = this.ownerDocument.getElementById(id); active = el ? String(el.getAttribute('aria-label') || el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim() : '' }
    return { value: val, text: txt, active, expanded: this.getAttribute && this.getAttribute('aria-expanded') }
  }`
  const sessionForFrame = (tabId, frameId) => {
    for (const [sid, info] of childFrames.get(tabId)?.entries() ?? []) if (info.frameId === frameId) return sid
    return null
  }

  // Only the day's own group is the agent's (owner, 2026-11-29: the rule lived in prose, and an agent kept using
  // yesterday's group). A group of an earlier day is closed the first time the agent acts on a new day.
  async function groupTabs() {
    const today = dayTitle(now())
    const all = (await browser.listGroups()).filter((g) => DAY_GROUP.test(g.title ?? ''))
    const tabs = await browser.listTabs()
    const old = new Set(all.filter((g) => g.title !== today).map((g) => g.groupId))
    let todayId = all.find((g) => g.title === today)?.groupId ?? null
    if (old.size) {
      for (const t of tabs.filter((x) => old.has(x.groupId))) {
        // A tab still holding a filled form (one left for the owner) moves into the new day's group; the rest close.
        let filled = 0
        try {
          if (!attached.has(t.tabId)) await browser.attach(t.tabId)
          filled = (await browser.send(t.tabId, 'Runtime.evaluate', { expression: FILLED_FIELDS, returnByValue: true }))?.result?.value ?? 0
        } catch { /* unreadable: treated as empty */ }
        try { await browser.detach(t.tabId) } catch { /* not attached */ }
        attached.delete(t.tabId); worlds.delete(t.tabId)
        if (filled >= 2) { todayId = await browser.addToGroup(t.tabId, todayId, { title: today, color: GROUP_COLOR }); t.groupId = todayId; continue }
        try { await browser.closeTab(t.tabId) } catch { /* already gone */ }
        t.groupId = -2
      }
    }
    return tabs.filter((t) => todayId !== null && t.groupId === todayId)
  }
  async function ensure(tabId) {
    const tabs = await groupTabs()
    if (!tabs.some((t) => t.tabId === tabId)) say(`tab ${tabId} is not in the HaxJobs tab group`)
    if (session.stopped) say(STOPPED)
    if (attached.has(tabId)) return
    const tab = tabs.find((t) => t.tabId === tabId)
    if (tab?.url) urls.set(tabId, tab.url)
    await browser.attach(tabId)
    attached.add(tabId)
    for (const d of ['Page.enable', 'Runtime.enable', 'Accessibility.enable']) await browser.send(tabId, d, {})
    try {
      const ft = await browser.send(tabId, 'Page.getFrameTree', {})
      if (ft?.frameTree?.frame?.loaderId) documents.set(tabId, ft.frameTree.frame.loaderId)
    } catch { /* a document id is refreshed on the next navigation */ }
    await browser.send(tabId, 'Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0, maxPostDataSize: 0 }).catch(() => {})
    // Stop's line back: a function that exists only in the overlay's world, never in the page's.
    await browser.send(tabId, 'Runtime.addBinding', { name: STOP_BINDING, executionContextName: WORLD })
    if (!framesAuto.has(tabId)) {
      framesAuto.add(tabId)
      try { await browser.send(tabId, 'Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: 'iframe', exclude: false }] }) } catch { /* a browser without flat iframe sessions falls back to same-process frames */ }
    }
    await showOverlay(tabId)
  }

  // Runs one call on the overlay in its private world, making the world first if the page is new.
  async function overlay(tabId, call) {
    if (isHumanUrl(urls.get(tabId))) return null // human mode: nothing of ours in a high site's page
    for (let attempt = 0; attempt < 2; attempt++) {
      let ctx = worlds.get(tabId)
      if (!ctx) {
        const { frameTree } = await browser.send(tabId, 'Page.getFrameTree', {})
        ctx = (await browser.send(tabId, 'Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: WORLD })).executionContextId
        await browser.send(tabId, 'Runtime.evaluate', { expression: OVERLAY_SOURCE, contextId: ctx })
        worlds.set(tabId, ctx)
      }
      try {
        const r = await browser.send(tabId, 'Runtime.evaluate', { expression: `globalThis.__hj.${call}`, contextId: ctx, returnByValue: true, awaitPromise: true })
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return r.result?.value
      } catch (e) {
        worlds.delete(tabId) // the page moved on; make the world again once
        if (attempt) throw e
      }
    }
  }
  // The look never stops the work: a page that will not take the overlay is still driven.
  const showOverlay = (tabId) => overlay(tabId, `show(${JSON.stringify(session.label ?? '')}, ${JSON.stringify(session.waiting)})`).catch(() => {})
  async function hideOverlay(tabId) {
    // A fade that has not finished in 400 ms is cut short, so Stop still lets go within a second.
    try {
      const faded = await Promise.race([overlay(tabId, 'hide()'), sleep(400).then(() => 'slow')])
      if (faded === 'slow') await overlay(tabId, 'hide(false)')
    } catch { /* the page is gone */ }
    worlds.delete(tabId)
  }
  // A tab counts as let go only once the debugger has really detached from it.
  async function letGo(tabId) {
    if (!attached.has(tabId)) return
    await hideOverlay(tabId)
    try { await browser.detach(tabId) } catch { /* already gone */ }
    attached.delete(tabId)
    childFrames.delete(tabId); framesAuto.delete(tabId); worlds.delete(tabId)
  }
  async function stop(by) {
    if (session.stopped) return
    session.stopped = true
    onStopped(by)
    await Promise.all([...attached].map(letGo))
  }
  const send = async (tabId, method, params = {}, sessionId = null) => { await ensure(tabId); return browser.send(tabId, method, params, sessionId ?? undefined) }
  const evaluateIn = async (tabId, sessionId, expression) => {
    const r = await send(tabId, 'Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, sessionId)
    if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value
  }
  const evaluate = (tabId, expression) => evaluateIn(tabId, null, expression)
  const objectOf = async (tabId, ref) => {
    const { sessionId, backendNodeId } = refInfo(ref)
    const objectId = (await send(tabId, 'DOM.resolveNode', { backendNodeId }, sessionId)).object.objectId
    if (sessionId) objectSessions.set(objectId, sessionId)
    return objectId
  }
  const callOn = async (tabId, objectId, fn, args = []) => {
    const r = await send(tabId, 'Runtime.callFunctionOn', { objectId, functionDeclaration: fn, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true }, objectSessions.get(objectId) ?? null)
    if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return r.result?.value
  }
  // The evaluate_script tool's script, run in the page or, in human mode, in a world of its own.
  async function runScript(tabId, { fn, format = 'function', args = [], isolated = false, frameId = null } = {}) {
    // Plan 038 S3: an evaluate_script may name a frame; an out-of-process frame runs in its own flat session.
    const frameSession = frameId ? sessionForFrame(tabId, frameId) : null
    if (frameSession && !isolated) {
      if (format === 'script' || !args.length) return { value: await evaluateIn(tabId, frameSession, format === 'script' ? fn : `(${fn})()`) }
      const objs = []
      for (const ref of args) objs.push(await objectOf(tabId, ref))
      const sid = objectSessions.get(objs[0]) ?? frameSession
      const r = await send(tabId, 'Runtime.callFunctionOn', { objectId: objs[0], functionDeclaration: `function (...a) { return (${fn})(...a) }`, arguments: objs.map((objectId) => ({ objectId })), returnByValue: true, awaitPromise: true }, sid)
      if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return { value: r.result?.value }
    }
    // Human mode (owner, 2026-11-17: "less scripts, i didnt say no scripts"): a read runs in a world of its own, so
    // the page's scripts share no globals with it and see nothing of it.
    if (isolated) {
      const sessionId = frameSession ?? null
      const ft = (await send(tabId, 'Page.getFrameTree', {}, sessionId)).frameTree
      const targetFrame = frameId ?? ft.frame.id
      const ctx = (await send(tabId, 'Page.createIsolatedWorld', { frameId: targetFrame, worldName: 'haxjobs-read' }, sessionId)).executionContextId
      if (format === 'script' || !args.length) {
        const r = await send(tabId, 'Runtime.evaluate', { expression: format === 'script' ? fn : `(${fn})()`, contextId: ctx, returnByValue: true, awaitPromise: true }, sessionId)
        if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
        return { value: r.result?.value }
      }
      const objs = []
      for (const ref of args) objs.push((await send(tabId, 'DOM.resolveNode', { backendNodeId: refInfo(ref).backendNodeId, executionContextId: ctx }, refInfo(ref).sessionId ?? sessionId)).object.objectId)
      const r = await send(tabId, 'Runtime.callFunctionOn', { objectId: objs[0], functionDeclaration: `function (...a) { return (${fn})(...a) }`, arguments: objs.map((objectId) => ({ objectId })), returnByValue: true, awaitPromise: true }, sessionId)
      if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return { value: r.result?.value }
    }
    if (format === 'script') return { value: await evaluate(tabId, fn) }
    if (!args.length) return { value: await evaluate(tabId, `(${fn})()`) }
    const objs = []
    for (const ref of args) objs.push(await objectOf(tabId, ref))
    const r = await send(tabId, 'Runtime.callFunctionOn', { objectId: objs[0], functionDeclaration: `function (...a) { return (${fn})(...a) }`, arguments: objs.map((objectId) => ({ objectId })), returnByValue: true, awaitPromise: true }, objectSessions.get(objs[0]) ?? null)
    if (r.exceptionDetails) say(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
    return { value: r.result?.value }
  }
  async function waitLoad(tabId, timeout = 15000) {
    const end = Date.now() + timeout
    while (Date.now() < end) {
      try { if (await evaluate(tabId, 'document.readyState') === 'complete') return } catch { /* navigating */ }
      await sleep(100)
    }
    say(`the page did not finish loading within ${Math.round(timeout / 1000)} seconds`)
  }
  async function point(tabId, ref) {
    await ensure(tabId) // first, so a tab outside the group is refused for that reason, not as "no box"
    const { sessionId, backendNodeId } = refInfo(ref)
    await browser.send(tabId, 'DOM.scrollIntoViewIfNeeded', { backendNodeId }, sessionId ?? undefined).catch(() => {})
    let model
    try { ({ model } = await send(tabId, 'DOM.getBoxModel', { backendNodeId }, sessionId)) } catch { say('the element has no box on the page (it may be hidden); take a new snapshot') }
    const { x, y } = centre(model.border)
    // The cursor glides to the element's centre and arrives before anything is pressed (proof 7). The
    // glide runs on a page timer, which Chrome slows when the window is behind another one (about five
    // seconds a step in the slice 7 drill), so it gets 300 ms at most and never holds up the work. A child
    // frame has no overlay of ours; the click/move on its own session is enough.
    if (!sessionId) await Promise.race([overlay(tabId, `cursorTo(${x}, ${y})`).catch(() => {}), sleep(300)])
    // The move is sent but waited on for 150 ms at most (slice 8, 2026-11-14): Chrome holds a mouse move for
    // the next frame, and a window behind another one paints none, so the wait was about five seconds. The
    // press or key that follows is a discrete event, which Chrome delivers at once and the move with it.
    const moved = send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }, sessionId)
    moved.catch(() => {})
    await Promise.race([moved, sleep(150)])
    return { x, y, sessionId }
  }
  // A click that opens a dialog does not return until the dialog closes, and the agent can only close
  // it with its next call, so the click is answered as soon as the dialog opens.
  const dialogOpened = (tabId) => new Promise((resolve) => { const l = dialogWaiters.get(tabId) ?? []; l.push(resolve); dialogWaiters.set(tabId, l) })
  // Chrome delivers no debugger mouse input to a page it counts as hidden: a background tab, or a window
  // covered by another (slice 8 drill, 2026-11-14: clicks returned and nothing was pressed). There the click
  // is sent to the element as page events, in the order a mouse sends them, ending in a real click().
  const hiddenPage = async (tabId, sessionId = null) => (await evaluateIn(tabId, sessionId, 'document.visibilityState').catch(() => 'visible')) === 'hidden'
  const PAGE_CLICK = `function (x, y) {
    const o = { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, button: 0, view: window }
    const p = { ...o, pointerId: 1, pointerType: 'mouse', isPrimary: true }
    this.dispatchEvent(new PointerEvent('pointerover', p)); this.dispatchEvent(new MouseEvent('mouseover', o))
    this.dispatchEvent(new PointerEvent('pointerdown', { ...p, buttons: 1 })); this.dispatchEvent(new MouseEvent('mousedown', { ...o, buttons: 1 }))
    if (typeof this.focus === 'function') this.focus({ preventScroll: true })
    this.dispatchEvent(new PointerEvent('pointerup', p)); this.dispatchEvent(new MouseEvent('mouseup', o))
    if (typeof this.click === 'function') this.click(); else this.dispatchEvent(new MouseEvent('click', o))
  }`
  // Plan 013.5 K: a control whose file input exists only while it is clicked (Mitie's "Upload CV" makes one, clicks it
  // and removes it). Clicking it with the chooser intercepted gives the input without showing the owner a dialog.
  async function catchChooser(tabId, ref, ms = 4000) {
    const { sessionId } = refInfo(ref)
    await send(tabId, 'Page.setInterceptFileChooserDialog', { enabled: true }, sessionId)
    try {
      const caught = new Promise((res) => { choosers.set(tabId, res); setTimeout(() => res(null), ms) })
      await clickAt(tabId, ref)
      return await caught
    } finally {
      choosers.delete(tabId)
      await send(tabId, 'Page.setInterceptFileChooserDialog', { enabled: false }, sessionId).catch(() => {})
    }
  }
  async function clickAt(tabId, ref, clickCount = 1) {
    const { x, y, sessionId } = await point(tabId, ref)
    if (!sessionId) overlay(tabId, 'press()').catch(() => {})
    const hidden = await hiddenPage(tabId, sessionId)
    const obj = hidden ? await objectOf(tabId, ref) : null
    for (let c = 1; c <= clickCount; c++) {
      const opened = dialogOpened(tabId)
      const done = hidden ? callOn(tabId, obj, PAGE_CLICK, [x, y]) : (async () => {
        await send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: c }, sessionId)
        await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: c }, sessionId)
      })()
      done.catch(() => {})
      const first = await Promise.race([done.then(() => null), opened])
      dialogWaiters.delete(tabId)
      if (first) return { dialog: first }
    }
    return {}
  }
  async function key(tabId, combo, sessionId = null) {
    const parts = String(combo).split('+').filter(Boolean)
    const main = parts.pop() ?? ''
    let modifiers = 0
    for (const m of parts) modifiers |= MODS[m] ?? say(`unknown modifier ${m}`)
    const known = KEYS[main]
    const [code, name, text] = known
      ? known
      : main.length === 1 ? [main.toUpperCase().charCodeAt(0), /[a-z]/i.test(main) ? `Key${main.toUpperCase()}` : /\d/.test(main) ? `Digit${main}` : '', main] : say(`unknown key ${main}`)
    const keyName = known ? (main === ' ' || main === 'Space' ? ' ' : main) : main
    const withText = text && !(modifiers & (MODS.Control | MODS.Alt | MODS.Meta))
    await send(tabId, 'Input.dispatchKeyEvent', { type: withText ? 'keyDown' : 'rawKeyDown', key: keyName, code: name, windowsVirtualKeyCode: code, modifiers, ...(withText ? { text } : {}) }, sessionId)
    await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: keyName, code: name, windowsVirtualKeyCode: code, modifiers }, sessionId)
  }
  // Human mode (Plan 012.5 S3). Input waits until the page can be seen, the page is scrolled to the element in
  // wheel steps, the pointer travels a curved path to a varied point inside it, and keys go one at a time with
  // a hold and an uneven gap (owner, 2026-11-17: "usually between 1 sec to 150ms").
  async function visibleOrWait(tabId, h) {
    const end = Date.now() + h.visible_wait_ms
    while (await hiddenPage(tabId)) { if (Date.now() >= end) say(HIDDEN_WAIT); await sleep(500) }
  }
  const boxOf = async (tabId, ref) => {
    let model
    try { ({ model } = await send(tabId, 'DOM.getBoxModel', { backendNodeId: ref })) } catch { say('the element has no box on the page (it may be hidden); take a new snapshot') }
    const xs = [0, 2, 4, 6].map((i) => model.border[i]), ys = [1, 3, 5, 7].map((i) => model.border[i])
    return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }
  }
  const moveTo = (tabId, x, y) => {
    const m = send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x, y })
    m.catch(() => {})
    return Promise.race([m, sleep(100)])
  }
  async function humanPoint(tabId, ref, h) {
    await ensure(tabId)
    await visibleOrWait(tabId, h)
    const { cssLayoutViewport: vp } = await send(tabId, 'Page.getLayoutMetrics')
    let at = pointers.get(tabId) ?? { x: vp.clientWidth * rand(0.35, 0.65), y: vp.clientHeight * rand(0.35, 0.65) }
    let box = await boxOf(tabId, ref)
    const m = h.scroll.margin_px
    for (let i = 0; i < 40; i++) {
      const cy = (box.y0 + box.y1) / 2
      const need = cy < m ? cy - m * 2 : cy > vp.clientHeight - m ? cy - vp.clientHeight + m * 2 : 0
      if (!need) break
      const step = Math.sign(need) * Math.min(Math.abs(need), pick(h.scroll.step_px))
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseWheel', x: at.x, y: at.y, deltaX: 0, deltaY: step })
      await sleep(pick(h.scroll.gap_ms))
      box = await boxOf(tabId, ref)
    }
    // Smooth scrolling keeps moving the page after a wheel step, so the element is aimed at only once it has stopped
    // (live Indeed run, 2026-11-17: the press landed on the next card down).
    box = await settled(tabId, ref, box)
    const [lo, hi] = h.pointer.land
    const fx = clamp(0.5 + gauss() * 0.14, lo, hi), fy = clamp(0.5 + gauss() * 0.14, lo, hi)
    const to = { x: box.x0 + (box.x1 - box.x0) * fx, y: box.y0 + (box.y1 - box.y0) * fy }
    const dx = to.x - at.x, dy = to.y - at.y, dist = Math.hypot(dx, dy)
    const bend = rand(-0.3, 0.3) * dist
    const c = { x: (at.x + to.x) / 2 - (dy / (dist || 1)) * bend, y: (at.y + to.y) / 2 + (dx / (dist || 1)) * bend }
    const steps = clamp(Math.round(dist / h.pointer.step_px), h.pointer.steps[0], h.pointer.steps[1])
    const each = pick(h.pointer.move_ms) / steps
    for (let i = 1; i <= steps; i++) {
      const t0 = i / steps, t = t0 < 0.5 ? 2 * t0 * t0 : 1 - (-2 * t0 + 2) ** 2 / 2
      const jitter = i === steps ? 0 : rand(-0.6, 0.6)
      const x = (1 - t) ** 2 * at.x + 2 * (1 - t) * t * c.x + t * t * to.x + jitter
      const y = (1 - t) ** 2 * at.y + 2 * (1 - t) * t * c.y + t * t * to.y + jitter
      await moveTo(tabId, x, y)
      await sleep(each)
    }
    pointers.set(tabId, to)
    await sleep(pick(h.pointer.hesitate_ms))
    // Before the press, the element must still be under the pointer; if the page moved, aim again, at most twice.
    const now = await boxOf(tabId, ref)
    if (to.x < now.x0 || to.x > now.x1 || to.y < now.y0 || to.y > now.y1) {
      if ((h._reaim ?? 0) >= 2) say('the element kept moving under the pointer; take a new snapshot and try again')
      return humanPoint(tabId, ref, { ...h, _reaim: (h._reaim ?? 0) + 1 })
    }
    return to
  }
  // The element's box once two reads 120 ms apart agree (or after about 1.5 s).
  async function settled(tabId, ref, box) {
    for (let i = 0; i < 12; i++) {
      await sleep(120)
      const next = await boxOf(tabId, ref)
      if (Math.abs(next.y0 - box.y0) < 1 && Math.abs(next.x0 - box.x0) < 1) return next
      box = next
    }
    return box
  }
  async function humanClick(tabId, ref, clickCount, h) {
    const { x, y } = await humanPoint(tabId, ref, h)
    for (let c = 1; c <= clickCount; c++) {
      const opened = dialogOpened(tabId)
      const done = (async () => {
        await send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: c })
        await sleep(pick(h.pointer.press_ms))
        await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: c })
      })()
      done.catch(() => {})
      const first = await Promise.race([done.then(() => null), opened])
      dialogWaiters.delete(tabId)
      if (first) return { dialog: first }
      if (c < clickCount) await sleep(rand(80, 160))
    }
    return {}
  }
  async function humanType(tabId, text, h) {
    await visibleOrWait(tabId, h)
    const k = h.typing
    let prev = ''
    for (const ch of String(text)) {
      if (ch === '\n' || ch === '\r') { if (ch === '\n') await send(tabId, 'Input.insertText', { text: '\n' }); prev = ch; continue }
      // A thinking pause comes more often after a word or a sentence than inside one.
      const boundary = /[\s.,;!?]/.test(prev)
      if (prev && Math.random() < (boundary ? k.pause_chance * 1.6 : k.pause_chance * 0.4)) await sleep(pick(k.pause_ms))
      if (boundary && /\S/.test(ch)) await visibleOrWait(tabId, h)
      const letter = /[a-z]/i.test(ch), digit = /\d/.test(ch)
      const shifted = /[A-Z]/.test(ch) || SHIFTED.has(ch)
      const code = letter ? `Key${ch.toUpperCase()}` : digit ? `Digit${ch}` : ch === ' ' ? 'Space' : ''
      const vk = letter ? ch.toUpperCase().charCodeAt(0) : digit || ch === ' ' ? ch.charCodeAt(0) : 0
      if (shifted) { await send(tabId, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16, modifiers: MODS.Shift }); await sleep(rand(20, 60)) }
      const mods = shifted ? MODS.Shift : 0
      await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, windowsVirtualKeyCode: vk, text: ch, unmodifiedText: ch, modifiers: mods })
      await sleep(pick(k.hold_ms))
      await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk, modifiers: mods })
      if (shifted) { await sleep(rand(10, 40)); await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'Shift', code: 'ShiftLeft', windowsVirtualKeyCode: 16 }) }
      await sleep(pick(k.gap_ms, 1.7))
      prev = ch
    }
  }
  async function humanKey(tabId, combo, h) {
    if (isSubmitCombo(combo)) say(`"${combo}" is a submit key; human mode never presses Enter, because the owner presses Submit. Click the control at the site's pace, or leave it for the owner`)
    await visibleOrWait(tabId, h)
    const parts = String(combo).split('+').filter(Boolean)
    const held = parts.slice(0, -1)
    const codes = { Alt: [18, 'AltLeft'], Control: [17, 'ControlLeft'], Ctrl: [17, 'ControlLeft'], Meta: [91, 'MetaLeft'], Shift: [16, 'ShiftLeft'] }
    let mods = 0
    for (const m of held) {
      const [vk, code] = codes[m] ?? say(`unknown modifier ${m}`)
      mods |= MODS[m]
      await send(tabId, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: m === 'Ctrl' ? 'Control' : m, code, windowsVirtualKeyCode: vk, modifiers: mods })
      await sleep(rand(30, 80))
    }
    await key(tabId, combo)
    for (const m of held.reverse()) {
      const [vk, code] = codes[m]
      mods &= ~MODS[m]
      await sleep(rand(20, 60))
      await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: m === 'Ctrl' ? 'Control' : m, code, windowsVirtualKeyCode: vk, modifiers: mods })
    }
  }

  async function describe(tabId, ref) {
    try {
      const { sessionId, backendNodeId } = refInfo(ref)
      const { node } = await send(tabId, 'DOM.describeNode', { backendNodeId }, sessionId)
      const a = node.attributes ?? []
      const attr = (k) => { for (let i = 0; i < a.length; i += 2) if (a[i].toLowerCase() === k) return a[i + 1]; return null }
      return { tag: node.nodeName, type: (attr('type') ?? '').toLowerCase() }
    } catch { return { tag: '', type: '' } }
  }

  // The overlay's host elements in the top document, so the agent's view leaves out the owner's pill
  // and Stop (slice 7 drill, 2026-11-14). A page that names its own element so only hides it from the agent.
  async function overlayHosts(tabId) {
    try {
      const { root } = await send(tabId, 'DOM.getDocument', { depth: 0 })
      const { nodeIds } = await send(tabId, 'DOM.querySelectorAll', { nodeId: root.nodeId, selector: 'haxjobs-overlay' })
      const ids = await Promise.all(nodeIds.map((nodeId) => send(tabId, 'DOM.describeNode', { nodeId }).then((r) => r.node.backendNodeId)))
      return new Set(ids)
    } catch { return new Set() }
  }

  async function axTree(tabId, frameId, sessionId = null) {
    const { nodes } = await send(tabId, 'Accessibility.getFullAXTree', frameId ? { frameId } : {}, sessionId)
    const hidden = frameId || sessionId ? new Set() : await overlayHosts(tabId)
    const byId = new Map(nodes.map((n) => [n.nodeId, n]))
    const root = nodes.find((n) => !n.parentId) ?? nodes[0]
    const convert = (ax, parentName) => {
      if (!ax || hidden.has(ax.backendDOMNodeId)) return []
      const role = ax.role?.value ?? ''
      const name = String(ax.name?.value ?? '')
      const kids = (ax.childIds ?? []).flatMap((id) => convert(byId.get(id), name || parentName))
      if (ax.ignored || DROP.has(role) || (QUIET.has(role) && !name.trim())) return kids
      // A text leaf that only repeats its parent's name adds nothing (a heading's own text, a link's).
      if (role === 'StaticText' && parentName && parentName.includes(name.trim())) return []
      const props = {}
      for (const p of ax.properties ?? []) {
        if (!PROPS.includes(p.name)) continue
        const v = p.value?.value
        if (v === undefined || v === null || v === false || v === 'false' || v === '') continue
        props[p.name] = v === 'true' ? true : v
      }
      const value = ax.value?.value
      const node = { ref: makeRef(sessionId, ax.backendDOMNodeId), role, name, props: value !== undefined && value !== '' ? { value: String(value), ...props } : props, children: kids }
      return [node]
    }
    return convert(root, '')[0] ?? { ref: null, role: 'RootWebArea', name: '', props: {}, children: [] }
  }

  const api = {
    // The slow browser calls since the last time they were taken (see the top of createCore).
    takeSlow() { const s = slowCalls; slowCalls = []; return s },
    // Exposed so the background worker can route debugger events and the Stop path here.
    attached,
    session,
    overlayState: (tabId) => overlay(tabId, 'state()'),
    // The helper says who is driving; a new session clears a Stop.
    startSession(label) { session.label = label ?? null; session.stopped = false },
    async endSession() { session.label = null; session.waiting = ''; await Promise.all([...attached].map(letGo)) },
    // Who is waiting for the browser (slice 8, two agents): the helper names them, the pill says so on a
    // second line on every driven tab, and an empty list clears it.
    async setWaiting(labels = []) {
      const names = [...new Set(labels.map(String).filter(Boolean))]
      session.waiting = !names.length ? '' : names.length === 1 ? `${names[0]} is waiting`
        : `${names.slice(0, -1).join(', ')} and ${names.at(-1)} are waiting`
      await Promise.all([...attached].map((t) => overlay(t, `wait(${JSON.stringify(session.waiting)})`).catch(() => {})))
    },
    stop,
    onEvent(tabId, method, params, eventSession = null) {
      // Plan 038 S3: flat child sessions for cross-origin iframes. Attach recursively, enable the domains the
      // snapshot and actions use, and keep the frame id/url so snapshots can hang the child tree under its owner.
      if (method === 'Target.attachedToTarget' && params?.sessionId) {
        const sid = params.sessionId
        const map = childFrames.get(tabId) ?? new Map()
        childFrames.set(tabId, map)
        const info = { parentSessionId: eventSession ?? null, url: params.targetInfo?.url ?? '', targetId: params.targetInfo?.targetId ?? null, frameId: null }
        map.set(sid, info)
        ;(async () => {
          for (const d of ['Page.enable', 'Runtime.enable', 'Accessibility.enable']) await send(tabId, d, {}, sid).catch(() => {})
          await send(tabId, 'Network.enable', { maxTotalBufferSize: 0, maxResourceBufferSize: 0, maxPostDataSize: 0 }, sid).catch(() => {})
          await send(tabId, 'Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true, filter: [{ type: 'iframe', exclude: false }] }, sid).catch(() => {})
          const ft = (await send(tabId, 'Page.getFrameTree', {}, sid).catch(() => null))?.frameTree
          if (ft?.frame) { info.frameId = ft.frame.id; info.url = ft.frame.url || info.url }
        })().catch(() => {})
        return
      }
      if (method === 'Target.detachedFromTarget' && params?.sessionId) { childFrames.get(tabId)?.delete(params.sessionId); return }
      if (method.startsWith('Network.')) { noteNetwork(tabId, method, params); return }
      if (method === 'Runtime.bindingCalled' && params.name === STOP_BINDING) { stop('owner'); return }
      if (method === 'Runtime.executionContextDestroyed' && worlds.get(tabId) === params.executionContextId) worlds.delete(tabId)
      else if (method === 'Runtime.executionContextsCleared') worlds.delete(tabId)
      // A new page in a driven tab gets the glow back as soon as it has loaded. The old page's world was
      // dropped when its contexts were cleared; the same page keeps its world, so no second overlay.
      else if (method === 'Page.loadEventFired' && attached.has(tabId) && !session.stopped) showOverlay(tabId)
      if (method === 'Page.frameNavigated' && !params.frame?.parentId && params.frame?.url) {
        urls.set(tabId, params.frame.url); pointers.delete(tabId)
        if (params.frame.loaderId) documents.set(tabId, params.frame.loaderId)
      }
      if (method === 'Page.frameNavigated' && eventSession && params.frame?.url) { const info = childFrames.get(tabId)?.get(eventSession); if (info && !params.frame.parentId) { info.frameId = params.frame.id; info.url = params.frame.url } }
      // Plan 013.5 L: a frame of a recording. Kept until the server takes it, and acknowledged so Chrome sends the next.
      if (method === 'Page.screencastFrame') {
        const c = casts.get(tabId)
        if (c) {
          const t = Math.round((params.metadata?.timestamp ?? Date.now() / 1000) * 1000)
          // About four frames a second: a busy page sends dozens, and passing them all on restarted the worker (2026-11-30).
          if (c.lastT != null && t - c.lastT < CAST_GAP_MS) c.thinned += 1
          else if (c.frames.length < CAST_BUFFER) { c.frames.push({ data: params.data, t }); c.lastT = t }
          else c.dropped += 1
        }
        browser.send(tabId, 'Page.screencastFrameAck', { sessionId: params.sessionId }).catch(() => {})
      }
      if (method === 'Page.fileChooserOpened') { choosers.get(tabId)?.(params.backendNodeId ?? null); choosers.delete(tabId) }
      if (method === 'Page.javascriptDialogOpening') {
        dialogs.set(tabId, params.message)
        for (const w of dialogWaiters.get(tabId) ?? []) w(params.message || '(no message)')
        dialogWaiters.delete(tabId)
      }
      else if (method === 'Page.javascriptDialogClosed') dialogs.delete(tabId)
      else if (method === 'Runtime.consoleAPICalled') {
        const list = consoles.get(tabId) ?? []
        list.push({ msgid: ++msgid, type: params.type, text: (params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' '), load: consoleLoads.get(tabId) ?? 1 })
        consoles.set(tabId, list.slice(-500))
      } else if (method === 'Runtime.exceptionThrown') {
        const list = consoles.get(tabId) ?? []
        list.push({ msgid: ++msgid, type: 'error', text: params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text ?? 'exception', load: consoleLoads.get(tabId) ?? 1 })
        consoles.set(tabId, list.slice(-500))
      } else if (method === 'Page.frameNavigated' && !params.frame?.parentId) consoleLoads.set(tabId, (consoleLoads.get(tabId) ?? 1) + 1)
    },
    onDetach(tabId, reason) {
      attached.delete(tabId)
      worlds.delete(tabId)
      childFrames.delete(tabId); framesAuto.delete(tabId)
      // The owner pressed Cancel on Chrome's own "started debugging this browser" bar: that is a Stop.
      if (reason === 'canceled_by_user') stop('owner')
    },
    onTabClosed(tabId) { casts.delete(tabId); attached.delete(tabId); worlds.delete(tabId); documents.delete(tabId); childFrames.delete(tabId); framesAuto.delete(tabId); dialogs.delete(tabId); consoles.delete(tabId); consoleLoads.delete(tabId); networks.delete(tabId); urls.delete(tabId); pointers.delete(tabId) },
    async detachAll() { await Promise.all([...attached].map(letGo)) },

    async pages() {
      return (await groupTabs()).map((t) => ({ pageId: t.tabId, url: t.url, title: t.title, selected: !!t.active }))
    },
    // Plan 041 S0 P0-8: the document's identity for the post-password guard. A hash or SPA history URL change keeps
    // the same loaderId; a real navigation or reload gets a new one (and a new extension instance reads it back from
    // the frame tree, so the identity is stable across a helper restart).
    async documentId(tabId) {
      await ensure(tabId)
      if (!documents.has(tabId)) {
        const ft = await send(tabId, 'Page.getFrameTree', {})
        if (ft?.frameTree?.frame?.loaderId) documents.set(tabId, ft.frameTree.frame.loaderId)
      }
      return documents.get(tabId) ?? null
    },
    async newPage({ url, background = false, timeout } = {}) {
      const title = dayTitle(now())
      // One group per day, reused; a closed group is made again with the same title (plan, "The look").
      const group = (await browser.listGroups()).find((g) => g.title === title)
      // Plan 038 S5: open about:blank, attach and enable Network/Page/Runtime first, then navigate, so the page's
      // first requests and console lines (the ones that usually explain a failure) are captured.
      const tabId = await browser.createTab({ url: 'about:blank', active: !background })
      await browser.addToGroup(tabId, group?.groupId ?? null, { title, color: GROUP_COLOR })
      await ensure(tabId)
      if (url && url !== 'about:blank') {
        const r = await send(tabId, 'Page.navigate', { url })
        if (r.errorText) say(`could not open ${url}: ${r.errorText}`)
        const end = Date.now() + (timeout ?? 15000)
        await sleep(60)
        while (Date.now() < end) {
          const st = await evaluate(tabId, '({ href: location.href, ready: document.readyState })').catch(() => null)
          if (st && st.href !== 'about:blank' && st.ready === 'complete') break
          if (Date.now() >= end) break
          await sleep(100)
        }
      } else await waitLoad(tabId, timeout)
      return { pageId: tabId }
    },
    async selectPage(tabId) { await ensure(tabId); await browser.activate(tabId) },
    async closePage(tabId) {
      await ensure(tabId)
      attached.delete(tabId)
      worlds.delete(tabId)
      try { await browser.detach(tabId) } catch { /* closing anyway */ }
      await browser.closeTab(tabId)
    },
    async navigate(tabId, { type = 'url', url, ignoreCache, timeout, leaveForm = false } = {}) {
      // 2026-11-29: a form filled for the owner was lost when its tab went on to the next form. A page holding a
      // filled form is left only when the call says so (it was sent, or is not wanted); otherwise use new_page.
      if (type !== 'reload' && !leaveForm) {
        let filled = 0
        try { filled = await evaluate(tabId, FILLED_FIELDS) } catch { /* a page that cannot be read holds no form we know of */ }
        if (filled >= 2) say(`page ${tabId} holds a filled form (${filled} fields) that would be lost: open the next page with new_page so this one stays for the owner, or pass leaveForm: true if the form was sent or is not wanted`)
      }
      if (type === 'url') {
        const r = await send(tabId, 'Page.navigate', { url })
        if (r.errorText) say(`could not open ${url}: ${r.errorText}`)
      } else if (type === 'reload') {
        await send(tabId, 'Page.reload', { ignoreCache: !!ignoreCache })
      } else {
        const h = await send(tabId, 'Page.getNavigationHistory')
        const entry = h.entries[h.currentIndex + (type === 'back' ? -1 : 1)]
        if (!entry) say(`there is no page to go ${type} to`)
        await send(tabId, 'Page.navigateToHistoryEntry', { entryId: entry.id })
      }
      await sleep(50)
      await waitLoad(tabId, timeout)
      return { url: await evaluate(tabId, 'location.href'), title: await evaluate(tabId, 'document.title') }
    },

    async snapshot(tabId) {
      await ensure(tabId)
      // Flat auto-attach events for an existing cross-origin frame arrive just after attach; give them a moment.
      await sleep(60)
      const { frameTree } = await send(tabId, 'Page.getFrameTree')
      const root = await axTree(tabId, null, null)
      root.props = { ...root.props, url: frameTree.frame.url }
      // Plan 038 S3: child frames hang under their owner; cross-origin (out-of-process) frames are read through
      // their own flat CDP session and their refs carry that session id (`s|<session>|<backendNodeId>`).
      const nodes = new Map()
      const index = (sessionId, node) => {
        const { backendNodeId } = refInfo(node.ref)
        nodes.set(`${sessionId ?? ''}:${backendNodeId}`, node)
        for (const c of node.children ?? []) index(sessionId, c)
      }
      const processed = new Set([frameTree.frame.id])
      index(null, root)
      const attachSub = async (sessionId, parentSessionId, frame, sub) => {
        sub.props = { ...sub.props, url: frame.url, frameId: frame.id }
        let host = root
        try {
          const { backendNodeId } = await send(tabId, 'DOM.getFrameOwner', { frameId: frame.id }, parentSessionId ?? undefined)
          host = nodes.get(`${parentSessionId ?? ''}:${backendNodeId}`) ?? root
        } catch { /* the owner node is not in the tree; keep the frame's content at the root */ }
        host.children.push(sub)
        index(sessionId, sub)
        processed.add(frame.id)
        return sub
      }
      const addSame = async (sessionId, parentSessionId, ft) => {
        for (const c of ft.childFrames ?? []) {
          if (processed.has(c.frame.id)) continue
          try {
            const child = await axTree(tabId, c.frame.id, sessionId)
            await attachSub(sessionId, parentSessionId, c.frame, child)
            await addSame(sessionId, parentSessionId, c)
          } catch { /* frame went away */ }
        }
      }
      await addSame(null, null, frameTree)
      // Out-of-process frames: process parents before their child sessions, whenever auto-attach announced them.
      const pending = new Map(childFrames.get(tabId) ?? [])
      for (let guard = 0; guard < 20 && pending.size; guard++) {
        let progressed = false
        for (const [sid, info] of [...pending]) {
          if (info.parentSessionId && pending.has(info.parentSessionId)) continue
          pending.delete(sid); progressed = true
          try {
            const ft = (await send(tabId, 'Page.getFrameTree', {}, sid)).frameTree
            if (!ft?.frame) continue
            if (processed.has(ft.frame.id)) continue
            const parent = info.parentSessionId && childFrames.get(tabId)?.has(info.parentSessionId) ? info.parentSessionId : null
            const sub = await axTree(tabId, null, sid)
            await attachSub(sid, parent, ft.frame, sub)
            await addSame(sid, sid, ft)
          } catch { /* frame went away */ }
        }
        if (!progressed) break
      }
      // Mark password and file inputs, so the server refuses the first and finds the second.
      const marks = []
      const mark = (n) => { if (n.ref && DESCRIBE.has(n.role)) marks.push(n); n.children.forEach(mark) }
      mark(root)
      for (const n of marks) {
        const d = await describe(tabId, n.ref)
        if (d.tag === 'INPUT' && d.type === 'password') n.props.password = true
        if (d.tag === 'INPUT' && d.type === 'file') n.props.file = true
      }
      const title = await evaluate(tabId, 'document.title')
      return { url: frameTree.frame.url, title, root }
    },

    async click(tabId, ref, { dblClick = false, human } = {}) {
      const h = humanOf(human)
      if (h && refInfo(ref).sessionId) say('human mode on a cross-origin frame is not supported; let the owner handle this step')
      return h ? humanClick(tabId, ref, dblClick ? 2 : 1, h) : clickAt(tabId, ref, dblClick ? 2 : 1)
    },
    async hover(tabId, ref, { human } = {}) {
      const h = humanOf(human)
      if (h && refInfo(ref).sessionId) say('human mode on a cross-origin frame is not supported; let the owner handle this step')
      if (h) await humanPoint(tabId, ref, h); else await point(tabId, ref)
    },
    async drag(tabId, from, to) {
      const a = await point(tabId, from)
      const sid = a.sessionId ?? null
      if (refInfo(to).sessionId && refInfo(to).sessionId !== sid) say('dragging between different frames is not supported')
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: a.x, y: a.y, button: 'left', clickCount: 1 }, sid)
      const b = await point(tabId, to)
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: b.x, y: b.y, button: 'left', clickCount: 1 }, sid)
    },
    async fill(tabId, ref, value, { credential = false, secret = false, host = null, hosts = null } = {}) {
      const { sessionId } = refInfo(ref)
      const obj = await objectOf(tabId, ref)
      const info = await callOn(tabId, obj, 'function () { return { tag: this.tagName, type: (this.type || "").toLowerCase(), role: this.getAttribute ? this.getAttribute("role") : null, checked: this.checked === true || (this.getAttribute && this.getAttribute("aria-checked") === "true") } }')
      // Plan 013.6: the helper resolves a {{cred:name}} mask just before this call and marks it credential; a plain
      // value is still refused in a password field, and a credential may go only into one.
      if (info.type === 'password' && !credential && !secret) say('this is a password field; HaxJobs never types into one')
      if (credential && info.type !== 'password') say('a saved credential may only be typed into a password field')
      // Plan 041 S0 P0-8: the credential's host is checked against the frame that actually holds the field, not just
      // the top-level tab URL the driver named. A cross-origin frame cannot receive another host's credential.
      if (credential || secret) {
        const allowed = (Array.isArray(hosts) && hosts.length ? hosts : [host]).map(frameHost).filter(Boolean)
        if (!allowed.length) say('a credential fill needs the credential\'s site host so the destination frame can be checked; nothing was typed')
        const at = await callOn(tabId, obj, 'function () { try { const w = this.ownerDocument && this.ownerDocument.defaultView; return w ? { origin: w.location.origin, href: w.location.href } : null } catch (e) { return null } }')
        const actual = frameHost(at?.origin)
        if (!actual) say(`the destination frame's origin could not be checked (${at?.origin ?? at?.href ?? 'unknown'}); the credential was not typed`)
        if (!allowed.some((h) => actual === h || actual.endsWith(`.${h}`))) say(`the destination frame is on ${actual}, not ${allowed.join(', ')}; the credential for ${allowed.join(', ')} was not typed into another origin`)
      }
      if (info.tag === 'SELECT') {
        const ok = await callOn(tabId, obj, 'function (v) { const o = [...this.options].find((o) => o.value === v || o.textContent.trim() === v); if (!o) return false; this.value = o.value; this.dispatchEvent(new Event("input", { bubbles: true })); this.dispatchEvent(new Event("change", { bubbles: true })); return true }', [value])
        if (!ok) say(`there is no option "${value}" in this list`)
        await point(tabId, ref)
        return
      }
      if (['checkbox', 'radio'].includes(info.type) || ['checkbox', 'radio', 'switch'].includes(info.role)) {
        if ((value === 'true') !== info.checked) await clickAt(tabId, ref)
        return
      }
      await point(tabId, ref)
      await callOn(tabId, obj, 'function () { this.focus(); if (typeof this.select === "function") this.select(); else { const r = document.createRange(); r.selectNodeContents(this); const s = getSelection(); s.removeAllRanges(); s.addRange(r) } }')
      if (value === '') await key(tabId, 'Delete', sessionId)
      else await send(tabId, 'Input.insertText', { text: value }, sessionId)
    },
    // Plan 038 S4: choose an option reliably: native select, ARIA combobox with lazy/portaled/shadow options, or a
    // plain type-in field. Returns { kind, selected, label, verified, plain?, optionsSeen }. No Enter and no submit.
    async selectOption(tabId, ref, value, { timeout = 5000 } = {}) {
      const wanted = String(value ?? '')
      const { sessionId } = refInfo(ref)
      const obj = await objectOf(tabId, ref)
      const info = await callOn(tabId, obj, 'function () { return { tag: this.tagName, role: this.getAttribute("role"), editable: this.isContentEditable || this.tagName === "INPUT" || this.tagName === "TEXTAREA", disabled: this.disabled === true || this.getAttribute("aria-disabled") === "true", value: typeof this.value === "string" ? this.value : "", text: String(this.innerText || "").replace(/\\s+/g, " ").trim() } }')
      if (info.disabled) say('this control is disabled')
      if (info.tag === 'SELECT') {
        const r = await callOn(tabId, obj, 'function (wanted) { const plain = (x) => String(x ?? "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\\s+/g, " ").trim(); const w = plain(wanted); if (!w) return null; const list = [...this.options].map((o) => ({ label: String(o.textContent || o.label || "").replace(/\\s+/g, " ").trim(), value: o.value })).filter((o) => o.label); const exact = list.find((o) => plain(o.label) === w); const holds = list.find((o) => new RegExp("\\\\b" + w + "\\\\b").test(plain(o.label))); const ws = w.split(" ").filter((x) => x.length >= 3); const pick = exact || holds || list.map((o) => ({ o, n: ws.filter((x) => plain(o.label).includes(x)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.o.label.length - a.o.label.length)[0]?.o; if (!pick) return { selected: null, optionsSeen: list.map((o) => o.label).slice(0, 12) }; const o = [...this.options].find((x) => x.value === pick.value); this.value = pick.value; this.dispatchEvent(new Event("input", { bubbles: true })); this.dispatchEvent(new Event("change", { bubbles: true })); return { kind: "select", selected: pick.label, label: pick.label, verified: this.value === pick.value, optionsSeen: list.map((o) => o.label).slice(0, 12), value: this.value } }', [wanted])
        if (!r?.selected) say(`no option matches "${wanted}" in this list${r?.optionsSeen?.length ? ` (options: ${r.optionsSeen.join(', ')})` : ''}`)
        await point(tabId, ref).catch(() => {})
        return { kind: 'select', selected: r.selected, label: r.selected, verified: r.verified === true, optionsSeen: r.optionsSeen ?? [] }
      }
      const readOptions = async () => {
        try { return await callOn(tabId, obj, collectOptions) } catch { return [] }
      }
      await clickAt(tabId, ref).catch(() => {})
      await sleep(80)
      let options = (await readOptions()).map((o) => o.label)
      if (!options.length && info.editable) {
        await callOn(tabId, obj, 'function () { this.focus(); if (typeof this.select === "function") this.select() }').catch(() => {})
        const words = wanted.split(/[^A-Za-z0-9]+/).filter((x) => x.length >= 4).sort((a, b) => b.length - a.length)
        const tries = [...new Set([wanted, ...words, ...words.filter((w) => w.length > 5).map((w) => w.slice(0, 5))])].filter((x) => x.trim()).slice(0, 8)
        for (const query of tries) {
          if (query !== wanted && options.length) break
          await callOn(tabId, obj, 'function (v) { this.focus(); const proto = this instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; const set = Object.getOwnPropertyDescriptor(proto, "value")?.set; if (set) set.call(this, v); else this.value = v; this.dispatchEvent(new Event("input", { bubbles: true })); }', [query]).catch(() => {})
          const deadline = Date.now() + Math.min(Math.max(300, timeout), 1600)
          do { await sleep(80); options = (await readOptions()).map((o) => o.label) } while (!options.length && Date.now() < deadline)
          if (options.length) break
        }
      } else {
        const deadline = Date.now() + timeout
        while (!options.length && Date.now() < deadline) { await sleep(100); options = (await readOptions()).map((o) => o.label) }
      }
      if (!options.length) {
        // No list appeared. An editable box is a plain type-in field; any other control has no options to choose.
        if (info.editable) return { kind: 'text', selected: wanted, label: wanted, verified: true, plain: true, optionsSeen: [] }
        await key(tabId, 'Escape', sessionId).catch(() => {})
        say(`no list of options appeared for "${wanted}"`)
      }
      const pick = pickLabel(options, wanted)
      if (!pick) {
        await key(tabId, 'Escape', sessionId).catch(() => {})
        say(`no option matches "${wanted}" (saw: ${options.slice(0, 8).join(', ')})`)
      }
      const at = await callOn(tabId, obj, clickOption, [pick]).catch(() => null)
      if (!at) { await key(tabId, 'Escape', sessionId).catch(() => {}); say(`the option "${pick}" could not be brought into view`) }
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: at.x, y: at.y }, sessionId)
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId)
      await send(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: at.x, y: at.y, button: 'left', clickCount: 1 }, sessionId)
      let st = null
      let verified = false
      const deadline = Date.now() + Math.min(timeout, 2500)
      do {
        await sleep(80)
        st = await callOn(tabId, obj, optionState).catch(() => null)
        if (st && (plainText(st.value) === plainText(pick) || plainText(st.text) === plainText(pick) || plainText(st.active) === plainText(pick) || (plainText(st.value) && plainText(st.value).includes(plainText(pick))) || (plainText(st.text) && plainText(st.text).includes(plainText(pick))))) { verified = true; break }
      } while (Date.now() < deadline)
      if (!verified) await sleep(120)
      return { kind: 'combobox', selected: pick, label: pick, verified, optionsSeen: options.slice(0, 20), value: st?.value ?? '', text: st?.text ?? '' }
    },
    async upload(tabId, ref, paths, { drop = false } = {}) {
      // The helper has already checked every path is inside the upload folders (it can read the disk). A file input
      // inside a cross-origin iframe is resolved and set in that frame's own session (Plan 038 S3).
      const { sessionId } = refInfo(ref)
      if (drop) {
        // A drop box (Mitie's "Drop files here to upload", 2026-11-27) takes the files from the drop itself, as when a
        // person drags a CV from their file manager: enter, over, drop at the element, with the files in the drag data.
        const { x, y } = await point(tabId, ref)
        const data = { items: [], files: paths, dragOperationsMask: 1 }
        for (const type of ['dragEnter', 'dragOver', 'drop']) await send(tabId, 'Input.dispatchDragEvent', { type, x, y, data }, sessionId)
        return
      }
      const obj = await objectOf(tabId, ref)
      // The input at or near the element; failing that, the page's only file input (Plan 013.5 K: Mitie's "Upload CV"
      // link and its hidden input sit far apart). Two or more far away is ambiguous, and refused.
      const r = await send(tabId, 'Runtime.callFunctionOn', { objectId: obj, functionDeclaration: 'function () { if (this.matches && this.matches("input[type=file]")) return this; let el = this; for (let i = 0; i < 6 && el; i++, el = el.parentElement) { const f = el.querySelector && el.querySelector("input[type=file]"); if (f) return f } const all = this.ownerDocument.querySelectorAll("input[type=file]"); return all.length === 1 ? all[0] : all.length }' }, sessionId)
      let backendNodeId = r.result?.objectId ? (await send(tabId, 'DOM.describeNode', { objectId: r.result.objectId }, sessionId)).node.backendNodeId : null
      if (!backendNodeId) backendNodeId = await catchChooser(tabId, ref)
      if (!backendNodeId && typeof r.result?.value === 'number' && r.result.value > 1) say(`there is no file input near this element, and ${r.result.value} file inputs on the page; name the one to use`)
      if (!backendNodeId) say('there is no file input at or near this element, and clicking it opened no file chooser')
      if (r.result?.objectId) await point(tabId, ref).catch(() => {})
      await send(tabId, 'DOM.setFileInputFiles', { files: paths, backendNodeId }, sessionId)
    },
    async typeText(tabId, text, submitKey, { human } = {}) {
      const focused = await evaluate(tabId, '(() => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; while (a && a.tagName === "IFRAME") { try { a = a.contentDocument.activeElement } catch { break } } return a ? { tag: a.tagName, type: (a.type || "").toLowerCase() } : null })()')
      if (focused?.type === 'password') say('the focused field is a password field; HaxJobs never types into one')
      const h = humanOf(human)
      if (h) {
        if (submitKey) say(`type_text does not press a key after typing in human mode; type the text, then use press_key for a non-submit key${isSubmitCombo(submitKey) ? ` ("${submitKey}" is a submit key and is never pressed)` : ''}`)
        await humanType(tabId, text, h)
        return
      }
      // Key by key, as a person types, so pages that listen for key-up see the typing (Lever's location
      // suggestions, slice 8). A newline is inserted, never pressed as Enter, which could submit a form.
      for (const ch of String(text)) {
        if (ch === '\n' || ch === '\r') { await send(tabId, 'Input.insertText', { text: ch === '\r' ? '' : '\n' }); continue }
        const letter = /[a-z]/i.test(ch), digit = /\d/.test(ch)
        const code = letter ? `Key${ch.toUpperCase()}` : digit ? `Digit${ch}` : ch === ' ' ? 'Space' : ''
        const vk = letter ? ch.toUpperCase().charCodeAt(0) : digit || ch === ' ' ? ch.charCodeAt(0) : 0
        await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, windowsVirtualKeyCode: vk, text: ch, unmodifiedText: ch })
        await send(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk })
      }
      if (submitKey) await key(tabId, submitKey)
    },
    async pressKey(tabId, combo, { human } = {}) { const h = humanOf(human); if (h) await humanKey(tabId, combo, h); else await key(tabId, combo) },
    // Plan 038 S5: wait_for searches the main document, same-origin frames and OOPIF child sessions; a frameId
    // restricts it to that frame. wait_for_element waits for a visible element by selector and/or text;
    // wait_for_change waits until the page digest differs from `before` (the server passes the last snapshot digest).
    async waitFor(tabId, texts, { timeout = 10000, visible = false, frameId = null } = {}) {
      const end = Date.now() + timeout
      const probe = `(() => { ${FRAME_DOCS} const t = docs.map((d) => ${visible ? 'd.body ? d.body.innerText : ""' : 'd.documentElement ? d.documentElement.textContent : ""'}).join("\\n"); return ${JSON.stringify(texts)}.find((x) => t.includes(x)) ?? null })()`
      for (;;) {
        for (const f of await frameTargets(tabId, frameId)) {
          const found = f.sid ? await evaluateIn(tabId, f.sid, probe).catch(() => null) : await evaluate(tabId, probe).catch(() => null)
          if (found) return { found, frameId: f.frameId }
        }
        if (Date.now() > end) say(`none of ${texts.map((t) => `"${t}"`).join(', ')} appeared within ${Math.round(timeout / 1000)} seconds${frameId ? ` in frame ${frameId}` : ''}`)
        await sleep(200)
      }
    },
    async waitForElement(tabId, { selector = '', text = '', timeout = 8000, frameId = null, visible = true } = {}) {
      if (!selector && !text) say('wait_for_element needs a selector, a text, or both')
      const probe = `(() => { ${FRAME_DOCS} const sel = ${JSON.stringify(String(selector || '*'))}; const needle = ${JSON.stringify(String(text || '').toLowerCase())}; for (const d of docs) { let els = []; try { els = [...d.querySelectorAll(sel)] } catch { continue } for (const el of els) { if (${visible ? 'true' : 'false'}) { const r = el.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) continue } const label = String(el.getAttribute && (el.getAttribute('aria-label') || el.value) || el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim(); if (needle && !label.toLowerCase().includes(needle)) continue; return { tag: String(el.tagName || ''), text: label.slice(0, 160) } } } return null })()`
      const end = Date.now() + timeout
      for (;;) {
        for (const f of await frameTargets(tabId, frameId)) {
          const hit = f.sid ? await evaluateIn(tabId, f.sid, probe).catch(() => null) : await evaluate(tabId, probe).catch(() => null)
          if (hit) return { ...hit, frameId: f.frameId }
        }
        if (Date.now() > end) say(`no visible element${selector ? ` matching "${selector}"` : ''}${text ? ` with text "${text}"` : ''} appeared within ${Math.round(timeout / 1000)} seconds${frameId ? ` in frame ${frameId}` : ''}`)
        await sleep(150)
      }
    },
    async digest(tabId, { frameId = null } = {}) {
      await ensure(tabId)
      const f = (await frameTargets(tabId, frameId))[0]
      return f.sid ? evaluateIn(tabId, f.sid, digestProbe) : evaluate(tabId, digestProbe)
    },
    async waitForChange(tabId, { before = null, timeout = 8000, frameId = null } = {}) {
      await ensure(tabId)
      const f = (await frameTargets(tabId, frameId))[0]
      const read = () => (f.sid ? evaluateIn(tabId, f.sid, digestProbe) : evaluate(tabId, digestProbe)).catch(() => null)
      const baseline = before ?? await read()
      const end = Date.now() + timeout
      for (;;) {
        await sleep(150)
        const now = await read()
        if (now && now !== baseline) return { changed: true, before: baseline, after: now }
        if (Date.now() > end) say(`the page did not change within ${Math.round(timeout / 1000)} seconds`)
      }
    },
    async networkRequests(tabId, { limit = 50, type = null, failedOnly = false } = {}) {
      await ensure(tabId)
      const n = netOf(tabId)
      const all = n.order.map((id) => n.reqs.get(id)).filter(Boolean).filter((e) => (!type || e.type === String(type).toLowerCase()) && (!failedOnly || e.failed))
      const max = Math.min(Math.max(Number(limit) || 50, 1), 100)
      const shown = all.slice(-max)
      return { requests: shown, total: all.length, omitted: Math.max(0, all.length - shown.length), bounded: NET_MAX }
    },
    async screenshot(tabId, { format = 'png', quality, ref, fullPage = false } = {}) {
      const params = { format, ...(quality !== undefined && format !== 'png' ? { quality } : {}) }
      if (ref !== undefined) {
        const { sessionId, backendNodeId } = refInfo(ref)
        await send(tabId, 'DOM.scrollIntoViewIfNeeded', { backendNodeId }, sessionId).catch(() => {})
        const { model } = await send(tabId, 'DOM.getBoxModel', { backendNodeId }, sessionId)
        const xs = [0, 2, 4, 6].map((i) => model.border[i]), ys = [1, 3, 5, 7].map((i) => model.border[i])
        params.clip = { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys), scale: 1 }
      } else if (fullPage) {
        const m = await send(tabId, 'Page.getLayoutMetrics')
        const size = m.cssContentSize ?? m.contentSize
        params.captureBeyondViewport = true
        params.clip = { x: 0, y: 0, width: size.width, height: size.height, scale: 1 }
      }
      const { data } = await send(tabId, 'Page.captureScreenshot', params)
      return { data, mimeType: `image/${format}` }
    },
    async dialog(tabId, { action } = {}) {
      if (action !== 'dismiss') say('only dismissing a dialog is allowed')
      await ensure(tabId)
      if (!dialogs.has(tabId)) say('no dialog is open')
      const message = dialogs.get(tabId)
      await browser.send(tabId, 'Page.handleJavaScriptDialog', { accept: false })
      dialogs.delete(tabId)
      return { message }
    },
    async evaluate(tabId, opts = {}) {
      // 2026-11-19, the hang: Chrome froze a tab opened behind another, so a script that waited on a page
      // timer never finished and the call never came back (an hour, until the owner pressed Stop). A frozen
      // page still runs a script, but none of its timers or promises move on. So the page is woken first,
      // and a script still running at the limit is ended with the reason, so the next call can run.
      await ensure(tabId)
      await browser.send(tabId, 'Page.setWebLifecycleState', { state: 'active' }).catch(() => {})
      let timer
      const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`the script did not finish within ${Math.round(scriptLimitMs / 1000)} seconds, so it was ended. A script that waits (a timer, a promise) does not finish on a page Chrome holds in the background; read the page without waiting, or bring the tab to the front.`)), scriptLimitMs) })
      try { return await Promise.race([runScript(tabId, opts), limit]) } finally { clearTimeout(timer) }
    },
    // Plan 013.5 L: record the driven tab while the owner watches a run. Chrome sends a frame each time the page
    // changes; the page itself sees nothing. The server takes the frames as they come and writes them to disk.
    async screencastStart(tabId, { quality = 60, maxWidth = 1280, everyNthFrame = 1 } = {}) {
      await ensure(tabId)
      if (casts.has(tabId)) say(`page ${tabId} is already being recorded`)
      casts.set(tabId, { frames: [], dropped: 0, thinned: 0, lastT: null })
      try { await send(tabId, 'Page.startScreencast', { format: 'jpeg', quality, maxWidth, everyNthFrame }) } catch (e) { casts.delete(tabId); throw e }
      return { started: true }
    },
    async screencastFrames(tabId) {
      const c = casts.get(tabId)
      if (!c) return { frames: [], dropped: 0, recording: false }
      const out = { frames: c.frames, dropped: c.dropped, recording: true }
      c.frames = []
      c.dropped = 0
      return out
    },
    async screencastStop(tabId) {
      const c = casts.get(tabId)
      if (!c) say(`page ${tabId} is not being recorded`)
      if (attached.has(tabId)) await browser.send(tabId, 'Page.stopScreencast').catch(() => {})
      casts.delete(tabId)
      return { frames: c.frames, dropped: c.dropped }
    },
    async consoleMessages(tabId, { types = null, includePreservedMessages = false } = {}) {
      await ensure(tabId)
      const load = consoleLoads.get(tabId) ?? 1
      return (consoles.get(tabId) ?? []).filter((m) => (includePreservedMessages || (m.load ?? load) === load) && (!types?.length || types.includes(m.type)))
    },
    async consoleMessage(tabId, id) {
      await ensure(tabId)
      return (consoles.get(tabId) ?? []).find((m) => m.msgid === id) ?? say(`no console message ${id}`)
    },
    async cssStyles(tabId, ref, { pageSize = 60, pageIdx = 0 } = {}) {
      const { sessionId, backendNodeId } = refInfo(ref)
      await send(tabId, 'DOM.getDocument', { depth: 0 }, sessionId)
      const { nodeIds } = await send(tabId, 'DOM.pushNodesByBackendIdsToFrontend', { backendNodeIds: [backendNodeId] }, sessionId)
      await send(tabId, 'CSS.enable', {}, sessionId)
      const { computedStyle } = await send(tabId, 'CSS.getComputedStyleForNode', { nodeId: nodeIds[0] }, sessionId)
      const from = pageIdx * pageSize
      return { styles: Object.fromEntries(computedStyle.slice(from, from + pageSize).map((s) => [s.name, s.value])) }
    },
  }
  // Every page command answers within its limit (commandLimit). The work may still land on the page later, so the
  // reason says to look before doing it again: a second click could press Submit twice.
  for (const name of LIMITED) {
    const run = api[name]
    api[name] = async (...args) => {
      const ms = commandLimit(name, args, { baseMs: commandLimitMs })
      const s = Math.max(1, Math.round(ms / 1000))
      let timer
      const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${name} did not finish within ${s} second${s === 1 ? '' : 's'}, so the browser stopped waiting for it. The page may be frozen in the background or waiting for something that never comes, and the action may still land: take a new snapshot to see where the page stands before doing it again.`)), ms) })
      try { return await Promise.race([run.apply(api, args), limit]) } finally { clearTimeout(timer) }
    }
  }
  return api
}
