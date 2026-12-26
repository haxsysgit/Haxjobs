// Plan 023 slice 1: every site has exact matches and its skills by action, and the registry check refuses anything else.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { checkRegistry } from '../../campaign/bin/lib/sources.mjs'

const ROOT = resolve(import.meta.dirname, '..', '..')
const REG = JSON.parse(readFileSync(join(ROOT, 'hj', 'data', 'sites', 'registry.json'), 'utf8'))
const SKILLS = readdirSync(join(ROOT, '.agents', 'skills'))
const ACTIONS = ['browse', 'apply', 'watch', 'connect', 'people', 'message', 'profile']
const copy = () => structuredClone(REG)

test('023: every site has a match list of host globs, and no prose', () => {
  assert.ok(Array.isArray(REG.sites) && REG.sites.length > 0)
  for (const s of REG.sites) {
    assert.ok(Array.isArray(s.match) && (s.match.length || s.employer_only === true), `${s.platform}: no match`)
    for (const m of s.match) {
      assert.equal(typeof m.host, 'string', `${s.platform}: a match host must be a string`)
      assert.ok(m.host.trim(), `${s.platform}: an empty match host`)
      assert.doesNotMatch(m.host, /\s|<|>/, `${s.platform}: "${m.host}" is prose, not a host glob`)
      if (m.path !== undefined) assert.match(m.path, /^\//, `${s.platform}: a match path must start with /`)
    }
  }
})

test('023: every skill a site lists is in one of its actions, and the action names are the seven', () => {
  for (const s of REG.sites) {
    for (const a of Object.keys(s.actions ?? {})) assert.ok(ACTIONS.includes(a), `${s.platform}: action ${a} is not one of ${ACTIONS.join(', ')}`)
    if (!s.skills?.length) continue
    const inActions = new Set(Object.values(s.actions ?? {}).flatMap((a) => a.skills ?? []))
    for (const skill of s.skills) assert.ok(inActions.has(skill), `${s.platform}: skill ${skill} is in skills but in no action`)
  }
})

test('023: the default action exists in the actions, for every site with actions', () => {
  for (const s of REG.sites) {
    if (!s.actions) continue
    assert.ok(s.default_action, `${s.platform}: no default_action`)
    assert.ok(s.actions[s.default_action], `${s.platform}: default_action ${s.default_action} has no entry in actions`)
  }
})

test('023: the shipped registry passes the check', () => {
  assert.deepEqual(checkRegistry(REG, SKILLS), [])
})

test('023: the check names a prose match, a missing match, a lost skill, a bad action and a bad default', () => {
  const prose = copy()
  prose.sites[0].match = [{ host: 'careers pages served by Teamtailor' }]
  assert.match(checkRegistry(prose, SKILLS).join('\n'), /: match "careers pages served by Teamtailor" is not a host glob/)

  const missing = copy()
  delete missing.sites[0].match
  assert.match(checkRegistry(missing, SKILLS).join('\n'), /: no match/)

  const lost = copy()
  const withSkills = lost.sites.find((s) => s.skills?.length && s.actions)
  const skill = withSkills.skills[0]
  for (const a of Object.values(withSkills.actions)) a.skills = (a.skills ?? []).filter((x) => x !== skill)
  assert.match(checkRegistry(lost, SKILLS).join('\n'), new RegExp(`: skill ${skill} is in skills but in no action`))

  const badAction = copy()
  const firstWithActions = badAction.sites.find((s) => s.actions)
  firstWithActions.actions.browsex = { skills: [] }
  assert.match(checkRegistry(badAction, SKILLS).join('\n'), /: action browsex is not one of/)

  const badDefault = copy()
  const secondWithActions = badDefault.sites.find((s) => s.actions)
  secondWithActions.default_action = 'nope'
  assert.match(checkRegistry(badDefault, SKILLS).join('\n'), /: default_action nope has no entry in actions/)
})
