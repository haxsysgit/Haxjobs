#!/usr/bin/env node
// Plan 024 slice 11: turn a real HaxJobs browser snapshot into a recorded page. The tree is parsed from the snapshot the
// browser tool gave, every field value is emptied (text, checked, selected), and the page is refused if it holds the
// person's own email, phone number or name, because those cannot be emptied. Public employer contact details in a
// posting are not the person's data. The person running it writes the match pattern for pages.json.
//
//   node record-page.mjs --snapshot <file|-> --url <url> [--title <title>] --out <page.json>
//        [--forbid <json {names,emails,phones}>] [--name "<full name>"]...
//        [--index <pages.json> --match <host/path pattern>]
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import { parseSnapshot } from '../../../hj/sites/adapter.mjs'

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The person's own data in a text: their given names, their email and their phone, whole values. */
export function personalData(text, { names = [], emails = [], phones = [] } = {}) {
  const t = String(text ?? '')
  const hits = []
  const lower = t.toLowerCase()
  for (const email of emails) if (email && lower.includes(String(email).toLowerCase())) hits.push(`email ${email}`)
  const digits = t.replace(/\D/g, '')
  for (const phone of phones) { const d = String(phone).replace(/\D/g, ''); if (d.length >= 7 && digits.includes(d)) hits.push(`phone ${phone}`) }
  for (const raw of names) {
    const parts = String(raw ?? '').trim().split(/\s+/).filter(Boolean)
    if (!parts.length) continue
    if (new RegExp(`\\b${parts.map(escape).join('\\s+')}\\b`, 'i').test(t)) { hits.push(`name ${raw}`); continue }
    for (const part of parts) if (part.length > 2 && new RegExp(`\\b${escape(part)}\\b`, 'i').test(t)) { hits.push(`name ${part}`); break }
  }
  return hits
}

/** Empty every field value in a parsed tree, in place. */
export function emptyValues(node) {
  if (!node || typeof node !== 'object') return
  const props = node.props ?? {}
  if (typeof props.value === 'string' && props.value !== '') props.value = ''
  if (props.checked === true) props.checked = false
  if (props.selected === true) props.selected = false
  for (const child of node.children ?? []) emptyValues(child)
}

/** A page's non-empty field values: the answers a recorded page must never hold. */
export function answersIn(tree, out = []) {
  if (!tree || typeof tree !== 'object') return out
  const props = tree.props ?? {}
  if (typeof props.value === 'string' && props.value.trim() !== '') out.push(`answer ${tree.name ?? tree.ref ?? '?'}: ${props.value}`)
  if (props.checked === true) out.push(`answer ${tree.name ?? tree.ref ?? '?'}: checked`)
  for (const child of tree.children ?? []) answersIn(child, out)
  return out
}

export const BLANKS = { name: 'Candidate', email: 'candidate@example.com', phone: '07000000000' }

/**
 * Blank the person out of the tree's text, in place, before the check: every part of their name becomes "Candidate",
 * their email "candidate@example.com" and their phone "07000000000". Only node names, the text a page shows, are
 * blanked; a name hidden in an attribute is left for the check to refuse.
 */
export function redactPage(tree, { names = [], emails = [], phones = [] } = {}) {
  const parts = new Set()
  for (const raw of names) for (const part of String(raw ?? '').trim().split(/\s+/)) if (part) parts.add(part)
  const phoneRes = phones.map((p) => String(p).replace(/\D/g, '')).filter((d) => d.length >= 7).map((d) => new RegExp(d.split('').join('[\\s-]?'), 'g'))
  const emailRes = emails.filter(Boolean).map((e) => new RegExp(escape(e), 'gi'))
  const nameRes = [...parts].sort((a, b) => b.length - a.length).map((p) => new RegExp(`\\b${escape(p)}\\b`, 'gi'))
  const blank = (text) => {
    let out = String(text)
    for (const re of emailRes) out = out.replace(re, BLANKS.email)
    for (const re of phoneRes) out = out.replace(re, BLANKS.phone)
    for (const re of nameRes) out = out.replace(re, BLANKS.name)
    return out
  }
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (typeof node.name === 'string') node.name = blank(node.name)
    for (const child of node.children ?? []) walk(child)
  }
  walk(tree)
  return tree
}

/** The recorded-page check: no person's email, phone or name anywhere, and no answer. */
export function pageHits(page, { names = [], emails = [], phones = [] } = {}) {
  return [...personalData(JSON.stringify(page ?? {}), { names, emails, phones }), ...answersIn(page?.root ?? page)]
}

/**
 * The recorded page from a snapshot. Values are emptied; then the page is checked, and a page still holding the
 * person's own data (an email, a phone, a name) or an answer is refused rather than saved.
 */
export function snapshotToPage(snapshot, { url, title = null, names = [], emails = [], phones = [] } = {}) {
  if (!url) throw new Error('record-page: a url is needed')
  const parsed = parseSnapshot(String(snapshot ?? ''))
  if (!parsed.root) throw new Error('record-page: the snapshot has no page tree')
  const root = parsed.root
  emptyValues(root)
  redactPage(root, { names, emails, phones })
  const page = { url, title: title ?? (typeof root.name === 'string' && root.name ? root.name : url), root }
  const hits = pageHits(page, { names, emails, phones })
  if (hits.length) throw new Error(`record-page: refusing to record, the page holds the person's data: ${hits.join(', ')}`)
  return page
}

function parseArgs(argv) {
  const out = { names: [], emails: [], phones: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--snapshot') out.snapshot = argv[++i]
    else if (a === '--url') out.url = argv[++i]
    else if (a === '--title') out.title = argv[++i]
    else if (a === '--out') out.out = argv[++i]
    else if (a === '--name') out.names.push(argv[++i])
    else if (a === '--email') out.emails.push(argv[++i])
    else if (a === '--phone') out.phones.push(argv[++i])
    else if (a === '--forbid') out.forbid = argv[++i]
    else if (a === '--index') out.index = argv[++i]
    else if (a === '--match') out.match = argv[++i]
    else throw new Error(`record-page: unknown argument ${a}`)
  }
  return out
}

function main() {
  const a = parseArgs(process.argv.slice(2))
  if (!a.snapshot || !a.url || !a.out) throw new Error('record-page: --snapshot, --url and --out are required')
  if (a.forbid) {
    const f = JSON.parse(readFileSync(a.forbid, 'utf8'))
    a.names.push(...(f.names ?? []))
    a.emails.push(...(f.emails ?? []))
    a.phones.push(...(f.phones ?? []))
  }
  const snapshot = a.snapshot === '-' ? readFileSync(0, 'utf8') : readFileSync(a.snapshot, 'utf8')
  const page = snapshotToPage(snapshot, { url: a.url, title: a.title ?? null, names: a.names, emails: a.emails, phones: a.phones })
  const out = resolve(a.out)
  writeFileSync(out, `${JSON.stringify(page, null, 2)}\n`)
  console.log(`recorded ${a.url} -> ${out} (${JSON.stringify(page).length} characters, every value emptied)`)
  if (a.index || a.match) {
    if (!a.index || !a.match) throw new Error('record-page: --index and --match go together')
    const index = JSON.parse(readFileSync(a.index, 'utf8'))
    const file = relative(dirname(resolve(a.index)), out).split('\\\\').join('/')
    if ((index.pages ?? []).some((e) => e.file === file)) throw new Error(`record-page: ${file} is already in ${a.index}`)
    index.pages.push({ match: a.match, file })
    writeFileSync(a.index, `${JSON.stringify(index, null, 2)}\n`)
    console.log(`added the match ${a.match} for ${file} to ${a.index}`)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  try { main() } catch (error) { console.error(String(error?.message ?? error)); process.exit(1) }
}
