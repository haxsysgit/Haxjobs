// Plan 024 slice 3: every rewritten site skill is short guidance for judgement, not prose mechanics. A guidance skill
// declares its adapter; the history lives in hj/sites/<platform>.proven.json, not in the skill.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadRegistry } from '../../../hj/lib/sites.mjs'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const SKILLS = join(ROOT, '.agents', 'skills')
const registry = loadRegistry()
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

const HUMAN = [
  'site-indeed-apply', 'site-linkedin-apply', 'site-indeed-browse', 'site-linkedin-browse',
  'site-linkedin-connect', 'site-linkedin-message', 'site-linkedin-people', 'site-glassdoor-browse',
]

test('024: the human-mode skills are guidance under 2,000 characters', () => {
  const apply = new Set(['site-indeed-apply', 'site-linkedin-apply'])
  for (const name of HUMAN) {
    const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')
    assert.ok(text.length < 2000, `${name}: ${text.length} characters, over 2,000`)
    assert.match(text, /^## What this site never allows$/m, `${name} is missing the never-allows section`)
    assert.match(text, /^## What a strange page means$/m, `${name} is missing the strange-page section`)
    if (apply.has(name)) {
      assert.match(text, /^## When the adapter stops$/m, `${name} is missing the adapter-stops section`)
      assert.match(text, /^adapter: hj\/sites\/(indeed|linkedin)\.mjs$/m, `${name} has no adapter line`)
    } else {
      assert.match(text, /^## When the run stops$/m, `${name} is missing the run-stops section`)
    }
  }
})

test('024: every registry guidance skill is under 2,000 with its three sections', () => {
  const seen = new Set()
  for (const site of registry.sites ?? []) {
    for (const [action, a] of Object.entries(site.actions ?? {})) {
      if (action === 'watch') continue
      for (const name of a.skills ?? []) {
        if (seen.has(name)) continue
        seen.add(name)
        const text = readFileSync(join(SKILLS, name, 'SKILL.md'), 'utf8')
        assert.ok(text.length < 2000, `${name}: ${text.length} characters, over 2,000`)
        assert.match(text, /^## When the (adapter|run) stops$/m, `${name} is missing its stops section`)
        assert.match(text, /^## What this site never allows$/m, `${name} is missing the never-allows section`)
        assert.match(text, /^## What a strange page means$/m, `${name} is missing the strange-page section`)
        const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
        assert.doesNotMatch(front, /^proven:/m, `${name} still carries proven`)
      }
    }
  }
  assert.ok(seen.size >= 15, `${seen.size} registry guidance skills checked`)
})

test('038 S2: SmartRecruiters and Eploy skills carry the live AECOM and Anabas lessons', () => {
  const sr = readFileSync(join(SKILLS, 'site-smartrecruiters-apply', 'SKILL.md'), 'utf8')
  for (const needle of ['Preliminary questions', '/screening', '33 fields', 'no_page', 'unlisted-references', 'Government-entity relatives', 'autocomplete', 'feedback survey', 'preference/pay.on_forms']) assert.ok(sr.includes(needle), `SmartRecruiters skill is missing "${needle}"`)
  const ep = readFileSync(join(SKILLS, 'site-eploy-apply', 'SKILL.md'), 'utf8')
  for (const needle of ['no_page', 'Google', 'Your Application', 'Equality, Diversity and Inclusion', 'Qualifications', 'profile CV', 'truth declaration', 'application-complete.aspx', 'Monitoring']) assert.ok(ep.includes(needle), `Eploy skill is missing "${needle}"`)
})
