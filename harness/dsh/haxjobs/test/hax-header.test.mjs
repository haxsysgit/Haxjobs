// Plan 033 S7: Hax's conversation header, the personal greeting and the mobile places bar. The quiet HaxJobs header
// replaces DSH's coding-chat header only on the person's Hax chats; task runs keep DSH's header, RunHeader and views.
// The fork carries one HOC seat (conversation.header.frame) and the hero greeting event for this layer.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isHaxConversation, heroFirstName, heroGreeting } from '../hj-shell/app/hax-header.js'
import { consumesNewSession } from '../hj-shell/app/shortcut.js'

const REPO = join(import.meta.dirname, '..', '..', '..', '..')
const APP = join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'app')
const src = (p) => readFileSync(join(APP, p), 'utf8')
const fork = (p) => readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'src', 'client', p), 'utf8')

test('033 S7 header: Hax chats use the HaxJobs header, task runs keep DSH\'s header and RunHeader', () => {
  // No session yet, DSH-created person chats and the noted home talk (even a haxjobs-* one) are Hax chats.
  assert.equal(isHaxConversation(undefined, null), true)
  assert.equal(isHaxConversation('', null), true)
  assert.equal(isHaxConversation('session-abc', null), true)
  assert.equal(isHaxConversation('session-abc', 'session-other'), true)
  assert.equal(isHaxConversation('haxjobs-home', 'haxjobs-home'), true)
  // Every other haxjobs-* session is a task run: DSH's session header, RunHeader/Stop and views stay.
  assert.equal(isHaxConversation('haxjobs-task-1', 'haxjobs-home'), false)
  assert.equal(isHaxConversation('haxjobs-task-1', null), false)
  assert.equal(isHaxConversation('haxjobs-task-1', ''), false)

  const header = src('HaxHeader.jsx')
  const entry = src('entry.jsx')
  assert.match(header, /export function HaxHeaderLayer\(\{ children, sessionId, useSessions, useSessionStatus, useTheme, select \}\)/)
  assert.match(header, /if \(!isHaxConversation\(sessionId, homeSession\.chosen\(\)\)\) return children/)
  assert.match(header, /return <HaxHeader theme=\{theme\} select=\{select\} agentId=\{agentOfSession\(sessionId\)\}/)
  // The layer is the fork's HOC seat, and RunHeader / ConversationForYou / the hero seats are still registered.
  assert.match(entry, /import \{ HaxHeaderLayer \} from '\.\/HaxHeader\.jsx'/)
  assert.match(entry, /conversation\.header\.frame/)
  assert.match(entry, /name: 'conversation\.header\.frame', id: 'hj-hax-header', order: 10/)
  assert.match(entry, /inject: \(\) => \(\{ select \}\)/)
  assert.match(entry, /conversation\.header\.leading[\s\S]*ConversationForYou/)
  assert.match(entry, /conversation\.session\.header\.actions[\s\S]*RunHeader/)
  assert.match(entry, /conversation\.hero\.brand\.mark[\s\S]*HeroMark/)
  assert.match(entry, /import \{ HubPage \} from '\.\/v3\/Hub\.jsx'/)
  assert.doesNotMatch(entry, /ReportFrame|conversation\.hero\.frame/, 'the morning moved to the hub; Hax has no report seat')
  // Plan 033: the person has one Hax. No New session control in the header and no startNew plumbing.
  assert.ok(!header.includes('New session'))
  assert.ok(!header.includes('hax-new'))
  assert.ok(!entry.includes('startNew'))
})

test('033 S7 header: the Hax header carries Hax identity and For you, not New session or DSH coding chrome', () => {
  const header = src('HaxHeader.jsx')
  const css = src('hax-header.css')
  // Plan 047: the name is Hax, or the agent whose chat this is, and it opens the list of both.
  assert.match(header, /<header className="hax-head" aria-label=\{name\} ref=\{headRef\}>/)
  assert.match(header, /<TalkPicker name=\{name\} current=\{agentId\}/)
  assert.match(header, /<Mark size=\{32\} \/>/)
  assert.ok(!header.includes('New session'), 'no New session control in the Hax header')
  assert.ok(!header.includes('aria-label="New session"'))
  assert.match(header, /className=\{`foryou notif-bell\$\{notifUnread \? ' has-unread' : ''\}`\}/)
  assert.match(header, /<span className="hax-header-label">Notifications<\/span>/)
  assert.match(header, /\{notifUnread \? <span className="n">\{notifUnread\}<\/span> : null\}/)
  assert.match(header, /<NeedsSidebar focus=\{needsFocus\} \/>/)
  assert.match(header, /<NotificationsSheet key=\{notificationNonce\}/)
  assert.match(header, /<UndoHost \/>/)
  assert.match(header, /<NeedsButton \/>/, 'the one Needs you button, with the one count')
  assert.doesNotMatch(header, /shapeForyou/, 'the stale For you needs list is hidden')
  assert.match(header, /shapeNotifications\(state\.data\.foryou\)/)
  assert.match(header, /loadV3\(\)/)
  assert.match(header, /reloadV3\(\['foryou', 'approvals', 'team', 'plan', 'elicitation'\]\)/)
  assert.match(header, /data-hj-theme=\{state\.themeId\}/)
  assert.match(header, /haxjobs:open-foryou/)
  assert.match(header, /haxjobs:open-needs/)
  assert.match(header, /haxjobs:open-notifications/)
  // No DSH session title, status, profile label or Chat/Trajectory tabs in the Hax header.
  for (const gone of ['ConvoProfileLabel', '__HAX_PROFILE_LABEL__', 'conversation.session.header', 'RunHeader', 'Chat', 'Trajectory', 'data-conversation-tabs']) {
    assert.ok(!header.includes(gone), `HaxHeader does not draw ${gone}`)
  }
  assert.match(css, /\.hax-head \{/)
  assert.match(css, /height: 66px;/)
  assert.match(css, /font-family: var\(--font-display\);/)
  assert.match(css, /font-size: 23px;/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /height: 58px;/)
  assert.match(css, /hax-refresh-label/)
  assert.match(css, /hax-header-label/)
  assert.match(css, /prefers-reduced-motion: reduce/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colours in hax-header.css')
  assert.ok(!/!important/.test(css), 'no !important in hax-header.css')
  assert.ok(!css.includes('.hax-new'), 'no New session rule left in hax-header.css')
})

test('Plan 033 one Hax: the New session keyboard gesture is consumed before DSH\'s shortcut dispatcher', () => {
  assert.equal(consumesNewSession({ code: 'KeyN', control: true }), true, 'Ctrl+N')
  assert.equal(consumesNewSession({ code: 'KeyN', control: true, alt: true }), true, 'web Ctrl+Alt+N')
  assert.equal(consumesNewSession({ code: 'KeyN', meta: true }), true, 'Cmd+N')
  assert.equal(consumesNewSession({ code: 'KeyN', meta: true, alt: true }), true, 'web Cmd+Alt+N')
  assert.equal(consumesNewSession({ code: 'KeyN', control: true, shift: true }), false, 'Shift is not the New session default')
  assert.equal(consumesNewSession({ code: 'KeyN' }), false, 'a plain N is typing')
  assert.equal(consumesNewSession({ code: 'KeyM', control: true }), false, 'another command')
  assert.equal(consumesNewSession(null), false)
  const entry = src('entry.jsx')
  assert.match(entry, /shortcuts\.observeFixedInput/)
  assert.match(entry, /input\.consume\(\)/)
  const sidebarRoot = readFileSync(join(REPO, 'harness', 'dsh', 'hj-sidebar', 'src', 'client', 'SidebarRoot.tsx'), 'utf8')
  assert.ok(!sidebarRoot.includes('newSessionRow'), 'the sidebar New session row is not drawn')
  assert.ok(!sidebarRoot.includes('startSession()'))
  const leading = readFileSync(join(REPO, 'harness', 'dsh', 'hj-sidebar', 'src', 'client', 'HeaderLeadingControls.tsx'), 'utf8')
  assert.ok(!leading.includes('startSession'), 'the window-chrome New session control is gone')
})

test('033 S7 header: the hero greets the person by first name, and falls back when the read is absent', () => {
  assert.equal(heroFirstName(null), '')
  assert.equal(heroFirstName({ loaded: false, person: { first: 'Ada' } }), '', 'not before the read arrives')
  assert.equal(heroFirstName({ loaded: true, person: { first: 'You' } }), '', 'the placeholder is not a name')
  assert.equal(heroFirstName({ loaded: true, person: { first: '  ' } }), '')
  assert.equal(heroFirstName({ loaded: true, person: { first: 'Ada' } }), 'Ada')
  assert.equal(heroGreeting(''), '')
  assert.equal(heroGreeting('Ada'), "What's up next, Ada?")
  assert.equal(heroGreeting('You'), '')

  const header = src('HaxHeader.jsx')
  assert.match(header, /globalThis\.__HAXJOBS_HERO__ = agentId \? saved\?\.hello \?\? `\$\{name\} here\. What should I look at first\?` : heroGreeting\(heroFirstName\(state\)\)/)
  assert.match(header, /new Event\('haxjobs:person'\)/)
  // The fork hero reads the published greeting and re-renders when it arrives; without it the locale headline stays.
  const hero = fork('skeleton/EmptyHero.tsx')
  assert.match(hero, /__HAXJOBS_HERO__/)
  assert.match(hero, /addEventListener\('haxjobs:person'/)
  assert.match(hero, /headline \?\? greeting \?\? t\('hero\.headline'\)/)
})

test('033 S7 header: the mobile places bar reuses MOBILE_PLACES and the v3 look, above the composer, hidden on desktop', () => {
  const nav = src('HaxMobileNav.jsx')
  const css = src('hax-mobile-nav.css')
  assert.match(nav, /import \{ MOBILE_PLACES \} from '\.\/places\.js'/)
  assert.match(nav, /import \{ goPlace \} from '\.\/v3\/store\.js'/)
  assert.match(nav, /<nav className="v3-mobile-nav" aria-label="Places">/)
  assert.match(nav, /MOBILE_PLACES\.map\(\(p\) =>/)
  assert.match(nav, /className=\{place === p\.id \? 'on' : ''\}/)
  assert.match(nav, /aria-current=\{place === p\.id \? 'page' : undefined\}/)
  assert.match(nav, /goPlace\(p\.key\)/)
  assert.match(nav, /p\.id === 'search' \? <V3BrandMark size=\{18\} \/> : <Icon name=\{p\.icon\} size=\{18\} \/>/)
  const header = src('HaxHeader.jsx')
  assert.match(header, /<HaxMobileNav place="search" \/>/)
  assert.match(header, /CSS_V3 \+ CSS_HEADER \+ CSS_MOBILE/)
  // The v3 sheet carries the .v3-mobile-nav look (display:none above 900px, fixed 58px below); this sheet only keeps
  // DSH's composer clear of it on Hax's main conversation.
  const v3 = src('v3/v3.css')
  assert.match(v3, /\.v3-mobile-nav \{ display: none; \}/)
  assert.match(v3, /\.hj3 \.v3-mobile-nav \{ display: flex; position: fixed; left: 0; right: 0; bottom: 0; height: 58px;/)
  assert.match(css, /@media \(max-width: 900px\)/)
  assert.match(css, /html\.hax-conversation \[data-conversation-content\]\[data-conversation-variant='main'\]/)
  assert.match(css, /padding-bottom: calc\(62px \+ env\(safe-area-inset-bottom, 0px\)\)/)
  assert.match(css, /\.v3-mobile-nav/)
  assert.match(css, /height: calc\(58px \+ env\(safe-area-inset-bottom, 0px\)\)/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'no literal colours in hax-mobile-nav.css')
  // The rail's Hax row carries the Hax mark, not the harmless sun icon.
  const rail = src('v3/Rail.jsx')
  assert.match(rail, /place\.id === 'search' \? <span className="v3-brand-mark" aria-hidden="true"><Mark size=\{17\} \/><\/span> : <Icon name=\{place\.icon\} size=\{17\} \/>/)
})

test('033 S7 header: the conversation fork exposes the header frame seat and the hero greeting only', () => {
  const header = fork('skeleton/ConversationHeader.tsx')
  assert.match(header, /renderSlot\('conversation\.header\.frame', \{\}, \{/)
  assert.match(header, /children: <header /)
  const apply = fork('apply.ts')
  assert.match(apply, /'conversation\.header\.frame': \{ kind: 'hoc', scope: 'session-maybe' \}/)
  const slots = fork('contract/slots.ts')
  assert.match(slots, /'conversation\.header\.frame':/)
  assert.match(slots, /ConversationHeaderFrameOwnerProps/)
  assert.match(slots, /PropsRenderSlots<'conversation\.header\.frame' \| 'conversation\.header\.leading' \| 'conversation\.session\.header'>/)
  const built = readFileSync(join(REPO, 'harness', 'dsh', 'hj-conversation', 'lib', 'client.js'), 'utf8')
  assert.ok(built.includes('conversation.header.frame'), 'built fork carries the header frame seat')
  assert.ok(built.includes('__HAXJOBS_HERO__'), 'built fork carries the hero greeting hook')
})

test('033 S7 header: the built shell bundle carries the header layer and mobile nav', () => {
  const bundle = readFileSync(join(REPO, 'harness', 'dsh', 'haxjobs', 'hj-shell', 'client.js'), 'utf8')
  for (const needle of ['hj-hax-header', 'hax-head', 'hax-head-title', 'consumesNewSession', 'observeFixedInput', 'v3-mobile-nav', 'hax-conversation', 'haxjobs:person', '__HAXJOBS_HERO__', 'Notifications', 'notif-bell']) {
    assert.ok(bundle.includes(needle), needle)
  }
  assert.ok(!bundle.includes('hax-new'), 'the header New session control is gone from the built shell')
})
