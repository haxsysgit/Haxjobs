#!/usr/bin/env node
// Lint campaign text before it is staged: `node campaign/bin/lint.mjs <files>`.
// Exits 1 on any error. `--test` runs the self-check.
// Text gates in ./lib/text.ts; contact values and banned entities in campaign/surfaces/policy.json.
// Citations are checked against the applicant model (Plan 010): every `<!-- claims: path ... -->` names model
// paths that exist and may go out, never a form-only value, and every technology a cited sentence names is a skill
// of a path it cites (hj/model/lib/cites.mjs). Self-contained since 2026-11-03 (Plan 003).
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  countEmDash, findAmericanisms, findBannedWords, hasEmoji, isYearToken,
} from './lib/text.ts'
import { allowedNumbers } from '../../hj/model/lib/objects.mjs'
import { checkCitations } from '../../hj/model/lib/cites.mjs'
import { checkBank } from '../../hj/model/lib/bank.mjs'
import { reviewProblems } from './lib/review.mjs'
import { readAutomation } from '../../hj/lib/automation.mjs'

// Plan 021: the linter is code and stays at the checkout's fixed place; the person folder it lints is an argument
// (`--root <person folder>`), because code and one person's data are no longer the same folder. Without it the repo's
// own pack is linted, as before.
const CODE = join(dirname(fileURLToPath(import.meta.url)), '../..')
const ARGS = process.argv.slice(2)
const AT_ROOT = ARGS.indexOf('--root')
const FILES = AT_ROOT < 0 ? ARGS : [...ARGS.slice(0, AT_ROOT), ...ARGS.slice(AT_ROOT + 2)]
const root = ARGS.includes('--test') || AT_ROOT < 0 ? CODE : resolve(ARGS[AT_ROOT + 1])
const manifest = JSON.parse(readFileSync(join(root, 'hax.person.json'), 'utf8'))
const model = JSON.parse(readFileSync(join(root, manifest.paths.applicant_model), 'utf8'))
if (model.schema !== 'hax.model/3') throw new Error(`${manifest.paths.applicant_model} is not a built model (hax.model/3); run hj model build or hj model migrate`)
const policy = JSON.parse(readFileSync(join(root, manifest.paths.policy ?? 'campaign/surfaces/policy.json'), 'utf8'))
const RETIRED_EMAILS = policy.retired_emails
const NEVER_REINTRODUCE = policy.never_reintroduce
// Shared knowledge stays with the code: the technology names are the same for every person.
const TECHNOLOGIES = JSON.parse(readFileSync(join(CODE, 'hj/model/schema/technologies.json'), 'utf8')).names
// Old claim ids (before Plan 010, 2026-11-15) are named with their paths, so a stale draft says what to write.
const RENAMES = join(root, 'model/renames.json')
const renames = existsSync(RENAMES) ? JSON.parse(readFileSync(RENAMES, 'utf8')) : {}
const renamed = { ...Object.fromEntries(Object.entries(renames.claims ?? {}).map(([o, n]) => [o, renames.claims_to_paths?.[n] ?? n])), ...(renames.claims_to_paths ?? {}) }

// Numbers may only repeat what a usable value says.
const NUMBERS = allowedNumbers(model)
const FORM_NUMBERS = allowedNumbers(model, { formOnly: true })
// The right-to-work end date is person data, not a fixed year in code. Read it from the built model and match only
// that date in prose; a missing date means this check does not run.
const RTW_UNTIL = model.objects?.['person/right-to-work']?.values?.valid_until
const RTW_END_RE = (() => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(RTW_UNTIL ?? ''))
  if (!m) return null
  const year = m[1], month = Number(m[2])
  const names = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
  const full = names[month - 1], short = full?.slice(0, 3)
  const parts = []
  if (full) parts.push(`(?:${full}|${short})\\.?\\s+${year}`)
  parts.push(`${year}-${m[2]}-${m[3]}`)
  return new RegExp(parts.join('|'), 'i')
})()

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
  return /(?:^|[\\/])campaign[\\/]applications[\\/]/.test(String(path))
}

/** A role's form-answer file holds answers to form fields, where a form-only value is allowed. */
export const isFormAnswers = (path) => /[\\/]answers\.md$/.test(String(path))

export function lint(text, { formAnswers = false, voice = false, cover = false, voiceRules = undefined } = {}) {
  const cited = checkCitations(text, model, { technologies: TECHNOLOGIES, renamed })
  const errors = formAnswers ? cited.errors.filter((e) => !/ is form_only: /.test(e)) : [...cited.errors]
  const warnings = [...cited.warnings]
  if (formAnswers) for (const e of cited.errors) if (/ is form_only: /.test(e)) warnings.push(`${e.split(' is form_only')[0]} is form_only: fine in a form field, never in prose`)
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
  if (/\bvisa\b/i.test(body)) errors.push('visa: write "full right to work in the UK" (DECISIONS §2)')
  // The right-to-work end date is inner model information: only a form field that asks for it gets it. The date is
  // read from the person's model above, never hardcoded for one person.
  if (RTW_END_RE && RTW_END_RE.test(body)) {
    (formAnswers ? warnings : errors).push('right-to-work end date: write "full right to work in the UK"; the date goes only into a field that asks for it (person rules, Right to work)')
  }
  for (const e of openerProblems(body)) errors.push(e)
  // "a, not b" (owner, 2026-11-07: "this kind of sentences is the kind that should be banned. it's a prime giveaway of ai
  // speak"). Say the positive thing and stop; a needed contrast gets its own sentence (Plan 020: Hax wrote one that passed).
  if (voiceRules?.contrast !== false) for (const m of body.matchAll(/[^.!?\n]*,\s+not\s+(?:a|an|the|just|only|some)?\s*[A-Za-z][^.!?,;:\n]{0,60}[.!?]/g)) {
    errors.push(`"a, not b" contrast ("${m[0].trim().slice(-70)}"): say the positive thing and stop (person rules, Voice)`)
  }
  if (/£\s?\d/.test(body)) errors.push('salary figure: never state a number (targeting §2)')
  if (voice) for (const e of voiceProblems(body, { cover, rules: voiceRules })) { if (/\(warning\)/.test(e)) warnings.push(e); else errors.push(e) }
  // A phone number is a form answer; it is allowed in answers.md and refused in prose.
  if (!formAnswers) for (const m of body.matchAll(/\+?\d[\d ()-]{8,}\d/g)) {
    if (m[0].replace(/\D/g, '').length >= 10) errors.push(`looks like a phone number: ${m[0]}`)
  }
  // Free-standing numbers only: skip list markers ("7. Docker"); citations sit in comments, removed above.
  const prose = body.replace(/^\s*\d+[.)]\s+/gm, '')
  for (const [n] of prose.matchAll(/(?<![\w.])\d+(?:[.,]\d+)?/g)) {
    if (!isYearToken(n) && !(formAnswers ? FORM_NUMBERS : NUMBERS).has(n)) errors.push(`number not in any usable value: ${n}`)
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}

// Message openers (owner, 2026-11-23: "they all start with hi name, i was going through my connections ... did you think
// of what the person would think when they see such messa?"). The first line is the inbox preview: it carries the
// reason to answer, never how the person was found, and no two messages in one file open the same way.
export function openerProblems(body) {
  const out = []
  const openers = []
  const text = String(body ?? '')
  if (/^(?:Hi|Hello|Hey)\s+[^,\n]{0,40},?$/.test(text.trim())) {
    out.push('generic opener: a greeting with no reason to answer')
  }
  const generic = [
    [/^(?:I|I've|I have)\s+(?:just\s+)?(?:wanted|would like|'d love|would love)\s+to\s+(?:reach out|connect|chat|learn more|say hello)\b/i, 'an empty wish to connect'],
    [/^(?:I\s+(?:was\s+|am\s+)?(?:going|looking|scrolling|went|go|look)\s+(?:through|thru|over)|I\s+came\s+across|I\s+saw|I\s+stumbled\s+(?:up)?on|I\s+found)\s+(?:your|ur)\s+(?:profile|linkedin|page|background)\b/i, 'reads like a template'],
    [/^(?:I\s+(?:was\s+|am\s+)?(?:impressed|blown away)\s+by\s+your|I(?:'ve| have)\s+been\s+following\s+your|I(?:'m| am)\s+a\s+(?:big\s+)?fan|love\s+your\s+work|admire\s+your\s+work)\b/i, 'flattery without a fact'],
    [/^(?:Hope\s+(?:this|that)\s+(?:message\s+|email\s+)?finds\s+you|Hope\s+you(?:'re|\s+are)\s+well|I\s+hope\s+(?:this|you))\b/i, 'a filler greeting'],
    [/^(?:Quick question|Just a quick question|Can I pick your brain|Would you be open to|Do you have any (?:openings?|roles?|vacancies?)|Any (?:openings?|roles?|opportunities?))\b/i, 'a vague ask with no reason for this person'],
    [/^(?:I(?:'m| am)\s+(?:reaching out|getting in touch)|I\s+wanted\s+to\s+reach out|Reaching out)\b/i, 'says only that you are reaching out'],
    [/^(?:My name is|I am a|I'm a)\b/i, 'introduces the sender instead of the reason this person would answer'],
  ]
  for (const m of body.matchAll(/^(?:Hi|Hello|Hey)\s+[^,\n]{1,40},\s*(.+)$/gim)) {
    const first = m[1].trim()
    if (/^(?:I|I've|I have)\s+(?:was\s+|went\s+|been\s+)?(?:going|looking|scrolling|went|go|look)\s+(?:through|thru|over)\b/i.test(first)) {
      out.push(`opener says how they were found ("${first.split(/\s+/).slice(0, 7).join(' ')} ..."): open on why they would answer`)
    }
    for (const [re, why] of generic) {
      if (re.test(first)) out.push(`generic opener ("${first.split(/\s+/).slice(0, 8).join(' ')} ..."): ${why}; write the first line for this person`)
    }
    openers.push(first.toLowerCase().replace(/[^a-z' ]/g, '').split(/\s+/).slice(0, 4).join(' '))
  }
  if (!openers.length) {
    const first = text.trim().split(/\n+/)[0]?.trim() ?? ''
    if (first && !/^(?:Hi|Hello|Hey)\b/i.test(first)) {
      for (const [re, why] of generic) if (re.test(first)) out.push(`generic opener ("${first.split(/\s+/).slice(0, 8).join(' ')} ..."): ${why}; write the first line for this person`)
    }
  }
  const seen = new Map()
  for (const o of openers) seen.set(o, (seen.get(o) ?? 0) + 1)
  for (const [o, n] of seen) if (n > 1 && o.split(' ').length >= 3) out.push(`${n} messages open the same way ("${o} ..."): each opener is written for its person`)
  return out
}

import { voiceProblems } from './lib/voice.mjs'

function selfTest() {
  const bad = lint('I am passionate about optimization — 37% faster. My visa, £50k, +44 7700 900123. Full right to work until October 2028. <!-- claims: zz/99 person/contact.phone -->')
  for (const want of ['banned word', 'American spelling', 'em dash', 'visa', 'salary', 'phone', 'unknown path: zz/99', 'person/contact.phone is form_only', 'number not in any usable value: 37', 'right-to-work end date']) {
    assert.ok(bad.errors.some((e) => e.includes(want)), `missing error: ${want}`)
  }
  // A role file's owner section is not outgoing text, and both linters must agree on that.
  const good = 'I built the whole system the pharmacy used, from 2024. <!-- claims: achievement/vigilis-operations-system#whole-system -->'
  const role = `${good}\n\n## Questions for owner\n\n- Pay band £50k, score 72\n`
  assert.deepEqual(lint(outgoingText(role)).errors, [])
  assert.ok(lint(role).errors.some((e) => e.includes('salary')), 'without the cut the owner note trips the salary rule')
  assert.equal(isRoleFile('C:/x/campaign/applications/2026-11-05-acme-role/answers.md'), true)
  assert.equal(isRoleFile('C:/x/campaign/surfaces/linkedin/packs/a.md'), false)
  // POSIX and relative paths too (2026-11-18): agents call lint with campaign/applications/... from the root.
  assert.equal(isRoleFile('/srv/x/HJharness/campaign/applications/2026-11-05-acme-role/cv.md'), true)
  assert.equal(isRoleFile('campaign/applications/2026-11-05-acme-role/cv.md'), true)
  assert.equal(isRoleFile('campaign/surfaces/linkedin/packs/a.md'), false)
  assert.deepEqual(lint(good).errors, [])
  assert.deepEqual(lint('I built it. <!-- claims: vigilis.04 -->').errors, ['old claim id: vigilis.04 is now achievement/vigilis-operations-system#whole-system'])
  assert.deepEqual(lint('I built it. <!-- claims: v04 -->').errors, ['old claim id: v04 is now achievement/vigilis-operations-system#whole-system'])
  assert.ok(lint('Expiry work. <!-- claims: achievement/vigilis-operations-system#expiry -->').warnings.length === 1)
  assert.ok(lint('Built on Kubernetes. <!-- claims: achievement/vigilis-operations-system#whole-system -->').errors.some((e) => e.includes('Kubernetes')))
  assert.ok(lint('Built on FastAPI. <!-- claims: achievement/vigilis-operations-system#core-stack -->').errors.length === 0)
  assert.ok(lint('Pharmacy work. <!-- claims: project/pharmax -->').errors.some((e) => e.includes('history_only')))
  assert.deepEqual(lint('Mobile. <!-- claims: person/contact.phone.type -->', { formAnswers: true }).errors, [])
  assert.ok(lint('Hi Sam, I was going through my connections and saw your work.').errors.some((e) => e.includes('how they were found')))
  assert.ok(lint('Hi Sam, I came across your profile and would love to connect. We are hiring.').errors.some((e) => e.includes('generic opener')))
  assert.ok(lint('Hi Sam, Hope this finds you well. Are you hiring?').errors.some((e) => e.includes('generic opener')))
  assert.ok(lint('Hi Sam,').errors.some((e) => e.includes('generic opener')))
  assert.ok(lint('Hi Sam, are you hiring for the agents team?\n\nHi Jo, are you hiring for the data team?').errors.some((e) => e.includes('open the same way')))
  assert.ok(!lint('Hi Sam, how do you test your review agents?\n\nHi Jo, is Seccl hiring engineers?').errors.some((e) => /opener|open the same/.test(e)))
  assert.ok(lint('A bad turn is broken code someone has to live with, not a poor sentence.').errors.some((e) => e.includes('"a, not b"')))
  assert.ok(lint('I build AI systems that do a job, not demos.').errors.some((e) => e.includes('"a, not b"')))
  assert.ok(!lint('I did not stop there. Whether or not it ships, I test it.').errors.some((e) => e.includes('"a, not b"')))
  const voice = (t, o = {}) => { const r = lint(t, { voice: true, ...o }); return [...r.errors, ...r.warnings].join('\n') }
  assert.match(voice('I built it from August to November.'), /timing/)
  assert.match(voice('I built it for three months.'), /timing/)
  assert.match(voice("I'm excited to apply."), /wind-up/)
  assert.match(voice('I am a Graduate.'), /age or degree/)
  assert.match(voice('## Why us\n\nI have full right to work in the UK.'), /right to work/)
  assert.doesNotMatch(voice('## Do you need sponsorship?\n\nI have full right to work in the UK.'), /right to work/)
  assert.match(voice('I built it, tested it, and shipped it.'), /three-part ending/)
  assert.match(voice('I built it with these:\n- one\n- two'), /colon list/)
  assert.match(voice('word '.repeat(260), { cover: true }), /cover shape/)
  assert.match(voice('I built ' + 'a very long sentence with many words '.repeat(8) + '.'), /long sentence \(warning\)/)
  assert.match(voice('I built it. I tested it. I shipped it.'), /same opening \(warning\)/)
  console.log('lint self-test ok')
}

if (process.argv[2] === '--test') {
  selfTest()
} else {
  const files = FILES
  if (!files.length) {
    console.error('usage: node campaign/bin/lint.mjs [--root <person folder>] <file>... | --test')
    process.exit(2)
  }
  // A bank that holds a value of the person's, or cites a path that is not there, stops every lint, because a
  // draft built from it could carry a fact the model does not hold.
  const AUTO = readAutomation(root)
  const BANK = join(root, manifest.paths.answer_bank)
  const bankProblems = existsSync(BANK) ? checkBank(JSON.parse(readFileSync(BANK, 'utf8')), model) : []
  for (const p of bankProblems) console.log(`${manifest.paths.answer_bank}: ERROR: ${p}`)
  let failed = bankProblems.length > 0
  for (const f of files) {
    const source = readFileSync(f, 'utf8')
    const voiceFile = /(?:answers|cover|outreach)\.md$/.test(basename(f))
    const voiceOn = AUTO.voice.enabled && voiceFile
    const { errors, warnings } = lint(isRoleFile(f) ? outgoingText(source) : source, { formAnswers: isFormAnswers(f), voice: voiceOn, cover: voiceOn && /cover\.md$/.test(basename(f)), voiceRules: AUTO.voice })
    // Plan 013.5 H: a public piece needs a passing fresh-context review of its current text (person rules 21).
    errors.push(...reviewProblems(f, source))
    for (const w of warnings) console.log(`${f}: warn: ${w}`)
    for (const e of errors) console.log(`${f}: ERROR: ${e}`)
    if (errors.length) failed = true
    else console.log(`${f}: ok`)
  }
  process.exit(failed ? 1 : 0)
}
