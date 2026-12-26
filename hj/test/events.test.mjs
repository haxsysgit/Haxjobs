// Plan 011 slice 2: the kinds of reply the owner asked for, lead and correction events, and the fields every event
// from mail must carry (owner, 2026-11-15: "acknoledment is a good addition and some other like those ones that tell
// you to complete a task or exercise , also interview can be separated into or classified into initial call or
// introductory"; "log once").
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, appendFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validate, append, readTimeline, inFlight, status, effective, check, FOUND_VIA_FROM } from '../lib/timeline.mjs'
import { writePerson } from './helpers.mjs'

const C = 'c1'
const base = (event, fields, ts = '2026-11-16T09:00:00Z') => ({ ts, event, app_id: '2026-11-14-acme-ai-engineer', campaign_id: C, model_revision: 34, by: 'agent', model: 'deepseek-flash', ...fields })
const mail = { source: 'mail', message_id: '<abc@mail.acme.com>', account: 'apply', from_domain: 'ashbyhq.com', subject: 'Thanks for applying', decided_by: 'rule:ashby-ack', confidence: 0.98 }

test('response kinds: the new ones are accepted, and the old "screen" still is', () => {
  for (const kind of ['acknowledged', 'task', 'intro_call', 'interview', 'rejection', 'offer', 'no_response', 'screen']) {
    assert.deepEqual(validate(base('response/received', { kind, received_at: '2026-11-15' }), C), [], kind)
  }
  assert.match(validate(base('response/received', { kind: 'maybe', received_at: '2026-11-15' }), C).join(), /kind must be one of/)
})

test('interview stages are named, not free text', () => {
  for (const stage of ['intro_call', 'technical', 'hiring_manager', 'final', 'other']) {
    assert.deepEqual(validate(base('interview/scheduled', { stage, date: '2026-11-20', interviewer_role: 'recruiter' }), C), [], stage)
  }
  assert.match(validate(base('interview/scheduled', { stage: 'chat', date: '2026-11-20', interviewer_role: 'x' }), C).join(), /stage must be one of/)
})

test('an event from mail carries where it came from, and an account is a label, never an address', () => {
  const e = base('response/received', { kind: 'acknowledged', received_at: '2026-11-15', ...mail })
  assert.deepEqual(validate(e, C), [])
  const { message_id, ...noId } = e
  assert.match(validate(noId, C).join(), /message_id is required for an event from mail/)
  assert.match(validate({ ...e, account: 'someone@gmail.com' }, C).join(), /a label/)
  assert.match(validate({ ...e, confidence: 2 }, C).join(), /confidence must be a number from 0 to 1/)
})

test('a task deadline must be a date', () => {
  const e = base('response/received', { kind: 'task', received_at: '2026-11-15', deadline: '2026-11-20T17:00Z' })
  assert.deepEqual(validate(e, C), [])
  assert.match(validate({ ...e, deadline: 'next Friday' }, C).join(), /deadline must be a date/)
})

test('lead/received: a recruiter writes first', () => {
  assert.deepEqual(validate(base('lead/received', { company: 'Acme', role: 'AI Engineer', received_at: '2026-11-15', ...mail }), C), [])
  assert.match(validate(base('lead/received', { company: 'Acme' }), C).join(), /role is required/)
})

test('log once: a message already behind a line is refused, and nothing is written', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  try {
    writePerson(root)
    const file = join(root, 'campaign', 'timeline.jsonl')
    append(file, base('response/received', { kind: 'acknowledged', received_at: '2026-11-15', ...mail }), { campaignId: C })
    const again = base('response/received', { kind: 'rejection', received_at: '2026-11-15', ...mail }, '2026-11-16T10:00:00Z')
    assert.throws(() => append(file, again, { campaignId: C }), /already logged/)
    assert.equal(readFileSync(file, 'utf8').trim().split('\n').length, 1)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('a correction answers a wrong line without editing it, and status reads the corrected history', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  try {
    writePerson(root)
    const file = join(root, 'campaign', 'timeline.jsonl')
    append(file, base('role/scored', { company: 'Acme', role: 'AI Engineer', url: 'https://x', first_seen_at: '2026-11-14', verdict: 'APPLY', score: 80 }, '2026-11-14T09:00:00Z'), { campaignId: C })
    append(file, base('response/received', { kind: 'rejection', received_at: '2026-11-15', ...mail }, '2026-11-15T09:00:00Z'), { campaignId: C })
    const before = readFileSync(file, 'utf8')
    // a correction must point at a real line
    assert.throws(() => append(file, base('timeline/corrected', { corrects_ts: '2026-11-15T09:00:01Z', corrects_event: 'response/received', reason: 'x', void: true }), { campaignId: C }), /no response\/received/)
    // and must say what is right
    assert.match(validate(base('timeline/corrected', { corrects_ts: '2026-11-15T09:00:00Z', corrects_event: 'response/received', reason: 'x' }), C).join(), /set.*void/)
    append(file, base('timeline/corrected', { corrects_ts: '2026-11-15T09:00:00Z', corrects_event: 'response/received', reason: 'the mail was an acknowledgement, not a rejection', set: { kind: 'acknowledged' } }, '2026-11-16T09:00:00Z'), { campaignId: C })
    assert.ok(readFileSync(file, 'utf8').startsWith(before)) // nothing above was touched
    const { events } = readTimeline(file)
    const eff = effective(events)
    assert.equal(eff.length, 2)
    assert.equal(eff[1].kind, 'acknowledged')
    assert.equal(eff[1].corrected, true)
    assert.equal(inFlight(events)[0].event, 'response/received')
    // a voided line drops out of status too
    append(file, base('timeline/corrected', { corrects_ts: '2026-11-15T09:00:00Z', corrects_event: 'response/received', reason: 'not this role', void: true }, '2026-11-16T10:00:00Z'), { campaignId: C })
    assert.equal(inFlight(readTimeline(file).events)[0].event, 'role/scored')
    assert.equal(status(readTimeline(file).events, new Date('2026-11-15T00:00:00Z')).open.length, 1)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('Plan 012: role/scored may carry the posting check (source_verdict, source_rules, city); a wrong verdict is refused', () => {
  const base = { ts: '2026-11-16T12:00:00Z', event: 'role/scored', app_id: '2026-11-16-acme-ai-engineer', campaign_id: 'c1', model_revision: 36, by: 'agent', model: 'claude-opus-5-5',
    company: 'Acme', role: 'AI Engineer', url: 'https://jobs.ashbyhq.com/acme/1', first_seen_at: '2026-11-16', verdict: 'APPLY', score: 80 }
  assert.deepEqual(validate({ ...base, source_verdict: 'verified', source_rules: 'none', city: 'Manchester' }, 'c1'), [])
  assert.deepEqual(validate({ ...base, source_verdict: 'probably' }, 'c1'), ['source_verdict must be verified, plausible or suspect'])
})

test('Plan 015 A: role/scored may say how the role was found, in one of the known shapes; contact/found keeps its own list', () => {
  const base = { ts: '2026-11-27T12:00:00Z', event: 'role/scored', app_id: '2026-11-27-acme-ai-engineer', campaign_id: 'c1', model_revision: 49, by: 'agent', model: 'claude-opus-5-5',
    company: 'Acme', role: 'AI Engineer', url: 'https://jobs.ashbyhq.com/acme/1', first_seen_at: '2026-11-27', verdict: 'APPLY', score: 80, profile: 'llm-applications' }
  for (const v of ['feed:ashby', 'sweep:ashby', 'traverse:exampleco8', 'xray:notion-london-ai', 'board:workable', 'agency:hays', 'notice:contracts-finder', 'notice:find-a-tender', 'owner', 'relative', 'outreach']) assert.deepEqual(validate({ ...base, found_via: v }, 'c1'), [], v)
  for (const v of ['exampleco8', 'Traverse:Exampleco8', 'feed:', 'google search']) assert.match(validate({ ...base, found_via: v }, 'c1').join(), /found_via must be feed:<ats>/, v)
  assert.deepEqual(validate(base, 'c1'), [], 'found_via stays optional on lines written before it was required')
})

test('Plan 014 S1: from FOUND_VIA_FROM a role/scored line must say how the role was found', () => {
  const base = { ts: FOUND_VIA_FROM, event: 'role/scored', app_id: '2026-11-30-acme-ai-engineer', campaign_id: 'c1', model_revision: 60, by: 'agent', model: 'claude-opus-5-5',
    company: 'Acme', role: 'AI Engineer', url: 'https://jobs.ashbyhq.com/acme/1', first_seen_at: '2026-11-30', verdict: 'APPLY', score: 80, profile: 'llm-applications' }
  assert.match(validate(base, 'c1').join(), /found_via is required for role\/scored/)
  assert.deepEqual(validate({ ...base, found_via: 'feed:ashby' }, 'c1'), [])
  assert.deepEqual(validate({ ...base, ts: '2026-11-30T20:00:00Z' }, 'c1'), [], 'an earlier line is read as written')
  assert.deepEqual(validate({ ...base, event: 'application/staged', company: 'Acme', role: 'AI Engineer', url: 'https://x', cv_variant: 'llm-applications', claim_states_used: [] }, 'c1').filter((x) => /found_via/.test(x)), [], 'only role/scored needs it')
})

test('Plan 041 S0: a correction may set only fields of the corrected event and never the envelope', () => {
  const line = base('response/received', { kind: 'rejection', received_at: '2026-11-15', ...mail }, '2026-11-15T09:00:00Z')
  const fix = (set, extra = {}) => base('timeline/corrected', { corrects_ts: line.ts, corrects_event: 'response/received', reason: 'fix it', ...(set ? { set } : {}), ...extra }, '2026-11-16T09:00:00Z')
  assert.match(validate(fix({ verdict: 'APPLY' }), C).join('; '), /set may not change verdict for response\/received: not a field of that event/)
  assert.match(validate(fix({ bogus: 'x' }), C).join('; '), /set may not change bogus/)
  for (const [k, v] of [['ts', '2026-11-15T09:00:00Z'], ['event', 'role/scored'], ['app_id', '2026-11-14-evil-role'], ['by', 'owner'], ['model', 'owner'], ['campaign_id', 'c2'], ['model_revision', 99]]) {
    assert.match(validate(fix({ [k]: v }), C).join('; '), new RegExp(`set may not change protected envelope field\\(s\\): ${k}`), k)
  }
  assert.match(validate(fix({ kind: 'maybe' }), C).join('; '), /set\.kind must be one of/)
  assert.deepEqual(validate(fix({ kind: 'acknowledged', deadline: '2026-11-20' }), C), [])
})

test('Plan 041 S0: a correction that leaves the corrected event invalid is refused, and check() validates merged lines', () => {
  const root = mkdtempSync(join(tmpdir(), 'hj-timeline-'))
  try {
    writePerson(root)
    const file = join(root, 'campaign', 'timeline.jsonl')
    const line = base('response/received', { kind: 'rejection', received_at: '2026-11-15', ...mail }, '2026-11-15T09:00:00Z')
    append(file, line, { campaignId: C })
    const badValue = base('timeline/corrected', { corrects_ts: line.ts, corrects_event: 'response/received', reason: 'wrong kind', set: { kind: 'maybe' } }, '2026-11-16T09:00:00Z')
    assert.match(validate(badValue, C, { corrected: line }).join('; '), /set\.kind must be one of/)
    assert.throws(() => append(file, badValue, { campaignId: C }), /set\.kind must be one of/)
    const emptyKind = base('timeline/corrected', { corrects_ts: line.ts, corrects_event: 'response/received', reason: 'empty', set: { kind: '' } }, '2026-11-16T09:00:00Z')
    assert.throws(() => append(file, emptyKind, { campaignId: C }), /set\.kind must be one of/)
    assert.equal(readTimeline(file).events.length, 1)
    // A set whose key and value pass the event's own schema can still leave the merged line invalid (a cross-field
    // check): role/traced gone needs changes, so merged validation refuses it.
    const tracedFile = join(root, 'traced.jsonl')
    const traced = { ts: '2026-11-14T08:00:00Z', event: 'role/traced', app_id: '2026-11-14-acme-ai-engineer', campaign_id: C, model_revision: 34, by: 'agent', model: 'deepseek-flash',
      url: 'https://x.test/1', status: 'open', checked_at: '2026-11-14T08:00:00Z' }
    append(tracedFile, traced, { campaignId: C })
    const tracedFix = base('timeline/corrected', { corrects_ts: traced.ts, corrects_event: 'role/traced', reason: 'gone', set: { status: 'gone' } }, '2026-11-16T09:00:00Z')
    assert.deepEqual(validate(tracedFix, C), [])
    assert.match(validate(tracedFix, C, { corrected: traced }).join('; '), /corrected event: changes is required when role\/traced is gone/)
    assert.throws(() => append(tracedFile, tracedFix, { campaignId: C }), /corrected event: changes is required when role\/traced is gone/)
    assert.equal(readTimeline(tracedFile).events.length, 1)
    // A correction that empties a required field on a post-profile role/scored line is caught too.
    const roleId = '2026-11-27-acme-role'
    const role = { ts: '2026-11-27T09:00:00Z', event: 'role/scored', app_id: roleId, campaign_id: C, model_revision: 18, by: 'agent', model: 'deepseek-flash',
      company: 'Acme', role: 'AI Engineer', url: 'https://x.test/1', first_seen_at: '2026-11-27', verdict: 'APPLY', score: 80, profile: 'llm-applications' }
    const roleFix = base('timeline/corrected', { corrects_ts: role.ts, corrects_event: 'role/scored', reason: 'empty company', set: { company: '' } }, '2026-11-28T09:00:00Z')
    roleFix.app_id = roleId
    assert.match(validate(roleFix, C, { corrected: role }).join('; '), /set\.company must be non-empty text/)
    // A valid correction appends, checks clean, and effective() applies its set.
    const good = base('timeline/corrected', { corrects_ts: line.ts, corrects_event: 'response/received', reason: 'it was an acknowledgement', set: { kind: 'acknowledged' } }, '2026-11-16T09:30:00Z')
    append(file, good, { campaignId: C })
    assert.deepEqual(check(file, C).errors, [])
    const eff = effective(readTimeline(file).events)
    assert.equal(eff.length, 1)
    assert.equal(eff[0].kind, 'acknowledged')
    assert.equal(eff[0].corrected, true)
    // A raw bad correction line already on disk is reported by check() without changing the file.
    appendFileSync(file, JSON.stringify({ ...base('timeline/corrected', { corrects_ts: line.ts, corrects_event: 'response/received', reason: 'raw', set: { bogus: true } }, '2026-11-16T10:00:00Z') }) + '\n')
    const r = check(file, C)
    assert.equal(r.errors.length, 1)
    assert.match(r.errors[0].error, /set may not change bogus/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})
