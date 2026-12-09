// Plan 029 slice 2: the window's source is one file per page, and the built client.js is current.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const DIR = join(import.meta.dirname, '..', 'haxjobs-shell')
const PAGES = join(DIR, 'pages')

test('029 slice 2: page files stay under 600 lines', () => {
  const files = readdirSync(PAGES).filter((f) => f.endsWith('.js')).sort()
  assert.ok(files.length >= 6, `expected the pages, found ${files.join(', ')}`)
  for (const f of files) {
    const lines = readFileSync(join(PAGES, f), 'utf8').split('\n').length
    assert.ok(lines < 600, `${f} is ${lines} lines`)
  }
})

test('029 slice 2: parts.js holds the shared window and client.js is built from the page files', () => {
  assert.ok(statSync(join(DIR, 'parts.js')).size > 1000)
  const out = execFileSync(process.execPath, [join(DIR, 'build.mjs'), '--check'], { encoding: 'utf8' })
  assert.match(out, /current/)
})
