// Plan 041 S6: app, person-folder, privacy, backup and diagnostics facts for Settings. Read-only except the explicit
// owner snapshot; nothing here changes live data on its own. Local-only facts are stated plainly and accurately.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { basename, join } from 'node:path'
import { paths } from './root.mjs'
import { homeFor } from './root.mjs'
import { writeSettings, readSettings } from './home.mjs'
import { snapshotCampaign } from './data/snapshot.mjs'

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')) } catch { return null } }
const REPO = join(import.meta.dirname, '..', '..')

function mailSummary(root) {
  try {
    const p = paths(root)
    const accountsDoc = readJson(join(p.mail, 'accounts.json')) ?? {}
    const accounts = Array.isArray(accountsDoc.accounts) ? accountsDoc.accounts.length : Object.keys(accountsDoc.accounts ?? {}).length
    let records = 0
    try { records = readdirSync(join(p.mail, 'records')).filter((f) => f.endsWith('.json')).length } catch { records = 0 }
    return { accounts, records, stays_local: true, snapshots_exclude_mail: true }
  } catch { return { accounts: 0, records: 0, stays_local: true, snapshots_exclude_mail: true } }
}

function backupList(home, personId) {
  const dir = join(home, 'backups')
  try {
    return readdirSync(dir).filter((name) => name.startsWith(`${personId}-`)).map((name) => {
      const manifest = readJson(join(dir, name, 'snapshot.json'))
      return { name, at: manifest?.at ?? null, files: manifest?.files ?? null, dir }
    }).sort((a, b) => String(b.at || b.name).localeCompare(String(a.at || a.name))).slice(0, 5)
  } catch { return [] }
}

/** Facts for Settings Privacy, Desktop, About and the people row. */
export function readAppInfo(root, { home = null } = {}) {
  const p = paths(root)
  const appHome = home || homeFor(root)
  const settings = readSettings(appHome) ?? { people: [] }
  const people = (Array.isArray(settings.people) ? settings.people : []).map((x) => ({ id: x.id, name: x.full_name || x.id, open: x.id === settings.open }))
  const packageDoc = readJson(join(REPO, 'harness', 'dsh', 'haxjobs', 'package.json')) ?? {}
  const proven = readJson(join(REPO, 'harness', 'dsh', 'proven-dsh.json')) ?? {}
  const backups = backupList(appHome, p.person.id)
  const mail = mailSummary(root)
  return {
    app: { name: 'HaxJobs', version: packageDoc.version || null, dsh: proven.dsh || null, host: 'DeepSeek Harness' },
    person: { id: p.person.id, name: p.person.full_name || p.person.id, folder: p.root, home: appHome },
    people,
    backups,
    mail,
    privacy: {
      local_only: true,
      training: 'HaxJobs has no training pipeline and does not send your person folder anywhere. Conversations and tool results go to the model provider you connected, under that provider\'s terms.',
      mail: 'Mail stays in your person folder and is left out of data snapshots. HaxJobs does not delete mail on its own.',
    },
    storage: { person: p.root, home: appHome, logs: join(p.root, 'logs'), backups: join(appHome, 'backups') },
    paths: { person: p.root, documents: join(p.root, 'documents'), applications: join(p.root, 'campaign', 'applications') },
    updates: 'A running app keeps old code until it is restarted. Updates apply on the next start, never mid-application.',
  }
}

/** Create one snapshot of the person folder in the app home's backups; the existing snapshot guard excludes mail/secrets. */
export function createBackup(root, { now = new Date(), home = null } = {}) {
  const appHome = home || homeFor(root)
  const out = snapshotCampaign(root, { to: join(appHome, 'backups', `${paths(root).person.id}-${now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')}`), now })
  return { dir: out.dir, files: out.files, tree_digest: out.tree_digest, at: out.manifest?.at ?? now.toISOString().replace(/\.\d{3}Z$/, 'Z'), excludes_mail: true }
}

/** Switch the app's open person in the app home settings; the running server picks it up on its next start. */
export function switchPerson(root, id, { home = null } = {}) {
  const appHome = home || homeFor(root)
  const settings = readSettings(appHome)
  if (!settings || !Array.isArray(settings.people)) throw new Error('the app home has no people list')
  if (!settings.people.some((x) => x.id === id)) throw new Error(`no person "${id}" is set up on this computer`)
  if (!existsSync(join(appHome, 'people', id, 'hax.person.json'))) throw new Error(`the person folder for "${id}" is missing`)
  writeSettings({ ...settings, open: id }, appHome)
  return { open: id, restart_required: true }
}
