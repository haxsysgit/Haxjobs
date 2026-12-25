// Plan 042 slice S6 (foundation): generic public job readers that saved watch recipes can call.
//
// Each reader turns one public page or feed into simple job candidates. The module never touches the network
// and never writes a file: the caller passes a fetchText function, which reads a source's location (a web
// address or a saved page path) and returns the text. No job board, track or job family is built in; the
// source config supplies the type, stable id, location and optional reader hints.
//
// Reader types:
//   json-feed       a JSON list, or an object holding jobs, results or items
//   jsonld-page     an HTML page with one or more schema.org JobPosting JSON-LD blocks
//   html-list       an HTML page of links, with optional selector hints for the listing blocks and fields
//   sitemap-jsonld  a sitemap or sitemap index; reads sitemap files and job pages, then JobPosting JSON-LD
//   rss             RSS 2.0 items or Atom entries
//
// Every reader returns the same shape:
//   { ok, source_id, type, candidates, errors, read, stopped }
// where candidates are { title, employer, url, place, note, source_id }, errors are plain
// { source_id, message } entries with no page text, URL query or personal data, and read holds plain counts.
// `stopped` is null or a plain sentence saying which limit or stop rule stopped the read.
//
// fetchText is called as fetchText(source) and must return the page text (or a promise of it). For sitemap
// children and job pages the reader calls fetchText with a copy of the source whose location is the new URL.
import { parse as parseAtsFeed } from './feeds.mjs'
import { urlKey } from './watchinbox.mjs'

export const READER_TYPES = Object.freeze(['json-feed', 'jsonld-page', 'html-list', 'sitemap-jsonld', 'rss', 'ats-board'])
export const SOURCES_TYPE = 'sources'
export const DEFAULT_LIMIT = 50
export const MAX_LIMIT = 500
export const MAX_SITEMAP_FILES = 10

const fail = (message) => { throw new Error(message) }
const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
const cap = (text, max) => {
  const s = clean(text)
  if (s.length <= max) return s
  return `${s.slice(0, Math.max(0, max - 3)).trimEnd()}...`
}
const SOURCE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const XML_NAME = /^[A-Za-z_][A-Za-z0-9_.:-]*$/
const HTML_NAME = /^[A-Za-z][A-Za-z0-9:-]*$/

const HOME_EMPLOYER_ATTRS = ['data-employer', 'data-company', 'data-organisation', 'data-organization']
const PLACE_ATTRS = ['data-place', 'data-location']
const NOTE_ATTRS = ['data-note', 'data-date', 'data-posted']

// ---------------------------------------------------------------------------------------------------------------
// Small shared helpers.

function decodeEntities(text) {
  if (typeof text !== 'string' || !text.includes('&')) return typeof text === 'string' ? text : ''
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/g, (whole, body) => {
    if (body[0] === '#') {
      const code = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10)
      if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return whole
      try { return String.fromCodePoint(code) } catch { return whole }
    }
    return Object.hasOwn(named, body) ? named[body] : whole
  })
}

function stripHtml(text) {
  if (typeof text !== 'string') return ''
  const withoutBlocks = text.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
  const withoutTags = withoutBlocks.replace(/<[^>]*>/g, ' ')
  return clean(decodeEntities(withoutTags))
}

function isHttpAddress(value) {
  if (typeof value !== 'string') return false
  const text = value.trim()
  if (!/^https?:\/\//i.test(text)) return false
  try {
    const u = new URL(text)
    return u.protocol === 'http:' || u.protocol === 'https:'
  } catch { return false }
}

// Resolves a link against a base web address. Returns a full http(s) URL with no username or password, or null.
function parseHttpUrl(value, base) {
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (!text || /\s/.test(text)) return null
  let full = text
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    if (typeof base !== 'string' || !isHttpAddress(base)) return null
    try { full = new URL(text, base).href } catch { return null }
  }
  try {
    const u = new URL(full)
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    if (u.username || u.password) return null
    return u.href
  } catch { return null }
}

// A web address safe to show in an error: origin and path only, no query, fragment or credentials.
function safeUrl(value) {
  if (typeof value !== 'string') return null
  try {
    const u = new URL(value.trim())
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null
    return cap(`${u.origin}${u.pathname}`, 160)
  } catch { return null }
}

export const normaliseUrlKey = urlKey

function sourceBase(source) {
  if (!plain(source) || typeof source.location !== 'string') return null
  const location = source.location.trim()
  return isHttpAddress(location) ? location : null
}

function sourceHints(source) {
  return plain(source) && plain(source.hints) ? source.hints : {}
}

function sourceEmployer(source) {
  const value = sourceHints(source).employer
  return typeof value === 'string' ? clean(value) : ''
}

function plainDate(value) {
  const text = clean(value)
  if (!text) return ''
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) {
    const datePart = text.slice(0, 10)
    const d = new Date(`${datePart}T00:00:00Z`)
    if (!Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === datePart) return datePart
  }
  if (text.length >= 8) {
    const d = new Date(text)
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10)
  }
  return cap(text, 40)
}

function makeNote(date, description) {
  const bits = []
  if (date) bits.push(`Posted ${date}`)
  const text = cap(stripHtml(description), 200)
  if (text) bits.push(text)
  if (!bits.length) return ''
  const joined = bits.join('. ')
  return cap(/[.!?]$/.test(joined) ? joined : `${joined}.`, 240)
}

function orgName(value) {
  if (typeof value === 'string') return clean(value)
  if (Array.isArray(value)) {
    for (const item of value) {
      const name = orgName(item)
      if (name) return name
    }
    return ''
  }
  if (plain(value)) return clean(value.name) || clean(value.legalName)
  return ''
}

function placeText(value) {
  if (typeof value === 'string') return clean(value)
  if (Array.isArray(value)) {
    const parts = value.map(placeText).filter(Boolean)
    return parts.join(', ')
  }
  if (plain(value)) {
    if (value.address !== undefined) {
      const parts = placeAddress(value.address)
      if (parts.length) return parts.join(', ')
    }
    const parts = placeAddress(value)
    if (parts.length) return parts.join(', ')
    for (const key of ['name', 'city', 'location']) {
      const text = clean(value[key])
      if (text) return text
    }
  }
  return ''
}

function placeAddress(value) {
  if (typeof value === 'string') {
    const text = clean(value)
    return text ? [text] : []
  }
  if (!plain(value)) return []
  const parts = []
  for (const key of ['addressLocality', 'addressRegion', 'addressCountry']) {
    const item = value[key]
    if (typeof item === 'string') {
      const text = clean(item)
      if (text) parts.push(text)
    } else if (plain(item) && typeof item.name === 'string') {
      const text = clean(item.name)
      if (text) parts.push(text)
    }
  }
  return parts
}

function uniqueJoin(parts) {
  const out = []
  const seen = new Set()
  for (const part of parts) {
    const text = clean(part)
    if (!text) continue
    const key = text.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(text)
  }
  return out.join(', ')
}

// ---------------------------------------------------------------------------------------------------------------
// HTML and XML reading. Both parsers are small and strict enough to report broken markup in plain words.

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr'])
const OPTIONAL_CLOSE = new Set(['p', 'li', 'dt', 'dd', 'option', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'colgroup'])
const P_CLOSERS = new Set(['address', 'article', 'aside', 'blockquote', 'div', 'dl', 'fieldset', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table', 'ul'])
const HTML_SKIP_TEXT = new Set(['script', 'style', 'template', 'noscript'])

function readHtmlTag(text, start) {
  const n = text.length
  let i = start + 1
  if (i >= n || !/[A-Za-z]/.test(text[i])) return null
  let j = i
  while (j < n && /[A-Za-z0-9:-]/.test(text[j])) j += 1
  const name = text.slice(i, j).toLowerCase()
  if (!HTML_NAME.test(name)) return null
  const attrs = {}
  let selfClosing = false
  while (j < n) {
    while (j < n && /\s/.test(text[j])) j += 1
    if (j >= n) fail('HTML could not be read: a tag was not closed with >')
    if (text[j] === '>') return { name, attrs, selfClosing, end: j + 1 }
    if (text[j] === '/' && text[j + 1] === '>') return { name, attrs, selfClosing: true, end: j + 2 }
    if (text[j] === '/') { j += 1; continue }
    let k = j
    while (k < n && !/[\s=/>]/.test(text[k])) k += 1
    if (k === j) fail('HTML could not be read: a tag has a broken attribute')
    const attrName = text.slice(j, k).toLowerCase()
    j = k
    while (j < n && /\s/.test(text[j])) j += 1
    let value = ''
    if (text[j] === '=') {
      j += 1
      while (j < n && /\s/.test(text[j])) j += 1
      if (text[j] === '"' || text[j] === "'") {
        const quote = text[j]
        j += 1
        const end = text.indexOf(quote, j)
        if (end < 0) fail('HTML could not be read: an attribute value was not closed')
        value = decodeEntities(text.slice(j, end))
        j = end + 1
      } else {
        let v = j
        while (v < n && !/[\s>]/.test(text[v])) v += 1
        if (v === j) fail('HTML could not be read: an attribute has no value')
        value = decodeEntities(text.slice(j, v))
        j = v
      }
    }
    attrs[attrName] = value
  }
  fail('HTML could not be read: a tag was not closed with >')
}

function autoCloseHtml(stack, name) {
  for (;;) {
    const top = stack[stack.length - 1]
    if (!top || top.kind !== 'element') return
    if (top.name === 'li' && name === 'li') { stack.pop(); continue }
    if (top.name === 'p' && P_CLOSERS.has(name)) { stack.pop(); continue }
    if ((top.name === 'dt' || top.name === 'dd') && (name === 'dt' || name === 'dd')) { stack.pop(); continue }
    if (top.name === 'option' && name === 'option') { stack.pop(); continue }
    if ((top.name === 'td' || top.name === 'th') && (name === 'td' || name === 'th' || name === 'tr')) { stack.pop(); continue }
    if (top.name === 'tr' && name === 'tr') { stack.pop(); continue }
    if ((top.name === 'thead' || top.name === 'tbody' || top.name === 'tfoot') && (name === 'thead' || name === 'tbody' || name === 'tfoot')) { stack.pop(); continue }
    return
  }
}

function parseHtml(text) {
  if (typeof text !== 'string') fail('HTML could not be read: the content is not text')
  const root = { kind: 'root', name: '#root', attrs: {}, children: [], parent: null }
  const stack = [root]
  let elementCount = 0
  let i = 0
  const n = text.length
  const addText = (value) => {
    if (!value) return
    stack[stack.length - 1].children.push({ kind: 'text', text: value })
  }
  while (i < n) {
    if (text[i] === '<') {
      if (text.startsWith('<!--', i)) {
        const end = text.indexOf('-->', i + 4)
        if (end < 0) fail('HTML could not be read: a comment was not closed')
        i = end + 3
        continue
      }
      if (text.startsWith('<!', i) || text.startsWith('<?', i)) {
        const end = text.indexOf('>', i + 2)
        if (end < 0) fail('HTML could not be read: a declaration was not closed')
        i = end + 1
        continue
      }
      if (text[i + 1] === '/') {
        const end = text.indexOf('>', i + 2)
        if (end < 0) fail('HTML could not be read: a closing tag was not closed with >')
        const name = text.slice(i + 2, end).trim().toLowerCase()
        if (!HTML_NAME.test(name)) fail('HTML could not be read: a closing tag had no name')
        let idx = -1
        for (let k = stack.length - 1; k > 0; k -= 1) {
          if (stack[k].kind === 'element' && stack[k].name === name) { idx = k; break }
        }
        if (idx < 0) fail('HTML could not be read: a closing tag had no opening tag')
        for (let k = stack.length - 1; k > idx; k -= 1) {
          if (!OPTIONAL_CLOSE.has(stack[k].name)) fail('HTML could not be read: a closing tag arrived before a nested tag was closed')
        }
        stack.length = idx
        i = end + 1
        continue
      }
      const tag = readHtmlTag(text, i)
      if (!tag) { addText('<'); i += 1; continue }
      i = tag.end
      autoCloseHtml(stack, tag.name)
      const el = { kind: 'element', name: tag.name, attrs: tag.attrs, children: [], parent: stack[stack.length - 1] }
      stack[stack.length - 1].children.push(el)
      elementCount += 1
      if (tag.name === 'script' || tag.name === 'style') {
        if (tag.selfClosing) continue
        const close = new RegExp(`</${tag.name}\\s*>`, 'i')
        const match = close.exec(text.slice(i))
        if (!match) fail(`HTML could not be read: a ${tag.name} block was not closed`)
        const raw = text.slice(i, i + match.index)
        if (tag.name === 'script') el.children.push({ kind: 'text', text: raw, raw: true })
        i += match.index + match[0].length
        continue
      }
      if (!tag.selfClosing && !VOID_TAGS.has(tag.name)) stack.push(el)
      continue
    }
    let next = text.indexOf('<', i)
    if (next < 0) next = n
    addText(decodeEntities(text.slice(i, next)))
    i = next
  }
  while (stack.length > 1 && OPTIONAL_CLOSE.has(stack[stack.length - 1].name)) stack.pop()
  if (stack.length > 1) fail('HTML could not be read: a tag was not closed')
  if (elementCount === 0) fail('the content does not look like HTML')
  return root
}

function elementsOf(node, out = []) {
  for (const child of node.children || []) {
    if (child.kind === 'element') {
      out.push(child)
      elementsOf(child, out)
    }
  }
  return out
}

function nodeText(node) {
  if (!node) return ''
  if (node.kind === 'text') return node.text
  if (node.kind === 'element' && HTML_SKIP_TEXT.has(node.name)) return ''
  return (node.children || []).map(nodeText).join(' ')
}

function rawTextOf(el) {
  return (el.children || []).map((child) => (child.kind === 'text' ? child.text : '')).join('')
}

// Simple selector hints: tag, .class, #id, [attr] or [attr=value], with spaces for nesting and commas for
// alternatives. For example "li.job a.job-link" or ".company".
function compileSelector(selector) {
  if (typeof selector !== 'string' || !selector.trim()) fail('a selector hint must be a short piece of text')
  const groups = selector.split(',').map((part) => part.trim()).filter(Boolean)
  if (!groups.length) fail(`the selector "${cap(selector, 60)}" is not supported; use tag names, .class, #id, [attr] and spaces for nesting`)
  return groups.map((group) => group.split(/\s+/).filter(Boolean).map(parseSimpleSelector))
}

function parseSimpleSelector(part) {
  const badSelector = () => fail(`the selector "${cap(part, 60)}" is not supported; use tag names, .class, #id, [attr] and spaces for nesting`)
  let i = 0
  let tag = null
  const classes = []
  const ids = []
  const attrs = []
  const tagMatch = /^[A-Za-z][A-Za-z0-9:-]*/.exec(part)
  if (tagMatch) { tag = tagMatch[0].toLowerCase(); i = tagMatch[0].length }
  while (i < part.length) {
    const ch = part[i]
    if (ch === '.') {
      let j = i + 1
      while (j < part.length && /[A-Za-z0-9_-]/.test(part[j])) j += 1
      if (j === i + 1) badSelector()
      classes.push(part.slice(i + 1, j).toLowerCase())
      i = j
    } else if (ch === '#') {
      let j = i + 1
      while (j < part.length && /[A-Za-z0-9_-]/.test(part[j])) j += 1
      if (j === i + 1) badSelector()
      ids.push(part.slice(i + 1, j))
      i = j
    } else if (ch === '[') {
      const end = part.indexOf(']', i + 1)
      if (end < 0) badSelector()
      const body = part.slice(i + 1, end).trim()
      const match = /^([A-Za-z_:][-A-Za-z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s\]]+)))?$/.exec(body)
      if (!match) badSelector()
      attrs.push({ name: match[1].toLowerCase(), value: match[2] ?? match[3] ?? match[4] ?? null })
      i = end + 1
    } else {
      badSelector()
    }
  }
  if (!tag && !classes.length && !ids.length && !attrs.length) badSelector()
  return { tag, classes, ids, attrs }
}

function matchesSimple(el, simple) {
  if (!el || el.kind !== 'element') return false
  if (simple.tag && el.name !== simple.tag) return false
  if (simple.classes.length) {
    const list = (el.attrs.class || '').split(/\s+/).filter(Boolean).map((c) => c.toLowerCase())
    if (simple.classes.some((name) => !list.includes(name))) return false
  }
  if (simple.ids.length && !simple.ids.every((id) => el.attrs.id === id)) return false
  for (const attr of simple.attrs) {
    if (!Object.hasOwn(el.attrs, attr.name)) return false
    if (attr.value !== null && el.attrs[attr.name] !== attr.value) return false
  }
  return true
}

function matchesChain(el, chain) {
  if (!matchesSimple(el, chain[chain.length - 1])) return false
  let idx = chain.length - 2
  let node = el.parent
  while (idx >= 0 && node && node.kind === 'element') {
    if (matchesSimple(node, chain[idx])) idx -= 1
    node = node.parent
  }
  return idx < 0
}

function queryAllCompiled(scope, compiled, includeSelf = false) {
  const list = []
  const visit = (node) => {
    if (node.kind === 'element' && compiled.some((chain) => matchesChain(node, chain))) list.push(node)
    for (const child of node.children || []) if (child.kind === 'element') visit(child)
  }
  if (includeSelf && scope.kind === 'element' && compiled.some((chain) => matchesChain(scope, chain))) list.push(scope)
  for (const child of scope.children || []) if (child.kind === 'element') visit(child)
  return list
}

function readXmlTag(text, start) {
  const n = text.length
  let j = start + 1
  const nameMatch = /^[A-Za-z_][A-Za-z0-9_.:-]*/.exec(text.slice(j))
  if (!nameMatch) fail('XML could not be read: a tag had no name')
  const name = nameMatch[0]
  j += name.length
  const attrs = {}
  while (j < n) {
    while (j < n && /\s/.test(text[j])) j += 1
    if (j >= n) fail('XML could not be read: a tag was not closed with >')
    if (text[j] === '>') return { name, attrs, selfClosing: false, end: j + 1 }
    if (text[j] === '/' && text[j + 1] === '>') return { name, attrs, selfClosing: true, end: j + 2 }
    let k = j
    while (k < n && !/[\s=/>]/.test(text[k])) k += 1
    if (k === j) fail('XML could not be read: a tag has a broken attribute')
    const attrName = text.slice(j, k).toLowerCase()
    j = k
    while (j < n && /\s/.test(text[j])) j += 1
    if (text[j] !== '=') fail('XML could not be read: an attribute has no value')
    j += 1
    while (j < n && /\s/.test(text[j])) j += 1
    const quote = text[j]
    if (quote !== '"' && quote !== "'") fail('XML could not be read: an attribute value must be in quotes')
    const end = text.indexOf(quote, j + 1)
    if (end < 0) fail('XML could not be read: an attribute value was not closed')
    attrs[attrName] = decodeEntities(text.slice(j + 1, end))
    j = end + 1
  }
  fail('XML could not be read: a tag was not closed with >')
}

function localName(name) {
  const text = String(name ?? '')
  const idx = text.lastIndexOf(':')
  return idx >= 0 ? text.slice(idx + 1) : text
}

function parseXml(text) {
  if (typeof text !== 'string') fail('XML could not be read: the content is not text')
  if (!text.trim()) fail('the content came back empty')
  const root = { kind: 'root', name: '#root', attrs: {}, children: [], parent: null }
  const stack = [root]
  let elementCount = 0
  let i = 0
  const n = text.length
  const addText = (value, raw = false) => {
    if (!value) return
    const parent = stack[stack.length - 1]
    if (parent.kind === 'root') {
      if (!value.trim()) return
      fail('XML could not be read: text appeared outside the root element')
    }
    parent.children.push({ kind: 'text', text: raw ? value : decodeEntities(value) })
  }
  while (i < n) {
    if (text[i] === '<') {
      if (text.startsWith('<!--', i)) {
        const end = text.indexOf('-->', i + 4)
        if (end < 0) fail('XML could not be read: a comment was not closed')
        i = end + 3
        continue
      }
      if (text.startsWith('<![CDATA[', i)) {
        const end = text.indexOf(']]>', i + 9)
        if (end < 0) fail('XML could not be read: a CDATA block was not closed')
        addText(text.slice(i + 9, end), true)
        i = end + 3
        continue
      }
      if (text.startsWith('<?', i)) {
        const end = text.indexOf('?>', i + 2)
        if (end < 0) fail('XML could not be read: a processing instruction was not closed')
        i = end + 2
        continue
      }
      if (text.startsWith('<!', i)) {
        const end = text.indexOf('>', i + 2)
        if (end < 0) fail('XML could not be read: a declaration was not closed')
        i = end + 1
        continue
      }
      if (text[i + 1] === '/') {
        const end = text.indexOf('>', i + 2)
        if (end < 0) fail('XML could not be read: a closing tag was not closed with >')
        const name = text.slice(i + 2, end).trim()
        if (!XML_NAME.test(name)) fail('XML could not be read: a closing tag had no name')
        const top = stack[stack.length - 1]
        if (top.kind !== 'element') fail('XML could not be read: a closing tag had no opening tag')
        if (top.name !== name) fail('XML could not be read: a closing tag did not match its opening tag')
        stack.pop()
        i = end + 1
        continue
      }
      if (elementCount === 1 && stack.length === 1) fail('XML could not be read: there is more than one root element')
      const tag = readXmlTag(text, i)
      const el = { kind: 'element', name: tag.name, local: localName(tag.name), attrs: tag.attrs, children: [], parent: stack[stack.length - 1] }
      stack[stack.length - 1].children.push(el)
      elementCount += 1
      if (!tag.selfClosing) stack.push(el)
      i = tag.end
      continue
    }
    let next = text.indexOf('<', i)
    if (next < 0) next = n
    addText(text.slice(i, next))
    i = next
  }
  if (stack.length > 1) fail('XML could not be read: a tag was not closed')
  if (elementCount === 0) fail('the content is not XML')
  const rootEl = root.children.find((child) => child.kind === 'element')
  if (!rootEl) fail('the content is not XML')
  return rootEl
}

function xmlChildren(el, name) {
  const wanted = name.toLowerCase()
  return (el.children || []).filter((child) => child.kind === 'element' && child.local.toLowerCase() === wanted)
}

function xmlText(node) {
  if (!node) return ''
  if (node.kind === 'text') return node.text
  return (node.children || []).map(xmlText).join(' ')
}

// ---------------------------------------------------------------------------------------------------------------
// Shared options and error helpers.

function reachErrorStop(errors, maxErrors) {
  return maxErrors !== null && errors.length >= maxErrors
}

function errorStopReason(maxErrors) {
  return `reached the stop rule of ${maxErrors} errors`
}

function pickSourceLimit(options = {}) {
  const value = options.limit !== undefined ? options.limit : options.max
  if (value === undefined || value === null) return null
  if (!Number.isInteger(value) || value < 1 || value > MAX_LIMIT) fail(`watch readers: limit must be a whole number from 1 to ${MAX_LIMIT}`)
  return value
}

function parserBounds(options = {}) {
  const limit = pickSourceLimit(options) ?? DEFAULT_LIMIT
  const raw = options.maxErrors
  let maxErrors = null
  if (raw !== undefined && raw !== null) {
    if (!Number.isInteger(raw) || raw < 1 || raw > 1000) fail('watch readers: maxErrors must be a whole number from 1 to 1000')
    maxErrors = raw
  }
  return { limit, maxErrors }
}

function resolveStopRules(value) {
  if (value === undefined || value === null) return { maxTotal: null, maxErrors: null, maxErrorSources: null }
  if (!plain(value)) fail('watch readers: stopRules must be an object')
  const pick = (key, maxAllowed) => {
    const raw = value[key]
    if (raw === undefined || raw === null) return null
    if (!Number.isInteger(raw) || raw < 1 || raw > maxAllowed) fail(`watch readers: stopRules.${key} must be a whole number from 1 to ${maxAllowed}`)
    return raw
  }
  let maxTotal = pick('max_total_candidates', 10000)
  const alias = pick('max_candidates', 10000)
  if (maxTotal === null) maxTotal = alias
  else if (alias !== null) maxTotal = Math.min(maxTotal, alias)
  return {
    maxTotal,
    maxErrors: pick('max_errors', 1000),
    maxErrorSources: pick('max_error_sources', 1000),
  }
}


// ---------------------------------------------------------------------------------------------------------------
// ats-board: an employer board in a known ATS feed format, parsed by the shared feed parsers.

const ATS_SYSTEMS = Object.freeze(['ashby', 'greenhouse', 'lever', 'workable', 'pinpoint', 'recruitee', 'smartrecruiters', 'bamboohr', 'teamtailor', 'workday', 'eploy'])
const TEXT_FEEDS = Object.freeze(['teamtailor', 'eploy'])
const WORKDAY_PAGE = 20
const WORKDAY_PAGES = 10

/** Workday answers a search, 20 jobs at a time. A page that fails ends it, and what was read is kept. */
async function readWorkday(source, fetchText) {
  const jobPostings = []
  const errors = []
  let total = 0
  for (let page = 0; page < WORKDAY_PAGES && (page === 0 || jobPostings.length < total); page += 1) {
    const res = await getText(fetchText, { ...source, post: { type: 'application/json', body: JSON.stringify({ appliedFacets: {}, limit: WORKDAY_PAGE, offset: page * WORKDAY_PAGE, searchText: '' }) } })
    let got = null
    if (res.ok) { try { got = JSON.parse(res.text) } catch { got = null } }
    if (!Array.isArray(got?.jobPostings)) {
      if (page === 0) return { error: res.ok ? 'the workday feed could not be read' : fetchFailureMessage('the source', res.reason) }
      errors.push(`page ${page + 1} of the job list could not be read, so later jobs are missing`)
      break
    }
    if (page === 0) total = Number(got.total) || 0
    if (!got.jobPostings.length) break
    jobPostings.push(...got.jobPostings)
  }
  return { payload: { jobPostings }, errors }
}

async function readAtsBoard(source, { fetchText, limit, maxErrors, hints }) {
  const errors = []
  const candidates = []
  const system = clean(hints.system)
  const board = clean(hints.board)
  const base = { pages: 1, items: 0, duplicates: 0, stopped: null }
  if (!system || !board) return { ...base, candidates, errors: ['the ats-board source needs system and board hints'] }
  if (!ATS_SYSTEMS.includes(system)) return { ...base, candidates, errors: [`the ATS system "${system}" is not a recipe reader yet`] }
  const parser = parseAtsFeed[system]
  if (typeof parser !== 'function') return { ...base, candidates, errors: [`no parser is available for the ATS system "${system}"`] }
  let payload
  if (system === 'workday') {
    const got = await readWorkday(source, fetchText)
    if (got.error) return { ...base, candidates, errors: [got.error] }
    payload = got.payload
    errors.push(...got.errors)
  } else {
    let res = await getText(fetchText, source)
    // Lever keeps some employers at its European address only.
    if (!res.ok && system === 'lever' && String(source.location).includes('//api.lever.co/')) res = await getText(fetchText, { ...source, location: source.location.replace('//api.lever.co/', '//api.eu.lever.co/') })
    if (!res.ok) return { ...base, candidates, errors: [fetchFailureMessage('the source', res.reason)] }
    payload = res.text
    if (!TEXT_FEEDS.includes(system)) { try { payload = JSON.parse(res.text) } catch { return { ...base, candidates, errors: [`the ${system} feed did not return JSON`] } } }
  }
  let jobs = null
  try {
    jobs = parser(payload, board, Date.now())
  } catch { jobs = null }
  if (!Array.isArray(jobs)) return { ...base, candidates, errors: [`the ${system} feed could not be read`] }
  const seen = new Set()
  // An Eploy list shows its newest dozen; the rest needs a browser's session, which these plain reads do not keep.
  let stopped = system === 'eploy' ? 'only the newest jobs on this list can be read' : null
  for (let i = 0; i < jobs.length; i += 1) {
    if (candidates.length >= limit) { stopped = `reached the limit of ${limit} candidates`; break }
    if (maxErrors !== null && errors.length >= maxErrors) { stopped = `reached ${maxErrors} errors`; break }
    const job = jobs[i]
    const title = clean(job?.title)
    if (!title) { errors.push(`job ${i + 1} has no title`); continue }
    const url = parseHttpUrl(job?.url, sourceBase(source))
    if (!url) { errors.push(`job ${i + 1} has no usable web address`); continue }
    const key = urlKey(url)
    if (seen.has(key)) { base.duplicates += 1; continue }
    seen.add(key)
    const place = clean(job?.location)
    const date = Number.isFinite(job?.published) ? new Date(job.published).toISOString().slice(0, 10) : ''
    candidates.push({ title, employer: clean(hints.employer) || board, url, place, note: date ? `posted ${date}` : '', source_id: source.id })
  }
  return { candidates, errors, items: jobs.length, duplicates: base.duplicates, stopped, pages: 1 }
}

// ---------------------------------------------------------------------------------------------------------------
// json-feed

function fieldText(raw, keys) {
  for (const key of keys) {
    const value = raw[key]
    if (typeof value === 'string') {
      const text = clean(value)
      if (text) return text
    }
  }
  return ''
}

function feedEmployer(raw) {
  for (const key of ['employer', 'company', 'organisation', 'organization', 'hiring_organisation', 'hiring_organization', 'hiringOrganization']) {
    const name = orgName(raw[key])
    if (name) return name
  }
  return ''
}

function feedPlace(raw) {
  for (const key of ['location', 'locations', 'place', 'places', 'city']) {
    const text = placeText(raw[key])
    if (text) return text
  }
  return ''
}

function mapFeedItem(raw, n, source, errors) {
  const title = fieldText(raw, ['title', 'role', 'job_title', 'jobTitle', 'position', 'name'])
  if (!title) { errors.push(`item ${n} has no title`); return null }
  const employer = feedEmployer(raw) || sourceEmployer(source)
  if (!employer) { errors.push(`item ${n} has no employer`); return null }
  const rawUrl = fieldText(raw, ['url', 'link', 'href', 'apply_url', 'applyUrl'])
  const url = parseHttpUrl(rawUrl, sourceBase(source))
  if (!url) { errors.push(`item ${n} has no usable web address`); return null }
  const place = feedPlace(raw)
  const date = plainDate(fieldText(raw, ['posted', 'posted_at', 'posted_date', 'date_posted', 'datePosted', 'date', 'published', 'published_at']))
  const description = fieldText(raw, ['description', 'summary', 'snippet', 'text'])
  return { title, employer, url, place, note: makeNote(date, description), source_id: source.id }
}

/** Pure parser for json-feed content. Returns { candidates, errors, items, duplicates, stopped }. */
export function parseJsonFeed(content, source, options = {}) {
  const { limit, maxErrors } = parserBounds(options)
  const errors = []
  const candidates = []
  const seen = new Set()
  let items = 0
  let duplicates = 0
  let stopped = null
  let parsed
  if (typeof content === 'string') {
    const text = content.trim()
    if (!text) return { candidates, errors: ['the content came back empty'], items, duplicates, stopped }
    try { parsed = JSON.parse(text) } catch { return { candidates, errors: ['the content could not be read as JSON'], items, duplicates, stopped } }
  } else if (Array.isArray(content) || plain(content)) {
    parsed = content
  } else {
    return { candidates, errors: ['the content could not be read as JSON'], items, duplicates, stopped }
  }
  if (!Array.isArray(parsed) && !plain(parsed)) {
    return { candidates, errors: ['the JSON feed has no jobs, results or items list'], items, duplicates, stopped }
  }
  let list
  if (Array.isArray(parsed)) {
    list = parsed
  } else {
    const key = ['jobs', 'results', 'items'].find((name) => Array.isArray(parsed[name]))
    if (key) {
      list = parsed[key]
    } else {
      const present = ['jobs', 'results', 'items'].find((name) => parsed[name] !== undefined)
      if (present) return { candidates, errors: [`the "${present}" field is not a list`], items, duplicates, stopped }
      return { candidates, errors: ['the JSON feed has no jobs, results or items list'], items, duplicates, stopped }
    }
  }
  for (let i = 0; i < list.length; i += 1) {
    items += 1
    const raw = list[i]
    if (!plain(raw)) {
      errors.push(`item ${i + 1} is not an object`)
      if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
      continue
    }
    const candidate = mapFeedItem(raw, i + 1, source, errors)
    if (!candidate) {
      if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
      continue
    }
    const key = urlKey(candidate.url)
    if (seen.has(key)) { duplicates += 1; continue }
    seen.add(key)
    candidates.push(candidate)
    if (candidates.length >= limit) { stopped = `reached the source limit of ${limit} candidates`; break }
  }
  return { candidates, errors, items, duplicates, stopped }
}

// ---------------------------------------------------------------------------------------------------------------
// jsonld-page

function typeIsJobPosting(value) {
  if (typeof value !== 'string') return false
  const tail = value.trim().split(/[/#]/).pop().split(':').pop()
  return tail.toLowerCase() === 'jobposting'
}

function isJobPosting(value) {
  if (!plain(value)) return false
  const t = value['@type']
  return Array.isArray(t) ? t.some(typeIsJobPosting) : typeIsJobPosting(t)
}

function collectJobPostings(value, out, seen, depth) {
  if (depth > 12 || value === null || typeof value !== 'object') return
  if (Array.isArray(value)) {
    for (const item of value) collectJobPostings(item, out, seen, depth + 1)
    return
  }
  if (!plain(value)) return
  if (isJobPosting(value)) {
    if (!seen.has(value)) { seen.add(value); out.push(value) }
    return
  }
  for (const key of Object.keys(value)) collectJobPostings(value[key], out, seen, depth + 1)
}

function extractJsonLdPostings(html) {
  let root
  try { root = parseHtml(html) } catch (err) { return { postings: [], errors: [err.message] } }
  const blocks = elementsOf(root).filter((el) => {
    if (el.name !== 'script') return false
    const type = (el.attrs.type || '').split(';')[0].trim().toLowerCase()
    return type === 'application/ld+json'
  })
  if (!blocks.length) return { postings: [], errors: ['no JSON-LD was found on the page'] }
  const postings = []
  const errors = []
  for (let b = 0; b < blocks.length; b += 1) {
    const raw = rawTextOf(blocks[b]).trim()
    if (!raw) { errors.push(`JSON-LD block ${b + 1} is empty`); continue }
    let value
    try { value = JSON.parse(raw) } catch { errors.push(`JSON-LD block ${b + 1} could not be read as JSON`); continue }
    const found = []
    collectJobPostings(value, found, new Set(), 0)
    postings.push(...found)
  }
  if (!postings.length && !errors.length) errors.push('no JobPosting was found in the JSON-LD')
  return { postings, errors }
}

function postingPlace(posting) {
  const parts = []
  for (const key of ['jobLocation', 'location', 'place']) {
    if (posting[key] !== undefined) parts.push(placeText(posting[key]))
  }
  if (typeof posting.jobLocationType === 'string' && /telecommute/i.test(posting.jobLocationType)) parts.push('Remote')
  return uniqueJoin(parts)
}

function textValue(value) {
  if (typeof value === 'string') return clean(value)
  if (Array.isArray(value)) {
    for (const item of value) {
      const text = textValue(item)
      if (text) return text
    }
  }
  return ''
}

function mapJobPosting(posting, n, source, pageUrl, errors, context = '') {
  const addError = (detail) => errors.push(context ? `${context}: item ${n} ${detail}` : `item ${n} ${detail}`)
  const title = textValue(posting.title) || textValue(posting.name)
  if (!title) { addError('has no title'); return null }
  const employer = orgName(posting.hiringOrganization) || orgName(posting.employer) || orgName(posting.company) || sourceEmployer(source)
  if (!employer) { addError('has no employer'); return null }
  const base = pageUrl || sourceBase(source)
  let url = parseHttpUrl(textValue(posting.url), base)
  if (!url && base && isHttpAddress(base)) url = parseHttpUrl(base, null)
  if (!url) { addError('has no usable web address'); return null }
  const place = postingPlace(posting)
  const date = plainDate(textValue(posting.datePosted) || textValue(posting.datePublished) || textValue(posting.date))
  const description = textValue(posting.description) || textValue(posting.summary)
  return { title, employer, url, place, note: makeNote(date, description), source_id: source.id }
}

/** Pure parser for an HTML page holding schema.org JobPosting JSON-LD. */
export function parseJsonLdPage(html, source, options = {}) {
  const { limit, maxErrors } = parserBounds(options)
  const errors = []
  const candidates = []
  const seen = new Set()
  let items = 0
  let duplicates = 0
  let stopped = null
  const pageUrl = sourceBase(source)
  const extracted = extractJsonLdPostings(html)
  for (const message of extracted.errors) {
    errors.push(message)
    if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
  }
  if (!stopped) {
    for (const posting of extracted.postings) {
      items += 1
      const candidate = mapJobPosting(posting, items, source, pageUrl, errors)
      if (!candidate) {
        if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
        continue
      }
      const key = urlKey(candidate.url)
      if (seen.has(key)) { duplicates += 1; continue }
      seen.add(key)
      candidates.push(candidate)
      if (candidates.length >= limit) { stopped = `reached the source limit of ${limit} candidates`; break }
    }
  }
  return { candidates, errors, items, duplicates, stopped }
}

// ---------------------------------------------------------------------------------------------------------------
// html-list

function firstMatchText(scope, compiled) {
  const el = queryAllCompiled(scope, compiled, true)[0]
  return el ? clean(nodeText(el)) : ''
}

function firstMatchTextIn(scopes, compiled) {
  for (const scope of scopes) {
    const text = firstMatchText(scope, compiled)
    if (text) return text
  }
  return ''
}

function dataAttrFrom(scopes, keys) {
  for (const scope of scopes) {
    for (const key of keys) {
      const text = clean(scope.attrs[key])
      if (text) return text
    }
  }
  return ''
}

// A simple list where a link sits beside its company text, such as "<li><a>Role</a> at Acme</li>".
// It is used only when the parent holds this one matching link, so text from other links is never mixed in.
function simpleCompanyText(linkEl, compiledLink) {
  const parent = linkEl.parent
  if (!parent || parent.kind !== 'element') return ''
  if (['body', 'html', 'main', 'ul', 'ol', 'table', 'tbody', 'thead', 'tfoot'].includes(parent.name)) return ''
  const links = queryAllCompiled(parent, compiledLink, true)
  if (links.length !== 1 || links[0] !== linkEl) return ''
  const parentText = clean(nodeText(parent))
  const linkText = clean(nodeText(linkEl))
  if (!parentText || !linkText) return ''
  const at = parentText.indexOf(linkText)
  if (at < 0) return ''
  let rest = clean(`${parentText.slice(0, at)} ${parentText.slice(at + linkText.length)}`)
  rest = rest.replace(/^(?:at|by|with|for|from)\s+/i, '')
  rest = rest.replace(/^[\s|,;:.-]+/, '')
  if (!rest) return ''
  const first = clean(rest.split(/\s*[|]\s*|\s+at\s+|,\s+|\s+-\s+/)[0])
  if (!first || first === linkText) return ''
  return cap(first, 120)
}

function buildItemCandidate(itemEl, linkEl, n, source, pageUrl, compiled, fallbackEmployer, errors) {
  const url = parseHttpUrl(linkEl.attrs.href, pageUrl)
  if (!url) { errors.push(`item ${n} has no usable web address`); return null }
  const title = clean(compiled.title ? firstMatchText(itemEl, compiled.title) : (clean(nodeText(linkEl)) || linkEl.attrs.title || linkEl.attrs['aria-label']))
  if (!title) { errors.push(`item ${n} has no title`); return null }
  const employer = clean(compiled.company ? firstMatchText(itemEl, compiled.company) : dataAttrFrom([itemEl, linkEl], HOME_EMPLOYER_ATTRS)) || fallbackEmployer
  if (!employer) { errors.push(`item ${n} has no employer`); return null }
  const place = clean(compiled.place ? firstMatchText(itemEl, compiled.place) : dataAttrFrom([itemEl, linkEl], PLACE_ATTRS))
  const note = clean(compiled.note ? firstMatchText(itemEl, compiled.note) : dataAttrFrom([itemEl, linkEl], NOTE_ATTRS))
  return { title, employer, url, place, note, source_id: source.id }
}

function buildLinkCandidate(linkEl, n, source, pageUrl, compiled, fallbackEmployer, errors) {
  const parent = linkEl.parent && linkEl.parent.kind === 'element' ? linkEl.parent : null
  const scopes = [linkEl, parent].filter(Boolean)
  const url = parseHttpUrl(linkEl.attrs.href, pageUrl)
  if (!url) { errors.push(`item ${n} has no usable web address`); return null }
  const title = clean(compiled.title ? firstMatchTextIn(scopes, compiled.title) : (clean(nodeText(linkEl)) || linkEl.attrs.title || linkEl.attrs['aria-label']))
  if (!title) { errors.push(`item ${n} has no title`); return null }
  let employer = clean(compiled.company ? firstMatchTextIn(scopes, compiled.company) : dataAttrFrom(scopes, HOME_EMPLOYER_ATTRS))
  if (!employer) employer = fallbackEmployer
  if (!employer && !compiled.company) employer = simpleCompanyText(linkEl, compiled.link)
  if (!employer) { errors.push(`item ${n} has no employer`); return null }
  const place = clean(compiled.place ? firstMatchTextIn(scopes, compiled.place) : dataAttrFrom(scopes, PLACE_ATTRS))
  const note = clean(compiled.note ? firstMatchTextIn(scopes, compiled.note) : dataAttrFrom(scopes, NOTE_ATTRS))
  return { title, employer, url, place, note, source_id: source.id }
}

/**
 * Pure parser for an HTML list of links. Source hints may hold item_selector, link_selector, title_selector,
 * company_selector, place_selector, note_selector and an employer fallback.
 */
export function parseHtmlList(html, source, options = {}) {
  const { limit, maxErrors } = parserBounds(options)
  const errors = []
  const candidates = []
  const seen = new Set()
  let items = 0
  let duplicates = 0
  let stopped = null
  const hints = sourceHints(source)
  let root
  try { root = parseHtml(html) } catch (err) { return { candidates, errors: [err.message], items, duplicates, stopped } }
  let compiled
  try {
    compiled = {
      item: hints.item_selector !== undefined ? compileSelector(hints.item_selector) : null,
      link: compileSelector(hints.link_selector !== undefined ? hints.link_selector : 'a[href]'),
      title: hints.title_selector !== undefined ? compileSelector(hints.title_selector) : null,
      company: hints.company_selector !== undefined ? compileSelector(hints.company_selector) : null,
      place: hints.place_selector !== undefined ? compileSelector(hints.place_selector) : null,
      note: hints.note_selector !== undefined ? compileSelector(hints.note_selector) : null,
    }
  } catch (err) {
    return { candidates, errors: [err.message], items, duplicates, stopped }
  }
  const pageUrl = sourceBase(source)
  const fallbackEmployer = sourceEmployer(source)
  const take = (candidate) => {
    const key = urlKey(candidate.url)
    if (seen.has(key)) { duplicates += 1; return }
    seen.add(key)
    candidates.push(candidate)
    if (candidates.length >= limit) stopped = `reached the source limit of ${limit} candidates`
  }
  if (compiled.item) {
    const blocks = queryAllCompiled(root, compiled.item)
    if (!blocks.length) return { candidates, errors: ['no items matched the item selector'], items, duplicates, stopped }
    for (let b = 0; b < blocks.length; b += 1) {
      items += 1
      const itemEl = blocks[b]
      const linkEl = queryAllCompiled(itemEl, compiled.link, true)[0]
      if (!linkEl) {
        errors.push(`item ${b + 1} has no link`)
        if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
        continue
      }
      const candidate = buildItemCandidate(itemEl, linkEl, b + 1, source, pageUrl, compiled, fallbackEmployer, errors)
      if (!candidate) {
        if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
        continue
      }
      take(candidate)
      if (stopped) break
    }
  } else {
    const links = queryAllCompiled(root, compiled.link)
    if (!links.length) return { candidates, errors: ['no links were found in the HTML'], items, duplicates, stopped }
    for (let l = 0; l < links.length; l += 1) {
      items += 1
      const candidate = buildLinkCandidate(links[l], l + 1, source, pageUrl, compiled, fallbackEmployer, errors)
      if (!candidate) {
        if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
        continue
      }
      take(candidate)
      if (stopped) break
    }
  }
  return { candidates, errors, items, duplicates, stopped }
}

// ---------------------------------------------------------------------------------------------------------------
// rss (RSS 2.0 and Atom)

function elText(el) {
  return clean(xmlText(el))
}

function firstChildText(el, names) {
  for (const name of names) {
    const child = xmlChildren(el, name)[0]
    if (child) {
      const text = elText(child)
      if (text) return text
    }
  }
  return ''
}

function rssEmployer(el) {
  for (const name of ['company', 'employer', 'hiringorganization', 'hiring_organization', 'author', 'creator', 'source']) {
    for (const child of xmlChildren(el, name)) {
      let text = ''
      if (name === 'author') {
        const nameEl = xmlChildren(child, 'name')[0]
        text = elText(nameEl || child)
      } else {
        text = elText(child)
      }
      if (text) return text
    }
  }
  return ''
}

function mapRssEntry(el, n, kind, source, base, fallbackEmployer, errors) {
  const title = clean(stripHtml(firstChildText(el, ['title'])))
  if (!title) { errors.push(`item ${n} has no title`); return null }
  let rawLink = ''
  if (kind === 'atom') {
    const links = xmlChildren(el, 'link')
    const chosen = links.find((link) => {
      const rel = (link.attrs.rel || '').toLowerCase()
      return link.attrs.href && (!rel || rel === 'alternate')
    }) || links.find((link) => link.attrs.href)
    rawLink = chosen ? chosen.attrs.href : ''
  } else {
    for (const link of xmlChildren(el, 'link')) {
      const text = elText(link) || clean(link.attrs.href)
      if (text) { rawLink = text; break }
    }
  }
  const url = parseHttpUrl(rawLink, base)
  if (!url) { errors.push(`item ${n} has no usable web address`); return null }
  const employer = rssEmployer(el) || fallbackEmployer
  if (!employer) { errors.push(`item ${n} has no employer`); return null }
  const place = firstChildText(el, ['location', 'place', 'joblocation', 'city'])
  const date = plainDate(firstChildText(el, ['pubdate', 'published', 'updated', 'date']))
  const description = firstChildText(el, ['description', 'summary', 'content', 'encoded'])
  return { title, employer, url, place, note: makeNote(date, description), source_id: source.id }
}

/** Pure parser for RSS 2.0 or Atom content. */
export function parseRss(content, source, options = {}) {
  const { limit, maxErrors } = parserBounds(options)
  const errors = []
  const candidates = []
  const seen = new Set()
  let items = 0
  let duplicates = 0
  let stopped = null
  let rootEl
  try { rootEl = parseXml(content) } catch (err) { return { candidates, errors: [err.message], items, duplicates, stopped } }
  const rootName = rootEl.local.toLowerCase()
  let entries
  let kind
  if (rootName === 'rss') {
    const channel = xmlChildren(rootEl, 'channel')[0]
    if (!channel) return { candidates, errors: ['the RSS feed has no channel'], items, duplicates, stopped }
    entries = xmlChildren(channel, 'item')
    kind = 'rss'
  } else if (rootName === 'feed') {
    entries = xmlChildren(rootEl, 'entry')
    kind = 'atom'
  } else {
    return { candidates, errors: ['the XML is not RSS or Atom'], items, duplicates, stopped }
  }
  const base = sourceBase(source)
  const fallbackEmployer = sourceEmployer(source)
  for (let i = 0; i < entries.length; i += 1) {
    items += 1
    const candidate = mapRssEntry(entries[i], i + 1, kind, source, base, fallbackEmployer, errors)
    if (!candidate) {
      if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
      continue
    }
    const key = urlKey(candidate.url)
    if (seen.has(key)) { duplicates += 1; continue }
    seen.add(key)
    candidates.push(candidate)
    if (candidates.length >= limit) { stopped = `reached the source limit of ${limit} candidates`; break }
  }
  return { candidates, errors, items, duplicates, stopped }
}

// ---------------------------------------------------------------------------------------------------------------
// sitemap-jsonld

/** Pure parser for sitemap or sitemap index XML. Returns { kind, locations, errors }. */
export function parseSitemapXml(content, source) {
  let rootEl
  try { rootEl = parseXml(content) } catch (err) { return { kind: null, locations: [], errors: [err.message] } }
  const rootName = rootEl.local.toLowerCase()
  if (rootName !== 'sitemapindex' && rootName !== 'urlset') {
    return { kind: null, locations: [], errors: ['the XML is not a sitemap'] }
  }
  const kind = rootName === 'sitemapindex' ? 'index' : 'urlset'
  const entryName = kind === 'index' ? 'sitemap' : 'url'
  const entries = xmlChildren(rootEl, entryName)
  const base = sourceBase(source)
  const locations = []
  const errors = []
  for (let i = 0; i < entries.length; i += 1) {
    const locEl = xmlChildren(entries[i], 'loc')[0]
    const locText = locEl ? elText(locEl) : ''
    if (!locText) { errors.push(`sitemap entry ${i + 1} has no loc address`); continue }
    const url = parseHttpUrl(locText, base)
    if (!url) { errors.push(`sitemap entry ${i + 1} has no usable web address`); continue }
    locations.push(url)
  }
  if (!entries.length) errors.push('the sitemap listed no pages')
  return { kind, locations, errors }
}

async function getText(fetchText, request) {
  let value
  try { value = await fetchText(request) } catch { return { ok: false, reason: 'fetch' } }
  if (value === null || value === undefined) return { ok: false, reason: 'empty' }
  if (typeof value !== 'string') return { ok: false, reason: 'type' }
  if (!value.trim()) return { ok: false, reason: 'empty' }
  return { ok: true, text: value }
}

function fetchFailureMessage(subject, reason) {
  if (reason === 'fetch') return `could not fetch ${subject}`
  if (reason === 'empty') return `${subject} came back empty`
  return `${subject} did not return text`
}

function sitemapLabel(url) {
  const shown = safeUrl(url)
  return shown ? `sitemap ${shown}` : 'the sitemap'
}

function jobPageLabel(url) {
  const shown = safeUrl(url)
  return shown ? `job page ${shown}` : 'a job page'
}

async function readSitemapJsonLd(source, { fetchText, limit, maxErrors, hints }) {
  const errors = []
  const candidates = []
  const seen = new Set()
  let items = 0
  let duplicates = 0
  let stopped = null
  let pages = 0
  const maxSitemaps = Number.isInteger(hints.max_sitemaps) ? hints.max_sitemaps : Math.min(limit, MAX_SITEMAP_FILES)
  const maxPages = Number.isInteger(hints.max_pages) ? hints.max_pages : limit
  const mainLabel = sitemapLabel(source.location)
  pages += 1
  const mainRes = await getText(fetchText, source)
  if (!mainRes.ok) return { pages, items, duplicates, candidates, errors: [fetchFailureMessage(mainLabel, mainRes.reason)], stopped }
  const mainParsed = parseSitemapXml(mainRes.text, source)
  if (!mainParsed.kind) return { pages, items, duplicates, candidates, errors: mainParsed.errors.map((m) => `${mainLabel}: ${m}`), stopped }

  const pending = [{ url: source.location, parsed: mainParsed }]
  const visitedSitemaps = new Set([urlKey(source.location)])
  const jobUrls = []
  const jobSeen = new Set()
  let sitemapsRead = 0
  while (pending.length && sitemapsRead < maxSitemaps) {
    if (reachErrorStop(errors, maxErrors)) { stopped = errorStopReason(maxErrors); break }
    const entry = pending.shift()
    const label = sitemapLabel(entry.url)
    let parsed = entry.parsed
    if (!parsed) {
      pages += 1
      const res = await getText(fetchText, { ...source, location: entry.url })
      sitemapsRead += 1
      if (!res.ok) { errors.push(fetchFailureMessage(label, res.reason)); continue }
      parsed = parseSitemapXml(res.text, { ...source, location: entry.url })
      if (!parsed.kind) {
        for (const message of parsed.errors) errors.push(`${label}: ${message}`)
        continue
      }
      for (const message of parsed.errors) errors.push(`${label}: ${message}`)
    } else {
      sitemapsRead += 1
      for (const message of parsed.errors) errors.push(`${label}: ${message}`)
    }
    if (parsed.kind === 'index') {
      for (const childUrl of parsed.locations) {
        const key = urlKey(childUrl)
        if (visitedSitemaps.has(key)) continue
        visitedSitemaps.add(key)
        pending.push({ url: childUrl })
      }
    } else {
      for (const loc of parsed.locations) {
        const key = urlKey(loc)
        if (jobSeen.has(key)) continue
        jobSeen.add(key)
        jobUrls.push(loc)
      }
    }
  }
  if (pending.length && !stopped) stopped = `reached the limit of ${maxSitemaps} sitemap files`
  if (!jobUrls.length && !errors.length && !pending.length) errors.push('the sitemap listed no pages')

  let pagesFetched = 0
  for (const jobUrl of jobUrls) {
    if (reachErrorStop(errors, maxErrors)) { if (!stopped) stopped = errorStopReason(maxErrors); break }
    if (candidates.length >= limit) { if (!stopped) stopped = `reached the source limit of ${limit} candidates`; break }
    if (pagesFetched >= maxPages) { if (!stopped) stopped = `reached the limit of ${maxPages} job pages`; break }
    pagesFetched += 1
    pages += 1
    const label = jobPageLabel(jobUrl)
    const res = await getText(fetchText, { ...source, location: jobUrl })
    if (!res.ok) { errors.push(fetchFailureMessage(label, res.reason)); continue }
    const extracted = extractJsonLdPostings(res.text)
    for (const message of extracted.errors) errors.push(`${label}: ${message}`)
    if (reachErrorStop(errors, maxErrors)) { if (!stopped) stopped = errorStopReason(maxErrors); break }
    for (const posting of extracted.postings) {
      items += 1
      const candidate = mapJobPosting(posting, items, source, jobUrl, errors, label)
      if (!candidate) {
        if (reachErrorStop(errors, maxErrors)) { if (!stopped) stopped = errorStopReason(maxErrors); break }
        continue
      }
      const key = urlKey(candidate.url)
      if (seen.has(key)) { duplicates += 1; continue }
      seen.add(key)
      candidates.push(candidate)
      if (candidates.length >= limit) { if (!stopped) stopped = `reached the source limit of ${limit} candidates`; break }
    }
    if (reachErrorStop(errors, maxErrors)) break
    if (candidates.length >= limit) break
  }
  return { pages, items, duplicates, candidates, errors, stopped }
}

// ---------------------------------------------------------------------------------------------------------------
// Source config checks and exported readers.

function validateHints(type, hints) {
  const allowed = type === 'html-list'
    ? ['employer', 'item_selector', 'link_selector', 'title_selector', 'company_selector', 'place_selector', 'note_selector']
    : type === 'sitemap-jsonld'
      ? ['employer', 'max_pages', 'max_sitemaps']
      : type === 'ats-board'
        ? ['employer', 'system', 'board']
        : ['employer']
  for (const key of Object.keys(hints)) {
    if (!allowed.includes(key)) return `the source hint "${key}" is not used by the reader type "${type}"`
  }
  if (hints.employer !== undefined) {
    if (typeof hints.employer !== 'string' || !clean(hints.employer) || hints.employer.length > 200) return 'the source hint "employer" must be a short piece of text'
  }
  if (type === 'html-list') {
    for (const key of ['item_selector', 'link_selector', 'title_selector', 'company_selector', 'place_selector', 'note_selector']) {
      if (hints[key] === undefined) continue
      if (typeof hints[key] !== 'string' || !hints[key].trim()) return `the source hint "${key}" must be a selector`
      try { compileSelector(hints[key]) } catch (err) { return `source hint "${key}": ${err.message}` }
    }
  }
  if (type === 'ats-board') {
    for (const key of ['system', 'board']) {
      if (hints[key] === undefined) continue
      if (typeof hints[key] !== 'string' || !clean(hints[key]) || hints[key].length > 120) return `the source hint "${key}" must be a short piece of text`
    }
  }
  if (type === 'sitemap-jsonld') {
    for (const key of ['max_pages', 'max_sitemaps']) {
      if (hints[key] === undefined) continue
      if (!Number.isInteger(hints[key]) || hints[key] < 1 || hints[key] > 200) return `the source hint "${key}" must be a whole number from 1 to 200`
    }
  }
  return null
}

function checkLocation(value) {
  if (typeof value !== 'string') return 'the source location must be text'
  const text = value.trim()
  if (!text) return 'the source location must not be empty'
  if (text.length > 2000) return 'the source location is too long'
  if (/[\r\n\t]/.test(text)) return 'the source location must be on one line'
  if (/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    if (!/^https?:\/\//i.test(text)) return 'the source location must be a web address starting http:// or https://, or a saved page path'
    try {
      const u = new URL(text)
      if (u.username || u.password) return 'the source location must not hold a username or password'
    } catch {
      return 'the source location must be a web address starting http:// or https://, or a saved page path'
    }
  }
  return null
}

function badSourceResult(message, sourceId, type) {
  return {
    ok: false,
    source_id: sourceId,
    type,
    candidates: [],
    errors: [{ source_id: sourceId, message }],
    read: { sources: 1, sources_ok: 0, pages: 0, items: 0, candidates: 0, duplicates: 0 },
    stopped: null,
  }
}

function wrapSourceResult(source, out) {
  const errors = (out.errors || []).map((message) => ({ source_id: source.id, message }))
  const candidates = out.candidates || []
  return {
    ok: errors.length === 0,
    source_id: source.id,
    type: source.type,
    candidates,
    errors,
    read: {
      sources: 1,
      sources_ok: errors.length === 0 ? 1 : 0,
      pages: out.pages ?? 1,
      items: out.items ?? 0,
      candidates: candidates.length,
      duplicates: out.duplicates ?? 0,
    },
    stopped: out.stopped ?? null,
  }
}

/**
 * Reads one source through its reader. `fetchText(source)` supplies the page text (sync or a promise).
 * Options: limit (or max) caps candidates from this source, stopRules may cap candidates or errors.
 */
export async function readSource(source, options = {}) {
  const fetchText = options.fetchText
  if (typeof fetchText !== 'function') fail('watch readers: give a fetchText function that returns the page text for a source')
  const givenLimit = pickSourceLimit(options)
  const stop = resolveStopRules(options.stopRules)
  const baseLimit = givenLimit ?? DEFAULT_LIMIT
  const effectiveLimit = stop.maxTotal !== null ? Math.min(baseLimit, stop.maxTotal) : baseLimit
  if (!plain(source)) return badSourceResult('a source must be an object', null, null)
  const type = typeof source.type === 'string' ? source.type : null
  const sourceId = typeof source.id === 'string' && source.id ? source.id : null
  if (!sourceId || !SOURCE_ID.test(sourceId) || sourceId.length > 64) return badSourceResult('the source needs an id made of lower-case letters, numbers and single hyphens', sourceId, type)
  if (!type || !READER_TYPES.includes(type)) return badSourceResult(`the reader type ${type ? `"${type}"` : ''} is not one of ${READER_TYPES.join(', ')}`, sourceId, type)
  const locationError = checkLocation(source.location)
  if (locationError) return badSourceResult(locationError, sourceId, type)
  const hints = source.hints === undefined ? {} : source.hints
  if (!plain(hints)) return badSourceResult('the source hints must be an object', sourceId, type)
  const hintError = validateHints(type, hints)
  if (hintError) return badSourceResult(hintError, sourceId, type)

  let out
  if (type === 'sitemap-jsonld') {
    out = await readSitemapJsonLd(source, { fetchText, limit: effectiveLimit, maxErrors: stop.maxErrors, hints })
  } else if (type === 'ats-board') {
    out = await readAtsBoard(source, { fetchText, limit: effectiveLimit, maxErrors: stop.maxErrors, hints })
  } else {
    const pages = 1
    const res = await getText(fetchText, source)
    if (!res.ok) return wrapSourceResult(source, { candidates: [], errors: [fetchFailureMessage('the source', res.reason)], items: 0, duplicates: 0, stopped: null, pages })
    try {
      const parseOptions = { limit: effectiveLimit, maxErrors: stop.maxErrors }
      if (type === 'json-feed') out = parseJsonFeed(res.text, source, parseOptions)
      else if (type === 'jsonld-page') out = parseJsonLdPage(res.text, source, parseOptions)
      else if (type === 'html-list') out = parseHtmlList(res.text, source, parseOptions)
      else out = parseRss(res.text, source, parseOptions)
    } catch {
      out = { candidates: [], errors: ['the reader failed to read the content'], items: 0, duplicates: 0, stopped: null }
    }
    out.pages = pages
  }
  return wrapSourceResult(source, out)
}

/**
 * Reads sources in order, collects candidates and dedupes by normalised URL across sources.
 * Options: fetchText, limit (or max) for each source, stopRules (max_total_candidates or max_candidates,
 * max_errors, max_error_sources). Returns the same shape as readSource, with type "sources" and source_id null.
 */
export async function readSources(sources, options = {}) {
  const fetchText = options.fetchText
  if (typeof fetchText !== 'function') fail('watch readers: give a fetchText function that returns the page text for a source')
  if (!Array.isArray(sources)) fail('watch readers: sources must be a list')
  const givenLimit = pickSourceLimit(options)
  const stop = resolveStopRules(options.stopRules)
  const baseLimit = givenLimit ?? (stop.maxTotal !== null ? Math.min(stop.maxTotal, MAX_LIMIT) : DEFAULT_LIMIT)
  const candidates = []
  const errors = []
  const seen = new Set()
  let pages = 0
  let items = 0
  let duplicates = 0
  let sourcesRun = 0
  let sourcesOk = 0
  let errorSources = 0
  let stopped = null
  const nothing_new = []

  for (const source of sources) {
    if (stopped) break
    if (stop.maxTotal !== null && candidates.length >= stop.maxTotal) { stopped = `reached the stop rule of ${stop.maxTotal} total candidates`; break }
    if (stop.maxErrors !== null && errors.length >= stop.maxErrors) { stopped = `reached the stop rule of ${stop.maxErrors} errors`; break }
    if (stop.maxErrorSources !== null && errorSources >= stop.maxErrorSources) { stopped = `reached the stop rule of ${stop.maxErrorSources} sources with errors`; break }
    const sourceLimit = stop.maxTotal !== null ? Math.min(baseLimit, stop.maxTotal - candidates.length) : baseLimit
    const sourceOptions = { fetchText, limit: sourceLimit }
    if (stop.maxErrors !== null) sourceOptions.stopRules = { max_errors: stop.maxErrors - errors.length }
    const result = await readSource(source, sourceOptions)
    sourcesRun += 1
    if (result.ok) sourcesOk += 1
    pages += result.read.pages
    items += result.read.items
    duplicates += result.read.duplicates
    errors.push(...result.errors)
    if (result.errors.length) errorSources += 1
    const before = candidates.length
    for (const candidate of result.candidates) {
      const key = urlKey(candidate.url)
      if (seen.has(key)) { duplicates += 1; continue }
      seen.add(key)
      candidates.push(candidate)
    }
    if (result.ok && candidates.length === before) nothing_new.push(result.source_id)
    if (stop.maxTotal !== null && candidates.length >= stop.maxTotal) stopped = `reached the stop rule of ${stop.maxTotal} total candidates`
    else if (stop.maxErrors !== null && errors.length >= stop.maxErrors) stopped = `reached the stop rule of ${stop.maxErrors} errors`
    else if (stop.maxErrorSources !== null && errorSources >= stop.maxErrorSources) stopped = `reached the stop rule of ${stop.maxErrorSources} sources with errors`
  }

  return {
    ok: errors.length === 0,
    source_id: null,
    type: SOURCES_TYPE,
    candidates,
    errors,
    read: {
      sources: sourcesRun,
      sources_ok: sourcesOk,
      pages,
      items,
      candidates: candidates.length,
      duplicates,
    },
    stopped,
    ...(nothing_new.length ? { nothing_new } : {}),
  }
}

/**
 * Turns reader candidates into the source input map that runSnapshot, runRecipeData, dryRunRecipe and
 * runRecipe accept. The short note becomes the description so recipe keyword filters can search it.
 */
export function toRecipeInput(input) {
  const list = Array.isArray(input) ? input : (plain(input) && Array.isArray(input.candidates) ? input.candidates : null)
  if (!list) fail('watch readers: give a reader result or a list of candidates')
  // A place that was read and had nothing is there and empty, so it is not taken for one that could not be read.
  const out = Object.fromEntries((plain(input) && Array.isArray(input.nothing_new) ? input.nothing_new : []).map((id) => [id, []]))
  for (const candidate of list) {
    if (!plain(candidate) || typeof candidate.source_id !== 'string' || !candidate.source_id) fail('watch readers: every candidate needs a source_id before it can go into a recipe')
    if (!out[candidate.source_id]) out[candidate.source_id] = []
    const role = { title: candidate.title, employer: candidate.employer, url: candidate.url }
    if (typeof candidate.place === 'string' && candidate.place) role.place = candidate.place
    if (typeof candidate.note === 'string' && candidate.note) role.description = candidate.note
    out[candidate.source_id].push(role)
  }
  return out
}
