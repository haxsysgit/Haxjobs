// Plan 024 slice 3: every rewritten site skill is short guidance for judgement, not prose mechanics. A guidance skill
// declares its adapter; the history lives in hj/sites/<platform>.proven.json, not in the skill.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const SKILLS = join(ROOT, '.agents', 'skills')
const SECTIONS = ['## When the adapter stops', '## What this site never allows', '## What a strange page means']

test('024: guidance skills are under 2,000 characters, keep the three sections, and have no proven history', () => {
  let guidance = 0
  for (const entry of readdirSync(SKILLS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(SKILLS, entry.name, 'SKILL.md')
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
    if (!/^adapter:\s*\S+/m.test(front)) continue
    guidance++
    assert.ok(text.length < 2000, `${entry.name}: ${text.length} characters, over 2,000`)
    assert.doesNotMatch(front, /^proven:/m, `${entry.name} still carries proven in its frontmatter`)
    for (const section of SECTIONS) assert.ok(text.includes(section), `${entry.name} is missing "${section}"`)
    const adapter = front.match(/^adapter:\s*(.+)$/m)[1].trim()
    assert.ok(existsSync(join(ROOT, adapter)), `${entry.name} names a missing adapter: ${adapter}`)
  }
  assert.ok(guidance >= 1, 'at least the Eploy guidance exists')
})

test('024: the Eploy guidance declares its adapter and is short', () => {
  const text = readFileSync(join(SKILLS, 'site-eploy-apply', 'SKILL.md'), 'utf8')
  assert.match(text, /^adapter: hj\/sites\/eploy\.mjs$/m)
  assert.ok(text.length < 2000)
  for (const section of SECTIONS) assert.ok(text.includes(section))
})
