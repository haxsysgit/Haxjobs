// Plan 043: the real trial found that Hax saved a first strategy draft but did not link it into discovery.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

test('the discovery skill says to link the first strategy draft before presenting it', () => {
  const skill = read('.agents/skills/discovery/SKILL.md')
  assert.match(skill, /Immediately call `discovery_strategy`/)
  assert.match(skill, /even though the strategy is still a draft/)
  assert.equal(read('.claude/skills/discovery/SKILL.md'), skill)
})
