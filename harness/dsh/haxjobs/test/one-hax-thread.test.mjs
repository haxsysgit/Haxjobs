// Plan 033: one thread on screen. Today's conversation with the earlier sessions of the lead line above it, oldest
// first, each London day behind a quiet divider, loaded read-only as the person scrolls up.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  londonDayKey, previousDayKey, quietDayLabel, leadLineIds, earlierDayGroups,
} from '../hj-shell/app/history.js'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (p) => readFileSync(join(APP, p), 'utf8')
const fork = (p) => readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'src', 'client', p), 'utf8')

test('Plan 033 thread: quiet day labels say Today, Yesterday and the date in London', () => {
  assert.equal(londonDayKey(Date.parse('2026-12-15T23:30:00Z')), '2026-12-15')
  assert.equal(londonDayKey(Date.parse('2026-12-16T00:30:00Z')), '2026-12-16')
  assert.equal(previousDayKey('2026-12-16'), '2026-12-15')
  assert.equal(previousDayKey('2027-01-01'), '2026-12-31')
  assert.equal(quietDayLabel('2026-12-16', '2026-12-16'), 'Today')
  assert.equal(quietDayLabel('2026-12-15', '2026-12-16'), 'Yesterday')
  assert.equal(quietDayLabel('2026-12-14', '2026-12-16'), '14 Dec')
  assert.equal(quietDayLabel('2025-12-14', '2026-12-16'), '14 Dec 2025')
  assert.equal(quietDayLabel(null, '2026-12-16'), '')
})

test('Plan 033 thread: leadLineIds lists earlier lead-line sessions from DSH\'s session service, oldest first', () => {
  const ws = '/sb/ws'
  const list = {
    byId: {
      current: { id: 'current', cwd: ws, updatedAt: 50, blank: false, origin: undefined, title: 'Today' },
      'session-old': { id: 'session-old', cwd: ws, updatedAt: 10, blank: false },
      'session-newer': { id: 'session-newer', cwd: ws, updatedAt: 20, blank: false },
      'haxjobs-run': { id: 'haxjobs-run', cwd: ws, updatedAt: 30, blank: false },
      'haxjobs-oldhome': { id: 'haxjobs-oldhome', cwd: ws, updatedAt: 5, blank: false, title: 'Today' },
      'session-blank': { id: 'session-blank', cwd: ws, updatedAt: 40, blank: true },
      'session-sub': { id: 'session-sub', cwd: ws, updatedAt: 45, blank: false, origin: 'subagent' },
      'session-archived': { id: 'session-archived', cwd: ws, updatedAt: 15, blank: false },
      'session-other': { id: 'session-other', cwd: '/elsewhere', updatedAt: 1, blank: false },
    },
  }
  const workspaces = {
    items: [{ workspaceId: 'w1', path: ws, sessionIds: Object.keys(list.byId) }],
    archivedSessionIds: ['session-archived'],
  }
  const ids = leadLineIds({ list, workspaces, workspace: ws, currentId: 'current' })
  assert.deepEqual(ids, ['haxjobs-oldhome', 'session-old', 'session-newer'])
  assert.deepEqual(leadLineIds({ list, workspaces, workspace: ws, currentId: 'current', homeId: 'current' }), ids)
  assert.deepEqual(leadLineIds({ list, workspaces, workspace: ws, currentId: null }), [])
})

test('Plan 033 thread: loaded sessions group by day, same-day sessions merge behind one divider', () => {
  const groups = earlierDayGroups([
    { id: 'a', day: '2026-12-14' },
    { id: 'b', day: '2026-12-14' },
    { id: 'c', day: '2026-12-15' },
    { id: 'd', day: '2026-12-16' },
  ])
  assert.deepEqual(groups.map((g) => [g.day, g.items.map((i) => i.id)]), [
    ['2026-12-14', ['a', 'b']],
    ['2026-12-15', ['c']],
    ['2026-12-16', ['d']],
  ])
})

test('Plan 033 thread: the conversation fork exposes the earlier-days seat above the active Session view', () => {
  const slots = fork('contract/slots.ts')
  assert.match(slots, /'conversation\.history\.before':/)
  assert.match(slots, /ConversationHistoryBeforeOwnerProps/)
  assert.match(slots, /'conversation\.history\.before': \{ kind: 'single'; scope: 'session-maybe' \}/)
  const apply = fork('apply.ts')
  assert.match(apply, /'conversation\.history\.before': \{ kind: 'single', scope: 'session-maybe' \}/)
  const content = fork('skeleton/ConversationContent.tsx')
  assert.match(content, /renderSlot\('conversation\.history\.before', \{/)
  assert.match(content, /renderSessionView: \(\) => renderSlot\('conversation\.session', \{\}\)/)
  assert.match(content, /scopeProvider: SessionProvider/)
  assert.ok(content.indexOf("'conversation.history.before'") < content.indexOf('<Views />'), 'the earlier days sit above the active view')
  const built = readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'lib', 'client.js'), 'utf8')
  assert.ok(built.includes('conversation.history.before'), 'built conversation fork carries the seat')
})

test('Plan 033 thread: the shell fills the seat with lazy earlier days, quiet dividers and read-only history', () => {
  const entry = src('entry.jsx')
  assert.match(entry, /import \{ EarlierDays \} from '\.\/EarlierDays\.jsx'/)
  assert.match(entry, /conversation\.history\.before[\s\S]*name: 'conversation\.history\.before', priority: OURS/)
  assert.match(entry, /inject: \(\) => \(\{ workspace, retain \}\)/)
  const comp = src('EarlierDays.jsx')
  assert.match(comp, /useSessions\(\(s\) => s\)/, 'sessions come from DSH\'s session service')
  assert.match(comp, /leadLineIds\(/)
  assert.match(comp, /loadOne\(false, gen\)/, 'one earlier session loads first')
  assert.match(comp, /cursorRef\.current = index - 1/)
  assert.match(comp, /addEventListener\('wheel'/)
  assert.match(comp, /addEventListener\('touchmove'/)
  assert.match(comp, /scopeProvider: ScopeProvider/)
  assert.match(comp, /<ScopeProvider session=\{ref\}>/)
  assert.match(comp, /HistoryReadOnlyContext\.Provider value=\{true\}/)
  const css = src('v3/chat.css')
  assert.match(css, /\.hj-day-divider \{/)
  assert.match(css, /\.hj-earlier-day \[class\*="_frame"\] > :not\(\[class\*="_root"\]\)/)
  assert.match(css, /\.hj-earlier-day button,[\s\S]*pointer-events: none !important;/)
  const turn = src('TurnPlan.jsx')
  assert.match(turn, /useHistoryReadOnly/)
  assert.match(turn, /disabled=\{isSent \|\| readOnly\}/)
  const fences = src('fences.jsx')
  assert.match(fences, /useHistoryReadOnly/)
  assert.match(fences, /Boolean\(sent\) \|\| readOnly/)
  const built = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'client.js'), 'utf8')
  for (const needle of ['conversation.history.before', 'hj-day-divider', 'hj-earlier-day', 'hj-history-sentinel', 'EarlierDays']) {
    assert.ok(built.includes(needle), needle)
  }
})
