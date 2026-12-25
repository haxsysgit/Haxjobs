// Plan 047 (owner, 23 December: "Add attachments"): the files an email can carry. A file on a card is a place in the
// person's own folder and the fingerprint it had when it was put there, so what goes is what the card showed.
//
//   from their folder   a job's own CV pack, their base CVs, and the documents they gave. Nothing else can be named.
//   from their computer a copy of the file they picked, kept in campaign/mail/outbox and never added to their record.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { list as documents } from '../document.mjs'

/** Mailboxes stop at 25 MB and a file grows by a third on its way, so this is all of them together. */
export const FILES_MAX = 18 * 1024 * 1024
export const FILES_COUNT = 10
const OUTBOX = 'campaign/mail/outbox'
/** Beside each copy: the cards it was added to, for one whose changes are still only in the window. */
const HELD = '.held.json'
const NAME = String.raw`[^/\\\u0000-\u001f\u007f]+`
const PLACES = [
  { kind: 'job', at: new RegExp(`^campaign/applications/([a-z0-9][a-z0-9-]*)/send/${NAME}\\.(?:pdf|docx)$`, 'i') },
  { kind: 'cv', at: new RegExp(`^campaign/cv/send/(?:([a-z0-9][a-z0-9-]*)/)?${NAME}\\.(?:pdf|docx)$`, 'i') },
  { kind: 'document', at: new RegExp(`^documents/(?!README\\.md$)(?!\\.)${NAME}$`) },
  { kind: 'computer', at: new RegExp(`^${OUTBOX}/([0-9a-f]{12})/(?!\\.)${NAME}$`) },
]
const TYPES = {
  pdf: 'application/pdf', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odt: 'application/vnd.oasis.opendocument.text', rtf: 'application/rtf', txt: 'text/plain', md: 'text/plain', csv: 'text/csv', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', zip: 'application/zip',
}
const problem = (message, status = 400) => Object.assign(new Error(message), { status })
const sha = (buf) => createHash('sha256').update(buf).digest('hex')
export const sizeWords = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`)
export const typeOf = (name) => TYPES[extname(String(name)).slice(1).toLowerCase()] ?? 'application/octet-stream'
const spoken = (id) => { const t = String(id).replace(/^\d{4}-\d{2}-\d{2}-/, '').replace(/-/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1) }

function place(path) {
  const p = String(path ?? '')
  if (p.split('/').some((part) => part === '..' || part === '.')) return null
  for (const { kind, at } of PLACES) { const m = p.match(at); if (m) return { kind, of: m[1] ?? null } }
  return null
}
const fromWords = ({ kind, of }) => ({ job: `Written for ${spoken(of ?? '')}`, cv: of ? `Your ${spoken(of).toLowerCase()} CV` : 'Your CV', document: 'Your documents', computer: 'From this computer' })[kind]

/** Reads one file from a place an email may take files from. A link that leads anywhere else is refused. */
function open(root, path) {
  const where = place(path), name = String(path ?? '').split('/').at(-1)
  if (!where) throw problem(`"${name.slice(0, 80)}" is not one of the files an email can carry: a job's CV, a base CV or a kept document`)
  const file = join(root, path)
  if (!existsSync(file) || !statSync(file).isFile()) throw problem(`${name} is not there any more`, 404)
  if (realpathSync(file) !== join(realpathSync(root), path)) throw problem(`${name} is a link to somewhere else, so it cannot be attached`)
  if (statSync(file).size > FILES_MAX) throw problem(`${name} is ${sizeWords(statSync(file).size)}. An email can carry ${sizeWords(FILES_MAX)} in all.`)
  const content = readFileSync(file)
  if (!content.length) throw problem(`${name} is empty`)
  return { name, content, ref: { path: String(path), name, bytes: content.length, sha256: sha(content), from: fromWords(where) } }
}

/** One file as a card holds it. */
export const fileRef = (root, path) => open(root, path).ref

/** The files as the card showed them, read again and checked. Says which one changed rather than sending another version. */
export function filesFor(root, list, { content = false } = {}) {
  if (list === null || list === undefined) return []
  if (!Array.isArray(list)) throw problem('the files must be a list')
  if (list.length > FILES_COUNT) throw problem(`an email can carry at most ${FILES_COUNT} files`)
  const out = [], seen = new Set()
  for (const item of list) {
    if (seen.has(item?.path)) continue
    seen.add(item?.path)
    const got = open(root, item?.path)
    if (item.sha256 && item.sha256 !== got.ref.sha256) throw problem(`${got.name} has changed since it was put on this card. Take it off and add it again.`, 409)
    out.push(content ? { name: got.name, type: typeOf(got.name), content: got.content } : got.ref)
  }
  const total = out.reduce((n, f) => n + (content ? f.content.length : f.bytes), 0)
  if (total > FILES_MAX) throw problem(`these files are ${sizeWords(total)} together. An email can carry ${sizeWords(FILES_MAX)} in all.`)
  return out
}

const within = (root, dir, test) => { try { return readdirSync(join(root, dir), { withFileTypes: true }).filter(test).map((e) => e.name).sort() } catch { return [] } }
const sendable = (e) => e.isFile() && /\.(?:pdf|docx)$/i.test(e.name)
/** A PDF first: it is what an employer should get when there is a choice. */
const pdfFirst = (a, b) => /\.pdf$/i.test(b.name) - /\.pdf$/i.test(a.name) || a.name.localeCompare(b.name)

/** What can be attached, in the order a person would look: this job's CV, their CVs, their documents, other jobs' CVs. */
export function attachable(root, { app_id: appId = null } = {}) {
  const row = (dir) => (name) => { const path = `${dir}/${name}`; return { path, name, bytes: statSync(join(root, path)).size, from: fromWords(place(path) ?? {}) } }
  const files = (dir) => within(root, dir, sendable).filter((n) => place(`${dir}/${n}`)).map(row(dir)).sort(pdfFirst)
  const jobs = within(root, 'campaign/applications', (e) => e.isDirectory()).reverse()
  const job = appId && jobs.includes(appId) ? files(`campaign/applications/${appId}/send`) : []
  const cvs = [...files('campaign/cv/send'), ...within(root, 'campaign/cv/send', (e) => e.isDirectory()).flatMap((d) => files(`campaign/cv/send/${d}`))]
  const kept = documents(root).filter((d) => place(`documents/${d.stored}`)).map((d) => row('documents')(d.stored))
  const others = []
  for (const id of jobs) { if (others.length >= 8) break; if (id !== appId) others.push(...files(`campaign/applications/${id}/send`).filter((f) => /\.pdf$/i.test(f.name))) }
  return [
    { label: 'For this job', files: job }, { label: 'Your CVs', files: cvs }, { label: 'Your documents', files: kept }, { label: 'CVs written for other jobs', files: others.slice(0, 8) },
  ].filter((g) => g.files.length)
}

/** What Hax names, as a path or as a file name it saw. A name two files share is asked about, never guessed. */
export function findFiles(root, names, { app_id: appId = null } = {}) {
  const groups = attachable(root, { app_id: appId })
  return filesFor(root, (Array.isArray(names) ? names : [names]).map((n) => {
    const said = String(n ?? '').trim()
    if (place(said)) return { path: said }
    for (const g of groups) {
      const hits = g.files.filter((f) => f.name.toLowerCase() === said.toLowerCase())
      if (hits.length === 1) return { path: hits[0].path }
      if (hits.length > 1) throw problem(`there is more than one ${said}. Give the path: ${hits.map((f) => f.path).join(', ')}`)
    }
    throw problem(`there is no file "${said.slice(0, 80)}" to attach. These can go: ${groups.flatMap((g) => g.files.map((f) => f.path)).slice(0, 12).join(', ') || 'none yet'}`)
  }))
}

export const isCopy = (path) => place(path)?.kind === 'computer'

function held(dir) {
  try { const v = JSON.parse(readFileSync(join(dir, HELD), 'utf8')); return v && typeof v === 'object' ? v : {} } catch { return {} }
}

/** Says a card holds a copy, or no longer does. */
export function noteCopy(root, path, card, holds) {
  if (!isCopy(path) || !existsSync(join(root, path))) return
  const dir = join(root, path, '..'), name = path.split('/').at(-1), all = held(dir), cards = new Set(all[name])
  if (holds) cards.add(card); else cards.delete(card)
  all[name] = [...cards]
  writeFileSync(join(dir, HELD), `${JSON.stringify(all)}\n`, { mode: 0o600 })
}

/** Removes the copies `keep(path, cards)` does not want. It only ever looks inside the outbox, and follows no link out. */
export function sweepCopies(root, keep) {
  const top = join(root, OUTBOX), gone = []
  try { if (realpathSync(top) !== join(realpathSync(root), OUTBOX)) return gone } catch { return gone }
  for (const entry of readdirSync(top, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^[0-9a-f]{12}$/.test(entry.name)) continue
    const dir = join(top, entry.name), cards = held(dir)
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const path = `${OUTBOX}/${entry.name}/${file.name}`
      if (file.name === HELD || file.isDirectory() || keep(path, cards[file.name] ?? [])) continue
      unlinkSync(join(dir, file.name)); gone.push(path)
    }
    if (readdirSync(dir).every((n) => n === HELD)) rmSync(dir, { recursive: true, force: true })
  }
  return gone
}

/** A file the person picked on their computer, copied beside the mail so the card can send exactly that. */
export function keepPicked(root, { name, base64 } = {}) {
  const said = String(name ?? '').trim()
  if (!said || said.length > 160 || said.startsWith('.') || /[\\/\u0000-\u001f\u007f]/.test(said)) throw problem('that file has a name an email cannot carry')
  if (typeof base64 !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) throw problem(`${said} could not be read`)
  const content = Buffer.from(base64, 'base64')
  if (content.length > FILES_MAX) throw problem(`${said} is ${sizeWords(content.length)}. An email can carry ${sizeWords(FILES_MAX)} in all.`, 413)
  const dir = `${OUTBOX}/${sha(content).slice(0, 12)}`
  mkdirSync(join(root, dir), { recursive: true, mode: 0o700 })
  writeFileSync(join(root, dir, said), content, { mode: 0o600 })
  return fileRef(root, `${dir}/${said}`)
}
