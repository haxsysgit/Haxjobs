// Plan 039 UI: the hiring case on A job and the recruiter-lead card on For you. Readiness in words, evidence with
// model cites, safe source links, lead actions through the owner ops, and no em dashes. Fixtures only; no real person.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { READINESS_WORDS, caseView, channelIcon, channelWord, jobStateWord, leadRows, readinessTone, readinessWord } from '../hj-shell/app/v3/caseView.js'

const DIR = join(import.meta.dirname, '..', 'hj-shell', 'app')
const src = (p) => readFileSync(join(DIR, p), 'utf8')

const lead = {
  channel: 'mail',
  sender: 'Sonia Patel',
  organisation: 'Cognizant',
  received_at: '2026-12-19T09:30:00Z',
  message_ref: 'msg-123',
}

const fullCase = {
  schema: 'hax.hiring-case/1',
  app_id: '2026-12-19-acme-ai-solution-engineer',
  employer: 'Acme',
  role: 'AI Solution Engineer',
  tier: 'full',
  decision: 'pursue',
  lead,
  needs: [
    { id: 'n1', need: 'Ship LLM features in production', source: 'the advert' },
    { id: 'n2', need: 'Work with enterprise clients', source: 'the advert' },
  ],
  evidence: [
    { need_id: 'n1', claim: 'Built a retrieval pipeline used by 40 staff', cites: ['work/acme/retrieval'], qualifier: 'in a team of four' },
    { need_id: 'n2', claim: 'Ran discovery calls', cites: [], gap: 'No enterprise client named yet' },
  ],
  gaps: [{ gap: 'No enterprise client named yet', handling: 'Describe the internal stakeholders served' }],
  questions: [{ question: 'Which client did you support at Northwind?', why: 'The advert asks for enterprise clients' }],
  sources: [
    { url: 'https://acme.test/careers/ai-solution-engineer', title: 'Acme careers: AI Solution Engineer', read_at: '2026-12-18', quote: 'Ship LLM features' },
    { url: 'javascript:alert(1)', title: 'Bad link', read_at: '2026-12-18' },
  ],
  objections: [{ objection: 'No enterprise client', response: 'Internal stakeholders at Northwind' }],
  positioning: 'A hands-on builder who ships LLM features.',
  narrative: 'I build practical AI tools.',
  draft: { reply: 'Thanks Sonia, I would love to talk.', cv_notes: 'Lead with the retrieval pipeline.' },
  next_step: 'Answer the question, then audit and critic.',
  built_at: '2026-12-19T09:40:00Z',
  built_by: 'agent, deepseek-flash',
}

const readyBlock = (over = {}) => ({
  ready: true,
  state: 'ready',
  reasons: [],
  case_sha: 'abc123',
  tier: 'full',
  decision: 'pursue',
  audit: { present: true, current: true, stale: false, verdict: 'pass', checked_at: '2026-12-19T10:00:00Z' },
  critic: { present: true, current: true, stale: false, advance: true, probability: 0.72, checked_at: '2026-12-19T10:05:00Z' },
  ...over,
})

const hiringCase = (over = {}) => ({
  case: fullCase,
  case_sha: 'abc123',
  audit: { verdict: 'pass', issues: [], checked_at: '2026-12-19T10:00:00Z', case_sha: 'abc123' },
  critic: {
    advance: true, probability: 0.72,
    reasons_for: ['Clear evidence'], reasons_against: ['Thin client detail'], improvements: ['Name the client'],
    checked_at: '2026-12-19T10:05:00Z', case_sha: 'abc123',
  },
  ready: readyBlock(),
  ...over,
})

const emptyCase = { case: null, case_sha: null, audit: null, critic: null, ready: readyBlock({ ready: false, state: 'no_case', reasons: ['no hiring case yet'], audit: null, critic: null }) }

test('039 UI: readiness words cover every state, and the tone only supports the words', () => {
  assert.deepEqual(
    ['ready', 'needs_audit', 'needs_critic', 'needs_full_case', 'not_pursuing', 'no_case'].map(readinessWord),
    ['Ready for you to name', 'Needs audit', 'Needs critic', 'Needs full case', 'Not pursuing', 'No case yet'],
  )
  assert.equal(readinessWord('audit_failed'), 'Audit failed')
  assert.equal(readinessWord('critic_reject'), 'Critic did not advance')
  assert.equal(readinessWord('case_invalid'), 'Case needs fixing')
  assert.equal(readinessWord(''), 'No case yet')
  assert.equal(READINESS_WORDS.ready, 'Ready for you to name')
  assert.equal(readinessTone('ready'), 'ok')
  assert.equal(readinessTone('needs_audit'), 'warn')
  assert.equal(readinessTone('needs_critic'), 'warn')
  assert.equal(readinessTone('needs_full_case'), 'warn')
  assert.equal(readinessTone('not_pursuing'), 'muted')
  assert.equal(readinessTone('no_case'), 'muted')
  assert.equal(channelWord('mail'), 'Email')
  assert.equal(channelWord('linkedin'), 'LinkedIn')
  assert.equal(channelWord(''), '')
  assert.equal(channelIcon('mail'), 'mail')
  assert.equal(channelIcon('linkedin'), 'people')
  assert.equal(jobStateWord('routed'), 'Routed')
  assert.equal(jobStateWord('preparing'), 'Being prepared')
  assert.equal(jobStateWord(''), '')
})

test('039 UI: A job hides the case on an ordinary role, and a recorded lead gets the small empty state', () => {
  assert.equal(caseView(null, null), null)
  assert.equal(caseView(emptyCase, null), null, 'an ordinary role with no case and no lead stays clean')
  const v = caseView(emptyCase, lead)
  assert.ok(v, 'a recorded lead shows the case section')
  assert.equal(v.hasCase, false)
  assert.equal(v.state, 'no_case')
  assert.equal(v.word, 'No case yet')
  assert.equal(v.tone, 'muted')
  assert.equal(v.ready, false)
  assert.deepEqual(v.reasons, [], 'the generic no-case reason is not repeated beside the empty state')
  assert.equal(v.lead.sender, 'Sonia Patel')
  assert.equal(v.lead.channelWord, 'Email')
  assert.equal(v.lead.channelIcon, 'mail')
  assert.equal(v.lead.organisation, 'Cognizant')
  assert.equal(v.lead.receivedWhen, '19 Dec, 09:30')
  assert.equal(v.lead.messageRef, 'msg-123')
})

test('039 UI: a ready case shows positioning, needs with cites, sources, questions, gaps, both checks and the draft', () => {
  const v = caseView(hiringCase(), lead)
  assert.equal(v.hasCase, true)
  assert.equal(v.ready, true)
  assert.equal(v.word, 'Ready for you to name')
  assert.equal(v.tone, 'ok')
  assert.equal(v.meta, 'Full case · Pursue')
  assert.equal(v.positioning, 'A hands-on builder who ships LLM features.')
  assert.equal(v.nextStep, 'Answer the question, then audit and critic.')
  assert.deepEqual(v.needs.map((n) => n.id), ['n1', 'n2'])
  assert.equal(v.needs[0].need, 'Ship LLM features in production')
  assert.equal(v.needs[0].source, 'the advert')
  assert.equal(v.needs[0].evidence.length, 1)
  assert.deepEqual(v.needs[0].evidence[0].cites, ['work/acme/retrieval'])
  assert.equal(v.needs[0].evidence[0].qualifier, 'in a team of four')
  assert.equal(v.needs[1].evidence[0].gap, 'No enterprise client named yet')
  assert.deepEqual(v.looseEvidence, [])
  assert.deepEqual(v.gaps.map((g) => g.handling), ['Describe the internal stakeholders served'])
  assert.equal(v.questions[0].question, 'Which client did you support at Northwind?')
  assert.equal(v.questions[0].why, 'The advert asks for enterprise clients')
  assert.equal(v.sources.length, 2, 'every recorded source stays; only a safe URL becomes a link')
  assert.equal(v.sources[0].url, 'https://acme.test/careers/ai-solution-engineer')
  assert.equal(v.sources[0].readWhen, '18 Dec')
  assert.equal(v.sources[0].quote, 'Ship LLM features')
  assert.equal(v.sources[1].url, '', 'a non-http source URL is dropped while its title stays plain text')
  assert.equal(v.audit.present, true)
  assert.equal(v.audit.verdict, 'pass')
  assert.equal(v.audit.word, 'Passed')
  assert.equal(v.audit.current, true)
  assert.equal(v.audit.stale, false)
  assert.deepEqual(v.audit.issues, [])
  assert.equal(v.critic.present, true)
  assert.equal(v.critic.advance, true)
  assert.equal(v.critic.word, 'Advance')
  assert.equal(v.critic.probabilityWord, '72%')
  assert.equal(v.critic.current, true)
  assert.deepEqual(v.critic.reasonsFor, ['Clear evidence'])
  assert.deepEqual(v.critic.reasonsAgainst, ['Thin client detail'])
  assert.deepEqual(v.critic.improvements, ['Name the client'])
  assert.equal(v.draft.reply, 'Thanks Sonia, I would love to talk.')
  assert.equal(v.draft.cvNotes, 'Lead with the retrieval pipeline.')
  assert.equal(v.objections[0].objection, 'No enterprise client')
  assert.equal(v.objections[0].response, 'Internal stakeholders at Northwind')
  assert.equal(v.lead.sender, 'Sonia Patel')
})

test('039 UI: the other readiness states and stale records keep their words and never hide the reasons', () => {
  const auditMissing = caseView(hiringCase({
    audit: null,
    ready: readyBlock({ ready: false, state: 'needs_audit', reasons: ['no evidence auditor record'], audit: { present: false, current: false, stale: false }, critic: { present: true, current: true, stale: false, advance: true, probability: 0.72 } }),
  }), lead)
  assert.equal(auditMissing.word, 'Needs audit')
  assert.equal(auditMissing.tone, 'warn')
  assert.equal(auditMissing.ready, false)
  assert.deepEqual(auditMissing.reasons, ['no evidence auditor record'])
  assert.equal(auditMissing.audit.present, false)
  assert.equal(auditMissing.audit.word, 'Not yet')

  const stale = caseView(hiringCase({
    ready: readyBlock({
      ready: false, state: 'needs_audit', reasons: ['the evidence auditor record is stale; audit the current case'],
      audit: { present: true, current: false, stale: true, verdict: 'pass' },
      critic: { present: true, current: true, stale: false, advance: true, probability: 0.72 },
    }),
  }), lead)
  assert.equal(stale.audit.stale, true)
  assert.equal(stale.audit.current, false)
  assert.equal(stale.audit.word, 'Passed')

  const criticMissing = caseView(hiringCase({
    critic: null,
    ready: readyBlock({ ready: false, state: 'needs_critic', reasons: ['no blind recruiter critic record'], critic: { present: false, current: false, stale: false } }),
  }), lead)
  assert.equal(criticMissing.word, 'Needs critic')
  assert.equal(criticMissing.critic.present, false)
  assert.equal(criticMissing.critic.word, 'Not yet')

  const quick = caseView(hiringCase({
    case: { ...fullCase, tier: 'quick' },
    ready: readyBlock({ ready: false, state: 'needs_full_case', tier: 'quick', reasons: ['quick case: a full case is needed before it can be ready to send'] }),
  }), lead)
  assert.equal(quick.word, 'Needs full case')
  assert.equal(quick.meta, 'Quick case · Pursue')

  const notPursuing = caseView(hiringCase({
    case: { ...fullCase, decision: 'set_aside', negative_reason: 'No right to work' },
    ready: readyBlock({ ready: false, state: 'not_pursuing', decision: 'set_aside', reasons: ['the case is set_aside: No right to work, not pursue'] }),
  }), lead)
  assert.equal(notPursuing.word, 'Not pursuing')
  assert.equal(notPursuing.tone, 'muted')
  assert.equal(notPursuing.negativeReason, 'No right to work')
  assert.equal(notPursuing.meta, 'Full case · Set aside')
})

test('039 UI: leadRows shapes the leads read with case readiness and a safe advert link', () => {
  const read = {
    leads: [
      {
        app_id: '2026-12-19-cognizant-ai-engineer', company: 'Cognizant', role: 'AI Engineer', url: 'https://cognizant.test/job/1',
        lead, state: 'routed', agent: 'hax', track: { id: 'ai', name: 'AI' }, updated_at: '2026-12-19T09:35:00Z',
        case_ready: { ready: false, state: 'no_case', reasons: ['no hiring case yet'] },
      },
      {
        app_id: '2026-12-18-acme-data-engineer', company: 'Acme', role: 'Data Engineer', url: 'javascript:alert(1)',
        lead: { channel: 'linkedin', sender: 'Sam Lee', received_at: '2026-12-18T14:00:00Z' }, state: 'preparing',
        case_ready: { ready: true, state: 'ready', reasons: [] },
      },
      { app_id: '', company: 'No id' },
      null,
    ],
  }
  const rows = leadRows(read)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].appId, '2026-12-19-cognizant-ai-engineer')
  assert.equal(rows[0].company, 'Cognizant')
  assert.equal(rows[0].role, 'AI Engineer')
  assert.equal(rows[0].readinessWord, 'No case yet')
  assert.equal(rows[0].readinessTone, 'muted')
  assert.equal(rows[0].ready, false)
  assert.deepEqual(rows[0].reasons, ['no hiring case yet'])
  assert.equal(rows[0].channelWord, 'Email')
  assert.equal(rows[0].sender, 'Sonia Patel')
  assert.equal(rows[0].organisation, 'Cognizant')
  assert.equal(rows[0].receivedWhen, '19 Dec, 09:30')
  assert.equal(rows[0].jobStateWord, 'Routed')
  assert.equal(rows[0].track, 'AI')
  assert.equal(rows[1].readinessWord, 'Ready for you to name')
  assert.equal(rows[1].readinessTone, 'ok')
  assert.equal(rows[1].ready, true)
  assert.equal(rows[1].url, '', 'a non-http advert link is dropped')
  assert.equal(rows[1].channelWord, 'LinkedIn')
  assert.equal(rows[1].channelIcon, 'people')
  assert.equal(rows[1].receivedWhen, '18 Dec, 14:00')
  assert.equal(rows[1].jobStateWord, 'Being prepared')
  assert.equal(leadRows(null).length, 0)
  const noReadiness = leadRows({ leads: [{ app_id: '2026-12-17-beta-role', company: 'Beta', role: 'Role', lead: { channel: 'mail' } }] })
  assert.equal(noReadiness[0].readinessWord, '', 'a missing readiness stays blank rather than guessed')
  assert.deepEqual(noReadiness[0].reasons, [])
})

test('039 UI: A job carries The case card, its checks, cites and safe source links, with no em dashes', () => {
  const page = src('v3/Job.jsx')
  const job = src('v3/JobCase.jsx')
  const view = src('v3/caseView.js')
  const css = src('v3/v3.css')
  for (const needle of [
    'The case', 'case-ready', 'No hiring case yet', 'What the employer needs', 'Questions for you', 'Gaps',
    'Evidence auditor', 'Blind recruiter critic', 'Sources', 'Draft reply', 'case-cites', 'case-brain',
    'rel="noreferrer noopener"',
  ]) assert.ok(job.includes(needle), `Job.jsx carries ${needle}`)
  assert.match(job, /import \{ caseView \} from '\.\/caseView\.js'/)
  assert.match(page, /hiringCase=\{role\?\.hiring_case\}/)
  assert.match(page, /lead=\{role\?\.lead\}/)
  assert.match(page, /op: 'lead_ready'/)
  assert.match(src('v3/job-actions.js'), /Getting the lead ready/)
  assert.match(job, /aria-label=\{`Case readiness: \$\{c\.word\}`\}/)
  assert.match(job, /\{c\.word\}<\/span>/, 'the readiness chip always shows its words')
  assert.match(job, /model cites/i)
  assert.match(view, /export function caseView/)
  assert.match(view, /safeUrl\(/)
  assert.match(view, /READINESS_WORDS/)
  assert.match(view, /export function readinessWord/)
  assert.match(css, /\.hj3 \.job-case/)
  assert.match(css, /\.hj3 \.case-ready\.tone-ok/)
  assert.match(css, /\.hj3 \.case-ready\.tone-warn/)
  assert.match(css, /\.hj3 \.case-ready\.tone-muted/)
  assert.match(css, /\.hj3 \.case-brain \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: 11px 14px;/)
  assert.match(css, /@media \(max-width: 640px\) \{\s*\.hj3 \.case-brain \{ grid-template-columns: 1fr; \}/)
  assert.ok(!job.includes('\u2014') && !view.includes('\u2014') && !css.includes('\u2014'), 'no em dashes in the case card')
})

test('039 UI: For you shows recruiter leads and calls lead_ready, job_aside and job_restore as the owner', () => {
  const hub = src('v3/Hub.jsx')
  const live = src('live.js')
  const css = src('v3/hub.css')
  for (const needle of [
    'Recruiter lead', 'hub-lead', 'loadLeads', 'Get it ready', 'Open', 'Put aside',
    "'lead_ready'", "'job_aside'", "'job_restore'", 'refreshLeads', 'markJobTask', 'openDeskRun', 'leadRows(',
  ]) assert.ok(hub.includes(needle), `Hub.jsx carries ${needle}`)
  assert.match(hub, /op\(\{ op: 'lead_ready', app_id: lead\.appId \}\)/)
  assert.match(hub, /op\(\{ op: 'job_aside', app_id: lead\.appId, reason: 'Not this one \(the owner, from For you\)' \}\)/)
  assert.match(hub, /op\(\{ op: 'job_restore', app_id: lead\.appId \}\)/)
  assert.match(hub, /openJob\(lead\.appId\)/)
  // Plan 047 S1 (owner, 21 December): the lead is one row in For you; its readiness shows on the job, not as a chip here.
  assert.doesNotMatch(hub, /hub-lead-chips/)
  assert.match(hub, /aria-label=\{`Get \$\{title\} ready`\}/)
  assert.match(hub, /aria-label=\{`Open \$\{title\}`\}/)
  assert.match(hub, /aria-label=\{`Put \$\{title\} aside`\}/)
  assert.match(hub, /disabled=\{disabled\}/)
  assert.match(hub, /await Promise\.all\(\[refreshLeads\(\), reloadV3\(LEAD_RELOAD\)\]\)/, 'actions refresh the leads and counts')
  assert.match(live, /export async function loadLeads\(\) \{\s*return read\('leads'\)\s*\}/)
  assert.match(css, /\.hub-lead-list/)
  assert.match(css, /\.hub-lead \{/)
  assert.match(css, /\.hub-ready\.tone-ok/)
  assert.match(css, /\.hub-ready\.tone-warn/)
  assert.match(css, /\.hub-ready\.tone-muted/)
  assert.match(css, /@container \(max-width: 620px\)/)
  assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(css), 'hub.css uses tokens, not literal colours')
  assert.ok(!hub.includes('\u2014') && !css.includes('\u2014') && !live.includes('\u2014'), 'no em dashes in the leads card')
})
