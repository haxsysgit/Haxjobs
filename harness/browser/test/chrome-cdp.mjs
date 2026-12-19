// A throwaway headless Chrome for the slice 3 tests, driven over --remote-debugging-pipe (no port is
// opened), with a `browser` object shaped like the one the extension's background worker builds over
// chrome.tabs, chrome.tabGroups and chrome.debugger. Tab groups are kept in memory here, because a
// headless Chrome has no tab strip; everything else is the real browser. Its profile is a temp folder,
// never the owner's.
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

export async function launch(chromePath) {
  const profile = mkdtempSync(join(tmpdir(), 'hax-browser-chrome-'))
  const p = spawn(chromePath, ['--headless=new', '--remote-debugging-pipe', '--no-first-run', '--no-default-browser-check', '--disable-gpu', `--user-data-dir=${profile}`, '--window-size=1280,1600', 'about:blank'],
    { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const out = p.stdio[3], inp = p.stdio[4]
  let id = 0, buf = Buffer.alloc(0)
  const waiting = new Map()
  const listeners = []
  inp.on('data', (d) => {
    buf = Buffer.concat([buf, d])
    let i
    while ((i = buf.indexOf(0)) >= 0) {
      const m = JSON.parse(buf.subarray(0, i).toString('utf8')); buf = buf.subarray(i + 1)
      if (m.id && waiting.has(m.id)) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result) }
      else if (m.method) for (const l of listeners) l(m)
    }
  })
  const cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const n = ++id
    waiting.set(n, { resolve, reject })
    out.write(JSON.stringify({ id: n, method, params, ...(sessionId ? { sessionId } : {}) }) + '\0')
  })

  // tabId (a number, as in chrome.tabs) <-> CDP target and session
  const tabs = new Map() // tabId -> { targetId, sessionId, groupId, children: Map<sessionId,{parent}> }
  const groups = new Map() // groupId -> { title, color }
  let nextTab = 1, nextGroup = 1, active = null
  let onEvent = () => {}
  listeners.push((m) => {
    if (!m.sessionId) return
    let tabId = null
    for (const [id, t] of tabs) if (t.sessionId === m.sessionId || t.children?.has(m.sessionId)) { tabId = id; break }
    if (tabId === null) return
    const t = tabs.get(tabId)
    if (m.method === 'Target.attachedToTarget' && m.params?.sessionId) t.children.set(m.params.sessionId, { parent: m.sessionId })
    if (m.method === 'Target.detachedFromTarget' && m.params?.sessionId) t.children.delete(m.params.sessionId)
    onEvent(tabId, m.method, m.params, m.sessionId)
  })

  const browser = {
    async listTabs() {
      const { targetInfos } = await cdp('Target.getTargets')
      return [...tabs].map(([tabId, t]) => {
        const info = targetInfos.find((x) => x.targetId === t.targetId) ?? {}
        return { tabId, url: info.url, title: info.title, groupId: t.groupId ?? -1, active: tabId === active }
      })
    },
    async listGroups() { return [...groups].map(([groupId, g]) => ({ groupId, ...g })) },
    async createTab({ url, active: makeActive = true }) {
      const { targetId } = await cdp('Target.createTarget', { url })
      const tabId = nextTab++
      tabs.set(tabId, { targetId, sessionId: null, groupId: -1, children: new Map() })
      if (makeActive) active = tabId
      return tabId
    },
    async addToGroup(tabId, groupId, { title, color }) {
      const g = groupId ?? nextGroup++
      if (!groups.has(g)) groups.set(g, { title, color })
      tabs.get(tabId).groupId = g
      return g
    },
    async activate(tabId) { active = tabId },
    async closeTab(tabId) { await cdp('Target.closeTarget', { targetId: tabs.get(tabId).targetId }); tabs.delete(tabId) },
    async attach(tabId) {
      const t = tabs.get(tabId)
      t.sessionId = (await cdp('Target.attachToTarget', { targetId: t.targetId, flatten: true })).sessionId
    },
    async detach(tabId) {
      const t = tabs.get(tabId)
      if (t?.sessionId) { await cdp('Target.detachFromTarget', { sessionId: t.sessionId }); t.sessionId = null; t.children = new Map() }
    },
    async send(tabId, method, params, sessionId) {
      const t = tabs.get(tabId)
      if (!t?.sessionId) throw new Error(`tab ${tabId} is not attached`)
      return cdp(method, params, sessionId || t.sessionId)
    },
  }

  // A tab opened outside the HaxJobs group, as the owner's own tabs are.
  async function ownTab(url) {
    const { targetId } = await cdp('Target.createTarget', { url })
    const tabId = nextTab++
    tabs.set(tabId, { targetId, sessionId: null, groupId: -1, children: new Map() })
    return tabId
  }
  // Sets up a group by hand, as Chrome would show one left from another day or made by the owner.
  const makeGroup = (title) => { const g = nextGroup++; groups.set(g, { title, color: 'blue' }); return g }

  return {
    browser, ownTab, makeGroup, groups, tabs, cdp,
    setOnEvent: (fn) => { onEvent = fn },
    async close() {
      try { await cdp('Browser.close') } catch { /* already going */ }
      await new Promise((r) => { if (p.exitCode !== null) r(); else { p.on('exit', r); setTimeout(() => { p.kill(); r() }, 3000) } })
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch { /* Chrome may hold it briefly */ }
    },
  }
}
