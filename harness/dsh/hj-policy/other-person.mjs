// The one wall between people: an agent working in one person's folder never opens another person's. Another person's
// folder holds their phone number, address, work history and answers, and one slip puts those in the wrong application.
// Found in a real chat on 2026-12-23, when Hax copied a CV layout out of someone else's folder.
//
// Kept narrow on purpose (the owner, 2026-12-23): it judges only paths that lead into another <home>/people/<id>, or a
// search that would read through all of them. The person's own folder, the app's code, the temp folder, listing who is
// there, and words that only mention a folder are not its business.
//
// What a person said to Hax is as private as their folder, so the wall also covers their chats (<home>/sessions, and the
// older copies in DSH's shared store), DSH's summaries of chats, and their backups, including those of somebody since
// removed (the owner, 2026-12-23: several people on one computer is a normal use, and one mix-up in an application is
// fatal). Files added to a chat are in one pool with no owner's name on them: a file named exactly is opened, since the
// person's own chat is what names it, and looking through the pool is refused. With one person installed none of this acts.
//
// It reads the words of a command, as the rest of hj-policy does, so it stops an agent reaching across by habit or by
// mistake. A program that builds the path out of pieces is beyond it: DSH's sandbox limits writing only, not reading.
import { existsSync, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'
import { dshFolderName } from '@haxjobs/dsh-runtime/bin/chat-store.mjs'

const PATH_KEY = /(?:^|_)(?:path|paths|file|files|folder|dir|directory|cwd|workdir|root)$|^(?:filePath|workingDirectory)$/i
const WORDS_ONLY = new Set(['echo', 'printf', 'print', 'write-output', 'write-host'])
const DEEP = /(?:^|[\s;&|(])(?:rg|ag|ack|tree|rsync|tar|zip|7z)\s|\b[ef]?grep\b.*\s(?:-[A-Za-z]*[rR][A-Za-z]*|--recursive)\b|\bcp\b.*\s(?:-[A-Za-z]*[rRa][A-Za-z]*|--recursive|--archive)\b|\bls\b.*\s(?:-[A-Za-z]*R[A-Za-z]*|--recursive)\b|\bfind\b.*\s-(?:exec|execdir|ok|delete|fprint\w*)\b/

// A search that prints file names and nothing from inside the files.
const NAMES_ONLY = /\b[ef]?grep\b.*\s(?:-[A-Za-z]*[lL][A-Za-z]*|--files-with(?:out)?-match(?:es)?)\b/

/** Who a folder belongs to: id and full name, so a namesake is not mistaken for the same person. */
function whose(dir) {
  try {
    const { id, full_name: name } = JSON.parse(readFileSync(join(dir, 'hax.person.json'), 'utf8').replace(/^\uFEFF/, '')).person
    return id && name ? `${id}\n${name}` : null
  } catch { return null }
}

const names = (dir) => { try { return readdirSync(dir) } catch { return [] } }
const isFileAt = (p) => { try { return statSync(p).isFile() } catch { return false } }
const real = (p) => { try { return realpathSync(p) } catch { return p } }

/** The app homes on this machine: the one holding the workspace, the one the app names, and the two usual ones. */
function knownHomes(workspace, env) {
  const parent = dirname(resolve(workspace))
  return [basename(parent) === 'people' ? dirname(parent) : null, env.HAXJOBS_HOME || null, join(homedir(), '.haxjobs'), join(homedir(), '.haxjobs-dev')].filter(Boolean)
}

export function createOtherPersonRule({ workspace, homes = null, dshHome = null, env = process.env, norm, under, globRe, platform, shell }) {
  const ws = norm(real(resolve(workspace)))
  // Outside a person folder (this repository, a test folder) there is no "other person" to speak of.
  const list = homes ?? knownHomes(workspace, env)
  const dsh = resolve(dshHome ?? (env.DSH_HOME || join(homedir(), '.dsh')))
  const pool = norm(real(join(dsh, 'attachments')))
  const CHAT_FOLDER = /-people-[a-z0-9][a-z0-9-]*--$/
  const inPersonFolder = basename(dirname(ws)) === 'people' && existsSync(join(dirname(dirname(ws)), 'haxjobs.json'))

  /** Everyone else's folder, chats and backups, read fresh each time because people are added while the app runs. */
  function others() {
    const out = new Set()
    const me = whose(workspace)
    const mine = new Set([resolve(workspace), real(resolve(workspace))])
    const known = new Set([basename(ws)])
    const add = (dir) => { for (const n of [norm(dir), norm(real(dir))]) if (n !== ws) out.add(n) }
    for (const home of list) {
      let ids = []
      try { ids = readdirSync(join(home, 'people'), { withFileTypes: true }).filter((e) => e.isDirectory() || e.isSymbolicLink()) } catch { continue }
      for (const e of ids) {
        const dir = join(home, 'people', e.name)
        // The same person's folder in the app's other copy (development and live) is their own.
        known.add(e.name)
        if (me !== null && whose(dir) === me) { mine.add(dir); continue }
        add(dir)
      }
    }
    for (const home of new Set(list.map((h) => resolve(h)))) {
      const own = new Set([...mine].filter((d) => dirname(dirname(d)) === home || real(dirname(dirname(d))) === real(home)).map((d) => basename(d)))
      for (const name of names(join(home, 'sessions'))) if (!own.has(name) && name !== '_setup') add(join(home, 'sessions', name))
      for (const name of names(join(home, 'backups'))) {
        const dir = join(home, 'backups', name)
        const owner = whose(dir)
        // An older backup may not say whose it is; its name starts with the person's id.
        const id = [...known].filter((i) => name.startsWith(`${i}-`)).sort((a, b) => b.length - a.length)[0]
        if (owner !== null && me !== null ? owner !== me : id !== undefined && id !== basename(ws)) add(dir)
      }
    }
    const ownChats = new Set([...mine].map(dshFolderName))
    for (const name of names(join(dsh, 'sessions'))) if (CHAT_FOLDER.test(name) && !ownChats.has(name)) add(join(dsh, 'sessions', name))
    // These hold everyone's words together, so they matter only once there is somebody else.
    if (out.size) for (const dir of [join(dsh, 'storages', 'session_projcache'), ...list.map((h) => join(resolve(h), 'sessions', '_setup'))]) add(dir)
    return [...out]
  }

  /** Does this absolute path lead into someone else's folder, or (deep) hold one? */
  function leadsTo(abs, dirs, deep) {
    return into(abs, dirs, deep) || throughPool(abs, deep)
  }

  /** Looking through the files everyone added to their chats, as against opening one by its full name. */
  function throughPool(abs, deep) {
    const n = norm(abs)
    if (/[*?[{]/.test(n)) return into(abs, [pool], deep)
    const at = norm(real(abs))
    if (under(n, pool) || under(at, pool)) return !isFileAt(abs)
    return deep && (under(pool, n) || under(pool, at))
  }

  function into(abs, dirs, deep) {
    const n = norm(abs)
    if (/[*?[{]/.test(n)) {
      const segs = n.replace(/\{[^}]*\}?/g, '*').replace(/\[[^\]]*\]?/g, '?').split('/')
      return dirs.some((dir) => {
        const depth = dir.split('/').length
        const wild = segs.findIndex((s) => s.includes('**'))
        const head = segs.slice(0, wild >= 0 && wild < depth ? wild + 1 : depth)
        if (head.length < depth && wild < 0) return deep && globRe(head.join('/'), platform).test(dir.split('/').slice(0, head.length).join('/'))
        return globRe(head.join('/'), platform).test(dir)
      })
    }
    const places = [n, norm(real(abs))]
    return dirs.some((dir) => places.some((p) => under(p, dir) || (deep && under(dir, p))))
  }

  function shellReaches(command, dirs) {
    const vars = shell.assignments(command, shell.env)
    const all = shell.splitStatements(command)
    const parts = all.filter((s) => !shell.separator.test(s)).map((s) => s.replace(/^[\s({]+/, ''))
    const cwds = shell.cwdWalk(parts, resolve(workspace), vars, shell.env)
    const feedsReader = /\bxargs\b/.test(command)
    let at = -1
    for (const [i, raw] of all.entries()) {
      if (shell.separator.test(raw)) continue
      at += 1
      const part = parts[at]
      const next = all[i + 1] === '|' ? all[i + 2] : null
      // Words that are only printed are not a path being opened.
      if (WORDS_ONLY.has(shell.commandWord(part)) && !/\$\(|`|>/.test(part) && !(next && shell.isRunner(next))) continue
      const base = cwds[at]
      const deep = (DEEP.test(part) && !NAMES_ONLY.test(part)) || (feedsReader && /\bfind\b|\bgrep\b/.test(part))
      if (deep && base !== null && leadsTo(base, dirs, true)) return true
      // Read once as the shell joins it ("$HOME"/x) and once split at every quote and bracket, for code inside quotes.
      const tokens = new Set([...(part.match(/(?:"[^"]*"|'[^']*'|[^\s"'<>|;&])+/g) ?? []), ...part.split(/[\s"'`<>|;&(),=]+/)])
      for (const token of tokens) {
        if (!token || /^-+\w*$/.test(token)) continue
        const t = shell.resolveToken(token.replace(/^[({]+(?![^}]*\})|\)+$/g, ''), vars, shell.env)
        if (!t || t.length > 4096 || (!isAbsolute(t) && base === null)) continue
        if (leadsTo(isAbsolute(t) ? resolve(t) : resolve(base, t), dirs, deep)) return true
      }
    }
    return false
  }

  /** Would this call open another person's folder? */
  return function reaches(tool, args, { isShell, isFile }) {
    if (!inPersonFolder) return false
    const dirs = others()
    if (!dirs.length) return false
    if (isShell && shellReaches(String(args.command ?? ''), dirs)) return true
    const from = (value) => (isAbsolute(value) ? resolve(value) : resolve(workspace, value))
    const tidy = (value) => shell.resolveToken(value, new Map(), shell.env) ?? value
    for (const [key, value] of Object.entries(args)) {
      if (!PATH_KEY.test(key)) continue
      for (const v of Array.isArray(value) ? value : [value]) {
        if (typeof v === 'string' && v && leadsTo(from(tidy(v)), dirs, isFile && tool === 'grep')) return true
      }
    }
    if (isFile && tool === 'glob' && typeof args.pattern === 'string') {
      const start = typeof args.path === 'string' ? from(tidy(args.path)) : resolve(workspace)
      const pattern = tidy(args.pattern)
      const whole = isAbsolute(pattern) ? pattern : resolve(start, pattern)
      // `**` from above every person lists names, as `find` does; what comes before it is still judged.
      if (leadsTo(whole.includes('**') ? resolve(whole.slice(0, whole.indexOf('**')) || '/') : whole, dirs, false)) return true
    }
    return false
  }
}

export const OTHER_PERSON_REASON = 'Denied by hj-policy (other-person): that leads into another person\'s private files or chats, and nothing of theirs is ever used in this person\'s search. Carry on with what is in this person\'s own folder and the hj tools; if something is missing there, make it or ask the person.'
