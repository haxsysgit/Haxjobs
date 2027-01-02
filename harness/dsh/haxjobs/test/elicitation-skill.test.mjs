// Plan 043: the real trial found that Hax saved a first strategy draft but did not link it into elicitation.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..')
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

test('the elicitation skill says to link the first strategy draft before presenting it', () => {
  const skill = read('skills/elicitation/SKILL.md')
  assert.match(skill, /Immediately call `elicitation_strategy`/)
  assert.match(skill, /even though the strategy is still a draft/)
  assert.match(skill, /do not search job boards, employer careers pages, watch feeds or outside sources/i)
  assert.equal(existsSync(join(ROOT, '.claude', 'skills', 'elicitation')), false, 'a Hax skill is not in the developer catalog')
})
