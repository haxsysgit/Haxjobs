#!/usr/bin/env node
// Lint campaign text before it is staged: `node campaign/bin/lint.mjs <files>`.
// Exits 1 on any error. `--test` runs the self-check.
// Text gates in ./lib/text.ts; contact values and banned entities in campaign/surfaces/policy.json.
// Self-contained since 2026-11-03 (Plan 003): no import from the haxjobs repo.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  countEmDash, findAmericanisms, findBannedWords, hasEmoji, isYearToken, numbersIn,
} from './lib/text.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const model = JSON.parse(readFileSync(join(root, 'Sam_Applicant_Model.json'), 'utf8'))
const policy = JSON.parse(readFileSync(join(root, 'campaign/surfaces/policy.json'), 'utf8'))
const RETIRED_EMAILS = policy.retired_emails
const NEVER_REINTRODUCE = policy.never_reintroduce
const claims = new Map(model.claims.map((c) => [c.id, c]))
const OK_STATUS = new Set(['user_reported', 'document_reported', 'derived'])

function claimError(id) {
  const c = claims.get(id)
  if (!c) return `unknown claim id: ${id}`
  if (!OK_STATUS.has(c.status)) return `claim ${id} is ${c.status}`
  if (String(c.usage).startsWith('history_only')) return `claim ${id} is history_only`
  return null
}

// Numbers may only repeat what a usable claim says.
const allowedNumbers = new Set(
  model.claims.filter((c) => !claimError(c.id)).flatMap((c) => numbersIn(JSON.stringify([c.value, c.valid_period]))),
)

export function lint(text) {
  const errors = []
  const warnings = []
  for (const [, ids] of text.matchAll(/<!--\s*claims:([^>]*)-->/g)) {
    for (const id of ids.trim().split(/\s+/).filter(Boolean)) {
      const err = claimError(id)
      if (err) errors.push(err)
      else if (claims.get(id).usage !== 'usable') warnings.push(`claim ${id} usage note: "${claims.get(id).usage}"`)
    }
  }
  const body = text.replace(/<!--[\s\S]*?-->/g, ' ')
  const lower = body.toLowerCase()
  for (const w of findBannedWords(body)) errors.push(`banned word: ${w}`)
  for (const a of findAmericanisms(body)) errors.push(`American spelling: ${a.found} -> ${a.british}`)
  for (const e of hasEmoji(body)) errors.push(`emoji: ${e}`)
  if (countEmDash(body)) errors.push(`em dash x${countEmDash(body)}`)
  for (const e of RETIRED_EMAILS) if (lower.includes(e)) errors.push(`retired email: ${e}`)
  for (const { token, kinds } of NEVER_REINTRODUCE) {
    for (const w of [token, ...kinds]) if (new RegExp(`\\b${w}\\b`, 'i').test(body)) errors.push(`never reintroduce: ${w}`)
  }
  if (/\bvisa\b/i.test(body)) errors.push('visa: write "full right to work until October 2028" (DECISIONS §2)')
  if (/£\s?\d/.test(body)) errors.push('salary figure: never state a number (targeting §2)')
  for (const m of body.matchAll(/\+?\d[\d ()-]{8,}\d/g)) {
    if (m[0].replace(/\D/g, '').length >= 10) errors.push(`looks like a phone number: ${m[0]}`)
  }
  // Free-standing numbers only: skip list markers ("7. Docker") and ids like "v03".
  const prose = body.replace(/^\s*\d+[.)]\s+/gm, '')
  for (const [n] of prose.matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)) {
    if (!isYearToken(n) && !allowedNumbers.has(n)) errors.push(`number not in any usable claim: ${n}`)
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}

function selfTest() {
  const bad = lint('I am passionate about optimization — 37% faster. My visa, £50k, +44 7700 900123. <!-- claims: zz99 old_metrics -->')
  for (const want of ['banned word', 'American spelling', 'em dash', 'visa', 'salary', 'phone', 'unknown claim id: zz99', 'claim old_metrics is unresolved', 'number not in any usable claim: 37']) {
    assert.ok(bad.errors.some((e) => e.includes(want)), `missing error: ${want}`)
  }
  const good = lint('I built the whole system the company used, from 2024. <!-- claims: v04 -->')
  assert.deepEqual(good.errors, [])
  assert.ok(lint('Skills. <!-- claims: p14 -->').warnings.length === 1)
  console.log('lint self-test ok')
}

if (process.argv[2] === '--test') {
  selfTest()
} else {
  const files = process.argv.slice(2)
  if (!files.length) {
    console.error('usage: node campaign/bin/lint.mjs <file>... | --test')
    process.exit(2)
  }
  let failed = false
  for (const f of files) {
    const { errors, warnings } = lint(readFileSync(f, 'utf8'))
    for (const w of warnings) console.log(`${f}: warn: ${w}`)
    for (const e of errors) console.log(`${f}: ERROR: ${e}`)
    if (errors.length) failed = true
    else console.log(`${f}: ok`)
  }
  process.exit(failed ? 1 : 0)
}
