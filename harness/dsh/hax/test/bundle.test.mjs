// Plan 007 slice 6: the bundle's preset. The owner accepts the persona sample first; these
// tests keep the patch and persona.md from drifting, and keep the old restated `standard`
// preset out (reviews R1, R5, R6). Written before the bundle was installed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const HERE = import.meta.dirname
const PATCH = readFileSync(join(HERE, '..', 'cordis.patch.yml'), 'utf8')
const PERSONA = readFileSync(join(HERE, '..', 'persona.md'), 'utf8')

test('the restated standard preset is gone', () => {
  assert.doesNotMatch(PATCH, /preset-standard/)
  assert.doesNotMatch(PATCH, /standard\.patch\.yml/)
})

test('one Hax preset, first in a new session, with the Creator tool set', () => {
  assert.match(PATCH, /- id: preset-hax\n\s+name: '@deepseek-ai\/dsh-agent-preset'/)
  assert.match(PATCH, /config:\n\s+id: hax\n\s+name: Hax\n/)
  assert.match(PATCH, /order: 0/)
  // The PTC executor is the one row Creator lacks; it must come from the shipped package by name.
  assert.match(PATCH, /- id: tool-executor-ptc\n\s+name: '@deepseek-ai\/dsh-tool-executor-ptc'/)
  for (const plugin of ['persona', 'agent-instructions', 'tool-pwsh', 'tool-fs', 'tool-web', 'tool-cordis', 'skill-filesystem', 'delegation', 'tool-skill', 'tool-executor-ptc']) {
    assert.match(PATCH, new RegExp(`- id: ${plugin}\\n`), plugin)
  }
})

test('the campaign skills folder is on the skill loader, so Hax sees fit, draft and pack', () => {
  const from = PATCH.indexOf('id: skill-filesystem')
  const to = PATCH.indexOf('id: tool-skill')
  assert.ok(from >= 0 && to > from, 'the skill loader row is present')
  const block = PATCH.slice(from, to)
  assert.match(block, /customSkillDirs:/)
  assert.match(block, /C:\/Users\/haxsy\/HJharness\/\.agents\/skills/, 'the campaign folder is listed')
  assert.equal((PATCH.match(/\.agents\/skills/g) ?? []).length, 1, 'one entry, no duplicates')
})

test('AGENTS.md is the only instruction file in the Hax preset, and no CLAUDE.md is read', () => {
  assert.equal((PATCH.match(/instructionFileCandidates: \[AGENTS\.md\]/g) ?? []).length, 2)
  assert.doesNotMatch(PATCH, /(?:instructionFileCandidates|localInstructionFileCandidates):[^\n]*CLAUDE\.md/)
})

test('the persona in the patch is exactly the persona sample file', () => {
  const marker = '              prefix: |\n'
  const start = PATCH.indexOf(marker)
  assert.ok(start > 0, 'the preset has a persona prefix')
  const end = PATCH.indexOf('          - id: agent-instructions', start)
  assert.ok(end > start, 'the persona block ends at the agent-instructions row')
  const body = PATCH.slice(start + marker.length, end)
  const text = body.split('\n').map((line) => (line.startsWith('                ') ? line.slice(16) : line)).join('\n').trim()
  // The patch unwraps the paragraphs and has no heading; the prose must be the same.
  const prose = (s) => s.replace(/^# Hax\s*/, '').replace(/\s+/g, ' ').trim()
  assert.equal(prose(text), prose(PERSONA))
})

test('the bundle stays free of em dashes and of the old instruction-file override', () => {
  assert.equal(PATCH.includes('\u2014'), false, 'an em dash is in cordis.patch.yml')
  assert.doesNotMatch(PATCH, /preset-standard/)
})

test('the safety and campaign rows are kept, with hax-activity before hj-policy', () => {
  const order = ['hax-activity', 'hj-policy', 'mcp-hj', 'mcp-browser', 'agent-default-model', 'agent-instructions', 'preset-hax']
  let last = -1
  for (const id of order) {
    const at = PATCH.indexOf(`- id: ${id}\n`)
    assert.ok(at > last, `${id} is present and after the previous row`)
    last = at
  }
  assert.match(PATCH, /logDir: C:\/Users\/haxsy\/HJharness\/logs\/hax/)
  assert.match(PATCH, /cwd: C:\/Users\/haxsy\/HJharness/)
})

test('the hj-policy row pins the campaign folder and its manifest, as mcp-hj does', () => {
  // Review R33: the desktop app's working folder is not the campaign folder, so the policy is
  // handed the campaign folder explicitly; HJ_WORKSPACE lets a throwaway try point at its copy.
  const row = PATCH.slice(PATCH.indexOf('- id: hj-policy'), PATCH.indexOf('- id: mcp-hj'))
  assert.match(row, /workspace: !!js "process\.env\.HJ_WORKSPACE \|\| 'C:\/Users\/haxsy\/HJharness'"/)
  assert.match(row, /manifest: !!js "\(process\.env\.HJ_WORKSPACE \|\| 'C:\/Users\/haxsy\/HJharness'\) \+ '\/hax\.person\.json'"/)
  const mcp = PATCH.slice(PATCH.indexOf('- id: mcp-hj'), PATCH.indexOf('- id: mcp-browser'))
  assert.match(mcp, /cwd: C:\/Users\/haxsy\/HJharness/)
})

// Review R34: chrome-devtools-mcp reads and writes local files only inside its configured
// roots, and its default root is the OS temp folder, so `upload_file` of a CV in the campaign
// folder was refused by the tool itself after hj-policy had allowed it. The roots are set with
// `--filesystemRoot` (alias `--workspace`, repeatable; `node .../chrome-devtools-mcp.js --help`).
// The narrowest folder that works is `campaign/applications`: the CVs, the letters and the send
// copies live there, and nothing else in the campaign needs to be uploaded.
const LAB = join(HERE, '..', '..', '..', '..', 'lab', 'dsh-test')
const OVERLAY_BROWSER = readFileSync(join(LAB, 'overlay-browser.yml'), 'utf8')

test('the browser row allows uploads from campaign/applications only (R34)', () => {
  const row = PATCH.slice(PATCH.indexOf('- id: mcp-browser\n'), PATCH.indexOf('- id: mcp-browser-owner\n'))
  assert.equal((row.match(/--filesystemRoot=/g) ?? []).length, 1, 'exactly one filesystem root')
  // Pinned like the policy's workspace, so a throwaway try reads its own copy's applications.
  assert.match(row, /- !!js "'--filesystemRoot=' \+ \(process\.env\.HJ_WORKSPACE \|\| 'C:\/Users\/haxsy\/HJharness'\) \+ '\/campaign\/applications'"\n/)
  // Not the wider escape hatch, and not a drive root.
  assert.doesNotMatch(row, /--allowUnrestrictedPaths/)
  assert.doesNotMatch(row, /--filesystemRoot=(?:'?[A-Za-z]:[\\/]?'?|'?\/'?)$/m)
})

test('the lab test runs allow uploads from the run copy\'s campaign/applications too (R34)', () => {
  const row = OVERLAY_BROWSER.slice(OVERLAY_BROWSER.indexOf('- id: mcp-browser'))
  assert.equal((row.match(/--filesystemRoot=/g) ?? []).length, 1, 'exactly one filesystem root')
  // run.sh changes into the workspace copy before starting DSH, so process.cwd() is the copy.
  assert.match(row, /- !!js "'--filesystemRoot=' \+ process\.cwd\(\) \+ '\/campaign\/applications'"\n/)
  assert.doesNotMatch(row, /--allowUnrestrictedPaths/)
})

test('the installed chrome-devtools-mcp still takes --filesystemRoot (R34)', (t) => {
  // The flag is the whole fix, so a tool upgrade that renames it must fail here rather than in a
  // live upload. Read from the tool's own option table; the binary must be installed.
  const options = join('C:/Users/example/hax-tools/node_modules/chrome-devtools-mcp/build/src/config/mcp-options.js')
  if (!existsSync(options)) return t.skip('chrome-devtools-mcp is not installed at C:/Users/example/hax-tools')
  const source = readFileSync(options, 'utf8')
  const block = source.slice(source.indexOf('filesystemRoot:'), source.indexOf('config:', source.indexOf('filesystemRoot:')))
  assert.match(block, /alias: 'workspace'/)
  assert.match(block, /default: DEFAULT_FILESYSTEM_ROOT/)
  assert.match(source, /DEFAULT_FILESYSTEM_ROOT = /)
})

// Plan 007 slice 6: the browser tool lives in a lasting folder, not an old session's temp
// folder (Plan 005.5 review R3), so a new session can rely on it.
test('the browser row points at the lasting tools folder, visible and isolated', () => {
  assert.match(PATCH, /- id: mcp-browser\n\s+name: '@deepseek-ai\/dsh-mcp-client'\n/)
  assert.match(PATCH, /serverName: browser\n/)
  assert.match(PATCH, /- C:\/Users\/haxsy\/hax-tools\/node_modules\/chrome-devtools-mcp\/build\/src\/bin\/chrome-devtools-mcp\.js\n/)
  assert.doesNotMatch(PATCH, /AppData\/Local\/Temp/i)
  assert.match(PATCH, /- --headless=false\n/)
  assert.match(PATCH, /- --isolated\n/)
  assert.match(PATCH, /- --blockedUrlPattern=https:\/\/jobs\.ashbyhq\.com\/api\/\*\?op=\*ubmit\*\n/)
  assert.match(PATCH, /- --blockedUrlPattern=https:\/\/jobs\.ashbyhq\.com\/api\/\*\?op=\*pply\*\n/)
  assert.match(PATCH, /- id: mcp-browser\n[\s\S]*?cwd: C:\/Users\/haxsy\/HJharness\n[\s\S]*?failOnStartupError: true\n/)
})

// Plan 009 slice 5: the owner's own Chrome through the HaxJobs extension, behind a flag. Written
// before the row. HJ_BROWSER=owner turns the extension's row on and the harness browser's row off;
// without it nothing changes. The row keeps the server name `browser`, so every tool is still
// `mcp__browser__<tool>` and every hj-policy rule applies unchanged.
const ownerRow = () => {
  const from = PATCH.indexOf('- id: mcp-browser-owner\n')
  assert.ok(from > 0, 'the owner-browser row is present')
  return PATCH.slice(from, PATCH.indexOf('- id: hax-label', from))
}

test('the owner-browser row runs the HaxJobs browser server as `browser`, off unless HJ_BROWSER=owner', () => {
  const row = ownerRow()
  assert.match(row, /name: '@deepseek-ai\/dsh-mcp-client'\n/)
  assert.match(row, /disabled: !!js "process\.env\.HJ_BROWSER !== 'owner'"\n/)
  assert.match(row, /serverName: browser\n/)
  assert.match(row, /- C:\/Users\/haxsy\/HJharness\/harness\/browser\/bin\/hax-browser-mcp\.mjs\n/)
  assert.match(row, /- --driver=hax\n/)
  assert.match(row, /- '--label=Hax, HaxJobs profile'\n/)
  assert.match(row, /cwd: C:\/Users\/haxsy\/HJharness\n/)
  assert.match(row, /failOnStartupError: true\n/)
  assert.doesNotMatch(row, /chrome-devtools-mcp|--autoConnect/)
})

test('the harness browser row steps aside only when HJ_BROWSER=owner, so it stays the default', () => {
  const row = PATCH.slice(PATCH.indexOf('- id: mcp-browser\n'), PATCH.indexOf('- id: mcp-browser-owner\n'))
  assert.match(row, /disabled: !!js "process\.env\.HJ_BROWSER === 'owner'"\n/)
  // The two conditions are exact opposites, so one browser row is mounted, never both or none.
  const on = (expr, env) => new Function('process', `return ${expr}`)({ env })
  const harness = row.match(/disabled: !!js "([^"]+)"/)[1]
  const owner = ownerRow().match(/disabled: !!js "([^"]+)"/)[1]
  for (const env of [{}, { HJ_BROWSER: 'owner' }, { HJ_BROWSER: 'harness' }, { HJ_BROWSER: '' }]) {
    assert.notEqual(on(harness, env), on(owner, env), `exactly one row for ${JSON.stringify(env)}`)
  }
  assert.equal(on(harness, {}), false, 'with no flag the harness browser is mounted')
})

test('the owner-browser row allows uploads from campaign/applications only, as the harness row does', () => {
  const row = ownerRow()
  assert.equal((row.match(/--filesystemRoot=/g) ?? []).length, 1)
  assert.match(row, /- !!js "'--filesystemRoot=' \+ \(process\.env\.HJ_WORKSPACE \|\| 'C:\/Users\/haxsy\/HJharness'\) \+ '\/campaign\/applications'"\n/)
})

test('the owner-browser row passes the browser to drive, Chrome unless HJ_BROWSER_APP says otherwise (slice 6)', () => {
  const row = ownerRow()
  const line = row.match(/- !!js "('--browser=' [^"]+)"\n/)
  assert.ok(line, 'the row has a --browser argument')
  const value = (env) => new Function('process', `return ${line[1]}`)({ env })
  assert.equal(value({}), '--browser=chrome')
  assert.equal(value({ HJ_BROWSER_APP: 'edge' }), '--browser=edge')
})
