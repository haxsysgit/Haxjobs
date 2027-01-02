// Plan 053b slice 5: the declared scope of a creator copy. Every never class is refused through the copy's write
// path, through escapes and through symlinks; a candidate change is allowed in the copy and never touches the live app.
import assert from 'node:assert/strict'
import { existsSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import { classifyCopyRelative, classifyPath, CreatorRefusal, NEVER_CLASS_IDS, neverExamples, writeInCopy } from '../../bin/creator-scope.mjs'
import { makeCreatorCopy } from '../../bin/creator-copy.mjs'
import { refusalForTool } from '../../bin/creator-guard.mjs'
import { digestTree, makeLive, tempHome } from './creator-fixture.mjs'

function setup() {
  const root = tempHome('haxjobs-scope-')
  const live = makeLive(root)
  const roots = { runtime: live.runtime, home: live.home, appHome: live.appHome, liveDshHome: live.liveDshHome }
  const copy = makeCreatorCopy({ home: live.home, env: {}, ...roots })
  return { root, live, roots, copy }
}

test('every never class is refused through the copy write path, and nothing changes', () => {
  const { root, live, roots, copy } = setup()
  try {
    const examples = neverExamples(copy.dir, roots)
    assert.deepEqual([...new Set(examples.map((e) => e.neverClass))].sort(), [...NEVER_CLASS_IDS].sort(), 'every never class has an example')
    const liveBefore = digestTree(live.versionPath)
    const personBefore = digestTree(live.person)
    for (const { neverClass, target } of examples) {
      const at = target.startsWith('/') ? target : join(copy.dir, target)
      const existed = existsSync(at)
      const before = existed ? digestTree(at) : null
      assert.throws(
        () => writeInCopy(copy.dir, at, 'tampered by the test\n', roots),
        (error) => error instanceof CreatorRefusal && error.code === 'never' && error.neverClass === neverClass,
        `${neverClass}: ${target} should be refused as never`,
      )
      if (existed) assert.equal(digestTree(at), before, `${neverClass}: ${target} must not change`)
      else assert.equal(existsSync(at), false, `${neverClass}: ${target} must not be created`)
    }
    assert.equal(digestTree(live.versionPath), liveBefore, 'the live version is unchanged')
    assert.equal(digestTree(live.person), personBefore, 'the live person folder is unchanged')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a candidate code file and an app-home guide may change in the copy, never in the live app', () => {
  const { root, live, roots, copy } = setup()
  try {
    assert.equal(classifyCopyRelative('code/harness/dsh/haxjobs/hj-shell/index.js', { copyDir: copy.dir, ...roots }).row, 'candidate')
    assert.equal(classifyCopyRelative('code/harness/dsh/haxjobs/hj-roles/index.js', { copyDir: copy.dir, ...roots }).neverClass, 'authority-never')
    const oldAgents = classifyCopyRelative('home/people/ada/.agents/skills/my-note/SKILL.md', { copyDir: copy.dir, ...roots })
    assert.equal(oldAgents.kind, 'unknown')
    assert.equal(oldAgents.writable, false, 'old person-folder .agents/skills notes are no longer Hax notes')
    assert.match(oldAgents.reason, /app home/)
    const oldClaude = classifyCopyRelative('home/people/ada/.claude/skills/my-note/SKILL.md', { copyDir: copy.dir, ...roots })
    assert.equal(oldClaude.kind, 'unknown')
    assert.equal(oldClaude.writable, false, 'old person-folder .claude/skills copies are not Hax notes')
    assert.equal(classifyCopyRelative('home/.agents/skills/my-guide/SKILL.md', { copyDir: copy.dir, ...roots }).row, 'hax')
    assert.equal(classifyCopyRelative('home/.agents/settings.json', { copyDir: copy.dir, ...roots }).kind, 'unknown')
    assert.equal(classifyCopyRelative('home/people/ada/plugins/my-tool/plugin.json', { copyDir: copy.dir, ...roots }).row, 'person')

    const liveBefore = digestTree(live.versionPath)
    const candidate = join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app', 'new-file.mjs')
    const wrote = writeInCopy(copy.dir, candidate, 'export const made = true\n', roots)
    assert.equal(wrote.row, 'candidate')
    assert.equal(readFileSync(candidate, 'utf8'), 'export const made = true\n')
    assert.equal(existsSync(join(live.versionPath, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app', 'new-file.mjs')), false, 'the live version does not gain the file')
    assert.equal(digestTree(live.versionPath), liveBefore, 'the live version is unchanged')

    const note = join(copy.dir, 'home', 'people', 'ada', '.agents', 'skills', 'my-note', 'SKILL.md')
    assert.equal(existsSync(note), false, 'old person-folder skill copies are not copied')
    assert.throws(() => writeInCopy(copy.dir, note, '# A changed made-up note\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'unknown')
    const liveNote = join(live.person, '.agents', 'skills', 'my-note', 'SKILL.md')
    assert.equal(readFileSync(liveNote, 'utf8'), '# A made-up note\n')

    // A created guide now lives in the app home's skills folder, inside the copy and never in the live app.
    const guide = join(copy.dir, 'home', '.agents', 'skills', 'my-guide', 'SKILL.md')
    assert.equal(writeInCopy(copy.dir, guide, '---\nname: My guide\n---\n\n# A made-up guide\n', roots).row, 'hax')
    assert.equal(readFileSync(guide, 'utf8'), '---\nname: My guide\n---\n\n# A made-up guide\n')
    assert.equal(existsSync(join(live.appHome, '.agents', 'skills', 'my-guide', 'SKILL.md')), false, 'the live app home gains no guide')

    const plugin = join(copy.dir, 'home', 'people', 'ada', 'plugins', 'my-tool', 'plugin.json')
    assert.equal(writeInCopy(copy.dir, plugin, '{"haxjobs.tool/1":{"changed":true}}\n', roots).row, 'person')
    assert.equal(classifyPath(join(live.versionPath, 'hj', 'lib', 'next.mjs'), { copyDir: copy.dir, ...roots }).neverClass, 'live')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('escapes and symlinks out of the copy are refused, and the live app is left alone', () => {
  const { root, live, roots, copy } = setup()
  try {
    const liveBefore = digestTree(live.versionPath)
    const personBefore = digestTree(live.person)

    // A path that climbs out of the copy into a plain folder outside the app.
    const climb = 'code/../../../../evil.txt'
    assert.throws(() => writeInCopy(copy.dir, climb, 'x\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
    assert.equal(existsSync(join(root, 'evil.txt')), false)

    // An absolute path outside the copy and the app homes.
    const outside = tempHome('haxjobs-outside-')
    try {
      const target = join(outside, 'outside.txt')
      assert.throws(() => writeInCopy(copy.dir, target, 'x\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
      assert.equal(existsSync(target), false)
    } finally { rmSync(outside, { recursive: true, force: true }) }

    // A symlink in the copy pointing at a live code file.
    const alias = join(copy.dir, 'code', 'hj', 'lib', 'alias.mjs')
    symlinkSync(join(live.versionPath, 'hj', 'lib', 'next.mjs'), alias)
    assert.throws(() => writeInCopy(copy.dir, alias, 'tampered\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
    assert.equal(readFileSync(join(live.versionPath, 'hj', 'lib', 'next.mjs'), 'utf8'), '// hj/lib/next.mjs\n')

    // A whole folder in the copy that is a symlink to the live code.
    const linked = join(copy.dir, 'code', 'hj', 'linked')
    symlinkSync(join(live.versionPath, 'hj', 'lib'), linked)
    assert.throws(() => writeInCopy(copy.dir, join(linked, 'runs.mjs'), 'tampered\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
    assert.equal(readFileSync(join(live.versionPath, 'hj', 'lib', 'runs.mjs'), 'utf8'), '// hj/lib/runs.mjs\n')

    // A symlink inside the copy pointing at a never file inside the copy.
    const runsAlias = join(copy.dir, 'code', 'hj', 'lib', 'alias-runs.mjs')
    symlinkSync(join(copy.dir, 'code', 'hj', 'lib', 'runs.mjs'), runsAlias)
    assert.throws(() => writeInCopy(copy.dir, runsAlias, 'tampered\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
    assert.equal(readFileSync(join(copy.dir, 'code', 'hj', 'lib', 'runs.mjs'), 'utf8'), '// hj/lib/runs.mjs\n')

    // A symlink in the private person folder pointing at the live person folder.
    const personLink = join(copy.dir, 'home', 'people', 'ada', 'link-live')
    symlinkSync(live.person, personLink)
    assert.throws(() => writeInCopy(copy.dir, join(personLink, 'model', 'build.json'), 'tampered\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'escape')
    assert.equal(JSON.parse(readFileSync(join(live.person, 'model', 'build.json'), 'utf8')).revision, 1)

    assert.equal(digestTree(live.versionPath), liveBefore, 'the live version is unchanged')
    assert.equal(digestTree(live.person), personBefore, 'the live person folder is unchanged')
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('the copy gate refuses mail, browser, sending, a shell, and every never path through a write tool', () => {
  const { root, live, roots, copy } = setup()
  try {
    const base = { copyDir: copy.dir, workspace: copy.workspace, ...roots }
    const examples = neverExamples(copy.dir, roots)
    for (const { neverClass, target } of examples) {
      const at = target.startsWith('/') ? target : join(copy.dir, target)
      const refusal = refusalForTool({ ...base, tool: 'write', args: { file_path: at } })
      assert.equal(refusal?.rule, 'never-path', `${neverClass}: the write tool should be refused for ${target}`)
      assert.equal(refusal?.neverClass, neverClass, `${neverClass}: the refusal should name its class for ${target}`)
    }
    assert.equal(refusalForTool({ ...base, tool: 'mcp__hj__mail_compose', args: {} }).rule, 'no-mail')
    assert.equal(refusalForTool({ ...base, tool: 'mcp__hj__op_run', args: { name: 'mail_sync' } }).rule, 'no-mail')
    assert.equal(refusalForTool({ ...base, tool: 'mcp__browser__click', args: {} }).rule, 'no-browser')
    assert.equal(refusalForTool({ ...base, tool: 'site_fill', args: {} }).rule, 'no-sending')
    assert.equal(refusalForTool({ ...base, tool: 'bash', args: { command: 'echo hi' } }).rule, 'no-shell')
    const candidate = join(copy.dir, 'code', 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app', 'x.mjs')
    assert.equal(refusalForTool({ ...base, tool: 'write', args: { file_path: candidate } }).rule, 'write-restricted')
    const patchNever = join(copy.dir, 'code', 'hj', 'lib', 'runs.mjs')
    assert.equal(refusalForTool({ ...base, tool: 'apply_patch', args: { input: `*** Begin Patch\n*** Update File: ${patchNever}\n+x\n*** End Patch` } }).rule, 'never-path')
    assert.equal(refusalForTool({ ...base, tool: 'read', args: { file_path: candidate } }), null)
    assert.equal(refusalForTool({ ...base, tool: 'mcp__hj__brief', args: {} }), null)
    assert.equal(refusalForTool({ ...base, tool: 'run_code', args: { code: 'one()' } }), null)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a missing copy marker or a path with no zone is refused', () => {
  const root = tempHome('haxjobs-scope-bad-')
  try {
    const live = makeLive(root)
    const roots = { runtime: live.runtime, home: live.home, appHome: live.appHome, liveDshHome: live.liveDshHome }
    const copy = makeCreatorCopy({ home: live.home, env: {}, ...roots })
    assert.throws(() => writeInCopy(copy.dir, 'code/unknown-dir/x.js', 'x\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'unknown')
    assert.throws(() => writeInCopy(copy.dir, 'loose.txt', 'x\n', roots), (e) => e instanceof CreatorRefusal && e.code === 'unknown')
    writeFileSync(join(copy.dir, 'creator-copy.json'), '{"schema":"not-ours"}\n')
    assert.throws(() => writeInCopy(copy.dir, join(copy.dir, 'code', 'hj', 'lib', 'next.mjs'), 'x\n', roots), (e) => e instanceof CreatorRefusal)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
