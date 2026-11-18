// Plan 006 slice 2: rules for sites where the owner is signed in (Indeed, LinkedIn).
// Read-only job discovery only (owner, 2026-11-02): no message, connect, follow, save, post or
// Easy Apply; no settings, profile edit, messaging, sign-in or sign-out pages. Written before the code.
import assert from 'node:assert/strict'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import { createPolicy, loadPolicy } from '../index.js'

const here = dirname(fileURLToPath(import.meta.url))
const POLICY = loadPolicy(join(here, '..', 'policy.json'))
const WS = join(tmpdir(), 'hj-policy-ws')
const fresh = () => createPolicy(POLICY, { workspace: WS })

function seenPage(labels) {
  const p = fresh()
  p.learn('mcp__browser__take_snapshot', [{ type: 'text', text: labels.map((l, i) => `uid=1_${i} ${l}`).join('\n') }])
  return p
}

// Owner, 2026-11-06: the agent may submit and apply during supervised autonomy; what stays
// refused is anything social or account-changing (messages, follows, posts, invitations, sign-out).
const DENIED_LABELS = [
  'button "Message"', 'link "Messaging"', 'button "Connect"', 'button "Follow"', 'button "Following"',
  'button "Post"', 'button "Start a post"', 'button "Like"', 'button "Comment"', 'button "Repost"',
  'button "Share"', 'button "Send"', 'button "Invite"', 'button "Endorse"', 'link "Sign out"',
  'button "Unfollow"', 'button "Withdraw"', 'button "Accept"', 'button "Accept terms"',
]
const ALLOWED_LABELS = [
  'link "AI Engineer"', 'link "Python Developer - London"', 'button "Show more"', 'link "Next"',
  'button "Date posted"', 'link "Jobs"', 'link "2"', 'button "See more"', 'tab "About the job"',
  'button "Submit Application"', 'button "Easy Apply"', 'button "Apply now"', 'button "Save job"',
  'button "Ignore"', 'button "Dismiss AI Engineer job"', 'button "Set alert"', 'switch "Job alert"',
  'button "Save application for later"', 'option "Prefer not to share"',
  // LinkedIn job cards: their names include the text of the buttons inside them (Test B, 2026-11-04).
  'button "OpenAI London (Hybrid) Dismiss Applied AI Engineer, Codex job 3 school alumni work here Posted 1 week ago"',
  'button "Acme London (Hybrid) Easy Apply AI Engineer Promoted 2 days ago 25 applicants"',
  'button "full details of AI Applications Architect — Agent-First Development"',
]

test('account sites: action words count at the start of a long name, anywhere in a short one', () => {
  const labels = ['button "Connect with Jane Doe, recruiter at Acme in London"', 'button "Message the hiring team about the AI Engineer role"',
    'button "I have read and accept the terms and conditions of use"',
    // A long job card is opened by a click: card words inside its name (Dismiss, Easy Apply) are
    // relaxed, but a message or connect action deep in the name still counts.
    'button "OpenAI London (Hybrid) AI Engineer Dismiss 3 school alumni work here Message recruiter Posted 1 week ago"',
    'button "Acme London (Hybrid) Easy Apply AI Engineer Dismiss Promoted 2 days ago 25 applicants"']
  const p = seenPage(labels)
  assert.deepEqual(labels.map((l, i) => p.decide('mcp__browser__click', { uid: `1_${i}` }).kind), ['deny', 'deny', 'deny', 'deny', 'allow'])
})

test('account sites: every action label in the plan is refused', () => {
  const p = seenPage(DENIED_LABELS)
  const wrong = DENIED_LABELS.map((l, i) => [l, p.decide('mcp__browser__click', { uid: `1_${i}` })]).filter(([, d]) => d.kind !== 'deny')
  assert.deepEqual(wrong.map(([l]) => l), [])
})

test('account sites: reading labels stay clickable', () => {
  const p = seenPage(ALLOWED_LABELS)
  const wrong = ALLOWED_LABELS.map((l, i) => [l, p.decide('mcp__browser__click', { uid: `1_${i}` })]).filter(([, d]) => d.kind !== 'allow')
  assert.deepEqual(wrong.map(([l, d]) => `${l} (${d.rule})`), [])
})

const DENIED_URLS = [
  'https://www.linkedin.com/messaging/',
  'https://www.linkedin.com/messaging/thread/2-abc/',
  'https://www.linkedin.com/mynetwork/invitation-manager/',
  'https://www.linkedin.com/settings/',
  'https://www.linkedin.com/mypreferences/d/categories/account',
  'https://www.linkedin.com/in/sam-okafor/edit/intro/',
  'https://www.linkedin.com/in/sam-okafor/details/experience/edit/forms/1/',
  'https://www.linkedin.com/post/new/',
  'https://www.linkedin.com/m/logout/',
  'https://www.linkedin.com/login',
  'https://www.linkedin.com/checkpoint/challenge/abc',
  'https://www.linkedin.com/premium/products/',
  'https://secure.indeed.com/settings/account',
  'https://secure.indeed.com/auth?continue=x',
  'https://secure.indeed.com/account/logout',
  'https://profile.indeed.com/',
  'https://uk.indeed.com/account/logout',
  'https://smartapply.indeed.com/beta/indeedapply/form/review',
  'https://messages.indeed.com/conversations',
  'https://employers.indeed.com/',
]
const ALLOWED_URLS = [
  'https://uk.indeed.com/jobs?q=AI+Engineer&l=London',
  'https://uk.indeed.com/viewjob?jk=abc123',
  'https://www.linkedin.com/jobs/search/?keywords=AI%20Engineer&location=London',
  'https://www.linkedin.com/jobs/view/4012345678/',
  'https://jobs.ashbyhq.com/lendable/a89f244b-b8de-4dbd-9d58-0dcc8e80aa2f',
  'https://www.linkedin.com/company/lendable/',
]

test('account sites: settings, profile edit, messaging, sign-in, sign-out and apply pages are refused', () => {
  const p = fresh()
  for (const tool of ['mcp__browser__navigate_page', 'mcp__browser__new_page']) {
    const wrong = DENIED_URLS.filter((url) => p.decide(tool, { url }).kind !== 'deny')
    assert.deepEqual(wrong, [], tool)
    const d = p.decide(tool, { url: DENIED_URLS[0] })
    assert.equal(d.rule, 'account-page')
    assert.match(d.reason, /read-only/)
  }
})

test('account sites: search and posting pages stay open', () => {
  const p = fresh()
  const wrong = ALLOWED_URLS.filter((url) => p.decide('mcp__browser__navigate_page', { url }).kind !== 'allow')
  assert.deepEqual(wrong, [])
})

test('owner-browser mode: typing and uploads are refused (search goes through the URL)', () => {
  const owner = createPolicy(POLICY, { workspace: WS, ownerBrowser: true })
  owner.learn('mcp__browser__take_snapshot', [{ type: 'text', text: 'uid=1_0 combobox "Search by title, skill, or company"' }])
  for (const [tool, args] of [['fill', { uid: '1_0', value: 'AI Engineer' }], ['fill_form', { elements: [] }], ['upload_file', { uid: '1_0', filePath: 'C:/ws/cv.pdf' }]]) {
    const d = owner.decide(`mcp__browser__${tool}`, args)
    assert.equal(d.kind, 'deny', tool)
    assert.equal(d.rule, 'owner-browser-read-only')
  }
  // In the agent's own throwaway Chrome (Plan 004 form filling) typing stays allowed.
  const own = seenPage(['textbox "Name"'])
  assert.equal(own.decide('mcp__browser__fill', { uid: '1_0', value: 'x' }).kind, 'allow')
})

test('owner-browser mode is switched on by HJ_OWNER_BROWSER=1', async () => {
  const { ownerBrowserFromEnv } = await import('../index.js')
  assert.equal(ownerBrowserFromEnv({ HJ_OWNER_BROWSER: '1' }), true)
  assert.equal(ownerBrowserFromEnv({}), false)
})

// Review R3 (Plan 006): a refused page script is not a dead end; the model should read the page
// with a snapshot instead, not stop the task. Other refusals keep the stop message.
test('a refused page script points to take_snapshot instead of stopping', () => {
  // From 2026-11-07 a read-only script is allowed; the hint survives for a script there is no
  // text to judge, and a script that would change the page is refused with the same hint.
  const d = fresh().decide('mcp__browser__evaluate_script', {})
  assert.equal(d.kind, 'deny')
  assert.match(d.reason, /take_snapshot/)
  assert.doesNotMatch(d.reason, /stop and report/)
  assert.match(fresh().decide('mcp__browser__press_key', { key: 'Enter' }).reason, /Click the control instead/)
  assert.equal(fresh().decide('mcp__browser__press_key', { key: 'ArrowDown' }).kind, 'allow')
})
