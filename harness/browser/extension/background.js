// The HaxJobs extension's background worker (Plan 009 slice 3). It is the glue between Chrome and
// the core: it builds the `browser` object over chrome.tabs, chrome.tabGroups and chrome.debugger,
// keeps the native helper's port open (an alarm reconnects within a minute if it drops; slice 1), and
// runs each command the helper forwards. It holds no campaign data: only a short log of what it did.
import { createCore } from './core.js'

const HOST = 'com.haxjobs.browser'
// The commands the helper may ask for; nothing else on the core is reachable from outside.
const COMMANDS = new Set(['pages', 'newPage', 'selectPage', 'closePage', 'navigate', 'snapshot', 'click', 'hover', 'drag', 'fill', 'upload', 'typeText', 'pressKey', 'waitFor', 'screenshot', 'dialog', 'evaluate', 'consoleMessages', 'consoleMessage', 'cssStyles', 'screencastStart', 'screencastFrames', 'screencastStop'])

// One queue for the log, so two writes at start-up cannot race and lose a line (slice 1 probe bug).
let logQueue = Promise.resolve()
function log(kind, detail = {}) {
  logQueue = logQueue.then(async () => {
    const { log: old = [] } = await chrome.storage.local.get('log')
    old.push({ at: new Date().toISOString(), kind, ...detail })
    await chrome.storage.local.set({ log: old.slice(-300) })
  }).catch(() => {})
}

const browser = {
  async listTabs() { return (await chrome.tabs.query({})).map((t) => ({ tabId: t.id, url: t.url, title: t.title, groupId: t.groupId, active: t.active })) },
  async listGroups() { return (await chrome.tabGroups.query({})).map((g) => ({ groupId: g.id, title: g.title })) },
  async createTab({ url, active }) { return (await chrome.tabs.create({ url, active })).id },
  async addToGroup(tabId, groupId, { title, color }) {
    const id = await chrome.tabs.group(groupId ? { tabIds: [tabId], groupId } : { tabIds: [tabId] })
    if (!groupId) await chrome.tabGroups.update(id, { title, color, collapsed: false })
    return id
  },
  async activate(tabId) { const t = await chrome.tabs.update(tabId, { active: true }); await chrome.windows.update(t.windowId, { focused: true }) },
  async closeTab(tabId) { await chrome.tabs.remove(tabId) },
  attach: (tabId) => chrome.debugger.attach({ tabId }, '1.3'),
  detach: (tabId) => chrome.debugger.detach({ tabId }),
  send: (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params),
}

let port = null
let driver = null // the label the helper names, for the Stop pill in slice 4

const core = createCore({
  browser,
  // Stop on the pill, or Cancel on Chrome's debugging bar: the core lets go of every tab, and the
  // helper is told so it can end the driver's session.
  onStopped: (by) => {
    log('stopped', { by, driver })
    if (port) port.postMessage({ event: 'stopped', by })
  },
})

chrome.debugger.onEvent.addListener((source, method, params) => { if (source.tabId) core.onEvent(source.tabId, method, params) })
chrome.debugger.onDetach.addListener((source, reason) => { if (source.tabId) core.onDetach(source.tabId, reason) })
chrome.tabs.onRemoved.addListener((tabId) => core.onTabClosed(tabId))

function connect() {
  if (port) return
  try { port = chrome.runtime.connectNative(HOST) } catch (e) { log('connect_failed', { error: String(e?.message ?? e) }); port = null; return }
  log('connected')
  port.onMessage.addListener(async (m) => {
    if (m.cmd === 'driver_joined') { driver = m.label ?? null; core.startSession(driver); log('driver', { label: driver }); return }
    if (m.cmd === 'driver_left') { log('driver_left', { label: driver }); driver = null; await core.endSession(); return }
    // Slice 8: who is waiting for the browser, for the pill's second line.
    if (m.cmd === 'waiting') { await core.setWaiting(m.labels ?? []); return }
    // Slice 8: the helper saw the extension's files change while no agent drove; reload from disk.
    if (m.cmd === 'reload') { log('reload'); await logQueue; await core.detachAll(); chrome.runtime.reload(); return }
    if (m.id === undefined) return
    if (!COMMANDS.has(m.cmd)) { port?.postMessage({ id: m.id, error: `unknown command ${m.cmd}` }); return }
    const t0 = Date.now()
    try {
      const result = await core[m.cmd](...(m.args ?? []))
      const slow = core.takeSlow()
      port?.postMessage({ id: m.id, result: result ?? null, ...(slow.length ? { slow } : {}) })
      log('cmd', { cmd: m.cmd, ms: Date.now() - t0, ok: true })
    } catch (e) {
      const slow = core.takeSlow()
      port?.postMessage({ id: m.id, error: String(e?.message ?? e), ...(slow.length ? { slow } : {}) })
      log('cmd', { cmd: m.cmd, ms: Date.now() - t0, ok: false, error: String(e?.message ?? e) })
    }
  })
  port.onDisconnect.addListener(() => {
    log('disconnected', { error: chrome.runtime.lastError?.message ?? null })
    port = null
    driver = null
    core.detachAll()
  })
}

chrome.alarms.create('reconnect', { periodInMinutes: 1 })
chrome.alarms.onAlarm.addListener((a) => { if (a.name === 'reconnect') connect() })
chrome.runtime.onStartup.addListener(connect)
chrome.runtime.onInstalled.addListener(connect)
connect()
