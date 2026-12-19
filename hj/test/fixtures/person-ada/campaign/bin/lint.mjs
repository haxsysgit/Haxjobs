#!/usr/bin/env node
// Stand-in linter for the Ada Example fixture (Plan 007 slice 3).
//
// In the live campaign the linter is campaign/bin/lint.mjs and it reads that person's model
// and public-text policy, so it is engine code and stays out of the person manifest: a pack
// can never point lint somewhere harmless. This fixture keeps the same interface, so hj can
// be tested against a second person with no file from the live campaign present.
//
//   node campaign/bin/lint.mjs <file>...    prints "<file>: ok" or "<file>: ERROR: ..."
// Exit 1 on any error.
import { readFileSync } from 'node:fs'

const BANNED = /\b(?:passionate|synergy|rockstar)\b/i
let failed = false
const files = process.argv.slice(2)
if (!files.length) {
  console.error('usage: node campaign/bin/lint.mjs <file>...')
  process.exit(2)
}
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  const banned = text.match(BANNED)
  if (banned) {
    console.log(`${file}: ERROR: banned word: ${banned[0]}`)
    failed = true
  } else if (/\u2014/.test(text)) {
    console.log(`${file}: ERROR: em dash x1`)
    failed = true
  } else {
    console.log(`${file}: ok`)
  }
}
process.exit(failed ? 1 : 0)
