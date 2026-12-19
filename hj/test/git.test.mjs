// Plan 041 P0-9: the person-folder commit path must never commit mail, secrets or env files, even when they were
// force-added or already tracked; ordinary campaign files still commit.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { initPerson } from '../lib/init.mjs'
import { commitAll } from '../lib/git.mjs'

test('041 P0-9: commitAll never commits mail, secrets or env files, and still commits ordinary files', () => {
  const home = mkdtempSync(join(tmpdir(), 'hj-git-'))
  try {
    const r = initPerson('Ada Example', { home })
    const mail = join(r.dir, 'campaign', 'mail', 'apply', '2026-12', 'm.json')
    mkdirSync(join(r.dir, 'campaign', 'mail', 'apply', '2026-12'), { recursive: true })
    writeFileSync(mail, '{"id":"m"}\n')
    writeFileSync(join(r.dir, 'campaign', 'mail', '.secrets.env'), 'MAIL_PASSWORD_APPLY=x\n')
    mkdirSync(join(r.dir, 'secrets'), { recursive: true })
    writeFileSync(join(r.dir, 'secrets', '.env'), 'SECRET=x\n')
    writeFileSync(join(r.dir, 'campaign', 'targeting.md'), '# updated\n')
    // Force-add the sensitive paths so the guard, not .gitignore, is what keeps them out of the commit.
    execFileSync('git', ['-C', r.dir, 'add', '-f', 'campaign/mail/apply/2026-12/m.json', 'campaign/mail/.secrets.env', 'secrets/.env'])
    const subject = commitAll(r.dir, 'test write', 'ordinary and sensitive', home)
    assert.match(subject, /^hj: test write ordinary and sensitive/)
    const tracked = execFileSync('git', ['-C', r.dir, 'ls-tree', '-r', '--name-only', 'HEAD'], { encoding: 'utf8' }).split('\n')
    assert.ok(tracked.includes('campaign/targeting.md'), 'ordinary file is committed')
    assert.ok(!tracked.some((p) => p.startsWith('campaign/mail/')), 'no mail file is committed')
    assert.ok(!tracked.some((p) => p.startsWith('secrets/')), 'no secret file is committed')
    // The files remain on disk for the tools; only the commit is guarded.
    assert.ok(existsSync(mail), 'mail record stays on disk')
  } finally {
    rmSync(home, { recursive: true, force: true })
  }
})
