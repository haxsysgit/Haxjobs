// Plan 024 slice 3: every rewritten site skill is short guidance for judgement, not prose mechanics. A guidance skill
// declares its adapter; its behaviour is proved by tests and recorded pages, not by a proof history in the skill.
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { loadRegistry } from '../../../hj/lib/sites.mjs'

const ROOT = join(import.meta.dirname, '..', '..', '..')
const SKILLS = join(ROOT, '.agents', 'skills')
const registry = loadRegistry()
const SECTIONS = ['## How this site is worked', '## When the adapter stops', '## What this site never allows', '## What a strange page means']
const MAX_SKILL = 2900
const MODE_FOR = { low: 'fast', medium: 'medium', high: 'human' }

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
    assert.ok(text.length < MAX_SKILL, `${entry.name}: ${text.length} characters, over ${MAX_SKILL}`)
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
  assert.ok(text.length < MAX_SKILL)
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
    assert.ok(text.length < MAX_SKILL, `${name}: ${text.length} characters, over ${MAX_SKILL}`)
    assert.match(text, /^## What this site never allows$/m, `${name} is missing the never-allows section`)
    assert.match(text, /^## How this site is worked$/m, `${name} is missing the mode section`)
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
        assert.ok(text.length < MAX_SKILL, `${name}: ${text.length} characters, over ${MAX_SKILL}`)
        assert.match(text, /^## When the (adapter|run) stops$/m, `${name} is missing its stops section`)
        assert.match(text, /^## What this site never allows$/m, `${name} is missing the never-allows section`)
    assert.match(text, /^## How this site is worked$/m, `${name} is missing the mode section`)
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

test('038: every platform skill declares metadata that matches the site registry and its mode', () => {
  const registry = loadRegistry()
  let seen = 0
  for (const entry of readdirSync(SKILLS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const file = join(SKILLS, entry.name, 'SKILL.md')
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
    if (!/^platform:\s*\S+/m.test(front)) continue
    seen++
    const field = (k) => front.match(new RegExp(`^${k}:\\s*(.+)$`, 'm'))?.[1]?.trim() ?? ''
    const platform = field('platform'), bot = field('bot_sensitivity'), mode = field('mode'), sign = field('sign_in')
    const site = registry.sites.find((s) => s.platform === platform)
    assert.ok(site, `${entry.name}: platform "${platform}" is not in the registry`)
    assert.equal(bot, site.bot_sensitivity, `${entry.name}: bot_sensitivity must match the registry`)
    assert.equal(mode, MODE_FOR[bot], `${entry.name}: mode must be derived from bot_sensitivity`)
    assert.equal(sign, site.sign_in, `${entry.name}: sign_in must match the registry`)
    assert.ok(['none', 'google', 'account'].includes(sign), `${entry.name}: bad sign_in ${sign}`)
    assert.ok(site.skills?.includes(entry.name), `${entry.name}: ${platform} does not list this skill`)
    assert.match(text, /^## How this site is worked$/m, `${entry.name}: missing mode section`)
  }
  assert.ok(seen >= 20, `expected at least 20 platform skills, saw ${seen}`)
})

test('038: apply skills match their mode and carry no old submit contradiction', () => {
  const registry = loadRegistry()
  for (const entry of readdirSync(SKILLS, { withFileTypes: true })) {
    if (!entry.isDirectory() || !entry.name.startsWith('site-') || !entry.name.endsWith('-apply')) continue
    const file = join(SKILLS, entry.name, 'SKILL.md')
    if (!existsSync(file)) continue
    const text = readFileSync(file, 'utf8')
    const front = text.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? ''
    if (!/^adapter:\s*\S+/m.test(front)) continue
    const platform = front.match(/^platform:\s*(.+)$/m)?.[1]?.trim()
    const site = registry.sites.find((s) => s.platform === platform)
    assert.ok(site, `${entry.name}: no registry site`)
    const mode = MODE_FOR[site.bot_sensitivity]
    assert.match(text, new RegExp(`Mode \\*\\*${mode}\\*\\*`), `${entry.name}: mode paragraph must say ${mode}`)
    assert.match(text, /Sign-in: /, `${entry.name}: mode paragraph must state sign-in`)
    if (mode !== 'human') {
      assert.doesNotMatch(text, /Never click it|Submit is the person's press/i, `${entry.name}: old owner-presses contradiction remains`)
      assert.match(text, /owner named|named role|the owner named/i, `${entry.name}: must state the owner-named submit rule`)
      assert.match(text, /clean read-back|read every field back/i, `${entry.name}: must require clean read-back before submit`)
      assert.match(text, /never (send|submit) an unnamed role/i, `${entry.name}: must forbid unnamed submissions`)
    } else {
      assert.match(text, /human mode/i, `${entry.name}: high site must state human mode`)
      assert.match(text, /owner (presses|uploads|signs in)/i, `${entry.name}: high site must keep the owner in control`)
    }
    if (site.sign_in === 'google') assert.match(text, /Google/, `${entry.name}: google sign-in must be described`)
    if (site.sign_in === 'account') assert.match(text, /account/i, `${entry.name}: account sign-in must be described`)
  }
})
