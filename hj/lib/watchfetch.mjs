// Plan 042 slice S6 (foundation): the safe host fetch adapter that supplies fetchText to the watch readers.
//
// This module is the one place that touches the network, and only when the caller gives it a fetch function
// (the host's fetch, or a fake one in tests). It reads one page and returns its text only. It allows http and
// https addresses only, refuses a user name or password in any address, follows a small number of redirects,
// stops after a timeout and a response size cap, sends a plain user agent, accepts text answers only, and
// turns every failure into a plain error with no address query, page body or secret in it.
//
// makeFetchText(options) returns the fetchText(source) function that readSource and readSources expect.
// fetchPage(address, options) does the same for one address. readSavedPage and makeSavedFetchText read a
// local saved page inside a given folder for dry runs, with no network at all.
import { readFile, realpath, stat } from 'node:fs/promises'
import { isAbsolute, relative, resolve, sep } from 'node:path'
import { TextDecoder, TextEncoder } from 'node:util'

export const USER_AGENT = 'HaxJobsWatch/1.0'
export const DEFAULT_TIMEOUT_MS = 15000
export const DEFAULT_MAX_BYTES = 2 * 1024 * 1024
export const LIST_MAX_BYTES = 20 * 1024 * 1024
export const DEFAULT_MAX_REDIRECTS = 5

const MAX_TIMEOUT_MS = 120000
const MAX_BYTES_LIMIT = 50 * 1024 * 1024
const MAX_REDIRECT_LIMIT = 20
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const ACCEPT_HEADER = 'text/html, application/json, application/xml, text/xml, application/rss+xml, application/atom+xml;q=0.9, */*;q=0.1'
const TIMEOUT = Symbol('watch fetch timeout')

/** A plain error from the fetch adapter. Its message never holds an address, a query or a page body. */
export class WatchFetchError extends Error {
  constructor(message) {
    super(message)
    this.name = 'WatchFetchError'
  }
}

const plain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
const fail = (message) => { throw new WatchFetchError(message) }
const timeoutFailure = () => {
  const err = new WatchFetchError('the page took too long to answer')
  err[TIMEOUT] = true
  return err
}

function normaliseFetchOptions(options = {}) {
  if (!plain(options)) fail('watch fetch: options must be an object')
  const fetchImpl = options.fetch !== undefined ? options.fetch : globalThis.fetch
  if (typeof fetchImpl !== 'function') fail('watch fetch: give a fetch function; this host has no global fetch')
  let timeoutMs = options.timeoutMs === undefined ? DEFAULT_TIMEOUT_MS : options.timeoutMs
  if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMEOUT_MS) fail(`watch fetch: timeoutMs must be a whole number from 1 to ${MAX_TIMEOUT_MS}`)
  let maxBytes = options.maxBytes === undefined ? DEFAULT_MAX_BYTES : options.maxBytes
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES_LIMIT) fail(`watch fetch: maxBytes must be a whole number from 1 to ${MAX_BYTES_LIMIT}`)
  let maxRedirects = options.maxRedirects === undefined ? DEFAULT_MAX_REDIRECTS : options.maxRedirects
  if (!Number.isInteger(maxRedirects) || maxRedirects < 0 || maxRedirects > MAX_REDIRECT_LIMIT) fail(`watch fetch: maxRedirects must be a whole number from 0 to ${MAX_REDIRECT_LIMIT}`)
  const userAgent = options.userAgent === undefined ? USER_AGENT : options.userAgent
  if (typeof userAgent !== 'string' || !userAgent.trim() || userAgent.trim().length > 200 || /[\r\n]/.test(userAgent)) fail('watch fetch: userAgent must be one short line of text')
  return { fetch: fetchImpl, timeoutMs, maxBytes, maxRedirects, userAgent: userAgent.trim() }
}

// Checks one address and returns its normal form. The label lets a redirect failure say so plainly.
function pageAddress(value, label = 'the page address') {
  if (typeof value !== 'string') fail(`${label} must be text`)
  const text = value.trim()
  if (!text) fail(`${label} is empty`)
  if (text.length > 2000) fail(`${label} is too long`)
  if (/[\s\\]/.test(text)) fail(`${label} is not a valid web address`)
  if (!/^https?:\/\//i.test(text)) fail(`${label} must start with http:// or https://`)
  let u
  try { u = new URL(text) } catch { fail(`${label} is not a valid web address`) }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') fail(`${label} must start with http:// or https://`)
  const afterScheme = text.replace(/^https?:\/\//i, '')
  const authority = afterScheme.split(/[/?#]/, 1)[0]
  if (authority.includes('@') || u.username || u.password) fail(`${label} must not hold a username or password`)
  return u.href
}

function headerValue(response, name) {
  const headers = response?.headers
  if (!headers) return null
  if (typeof headers.get === 'function') {
    try {
      const value = headers.get(name)
      return typeof value === 'string' ? value : null
    } catch {
      return null
    }
  }
  if (plain(headers)) {
    const wanted = name.toLowerCase()
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() !== wanted) continue
      try {
        const value = headers[key]
        return typeof value === 'string' ? value : null
      } catch {
        return null
      }
    }
  }
  return null
}

function isTextContentType(value) {
  if (typeof value !== 'string' || !value.trim()) return true
  const type = value.split(';')[0].trim().toLowerCase()
  if (!type) return true
  if (type.startsWith('text/')) return true
  if (['application/json', 'application/xml', 'application/xhtml+xml', 'application/ld+json', 'application/rss+xml', 'application/atom+xml', 'application/javascript', 'application/ecmascript'].includes(type)) return true
  return type.endsWith('+json') || type.endsWith('+xml')
}

function textBytes(text) {
  return new TextEncoder().encode(text).byteLength
}

async function readBodyText(response, maxBytes) {
  const declared = headerValue(response, 'content-length')
  if (declared !== null && /^\d+$/.test(declared.trim())) {
    const length = Number(declared.trim())
    if (length > maxBytes) fail(`the page is larger than the limit of ${maxBytes} bytes`)
  }
  const body = response?.body
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader()
    const chunks = []
    let total = 0
    try {
      for (;;) {
        const step = await reader.read()
        if (step.done) break
        const value = step.value
        const chunk = typeof value === 'string' ? new TextEncoder().encode(value) : value
        if (!(chunk instanceof Uint8Array)) fail('the page answer was not text')
        total += chunk.byteLength
        if (total > maxBytes) {
          try { await reader.cancel() } catch { /* already closed */ }
          fail(`the page is larger than the limit of ${maxBytes} bytes`)
        }
        chunks.push(chunk)
      }
    } catch (err) {
      if (err instanceof WatchFetchError) throw err
      fail('the page answer could not be read')
    }
    const bytes = new Uint8Array(total)
    let at = 0
    for (const chunk of chunks) {
      bytes.set(chunk, at)
      at += chunk.byteLength
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  }
  if (typeof response?.arrayBuffer === 'function') {
    let value
    try { value = await response.arrayBuffer() } catch { fail('the page answer could not be read') }
    if (typeof value === 'string') {
      if (textBytes(value) > maxBytes) fail(`the page is larger than the limit of ${maxBytes} bytes`)
      return value
    }
    let bytes
    if (value instanceof ArrayBuffer) bytes = new Uint8Array(value)
    else if (ArrayBuffer.isView(value)) bytes = new Uint8Array(value.buffer, value.byteOffset, value.byteLength)
    else fail('the page answer was not text')
    if (bytes.byteLength > maxBytes) fail(`the page is larger than the limit of ${maxBytes} bytes`)
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes)
  }
  if (typeof response?.text === 'function') {
    let text
    try { text = await response.text() } catch { fail('the page answer could not be read') }
    if (typeof text !== 'string') fail('the page answer was not text')
    if (text.length > maxBytes || textBytes(text) > maxBytes) fail(`the page is larger than the limit of ${maxBytes} bytes`)
    return text
  }
  fail('the page answer had no text')
}

async function runWithDeadline(work, deadline, onTimeout) {
  const left = deadline - Date.now()
  if (left <= 0) {
    try { onTimeout() } catch { /* already stopped */ }
    throw timeoutFailure()
  }
  let timer
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          try { onTimeout() } catch { /* already stopped */ }
          reject(timeoutFailure())
        }, left)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

function cancelBody(response) {
  try {
    const body = response?.body
    if (body && typeof body.cancel === 'function') {
      const value = body.cancel()
      if (value && typeof value.catch === 'function') value.catch(() => {})
    }
  } catch { /* nothing to release */ }
}

/** A search a public job list answers: a short body and its type. The readers write it; a saved source cannot hold one. */
function postOf(source) {
  const post = plain(source) ? source.post : undefined
  if (post === undefined) return null
  if (!plain(post) || typeof post.body !== 'string' || post.body.length > 2000 || post.type !== 'application/json') fail('watch fetch: that search cannot be sent')
  return post
}

async function fetchWithOptions(location, opts, post = null) {
  let current = pageAddress(location)
  const deadline = Date.now() + opts.timeoutMs
  let redirects = 0
  for (;;) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const abort = () => { try { controller?.abort() } catch { /* already stopped */ } }
    let response
    try {
      response = await runWithDeadline(() => opts.fetch(current, {
        method: post ? 'POST' : 'GET',
        redirect: 'manual',
        headers: { 'user-agent': opts.userAgent, accept: ACCEPT_HEADER, ...(post ? { 'content-type': post.type } : {}) },
        ...(post ? { body: post.body } : {}),
        signal: controller ? controller.signal : undefined,
      }), deadline, abort)
    } catch (err) {
      if (err && err[TIMEOUT] === true) throw new WatchFetchError('the page took too long to answer')
      fail('could not fetch the page')
    }
    const status = Number(response?.status)
    if (!Number.isInteger(status)) fail('the page answer had no status')
    if (REDIRECT_STATUSES.has(status)) {
      if (post) fail('the job list has moved')
      const next = headerValue(response, 'location')
      if (next === null || !next.trim()) fail('a redirect came back without a new address')
      if (redirects >= opts.maxRedirects) fail(`too many redirects (more than ${opts.maxRedirects})`)
      let resolved
      try { resolved = new URL(next.trim(), current) } catch { fail('a redirect address is not a valid web address') }
      current = pageAddress(resolved.href, 'a redirect address')
      redirects += 1
      cancelBody(response)
      continue
    }
    if (status < 200 || status > 299) fail(`the page came back with status ${status}`)
    const contentType = headerValue(response, 'content-type')
    if (!isTextContentType(contentType)) fail('the page is not text')
    try {
      return await runWithDeadline(() => readBodyText(response, opts.maxBytes), deadline, abort)
    } catch (err) {
      if (err && err[TIMEOUT] === true) throw new WatchFetchError('the page took too long to answer')
      if (err instanceof WatchFetchError) throw err
      fail('the page answer could not be read')
    }
  }
}

function locationOf(source) {
  if (typeof source === 'string') return source
  if (plain(source) && typeof source.location === 'string') return source.location
  fail('the source needs a page address')
}

/**
 * Makes the fetchText(source) function for readSource and readSources. Options: fetch (defaults to the host's
 * global fetch), timeoutMs (default 15000), maxBytes (default 2 MiB, 20 MiB for an employer's job list), maxRedirects (default 5), userAgent.
 */
export function makeFetchText(options = {}) {
  const opts = normaliseFetchOptions(options)
  // An employer's whole job list comes in one answer, every advert in full: a few hundred jobs run to 6 MB.
  const lists = options.maxBytes === undefined ? { ...opts, maxBytes: LIST_MAX_BYTES } : opts
  return async function fetchText(source) {
    return fetchWithOptions(locationOf(source), plain(source) && source.type === 'ats-board' ? lists : opts, postOf(source))
  }
}

/** Fetches one web address safely and returns its text. Same options as makeFetchText. */
export async function fetchPage(location, options = {}) {
  const opts = normaliseFetchOptions(options)
  return fetchWithOptions(location, opts)
}

function savedMaxBytes(options) {
  if (!plain(options)) fail('watch fetch: saved page options must be an object')
  const maxBytes = options.maxBytes === undefined ? DEFAULT_MAX_BYTES : options.maxBytes
  if (!Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES_LIMIT) fail(`watch fetch: maxBytes must be a whole number from 1 to ${MAX_BYTES_LIMIT}`)
  return maxBytes
}

function savedBaseDir(options) {
  const baseDir = options.baseDir
  if (typeof baseDir !== 'string' || !baseDir.trim()) fail('watch fetch: reading a saved page needs a baseDir folder')
  return baseDir.trim()
}

/**
 * Reads a local saved page for a dry run, with no network. The address is a file path inside options.baseDir;
 * paths that leave that folder, web addresses, binary files and pages past maxBytes are refused in plain words.
 */
export async function readSavedPage(sourceOrPath, options = {}) {
  const maxBytes = savedMaxBytes(options)
  const baseDir = savedBaseDir(options)
  const location = locationOf(sourceOrPath)
  const text = location.trim()
  if (!text) fail('the saved page path is empty')
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) || text.startsWith('//')) fail('the saved page path must be a local file path, not a web address')
  let baseReal
  try { baseReal = await realpath(resolve(baseDir)) } catch { fail('the saved page folder could not be read') }
  const target = resolve(baseReal, text)
  let targetReal
  try { targetReal = await realpath(target) } catch { fail('the saved page could not be read') }
  const rel = relative(baseReal, targetReal)
  if (!rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) fail('the saved page path must stay inside the saved page folder')
  let info
  try { info = await stat(targetReal) } catch { fail('the saved page could not be read') }
  if (!info.isFile()) fail('the saved page could not be read')
  if (info.size > maxBytes) fail(`the saved page is larger than the limit of ${maxBytes} bytes`)
  let buffer
  try { buffer = await readFile(targetReal) } catch { fail('the saved page could not be read') }
  if (buffer.byteLength > maxBytes) fail(`the saved page is larger than the limit of ${maxBytes} bytes`)
  if (buffer.includes(0)) fail('the saved page is not text')
  return buffer.toString('utf8')
}

/** Makes a fetchText(source) function that reads saved pages inside options.baseDir, for dry runs. */
export function makeSavedFetchText(options = {}) {
  if (!plain(options)) fail('watch fetch: saved page options must be an object')
  savedMaxBytes(options)
  savedBaseDir(options)
  return async function fetchText(source) {
    return readSavedPage(source, options)
  }
}
