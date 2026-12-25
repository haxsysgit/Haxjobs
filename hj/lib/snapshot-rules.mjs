// Plan 045: what a snapshot or importer must never copy: tooling and secret env files, and the live campaign paths.
export const NEVER_NAMED = new Set(['.git', 'node_modules', '.env', '.secrets.env', 'secrets.env'])
/** Whether one path segment is a never-copied name: an env file or a secret file. */
export function neverNamed(part) {
  return NEVER_NAMED.has(part) || String(part).startsWith('.env.')
}
// Left out by path from the repo root (a folder takes everything under it).
export const NEVER_AT = [
  'logs',
  'campaign/mail',
  'campaign/secrets',
  'secrets',
  '.claude/settings.local.json',
  '.claude/hooks/redact.local.txt',
  'AGENTS.local.md',
]
