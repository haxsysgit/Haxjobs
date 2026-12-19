// A fake browser for Plan 009 slice 2: the backend interface the extension will implement in
// slice 3, answered from memory, so the whole tool surface runs with no Chrome. It holds pages in
// the day's group, one application form per page, and records every action in `log`.

const form = (url) => ({
  ref: 'root', role: 'RootWebArea', name: 'Forward Deployed Engineer @ Example', props: { url },
  children: [
    { ref: 'h1', role: 'heading', name: 'Forward Deployed Engineer', props: { level: 1 } },
    { ref: 'name', role: 'textbox', name: 'Name*', props: { required: true } },
    { ref: 'email', role: 'textbox', name: 'Email*', props: { required: true } },
    { ref: 'pw', role: 'textbox', name: 'Password', props: { password: true } },
    { ref: 'cv', role: 'button', name: 'Resume*', props: { file: true, value: 'No file chosen' } },
    { ref: 'country', role: 'combobox', name: 'Country', props: { value: '' } },
    { ref: 'why', role: 'textbox', name: 'Why Example?', props: { multiline: true } },
    { ref: 'agree', role: 'checkbox', name: 'I agree', props: { checked: false } },
    { ref: 'submit', role: 'button', name: 'SUBMIT APPLICATION', props: {} },
  ],
})

const find = (node, ref) => {
  if (node.ref === ref) return node
  for (const c of node.children ?? []) { const f = find(c, ref); if (f) return f }
  return null
}

export function fakeBrowser() {
  const log = []
  const pages = new Map()
  const docs = new Map() // pageId -> document id: a hash or SPA URL change keeps it, a new document changes it
  let next = 101
  let nextDoc = 1
  let selected = null
  const fragmentless = (u) => { try { const x = new URL(u); x.hash = ''; return x.toString() } catch { return String(u ?? '').replace(/#.*$/, '') } }
  const open = (url) => {
    const pageId = next++
    pages.set(pageId, { url, docUrl: url, title: 'Forward Deployed Engineer @ Example', tree: form(url), dialog: null, focused: null, console: [{ msgid: 1, type: 'log', text: 'ready' }] })
    docs.set(pageId, `doc-${nextDoc++}`)
    selected = pageId
    return pageId
  }
  open('https://jobs.example.com/fde/application')
  const page = (pageId) => {
    const p = pages.get(pageId)
    if (!p) throw new Error(`page ${pageId} is not open`)
    return p
  }
  const el = (pageId, ref) => {
    const n = find(page(pageId).tree, ref)
    if (!n) throw new Error(`no element ${ref}`)
    return n
  }

  const b = {
    log, tabs: pages,
    async pages() { return [...pages].map(([pageId, p]) => ({ pageId, url: p.url, title: p.title, selected: pageId === selected })) },
    async newPage({ url }) { const pageId = open(url); log.push(['newPage', url]); return { pageId } },
    async selectPage(pageId) { page(pageId); selected = pageId; log.push(['selectPage', pageId]) },
    async closePage(pageId) { page(pageId); pages.delete(pageId); docs.delete(pageId); log.push(['closePage', pageId]) },
    async navigate(pageId, { type = 'url', url } = {}) {
      const p = page(pageId)
      if (type === 'url') {
        const sameDoc = fragmentless(p.docUrl) === fragmentless(url)
        p.url = url
        if (!sameDoc) { p.docUrl = url; p.tree = form(url); docs.set(pageId, `doc-${nextDoc++}`) }
      } else if (type === 'reload') {
        p.tree = form(p.url); docs.set(pageId, `doc-${nextDoc++}`)
      }
      log.push(['navigate', pageId, type, url])
      return { url: p.url, title: p.title }
    },
    async documentId(pageId) { page(pageId); return docs.get(pageId) },
    async snapshot(pageId) { const p = page(pageId); return { url: p.url, title: p.title, root: structuredClone(p.tree) } },
    async digest() { return 'fake-digest' },
    async click(pageId, ref, { dblClick } = {}) {
      const n = el(pageId, ref)
      if (n.role === 'checkbox') n.props.checked = !n.props.checked
      page(pageId).focused = ref
      log.push([dblClick ? 'dblclick' : 'click', pageId, ref])
    },
    async hover(pageId, ref) { el(pageId, ref); log.push(['hover', pageId, ref]) },
    async drag(pageId, from, to) { el(pageId, from); el(pageId, to); log.push(['drag', pageId, from, to]) },
    async fill(pageId, ref, value) {
      const n = el(pageId, ref)
      if (n.role === 'checkbox') n.props.checked = value === 'true'
      else n.props.value = value
      page(pageId).focused = ref
      log.push(['fill', pageId, ref, value])
    },
    async upload(pageId, ref, paths) { const n = el(pageId, ref); n.props.value = paths.map((x) => x.split(/[\\/]/).pop()).join(', '); log.push(['upload', pageId, ref, paths]) },
    async typeText(pageId, text, submitKey) {
      const p = page(pageId)
      const n = p.focused && find(p.tree, p.focused)
      // The extension refuses to type into a password field (slice 3); the fake does the same.
      if (n?.props?.password) throw new Error('the focused field is a password field; HaxJobs never types into one')
      if (n) n.props.value = (n.props.value ?? '') + text
      log.push(['typeText', pageId, text, submitKey])
    },
    async pressKey(pageId, key) { page(pageId); log.push(['pressKey', pageId, key]) },
    async waitFor(pageId, texts) {
      const p = page(pageId)
      const all = JSON.stringify(p.tree)
      const found = texts.find((t) => all.includes(t))
      if (!found) throw new Error(`none of ${texts.map((t) => `"${t}"`).join(', ')} appeared`)
      return { found }
    },
    async screenshot(pageId, { format = 'png' } = {}) { page(pageId); return { data: Buffer.from('fake-image').toString('base64'), mimeType: `image/${format}` } },
    async dialog(pageId, { action }) {
      const p = page(pageId)
      if (!p.dialog) throw new Error('no dialog is open')
      const message = p.dialog; p.dialog = null
      log.push(['dialog', pageId, action])
      return { message }
    },
    async evaluate(pageId, { fn }) { page(pageId); log.push(['evaluate', pageId, fn]); return { value: 'Forward Deployed Engineer @ Example' } },
    async consoleMessages(pageId) { return page(pageId).console },
    async consoleMessage(pageId, msgid) {
      const m = page(pageId).console.find((c) => c.msgid === msgid)
      if (!m) throw new Error(`no console message ${msgid}`)
      return m
    },
    async cssStyles(pageId, ref) { el(pageId, ref); return { styles: { display: 'block' } } },
  }
  return b
}
