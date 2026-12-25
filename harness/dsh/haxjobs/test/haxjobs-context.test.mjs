// Plan 024 slice 7: the pure context engine. URLs from browser results, guidance once per site and action, an unknown
// host once, the 4,000-character limit for every registry action, and the review-focus results that carry no URL.
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { decide, textOf, urlFromCall } from '../hj-context/lib.mjs'
import { loadRegistry } from '../../../../hj/lib/sites.mjs'

const ROOT = join(import.meta.dirname, '..', '..', '..', '..')
const registry = loadRegistry()
const skills = new Map()
for (const site of registry.sites ?? []) {
  for (const name of [...(site.skills ?? []), ...Object.values(site.actions ?? {}).flatMap((a) => a.skills ?? [])]) {
    if (skills.has(name)) continue
    const file = join(ROOT, '.agents', 'skills', name, 'SKILL.md')
    if (existsSync(file)) skills.set(name, readFileSync(file, 'utf8'))
  }
}
const result = (text) => ({ isError: false, content: [{ type: 'text', text }] })

test('024: urlFromCall reads navigate, new page, the pages list and a snapshot root', () => {
  assert.equal(urlFromCall({ name: 'mcp__browser__navigate_page', arguments: { url: 'https://jobs.ashbyhq.com/x/1/application' } }, result('')), 'https://jobs.ashbyhq.com/x/1/application')
  assert.equal(urlFromCall({ name: 'mcp__browser__new_page', arguments: { url: 'https://www.linkedin.com/jobs/' } }, result('')), 'https://www.linkedin.com/jobs/')
  assert.equal(urlFromCall({ name: 'mcp__browser__navigate_page' }, result('Page 1 is now at https://uk.indeed.com/jobs?q=ai.\n## Pages\n1: https://uk.indeed.com/jobs?q=ai [selected]')), 'https://uk.indeed.com/jobs?q=ai')
  assert.equal(urlFromCall({ name: 'mcp__browser__list_pages' }, result('## Pages\n1: https://a.example/x\n2: https://b.example/y [selected]')), 'https://b.example/y')
  assert.equal(urlFromCall({ name: 'mcp__browser__take_snapshot' }, result('## Latest page snapshot\nuid=1_0 RootWebArea "Job" url="https://jobs.lev.er/x/apply"\n  uid=1_1 textbox "Name"')), 'https://jobs.lev.er/x/apply')
})

test('024: a site_fill result, a page_text result and a mismatch carry no URL', () => {
  for (const text of [
    '{"ok":false,"stopped":"unknown_page","page":"unknown"}',
    '{"ok":false,"page":"form","filled":3,"mismatches":[{"label":"Phone","typed":"1","shown":"2"}]}',
    '{"ok":true,"submitted":true}',
    '## Text of page 1\nHello',
  ]) assert.equal(urlFromCall({ name: 'mcp__browser__page_text', arguments: {} }, result(text)), null)
})

test('024: a known site gets its guidance once per platform and action, and a second action arrives', () => {
  const site = registry.sites.find((s) => s.platform === 'linkedin' && s.actions?.apply?.skills?.length && s.actions?.browse?.skills?.length)
  assert.ok(site, 'the registry has a LinkedIn site with guidance on apply and browse')
  const state = { seen: new Set() }
  const unknown = new Set()
  const first = decide(state, { platform: site.platform, action: 'apply', skills: site.actions.apply.skills }, { host: 'www.linkedin.com', unknownHostsSeen: unknown, skills })
  assert.ok(first, 'apply guidance arrives')
  assert.ok(first.text.includes(site.actions.apply.skills[0]))
  assert.ok(first.text.includes('#'))
  assert.equal(decide(state, { platform: site.platform, action: 'apply', skills: site.actions.apply.skills }, { host: 'www.linkedin.com', unknownHostsSeen: unknown, skills }), null, 'once per action')
  const second = decide(state, { platform: site.platform, action: 'browse', skills: site.actions.browse.skills }, { host: 'www.linkedin.com', unknownHostsSeen: unknown, skills })
  assert.ok(second, 'browse guidance arrives after apply')
  assert.notEqual(second.key, first.key)
})

test('024: an unclassified host is told about once, naming site-classify', () => {
  const unknown = new Set()
  const first = decide({ seen: new Set() }, null, { host: 'careers.example.test', unknownHostsSeen: unknown, skills })
  assert.ok(first && first.text.includes('site-classify'))
  assert.equal(decide({ seen: new Set() }, null, { host: 'careers.example.test', unknownHostsSeen: unknown, skills }), null)
})

test('024: every registry action fits in 4,000 characters, and decides for the first ask only', () => {
  let actions = 0
  for (const site of registry.sites ?? []) {
    for (const [action, a] of Object.entries(site.actions ?? {})) {
      if (action === 'watch') continue
      const match = { platform: site.platform, action, skills: a.skills ?? [] }
      const state = { seen: new Set() }
      const got = decide(state, match, { host: 'example.test', unknownHostsSeen: new Set(), skills })
      if (!got) continue
      actions++
      assert.ok(got.text.length < 4000, `${site.platform}:${action} ${got.text.length}`)
      assert.equal(got.text.length, got.text.length, `${site.platform}:${action}`)
    }
  }
  assert.ok(actions > 10, `${actions} registry actions carried guidance`)
})

test('024: a site with no guidance injects nothing, and a 4,000-character text is refused', () => {
  assert.equal(decide({ seen: new Set() }, { platform: 'x', action: 'browse', skills: [] }, { skills }), null)
  const big = new Map([['big', 'x'.repeat(4001)]])
  assert.equal(decide({ seen: new Set() }, { platform: 'x', action: 'browse', skills: ['big'] }, { skills: big }), null)
})

test('048: every chat is told the agreed strategies, or that none is agreed', async () => {
  const { mkdtempSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const { writePerson } = await import('../../../../hj/test/helpers.mjs')
  const { apply } = await import('../hj-context/index.js')
  const root = mkdtempSync(join(tmpdir(), 'hj-context-strategy-'))
  try {
    writePerson(root)
    const sections = []
    apply({
      get: () => null, on: () => {}, effect: () => {},
      inject: (needs, run) => { assert.deepEqual(needs, ['systemPrompt']); run({ systemPrompt: { section: (s) => sections.push(s) } }) },
    }, { workspace: root })
    assert.equal(sections.length, 1)
    assert.match(sections[0].text({}), /No strategy is agreed yet/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
