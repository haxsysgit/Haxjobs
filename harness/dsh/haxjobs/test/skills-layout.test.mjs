// The skills split (owner, 2 January 2027): shipped Hax skills live in skills/ and are installed into the app home's
// .agents/skills; build and design skills stay in .agents/skills, copied to .claude/skills. Hax loads the preset root
// and the app home folder, never the repository's .agents folder or an old person-folder copy: old person-folder notes
// are moved into the app home by skill-install.mjs.
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import {
  DEV_SKILLS, createdSkillDirs, installShippedSkills, installedSkillsDir, readShippedManifest,
  shippedManifestFile, shippedSkillFile, shippedSkillsSource,
} from '../../../../hj/lib/skill-install.mjs'
import { prepareAppHome } from '../../bin/serve.mjs'
import { writePerson } from '../../../../hj/test/helpers.mjs'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const namesIn = (dir) => (existsSync(dir) ? readdirSync(dir).sort().filter((name) => existsSync(join(dir, name, 'SKILL.md'))) : [])
const made = []
test.after(() => { for (const dir of made) rmSync(dir, { recursive: true, force: true }) })
const temp = (label) => { const dir = mkdtempSync(join(tmpdir(), label)); made.push(dir); return dir }
const putSkill = (root, name, text = `# ${name}\n`) => {
  mkdirSync(join(root, name), { recursive: true })
  writeFileSync(join(root, name, 'SKILL.md'), `---\nname: ${name}\ndescription: Made-up ${name} skill.\n---\n\n${text}`)
}

test('the split: Hax skills are in skills/, developer skills in .agents/skills and mirrored to .claude/skills', () => {
  const shipped = namesIn(join(REPO, 'skills'))
  const dev = namesIn(join(REPO, '.agents', 'skills'))
  const claude = namesIn(join(REPO, '.claude', 'skills'))
  assert.deepEqual(dev, [...DEV_SKILLS].sort())
  assert.deepEqual(claude, dev, '.claude/skills is the developer catalog')
  assert.ok(shipped.length >= 36, `expected the shipped set, saw ${shipped.length}`)
  for (const name of ['agency-register', 'assess', 'discover-recon', 'discover-sweep', 'draft', 'elicitation', 'haxjobs-artifacts', 'hax-voice', 'improve-model', 'lead', 'modelling', 'pack', 'site-own-page-apply', 'strategy']) {
    assert.ok(shipped.includes(name), `skills/${name} is shipped`)
  }
  assert.equal(shipped.includes('site-mitie-apply'), false, 'an employer-specific site skill is not shipped')
  for (const name of shipped) {
    assert.equal(DEV_SKILLS.includes(name), false, `skills/${name} must not be a developer skill`)
    assert.equal(existsSync(join(REPO, '.agents', 'skills', name)), false, `${name} is not in the developer folder`)
    assert.equal(existsSync(join(REPO, '.claude', 'skills', name)), false, `${name} is not in the Claude developer catalog`)
    assert.equal(existsSync(join(REPO, 'skills', name, 'SKILL.md')), true, `skills/${name}/SKILL.md exists`)
  }
  assert.equal(shippedSkillsSource(), join(REPO, 'skills'))
  // An installed copy of the code finds the @haxsys/skills package beside it instead of a checkout skills/ folder.
  assert.equal(shippedSkillsSource({ code: temp('hax-skills-no-checkout-') }), join(REPO, 'skills'))
})

test('installing ships the whole Hax set into the app home and nothing for developers', () => {
  const home = temp('hax-skills-home-')
  const done = installShippedSkills({ home })
  const shipped = namesIn(join(REPO, 'skills'))
  assert.equal(done.dir, join(home, '.agents', 'skills'))
  assert.deepEqual([...done.installed].sort(), shipped)
  assert.deepEqual([...done.updated], [])
  assert.deepEqual([...done.kept], [])
  assert.equal(done.manifest, shippedManifestFile(home))
  assert.deepEqual(readShippedManifest(home).skills, shipped)
  for (const name of shipped) assert.equal(existsSync(join(installedSkillsDir(home), name, 'SKILL.md')), true, name)
  for (const name of DEV_SKILLS) assert.equal(existsSync(join(installedSkillsDir(home), name)), false, `${name} is never installed`)
  const again = installShippedSkills({ home })
  assert.equal(again.changed, false, 'a second start changes nothing')
  assert.deepEqual([...again.installed], [])
  assert.deepEqual([...again.updated], [])
  assert.equal(again.manifest_written, false)
})

test('the installer updates its own skills, removes obsolete ones, and never overwrites a created or unknown skill', () => {
  const base = temp('hax-skills-owner-')
  const source = join(base, 'source')
  const home = join(base, 'home')
  putSkill(source, 'alpha', 'source alpha v1\n')
  putSkill(source, 'beta', 'source beta v1\n')
  mkdirSync(join(home, '.agents', 'skills', 'custom'), { recursive: true })
  writeFileSync(join(home, '.agents', 'skills', 'custom', 'SKILL.md'), '---\nname: custom\ndescription: A made-up created skill.\n---\n\nCustom words\n')
  putSkill(join(home, '.agents', 'skills'), 'alpha', 'my own alpha\n')

  const first = installShippedSkills({ home, source })
  assert.deepEqual([...first.installed], ['beta'])
  assert.deepEqual([...first.kept], ['alpha'], 'an existing folder the manifest does not know is left alone')
  assert.equal(readFileSync(join(home, '.agents', 'skills', 'alpha', 'SKILL.md'), 'utf8').includes('my own alpha'), true)
  assert.deepEqual(readShippedManifest(home).skills, ['beta'])
  assert.deepEqual(createdSkillDirs(home).map((s) => s.name), ['alpha', 'custom'])

  // A home where the installer owns both skills: a later source change updates one, removes one and adds one.
  const owned = join(base, 'owned')
  putSkill(source, 'gamma', 'source gamma v1\n')
  const start = installShippedSkills({ home: owned, source })
  assert.deepEqual([...start.installed].sort(), ['alpha', 'beta', 'gamma'])
  mkdirSync(join(owned, '.agents', 'skills', 'mine'), { recursive: true })
  writeFileSync(join(owned, '.agents', 'skills', 'mine', 'SKILL.md'), '---\nname: mine\ndescription: A made-up created skill.\n---\n\nMine\n')
  rmSync(join(source, 'beta'), { recursive: true, force: true })
  writeFileSync(join(source, 'alpha', 'SKILL.md'), '---\nname: alpha\ndescription: Made-up alpha skill.\n---\n\nsource alpha v2\n')
  putSkill(source, 'delta', 'source delta v1\n')
  const next = installShippedSkills({ home: owned, source })
  assert.deepEqual([...next.updated], ['alpha'])
  assert.deepEqual([...next.removed], ['beta'])
  assert.deepEqual([...next.installed], ['delta'])
  assert.deepEqual(readShippedManifest(owned).skills, ['alpha', 'delta', 'gamma'])
  assert.equal(readFileSync(join(owned, '.agents', 'skills', 'alpha', 'SKILL.md'), 'utf8').includes('source alpha v2'), true)
  assert.equal(existsSync(join(owned, '.agents', 'skills', 'beta')), false)
  assert.equal(readFileSync(join(owned, '.agents', 'skills', 'mine', 'SKILL.md'), 'utf8').includes('Mine'), true, 'a created skill is never removed')
  assert.deepEqual(createdSkillDirs(owned).map((s) => s.name), ['mine'])
})

test('a broken manifest leaves existing folders alone and a developer skill cannot be shipped', () => {
  const base = temp('hax-skills-broken-')
  const source = join(base, 'source')
  const home = join(base, 'home')
  putSkill(source, 'alpha', 'source alpha\n')
  putSkill(join(home, '.agents', 'skills'), 'alpha', 'my own alpha\n')
  mkdirSync(join(home, '.agents'), { recursive: true })
  writeFileSync(join(home, '.agents', 'shipped-skills.json'), '{not json')
  const done = installShippedSkills({ home, source })
  assert.match(done.manifest_error, /cannot be read/)
  assert.deepEqual([...done.kept], ['alpha'])
  assert.equal(readFileSync(join(home, '.agents', 'skills', 'alpha', 'SKILL.md'), 'utf8').includes('my own alpha'), true)
  assert.deepEqual(readShippedManifest(home).skills, [])
  const bad = join(base, 'bad-source')
  putSkill(bad, 'haxjobs-build', 'a build skill in the shipped set\n')
  assert.throws(() => installShippedSkills({ home: join(base, 'bad-home'), source: bad }), /must not be in the shipped skills/)
})

test('serve prepares the app home with the shipped skills, and hj-context reads the installed copy', async () => {
  const home = temp('hax-skills-serve-')
  const done = prepareAppHome({ home, log: () => {} })
  assert.ok(done && done.skills.length >= 36)
  const packaged = temp('hax-skills-packed-home-')
  const fallback = prepareAppHome({ home: packaged, repo: temp('hax-skills-packed-code-'), log: () => {} })
  assert.ok(fallback && fallback.skills.length >= 36, 'a served profile without a checkout skills/ folder uses the package')
  assert.equal(existsSync(join(home, '.agents', 'skills', 'assess', 'SKILL.md')), true)
  assert.equal(existsSync(join(home, '.agents', 'skills', 'haxjobs-build')), false)

  const registry = JSON.parse(readFileSync(join(REPO, 'hj', 'data', 'sites', 'registry.json'), 'utf8'))
  const skill = registry.sites.flatMap((site) => [...(site.skills ?? []), ...Object.values(site.actions ?? {}).flatMap((a) => a.skills ?? [])]).find((name) => existsSync(join(home, '.agents', 'skills', name, 'SKILL.md')))
  assert.ok(skill, 'the registry names a shipped skill')
  writeFileSync(join(home, '.agents', 'skills', skill, 'SKILL.md'), '---\nname: ' + skill + '\ndescription: Installed copy marker.\n---\n\nINSTALLED COPY MARKER\n')
  assert.equal(shippedSkillFile(skill, { home }), join(home, '.agents', 'skills', skill, 'SKILL.md'))
  const { apply } = await import('../hj-context/index.js')
  const registered = []
  apply({
    get: (name) => (name === 'skills' ? { register: (entry) => registered.push(entry) } : null),
    effect: (fn) => fn(), on: () => {},
  }, { home, workspace: null })
  const entry = registered.find((row) => row.name === skill)
  assert.ok(entry, `${skill} is registered as a skill`)
  assert.match(entry.content, /INSTALLED COPY MARKER/)
})

test('serve moves old person-folder notes into the app home, with a backup, before Hax loads skills', () => {
  const home = temp('hax-skills-serve-migrate-')
  putSkill(join(home, 'people', 'ada', '.agents', 'skills'), 'site-mitie-apply')
  const done = prepareAppHome({ home, now: new Date('2027-01-02T18:12:31Z'), log: () => {} })
  assert.ok(done && done.migration)
  assert.deepEqual(done.migration.copied.map((x) => x.skill), ['site-mitie-apply'])
  assert.equal(existsSync(join(installedSkillsDir(home), 'site-mitie-apply', 'SKILL.md')), true)
  assert.equal(existsSync(join(home, 'people', 'ada', '.agents')), false)
  assert.equal(existsSync(join(done.migration.backup_dir, 'ada', '.agents', 'skills', 'site-mitie-apply', 'SKILL.md')), true)
  assert.equal(done.skills.includes('site-mitie-apply'), false, 'a migrated person guide is not a shipped skill')
})

test('Hax cannot write app-home skills directly: a guide goes through Creator Hax', async () => {
  const root = temp('hax-skills-roles-')
  writePerson(root)
  const home = temp('hax-skills-roles-home-')
  const old = process.env.HAXJOBS_HOME
  process.env.HAXJOBS_HOME = home
  try {
    const { fileRefusal } = await import('../../../../hj/lib/roles.mjs')
    const out = fileRefusal(root, { agent: 'hax', file: join(home, '.agents', 'skills', 'assess', 'SKILL.md') })
    assert.equal(out?.rule, 'role-creator')
    assert.match(out?.reason ?? '', /app home/)
    assert.equal(fileRefusal(root, { agent: 'hax', file: join(root, 'model', 'build.json') }), null, 'ordinary Hax writes still pass this check')
  } finally {
    if (old === undefined) delete process.env.HAXJOBS_HOME
    else process.env.HAXJOBS_HOME = old
  }
})
