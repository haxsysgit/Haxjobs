// The public repository carries a third-party notice list and the licence texts it points at.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..')

test('044: THIRD-PARTY.md lists the direct runtime and font components and their licence texts exist', () => {
  const notice = readFileSync(join(REPO, 'THIRD-PARTY.md'), 'utf8')
  for (const name of ['DeepSeek Harness', 'Cordis', 'dsh-mask', 'google-auth-library', 'imapflow', 'mailparser', 'react-router-dom', 'framer-motion', 'lexical', 'Archivo', 'Newsreader', 'Public Sans', 'IBM Plex Mono']) {
    assert.ok(notice.includes(name), `notice names ${name}`)
  }
  for (const file of notice.match(/\((licenses\/[^)]+)\)/g) ?? []) {
    const rel = file.slice(1, -1)
    assert.ok(existsSync(join(REPO, rel)), `licence file exists: ${rel}`)
  }
  assert.ok(existsSync(join(REPO, 'LICENSE')))
  assert.match(readFileSync(join(REPO, 'LICENSE'), 'utf8'), /MIT License/)
  assert.match(notice, /SIL Open Font License 1\.1/)
  assert.equal(notice.includes('\u2014'), false, 'no em dashes in the notice')
})
