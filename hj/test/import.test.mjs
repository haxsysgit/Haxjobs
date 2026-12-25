// Plan 022 slice 2: `hj import campaign`, test first.
// A source with the old repo layout and a hax.person.json becomes a person folder by the manifest's path keys.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync, copyFileSync, cpSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { initPerson } from '../lib/init.mjs'
import { importCampaign } from '../lib/importer.mjs'

const LIVE_HOME = join(homedir(), '.haxjobs')
const OLD_PATHS = {
  applicant_model: 'Arinze_Applicant_Model.json',
  model_sources: 'model',
  answer_bank: 'Arinze_Answer_Bank.json',
  targeting: 'campaign/targeting.md',
  decisions: 'campaign/surfaces/DECISIONS.md',
  person_rules: 'campaign/person-rules.md',
  owner_actions: 'campaign/owner-actions.md',
  policy: 'campaign/surfaces/policy.json',
  cv_dir: 'campaign/cv',
  cv_style: 'campaign/cv/cv-style.html',
  applications: 'campaign/applications',
  timeline: 'campaign/timeline.jsonl',
  watch_inbox: 'campaign/watch/inbox',
}

/** A small campaign in the old layout, with a real (empty) model made by initPerson. */
function oldCampaign() {
  const home = mkdtempSync(join(tmpdir(), 'hj-old-'))
  const sourcePerson = initPerson('Old Source', { home: join(home, 'source-home') })
  const from = join(home, 'old')
  mkdirSync(from, { recursive: true })
  const write = (rel, text) => {
    mkdirSync(join(from, rel, '..'), { recursive: true })
    writeFileSync(join(from, rel), text)
  }
  writeFileSync(join(from, 'hax.person.json'), JSON.stringify({
    schema: 'hax.person/1',
    person: { id: 'arinze', full_name: 'Arinze Elenasulu', file_stem: 'Arinze_Elenasulu' },
    campaign: { id: 'arinze-c1' },
    paths: OLD_PATHS,
  }, null, 2))
  write('Arinze_Answer_Bank.json', JSON.stringify({ bank_id: 'old-bank', entries: [{ id: 'question/sponsorship', wordings: ['Do you need sponsorship?'], answer_from: 'rule', rule: 'the right-to-work route says no sponsorship is needed', autonomy: 'agent_fills' }] }))
  write('campaign/targeting.md', '# Targeting\nOLD TARGETING\n')
  write('campaign/surfaces/DECISIONS.md', '# Decisions\nOLD DECISIONS\n')
  write('campaign/person-rules.md', '# Rules\nOLD RULES\n')
  write('campaign/owner-actions.md', '# Owner actions\nOLD ACTIONS\n')
  write('campaign/surfaces/policy.json', '{"surface":"old"}\n')
  write('campaign/timeline.jsonl', '{"event":"role/scored","app_id":"2026-11-01-acme-analyst"}\n')
  write('campaign/applications/2026-11-01-acme-analyst/posting.md', '# Acme analyst\nOLD POSTING\n')
  write('campaign/cv/base.md', '# Base CV\nOLD CV\n')
  write('campaign/cv/cv-style.html', '<p>old style</p>\n')
  write('campaign/network/agencies.json', '{"agencies":[]}\n')
  write('campaign/sites/employers.json', '{"employers":[]}\n')
  write('campaign/watch/inbox/2026-11-01.json', '{"seen":[]}\n')
  write('campaign/positioning/positioning.json', '{"not_automatic":[]}\n')
  write('campaign/profiles.json', '{"profiles":[]}\n')
  write('campaign/companies.md', '# Companies\nnot copied\n')
  write('campaign/secrets/key.txt', 'SECRET\n')
  write('campaign/mail/.secrets.env', 'MAIL_SECRET=1\n')
  write('campaign/mail/accounts.json', '[]\n')
  write('campaign/mail/apply/2026-11/message.json', '{"subject":"private"}\n')
  write('.env', 'SECRET=1\n')
  cpSync(join(sourcePerson.dir, 'model'), join(from, 'model'), { recursive: true })
  copyFileSync(join(from, 'model', 'build.json'), join(from, 'Arinze_Applicant_Model.json'))
  return { home, from }
}

function newTarget() {
  const home = mkdtempSync(join(tmpdir(), 'hj-target-'))
  const person = initPerson('Arinze Elenasulu', { home, id: 'arinze-campaign' })
  return { home, person }
}

function snapshot(dir) {
  const out = []
  const walk = (rel) => {
    for (const name of readdirSync(join(dir, rel)).sort()) {
      if (name === '.git') continue
      const path = join(rel, name)
      const full = join(dir, path)
      if (statSync(full).isDirectory()) { out.push(`${path}/`); walk(path) }
      else out.push(`${path}:${readFileSync(full, 'utf8')}`)
    }
  }
  walk('')
  return out
}

test('022: import copies every manifest path to its new place', () => {
  const { home, from } = oldCampaign()
  const { home: targetHome, person } = newTarget()
  try {
    const r = importCampaign({ from, to: person.dir })
    assert.ok(r.copied.length >= 10, `copied ${r.copied.length} paths`)
    assert.match(readFileSync(join(person.dir, 'bank.json'), 'utf8'), /Do you need sponsorship/)
    assert.match(readFileSync(join(person.dir, 'campaign', 'decisions.md'), 'utf8'), /OLD DECISIONS/)
    assert.match(readFileSync(join(person.dir, 'rules.md'), 'utf8'), /OLD RULES/)
    assert.match(readFileSync(join(person.dir, 'campaign', 'timeline.jsonl'), 'utf8'), /role\/scored/)
    assert.ok(existsSync(join(person.dir, 'campaign', 'applications', '2026-11-01-acme-analyst', 'posting.md')))
    assert.ok(existsSync(join(person.dir, 'model', 'build.json')))
    assert.ok(existsSync(join(person.dir, 'campaign', 'imported.json')))
    const log = execFileSync('git', ['log', '--oneline'], { cwd: person.dir, encoding: 'utf8' })
    assert.match(log, /import campaign/)
    assert.equal(r.built, true)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(targetHome, { recursive: true, force: true })
  }
})

test('022: import never copies the mail store, secrets or env files, and copies the campaign folders no key names', () => {
  const { home, from } = oldCampaign()
  const { home: targetHome, person } = newTarget()
  try {
    importCampaign({ from, to: person.dir })
    assert.equal(existsSync(join(person.dir, 'campaign', 'secrets')), false)
    assert.equal(existsSync(join(person.dir, 'campaign', 'mail', '.secrets.env')), false)
    assert.equal(existsSync(join(person.dir, 'campaign', 'mail', 'accounts.json')), false)
    assert.equal(existsSync(join(person.dir, 'campaign', 'mail', 'apply')), false, 'no mail messages are imported')
    assert.equal(existsSync(join(person.dir, '.env')), false)
    assert.equal(existsSync(join(person.dir, 'campaign', 'companies.md')), false)
    assert.ok(existsSync(join(person.dir, 'campaign', 'cv', 'base.md')), 'CVs are campaign data and still copied')
    assert.ok(existsSync(join(person.dir, 'campaign', 'network', 'agencies.json')))
    assert.ok(existsSync(join(person.dir, 'campaign', 'sites', 'employers.json')))
    assert.ok(existsSync(join(person.dir, 'campaign', 'watch', 'inbox', '2026-11-01.json')))
    assert.ok(existsSync(join(person.dir, 'campaign', 'profiles.json')))
    assert.ok(existsSync(join(person.dir, 'campaign', 'surfaces', 'policy.json')))
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(targetHome, { recursive: true, force: true })
  }
})

test('022: import refuses a target under the live home, including through a symlink', () => {
  const { home, from } = oldCampaign()
  try {
    assert.throws(() => importCampaign({ from, to: join(LIVE_HOME, 'people', 'x') }), /live home/)
    const linkHome = mkdtempSync(join(tmpdir(), 'hj-link-'))
    try {
      // The guard follows the symlink, so the live home must exist for the check to resolve it.
      mkdirSync(LIVE_HOME, { recursive: true })
      symlinkSync(LIVE_HOME, join(linkHome, 'live'))
      assert.throws(() => importCampaign({ from, to: join(linkHome, 'live') }), /live home/)
    } finally {
      rmSync(linkHome, { recursive: true, force: true })
    }
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})

test('022: a second import is refused without --replace, and replace keeps onboarding and history', () => {
  const { home, from } = oldCampaign()
  const { home: targetHome, person } = newTarget()
  try {
    importCampaign({ from, to: person.dir })
    const onboarding = readFileSync(join(person.dir, 'onboarding.json'), 'utf8')
    const commits = execFileSync('git', ['log', '--oneline'], { cwd: person.dir, encoding: 'utf8' }).trim().split('\n').length
    assert.throws(() => importCampaign({ from, to: person.dir }), /already|replace/)
    importCampaign({ from, to: person.dir, replace: true })
    assert.equal(readFileSync(join(person.dir, 'onboarding.json'), 'utf8'), onboarding)
    const after = execFileSync('git', ['log', '--oneline'], { cwd: person.dir, encoding: 'utf8' }).trim().split('\n').length
    assert.ok(after > commits, `history kept and extended (${commits} to ${after})`)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(targetHome, { recursive: true, force: true })
  }
})

test('022: a dry run writes nothing', () => {
  const { home, from } = oldCampaign()
  const { home: targetHome, person } = newTarget()
  try {
    const before = snapshot(person.dir)
    const r = importCampaign({ from, to: person.dir, dryRun: true })
    assert.ok(r.dry_run)
    assert.equal(r.built, false)
    assert.deepEqual(snapshot(person.dir), before)
  } finally {
    rmSync(home, { recursive: true, force: true })
    rmSync(targetHome, { recursive: true, force: true })
  }
})
