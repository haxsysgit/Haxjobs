// Plan 043: the voice rules and few-shot examples exist, are bound to Hax, and keep the generic assistant out.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

test('the voice guide has rules and paired examples, and is a shipped Hax skill', () => {
  const guide = read('skills/hax-voice/SKILL.md')
  assert.match(guide, /Action before questions/)
  assert.match(guide, /Transparency is law/)
  assert.match(guide, /No generic assistant voice/)
  assert.match(guide, /Bad:/)
  assert.match(guide, /Good:/)
  assert.match(guide, /I did not check that/)
  assert.match(guide, /I am applying for/)
  assert.match(guide, /Avoid stock openings and closings/)
  assert.match(guide, /Thank you for considering my application/)
  assert.equal(existsSync(join(ROOT, '.claude', 'skills', 'hax-voice')), false, 'a Hax skill is not in the developer catalog')
})

test('Hax loads the voice skill for writing and chat, and keeps the elicitation skill', () => {
  const persona = read('harness/dsh/hax/persona.md')
  assert.match(persona, /load the `hax-voice` skill/)
  assert.match(persona, /load the `elicitation` skill/)
  const patch = read('harness/dsh/hax/cordis.patch.yml')
  assert.match(patch, /load the `hax-voice` skill/)
  assert.match(patch, /load the `elicitation` skill/)
})
