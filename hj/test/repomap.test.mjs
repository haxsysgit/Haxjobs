// Repo map that keeps itself true (owner, 2026-12-01, of the Plan 013.5 J map: "this is useless and will drift very
// fast and become stale ... it will drift very quickly unless we set up a proper manager in the haxjobs system").
// Intent lives in repo-map.json; everything the system declares is read from the code; hj map check names the drift.
// Written before hj/lib/repomap.mjs.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { mapFacts, mapProblems, renderMap, writeMap, checkMap, where } from '../lib/repomap.mjs'

const put = (root, rel, text) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text) }

function fixture(edit = (intent) => intent) {
  const root = mkdtempSync(join(tmpdir(), 'hj-map-'))
  put(root, 'AGENTS.md', '# rules\n')
  put(root, 'hax.person.json', '{}\n')
  put(root, 'build.mjs', "// writes Model.json\nwriteFileSync('Model.json', x)\n")
  put(root, 'Model.json', '{}\n')
  put(root, 'campaign/timeline.jsonl', '')
  put(root, 'campaign/bin/discover.mjs', '#!/usr/bin/env node\n// Watch tower: poll company job boards, report roles not seen before.\n')
  put(root, 'campaign/cv/ai.md', '# CV\n')
  put(root, 'hj/bin/hj.mjs', "if (cmd === 'ledger') { console.error('hj ledger was renamed hj timeline') }\nif (cmd === 'timeline') x()\nelse if (cmd === 'brief') y()\nelse if (cmd === 'map') z()\n")
  put(root, 'hj/bin/hj-mcp.mjs', "const TOOLS = [\n  {\n    name: 'brief',\n    description: 'Start here. One short call returns who Hax works for. More detail.',\n  },\n  {\n    name: 'map_where',\n    description: \"What a path is for, and whether it may be edited by hand.\",\n  },\n]\n")
  put(root, 'harness/browser/lib/tools.mjs', "export const TOOLS = [\n  tool('click', 'Click an element named by its uid. The cursor moves first.', ['pageId'], {}),\n  tool('compose', 'Type a message, read it back, then press the named Send. Nothing is sent on a mismatch.', ['pageId'], {}),\n]\n")
  put(root, '.agents/skills/fit/SKILL.md', '---\nname: fit\ndescription: Score one job posting against the applicant model. Use when the owner shares a job URL.\n---\n# fit\n')
  put(root, '.gitignore', '# Mail stays on this machine.\ncampaign/mail/\n# Packages.\nnode_modules/\n')
  const intent = edit({
    edit_kinds: { hand: 'edit by hand', code: 'code: tests first', generated: 'never by hand, rebuilt by', append: 'append only, through the command named', local: 'not in git: stays on this machine' },
    describe: ['', 'campaign'],
    skip: ['.gitignore'],
    paths: {
      'AGENTS.md': { what: 'the rules for every agent', edit: 'hand' },
      'hax.person.json': { what: 'the manifest', edit: 'hand' },
      'build.mjs': { what: 'the model build', edit: 'code' },
      'Model.json': { what: 'the built model', edit: 'generated', written_by: 'build.mjs' },
      'REPO-MAP.md': { what: 'this map as a page', edit: 'generated', written_by: 'hj/lib/repomap.mjs' },
      'repo-map.json': { what: 'the intent half of the map', edit: 'hand' },
      campaign: { what: 'the campaign', edit: 'hand' },
      hj: { what: 'the campaign tools', edit: 'code' },
      harness: { what: 'the browser', edit: 'code' },
      '.agents': { what: 'the skills', edit: 'hand' },
      'campaign/timeline.jsonl': { what: 'every event', edit: 'append', how: 'hj timeline add' },
      'campaign/bin': { what: 'the campaign scripts', edit: 'code' },
      'campaign/cv': { what: 'base CVs', edit: 'hand' },
      'campaign/mail': { what: 'mail records', edit: 'local' },
    },
    tasks: [{ task: 'Start', reads: 'hj brief', writes: 'campaign/timeline.jsonl' }],
  })
  put(root, 'repo-map.json', JSON.stringify(intent, null, 2))
  put(root, 'hj/lib/repomap.mjs', '// writes REPO-MAP.md\n')
  return root
}

test('facts come from the code: commands, MCP tools, browser tools, skills, scripts and what git keeps out', () => {
  const root = fixture()
  try {
    const f = mapFacts(root)
    assert.deepEqual(f.commands, ['brief', 'map', 'timeline'], 'a renamed command is left out')
    assert.deepEqual(f.mcpTools.map((t) => t.name), ['brief', 'map_where'])
    assert.equal(f.mcpTools[0].about, 'Start here.', 'the first sentence only')
    assert.deepEqual(f.browserTools.map((t) => t.name), ['click', 'compose'])
    assert.deepEqual(f.skills, [{ name: 'fit', about: 'Score one job posting against the applicant model.' }])
    assert.deepEqual(f.scripts, [{ path: 'campaign/bin/discover.mjs', about: 'Watch tower: poll company job boards, report roles not seen before.' }])
    assert.deepEqual(f.ignored.find((i) => i.pattern === 'campaign/mail/'), { pattern: 'campaign/mail/', why: 'Mail stays on this machine.' })
    assert.equal(f.ignored.find((i) => i.pattern === 'node_modules/').why, 'Packages.', 'a comment after a pattern starts a new reason')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a written map has no problems, and the page says it is generated', () => {
  const root = fixture()
  try {
    writeMap(root)
    const page = readFileSync(join(root, 'REPO-MAP.md'), 'utf8')
    assert.match(page, /generated by `hj map --write`/)
    assert.match(page, /\| `Model\.json` \| the built model \| never by hand, rebuilt by `build\.mjs` \|/)
    assert.match(page, /`compose`/, 'browser tools are listed from the code')
    assert.match(page, /\| `fit` \| Score one job posting/, 'skills are listed from their own files')
    assert.deepEqual(checkMap(root).problems, [])
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a new folder with no line is drift', () => {
  const root = fixture()
  try {
    put(root, 'campaign/agencies/blue-arrow.json', '{}')
    put(root, 'tools/x.mjs', '')
    const p = mapProblems(root)
    assert.ok(p.some((x) => /campaign\/agencies.*no line in repo-map\.json/.test(x)), p.join('\n'))
    assert.ok(p.some((x) => /^tools .*no line/.test(x) || /`tools`/.test(x)), p.join('\n'))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a line for a path that is gone is drift, but a local folder may be absent', () => {
  const root = fixture((i) => { i.paths['campaign/old-folder'] = { what: 'gone', edit: 'hand' }; return i })
  try {
    const p = mapProblems(root)
    assert.ok(p.some((x) => /campaign\/old-folder.*not there/.test(x)), p.join('\n'))
    assert.ok(!p.some((x) => /campaign\/mail/.test(x)), 'campaign/mail is local and gitignored')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a local line must be kept out of git, and a kind must be known', () => {
  const root = fixture((i) => { i.paths['campaign/cv'].edit = 'local'; i.paths['AGENTS.md'].edit = 'whatever'; return i })
  try {
    const p = mapProblems(root)
    assert.ok(p.some((x) => /campaign\/cv.*local.*\.gitignore/.test(x)), p.join('\n'))
    assert.ok(p.some((x) => /AGENTS\.md.*whatever/.test(x)), p.join('\n'))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a generated file whose writer no longer names it is drift', () => {
  const root = fixture()
  try {
    put(root, 'build.mjs', '// writes something else now\n')
    assert.ok(mapProblems(root).some((x) => /Model\.json.*build\.mjs.*does not name it/.test(x)))
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a task naming a command or a path that does not exist is drift', () => {
  const root = fixture((i) => { i.tasks.push({ task: 'Old', reads: 'hj ledger status, campaign/ledger.jsonl', writes: 'campaign/cv/<profile>.md' }); return i })
  try {
    const p = mapProblems(root)
    assert.ok(p.some((x) => /Old.*hj ledger/.test(x)), p.join('\n'))
    assert.ok(p.some((x) => /Old.*campaign\/ledger\.jsonl/.test(x)), p.join('\n'))
    assert.ok(!p.some((x) => /campaign\/cv/.test(x)), 'a path with a placeholder is read up to the placeholder, and campaign/cv exists')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a page that differs from what hj map writes is stale', () => {
  const root = fixture()
  try {
    writeMap(root)
    put(root, 'hj/bin/hj-mcp.mjs', readFileSync(join(root, 'hj/bin/hj-mcp.mjs'), 'utf8').replace(']\n', "  {\n    name: 'new_tool',\n    description: 'A tool added today.',\n  },\n]\n"))
    const r = checkMap(root)
    assert.equal(r.stale, true)
    assert.ok(r.problems.some((x) => /REPO-MAP\.md is stale.*hj map --write/.test(x)))
    assert.match(renderMap(root), /new_tool/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('where answers for any path: its line, the nearest folder, a generated copy, or kept out of git', () => {
  const root = fixture()
  try {
    assert.deepEqual(where(root, 'campaign/timeline.jsonl'), { path: 'campaign/timeline.jsonl', line: 'campaign/timeline.jsonl', what: 'every event', edit: 'append', rule: 'append only, through the command named', how: 'hj timeline add', written_by: null, in_git: true })
    const cv = where(root, 'campaign/cv/ai.md')
    assert.equal(cv.line, 'campaign/cv')
    assert.equal(cv.edit, 'hand')
    const mail = where(root, './campaign/mail/accounts.json')
    assert.equal(mail.edit, 'local')
    assert.equal(mail.in_git, false)
    assert.equal(where(root, 'Model.json').written_by, 'build.mjs')
    assert.equal(where(root, 'nowhere/at/all.txt').line, null)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
