// Where a person's chats are kept: <app home>/sessions/<person>, one store each.
//
// DSH keeps every chat on this computer in one store (~/.dsh/sessions), sorted into folders by working folder, and any
// server can open any of them by id. HaxJobs had to check whose chat it was each time, and on 2026-12-23 a new person
// was shown somebody else's. With a store of their own, another person's chat is not there to be opened.
//
// It is beside the person folders and not inside one, because a person folder keeps its own git history.
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'

/** DSH's own folder name for a working folder (projectKey in dsh-session-persistence-jsonl/src/format.ts, 0.3.0-rc.1). */
export function dshFolderName(cwd) {
  const readable = cwd.replace(/[/\\:]+/g, '-').replace(/[^A-Za-z0-9._-]/g, (ch) => [...Array(ch.length).keys()]
    .map((i) => `~${ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`).join(''))
  return `--${(readable.replace(/^-+/, '') || 'root').slice(0, 251)}--`
}

/** The store for the open folder. First-run chats get `_setup`, which can never be a person's id. */
export function chatStoreFor(home, workspace) {
  const ws = resolve(workspace)
  const person = basename(dirname(ws)) === 'people'
  return join(resolve(home), 'sessions', person ? basename(ws) : '_setup')
}

/**
 * Copies the chats this folder already had in DSH's shared store, once. The old copies stay where they are.
 * A note in the store says it is done, so a later start neither overwrites a chat nor brings back a removed one; a copy
 * that stopped half way has no note and is finished next time. Returns { copied, done }.
 */
export function bringChats({ workspace, store, shared }) {
  const note = join(store, '.brought.json')
  if (existsSync(note)) return { copied: 0, done: true }
  mkdirSync(store, { recursive: true, mode: 0o700 })
  const name = dshFolderName(resolve(workspace))
  const from = join(shared, name)
  let copied = 0
  if (existsSync(from)) {
    const to = join(store, name)
    mkdirSync(to, { recursive: true, mode: 0o700 })
    const part = join(store, '.part')
    for (const chat of readdirSync(from, { withFileTypes: true })) {
      if (!chat.isDirectory() || existsSync(join(to, chat.name))) continue
      rmSync(part, { recursive: true, force: true })
      cpSync(join(from, chat.name), part, { recursive: true, preserveTimestamps: true, filter: (p) => basename(p) !== 'session.lock' })
      renameSync(part, join(to, chat.name))
      copied += 1
    }
  }
  writeFileSync(note, `${JSON.stringify({ from, copied, at: new Date().toISOString() })}\n`, { mode: 0o600 })
  return { copied, done: true }
}
