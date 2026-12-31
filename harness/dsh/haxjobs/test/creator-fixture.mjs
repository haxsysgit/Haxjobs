// Synthetic fixtures for the Plan 053b slice 5 tests: a tiny code tree, a live app home, a version in use and chats.
// Everything is made under a temporary folder and removed by the test. No real campaign data is used.
import { createHash } from 'node:crypto'
import { constants, zstdCompressSync } from 'node:zlib'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative, sep } from 'node:path'
import { dshFolderName } from '../../bin/chat-store.mjs'

export const PERSON_ID = 'ada'
export const OTHER_ID = 'grace'

const posix = (p) => String(p).split(sep).join('/')

export function tempHome(label = 'haxjobs-creator-') {
  return mkdtempSync(join(tmpdir(), label))
}

/** A small code tree with every path the scope tests name, and a stand-in serve.mjs that binds the copy's own port. */
export function miniCode(at) {
  const put = (rel, text = `// ${rel}\n`) => {
    const file = join(at, ...rel.split('/'))
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  for (const rel of [
    'harness/dsh/haxjobs/test/creator-self.test.mjs', 'hj/test/runs.test.mjs',
    'lab/fixtures/demo/hax.person.json', 'lab/tool-shape-trials/cases/ada.json',
    'harness/dsh/haxjobs/review/auditor.md', 'lab/dsh-test/run.sh',
    'hj/lib/dsh-chats.mjs', 'hj/lib/runs.mjs', 'hj/lib/approvals.mjs', 'hj/lib/approval-actions.mjs', 'hj/lib/owner-register.mjs',
    'hj/lib/permissions.mjs', 'harness/dsh/hj-policy/index.js',
    'hj/lib/outbox.mjs', 'hj/lib/sending-policy.mjs', 'hj/lib/mail/compose.mjs', 'hj/lib/freeze.mjs',
    'hj/lib/boundedhax.mjs', 'hj/lib/user-settings.mjs',
    'hj/lib/gates.mjs', 'hj/lib/evidence.mjs', 'hj/lib/lint.mjs', 'hj/lib/letter-check.mjs', 'hj/lib/check-words.mjs', 'hj/lib/person-rules.mjs',
    'harness/dsh/haxjobs/hj-guard/self.mjs', 'harness/dsh/haxjobs/hj-guard/index.js',
    'harness/dsh/bin/web-bundle.mjs', 'harness/dsh/bin/creator-scope.mjs', 'harness/dsh/bin/creator-copy.mjs', 'harness/dsh/bin/creator-guard.mjs',
    'harness/dsh/creator-authority.json', 'harness/dsh/surfaces.json',
    'harness/dsh/haxjobs/hj-roles/index.js', 'harness/dsh/hax/hax-activity/index.js',
    'harness/dsh/haxjobs/hj-shell/index.js', 'harness/dsh/haxjobs/hj-data/index.js', 'hj/lib/next.mjs',
    '.agents/skills/example/SKILL.md', 'hj/node_modules/left-pad/index.js',
    'harness/dsh/haxjobs/profile/package.json', 'harness/dsh/haxjobs/profile/cordis.patch.yml',
  ]) put(rel)
  for (const rel of ['harness/browser', 'harness/dsh/hax', 'harness/dsh/haxjobs', 'harness/dsh/haxjobs-web', 'harness/dsh/hj-conversation', 'harness/dsh/hj-sidebar', 'harness/dsh/hj-policy']) {
    mkdirSync(join(at, ...rel.split('/')), { recursive: true })
  }
  const server = `import { createServer } from 'node:http'
const args = process.argv.slice(2)
const flag = (name) => args[args.indexOf(name) + 1]
const port = Number(flag('--port'))
const server = createServer((req, res) => {
  res.setHeader('content-type', 'application/json')
  res.end(JSON.stringify({ ok: true, data: { profile: flag('--profile'), code: process.env.HJ_CODE, workspace: process.env.HAXJOBS_WORKSPACE, home: process.env.HAXJOBS_HOME, dshHome: process.env.DSH_HOME, osHome: process.env.HOME, port } }))
})
server.listen(port, '127.0.0.1', () => {
  console.error('hj-guard: ready')
  console.log('dsh web: http://127.0.0.1:' + port + '/?token=test-token')
})
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => server.close(() => process.exit(0)))
`
  mkdirSync(join(at, 'harness', 'dsh', 'bin'), { recursive: true })
  writeFileSync(join(at, 'harness', 'dsh', 'bin', 'serve.mjs'), server)
  return at
}

export function writePerson(dir, id = PERSON_ID, name = 'Ada Example') {
  const stem = name.replace(/\s+/g, '_')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(dir, 'hax.person.json'), JSON.stringify({
    schema: 'hax.person/1',
    person: { id, full_name: name, file_stem: stem },
    campaign: { id: `${id}-1` },
    paths: {
      applicant_model: 'model/build.json', model_sources: 'model', answer_bank: 'bank.json',
      targeting: 'campaign/targeting.md', decisions: 'campaign/surfaces/DECISIONS.md', person_rules: 'campaign/person-rules.md',
      owner_actions: 'campaign/owner-actions.md', policy: 'campaign/surfaces/policy.json', cv_dir: 'campaign/cv',
      cv_style: 'campaign/cv/cv-style.html', applications: 'campaign/applications', timeline: 'campaign/timeline.jsonl',
      watch_inbox: 'campaign/watch/inbox',
    },
  }, null, 2))
  mkdirSync(join(dir, 'model'), { recursive: true })
  writeFileSync(join(dir, 'model', 'build.json'), JSON.stringify({ schema: 'hax.model/3', revision: 1, themes: [], objects: {}, changes: [] }))
  mkdirSync(join(dir, 'campaign', 'surfaces'), { recursive: true })
  writeFileSync(join(dir, 'campaign', 'surfaces', 'DECISIONS.md'), '# Decisions\n\nA made-up decision for the test.\n')
  writeFileSync(join(dir, 'campaign', 'surfaces', 'policy.json'), JSON.stringify({ person: name, retired_emails: [], never_reintroduce: [] }, null, 2))
  writeFileSync(join(dir, 'campaign', 'targeting.md'), '# Targeting\n\nA made-up targeting note.\n')
  writeFileSync(join(dir, 'campaign', 'person-rules.md'), '# Person rules\n\n## Right to work\n\nFull right to work in the UK.\n')
  writeFileSync(join(dir, 'campaign', 'timeline.jsonl'), '')
  writeFileSync(join(dir, 'bank.json'), JSON.stringify({ bank_id: id, revision: 1, entries: [] }))
  return dir
}

export function writeLiveProfile(dshHome, { profile = 'Haxjobs', versionPath = null } = {}) {
  const dir = join(dshHome, 'profiles', profile)
  mkdirSync(dir, { recursive: true })
  const deps = versionPath
    ? Object.fromEntries(['hax', 'haxjobs', 'haxjobs-web', 'hj-conversation', 'hj-sidebar', 'hj-policy'].map((name) => [`@haxjobs/dsh-${name}`, `link:${join(versionPath, 'harness', 'dsh', name)}`]))
    : {}
  writeFileSync(join(dir, 'package.json'), JSON.stringify({
    name: `dsh-profile-${profile}`, private: true, dependencies: deps,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@haxjobs/dsh-haxjobs-web', '@haxjobs/dsh-hax', '@haxjobs/dsh-haxjobs'] } },
  }, null, 2))
  writeFileSync(join(dir, 'cordis.patch.yml'), `# The live profile settings for the test.\n- id: ui-settings\n  name: '@deepseek-ai/dsh-client-ui-settings'\n  config:\n    enabled: true\n`)
  writeFileSync(join(dir, 'cordis.yml'), '[]\n')
  return dir
}

function pack(text) {
  const cut = text.indexOf('\n') + 1
  return Buffer.concat([text.slice(0, cut), text.slice(cut)].filter(Boolean).map((part) => zstdCompressSync(Buffer.from(part), { params: { [constants.ZSTD_c_checksumFlag]: 1 } })))
}

/** Writes a small saved chat for one workspace, with one turn and one tool call. */
export function writeChat({ home, workspace, chatId = 'session-test-1', at = 1_800_000_000_000, tool = 'mcp__hj__brief', failed = false }) {
  const store = join(home, 'sessions', basename(workspace), dshFolderName(workspace), chatId)
  mkdirSync(store, { recursive: true })
  const header = { type: 'session', version: 4, id: chatId, cwd: workspace, agentPreset: 'hax', createdAt: at }
  const events = [
    { type: 'turn/start', time: at + 1, data: {} },
    { type: 'step/start', time: at + 2, data: {} },
    { type: 'tool/call', time: at + 10, data: { callId: 'c1', name: tool, arguments: { q: 'one' } } },
    ...(failed ? [{ type: 'tool/result', time: at + 11, data: { message: { toolCallId: 'c1', isError: true, content: [{ type: 'text', text: `${tool} refused: the made-up reason` }] } } }] : [{ type: 'tool/result', time: at + 11, data: { message: { toolCallId: 'c1', isError: false, content: [{ type: 'text', text: 'ok' }] } } }]),
    { type: 'assistant/message', time: at + 12, data: { usage: { inputTokens: 10, outputTokens: 5 }, message: { content: [{ type: 'text', text: 'Done.' }] } } },
    { type: 'turn/end', time: at + 13, data: { reason: { kind: 'completed' } } },
  ]
  const text = `${JSON.stringify(header)}\n${events.map((e) => JSON.stringify(e)).join('\n')}\n`
  writeFileSync(join(store, 'session.v4.jsonl.zstd'), pack(text), { mode: 0o600 })
  return join(store, 'session.v4.jsonl.zstd')
}

/** Builds a temporary live app: home, runtime, version in use, DSH home and profile, person and chat. */
export function makeLive(root, { code = 'mini', version = 1 } = {}) {
  const home = join(root, 'user-home')
  const runtime = join(root, 'runtime')
  const appHome = join(home, '.haxjobs')
  const liveDshHome = join(runtime, 'dsh-home')
  const versionPath = join(runtime, 'app', String(version))
  mkdirSync(home, { recursive: true })
  mkdirSync(appHome, { recursive: true })
  mkdirSync(liveDshHome, { recursive: true })
  mkdirSync(join(runtime, 'app'), { recursive: true })
  if (code === 'mini') miniCode(versionPath)
  else {
    // A real code tree is copied by the caller into versionPath before this helper is called.
    if (!existsSync(join(versionPath, 'harness', 'dsh', 'bin', 'serve.mjs'))) throw new Error(`fixture: no code in ${versionPath}`)
  }
  writeFileSync(join(versionPath, 'haxjobs-version.json'), JSON.stringify({ schema: 'haxjobs.version/1', number: version, commit: 'test', made_at: '2026-12-26T00:00:00Z', says: ['A made-up version'], tests: 1, files: {} }))
  symlinkSync(String(version), join(runtime, 'app', 'current'))
  writeFileSync(join(runtime, 'app', 'history.jsonl'), `${JSON.stringify({ at: '2026-12-26T00:00:00Z', how: 'cut', from: 0, to: version, saved: null })}\n`)
  writeLiveProfile(liveDshHome, { versionPath })
  writePerson(join(appHome, 'people', PERSON_ID), PERSON_ID, 'Ada Example')
  writePerson(join(appHome, 'people', OTHER_ID), OTHER_ID, 'Grace Other')
  writeFileSync(join(appHome, 'haxjobs.json'), JSON.stringify({
    schema: 'haxjobs/1', about: 'test',
    people: [{ id: PERSON_ID, full_name: 'Ada Example' }, { id: OTHER_ID, full_name: 'Grace Other' }], open: PERSON_ID,
  }, null, 2))
  const person = join(appHome, 'people', PERSON_ID)
  // Things that must be stripped from the private copy.
  mkdirSync(join(person, 'campaign', 'mail'), { recursive: true })
  writeFileSync(join(person, 'campaign', 'mail', 'accounts.json'), JSON.stringify([{ label: 'made-up', user: 'made-up@example.test' }]))
  writeFileSync(join(person, 'campaign', 'mail', 'tool-permissions.json'), JSON.stringify({ tools: {} }))
  writeFileSync(join(person, 'campaign', 'mail', 'sent.jsonl'), '{}\n')
  mkdirSync(join(person, 'campaign', 'secrets'), { recursive: true })
  writeFileSync(join(person, 'campaign', 'secrets', 'companies-house.env'), 'KEY=made-up\n')
  writeFileSync(join(person, '.env'), 'MADE_UP=1\n')
  mkdirSync(join(person, 'campaign', 'actions'), { recursive: true })
  writeFileSync(join(person, 'campaign', 'actions', 'approvals.jsonl'), '{"event":"granted"}\n')
  writeFileSync(join(person, 'campaign', 'actions', 'signin-rules.json'), '{"schema":"hax.signin-rules/1","sites":{}}\n')
  writeFileSync(join(person, 'campaign', 'permissions.json'), '{"schema":"hax.permissions/1","values":{}}\n')
  writeFileSync(join(person, 'campaign', 'settings.json'), '{"schema":"hax.settings/1"}\n')
  mkdirSync(join(person, 'campaign', 'watch', 'recipes'), { recursive: true })
  mkdirSync(join(person, 'campaign', 'watch', 'inbox'), { recursive: true })
  writeFileSync(join(person, 'campaign', 'watch', 'app-schedule.json'), '{"times":[]}\n')
  writeFileSync(join(person, 'campaign', 'watch', 'inbox', '2099-01-01.json'), '{}\n')
  // Things that must be copied: record and chats.
  writeFileSync(join(person, 'campaign', 'timeline.jsonl'), `${JSON.stringify({ ts: '2026-12-01T10:00:00Z', event: 'role/scored', app_id: '2026-12-01-made-up-role', campaign_id: 'ada-1', model_revision: 1, by: 'agent', model: 'deepseek-flash', company: 'Made Up', role: 'Role', url: 'https://example.test/job', first_seen_at: '2026-12-01', verdict: 'APPLY', score: 60, profile: 'default', found_via: 'owner', class: 'career' })}\n`)
  mkdirSync(join(person, '.agents', 'skills', 'my-note'), { recursive: true })
  writeFileSync(join(person, '.agents', 'skills', 'my-note', 'SKILL.md'), '# A made-up note\n')
  mkdirSync(join(person, 'plugins', 'my-tool'), { recursive: true })
  writeFileSync(join(person, 'plugins', 'my-tool', 'plugin.json'), '{"haxjobs.tool/1":{}}\n')
  writeFileSync(join(person, 'campaign', 'person-rules.md'), '# Person rules\n\n## Right to work\n\nFull right to work in the UK.\n')
  writeChat({ home: appHome, workspace: person, chatId: 'session-live-1' })
  return { root, home, runtime, appHome, liveDshHome, versionPath, person }
}

/** A content digest of a tree, including paths, modes, symlink targets and file bytes. */
export function digestTree(root) {
  const h = createHash('sha256')
  const walk = (at) => {
    const rel = posix(relative(root, at))
    let st
    try { st = lstatSync(at) } catch { return }
    if (st.isSymbolicLink()) { h.update(`L ${rel} -> ${readlinkSync(at)}\n`); return }
    if (st.isDirectory()) {
      h.update(`D ${rel} ${(st.mode & 0o777).toString(8)}\n`)
      for (const name of readdirSync(at).sort()) walk(join(at, name))
      return
    }
    h.update(`F ${rel} ${(st.mode & 0o777).toString(8)} `)
    h.update(readFileSync(at))
    h.update('\n')
  }
  walk(root)
  return h.digest('hex')
}
