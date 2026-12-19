// Plan 022 slice 3: a browser backend that serves recorded pages instead of Chrome.
//
// The page index (`pages.json`) maps a host glob plus a path prefix to a recorded accessibility tree, first match wins.
// Every page and every navigation deep-copies its tree, so a page's state is its own and a new page starts empty; a URL
// with no recording answers with a page titled "Not recorded" and its URL, so a scenario can see Hax react.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const clone = (v) => structuredClone(v)

/** The spike's host-and-path rule, kept here so the two matchers cannot drift: `*` is one label or segment. */
export function compileMatch(pattern) {
  const p = String(pattern).trim()
  const slash = p.indexOf('/')
  const hostPart = slash < 0 ? p : p.slice(0, slash)
  const pathPart = slash < 0 ? '' : p.slice(slash)
  const esc = (s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')
  const wild = (s) => esc(s).replace(/\\\*|\*/g, '[^/]+')
  return new RegExp(`^${wild(hostPart)}${wild(pathPart)}`, 'i')
}

function loadIndex(pagesDir) {
  const file = join(pagesDir, 'pages.json')
  if (!existsSync(file)) throw new Error(`recorded: no pages.json in ${pagesDir}`)
  const index = JSON.parse(readFileSync(file, 'utf8'))
  if (!Array.isArray(index.pages)) throw new Error('recorded: pages.json needs a pages list')
  return index.pages.map((entry) => {
    if (!entry?.match || !entry?.file) throw new Error('recorded: every page entry needs match and file')
    return { re: compileMatch(entry.match), match: entry.match, file: join(pagesDir, entry.file), loaded: null }
  })
}

const NOT_RECORDED = (url) => ({ url, title: 'Not recorded', root: { ref: 'root', role: 'RootWebArea', name: 'Not recorded', props: { url } } })

/** The recording for one URL, loaded once and cloned per page. */
function pageFor(index, url) {
  let u
  try { u = new URL(url) } catch { return NOT_RECORDED(url) }
  const subject = `${u.hostname}${u.pathname}`.toLowerCase()
  const bare = subject.replace(/^www\./, '')
  for (const entry of index) {
    if (!entry.re.test(subject) && !entry.re.test(bare)) continue
    if (!entry.loaded) {
      entry.loaded = JSON.parse(readFileSync(entry.file, 'utf8'))
      if (!entry.loaded?.root) throw new Error(`recorded: ${entry.file} has no root tree`)
    }
    const page = entry.loaded
    return { url: page.url ?? url, title: page.title ?? 'Recorded page', root: clone(page.root), next: page.next ? { ...page.next } : null }
  }
  return NOT_RECORDED(url)
}

const findParent = (node, target, parent = null) => {
  if (node === target) return parent
  for (const child of node.children ?? []) {
    const hit = findParent(child, target, node)
    if (hit) return hit
  }
  return null
}

const findNode = (node, ref) => {
  if (node.ref === ref) return node
  for (const child of node.children ?? []) {
    const hit = findNode(child, ref)
    if (hit) return hit
  }
  return null
}

export function recordedBackend({ pagesDir } = {}) {
  if (!pagesDir) throw new Error('recorded: a pages folder is needed')
  const index = loadIndex(pagesDir)
  const log = []
  const pages = new Map()
  let next = 101
  let selected = null

  const open = (url) => {
    const pageId = next++
    const recorded = pageFor(index, url)
    pages.set(pageId, { url: recorded.url, title: recorded.title, root: recorded.root, next: recorded.next ?? null, dialog: null, focused: null, console: [{ msgid: 1, type: 'log', text: 'recorded page' }] })
    selected = pageId
    return pageId
  }
  const page = (pageId) => {
    const p = pages.get(pageId)
    if (!p) throw new Error(`page ${pageId} is not open`)
    return p
  }
  const el = (pageId, ref) => {
    const node = findNode(page(pageId).root, ref)
    if (!node) throw new Error(`no element ${ref}`)
    return node
  }

  return {
    log, tabs: pages,
    close() {},
    async pages() { return [...pages].map(([pageId, p]) => ({ pageId, url: p.url, title: p.title, selected: pageId === selected })) },
    async newPage({ url } = {}) { const pageId = open(url ?? 'about:blank'); log.push(['newPage', pageId, url]); return { pageId } },
    async selectPage(pageId) { page(pageId); selected = pageId; log.push(['selectPage', pageId]) },
    async closePage(pageId) { page(pageId); pages.delete(pageId); log.push(['closePage', pageId]) },
    async navigate(pageId, { type = 'url', url } = {}) {
      const p = page(pageId)
      if (type === 'url' && url) {
        const recorded = pageFor(index, url)
        p.url = recorded.url
        p.title = recorded.title
        p.root = recorded.root
        p.next = recorded.next ?? null
        p.focused = null
      }
      log.push(['navigate', pageId, type, url])
      return { url: p.url, title: p.title }
    },
    async snapshot(pageId) { const p = page(pageId); return { url: p.url, title: p.title, root: clone(p.root) } },
    async click(pageId, ref) {
      const p = page(pageId)
      const node = el(pageId, ref)
      if (node.role === 'checkbox') node.props = { ...node.props, checked: !node.props?.checked }
      if (node.role === 'radio') {
        // A radio click selects it and clears its siblings, as a real page does.
        const group = findParent(p.root, node)
        for (const child of group?.children ?? []) if (child.role === 'radio') child.props = { ...child.props, checked: child.ref === ref }
      }
      // A recorded page may say where a click leads: { next: { <ref>: <file> } }.
      const target = p.next?.[ref]
      if (target) {
        const file = join(pagesDir, target)
        const entry = index.find((e) => e.file === file)
        let recorded = null
        if (entry) {
          if (!entry.loaded) entry.loaded = JSON.parse(readFileSync(entry.file, 'utf8'))
          recorded = entry.loaded
        } else if (existsSync(file)) {
          recorded = JSON.parse(readFileSync(file, 'utf8'))
        }
        if (recorded) {
          p.url = recorded.url ?? p.url
          p.title = recorded.title ?? p.title
          p.root = clone(recorded.root)
          p.next = recorded.next ? { ...recorded.next } : null
          log.push(['navigated', pageId, p.url])
        }
      }
      p.focused = ref
      log.push(['click', pageId, ref])
    },
    async hover(pageId, ref) { el(pageId, ref); log.push(['hover', pageId, ref]) },
    async drag(pageId, from, to) { el(pageId, from); el(pageId, to); log.push(['drag', pageId, from, to]) },
    async fill(pageId, ref, value) {
      const node = el(pageId, ref)
      if (node.role === 'checkbox') node.props = { ...node.props, checked: value === 'true' }
      else node.props = { ...node.props, value: String(value) }
      page(pageId).focused = ref
      log.push(['fill', pageId, ref, value])
    },
    // Plan 038 S4: recorded pages replay select_option from their option nodes, or as a plain type-in when the
    // recording has no list (Ashby's recorded form). The chosen label is stored the way fill() stores it so read-back
    // checks the same value the live extension verifies.
    async selectOption(pageId, ref, value) {
      const p = page(pageId)
      const node = el(pageId, ref)
      const plain = (x) => String(x ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
      const all = []
      const walk = (n) => { if (!n || typeof n !== 'object') return; if (n.role === 'option' && n.name) all.push(String(n.name).replace(/\s+/g, ' ').trim()); for (const c of n.children ?? []) walk(c) }
      walk(p.root)
      const options = [...new Set(all)]
      const wanted = String(value ?? '')
      let pick = null
      if (options.length) {
        const w = plain(wanted)
        pick = options.find((o) => plain(o) === w) ?? options.find((o) => new RegExp(`\\b${w}\\b`).test(plain(o))) ?? null
        if (!pick) {
          const ws = w.split(' ').filter((x) => x.length >= 3)
          pick = options.map((o) => ({ o, n: ws.filter((x) => plain(o).includes(x)).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n || b.o.length - a.o.length)[0]?.o ?? null
        }
        if (!pick) throw new Error(`no option matches "${wanted}" (saw: ${options.slice(0, 8).join(', ')})`)
      }
      if (node.role === 'checkbox') node.props = { ...node.props, checked: wanted === 'true' }
      else node.props = { ...node.props, value: pick ?? wanted }
      p.focused = ref
      log.push(['selectOption', pageId, ref, pick ?? wanted])
      return pick
        ? { kind: 'combobox', selected: pick, label: pick, verified: true, optionsSeen: options.slice(0, 20) }
        : { kind: 'text', selected: wanted, label: wanted, verified: true, plain: true, optionsSeen: [] }
    },
    async upload(pageId, ref, paths) {
      const node = el(pageId, ref)
      node.props = { ...node.props, value: (paths ?? []).map((p) => String(p).split(/[\\/]/).pop()).join(', ') }
      log.push(['upload', pageId, ref, paths])
    },
    async typeText(pageId, text, submitKey) {
      const p = page(pageId)
      const node = p.focused ? findNode(p.root, p.focused) : null
      if (node?.props?.password) throw new Error('the focused field is a password field; HaxJobs never types into one')
      if (node) node.props = { ...node.props, value: `${node.props?.value ?? ''}${text}` }
      log.push(['typeText', pageId, text, submitKey])
    },
    async pressKey(pageId, key) { page(pageId); log.push(['pressKey', pageId, key]) },
    async waitFor(pageId, texts) {
      const all = JSON.stringify(page(pageId).root)
      const found = (texts ?? []).find((t) => all.includes(t))
      if (!found) throw new Error(`none of ${(texts ?? []).map((t) => `"${t}"`).join(', ')} appeared`)
      return { found }
    },
    async screenshot(pageId, { format = 'png' } = {}) { page(pageId); return { data: Buffer.from('recorded-image').toString('base64'), mimeType: `image/${format}` } },
    async dialog(pageId, { action }) {
      const p = page(pageId)
      if (!p.dialog) throw new Error('no dialog is open')
      const message = p.dialog
      p.dialog = null
      log.push(['dialog', pageId, action])
      return { message }
    },
    async evaluate(pageId) { return { value: page(pageId).title } },
    async consoleMessages(pageId) { return page(pageId).console },
    async consoleMessage(pageId, msgid) {
      const found = page(pageId).console.find((c) => c.msgid === msgid)
      if (!found) throw new Error(`no console message ${msgid}`)
      return found
    },
    async cssStyles(pageId, ref) { el(pageId, ref); return { styles: { display: 'block' } } },
    async screencastStart() { return {} },
    async screencastStop() { return { frames: [], dropped: 0 } },
    async screencastFrames() { return { frames: [], dropped: 0 } },
  }
}
