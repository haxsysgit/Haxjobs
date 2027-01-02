// Plan 059: old person-folder skills move into the app home. Every old copy under .agents/skills or .claude/skills is
// backed up under the app home first, shipped and developer copies are skipped, custom guides are carried over without
// overwriting created guides, removed paths are committed in a person repo without touching unrelated changes, and
// every test uses a temporary home. ~/.haxjobs and ~/.haxjobs-dev are never touched.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative } from 'node:path'
import { test } from 'node:test'
import {
  DEV_SKILLS, RETIRED_SKILLS, createdSkillDirs, installedSkillsDir, installShippedSkills, migratePersonSkills,
  personSkillBackupsDir,
} from '../lib/skill-install.mjs'
import { commitAll } from '../lib/git.mjs'
import { initPerson } from '../lib/init.mjs'
import { prepareAppHome } from '../../harness/dsh/bin/serve.mjs'

const REPO = join(import.meta.dirname, '..', '..')
const NOW = new Date('2027-01-02T18:12:31Z')
const STAMP = '20270102T181231Z'
const SUBJECT = 'hj: skills moved old copies to the app home'
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })
const temp = (label) => { const dir = mkdtempSync(join(tmpdir(), label)); made.push(dir); return dir }

const putText = (file, text) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text) }
const skillText = (name, body = name) => `---\nname: ${name}\ndescription: Made-up ${name} guide.\n---\n\n${body}\n`
const putSkill = (root, name, text, extra = {}) => {
  putText(join(root, name, 'SKILL.md'), text)
  for (const [rel, words] of Object.entries(extra)) putText(join(root, name, rel), words)
}
const freshHome = () => {
  const home = temp('hj-skill-migration-')
  installShippedSkills({ home })
  return home
}
const oldSkills = (home, person) => join(home, 'people', person, '.agents', 'skills')
const oldClaudeSkills = (home, person) => join(home, 'people', person, '.claude', 'skills')
const keyOf = (entry, withReason = false) => `${entry.person}/${entry.source}/${entry.skill}${withReason ? `:${entry.reason}` : ''}`
const backupAt = (run, person, rootDir, skill) => join(run, person, rootDir, 'skills', skill)
const gitIn = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim()
const gitRaw = (root, args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' })

/** Every file, folder and mode under a folder, so a dry run or second run can prove nothing changed. */
function tree(dir, base = dir, out = []) {
  if (!existsSync(dir)) return out
  for (const name of readdirSync(dir).sort()) {
    const path = join(dir, name)
    const st = lstatSync(path)
    const rel = relative(base, path).split('\\').join('/')
    if (st.isDirectory()) { out.push(`${rel}/ ${st.mode & 0o777}`); tree(path, base, out) }
    else if (st.isSymbolicLink()) out.push(`${rel} -> ${readlinkSync(path)}`)
    else out.push(`${rel} ${st.mode & 0o777} ${readFileSync(path).toString('base64')}`)
  }
  return out
}

test('migratePersonSkills: backs up every old folder, copies custom guides, skips shipped, developer and retired copies, and tidies empty folders', () => {
  const home = freshHome()
  const ada = oldSkills(home, 'ada')
  const sam = oldSkills(home, 'sam')
  putSkill(ada, 'assess', skillText('assess', 'OLD ASSESS WORDS'))
  putSkill(ada, 'dsh-client-plugin', skillText('dsh-client-plugin', 'OLD DEVELOPER WORDS'))
  putSkill(ada, 'onboard', skillText('onboard', 'OLD RETIRED WORDS'))
  putSkill(ada, 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'), { 'references/notes.md': 'Mitie notes\n' })
  putSkill(sam, 'my-guide', skillText('my-guide', 'MY GUIDE WORDS'))

  const done = migratePersonSkills({ home, now: NOW })
  const backupRun = join(personSkillBackupsDir(home), STAMP)
  assert.equal(done.dry_run, false)
  assert.equal(done.changed, true)
  assert.equal(done.backup_dir, backupRun)
  assert.deepEqual(done.git, [], 'a plain folder without its own history needs no commit')

  // Every old folder was backed up first, under the app home and readable only by its owner.
  assert.deepEqual(done.backedUp.map((x) => keyOf(x)).sort(), [
    'ada/agents/assess', 'ada/agents/dsh-client-plugin', 'ada/agents/onboard', 'ada/agents/site-mitie-apply', 'sam/agents/my-guide',
  ])
  assert.equal(done.backedUp.every((x) => x.reused === false), true)
  assert.equal(readFileSync(join(backupAt(backupRun, 'ada', '.agents', 'assess'), 'SKILL.md'), 'utf8'), skillText('assess', 'OLD ASSESS WORDS'))
  assert.equal(readFileSync(join(backupAt(backupRun, 'ada', '.agents', 'site-mitie-apply'), 'references', 'notes.md'), 'utf8'), 'Mitie notes\n')
  for (const dir of [backupRun, join(backupRun, 'ada'), join(backupRun, 'ada', '.agents'), join(backupRun, 'ada', '.agents', 'skills'), backupAt(backupRun, 'ada', '.agents', 'site-mitie-apply'), join(backupAt(backupRun, 'ada', '.agents', 'site-mitie-apply'), 'references')]) {
    assert.equal(statSync(dir).mode & 0o777, 0o700, `${dir} can only be opened by its owner`)
  }
  for (const file of [join(backupAt(backupRun, 'ada', '.agents', 'assess'), 'SKILL.md'), join(backupAt(backupRun, 'ada', '.agents', 'site-mitie-apply'), 'references', 'notes.md')]) {
    assert.equal(statSync(file).mode & 0o777, 0o600, `${file} can only be read by its owner`)
  }

  // The installed shipped copy is the shipped one, never the old person-folder copy, and developer or retired skills
  // are not installed for Hax.
  assert.equal(readFileSync(join(installedSkillsDir(home), 'assess', 'SKILL.md'), 'utf8'), readFileSync(join(REPO, 'skills', 'assess', 'SKILL.md'), 'utf8'))
  for (const name of ['dsh-client-plugin', 'onboard']) assert.equal(existsSync(join(installedSkillsDir(home), name)), false, name)
  for (const name of DEV_SKILLS) assert.equal(existsSync(join(installedSkillsDir(home), name)), false, `${name} is not installed`)
  for (const name of RETIRED_SKILLS) assert.equal(existsSync(join(installedSkillsDir(home), name)), false, `${name} stays retired`)

  // Custom guides moved whole: the SKILL.md and their own supporting files.
  assert.deepEqual(done.copied.map((x) => keyOf(x)).sort(), ['ada/agents/site-mitie-apply', 'sam/agents/my-guide'])
  assert.equal(readFileSync(join(installedSkillsDir(home), 'site-mitie-apply', 'SKILL.md'), 'utf8'), skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  assert.equal(readFileSync(join(installedSkillsDir(home), 'site-mitie-apply', 'references', 'notes.md'), 'utf8'), 'Mitie notes\n')
  assert.equal(readFileSync(join(installedSkillsDir(home), 'my-guide', 'SKILL.md'), 'utf8'), skillText('my-guide', 'MY GUIDE WORDS'))
  assert.deepEqual(createdSkillDirs(home).map((x) => x.name).sort(), ['my-guide', 'site-mitie-apply'])

  assert.deepEqual(done.skipped.map((x) => keyOf(x, true)).sort(), [
    'ada/agents/assess:shipped', 'ada/agents/dsh-client-plugin:developer', 'ada/agents/onboard:retired',
  ])
  assert.deepEqual(done.conflicts, [])
  assert.deepEqual(done.left, [])
  assert.deepEqual(done.removed.map((x) => keyOf(x, true)).sort(), [
    'ada/agents/assess:shipped', 'ada/agents/dsh-client-plugin:developer', 'ada/agents/onboard:retired', 'ada/agents/site-mitie-apply:copied', 'sam/agents/my-guide:copied',
  ])

  // Leaving no old notes behind, the now-empty .agents/skills and .agents folders are removed.
  for (const person of ['ada', 'sam']) assert.equal(existsSync(join(home, 'people', person, '.agents')), false, `${person} has no old .agents folder`)
  assert.deepEqual(done.cleaned.map((x) => x.path).sort(), [
    'people/ada/.agents', 'people/ada/.agents/skills', 'people/sam/.agents', 'people/sam/.agents/skills',
  ])
})

test('migratePersonSkills: old .claude/skills copies are backed up, classified and removed as well', () => {
  const home = freshHome()
  const cam = oldClaudeSkills(home, 'cam')
  putSkill(cam, 'my-claude-guide', skillText('my-claude-guide', 'CLAUDE GUIDE WORDS'), { 'notes.md': 'Claude guide note\n' })
  const ada = oldClaudeSkills(home, 'ada')
  putSkill(ada, 'assess', skillText('assess', 'OLD CLAUDE ASSESS'))
  putText(join(ada, 'broken', 'notes.txt'), 'no skill file here\n')
  putText(join(home, 'people', 'ada', '.claude', 'keep.txt'), 'Ada keeps this .claude file\n')

  const done = migratePersonSkills({ home, now: NOW })
  const backupRun = join(personSkillBackupsDir(home), STAMP)
  assert.deepEqual(done.backedUp.map((x) => keyOf(x)).sort(), ['ada/claude/assess', 'ada/claude/broken', 'cam/claude/my-claude-guide'])
  assert.equal(statSync(backupRun).mode & 0o777, 0o700)
  assert.equal(readFileSync(join(backupAt(backupRun, 'cam', '.claude', 'my-claude-guide'), 'notes.md'), 'utf8'), 'Claude guide note\n')
  assert.equal(readFileSync(join(backupAt(backupRun, 'ada', '.claude', 'assess'), 'SKILL.md'), 'utf8'), skillText('assess', 'OLD CLAUDE ASSESS'))
  assert.equal(statSync(join(backupAt(backupRun, 'ada', '.claude', 'assess'), 'SKILL.md')).mode & 0o777, 0o600)

  assert.deepEqual(done.copied.map((x) => keyOf(x)), ['cam/claude/my-claude-guide'])
  assert.equal(readFileSync(join(installedSkillsDir(home), 'my-claude-guide', 'SKILL.md'), 'utf8'), skillText('my-claude-guide', 'CLAUDE GUIDE WORDS'))
  assert.equal(readFileSync(join(installedSkillsDir(home), 'my-claude-guide', 'notes.md'), 'utf8'), 'Claude guide note\n')
  assert.deepEqual(done.skipped.map((x) => keyOf(x, true)), ['ada/claude/assess:shipped'])
  assert.deepEqual(done.removed.map((x) => keyOf(x, true)).sort(), ['ada/claude/assess:shipped', 'cam/claude/my-claude-guide:copied'])
  assert.deepEqual(done.left.map((x) => keyOf(x, true)), ['ada/claude/broken:no-skill-md'])

  // cam's .claude held only old skills, so it is removed; ada's still holds a loose note and the corrupt folder.
  assert.equal(existsSync(join(home, 'people', 'cam', '.claude')), false)
  assert.equal(existsSync(join(home, 'people', 'ada', '.claude', 'skills', 'assess')), false)
  assert.equal(existsSync(join(home, 'people', 'ada', '.claude', 'skills', 'broken', 'notes.txt')), true)
  assert.equal(readFileSync(join(home, 'people', 'ada', '.claude', 'keep.txt'), 'utf8'), 'Ada keeps this .claude file\n')
  assert.deepEqual(done.cleaned.map((x) => x.path).sort(), ['people/cam/.claude', 'people/cam/.claude/skills'])
})

test('migratePersonSkills: an app-home guide with the same SKILL.md wins and the old copy is removed', () => {
  const home = freshHome()
  const words = skillText('my-guide', 'THE SAME WORDS')
  putSkill(installedSkillsDir(home), 'my-guide', words)
  const old = oldSkills(home, 'ada')
  putSkill(old, 'my-guide', words)

  const done = migratePersonSkills({ home, now: NOW })
  assert.deepEqual(done.copied, [])
  assert.deepEqual(done.skipped, [{ person: 'ada', source: 'agents', skill: 'my-guide', reason: 'identical' }])
  assert.deepEqual(done.removed, [{ person: 'ada', source: 'agents', skill: 'my-guide', reason: 'identical' }])
  assert.equal(readFileSync(join(installedSkillsDir(home), 'my-guide', 'SKILL.md'), 'utf8'), words)
  assert.equal(existsSync(join(old, 'my-guide')), false)
  assert.equal(existsSync(join(home, 'people', 'ada', '.agents')), false)
  assert.equal(readFileSync(join(backupAt(done.backup_dir, 'ada', '.agents', 'my-guide'), 'SKILL.md'), 'utf8'), words)
})

test('migratePersonSkills: a different app-home guide is kept and the old folder is left as a conflict without a second backup', () => {
  const home = freshHome()
  putSkill(installedSkillsDir(home), 'my-guide', skillText('my-guide', 'APP-HOME WORDS'))
  const old = oldSkills(home, 'ada')
  putSkill(old, 'my-guide', skillText('my-guide', 'OLD PERSON WORDS'))

  const done = migratePersonSkills({ home, now: NOW })
  assert.equal(done.conflicts.length, 1)
  assert.equal(done.conflicts[0].person, 'ada')
  assert.equal(done.conflicts[0].source, 'agents')
  assert.equal(done.conflicts[0].skill, 'my-guide')
  assert.equal(done.conflicts[0].reason, 'different-content')
  assert.equal(done.conflicts[0].existing, join(installedSkillsDir(home), 'my-guide'))
  assert.deepEqual(done.left.map((x) => keyOf(x, true)), ['ada/agents/my-guide:conflict'])
  assert.deepEqual(done.copied, [])
  assert.deepEqual(done.removed, [])
  assert.equal(readFileSync(join(installedSkillsDir(home), 'my-guide', 'SKILL.md'), 'utf8'), skillText('my-guide', 'APP-HOME WORDS'))
  assert.equal(readFileSync(join(old, 'my-guide', 'SKILL.md'), 'utf8'), skillText('my-guide', 'OLD PERSON WORDS'))
  assert.equal(existsSync(join(backupAt(done.backup_dir, 'ada', '.agents', 'my-guide'), 'SKILL.md')), true)
  assert.equal(existsSync(join(old, 'my-guide')), true)
  assert.equal(existsSync(join(home, 'people', 'ada', '.agents')), true)

  // A restart sees the same conflict and the same saved copy: nothing new is written.
  const before = tree(home)
  const again = migratePersonSkills({ home, now: NOW })
  assert.equal(again.changed, false)
  assert.equal(again.backup_dir, null)
  assert.equal(again.backedUp.length, 1)
  assert.equal(again.backedUp[0].reused, true)
  assert.equal(again.conflicts.length, 1)
  assert.deepEqual(again.left.map((x) => keyOf(x, true)), ['ada/agents/my-guide:conflict'])
  assert.deepEqual(tree(home), before)
})

test('migratePersonSkills: a folder without SKILL.md and a loose file in .agents/skills are left in place and reported', () => {
  const home = freshHome()
  const old = oldSkills(home, 'ada')
  putText(join(old, 'broken', 'sub', 'notes.txt'), 'loose notes\n')
  putText(join(old, 'loose.txt'), 'not a skill folder\n')

  const done = migratePersonSkills({ home, now: NOW })
  assert.equal(done.left.find((x) => x.skill === 'broken')?.reason, 'no-skill-md')
  assert.equal(done.left.find((x) => x.skill === 'loose.txt')?.reason, 'not-a-folder')
  assert.deepEqual(done.backedUp.map((x) => keyOf(x)), ['ada/agents/broken'])
  assert.equal(done.copied.length + done.skipped.length + done.removed.length + done.conflicts.length + done.cleaned.length, 0)
  assert.equal(readFileSync(join(old, 'broken', 'sub', 'notes.txt'), 'utf8'), 'loose notes\n')
  assert.equal(readFileSync(join(old, 'loose.txt'), 'utf8'), 'not a skill folder\n')
  assert.equal(readFileSync(join(backupAt(done.backup_dir, 'ada', '.agents', 'broken'), 'sub', 'notes.txt'), 'utf8'), 'loose notes\n')
  assert.equal(existsSync(old), true)
  assert.equal(existsSync(join(home, 'people', 'ada', '.agents')), true)
})

test('migratePersonSkills: dry run reports what would happen for both roots and writes nothing', () => {
  const home = freshHome()
  const agents = oldSkills(home, 'ada')
  const claude = oldClaudeSkills(home, 'ada')
  putSkill(agents, 'assess', skillText('assess', 'OLD ASSESS WORDS'))
  putSkill(agents, 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  putSkill(claude, 'onboard', skillText('onboard', 'OLD ONBOARD WORDS'))
  putSkill(claude, 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  const before = tree(home)

  const done = migratePersonSkills({ home, dryRun: true, now: NOW })
  assert.equal(done.dry_run, true)
  assert.equal(done.changed, false)
  assert.equal(done.backup_dir, join(personSkillBackupsDir(home), STAMP))
  assert.deepEqual(done.backedUp.map((x) => keyOf(x)).sort(), [
    'ada/agents/assess', 'ada/agents/site-mitie-apply', 'ada/claude/onboard', 'ada/claude/site-mitie-apply',
  ])
  assert.deepEqual(done.copied.map((x) => keyOf(x)), ['ada/agents/site-mitie-apply'], 'the second identical copy would be skipped')
  assert.deepEqual(done.skipped.map((x) => keyOf(x, true)).sort(), ['ada/agents/assess:shipped', 'ada/claude/onboard:retired', 'ada/claude/site-mitie-apply:identical'])
  assert.deepEqual(done.removed.map((x) => keyOf(x, true)).sort(), [
    'ada/agents/assess:shipped', 'ada/agents/site-mitie-apply:copied', 'ada/claude/onboard:retired', 'ada/claude/site-mitie-apply:identical',
  ])
  assert.deepEqual(done.cleaned.map((x) => x.path).sort(), ['people/ada/.agents', 'people/ada/.agents/skills', 'people/ada/.claude', 'people/ada/.claude/skills'])

  assert.equal(existsSync(join(home, 'backups')), false, 'no backup folder is made')
  assert.equal(existsSync(join(installedSkillsDir(home), 'site-mitie-apply')), false, 'no guide is copied')
  assert.equal(existsSync(join(agents, 'assess', 'SKILL.md')), true, 'old folders stay')
  assert.equal(existsSync(join(claude, 'onboard', 'SKILL.md')), true, 'old folders stay')
  assert.equal(existsSync(join(home, 'people', 'ada', '.agents')), true, 'empty folders stay')
  assert.equal(existsSync(join(home, 'people', 'ada', '.claude')), true, 'empty folders stay')
  assert.deepEqual(tree(home), before, 'the whole home is unchanged')
})

test('migratePersonSkills: empty .agents/skills, .agents, .claude/skills and .claude folders are removed and a second run changes nothing', () => {
  const home = freshHome()
  mkdirSync(join(home, 'people', 'ada', '.agents', 'skills'), { recursive: true })
  mkdirSync(join(home, 'people', 'tara', '.claude', 'skills'), { recursive: true })
  mkdirSync(join(home, 'people', 'sam', '.agents'), { recursive: true })
  const old = oldSkills(home, 'kit')
  putSkill(old, 'assess', skillText('assess', 'OLD ASSESS WORDS'))
  putSkill(old, 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  putText(join(home, 'people', 'sam', '.agents', 'keep.txt'), 'Sam keeps another note here\n')

  const first = migratePersonSkills({ home, now: NOW })
  assert.equal(first.changed, true)
  assert.deepEqual(first.copied.map((x) => keyOf(x)), ['kit/agents/site-mitie-apply'])
  for (const gone of [
    join(home, 'people', 'ada', '.agents', 'skills'),
    join(home, 'people', 'ada', '.agents'),
    join(home, 'people', 'tara', '.claude', 'skills'),
    join(home, 'people', 'tara', '.claude'),
    join(home, 'people', 'kit', '.agents', 'skills'),
    join(home, 'people', 'kit', '.agents'),
  ]) assert.equal(existsSync(gone), false, `${gone} is removed when empty`)
  assert.equal(existsSync(join(home, 'people', 'ada')), true, 'the person folder itself stays')
  assert.equal(existsSync(join(home, 'people', 'sam', '.agents')), true, 'a non-empty .agents stays')
  assert.equal(readFileSync(join(home, 'people', 'sam', '.agents', 'keep.txt'), 'utf8'), 'Sam keeps another note here\n')
  assert.equal(first.cleaned.some((x) => x.path === 'people/ada/.agents/skills'), true)
  assert.equal(first.cleaned.some((x) => x.path === 'people/ada/.agents'), true)
  assert.equal(first.cleaned.some((x) => x.path === 'people/tara/.claude/skills'), true)
  assert.equal(first.cleaned.some((x) => x.path === 'people/tara/.claude'), true)
  assert.equal(first.cleaned.some((x) => x.path === 'people/sam/.agents'), false)

  const before = tree(home)
  const second = migratePersonSkills({ home, now: NOW })
  assert.equal(second.changed, false)
  assert.equal(second.backup_dir, null)
  assert.deepEqual({
    backedUp: second.backedUp, copied: second.copied, skipped: second.skipped, conflicts: second.conflicts,
    left: second.left, removed: second.removed, cleaned: second.cleaned, git: second.git,
  }, { backedUp: [], copied: [], skipped: [], conflicts: [], left: [], removed: [], cleaned: [], git: [] })
  assert.deepEqual(tree(home), before)
})

test('migratePersonSkills: in a person repo it commits only the removed skill paths and leaves unrelated changes alone', () => {
  const home = temp('hj-skill-migration-git-')
  const person = initPerson('Ada Example', { home, now: NOW })
  const root = person.dir
  putSkill(join(root, '.agents', 'skills'), 'assess', skillText('assess', 'OLD AGENTS ASSESS'))
  putSkill(join(root, '.agents', 'skills'), 'site-mitie-apply', skillText('site-mitie-apply', 'OLD AGENTS MITIE'))
  putSkill(join(root, '.claude', 'skills'), 'onboard', skillText('onboard', 'OLD CLAUDE ONBOARD'))
  putSkill(join(root, '.claude', 'skills'), 'claude-guide', skillText('claude-guide', 'OLD CLAUDE GUIDE'))
  assert.equal(commitAll(root, 'test', 'old skill copies', home), 'hj: test old skill copies')
  const commitsBefore = Number(gitIn(root, ['rev-list', '--count', 'HEAD']))

  // Unrelated work in the person repo: one unstaged edit, one untracked file, one staged file.
  const targetFile = join(root, 'campaign', 'targeting.md')
  writeFileSync(targetFile, `${readFileSync(targetFile, 'utf8')}\nUnrelated targeting edit\n`)
  writeFileSync(join(root, 'unrelated-note.txt'), 'unrelated untracked note\n')
  writeFileSync(join(root, 'staged-note.txt'), 'unrelated staged note\n')
  execFileSync('git', ['-C', root, 'add', 'staged-note.txt'])

  // Dry run plans the commit but writes nothing and makes no commit.
  const dry = migratePersonSkills({ home, dryRun: true, now: NOW })
  assert.equal(dry.git.length, 1)
  assert.equal(dry.git[0].person, 'ada')
  assert.equal(dry.git[0].planned, true)
  assert.equal(dry.git[0].committed, false)
  assert.equal(dry.git[0].subject, SUBJECT)
  assert.deepEqual(dry.git[0].paths.sort(), ['.agents/skills/assess', '.agents/skills/site-mitie-apply', '.claude/skills/claude-guide', '.claude/skills/onboard'])
  assert.deepEqual(dry.git[0].requested.sort(), dry.git[0].paths)
  assert.equal(existsSync(join(root, '.agents', 'skills', 'assess')), true, 'dry run removes nothing')
  assert.equal(Number(gitIn(root, ['rev-list', '--count', 'HEAD'])), commitsBefore)
  assert.equal(existsSync(personSkillBackupsDir(home)), false)

  const done = migratePersonSkills({ home, now: NOW })
  assert.equal(done.changed, true)
  assert.equal(done.git.length, 1)
  assert.equal(done.git[0].committed, true)
  assert.equal(done.git[0].subject, SUBJECT)
  assert.equal(done.git[0].error, null)
  assert.deepEqual(done.git[0].paths.sort(), ['.agents/skills/assess', '.agents/skills/site-mitie-apply', '.claude/skills/claude-guide', '.claude/skills/onboard'])
  assert.deepEqual(done.copied.map((x) => keyOf(x)).sort(), ['ada/agents/site-mitie-apply', 'ada/claude/claude-guide'])
  assert.equal(Number(gitIn(root, ['rev-list', '--count', 'HEAD'])), commitsBefore + 1)
  assert.equal(gitIn(root, ['log', '-1', '--format=%s']), SUBJECT)
  assert.deepEqual(gitIn(root, ['show', '--name-only', '--format=', 'HEAD']).split('\n').filter(Boolean).sort(), [
    '.agents/skills/assess/SKILL.md', '.agents/skills/site-mitie-apply/SKILL.md',
    '.claude/skills/claude-guide/SKILL.md', '.claude/skills/onboard/SKILL.md',
  ])
  assert.equal(existsSync(join(root, '.agents')), false)
  assert.equal(existsSync(join(root, '.claude')), false)
  assert.equal(existsSync(join(installedSkillsDir(home), 'site-mitie-apply', 'SKILL.md')), true)
  assert.equal(existsSync(join(installedSkillsDir(home), 'claude-guide', 'SKILL.md')), true)

  // Only the removed skill paths were committed; the unrelated edits are still there as they were.
  const status = gitRaw(root, ['status', '--porcelain']).split('\n').filter(Boolean).sort()
  assert.deepEqual(status, [' M campaign/targeting.md', '?? unrelated-note.txt', 'A  staged-note.txt'].sort())
  assert.equal(readFileSync(targetFile, 'utf8').includes('Unrelated targeting edit'), true)
  assert.equal(existsSync(join(root, 'unrelated-note.txt')), true)
  assert.equal(gitIn(root, ['show', '--name-only', '--format=', 'HEAD']).includes('campaign/targeting.md'), false)

  // A second run changes nothing and makes no new commit.
  const before = { log: gitIn(root, ['log', '--oneline']), status: gitRaw(root, ['status', '--porcelain']) }
  const again = migratePersonSkills({ home, now: NOW })
  assert.equal(again.changed, false)
  assert.deepEqual(again.git, [])
  assert.deepEqual(again.removed, [])
  assert.deepEqual({ log: gitIn(root, ['log', '--oneline']), status: gitRaw(root, ['status', '--porcelain']) }, before)
})

test('migratePersonSkills: when the git commit fails it restores the old copies and a later run commits them', () => {
  const home = temp('hj-skill-migration-git-fail-')
  const person = initPerson('Ada Example', { home, now: NOW })
  const root = person.dir
  putSkill(join(root, '.agents', 'skills'), 'assess', skillText('assess', 'OLD AGENTS ASSESS'))
  putSkill(join(root, '.agents', 'skills'), 'site-mitie-apply', skillText('site-mitie-apply', 'OLD AGENTS MITIE'))
  putSkill(join(root, '.claude', 'skills'), 'onboard', skillText('onboard', 'OLD CLAUDE ONBOARD'))
  assert.equal(commitAll(root, 'test', 'old skill copies', home), 'hj: test old skill copies')
  const commitsBefore = Number(gitIn(root, ['rev-list', '--count', 'HEAD']))
  const hook = join(root, '.git', 'hooks', 'pre-commit')
  writeFileSync(hook, '#!/bin/sh\nexit 1\n')
  chmodSync(hook, 0o755)
  execFileSync('git', ['-C', root, 'config', 'core.hooksPath', join(root, '.git', 'hooks')])

  const failed = migratePersonSkills({ home, now: NOW })
  assert.equal(failed.git.length, 1)
  assert.equal(failed.git[0].committed, false)
  assert.match(failed.git[0].error, /git commit failed/)
  assert.equal(failed.git[0].restored, 3)
  assert.deepEqual(failed.removed, [])
  assert.deepEqual(failed.copied, [])
  assert.deepEqual(failed.skipped, [])
  assert.deepEqual(failed.left.map((x) => keyOf(x, true)).sort(), [
    'ada/agents/assess:git-commit-failed', 'ada/agents/site-mitie-apply:git-commit-failed', 'ada/claude/onboard:git-commit-failed',
  ])
  assert.equal(existsSync(join(root, '.agents', 'skills', 'assess', 'SKILL.md')), true, 'the old copies are restored')
  assert.equal(existsSync(join(root, '.agents', 'skills', 'site-mitie-apply', 'SKILL.md')), true)
  assert.equal(existsSync(join(root, '.claude', 'skills', 'onboard', 'SKILL.md')), true)
  assert.equal(existsSync(join(installedSkillsDir(home), 'site-mitie-apply')), false, 'the copy made before the failure is undone')
  assert.equal(existsSync(join(backupAt(failed.backup_dir, 'ada', '.agents', 'assess'), 'SKILL.md')), true, 'the backup stays')
  assert.equal(Number(gitIn(root, ['rev-list', '--count', 'HEAD'])), commitsBefore)
  assert.equal(gitIn(root, ['status', '--porcelain']), '', 'the person repo is clean again')

  // Remove the failing hook: the next run migrates and commits the same paths.
  rmSync(hook, { force: true })
  execFileSync('git', ['-C', root, 'config', '--unset', 'core.hooksPath'])
  const done = migratePersonSkills({ home, now: NOW })
  assert.equal(done.git.length, 1)
  assert.equal(done.git[0].committed, true)
  assert.equal(done.git[0].subject, SUBJECT)
  assert.equal(done.removed.length, 3)
  assert.equal(done.backedUp.every((x) => x.reused === true), true, 'the saved backup is reused')
  assert.equal(existsSync(join(root, '.agents')), false)
  assert.equal(existsSync(join(root, '.claude')), false)
  assert.equal(existsSync(join(installedSkillsDir(home), 'site-mitie-apply', 'SKILL.md')), true)
  assert.equal(Number(gitIn(root, ['rev-list', '--count', 'HEAD'])), commitsBefore + 1)
  assert.equal(gitIn(root, ['log', '-1', '--format=%s']), SUBJECT)
  assert.equal(gitIn(root, ['status', '--porcelain']), '')
})

test('prepareAppHome and hj init run the migration after installing the shipped skills', () => {
  // App start: serve prepares the home, installs the shipped skills, then moves the old person guide.
  const served = temp('hj-skill-migrate-serve-')
  putSkill(oldSkills(served, 'ada'), 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  const prepared = prepareAppHome({ home: served, now: NOW, log: () => {} })
  assert.ok(prepared && prepared.skills.length >= 36)
  assert.ok(prepared.migration, 'prepareAppHome reports the migration')
  assert.deepEqual(prepared.migration.copied.map((x) => keyOf(x)), ['ada/agents/site-mitie-apply'])
  assert.equal(readFileSync(join(installedSkillsDir(served), 'site-mitie-apply', 'SKILL.md'), 'utf8'), skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  assert.equal(existsSync(join(served, 'people', 'ada', '.agents')), false)
  assert.equal(existsSync(join(backupAt(prepared.migration.backup_dir, 'ada', '.agents', 'site-mitie-apply'), 'SKILL.md')), true)

  // Making a second person in an old home also settles the people already there.
  const initialised = temp('hj-skill-migrate-init-')
  putSkill(oldSkills(initialised, 'old'), 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  installShippedSkills({ home: initialised })
  const person = initPerson('Ada Example', { home: initialised, now: NOW })
  assert.equal(person.id, 'ada')
  assert.equal(readFileSync(join(installedSkillsDir(initialised), 'site-mitie-apply', 'SKILL.md'), 'utf8'), skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  assert.equal(existsSync(join(initialised, 'people', 'old', '.agents')), false)

  // install-profile with an app home does the same.
  const installed = temp('hj-skill-migrate-profile-')
  const profileHome = temp('hj-skill-migrate-profile-dsh-')
  putSkill(oldSkills(installed, 'ada'), 'site-mitie-apply', skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  const out = execFileSync(process.execPath, [
    join(REPO, 'scripts', 'install-profile.mjs'), '--home', profileHome, '--profile', 'HaxJobsMigrateTest', '--no-install', '--app-home', installed,
  ], { cwd: REPO, encoding: 'utf8' })
  assert.match(out, /old person skills: 1 backed up, 1 guide\(s\) copied/)
  assert.equal(readFileSync(join(installedSkillsDir(installed), 'site-mitie-apply', 'SKILL.md'), 'utf8'), skillText('site-mitie-apply', 'MITIE OLD WORDS'))
  assert.equal(existsSync(join(installed, 'people', 'ada', '.agents')), false)
})
