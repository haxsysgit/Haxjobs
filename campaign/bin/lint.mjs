#!/usr/bin/env node
// Lint campaign text before it is staged: `node campaign/bin/lint.mjs <files>`.
// Exits 1 on any error. `--test` runs the self-check.
// Text gates in ./lib/text.ts; contact values and banned entities in campaign/surfaces/policy.json.
// Self-contained since 2026-11-03 (Plan 003): no import from the haxjobs repo.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  countEmDash, findAmericanisms, findBannedWords, hasEmoji, isYearToken, numbersIn,
} from './lib/text.ts'
import { checkBank } from '../../model/check.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const model = JSON.parse(readFileSync(join(root, 'Sam_Applicant_Model.json'), 'utf8'))
const policy = JSON.parse(readFileSync(join(root, 'campaign/surfaces/policy.json'), 'utf8'))
const RETIRED_EMAILS = policy.retired_emails
const NEVER_REINTRODUCE = policy.never_reintroduce
const claims = new Map(model.claims.map((c) => [c.id, c]))
// Old ids (before Plan 010 slice 4, 2026-11-15) are named with their new id, so a stale draft says what to write.
const RENAMES = join(root, 'model/renames.json')
const renamed = existsSync(RENAMES) ? JSON.parse(readFileSync(RENAMES, 'utf8')).claims : {}
const OK_STATUS = new Set(['user_reported', 'document_reported', 'derived'])

function claimError(id) {
  const c = claims.get(id)
  if (!c) return Object.hasOwn(renamed, id) ? `old claim id: ${id} is now ${renamed[id]}` : `unknown claim id: ${id}`
  if (!OK_STATUS.has(c.status)) return `claim ${id} is ${c.status}`
  if (String(c.usage).startsWith('history_only')) return `claim ${id} is history_only`
  return null
}

// Numbers may only repeat what a usable claim says.
const allowedNumbers = new Set(
  model.claims.filter((c) => !claimError(c.id)).flatMap((c) => numbersIn(JSON.stringify([c.value, c.valid_period]))),
)

/** The marker that starts the owner's own notes at the end of a role file. */
const QUESTIONS = /^##\s+Questions for owner\s*$/i

/**
 * The outgoing text of a role file: nothing from "Questions for owner" onwards is sendable, and
 * scores, pay bands and questions there are notes to the owner. `hj lint` and `hj pack` cut at the
 * same marker, so this linter must cut too or the two disagree (2026-11-06).
 * @param text - a role file's contents.
 * @returns the text before the owner's section.
 */
export function outgoingText(text) {
  const lines = String(text).split('\n')
  const at = lines.findIndex((line) => QUESTIONS.test(line))
  return at < 0 ? String(text) : lines.slice(0, at).join('\n')
}

/** Whether a path sits in a role's application folder. */
export function isRoleFile(path) {
  return /[\\/]campaign[\\/]applications[\\/]/.test(String(path))
}

export function lint(text) {
  const errors = []
  const warnings = []
  for (const [, ids] of text.matchAll(/<!--\s*claims:([^>]*)-->/g)) {
    for (const id of ids.trim().split(/\s+/).filter(Boolean)) {
      const err = claimError(id)
      if (err) errors.push(err)
      else if (claims.get(id).usage !== 'usable') {
        const c = claims.get(id)
        warnings.push(`claim ${id} is ${c.usage}${c.usage_note ? `: "${c.usage_note}"` : ''}`)
      }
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
  // Free-standing numbers only: skip list markers ("7. Docker"); claim ids sit in comments, removed above.
  const prose = body.replace(/^\s*\d+[.)]\s+/gm, '')
  for (const [n] of prose.matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)) {
    if (!isYearToken(n) && !allowedNumbers.has(n)) errors.push(`number not in any usable claim: ${n}`)
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}

function selfTest() {
  const bad = lint('I am passionate about optimization — 37% faster. My visa, £50k, +44 7700 900123. <!-- claims: zz99 person.17 -->')
  for (const want of ['banned word', 'American spelling', 'em dash', 'visa', 'salary', 'phone', 'unknown claim id: zz99', 'claim person.17 is unresolved', 'number not in any usable claim: 37']) {
    assert.ok(bad.errors.some((e) => e.includes(want)), `missing error: ${want}`)
  }
  // A role file's owner section is not outgoing text, and both linters must agree on that.
  const role = 'I built the whole system the company used, from 2024. <!-- claims: vigilis.04 -->\n\n## Questions for owner\n\n- Pay band £50k, score 72\n'
  assert.deepEqual(lint(outgoingText(role)).errors, [])
  assert.ok(lint(role).errors.some((e) => e.includes('salary')), 'without the cut the owner note trips the salary rule')
  assert.equal(isRoleFile('C:/x/campaign/applications/2026-11-05-acme-role/answers.md'), true)
  assert.equal(isRoleFile('C:/x/campaign/surfaces/linkedin/packs/a.md'), false)
  const good = lint('I built the whole system the company used, from 2024. <!-- claims: vigilis.04 -->')
  assert.deepEqual(good.errors, [])
  assert.deepEqual(lint('I built it. <!-- claims: v04 -->').errors, ['old claim id: v04 is now vigilis.04'])
  assert.ok(lint('Skills. <!-- claims: person.14 -->').warnings.length === 1)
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
  // Plan 010 slice 5: a bank that states a fact without naming a claim, or whose ids break the scheme, stops
  // every lint, because a draft built from it could carry a fact the model does not hold.
  const BANK = join(root, 'Sam_Answer_Bank.json')
  const bankProblems = existsSync(BANK) ? checkBank(JSON.parse(readFileSync(BANK, 'utf8')), model) : []
  for (const p of bankProblems) console.log(`Sam_Answer_Bank.json: ERROR: ${p}`)
  let failed = bankProblems.length > 0
  for (const f of files) {
    const source = readFileSync(f, 'utf8')
    const { errors, warnings } = lint(isRoleFile(f) ? outgoingText(source) : source)
    for (const w of warnings) console.log(`${f}: warn: ${w}`)
    for (const e of errors) console.log(`${f}: ERROR: ${e}`)
    if (errors.length) failed = true
    else console.log(`${f}: ok`)
  }
  process.exit(failed ? 1 : 0)
}
