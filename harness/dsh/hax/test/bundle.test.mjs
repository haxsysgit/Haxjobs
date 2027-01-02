// Plan 007 slice 6: the bundle's preset. The owner accepts the persona sample first; these
// tests keep the patch and persona.md from drifting, and keep the old restated `standard`
// preset out (reviews R1, R5, R6). Written before the bundle was installed.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const HERE = import.meta.dirname
// The patch names no folder of its own (Plan 054): serve.mjs says where the code and the person's folder are.
const TOOLS = join(homedir(), 'hax-tools')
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
  // The PTC registry is the one row Creator lacks; it must come from the shipped package by name. DSH 0.2.3 renamed the
  // executor packages to registries (Plan 018.5), so the row is `tool-registry-ptc`.
  assert.match(PATCH, /- id: tool-registry-ptc\n\s+name: '@deepseek-ai\/dsh-tool-registry-ptc'/)
  for (const plugin of ['persona', 'agent-instructions', 'tool-pwsh', 'tool-fs', 'tool-web', 'skill-filesystem', 'delegation', 'tool-skill', 'tool-registry-ptc']) {
    assert.match(PATCH, new RegExp(`- id: ${plugin}\\n`), plugin)
  }
})

test('Plan 032 clean sweep: the Hax preset carries job-search power, not DSH-building tools', () => {
  assert.doesNotMatch(PATCH, /- id: tool-cordis\n/, 'Cordis plugin authoring is not part of HaxJobs')
  assert.doesNotMatch(PATCH, /- id: tool-plugin-manager\n/, 'the person does not manage DSH plugins from inside HaxJobs')
  assert.doesNotMatch(PATCH, /- id: tool-plugin-market\n/, 'no plugin market tools in Hax')
  // The power Hax keeps: shell, files, web, plan, teammates, PTC and the job-search skills.
  for (const plugin of ['tool-bash', 'tool-fs', 'tool-fs-search', 'tool-web', 'plan-mode', 'tool-todo', 'tool-subagent', 'tool-registry-ptc', 'agent-team', 'tool-agent-team']) {
    assert.match(PATCH, new RegExp(`- id: ${plugin}\\n`), plugin)
  }
})

test('047: Hax carries no goal or workflow tools, only its own skills, and condenses at 500,000 tokens (the owner, 23 December)', () => {
  for (const row of ['command-goal', 'tool-goal', 'workflow-ptc', 'tool-workflow']) assert.doesNotMatch(PATCH, new RegExp(`- id: ${row}\\n`), row)
  assert.match(PATCH, /includeDefaultRoots: false/)
  const policies = [...PATCH.matchAll(/model: deepseek-flash, thresholdRatio: ([\d.]+), retainTokens: (\d+)/g)]
  assert.equal(policies.length, 2, 'the account and the API key routes')
  for (const [, ratio, keep] of policies) {
    assert.equal(Math.round(1048576 * Number(ratio) / 1000), 500)
    assert.equal(keep, '30000')
  }
})

test('the app home skills folder is on the skill loader, so Hax sees assess, draft and pack', () => {
  const from = PATCH.indexOf('id: skill-filesystem')
  const to = PATCH.indexOf('id: tool-skill')
  assert.ok(from >= 0 && to > from, 'the skill loader row is present')
  const block = PATCH.slice(from, to)
  assert.match(block, /customSkillDirs:/)
  const app = block.indexOf('HAXJOBS_HOME')
  assert.ok(app >= 0, 'the app home skills are listed')
  assert.match(block, /process\.env\.HAXJOBS_HOME \|\| \(process\.env\.HOME \|\| ''\) \+ '\/\.haxjobs'\) \+ '\/\.agents\/skills'/)
  assert.match(block, /createRequire\(baseUrl\)\.resolve\('@deepseek-ai\/dsh-agent-preset\/package\.json'\)/)
  assert.ok(block.indexOf('dsh-agent-preset') < app, 'the preset root comes before the app home skills')
  assert.equal([...block.matchAll(/^\s+- !!js /gm)].length, 2, 'only the preset root and the app home skills are loaded')
  assert.doesNotMatch(block, /@haxsys['"],\s*['"]skills/, 'the package or checkout .agents folder is not loaded')
  assert.doesNotMatch(block, /HAXJOBS_PROFILE_DIR|HAXJOBS_ROOT|HJ_CODE/, 'no repository .agents fallback is loaded')
  assert.doesNotMatch(block, /HAXJOBS_WORKSPACE|HJ_WORKSPACE|process\.cwd\(\)|people\//, 'no person-folder or working-folder skill fallback is loaded')
})

test('AGENTS.md and PERSON.md (the person\'s pack, Plan 020) are the instruction files, and no CLAUDE.md is read', () => {
  assert.equal((PATCH.match(/instructionFileCandidates: \[AGENTS\.md, PERSON\.md\]/g) ?? []).length, 2)
  assert.doesNotMatch(PATCH, /(?:instructionFileCandidates|localInstructionFileCandidates):[^\n]*CLAUDE\.md/)
})

test('Hax knows the browser, credential, sign-in and agency tools it can use', () => {
  for (const tool of ['mcp__browser__', 'credential_list', 'credential_request', 'agency', 'site_find', 'site_identity', 'app_open', 'op_run']) assert.match(PERSONA, new RegExp(tool.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  assert.match(PERSONA, /Agency registration is work, not advice/)
  assert.match(PERSONA, /before you tell the person to do something/i)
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

test('Plan 059 3C: Hax asks through the HaxJobs ask tool, and DSH ask_user_question is gone', () => {
  assert.doesNotMatch(PATCH, /- id: tool-ask-user\n/)
  assert.doesNotMatch(PATCH, /dsh-tool-ask-user/)
  assert.match(PERSONA, /`ask` tool/)
  assert.match(PERSONA, /card appears in the turn where you asked/)
  assert.match(PERSONA, /never use `ask_user_question`/i)
  assert.match(PERSONA.replace(/\s+/g, ' '), /one round of at most three questions through `ask`/)
  assert.match(PERSONA.replace(/\s+/g, ' '), /end the turn with one short sentence and let the answer arrive as the next message/)
  assert.match(PERSONA.replace(/\s+/g, ' '), /The composer stays free/)
  assert.ok(!/two to eight/.test(PERSONA), 'the option limits live in the tool description, not the persona')
  assert.doesNotMatch(PERSONA, /timed mode/)
  // The question shape and limits live in the tool description; the persona owns when and how to ask.
  const host = readFileSync(join(HERE, '..', '..', 'haxjobs', 'hj-artifacts', 'index.js'), 'utf8')
  assert.match(host, /Ask the person a real question in a HaxJobs question card in this turn/)
  assert.match(host, /one to three questions, each with two to eight options/)
  assert.match(host, /returns at once/)
  assert.match(host, /answer arrives as the next message/)
  assert.equal(PERSONA.includes('\u2014'), false, 'no em dashes in the persona')
})

test('the bundle stays free of em dashes and of the old instruction-file override', () => {
  assert.equal(PATCH.includes('\u2014'), false, 'an em dash is in cordis.patch.yml')
  assert.doesNotMatch(PATCH, /preset-standard/)
})

test('the activity and campaign rows are kept, hax-activity first', () => {
  const order = ['hax-activity', 'mcp-hj', 'mcp-browser', 'agent-default-model', 'agent-instructions', 'preset-hax']
  let last = -1
  for (const id of order) {
    const at = PATCH.indexOf(`- id: ${id}
`)
    assert.ok(at > last, `${id} is present and after the previous row`)
    last = at
  }
  // Plan 021: the rows follow the open person's folder, with the folder DSH was started in as the fallback.
  assert.match(PATCH, /logDir: !!js "\(process\.env\.HAXJOBS_WORKSPACE \|\| process\.env\.HJ_WORKSPACE \|\| process\.cwd\(\)\) \+ '\/logs\/hax'"/)
  assert.match(PATCH, /cwd: !!js "process\.env\.HAXJOBS_WORKSPACE \|\| process\.env\.HJ_WORKSPACE \|\| process\.cwd\(\)"/)
})

test('hj-policy is not mounted, in the bundle or the headless overlay (owner, 2026-11-14)', () => {
  // Owner, 2026-11-14: "remove it entirely ... we'll implement them later when it's getting
  // closer to public release, for now it's in development, sandbox and policy is a blocker".
  // The code stays in harness/dsh/hj-policy/ for that later work; nothing loads it.
  assert.doesNotMatch(PATCH, /- id: hj-policy/)
  assert.doesNotMatch(PATCH, /hj-policy\/index\.js/)
  const overlay = readFileSync(join(HERE, '..', '..', '..', '..', 'lab', 'dsh-test', 'overlay.yml'), 'utf8')
  assert.doesNotMatch(overlay, /hj-policy\/index\.js/)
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
  assert.match(row, /- !!js "'--filesystemRoot=' \+ \(process\.env\.HJ_WORKSPACE \|\| process\.env\.HAXJOBS_WORKSPACE \|\| process\.cwd\(\)\) \+ '\/campaign\/applications'"\n/)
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
  const options = join(TOOLS, 'node_modules/chrome-devtools-mcp/build/src/config/mcp-options.js')
  if (!existsSync(options)) return t.skip(`chrome-devtools-mcp is not installed at ${TOOLS}`)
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
  assert.match(PATCH, /- !!js "\(process\.env\.HAXJOBS_TOOLS \|\| \(process\.env\.HOME \|\| ''\) \+ '\/hax-tools'\) \+ '\/node_modules\/chrome-devtools-mcp\/build\/src\/bin\/chrome-devtools-mcp\.js'"\n/)
  assert.doesNotMatch(PATCH, /AppData\/Local\/Temp/i)
  assert.match(PATCH, /- --headless=false\n/)
  assert.match(PATCH, /- --isolated\n/)
  assert.match(PATCH, /- --blockedUrlPattern=https:\/\/jobs\.ashbyhq\.com\/api\/\*\?op=\*ubmit\*\n/)
  assert.match(PATCH, /- --blockedUrlPattern=https:\/\/jobs\.ashbyhq\.com\/api\/\*\?op=\*pply\*\n/)
  assert.match(PATCH, /- id: mcp-browser\n[\s\S]*?cwd: !!js "process\.env\.HAXJOBS_WORKSPACE \|\| process\.env\.HJ_WORKSPACE \|\| process\.cwd\(\)"\n[\s\S]*?failOnStartupError: true\n/)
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
  assert.match(row, /HAXJOBS_PROFILE_DIR/)
  assert.match(row, /'hax-browser','bin','hax-browser-mcp\.mjs'/)
  assert.match(row, /- --driver=hax\n/)
  assert.match(row, /- '--label=Hax, HaxJobs profile'\n/)
  assert.match(row, /cwd: !!js "process\.env\.HAXJOBS_WORKSPACE \|\| process\.env\.HJ_WORKSPACE \|\| process\.cwd\(\)"\n/)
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
  assert.match(row, /- !!js "'--filesystemRoot=' \+ \(process\.env\.HJ_WORKSPACE \|\| process\.env\.HAXJOBS_WORKSPACE \|\| process\.cwd\(\)\) \+ '\/campaign\/applications'"\n/)
})

test('the owner-browser row passes the browser to drive, Chrome unless HJ_BROWSER_APP says otherwise (slice 6)', () => {
  const row = ownerRow()
  const line = row.match(/- !!js "('--browser=' [^"]+)"\n/)
  assert.ok(line, 'the row has a --browser argument')
  const value = (env) => new Function('process', `return ${line[1]}`)({ env })
  assert.equal(value({}), '--browser=chrome')
  assert.equal(value({ HJ_BROWSER_APP: 'edge' }), '--browser=edge')
})


test('Plan 042 S4: DSH Agent Teams is mounted inside runs, off by default', () => {
  assert.match(PATCH, /- id: agent-team\n\s+name: '@deepseek-ai\/dsh-agent-team'\n\s+config:\n\s+defaultEnabled: false/)
  assert.match(PATCH, /- id: tool-agent-team\n\s+name: '@deepseek-ai\/dsh-tool-agent-team'/)
})

test('047: every skill header can be read, so no skill is dropped from Hax\'s list without a word', () => {
  // An unquoted value holding ": " is not valid YAML, and DSH skips such a skill silently (assess, lead, modelling, pack
  // and discover-sweep were missing this way).
  const dir = new URL('../../../../skills/', import.meta.url)
  let checked = 0
  for (const name of readdirSync(dir)) {
    const file = new URL(`${name}/SKILL.md`, dir)
    if (!existsSync(file)) continue
    checked += 1
    const text = readFileSync(file, 'utf8')
    const header = text.slice(4, text.indexOf('\n---', 4))
    for (const line of header.split('\n')) {
      const m = /^(?:description|argument-hint): (.*)$/.exec(line)
      if (m && !/^["'>|]/.test(m[1])) assert.doesNotMatch(m[1], /: | #/, `${name}: put quotes round "${line.slice(0, 60)}"`)
    }
  }
  assert.ok(checked >= 36, `checked ${checked} shipped skill headers`)
})

test('a chat\'s saved log stays on this computer (Plan 053b slice 2)', () => {
  assert.match(PATCH, /^- id: session-log-deepseek\n  name: '@deepseek-ai\/dsh-session-log-deepseek'\n  config:\n    enabled: false\n/m)
})
