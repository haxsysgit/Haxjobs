// `hj init`: one person's folder, from nothing, inside the app's home (Plan 021).
//
// The folder is the person's workspace: their manifest, model, documents, bank, rules, campaign
// and history. Code never goes in it. The folder's id is made from the first name and never
// changes; the full name lives in the manifest.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { dirname, join, resolve } from 'node:path'
import { buildModel, TYPE_NAMES } from '../model/lib/objects.mjs'
import { ensureHome, homeDir, isUnderHome, personDir, readSettings, ABOUT, SCHEMA as HOME_SCHEMA, writeSettings } from './home.mjs'
import { initRepo } from './git.mjs'
import { agentRules, instructions } from './instructions.mjs'
import { ABOUT as NAMES_ABOUT, SCHEMA as NAMES_SCHEMA } from '../model/lib/names.mjs'
import { SOURCE_SCHEMA } from '../model/schema/types.mjs'
import { MANIFEST } from './person.mjs'
import { CODE_ROOT } from './code.mjs'
import { installShippedSkills, migratePersonSkills } from './skill-install.mjs'

/** The folder name for a full name: the first name, lower case, safe for a path. */
export function personId(fullName) {
  const first = String(fullName).trim().split(/\s+/)[0] ?? ''
  return first
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'person'
}

/** The file stem for a full name: every word, capitals kept, joined with underscores. */
export function fileStem(fullName) {
  return String(fullName)
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'Person'
}

/** An explicit id, checked: lowercase letters, digits and hyphens, not taken in this home. */
function explicitId(id, home) {
  const wanted = String(id ?? '').trim()
  if (!/^[a-z][a-z0-9-]{0,59}$/.test(wanted)) {
    throw new Error(`init: the id "${wanted}" must be lowercase letters, digits and hyphens, start with a letter and be at most 60 characters`)
  }
  const taken = new Set((readSettings(home)?.people ?? []).map((p) => p.id))
  if (taken.has(wanted) || existsSync(personDir(wanted, home))) throw new Error(`init: the id "${wanted}" is taken in ${home}`)
  return wanted
}

/** The id when it is not taken, else the first free one with -2, -3, and so on. */
function freeId(name, home) {
  const base = personId(name)
  const taken = new Set((readSettings(home)?.people ?? []).map((p) => p.id))
  let id = base
  let n = 1
  while (taken.has(id) || existsSync(personDir(id, home))) id = `${base}-${++n}`
  return id
}

const hasGit = () => spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0

const date = (now) => now.toISOString().slice(0, 10)

/** The manifest: one file naming the person and every path the tools use. */
function manifestFor({ id, name, stem }) {
  return {
    schema: 'hax.person/1',
    person: { id, full_name: name, file_stem: stem },
    campaign: { id: `${id}-1` },
    paths: {
      applicant_model: 'model/build.json',
      model_sources: 'model',
      answer_bank: 'bank.json',
      targeting: 'campaign/targeting.md',
      decisions: 'campaign/decisions.md',
      person_rules: 'rules.md',
      owner_actions: 'campaign/owner-actions.md',
      policy: 'campaign/surfaces/policy.json',
      cv_dir: 'campaign/cv',
      cv_style: 'campaign/cv/cv-style.html',
      applications: 'campaign/applications',
      timeline: 'campaign/timeline.jsonl',
      watch_inbox: 'campaign/watch/inbox',
    },
  }
}

/** The files a new person starts with: empty of facts, and clear about what fills them. */
function starterFiles({ id, name, stem, today }) {
  const header = {
    schema: SOURCE_SCHEMA,
    model_id: `${id}-applicant-model`,
    person: name,
    revision: 0,
    as_of: today,
    about: `Everything an agent needs to know about ${name} to look for work as them. One object per file under model/<type>/; the code's model README explains the types.`,
  }
  // The built file must be the one hj model build would write, or a new pack's first check says it is stale: the
  // themes come from the code's schema, never from an empty list.
  const themes = JSON.parse(readFileSync(join(CODE_ROOT, 'hj', 'model', 'schema', 'themes.json'), 'utf8')).themes.map((t) => t.id)
  const empty = buildModel({ header, list: [], changes: [], themes })
  return {
    'hax.person.json': `${JSON.stringify(manifestFor({ id, name, stem }), null, 2)}\n`,
    'rules.md': `# ${name}: how to work with them\n\nWhat Hax has learned about working for this person, in their own words where they gave them. A proposal stays here only after they said yes (Plan 021).\n\n## Voice\n\nNot set yet.\n\n## Limits\n\nNot set yet.\n\n## Standing decisions\n\nNot set yet.\n`,
    'bank.json': `${JSON.stringify({
      bank_id: `${id}-answer-bank`,
      revision: 0,
      as_of: today,
      model_file: 'model/build.json',
      model_revision: 0,
      purpose: 'Every application question met so far, with the answer given and how much an agent may answer on its own. It grows with each application.',
      how_to_use: ['One entry per question: the wordings forms use, where the answer lives in the model, and the autonomy.'],
      entries: [],
    }, null, 2)}\n`,
    'model/model.json': `${JSON.stringify(header, null, 2)}\n`,
    'model/build.json': `${JSON.stringify(empty, null, 2)}\n`,
    'model/names.json': `${JSON.stringify({ schema: NAMES_SCHEMA, about: NAMES_ABOUT, names: {} }, null, 2)}\n`,
    'model/CHANGES.jsonl': '',
    'documents/README.md': 'The files the person gave Hax, kept exactly as they came. Extracted text goes in text/ beside them, generated by `hj` and safe to delete.\n',
    'campaign/targeting.md': `# Targeting: ${name}\n\nWhat this person is going for, the kinds of work worth their time and the roles not to bother with. Onboarding (Plan 021) fills it.\n\n## 1. What this person is going for\n\nNot set yet: onboarding fills this after the first questions.\n\n## Sources\n\nNothing yet.\n`,
    'campaign/decisions.md': `# What public text may say: ${name}\n\nThe person's own limits, learned as their search goes (Plan 021). The house style is the code's and the same for everyone: British English, no em dashes, no emoji.\n\n## 1. What may be said about their work\n\nNothing set yet.\n\n## 5. First tailoring targets\n\nNothing set yet.\n`,
    'campaign/owner-actions.md': `# What waits for ${name}\n\nNothing yet.\n`,
    'campaign/surfaces/policy.json': `${JSON.stringify({
      person: name,
      about: 'What public text may say for this person (Plan 021). Empty at setup; onboarding and the person fill it.',
      retired_emails: [],
      never_reintroduce: [],
    }, null, 2)}\n`,
    // A CV layout from the start. Without one, Hax once copied it out of another person's folder (2026-12-23).
    'campaign/cv/cv-style.html': readFileSync(join(CODE_ROOT, 'hj', 'data', 'cv-style.html'), 'utf8'),
    'campaign/timeline.jsonl': '',
    // Plan 016: a new pack starts with no line of work on. Setup turns the person's answers into profiles, so nothing
    // is searched for until they say what they want, and a hands-on line has the gates it will be judged by.
    'campaign/profiles.json': JSON.stringify({
      schema: 'hax.profiles/1',
      about: 'The kinds of work Hax looks for this person. Setup turns the lines on; a profile with setup true was chosen before its evidence was drafted.',
      // No hands-on gates yet: setup does not ask for hours or pay, so the pack has no limits to invent. The first
      // hands-on line brings the starting gates (hj/lib/onboard.mjs), and the person sets them on You.
      out_of_scope: [],
      profiles: [],
    }, null, 2) + '\n',
    'WORKLOG.md': '# Work log\n',
    // Plan 041 P0-9: the mail store, secrets and env files stay on this machine and are never committed.
    '.gitignore': [
      '.DS_Store',
      '*.tmp',
      '*.swp',
      '# mail, secrets and env files never go in a commit (Plan 041 P0-9)',
      'campaign/mail/',
      'campaign/secrets/',
      'secrets/',
      '.env',
      '.env.*',
      '*.env',
      '',
    ].join('\n'),
  }
}

/** Writes a new pack's files and folders into its own folder. */
function writeStarter(dir, files) {
  mkdirSync(dir, { recursive: true })
  for (const [rel, text] of Object.entries(files)) {
    if (text === null) continue
    const file = join(dir, rel)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
  for (const type of TYPE_NAMES) mkdirSync(join(dir, 'model', type), { recursive: true })
  for (const folder of ['documents', 'logs', 'worklog', 'campaign/applications', 'campaign/cv', 'campaign/sites', 'campaign/network', 'campaign/mail', 'campaign/surfaces', 'campaign/watch/inbox']) {
    mkdirSync(join(dir, folder), { recursive: true })
  }
}

/** A checked person name: one line, no control characters, not longer than a name. */
function personName(name, command) {
  const full = String(name ?? '').replace(/\s+/g, ' ').trim()
  if (!full) throw new Error(command + ': --name is the person\'s name, for example --name "Ada Example"')
  if (full.length > 120) throw new Error(command + ': the name is longer than 120 characters, so it is probably not a name')
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(full)) throw new Error(command + ': the name holds a control character')
  return full
}

/**
 * Plan 016: \`hj onboard start <folder>\` makes a new person's pack from the template in a folder the caller names, so the
 * flow can start on a made-up person in a temporary folder or in the app's home. Refuses a folder that already holds a
 * pack (hax.person.json or onboarding.json) and a folder that is not empty.
 * Returns { dir, id, name, files, git, dry_run }. Writes nothing with dryRun.
 */
export function initPackAt(folder, { name, now = new Date(), dryRun = false } = {}) {
  const dir = resolve(String(folder ?? ''))
  const full = personName(name, 'onboard start')
  if (existsSync(join(dir, MANIFEST))) throw new Error('onboard start: ' + dir + ' already holds a person\'s pack (' + MANIFEST + '); nothing was written')
  if (existsSync(dir) && readdirSync(dir).length) throw new Error('onboard start: ' + dir + ' is not empty; give an empty folder for the new person')
  const id = personId(full)
  const stem = fileStem(full)
  const today = date(now)
  const files = starterFiles({ id, name: full, stem, today })
  const plan = { dir, id, name: full, files: Object.keys(files).filter((f) => files[f] !== null) }
  if (dryRun) return { ...plan, dry_run: true }
  if (!hasGit()) throw new Error('onboard start: git is needed for the person folder\'s history, and it is not on this machine')
  writeStarter(dir, files)
  try {
    instructions(dir, { write: true })
    agentRules(dir, { write: true })
  } catch (err) {
    throw new Error('onboard start: ' + dir + ' was made, but its instruction files could not be written: ' + err.message)
  }
  // A folder under the app's home keeps its own history too, so every setup write has an undo.
  let git = null
  if (isUnderHome(dir)) {
    try { git = initRepo(dir, { subject: 'hj: onboard start ' + full }) } catch { git = null }
  }
  return { ...plan, git }
}

/**
 * Makes one person's folder under the app's home.
 * Returns { home, id, name, dir, files, settings, git, dry_run }. Writes nothing with dryRun.
 */
export function initPerson(fullName, { home = homeDir(), now = new Date(), dryRun = false, id: wanted = null } = {}) {
  const name = String(fullName ?? '').replace(/\s+/g, ' ').trim()
  if (!name) throw new Error('init: needs the person\'s full name, for example: hj init "Ada Example"')
  if (name.length > 120) throw new Error(`init: the name is longer than 120 characters, so it is probably not a name`)
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f]/.test(name)) throw new Error('init: the name holds a control character')

  const id = wanted === null || wanted === undefined ? freeId(name, home) : explicitId(wanted, home)
  const stem = fileStem(name)
  const dir = personDir(id, home)
  const today = date(now)
  const files = starterFiles({ id, name, stem, today })
  const plan = { home, id, name, dir, files: Object.keys(files).filter((f) => files[f] !== null), settings: join(home, 'haxjobs.json') }

  if (dryRun) return { ...plan, dry_run: true }
  if (!hasGit()) throw new Error('init: git is needed for the person folder\'s history, and it is not on this machine')
  if (existsSync(dir)) throw new Error(`init: ${dir} is already there; nothing was written`)

  ensureHome(home)
  try { installShippedSkills({ home }) } catch (err) { console.error(`init: shipped Hax skills were not installed: ${err.message}`) }
  try {
    const migrated = migratePersonSkills({ home, now })
    if (migrated.changed) {
      const saved = migrated.backedUp.filter((x) => !x.reused).length
      const commits = migrated.git.filter((x) => x.committed).length
      console.error(`init: old person skills migrated (${saved} backed up, ${migrated.copied.length} guide(s) copied, ${migrated.removed.length} old copies removed${commits ? `, ${commits} commit(s)` : ''})`)
    }
    for (const g of migrated.git.filter((x) => x.error)) console.error(`init: old person skills in ${g.person} were not committed: ${g.error}`)
  } catch (err) {
    console.error(`init: old person skills were not migrated: ${err.message}`)
  }
  writeStarter(dir, files)

  // PERSON.md from the files the manifest names, and AGENTS.md from the code's person-facing rules: DSH reads the
  // instruction chain from the folder holding .git, so the person's own folder must hold it (Plan 021).
  try {
    instructions(dir, { write: true })
    agentRules(dir, { write: true })
  } catch (err) {
    throw new Error(`init: ${dir} was made, but its instruction files could not be written: ${err.message}`)
  }

  const settings = readSettings(home) ?? { schema: HOME_SCHEMA, about: ABOUT, people: [], open: null }
  settings.people = [...settings.people, { id, full_name: name, created: today }]
  settings.open = id
  writeSettings(settings, home)

  const git = initRepo(dir, { subject: `hj: init ${name}`, home })
  return { ...plan, settings: join(home, 'haxjobs.json'), git }
}
