// Plan 041 S1: the Settings registry. One list of sections, groups and searchable rows so the modal rail, the search
// box and later settings slices share one source. Pure data and helpers: no React, no DOM, no network.
export const SETTINGS_GROUPS = Object.freeze([
  Object.freeze({
    id: 'search',
    label: 'Your search',
    sections: Object.freeze(['person', 'search', 'notifications']),
  }),
  Object.freeze({
    id: 'hax',
    label: "Hax's reach",
    sections: Object.freeze(['team', 'permissions', 'connectors', 'credentials']),
  }),
  Object.freeze({
    id: 'app',
    label: 'This computer',
    sections: Object.freeze(['chat', 'appearance', 'privacy', 'desktop', 'parts', 'about']),
  }),
])

export const SETTINGS_SECTIONS = Object.freeze([
  Object.freeze({ id: 'person', label: 'Person', icon: 'you', title: 'Person', sub: 'You, your search and where it lives.', keywords: ['account', 'profile', 'name', 'person folder', 'data', 'open you'] }),
  Object.freeze({ id: 'search', label: 'Search and watch', icon: 'search', title: 'Search and watch', sub: 'What Hax looks for and when.', keywords: ['targets', 'watch', 'discovery', 'sources', 'schedule', 'hours', 'away', 'working', 'capacity'] }),
  Object.freeze({ id: 'notifications', label: 'Notifications', icon: 'bell', title: 'Notifications', sub: 'How Hax reaches you when something needs you.', keywords: ['needs you', 'bell', 'digest', 'quiet', 'email', 'notices', 'alerts'] }),
  Object.freeze({ id: 'team', label: 'Your team', icon: 'team', title: 'Your team', sub: 'Hax, the agents it leads and what a run may use.', keywords: ['team', 'agents', 'agent', 'tracks', 'helpers', 'colour', 'pause', 'tokens', 'minutes', 'limits'] }),
  Object.freeze({ id: 'permissions', label: 'Permissions', icon: 'shield', title: 'Permissions and approvals', sub: 'What Hax may do, and when it asks first.', keywords: ['permissions', 'approvals', 'runtime', 'workspace', 'full access', 'access', 'grants', 'gmail', 'standing', 'network', 'submit', 'declaration', 'sign in'] }),
  Object.freeze({ id: 'connectors', label: 'Connectors', icon: 'plug', title: 'Connectors', sub: 'The accounts Hax uses for your search.', keywords: ['gmail', 'mail', 'plugins', 'apps', 'connect', 'permissions'] }),
  Object.freeze({ id: 'credentials', label: 'Passwords and sign-ins', icon: 'key', title: 'Passwords and sign-ins', sub: 'Saved sign-ins, kept private.', keywords: ['password', 'credentials', 'sign in', 'login', 'vault', 'key'] }),
  Object.freeze({ id: 'chat', label: 'Chat', icon: 'chat', title: 'Chat', sub: 'How much you see while Hax works, and what stays when it is done.', keywords: ['chat', 'conversation', 'updates', 'replies', 'details', 'verbose', 'fold', 'collapse', 'queue', 'steer', 'usage'] }),
  Object.freeze({ id: 'appearance', label: 'Appearance', icon: 'sun', title: 'Appearance', sub: 'How HaxJobs looks.', keywords: ['theme', 'dark', 'light', 'motion', 'raw trail', 'accessibility', 'font'] }),
  Object.freeze({ id: 'privacy', label: 'Privacy and data', icon: 'lock', title: 'Privacy and data', sub: 'What stays on this computer.', keywords: ['privacy', 'data', 'local', 'backup', 'export', 'mail', 'documents', 'snapshots', 'training', 'cloud'] }),
  Object.freeze({ id: 'desktop', label: 'Desktop and app', icon: 'browser', title: 'Desktop and app', sub: 'The app behind your search.', keywords: ['desktop', 'app', 'dsh', 'runtime', 'update', 'version', 'logs', 'diagnostics', 'storage', 'startup'] }),
  Object.freeze({ id: 'parts', label: 'Parts of HaxJobs', icon: 'shield', title: 'Parts of HaxJobs', sub: 'What HaxJobs is made of, and how each part is doing.', keywords: ['parts', 'plugins', 'health', 'limited', 'not working', 'broken', 'core', 'safety', 'restart'] }),
  Object.freeze({ id: 'about', label: 'About and help', icon: 'guide', title: 'About and help', sub: 'Help, licence and version.', keywords: ['about', 'help', 'docs', 'licence', 'license', 'notices', 'version', 'support'] }),
])

/** Searchable rows. `section` is the section opened when the row is chosen; `anchor` scrolls to the row if present. */
export const SETTINGS_INDEX = Object.freeze([
  { section: 'desktop', anchor: 'desktop-harness', title: 'DeepSeek Harness', keywords: ['dsh', 'deepseek', 'harness', 'version', 'update', 'built on'] },
  { section: 'person', anchor: 'person-profile', title: 'Your profile and record', keywords: ['name', 'model', 'you', 'profile', 'experience', 'skills'] },
  { section: 'person', anchor: 'person-data', title: 'Where your search lives', keywords: ['folder', 'local', 'data', 'privacy', 'computer'] },
  { section: 'person', anchor: 'person-place', title: 'Your place and money', keywords: ['country', 'time zone', 'currency', 'money', 'location', 'setup'] },
  { section: 'team', anchor: 'team-agents', title: 'Your agents', keywords: ['team', 'agent', 'track', 'edit', 'pause', 'colour', 'short name', 'roles'] },
  { section: 'team', anchor: 'search-helpers', title: 'Helpers in a run', keywords: ['helpers', 'agents', 'research', 'tokens'] },
  { section: 'team', anchor: 'team-limits', title: 'What one background run may use', keywords: ['tokens', 'minutes', 'limit', 'run', 'agents'] },
  { section: 'search', anchor: 'search-watch', title: 'Watch and discovery', keywords: ['watch', 'jobs', 'sources', 'boards', 'agencies', 'discovery'] },
  { section: 'search', anchor: 'search-away', title: 'Working hours and away', keywords: ['hours', 'schedule', 'away', 'capacity', 'working'] },
  { section: 'search', anchor: 'search-waiting', title: 'Follow up after no reply', keywords: ['follow up', 'wait', 'days', 'reply', 'chase'] },
  { section: 'search', anchor: 'search-checks', title: 'Checks after each look', keywords: ['checks', 'look', 'limit', 'new jobs', 'queue'] },
  { section: 'notifications', anchor: 'notif-needs', title: 'Needs you', keywords: ['bell', 'decisions', 'needs you', 'approvals'] },
  { section: 'notifications', anchor: 'notif-feed', title: 'Notifications', keywords: ['updates', 'feed', 'bell', 'alerts'] },
  { section: 'permissions', anchor: 'permissions-runtime', title: 'Runtime access', keywords: ['runtime', 'workspace', 'read only', 'full access', 'sandbox', 'approval'] },
  { section: 'permissions', anchor: 'permissions-what', title: 'What Hax may do', keywords: ['find', 'prepare', 'messages', 'notes', 'browser', 'away', 'docs', 'submit', 'never', 'always', 'ask'] },
  { section: 'permissions', anchor: 'permissions-standing', title: 'Standing rule', keywords: ['network', 'connection notes', 'messages', 'caps', 'person rules'] },
  { section: 'permissions', anchor: 'permissions-approvals', title: 'Approvals and history', keywords: ['approvals', 'grants', 'pending', 'revoke', 'history', 'submit', 'declaration'] },
  { section: 'connectors', anchor: 'connectors-gmail', title: 'Gmail', keywords: ['gmail', 'mail', 'email', 'connect', 'inbox'] },
  { section: 'connectors', anchor: 'connectors-gmail', title: 'Gmail permissions', keywords: ['gmail', 'permissions', 'mail', 'tools', 'draft', 'label', 'archive'] },
  { section: 'credentials', anchor: 'credentials-list', title: 'Saved passwords', keywords: ['password', 'login', 'sign in', 'credentials', 'vault'] },
  { section: 'chat', anchor: 'chat-updates', title: 'Updates while Hax works', keywords: ['updates', 'quiet', 'talk', 'often', 'verbose', 'normal', 'progress'] },
  { section: 'chat', anchor: 'chat-work', title: 'Work details', keywords: ['details', 'steps', 'tools', 'verbose', 'compact', 'thinking'] },
  { section: 'chat', anchor: 'chat-fold', title: 'Fold the work away', keywords: ['fold', 'collapse', 'hide', 'finish'] },
  { section: 'chat', anchor: 'chat-keep', title: 'What stays after it folds', keywords: ['final answer', 'replies', 'collapse', 'fold'] },
  { section: 'chat', anchor: 'chat-usage', title: 'Tokens used', keywords: ['usage', 'tokens', 'performance', 'time', 'cost'] },
  { section: 'chat', anchor: 'chat-busy', title: 'Sending while Hax is busy', keywords: ['queue', 'steer', 'enter', 'send', 'busy', 'interrupt'] },
  { section: 'appearance', anchor: 'appearance-theme', title: 'Theme', keywords: ['theme', 'dark', 'light', 'contrast', 'appearance', 'colour', 'color', 'matte', 'editorial', 'paper', 'slate'] },
  { section: 'appearance', anchor: 'appearance-raw', title: 'Raw event trail', keywords: ['raw', 'trail', 'under the desk', 'events', 'details', 'advanced'] },
  { section: 'team', anchor: 'team-tech', title: 'Technical details on the Team page', keywords: ['team', 'agents', 'model', 'tokens', 'technical', 'advanced'] },
  { section: 'privacy', anchor: 'privacy-local', title: 'Local-only data', keywords: ['local', 'privacy', 'cloud', 'account', 'computer'] },
  { section: 'privacy', anchor: 'privacy-export', title: 'Backups and export', keywords: ['backup', 'export', 'download', 'copy', 'save'] },
  { section: 'privacy', anchor: 'privacy-mail', title: 'Mail and documents', keywords: ['mail', 'documents', 'attachments', 'email', 'files'] },
  { section: 'desktop', anchor: 'desktop-app', title: 'HaxJobs version, and going back', keywords: ['version', 'app', 'dsh', 'runtime', 'updates', 'go back', 'undo', 'previous', 'new version'] },
  { section: 'desktop', anchor: 'desktop-logs', title: 'Logs and diagnostics', keywords: ['logs', 'diagnostics', 'health', 'errors'] },
  { section: 'parts', anchor: 'parts-now', title: 'Why Hax is limited, and trying a part again', keywords: ['limited', 'broken', 'not working', 'plugin', 'health', 'try again'] },
  { section: 'about', anchor: 'about-help', title: 'Help and guides', keywords: ['help', 'docs', 'guides', 'readme', 'support'] },
  { section: 'about', anchor: 'about-licence', title: 'Licence and notices', keywords: ['licence', 'license', 'mit', 'third party', 'open source'] },
].map(Object.freeze))

export const SETTINGS_SECTION_IDS = Object.freeze(SETTINGS_SECTIONS.map((s) => s.id))
export const settingsSection = (id) => SETTINGS_SECTIONS.find((s) => s.id === id) || SETTINGS_SECTIONS[0]
export const settingsNavGroups = () => SETTINGS_GROUPS.map((g) => ({ ...g, sections: g.sections.map(settingsSection).filter(Boolean) }))

/** What Settings says under the DSH version: why it stays put, and how newer releases did when they were tried. */
export function harnessWords({ version = '', tried = [], candidate = null } = {}) {
  const own = 'What HaxJobs is built on. It keeps its own copy, so an update of the DeepSeek app does not change it.'
  const ready = tried.filter((t) => t.ready).at(-1)
  const newest = tried.at(-1)
  let words = own
  if (newest) {
    words = !ready
      ? `${own} Newer ones have been tried up to ${newest.version}, and none is ready for HaxJobs yet.`
      : `${own} ${ready.version} has been tried and is ready for a coming version of HaxJobs.${ready === newest ? '' : ` ${newest.version} is not ready yet.`}`
  }
  if (candidate?.selected) {
    words += ` DSH ${candidate.selected} is a candidate for development and is selected for HaxjobsDev. The live app stays on DSH ${version || 'the proven release'}.`
  }
  return words
}

/** Rows and sections matching a plain query (case-insensitive, all words must appear in the row's haystack). */
export function searchSettings(query) {
  const words = String(query ?? '').toLowerCase().trim().split(/\s+/).filter(Boolean)
  if (!words.length) return { rows: [], sections: [] }
  const has = (text) => words.every((w) => text.includes(w))
  const rows = SETTINGS_INDEX.filter((r) => has(`${r.title} ${r.keywords.join(' ')} ${settingsSection(r.section).label}`))
  const sections = SETTINGS_SECTIONS.filter((s) => has(`${s.title} ${s.label} ${s.sub} ${s.keywords.join(' ')}`))
  return { rows, sections }
}

/** Read the search query from the hash/fragment style used by deep links (`#permissions`). */
export function sectionFromHash(hash) {
  const id = String(hash ?? '').replace(/^#/, '').trim()
  return SETTINGS_SECTION_IDS.includes(id) ? id : null
}
