// Operations (Plan 017k; owner, 2026-12-07: "operations should work like inline, but can be inspected" and "haxjobs is
// a ui of hj and the model"). An operation is one thing the person can ask for, with two callers: the app's button and
// Hax's tool. It lives here, never in the app.
//
// - instant: a checked hj write with no model call (put a role aside, keep it for later, and their undos).
// - task: a brief Hax carries out. The app starts Hax on it in the background and shows the steps on the card; Hax,
//   calling op_run itself, gets the same brief and does the work in its own chat. The result is a file in the role's
//   folder, which the dossier opens.
//
//   listOps()                                      every operation, for the tool description and the app
//   planOp(root, name, args)                       what it would do; for a task, the brief and the result file
//   runOp(root, name, args)                        an instant op writes; a task op returns its brief, writing nothing
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { modelRevision, paths } from './root.mjs'
import { append, effective, readTimeline, roleStates } from './timeline.mjs'
import { setHold, liftHold } from './hold.mjs'
import { recordOfferAnswer } from './offers.mjs'
import { saveRoles, unsaveRoles } from './save.mjs'
import { get as modelGet, loadModel } from './model.mjs'
import { modelSet } from './modelset.mjs'
import { factOf } from './modelview.mjs'
import { withModelWrite } from './modellease.mjs'
import { modellingShow, modellingAgree } from './modelling.mjs'
import { answer as answerOnboarding, answerNeed, finish as finishOnboarding, neverKind as recordNeverKind, setPath as setOnboardingPath } from './onboard.mjs'
import { verifyPack } from './pack/commit.mjs'
import { calledPaper, discardedLine, discardPrep, restorePrep } from './prep-discard.mjs'
import { withMatter, appendForyouEvent, appendForyouEvents, validateForyouId, validateForyouGo, sourceOf as foryouSourceOf, FORYOU_FILE } from './foryou.mjs'
import { contestCheck, contestGate, checkContestNeeds, disputeCheck, checkDisputeNeeds } from './assess/contest.mjs'
import { syntheticRole } from './jobs.mjs'
import { proposeTrack, agreeTrack, declineTrack, reopenTrack, removeTrack, readTrackProposals, readModelTrack, TRACK_ID } from './tracks.mjs'
import { setPermission, PERMISSION_ROWS, PERMISSION_VALUES } from './permissions.mjs'
import { setMailToolPermission, switchesFromPermissions, MAIL_TOOL_IDS, MAIL_TOOL_GROUP_IDS, TOOL_PERMISSION_VALUES } from './mail/tool-permissions.mjs'
import { buildMorning } from './morning.mjs'
import { startPendingChecks, checksPerLook } from './checks.mjs'
import { cvSave } from './cv.mjs'
import { openWayIn, showWayIn, wayInBrief, advanceContact, binWayIn, restoreWayIn, changeWayFirst } from './wayin.mjs'
import { peekRoute, trackJobBrief, readJob, jobDependencies } from './jobteam.mjs'
import { readPath, readWayMigration } from './strategies.mjs'
import { showContacts } from './contact.mjs'
import { assertAgentBin, caseReady, leadReadyBrief } from './case.mjs'
import { submitFrozen } from './freeze.mjs'

const ROLE_ID = /^\d{4}-\d{2}-\d{2}-[a-z0-9-]+$/
const DATE = /^\d{4}-\d{2}-\d{2}$/
const MEETING = { interview: 'interview', intro_call: 'intro call', screen: 'intro call' }

const nameOf = (r) => [r?.company, r?.role].filter(Boolean).join(', ') || r?.app_id

// Plan 034: a sent job opened its way in. Plan 037: after the one-time migration the old way-in is retired; a job with
// a strategy path, or a job sent after the migration, does not open old people work.
function legacyWayOpen(root, appId) {
  try { if (readPath(root, appId)) return false } catch { /* treat as no path */ }
  try { const m = readWayMigration(root); if (m.app_ids.length && !m.app_ids.includes(appId)) return false } catch { /* no migration file */ }
  return true
}
function wayResult(root, appId, w) {
  if (w.dryRun) return {}
  if (!legacyWayOpen(root, appId)) return {}
  const way = openWayIn(root, appId, { now: w.now, by: w.by, dryRun: w.dryRun })
  if (!way) return {}
  return { way: showWayIn(root, appId, { now: w.now }) ?? way }
}
function legacyWayGuard(root, appId, op) {
  try {
    const path = readPath(root, appId)
    if (path) throw new Error(`${op}: ${appId} follows a strategy path (${path.strategy_id ?? 'no strategy'}); the track agent works that strategy, not the old people way-in`)
  } catch (e) { if (String(e.message).startsWith(op + ':')) throw e }
  try {
    const m = readWayMigration(root)
    if (m.app_ids.length && !m.app_ids.includes(appId)) throw new Error(`${op}: ${appId} was sent after the way-in migration; it follows its job's strategy path, not a legacy way-in`)
  } catch (e) { if (String(e.message).startsWith(op + ':')) throw e }
}

function wayHeard(root, r, a, w, mode) {
  const way = showWayIn(root, r.app_id, { now: w.now })
  if (!way) throw new Error(`hj op: ${r.app_id} has no people behind it yet (packed or sent career jobs get people work)`)
  if (way.state === 'binned') throw new Error(`hj op: the people for ${r.app_id} are in the bin; bring them back first`)
  const cid = a.contact_id || way.plan?.first_contact || (way.people || []).find((p) => !p.binned)?.id
  if (!cid) throw new Error('hj op: no person recorded for this job yet; find the people first')
  const contact = showContacts(root).contacts.find((c) => c.id === cid)
  if (!contact) throw new Error(`hj op: no contact ${cid}`)
  if (['replied', 'led_to'].includes(contact.stage)) throw new Error(`hj op: already talking to ${contact.name ?? contact.role}`)
  const receivedAt = w.now.toISOString().slice(0, 10)
  if (['found', 'requested'].includes(contact.stage)) {
    advanceContact(root, contact.id, 'connected', { by: w.by, model: w.model, now: w.now, receivedAt, dryRun: w.dryRun })
  }
  advanceContact(root, contact.id, 'replied', { by: w.by, model: w.model, now: w.now, receivedAt, dryRun: w.dryRun })
  const name = contact.name ?? contact.role
  return {
    said: mode === 'talked' ? `Logged that you talked to ${name}.` : `Logged that ${name} replied.`,
    app_id: r.app_id, contact_id: contact.id, stage: 'replied',
    ...(w.dryRun ? {} : { way: showWayIn(root, r.app_id, { now: w.now }) }),
  }
}

function wayBin(root, r, a, w, bin) {
  const way = showWayIn(root, r.app_id, { now: w.now })
  if (!way) throw new Error(`hj op: ${r.app_id} has no people behind it yet (packed or sent career jobs get people work)`)
  const reason = a.reason || 'Binned from A job'
  if (a.contact_id) {
    const contact = showContacts(root).contacts.find((c) => c.id === a.contact_id)
    if (!contact) throw new Error(`hj op: no contact ${a.contact_id}`)
    const linked = (contact.apps || []).includes(r.app_id) || String(contact.company ?? '').toLowerCase().trim() === String(way.company ?? '').toLowerCase().trim()
    if (!linked) throw new Error(`hj op: ${contact.name ?? contact.id} is not linked to this job or company`)
    if (bin) {
      const out = setHold(root, { ids: [contact.id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      if (!out.held.length) throw new Error(`hj op: ${contact.name ?? contact.id} is ${out.skipped[0]?.why ?? 'already in the bin'}`)
      return { said: `Binned ${contact.name ?? contact.role}.`, app_id: r.app_id, contact_id: contact.id, held: out.held, bin_kind: 'contact' }
    }
    const out = liftHold(root, { ids: [contact.id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
    return { said: `Brought back ${contact.name ?? contact.role}.`, app_id: r.app_id, contact_id: contact.id, lifted: out.lifted, bin_kind: 'contact' }
  }
  if (bin) {
    const out = binWayIn(root, r.app_id, { reason, by: w.by, now: w.now, dryRun: w.dryRun })
    return { said: `Binned the people for ${nameOf(r)}.`, app_id: r.app_id, bin_kind: 'people', state: out.state }
  }
  const out = restoreWayIn(root, r.app_id, { by: w.by, now: w.now, dryRun: w.dryRun })
  return { said: `Brought back the people for ${nameOf(r)}.`, app_id: r.app_id, bin_kind: 'people', state: out.state }
}

// Network: the same actions on a person, by contact id, so people not tied to a job can be acted on too. A person tied
// to a job moves that job's people work with them (advanceContact keeps the way in in step).
function contactOf(root, id) {
  if (!id) throw new Error('hj op: contact_id is needed')
  const contact = showContacts(root).contacts.find((c) => c.id === id)
  if (!contact) throw new Error(`hj op: no contact ${id}`)
  return contact
}

function personHeard(root, a, w, mode) {
  const contact = contactOf(root, a.contact_id)
  const name = contact.name ?? contact.role
  if (['replied', 'led_to'].includes(contact.stage)) throw new Error(`hj op: already talking to ${name}`)
  if (contact.stage === 'closed') throw new Error(`hj op: ${name} is closed`)
  const receivedAt = w.now.toISOString().slice(0, 10)
  if (['found', 'requested'].includes(contact.stage)) advanceContact(root, contact.id, 'connected', { by: w.by, model: w.model, now: w.now, receivedAt, dryRun: w.dryRun })
  advanceContact(root, contact.id, 'replied', { by: w.by, model: w.model, now: w.now, receivedAt, dryRun: w.dryRun })
  return { said: mode === 'talked' ? `Logged that you talked to ${name}.` : `Logged that ${name} replied.`, contact_id: contact.id, stage: 'replied' }
}

function personBin(root, a, w, bin) {
  const contact = contactOf(root, a.contact_id)
  const name = contact.name ?? contact.role
  const reason = a.reason || (bin ? 'Binned from Network' : 'Brought back from Network')
  if (bin) {
    const out = setHold(root, { ids: [contact.id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
    if (!out.held.length) throw new Error(`hj op: ${name} is ${out.skipped[0]?.why ?? 'already in the bin'}`)
    return { said: `Binned ${name}.`, contact_id: contact.id, held: out.held }
  }
  const out = liftHold(root, { ids: [contact.id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
  return { said: `Brought back ${name}.`, contact_id: contact.id, lifted: out.lifted }
}

function roleOf(root, appId, now) {
  if (typeof appId !== 'string' || !ROLE_ID.test(appId)) throw new Error(`hj op: "${appId ?? ''}" is not a role id`)
  const { events } = readTimeline(paths(root).timeline)
  const r = roleStates(events, now).find((x) => x.app_id === appId)
  if (r) return r
  // Plan 039: an inbound recruiter lead lives in the job ledger before any timeline line exists. It can be prepared
  // and put aside under the same case guard as any other role, without pretending it has been scored.
  const job = readJob(root, appId)
  if (job) return { app_id: appId, company: job.company ?? null, role: job.role ?? null, url: job.url ?? null, state: job.state, lead: job.lead ?? null, synthetic: true, first_seen_at: job.created_at?.slice(0, 10) ?? appId.slice(0, 10) }
  // Plan 032 S4: an inbox role (or a stopped role whose chain is only in its folder) is resolved for check_role and
  // contest_gate; an id neither in the timeline nor in a folder or inbox is still refused.
  const s = syntheticRole(root, appId, { now })
  if (s) return s
  throw new Error(`hj op: ${appId} is not in the timeline`)
}

const folder = (root, appId) => join(paths(root).applications, appId)
const rel = (appId, file) => `campaign/applications/${appId}/${file}`

/** The brief for preparing an interview: what to read, what to write, and the rules that hold. */
function interviewBrief(root, r, person) {
  const meeting = MEETING[r.reply?.kind] ?? 'interview'
  const when = r.interview_at ? ` on ${r.interview_at}` : ''
  const have = ['posting.md', 'assess.md', 'fit.md', 'SEND.md', 'answers.md', 'cover.md', 'cv.md'].filter((f) => existsSync(join(folder(root, r.app_id), f)))
  const first = (person ?? '').split(' ')[0] || 'the person'
  return [
    `Prepare ${first} for the ${meeting} with ${r.company ?? r.app_id} for ${r.role ?? 'the role'} (${r.app_id})${when}.`,
    '',
    'First list your steps with todo_write, and keep the list current as you work, so the card can show them.',
    `Read the role's papers in ${rel(r.app_id, '')}${have.length ? ` (${have.join(', ')})` : ''} and its timeline lines (timeline_status with app_id).`,
    'Read the person through model_find by the posting\'s themes, and model_get for what you use.',
    `Then write ${rel(r.app_id, 'interview.md')}, short enough to read in ten minutes:`,
    '- who they are and what they make, from their own site if you can read it (say so if you could not);',
    '- what this conversation is likely to test, from the advert;',
    '- three stories from the model that answer it, each with the model paths it rests on;',
    '- the questions they are likely to ask, each with a short answer in his voice;',
    '- two or three questions to ask them;',
    '- the practical part: when, where or which link, who, what to have open.',
    '',
    'The claim rules hold: only usable values, nothing invented, no numbers that are not in the model. Where a story needs',
    'preparation he has not done, say so in the file instead of papering over it. Never send, message or apply.',
    'End with log_entry: what was asked, the file written, how to check it.',
  ].join('\n')
}


    /** Plan 016 S3: Hax reads what the person gave it, drafts the model, and keeps what it needs to ask. */
    function onboardReadBrief(root) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      return [
        'Read the material ' + first + ' gave Hax and draft the model from it, as the onboard skill\'s reading step says.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'document_list, then document_text for every document. Read all of it, not the preview, if the preview is cut.',
        'model_add for each object the document supports: person/identity, person/contact, each experience, education, project, skill and achievement.',
        'Every value names the document as its source (--source-id source/document-<date>-<slug>), status document_reported, usage confirm_first, and --why quoting the line it came from.',
        'A value the material does not hold is left out. Never add a date, employer, number, team size or technology the document does not say.',
        'For each thing that needs the person, onboard_note with its kind, the model path and their own line. At most three of those become questions in the flow: onboard_ask with the wording.',
        'Then say in one line what you read, for example "3 jobs, 4 projects, 22 skills", and which lines of work it points to.',
        '',
        'Nothing is sent, and no base CV is made in setup. End with log_entry: what was read, the objects added, the notes kept.',
      ].join(String.fromCharCode(10))
    }


    /** Plan 016 S5: the deck's right swipe. Hax gets the role ready, and nothing is sent. */
    function onboardPackBrief(root, r) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      const rel = 'campaign/applications/' + r.app_id + '/'
      return [
        'Pack ' + first + '\'s role ' + nameOf(r) + ' (' + r.app_id + ') so it is ready to send. Do not send it and do not apply.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Read the role\'s papers in ' + rel + ' (posting.md, assess.md, fit.md) and its timeline lines (timeline_status with app_id).',
        'Read the person through model_find by the posting\'s themes, and model_get for what you use.',
        'If the role is checked but not yet drafted, draft it first: draft_plan; draft_company from the employer\'s own pages; draft_write for answers, cover or outreach; draft_read (a fresh-context subagent); draft_commit.',
        'Then pack it: pack_cv; pack_tailor with the whole CV rewritten for this role (wording and structure may change, the facts are checked); pack_reword only for a further line change; pack_commit. It fits the CV to one page and writes SEND.md and application/staged.',
        'Run the pack skill: the tailored CV as .docx and .pdf, the answers from the bank, a cover note only where the form has one, SEND.md and the checklist for the owner to submit by hand. Lint it, and log it as staged.',
        'Nothing is applied for, nothing is sent, and no form is opened. Say in one line what is ready.',
        'End with log_entry: what was packed, the file list, how to check it.',
      ].join(String.fromCharCode(10))
    }

    /** Plan 037: title/company/url/profile/class from the role read, for routing a role that has no scored timeline line yet. */
    function routeHintOf(r) {
      const pick = (v) => (typeof v === 'string' && v.trim() ? v.trim() : null)
      const hint = { title: pick(r?.role ?? r?.title), company: pick(r?.company), url: pick(r?.url), profile: pick(r?.path ?? r?.profile), cls: pick(r?.class) }
      return Object.fromEntries(Object.entries(hint).filter(([, v]) => v !== null))
    }

    /** Plan 032 S4: the check alone, for a role the watch found or has not yet been through the chain. */
    function checkRoleBrief(root, r) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      const folder = 'campaign/applications/' + r.app_id + '/'
      const via = foundViaForBrief(r)
      const where = r.url ? ' It was found at ' + r.url + '.' : ''
      return [
        'Check ' + first + '\'s role ' + nameOf(r) + ' (' + r.app_id + ') against the record. Stop after the check: nothing is drafted, packed, applied for or sent.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Read the posting and the person. The posting is saved in ' + folder + 'posting.md; if it is not there yet, save it with posting_save ' + r.app_id + ' --url <the posting url>.' + where,
        'Read the person through model_find by the posting\'s themes, and model_get for what you use.',
        'Assess, in order: assess_status; assess_form; assess_source for the pay listing, reviews or the employer\'s pages you need; assess_facts with every quote checked; assess_second when the facts ask for it (give the blind brief to a fresh-context subagent, never subagent_fork); assess_legitimacy; assess_class; assess_gates with a resolution for every flagged sentence; assess_evidence; assess_score; assess_against with three reasons; assess_review when the score asks for it; assess_commit ' + r.app_id + ' --found-via ' + (via ?? '<how it was found, for example feed:ashby, sweep:ashby, traverse:example-employer or owner>') + ' --model <id>.',
        'If a gate or the legitimacy check fails, say what stopped it and why; a stopped or doubtful gate is the person\'s to contest with That\'s not right, not yours to wave through.',
        'If a step refuses, fix the record it names and run that step again; never type a role/scored line by hand.',
        'Do not draft, pack, apply for or send anything, and do not open a form or message anyone.',
        'Say in one line what the check found and where it stands.',
        'End with log_entry: what was assessed, the files, how to check it.',
      ].join(String.fromCharCode(10))
    }

    function foundViaForBrief(r) {
      const source = typeof r?.source === 'string' ? r.source.trim() : ''
      if (source) {
        if (/^(?:feed|sweep|traverse|xray|board|agency|notice):[a-z0-9][a-z0-9_.-]*$/i.test(source)) return source.toLowerCase()
        const prefix = source.split(':')[0].toLowerCase()
        if (['ashby', 'greenhouse', 'lever', 'workable', 'pinpoint', 'recruitee', 'smartrecruiters', 'bamboohr', 'teamtailor', 'workday', 'eploy'].includes(prefix)) return 'feed:' + prefix
      }
      if (typeof r?.found_via === 'string' && r.found_via.trim()) return r.found_via.trim()
      return null
    }


    /** Plan 037: apply brief when no active track fits yet (the owner clicked Apply for me on this exact role). */
    function applyWithoutTrackBrief(root, r) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      const rel = 'campaign/applications/' + r.app_id + '/'
      return [
        'Apply for ' + first + '\'s role ' + nameOf(r) + ' (' + r.app_id + ') through the owner\'s Chrome with the HaxJobs browser extension. The owner clicked Apply for me on this exact job, which names this one role for sending.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Read the role papers in ' + rel + ' (posting.md, SEND.md, assess.md) and the timeline lines; read the applicant model with model_find/model_get before answering anything.',
        'Load the site skill for the apply host (hj site find <host>) and open the application form in the owner\'s browser via the extension / site_fill. Fill every field from the answer bank and the model; answer new questions from the model only; read back every field before submitting.',
        'If the form asks for a fact the model does not hold, a binding declaration beyond the person file\'s allowances, a password/CAPTCHA/security check, or anything you cannot answer truthfully, stop, leave the tab open, say plainly what is blocking, and ask the owner. Never guess or solve a check.',
        'If everything is truthful and complete, submit through site_fill with submit enabled and a clear reason. Immediately record the submission and fill record through the tools the pack uses; never hand-edit the timeline. Read the mail for the acknowledgement, record it, and say what was sent and what happens next.',
        'Do not send any other application, do not message or email anyone, and do not submit anything beyond this one role. End with log_entry: what was sent, the reference, files, how to check it.',
      ].join(String.fromCharCode(10))
    }

    /** Plan 015 slice 17: the whole chain for one role, and nothing sent. */
    function prepareRoleBrief(root, r) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      const rel = 'campaign/applications/' + r.app_id + '/'
      return [
        'Prepare ' + first + '\'s role ' + nameOf(r) + ' (' + r.app_id + ') through assess, draft and pack. Stop before anything is sent or applied for.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Read the posting and the person: the posting in ' + rel + ' and timeline_status with app_id; model_find by the posting\'s themes.',
        'Assess, in order: assess_status; assess_form; assess_source for the pay listing, reviews or the employer\'s pages you need; assess_facts with every quote checked; assess_second (give the blind brief to a fresh-context subagent, never subagent_fork); assess_legitimacy; assess_class; assess_gates with a resolution for every flagged sentence; assess_evidence; assess_score; assess_against with three reasons; assess_commit.',
        'Draft: draft_plan; draft_company from the employer\'s own pages; draft_write for answers, cover or outreach; draft_read (a fresh-context subagent); draft_commit.',
        'Pack: pack_cv; then pack_tailor with the whole CV rewritten for this role (wording and structure may change, the facts are checked); pack_reword only for a further line change; pack_commit. It fits the CV to one page and writes SEND.md and application/staged.',
        'If a check refuses, fix the record it names and run that step again; never type a role/scored, staged or submitted line by hand.',
        'Say in one line what is ready and what the owner still has to decide. Nothing is sent, no form is opened.',
        'End with log_entry: what was assessed, drafted and packed, the files, how to check it.',
      ].join(String.fromCharCode(10))
    }
    /** Setup, the LinkedIn path: Hax reads the profile the person pasted and drafts the model from it. */
    function onboardLinkedinBrief(root) {
      const p = paths(root)
      const first = String(p.person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      let link = ''
      try { link = JSON.parse(readFileSync(join(root, 'onboarding.json'), 'utf8')).answers?.linkedin?.value ?? '' } catch { link = '' }
      return [
        'Read ' + first + '\'s LinkedIn profile at ' + (link || 'the link in onboarding.json') + ' and draft the model from it.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Open the link with the browser tool on the public profile. Read the whole profile, not the preview.',
        'model_add for each object the profile supports: person/identity, person/contact, each experience, education, project, achievement and skill.',
        'Every value names the LinkedIn page as its source (--source-id source/linkedin-<date>), status document_reported, usage confirm_first, and --why quoting the line it came from.',
        'A value the profile does not hold is left out. Never add a date, employer, number, team size or technology the profile does not say.',
        'For each thing that needs the person, onboard_note with its kind, the model path and their own line. At most three become onboard_ask questions.',
        'Say in one line what you read. Nothing is sent, no form is opened, and no message is written.',
        'End with log_entry: what was read, the objects added, the notes kept.',
      ].join('\n')
    }

    /** The first application, end to end: prepare one role, open it, fill it with the person, stop before Submit. */
    function walkApplicationBrief(root, r) {
      const first = String(paths(root).person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      return [
        'Walk ' + first + ' through the application for ' + nameOf(r) + ' (' + r.app_id + '). Stop before Submit; the person submits.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'Prepare the role exactly as the prepare_role brief says: assess (facts, gates, evidence, score, against, commit), draft (plan, company facts, writing, read-back, commit) and pack (CV plan, tailored CV, one page, SEND.md, staged). If a step is already done and current, do not repeat it.',
        'Then open the application URL with the browser tool that is mounted and read the form.',
        'Fill every field from the model and the answer bank, at the site\'s pace. At each field the record cannot answer, stop and ask ' + first + ' one short question in the thread; when they answer, write it with model_add or bank_add, then continue.',
        'Never solve a CAPTCHA, never work around a refusal, and never click Submit, Send, or a declaration on their behalf. Read every field back after the fill.',
        'If the form has a recruiter or agency contact, write it down with the contact tools and say who it is in one line.',
        'Finish with one short line saying what is filled, what is still open, and that only they can press Submit. End with log_entry.',
      ].join('\n')
    }

    /** Plan 016 S5: Hax finds, gates and scores the first three roles, so setup can show a real deck. */
    function onboardFirstBrief(root) {
      const p = paths(root)
      const first = String(p.person?.full_name ?? 'the person').split(' ')[0] || 'the person'
      return [
        'Find and check ' + first + '\'s first three roles, the ones setup shows them as a deck.',
        '',
        'First list your steps with todo_write, and keep the list current as you work.',
        'What they want and where: model_get person/identity.full_name, preference/location.home and .commute_ok, and person/availability.work_schedule. profile list names the lines they chose.',
        'Find real roles open now, in those lines, around their place:',
        '- employers who hire in their lines: boards_try reads an employer\'s own hiring system now and saves nothing (boards_list says which systems it can read);',
        '- or public postings found with the web tools; take their URLs.',
        'For each candidate, at most twelve, the best first:',
        '1. posting_save <app_id> --url <posting> (app_id is YYYY-MM-DD-company-role, the day it was first seen);',
        '2. assess form and assess facts; quote every fact and give pay and hours their units;',
        '3. assess second only when the facts ask for it; then assess legitimacy, class and gates. A legitimacy or gate fail is a SKIP;',
        '4. assess evidence, score, against and commit. Only commit writes role/scored now; never type that line by hand.',
        'Stop when three roles are APPLY or MAYBE and pass every gate. A role whose evidence the person does not have is not one of the three.',
        'Then say in one line which three they are. Never apply, send, open a form or message anyone: nothing is sent during onboarding.',
        'End with log_entry: the three roles, their scores, the gates read, and what you did not score.',
      ].join(String.fromCharCode(10))
    }

export const OPS = Object.freeze({
  not_for_me: {
    label: 'Not this one', kind: 'instant', needs: ['app_id'], undo: 'bring_back',
    does: 'Puts a role aside at the person\'s word: a hold/set line, so it leaves the brief, next and Today.',
    plan: (root, r, a) => ({ says: `Put ${nameOf(r)} aside`, reason: a.reason || 'Not this one (the owner, from Today)' }),
    run: (root, r, a, w) => {
      assertAgentBin(root, r.app_id, a, { by: w.by })
      const reason = a.reason || 'Not this one (the owner, from Today)'
      // Plan 032 S4: a found inbox role is not in the timeline yet; its hold line is written with the inbox's own
      // company, role, url and day so the role can still be listed (in Put aside) and brought back.
      if (r.synthetic) {
        const p = paths(root)
        const now = w.now ?? new Date()
        const line = {
          ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'hold/set', app_id: r.app_id,
          campaign_id: p.campaign.id, model_revision: modelRevision(root), by: w.by, model: w.model, reason,
          ...(r.company ? { company: r.company } : {}), ...(r.role ? { role: r.role } : {}),
          ...(r.url ? { url: r.url } : {}), ...(r.first_seen_at ? { first_seen_at: r.first_seen_at } : {}),
        }
        const written = append(p.timeline, line, { dryRun: w.dryRun, campaignId: p.campaign.id })
        return { said: `Put ${nameOf(r)} aside`, held: [r.app_id], ...(w.dryRun ? { lines: [written] } : {}) }
      }
      const out = setHold(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      if (!out.held.length) throw new Error(`hj op: ${r.app_id} is ${out.skipped[0]?.why ?? 'not in the bin'}`)
      return { said: `Put ${nameOf(r)} aside`, held: out.held, lines: out.lines }
    },
  },
  bring_back: {
    label: 'Bring it back', kind: 'instant', needs: ['app_id'], undo: 'not_for_me',
    does: 'Brings a role back into view: a held role is lifted (hold/lifted), and a role kept for later ends its save (role/unsaved).',
    plan: (root, r) => ({ says: `Bring ${nameOf(r)} back` }),
    run: (root, r, a, w) => {
      const reason = a.reason || 'Brought back (the owner, from Today)'
      // Plan 032 S4: Later's rows are role/saved, not holds; Bring back ends the save instead of lifting a hold.
      if (r.state === 'saved') {
        const saved = unsaveRoles(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
        return { said: `Brought ${nameOf(r)} back`, lifted: saved.unsaved, unsaved: saved.unsaved }
      }
      const out = liftHold(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Brought ${nameOf(r)} back`, lifted: out.lifted }
    },
  },
  later: {
    label: 'Later', kind: 'instant', needs: ['app_id'], undo: 'not_later',
    does: 'Keeps a role to come back to: a role/saved line (apply_later), with an optional by_date.',
    plan: (root, r) => ({ says: `Keep ${nameOf(r)} for later` }),
    run: (root, r, a, w) => {
      if (a.by_date && !DATE.test(a.by_date)) throw new Error('hj op: by_date must be YYYY-MM-DD')
      // A found inbox role has no timeline line yet: save it with the inbox's own company, role and url.
      const out = saveRoles(root, {
        ids: [r.app_id], reason: a.reason || 'Later (the owner, from Today)', kind: 'apply_later', by_date: a.by_date ?? null,
        ...(r.synthetic ? { url: r.url ?? null, company: r.company ?? null, role: r.role ?? null } : {}),
        by: w.by, model: w.model, dryRun: w.dryRun, now: w.now,
      })
      return { said: `Kept ${nameOf(r)} for later${a.by_date ? `, by ${a.by_date}` : ''}`, saved: out.saved }
    },
  },
  not_later: {
    label: 'Not later', kind: 'instant', needs: ['app_id'], undo: 'later',
    does: 'Ends a role\'s save: a role/unsaved line.',
    plan: (root, r) => ({ says: `Stop keeping ${nameOf(r)} for later` }),
    run: (root, r, a, w) => {
      const out = unsaveRoles(root, { ids: [r.app_id], reason: a.reason || 'Not later after all (the owner, from Today)', by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Stopped keeping ${nameOf(r)} for later`, unsaved: out.unsaved }
    },
  },
  cv_save: {
    label: 'Save a base CV', kind: 'instant', needs: [],
    does: 'Saves a base CV from the Documents editor after the lint passes; expect is the sha256 of the version opened, so a concurrent change is refused and Undo can save the old text back.',
    plan: (root, r, a) => ({ says: `Save the base CV ${a.name || ''}`.trim() }),
    run: (root, r, a, w) => {
      const out = cvSave(root, a.name, a.text, { expect: a.expect, dryRun: w.dryRun })
      if (!out.ok) {
        const error = new Error(out.error)
        error.status = out.stale ? 409 : 422
        throw error
      }
      return { ...out, said: `Saved ${out.file}${out.unchanged ? ' (unchanged)' : ''}` }
    },
  },
  edit_fact: {
    label: 'Edit this fact', kind: 'instant', needs: ['path'],
    does: 'Changes one fact in the model at the person\'s word, with the value the page showed as its guard.',
    plan: (root, r, a) => {
      const got = modelGet(root, a.path)
      return { says: `Change ${a.path}`, path: a.path, ...(got.ok ? { from: got.value } : {}) }
    },
    run: (root, _r, a, w) => {
      if (!a.path) return { ok: false, error: 'edit_fact: path is required' }
      if (!a.words) return { ok: false, error: 'edit_fact: the person\'s words are required' }
      try {
        return withModelWrite(root, { holder: `haxjobs-app ${process.pid}`, model: 'haxjobs-app' }, () => {
          const out = modelSet(root, {
            path: a.path, value: a.value, expect: a.expect, source: a.words, why: 'edited in the app',
            dryRun: w.dryRun, date: w.now?.toISOString?.().slice(0, 10),
          })
          if (!out.ok) {
            const now = modelGet(root, a.path)
            return { ok: false, error: out.error, changed: true, ...(now.ok ? { current: now.value } : {}) }
          }
          return { ok: true, said: `Changed ${a.path}`, path: a.path, was: out.was, now: out.now, revision: out.revision, source: out.source }
        })
      } catch (error) {
        return { ok: false, busy: true, error: String(error?.message ?? error) }
      }
    },
  },
  change_fact: {
    label: 'Ask Hax to change it', kind: 'task', needs: ['path'], result: 'model/CHANGES.jsonl',
    does: 'Hax reads the fact and its history, shows the change as before and after, asks the person, then writes it once they say yes.',
    plan: (root, r, a) => {
      const w = factOf(root, a.path)
      return {
        says: `Ask Hax to change ${w.label}`,
        title: `Change ${w.label}`,
        prompt: [
          `The person asks about this fact: ${w.path}`,
          `It is: ${w.display}`,
          `The person\'s words: ${a.quote ?? '(none)'}${a.ask ? ` Ask: ${a.ask}` : ''}`,
          `Its history: ${w.history.length ? w.history.map((h) => `${h.at}: ${JSON.stringify(h.from)} -> ${JSON.stringify(h.to)}${h.why ? ` (${h.why})` : ''}`).join('; ') : 'none recorded'}.`,
          'Show the person the change as before and after, in their words. Ask yes before writing. Once they say yes, write it with model_set, sourcing their words.',
        ].join(String.fromCharCode(10)),
      }
    },
  },
  agree_proposal: {
    label: 'Agree to a proposal', kind: 'instant', needs: ['id'],
    does: 'Records the person\'s yes or no to a proposed rule or change in the modelling plan.',
    plan: (root, r, a) => {
      const plan = modellingShow(root)
      const rules = plan?.proposed_rules ?? []
      const index = Number.isInteger(a.index) ? a.index : rules.findIndex((x) => x.text === a.id)
      const rule = rules[index]
      return { says: `${a.agree ? 'Agree to' : 'Refuse'} ${rule?.text ?? a.id}`, rule: rule ?? null, index: index >= 0 ? index : null }
    },
    run: (root, _r, a, w) => {
      const plan = modellingShow(root)
      if (!plan) return { ok: false, error: 'there is no modelling plan' }
      const rules = plan.proposed_rules ?? []
      const index = Number.isInteger(a.index) ? a.index : rules.findIndex((x) => x.text === a.id)
      if (!rules[index]) return { ok: false, error: 'there is no proposed rule with that id' }
      const answers = rules.map((x, i) => ({ index: i, answer: i === index ? (a.agree ? 'yes' : 'no') : (x.answer ?? null), words: i === index ? (a.words ?? null) : (x.words ?? null) }))
      // Part A slice 3: one rule's answer is recorded on its own; the plan is agreed only when every rule has one.
      const out = modellingAgree(root, { rules: answers, model: 'haxjobs-app', reason: 'answered in the app', partial: true, now: w.now })
      return { ok: true, said: 'Recorded', revision: out.revision, agreed: out.plan?.agreed?.by === 'person', open: answers.filter((x) => !x.answer).map((x) => x.index), plan: out.plan }
    },
  },
  onboard_path: {
    label: 'Which sounds most like you', kind: 'instant', needs: ['path'],
    does: 'Records which of the seven paths the person chose in setup (Plan 016). It picks the questions that follow and what Hax goes after first; the page and Hax read the same table.',
    plan: (root, r, a) => ({ says: 'Set the path to ' + (a.path ?? '') + '', path: a.path ?? null }),
    run: (root, _r, a, w) => {
      const out = setOnboardingPath(root, { path: a.path, by: w.by, model: w.model, now: w.now, dryRun: w.dryRun })
      return { said: 'The path is ' + out.path + ': ' + out.title, path: out.path, next: out.next, file: out.file }
    },
  },
  onboard_answer: {
    label: 'Answer a setup question', kind: 'instant', needs: ['key', 'value'],
    does: 'Records one answer from the setup flow (Plan 016) and writes it where the pack keeps it, through the checked model tools: the model for name, place, right to work, hours and doors, the profiles for the lines of work. A bad key or value is refused with a sentence.',
    plan: (root, r, a) => ({ says: 'Answer ' + (a.key ?? '') + '', key: a.key ?? null, value: a.value ?? null }),
    run: (root, _r, a, w) => {
      const out = answerOnboarding(root, { key: a.key, value: a.value, by: w.by, model: w.model, now: w.now, dryRun: w.dryRun })
      return { said: 'Answered ' + out.key, key: out.key, value: out.value, paths: out.wrote, next: out.next, state: out.state, file: out.file }
    },
  },
  onboard_read: {
    label: 'Read what I have given you', kind: 'task', needs: [], result: 'model/',
    does: 'Hax reads the CV or whatever the person gave, drafts the model from it, and keeps the few questions it still needs (Plan 016). Its steps show in the op lane; nothing is sent.',
    plan: (root) => ({ says: 'Read the material and draft the model', title: 'Reading your CV', prompt: onboardReadBrief(root) }),
  },
  onboard_linkedin: {
    label: 'Read my LinkedIn', kind: 'task', needs: [], result: 'model/',
    does: 'Hax reads the LinkedIn profile the person pasted, drafts the model from it, and keeps the few questions it still needs. Nothing is sent.',
    plan: (root) => ({ says: 'Read the LinkedIn profile', title: 'Reading your LinkedIn', prompt: onboardLinkedinBrief(root) }),
  },
  onboard_first: {
    label: 'Find my first three', kind: 'task', needs: [], result: 'campaign/timeline.jsonl',
    does: 'Hax finds real roles in the person\'s lines and place, gates each one and scores the best three, so setup can show a deck of real roles (Plan 016). Nothing is applied for.',
    plan: (root) => ({ says: 'Find and check the first three roles', title: 'Finding your first three', prompt: onboardFirstBrief(root) }),
  },
  prepare_role: {
    label: 'Prepare this role', kind: 'task', needs: ['app_id'], result: 'SEND.md',
    does: 'Hax runs the whole chain for one role: assess (the advert read into checked facts, the second reader, legitimacy, class, gates, evidence, score, against, commit), then draft (plan, company facts, writing, the read-back, commit), then pack (CV plan, rewording, one page, SEND.md, staged). It stops before anything is sent or applied for.',
    plan: (root, r) => ({ says: 'Prepare ' + nameOf(r), title: 'Preparing ' + nameOf(r), prompt: prepareRoleBrief(root, r) }),
  },
  check_role: {
    label: 'Check it', kind: 'task', needs: ['app_id'], result: 'assess.md',
    does: 'Hax checks one role against the person\'s record: the assess chain (posting, form, facts, second reader, legitimacy, class, gates, evidence, score, against, review) and assess_commit. It works for a role the watch found that is not in the timeline yet. Nothing is drafted, packed, applied for or sent.',
    plan: (root, r) => ({ says: 'Check ' + nameOf(r), title: 'Checking ' + nameOf(r), prompt: checkRoleBrief(root, r) }),
  },
  onboard_needs_answer: {
    label: 'Answer what Hax needs', kind: 'instant', needs: ['id', 'value'],
    does: 'Answers today\'s "Hax still needs" card: the person\'s words become a view object in the model, so the record grows without a chat (Plan 016 S6).',
    plan: (root, r, a) => ({ says: 'Answer ' + (a.id ?? ''), id: a.id ?? null }),
    run: (root, _r, a, w) => {
      const out = answerNeed(root, { id: a.id, value: a.value, by: w.by, model: w.model, now: w.now, dryRun: w.dryRun })
      return { said: 'Answered', id: out.id, path: out.path, waiting: out.waiting, file: 'campaign/onboarding/needs.json' }
    },
  },
  onboard_pack: {
    label: 'Get it ready', kind: 'task', needs: ['app_id'], result: 'SEND.md',
    does: 'Hax gets one role ready to send: the tailored CV, the answers and SEND.md, packed and linted (Plan 016, the deck\'s swipe right). Nothing is applied for or sent.',
    plan: (root, r) => ({ says: 'Get ' + nameOf(r) + ' ready', title: 'Getting it ready: ' + nameOf(r), prompt: onboardPackBrief(root, r) }),
  },
  never_kind: {
    label: 'Never this kind', kind: 'instant', needs: ['app_id'], undo: 'bring_back',
    does: 'Bins a role the person never wants and records the kind as one Hax must not apply for (Plan 016, the deck\'s swipe down).',
    plan: (root, r, a) => ({ says: 'Never show ' + nameOf(r) + ' again', app_id: r?.app_id ?? a.app_id }),
    run: (root, r, a, w) => {
      const held = setHold(root, { ids: [r.app_id], reason: a.reason || 'Never this kind (the owner, from setup)', by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      if (!held.held.length) throw new Error('hj op: ' + r.app_id + ' is ' + (held.skipped[0]?.why ?? 'not in the bin'))
      const never = recordNeverKind(root, { title: r.role ?? r.company ?? r.app_id, appId: r.app_id, by: w.by, model: w.model, now: w.now, dryRun: w.dryRun })
      return { said: 'Never this kind: ' + nameOf(r), held: held.held, never: never.never, paths: [never.file, 'campaign/timeline.jsonl'] }
    },
  },
  onboard_finish: {
    label: 'Finish setup', kind: 'instant', needs: [],
    does: 'Ends setup once its conditions hold (the model builds, the gates are set, a line of work is kept, three roles are scored) and moves onboarding.json to done, so the window opens on Today (Plan 016).',
    plan: () => ({ says: 'Finish setup' }),
    run: (root, _r, a, w) => {
      const out = finishOnboarding(root, { dryRun: w.dryRun, now: w.now })
      return { said: 'Setup is finished', state: out.state, model_revision: out.model_revision, profiles: out.profiles, scored: out.scored, file: 'onboarding.json' }
    },
  },
  walk_application: {
    label: 'Walk me through it', kind: 'task', needs: ['app_id'], result: 'SEND.md',
    does: 'Hax prepares one role (assess, draft, pack) and then walks the person through its application in the browser: filling what the record knows, asking them for what it does not, reading every field back, and stopping before Submit. Nothing is sent.',
    plan: (root, r) => ({ says: 'Walk me through ' + nameOf(r), title: 'Walking through ' + nameOf(r), prompt: walkApplicationBrief(root, r) }),
  },
  mark_sent: {
    label: 'I sent it', kind: 'instant', needs: ['app_id'], undo: null,
    does: 'Records that the person submitted this application themselves: an application/submitted line with the day, the source and the person as caller. It does not send anything.',
    plan: (root, r) => ({ says: 'Mark ' + nameOf(r) + ' as sent' }),
    run: (root, r, _a, w) => {
      const p = paths(root)
      const events = effective(readTimeline(p.timeline).events)
      if (events.some((e) => e.app_id === r.app_id && e.event === 'application/submitted')) throw new Error('hj op: ' + r.app_id + ' is already marked sent')
      const staged = events.filter((e) => e.app_id === r.app_id && e.event === 'application/staged').at(-1)
      if (!staged?.pack_sha) throw new Error('hj op: ' + r.app_id + ' has no staged pack; run the pack before marking it sent')
      const source = (() => { try { return new URL(r.url ?? '').hostname.replace(/^www\./, '') || 'the app' } catch { return 'the app' } })()
      const date = w.date ?? w.now.toISOString().slice(0, 10)
      let revision = 0
      try { revision = loadModel(root)?.revision ?? 0 } catch { revision = 0 }
      const line = {
        ts: w.now.toISOString(), event: 'application/submitted', app_id: r.app_id, campaign_id: p.campaign?.id ?? null,
        model_revision: revision, by: w.by, model: w.model, submitted_at: date, treatment: r.treatment ?? 'T1',
        source, first_seen_at: r.first_seen_at ?? date, owner_words: 'Sent by the person from their application walkthrough.',
        pack_sha: staged.pack_sha,
      }
      if (!w.dryRun) append(p.timeline, line, { campaignId: p.campaign?.id ?? undefined, verifyPack: (x) => verifyPack(root, x) })
      return { said: 'Marked ' + nameOf(r) + ' as sent', app_id: r.app_id, submitted_at: date, file: 'campaign/timeline.jsonl', ...wayResult(root, r.app_id, w) }
    },
  },
  prepare_interview: {
    label: 'Prepare me', kind: 'task', needs: ['app_id'], result: 'interview.md',
    does: 'Hax prepares the person for an interview or intro call: reads the role\'s papers and the model, and writes interview.md in the role\'s folder.',
    plan: (root, r) => ({
      says: `Prepare you for ${r.company ?? r.app_id}`,
      title: `Prep: ${nameOf(r)}`,
      prompt: interviewBrief(root, r, paths(root).person?.full_name),
    }),
  },
  mail_connect: {
    label: 'Connect your email', kind: 'instant', needs: [],
    does: 'Opens Google sign-in in the person\'s browser (desktop app OAuth, loopback + PKCE) and stores one Gmail token record in the person\'s secrets folder. The token never reaches Hax or the app; only hj reads it. Re-consents with the cumulative scope set the Gmail connector permissions need.',
    plan: () => ({ says: 'Connect your email' }),
    run: async (root, _r, a, w) => {
      if (w.dryRun) return { said: 'Would connect your email', dry_run: true }
      const { connectMailAccount, scopesFor } = await import('./mail/auth.mjs')
      // No incremental authorization for installed apps: ask for the cumulative set of the tools that are not Never.
      const out = await connectMailAccount(root, { label: a.label ?? 'apply', scopes: scopesFor(switchesFromPermissions(root)) })
      return { said: `Connected ${out.label}`, label: out.label, scopes: out.scopes, connected: true, file: 'campaign/mail/accounts.json' }
    },
  },
  mail_disconnect: {
    label: 'Disconnect your email', kind: 'instant', needs: [],
    does: 'Revokes the Gmail sign-in with Google, deletes its token record from the person\'s secrets folder and removes the Gmail account entry. Nothing in the mailbox is changed.',
    plan: () => ({ says: 'Disconnect your email' }),
    run: async (root, _r, a, w) => {
      if (w.dryRun) return { said: 'Would disconnect your email', dry_run: true }
      const { disconnectMailAccount } = await import('./mail/auth.mjs')
      const out = await disconnectMailAccount(root, { label: a.label ?? 'apply' })
      return { said: `Disconnected ${out.label}`, label: out.label, revoked: out.revoked, removed: out.removed, file: 'campaign/mail/accounts.json' }
    },
  },
  // Plan 011.5, 16 December 2026: the Gmail connector's per-tool permissions, as on Claude's connector page.
  mail_tool_permission_set: {
    label: 'Change a Gmail tool permission', kind: 'instant', needs: ['tool', 'value'],
    does: 'Sets one Gmail connector tool, or every tool in one group, to always, ask or never in campaign/mail/tool-permissions.json. Read-only and sorting tools start at Always allow; tools that change Gmail start at Needs approval.',
    plan: (root, _r, a) => {
      if (a.group !== undefined) {
        if (!MAIL_TOOL_GROUP_IDS.includes(a.group)) throw new Error(`mail_tool_permission_set: "${String(a.group)}" is not a Gmail connector group`)
        if (a.tool !== undefined) throw new Error('mail_tool_permission_set: name a tool or a group, not both')
      } else if (!MAIL_TOOL_IDS.includes(a.tool)) throw new Error(`mail_tool_permission_set: "${a.tool ?? ''}" is not a Gmail connector tool`)
      if (!TOOL_PERMISSION_VALUES.includes(a.value)) throw new Error('mail_tool_permission_set: value must be always, ask or never')
      const out = setMailToolPermission(root, { tool: a.tool ?? null, group: a.group ?? null, value: a.value, dryRun: true })
      return { says: out.said, ...(out.tool ? { tool: out.tool } : {}), ...(out.group ? { group: out.group, tools: out.tools } : {}), label: out.label, value: a.value }
    },
    run: (root, _r, a, w) => setMailToolPermission(root, { tool: a.tool ?? null, group: a.group ?? null, value: a.value, now: w.now, dryRun: w.dryRun }),
  },
  // Plan 032 S2: For you's five instant operations. Each is one line in campaign/foryou.jsonl, so what the person
  // put away, saw or dismissed is data that the read, the app and Hax share.
  put_away: {
    label: 'Put it away', kind: 'instant', needs: ['id'], undo: 'bring_back_item',
    does: 'Puts one For you item away for now: an item/put_away line in campaign/foryou.jsonl. The work still waits; bring_back_item brings it back.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Put ${id} away`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/put_away', id, by: w.by, now: w.now, dryRun: w.dryRun, extra: withMatter(root, id, w.now) })
      return { said: `Put ${id} away`, id, file: FORYOU_FILE }
    },
  },
  bring_back_item: {
    label: 'Bring it back', kind: 'instant', needs: ['id'], undo: 'put_away',
    does: 'Brings a For you item put away back into the list: an item/brought_back line in campaign/foryou.jsonl.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Bring ${id} back`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/brought_back', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Brought ${id} back`, id, file: FORYOU_FILE }
    },
  },
  dismiss_update: {
    label: 'Dismiss update', kind: 'instant', needs: ['id'], undo: null,
    does: 'Dismisses one For you update: an update/dismissed line in campaign/foryou.jsonl. The update stays in the record.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Dismiss update ${id}`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'update/dismissed', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Dismissed update ${id}`, id, file: FORYOU_FILE }
    },
  },
  clear_updates: {
    label: 'Clear updates', kind: 'instant', needs: [], undo: null,
    does: 'Clears every For you update up to now: an updates/cleared line in campaign/foryou.jsonl. The updates stay in the record.',
    plan: () => ({ says: 'Clear updates' }),
    run: (root, _r, _a, w) => {
      appendForyouEvent(root, { event: 'updates/cleared', id: null, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: 'Cleared the updates', id: null, file: FORYOU_FILE }
    },
  },
  seen_foryou: {
    label: 'Mark as seen', kind: 'instant', needs: ['ids'], undo: null,
    does: 'Ends "new" on For you items: one item/seen line for each id in campaign/foryou.jsonl.',
    plan: (root, r, a) => { const ids = foryouIds(a.ids); return { says: `Mark ${ids.length} For you item${ids.length === 1 ? '' : 's'} seen`, ids } },
    run: (root, _r, a, w) => {
      const ids = foryouIds(a.ids)
      appendForyouEvents(root, { events: ids.map((id) => ({ event: 'item/seen', id })), by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Marked ${ids.length} For you item${ids.length === 1 ? '' : 's'} seen`, ids, file: FORYOU_FILE }
    },
  },
  // Plan 033 S2: the v3 For you operations, each with its own reverse so the app can offer Undo. They write the
  // same campaign/foryou.jsonl lines as the 032 operations, under the names the v3 plan uses.
  need_put_away: {
    label: 'Put it away', kind: 'instant', needs: ['id'], undo: 'need_bring_back',
    does: 'Puts one For you need away for now: an item/put_away line in campaign/foryou.jsonl. The work still waits; need_bring_back brings it back.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Put ${id} away`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/put_away', id, by: w.by, now: w.now, dryRun: w.dryRun, extra: withMatter(root, id, w.now) })
      return { said: `Put ${id} away`, id, file: FORYOU_FILE }
    },
  },
  offer_answer: {
    label: 'Answer an offer', kind: 'instant', needs: ['app_id', 'answer'],
    does: 'Records what the person said to a job offer: accepted (they took the job) or declined (they turned it down). The job closes with that as its ending and stops asking. Only the person answers an offer: from Hax it needs their own words in reason. Nothing is sent to the employer.',
    plan: (_root, _r, a) => {
      const appId = String(a.app_id ?? '').trim(); const answer = String(a.answer ?? '').trim()
      if (!appId) throw new Error('offer_answer: app_id is required')
      if (!['accepted', 'declined'].includes(answer)) throw new Error('offer_answer: answer must be accepted or declined')
      return { says: `${answer === 'accepted' ? 'Accept' : 'Decline'} the offer for ${appId}`, app_id: appId, answer }
    },
    run: (root, _r, a, w) => {
      const words = String(a.reason ?? '').trim()
      if (w.by !== 'owner' && !words) throw new Error('offer_answer: only the owner can answer an offer: put their own words in reason')
      const out = recordOfferAnswer(root, { app_id: a.app_id, answer: a.answer, by: 'owner', now: w.now })
      // The job ends with what the person said, never as the employer's no.
      let timeline = null
      try {
        const p = paths(root)
        const now = w.now instanceof Date ? w.now : new Date(w.now ?? Date.now())
        const line = {
          ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'outcome/recorded', app_id: out.app_id,
          campaign_id: p.campaign.id, model_revision: modelRevision(root), by: w.by === 'owner' ? 'owner' : 'agent', model: w.by === 'owner' ? 'owner' : w.model,
          outcome: out.answer,
          reason: words || (out.answer === 'accepted' ? 'Offer accepted by the owner.' : 'Offer declined by the owner.'),
        }
        const written = append(p.timeline, line, { dryRun: w.dryRun, campaignId: p.campaign.id })
        timeline = { recorded: true, line: written }
      } catch (error) { timeline = { recorded: false, error: String(error?.message ?? error).slice(0, 200) } }
      return { said: out.answer === 'accepted' ? `Accepted the offer for ${out.app_id}` : `Declined the offer for ${out.app_id}`, ...out, ...(timeline ? { timeline } : {}) }
    },
  },
  need_snooze: {
    label: 'Snooze this need', kind: 'instant', needs: ['id'], undo: 'need_unsnooze',
    does: 'Snoozes one For you need for a number of hours: an item/snoozed line in campaign/foryou.jsonl. It hides until the time passes; need_unsnooze brings it back sooner.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); const hours = Number(a.hours ?? 24); if (!Number.isInteger(hours) || hours < 1 || hours > 336) throw new Error('need_snooze: hours must be a whole number from 1 to 336'); return { says: `Snooze ${id} for ${hours} hour${hours === 1 ? '' : 's'}`, id, hours } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      const hours = Number(a.hours ?? 24)
      if (!Number.isInteger(hours) || hours < 1 || hours > 336) throw new Error('need_snooze: hours must be a whole number from 1 to 336')
      const until = new Date(new Date(w.now).getTime() + hours * 3600_000).toISOString()
      appendForyouEvent(root, { event: 'item/snoozed', id, by: w.by, now: w.now, dryRun: w.dryRun, extra: { until, ...withMatter(root, id, w.now) } })
      return { said: `Snoozed ${id} until ${until}`, id, until, file: FORYOU_FILE }
    },
  },
  need_unsnooze: {
    label: 'Bring a snoozed need back', kind: 'instant', needs: ['id'],
    does: 'Ends a snooze early: an item/unsnoozed line in campaign/foryou.jsonl. The need shows again at once.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Bring ${id} back from snooze`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/unsnoozed', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Brought ${id} back from snooze`, id, file: FORYOU_FILE }
    },
  },
  need_bring_back: {
    label: 'Bring it back', kind: 'instant', needs: ['id'], undo: 'need_put_away',
    does: 'Brings a For you need put away back into the list: an item/brought_back line in campaign/foryou.jsonl.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Bring ${id} back`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/brought_back', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Brought ${id} back`, id, file: FORYOU_FILE }
    },
  },
  update_read: {
    label: 'Read update', kind: 'instant', needs: ['id'], undo: 'update_unread',
    does: 'Marks one For you update read: an item/seen line in campaign/foryou.jsonl. update_unread undoes it.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Mark update ${id} read`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/seen', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Marked update ${id} read`, id, file: FORYOU_FILE }
    },
  },
  update_unread: {
    label: 'Mark update unread', kind: 'instant', needs: ['id'], undo: 'update_read',
    does: 'Marks one For you update unread again: an item/unseen line in campaign/foryou.jsonl, the undo of update_read.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Mark update ${id} unread`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/unseen', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Marked update ${id} unread`, id, file: FORYOU_FILE }
    },
  },
  update_dismiss: {
    label: 'Dismiss update', kind: 'instant', needs: ['id'], undo: 'update_restore',
    does: 'Dismisses one For you update: an update/dismissed line in campaign/foryou.jsonl. The update stays in the record; update_restore brings it back.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Dismiss update ${id}`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'update/dismissed', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Dismissed update ${id}`, id, file: FORYOU_FILE }
    },
  },
  update_restore: {
    label: 'Bring update back', kind: 'instant', needs: ['id'], undo: 'update_dismiss',
    does: 'Brings a dismissed For you update back into the list: an update/restored line in campaign/foryou.jsonl.',
    plan: (root, r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Bring update ${id} back`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'update/restored', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Brought update ${id} back`, id, file: FORYOU_FILE }
    },
  },
  updates_clear: {
    label: 'Clear updates', kind: 'instant', needs: [], undo: 'updates_restore',
    does: 'Clears every For you update up to now: an updates/cleared line in campaign/foryou.jsonl. The updates stay in the record; updates_restore undoes the last clear.',
    plan: () => ({ says: 'Clear updates' }),
    run: (root, _r, _a, w) => {
      appendForyouEvent(root, { event: 'updates/cleared', id: null, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: 'Cleared the updates', id: null, file: FORYOU_FILE }
    },
  },
  updates_restore: {
    label: 'Restore updates', kind: 'instant', needs: [], undo: 'updates_clear',
    does: 'Undoes the last Clear updates: an updates/uncleared line in campaign/foryou.jsonl, so the updates cleared then show again.',
    plan: () => ({ says: 'Restore updates' }),
    run: (root, _r, _a, w) => {
      appendForyouEvent(root, { event: 'updates/uncleared', id: null, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: 'Restored the updates', id: null, file: FORYOU_FILE }
    },
  },
  // Plan 033 S4: the app's job operations. job_aside and job_restore are the v3 names for putting a role aside and
  // bringing it back; job_get_ready starts Hax's pack; job_sent marks it sent and job_unsent voids that line; check_dispute
  // is the person's "That's not right" on a failed check. All writes go through the checked timeline and hold tools.
  job_aside: {
    label: 'Not for me', kind: 'instant', needs: ['app_id'], undo: 'job_restore',
    does: 'Puts a role aside at the person\'s word: a hold/set line, so it leaves the brief, next and Today. job_restore brings it back.',
    plan: (root, r, a) => ({ says: `Put ${nameOf(r)} aside`, reason: a.reason || 'Not this one (the owner, from the app)' }),
    run: (root, r, a, w) => {
      assertAgentBin(root, r.app_id, a, { by: w.by })
      const reason = a.reason || 'Not this one (the owner, from the app)'
      if (r.synthetic) {
        const p = paths(root)
        const now = w.now ?? new Date()
        const line = {
          ts: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), event: 'hold/set', app_id: r.app_id,
          campaign_id: p.campaign.id, model_revision: modelRevision(root), by: w.by, model: w.model, reason,
          ...(r.company ? { company: r.company } : {}), ...(r.role ? { role: r.role } : {}),
          ...(r.url ? { url: r.url } : {}), ...(r.first_seen_at ? { first_seen_at: r.first_seen_at } : {}),
        }
        const written = append(p.timeline, line, { dryRun: w.dryRun, campaignId: p.campaign.id })
        return { said: `Put ${nameOf(r)} aside`, held: [r.app_id], ...(w.dryRun ? { lines: [written] } : {}) }
      }
      const out = setHold(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      if (!out.held.length) throw new Error(`hj op: ${r.app_id} is ${out.skipped[0]?.why ?? 'not in the bin'}`)
      return { said: `Put ${nameOf(r)} aside`, held: out.held, lines: out.lines }
    },
  },
  job_restore: {
    label: 'Bring it back', kind: 'instant', needs: ['app_id'], undo: 'job_aside',
    does: 'Brings a role back into view: a held role is lifted (hold/lifted), and a role kept for later ends its save (role/unsaved).',
    plan: (root, r) => ({ says: `Bring ${nameOf(r)} back` }),
    run: (root, r, a, w) => {
      const reason = a.reason || 'Brought back (the owner, from the app)'
      if (r.state === 'saved') {
        const saved = unsaveRoles(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
        return { said: `Brought ${nameOf(r)} back`, lifted: saved.unsaved, unsaved: saved.unsaved }
      }
      const out = liftHold(root, { ids: [r.app_id], reason, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Brought ${nameOf(r)} back`, lifted: out.lifted }
    },
  },
  // Owner, 25 December 2026: dropping what Hax prepared, without dropping the job.
  prep_discard: {
    label: 'Discard', kind: 'instant', needs: ['app_id'], undo: 'prep_restore',
    does: 'Discards what Hax prepared for a job and keeps the job: paper "cover.md" for the cover letter, "outreach.md" for the note to a person, or no paper for all of it. Use it when the person says to scrap, cancel or drop a letter or an application that has not been sent; put their words in reason. The papers are kept and prep_restore brings them back. Refused once sent, and while Hax is still working on the job (stop that first). A letter only shown in the chat was never saved, so there is nothing to discard: just leave it.',
    plan: (root, r, a) => ({ says: `Discard ${calledPaper(a.paper) ?? a.paper} for ${nameOf(r)}` }),
    run: (root, r, a, w) => {
      if (w.by === 'agent' && !String(a.reason ?? '').trim()) throw new Error('prep_discard: put the person\'s own words in reason; papers are discarded only when they ask')
      const out = discardPrep(root, r.app_id, { paper: a.paper ?? null, reason: a.reason ?? null, by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      const left = !out.paper ? '' : out.ready ? ' The rest is still ready to send.' : ' The rest needs getting ready again.'
      return { said: `Discarded ${calledPaper(out.paper)} for ${nameOf(r)}.${left}`, paper: out.paper, ready: out.ready, files: out.files }
    },
  },
  prep_restore: {
    label: 'Bring the papers back', kind: 'instant', needs: ['app_id'], undo: 'prep_discard',
    does: 'Brings back what was last discarded for a job with prep_discard, word for word.',
    plan: (root, r) => ({ says: `Bring back what was discarded for ${nameOf(r)}` }),
    run: (root, r, _a, w) => {
      const out = restorePrep(root, r.app_id, { by: w.by, model: w.model, dryRun: w.dryRun, now: w.now })
      return { said: `Brought back ${calledPaper(out.paper)} for ${nameOf(r)}.${out.again ? ' Something in the record changed since, so get it ready again before it can be sent.' : ''}`, paper: out.paper, ready: out.ready, files: out.files }
    },
  },
  lead_ready: {
    label: 'Get the lead ready', kind: 'task', needs: ['app_id'], result: 'hiring-case.md',
    does: 'Hax gets a recruiter lead ready for the owner: verify and research the company and role, read the applicant model, build the hiring case, ask the owner only what only the owner can answer, draft the reply, run a fresh evidence auditor and blind recruiter critic, and report. Nothing is sent or binned.',
    plan: (root, r) => {
      if (!r.lead) throw new Error('lead_ready: ' + r.app_id + ' has no lead block; record it with hj lead add first')
      return {
        says: `Get ${nameOf(r)} ready as a lead`,
        title: `Hax: getting the lead ${nameOf(r)} ready`,
        prompt: leadReadyBrief(root, r.app_id),
        app_id: r.app_id,
      }
    },
  },
  job_get_ready: {
    label: 'Get it ready', kind: 'task', needs: ['app_id'], result: 'SEND.md',
    does: 'The role\'s track agent (or Hax when no active track fits) gets it ready: checks it if needed, follows the track strategy, drafts and packs the tailored CV, answers and SEND.md, and sets up the job search path. Nothing is submitted or sent in this phase.',
    plan: (root, r) => {
      const deps = jobDependencies(root, r.app_id)
      if (!deps.ok) throw new Error(`job_get_ready: ${r.app_id} waits on ${deps.unmet.map((u) => `${u.id} (${u.state ?? 'missing'})`).join(', ')}; finish those first`)
      // Plan 039: a lead or a role with a hiring case cannot be called ready while the case is incomplete, stale or
      // missing an auditor pass and a blind critic advance. Roles without a case keep the legacy prepare path.
      if (r.lead || existsSync(join(folder(root, r.app_id), 'hiring-case.json'))) {
        const readiness = caseReady(root, r.app_id)
        if (!readiness.ready) throw new Error(`job_get_ready: ${r.app_id} is not ready: ${readiness.reasons.slice(0, 3).join('; ')}`)
      }
      const hint = routeHintOf(r)
      let route = null
      try { route = peekRoute(root, r.app_id, hint) } catch { route = null }
      const track = route?.track ?? null
      const dropped = discardedLine(root, r.app_id)
      const prompt = (track ? trackJobBrief(root, r.app_id, { phase: 'prepare', route }) : onboardPackBrief(root, r)) + (dropped ? `\n\n${dropped}` : '')
      return {
        says: `Get ${nameOf(r)} ready`, title: track ? `${track.name} agent: getting ${nameOf(r)} ready` : `Getting it ready: ${nameOf(r)}`, prompt, route_hint: hint,
        ...(track ? { track } : {}), ...(route?.strategy ? { strategy: { id: route.strategy.id, version: route.strategy.version, title: route.strategy.title } } : {}),
      }
    },
  },
  job_apply: {
    label: 'Apply for me', kind: 'task', needs: ['app_id'], result: 'application/submitted',
    does: 'The role\'s track agent applies through the owner\'s Chrome with the HaxJobs browser extension: the owner clicking Apply for me on this exact job names this one role for sending. The agent fills the form, reads it back, asks the owner if a fact or binding declaration is missing, submits, records the submission, reads the acknowledgement mail and updates the job path. It never submits another role.',
    plan: (root, r) => {
      const deps = jobDependencies(root, r.app_id)
      if (!deps.ok) throw new Error(`job_apply: ${r.app_id} waits on ${deps.unmet.map((u) => `${u.id} (${u.state ?? 'missing'})`).join(', ')}; finish those first`)
      const frozen = submitFrozen(root)
      if (frozen) throw new Error(`job_apply: ${frozen.error}`)
      if (r.lead || existsSync(join(folder(root, r.app_id), 'hiring-case.json'))) {
        const readiness = caseReady(root, r.app_id)
        if (!readiness.ready) throw new Error(`job_apply: ${r.app_id} is not ready: ${readiness.reasons.slice(0, 3).join('; ')}`)
      }
      const events = effective(readTimeline(paths(root).timeline).events)
      if (events.some((e) => e.app_id === r.app_id && e.event === 'application/submitted')) throw new Error('job_apply: ' + r.app_id + ' is already marked sent')
      const staged = events.filter((e) => e.app_id === r.app_id && e.event === 'application/staged').at(-1)
      if (!staged?.pack_sha) throw new Error('job_apply: ' + r.app_id + ' has no staged pack; get it ready first')
      const hint = routeHintOf(r)
      let route = null
      try { route = peekRoute(root, r.app_id, hint) } catch { route = null }
      const track = route?.track ?? null
      const prompt = track ? trackJobBrief(root, r.app_id, { phase: 'apply', route }) : applyWithoutTrackBrief(root, r)
      return {
        says: `Apply for ${nameOf(r)}`, title: track ? `${track.name} agent: applying for ${nameOf(r)}` : `Applying for ${nameOf(r)}`, prompt, route_hint: hint,
        ...(track ? { track } : {}), ...(route?.strategy ? { strategy: { id: route.strategy.id, version: route.strategy.version, title: route.strategy.title } } : {}),
      }
    },
  },
  job_sent: {
    label: 'I sent it', kind: 'instant', needs: ['app_id'], undo: 'job_unsent',
    does: 'Records that the person submitted this application themselves: an application/submitted line with the day and source. It does not send anything. job_unsent voids the line again.',
    plan: (root, r) => ({ says: 'Mark ' + nameOf(r) + ' as sent' }),
    run: (root, r, _a, w) => {
      const p = paths(root)
      const events = effective(readTimeline(p.timeline).events)
      if (events.some((e) => e.app_id === r.app_id && e.event === 'application/submitted')) throw new Error('hj op: ' + r.app_id + ' is already marked sent')
      const staged = events.filter((e) => e.app_id === r.app_id && e.event === 'application/staged').at(-1)
      if (!staged?.pack_sha) throw new Error('hj op: ' + r.app_id + ' has no staged pack; run the pack before marking it sent')
      const source = (() => { try { return new URL(r.url ?? '').hostname.replace(/^www\./, '') || 'the app' } catch { return 'the app' } })()
      const date = w.date ?? w.now.toISOString().slice(0, 10)
      let revision = 0
      try { revision = loadModel(root)?.revision ?? 0 } catch { revision = 0 }
      const line = {
        ts: w.now.toISOString(), event: 'application/submitted', app_id: r.app_id, campaign_id: p.campaign?.id ?? null,
        model_revision: revision, by: w.by, model: w.model, submitted_at: date, treatment: r.treatment ?? 'T1',
        source, first_seen_at: r.first_seen_at ?? date, owner_words: 'Sent by the person from their application walkthrough.',
        pack_sha: staged.pack_sha,
      }
      if (!w.dryRun) append(p.timeline, line, { campaignId: p.campaign?.id ?? undefined, verifyPack: (x) => verifyPack(root, x) })
      return { said: 'Marked ' + nameOf(r) + ' as sent', app_id: r.app_id, submitted_at: date, file: 'campaign/timeline.jsonl', ...wayResult(root, r.app_id, w) }
    },
  },
  job_unsent: {
    label: 'Undo sent', kind: 'instant', needs: ['app_id'], undo: 'job_sent',
    does: 'Voids the latest application/submitted line for a role with a timeline/corrected line, so the role goes back to Getting ready. The record stays in the file.',
    plan: (root, r) => ({ says: 'Undo sent on ' + nameOf(r) }),
    run: (root, r, _a, w) => {
      const p = paths(root)
      const events = effective(readTimeline(p.timeline).events)
      const sent = events.filter((e) => e.app_id === r.app_id && e.event === 'application/submitted').at(-1)
      if (!sent) throw new Error('hj op: ' + r.app_id + ' is not marked sent')
      const now = w.now ?? new Date()
      const line = {
        ts: now.toISOString(), event: 'timeline/corrected', app_id: r.app_id,
        campaign_id: p.campaign?.id ?? null, model_revision: modelRevision(root), by: w.by, model: w.model,
        corrects_ts: sent.ts, corrects_event: 'application/submitted', void: true,
        reason: 'Sent by mistake: undone from A job by the owner.',
      }
      if (!w.dryRun) append(p.timeline, line, { campaignId: p.campaign?.id ?? undefined })
      return { said: 'Undid sent on ' + nameOf(r), app_id: r.app_id, file: 'campaign/timeline.jsonl' }
    },
  },
  way_start: {
    label: 'Start the way in', kind: 'task', needs: ['app_id'], result: 'way-in.md',
    does: 'Starts the track agent for this job\'s track on the way in: finds two or three people behind the job, researches what they posted or built, and records them with hj contact add and hj contact research.',
    plan: (root, r) => {
      legacyWayGuard(root, r.app_id, 'way_start')
      const way = showWayIn(root, r.app_id)
      if (!way) throw new Error(`way_start: ${r.app_id} has no way in (not a sent career job, or in the bin)`)
      return { says: `Start the way in for ${nameOf(r)}`, title: `Way in: ${nameOf(r)}`, prompt: wayInBrief(way), way }
    },
  },
  way_change: {
    label: 'Change the way in', kind: 'task', needs: ['app_id'], result: 'way-in.md',
    does: 'Hax, as lead, reconsiders the way in for this company: who goes first, the channel, the opener and its reason, and the next step and due day, then records the change with way_plan. Nothing is sent.',
    plan: (root, r) => {
      legacyWayGuard(root, r.app_id, 'way_change')
      const way = showWayIn(root, r.app_id)
      if (!way) throw new Error(`way_change: ${r.app_id} has no way in (not a sent career job, or in the bin)`)
      return {
        says: `Change the way in for ${nameOf(r)}`,
        title: `Way in: ${nameOf(r)}`,
        prompt: [
          `Reconsider the way in for ${nameOf(r)} (${r.app_id}), as Hax the lead.`,
          `Read it first: hj way show ${r.app_id} --json. Read the people and what they posted or built.`,
          'Think about who should go first (hiring manager, recruiter or someone on the team), the channel (connection_request, message, email or event), the opener written for this person, its reason, and the next step with its due day.',
          'Keep the person rules: short, concrete, no generic opener, no how-found line, no invented facts, no claims without the applicant model. Do not send or message anything.',
          `Record the change with way_plan for ${r.app_id} (first, channel, opener, why, action, due, by agent, model deepseek-flash). The lint refuses a generic opener or one that says how you found them.`,
          'Say in one line what changed and why. End with log_entry when a hand edit was made; way_plan records itself.',
        ].join('\n'),
      }
    },
  },
  way_talked: {
    label: 'I talked to them', kind: 'instant', needs: ['app_id'],
    does: 'Records that the person talked to someone behind this job (a call, a room, a reply): the contact moves to Talking, logged by the owner, and moves the way in and For you with it.',
    plan: (root, r, a) => ({ says: `Log that you talked to someone at ${nameOf(r)}` }),
    run: (root, r, a, w) => wayHeard(root, r, a, w, 'talked'),
  },
  way_replied: {
    label: 'They replied', kind: 'instant', needs: ['app_id'],
    does: 'Records that someone behind this job replied: the contact moves to Talking, logged by the owner, and moves the way in and For you with it.',
    plan: (root, r, a) => ({ says: `Log that someone at ${nameOf(r)} replied` }),
    run: (root, r, a, w) => wayHeard(root, r, a, w, 'replied'),
  },
  way_first: {
    label: 'Change who goes first', kind: 'instant', needs: ['app_id'],
    does: 'Changes who goes first on the way in for this job. The channel adapts to whether the new person is a connection, and the opener is cleared if it named the old first person, so a new one is written for the new person.',
    plan: (root, r, a) => {
      if (!a.contact_id) throw new Error('way_first: contact_id is needed')
      return { says: `Change who goes first for ${nameOf(r)}` }
    },
    run: (root, r, a, w) => {
      if (!a.contact_id) throw new Error('way_first: contact_id is needed')
      const out = changeWayFirst(root, r.app_id, a.contact_id, { by: w.by, now: w.now, dryRun: w.dryRun })
      return { ...out, app_id: r.app_id, ...(w.dryRun ? { way: null } : {}) }
    },
  },
  way_bin: {
    label: 'Bin', kind: 'instant', needs: ['app_id'], undo: 'way_restore',
    does: 'Bins one person (with contact_id) or the whole job people work for this job, with a reason; a binned person or job leaves the people work, For you needs and follow-ups until way_restore. The words are bin and bring back, never hold.',
    plan: (root, r, a) => ({ says: a.contact_id ? `Bin this person for ${nameOf(r)}` : `Bin the people for ${nameOf(r)}` }),
    run: (root, r, a, w) => wayBin(root, r, a, w, true),
  },
  way_restore: {
    label: 'Bring it back', kind: 'instant', needs: ['app_id'], undo: 'way_bin',
    does: 'Brings back a binned person (with contact_id) or the whole job people work: the bin is lifted and the way in opens again.',
    plan: (root, r, a) => ({ says: a.contact_id ? `Bring this person back for ${nameOf(r)}` : `Bring back the people for ${nameOf(r)}` }),
    run: (root, r, a, w) => wayBin(root, r, a, w, false),
  },
  way_ask: {
    label: 'Ask Hax about it', kind: 'task', needs: ['app_id'], result: 'way-in.md',
    does: 'Starts Hax on a question about the people behind this job: who matters most, how best to reach them and what to do next, from the job people and their research. Nothing is sent.',
    plan: (root, r) => {
      legacyWayGuard(root, r.app_id, 'way_ask')
      const way = showWayIn(root, r.app_id)
      if (!way) throw new Error(`way_ask: ${r.app_id} has no people work yet`)
      return {
        says: `Ask Hax about the people behind ${nameOf(r)}`,
        title: `People: ${nameOf(r)}`,
        prompt: [
          `The person asks about the people behind ${nameOf(r)} (${r.app_id}).`,
          `Read the job people first: hj way show ${r.app_id} --json; read the contacts and what they posted or built.`,
          'Answer in one short message: who matters most for this job, the best way to reach each, what to do next, and what is uncertain. If they want the plan changed, say how or use way_plan or way_change.',
          'Keep to the person rules: no invented facts, no guessed email presented as found. Do not send or message anything.',
        ].join('\n'),
      }
    },
  },
  person_talked: {
    label: 'I talked to them', kind: 'instant', needs: ['contact_id'],
    does: 'Records that the person talked to this contact (a call, a room, a reply): the contact moves to Talking, logged by the owner. A contact tied to a job moves that job\'s people work with them.',
    plan: (root, _r, a) => ({ says: `Log that you talked to ${contactOf(root, a.contact_id).name ?? 'them'}` }),
    run: (root, _r, a, w) => personHeard(root, a, w, 'talked'),
  },
  person_replied: {
    label: 'They replied', kind: 'instant', needs: ['contact_id'],
    does: 'Records that this contact replied: the contact moves to Talking, logged by the owner, with the job\'s people work when they are tied to a job.',
    plan: (root, _r, a) => ({ says: `Log that ${contactOf(root, a.contact_id).name ?? 'they'} replied` }),
    run: (root, _r, a, w) => personHeard(root, a, w, 'replied'),
  },
  person_bin: {
    label: 'Bin', kind: 'instant', needs: ['contact_id'], undo: 'person_restore',
    does: 'Bins one contact: they leave follow-ups, For you needs and any job\'s people work until person_restore brings them back.',
    plan: (root, _r, a) => ({ says: `Bin ${contactOf(root, a.contact_id).name ?? 'this person'}` }),
    run: (root, _r, a, w) => personBin(root, a, w, true),
  },
  person_restore: {
    label: 'Bring back', kind: 'instant', needs: ['contact_id'], undo: 'person_bin',
    does: 'Brings a binned contact back: the bin is lifted and their next step returns.',
    plan: (root, _r, a) => ({ says: `Bring back ${contactOf(root, a.contact_id).name ?? 'this person'}` }),
    run: (root, _r, a, w) => personBin(root, a, w, false),
  },
  person_ask: {
    label: 'Ask Hax about them', kind: 'task', needs: ['contact_id'], result: 'contacts',
    does: 'Starts Hax on a question about one contact: why they matter, the best way to reach them, and what to do next. Nothing is sent.',
    plan: (root, _r, a) => {
      const c = contactOf(root, a.contact_id)
      const name = c.name ?? c.role
      return {
        says: `Ask Hax about ${name}`,
        title: `Person: ${name}`,
        prompt: [
          `The person asks about ${name}${c.role && c.name ? `, ${c.role}` : ''}${c.company ? ` at ${c.company}` : ''} (contact ${c.id}).`,
          `Read them first: hj contact show ${c.id} --json${(c.apps || []).length ? `, and the jobs they are tied to: ${(c.apps || []).map((x) => `hj way show ${x} --json`).join('; ')}` : ''}.`,
          'Answer in one short message: why they matter for the person, the best way to reach them, what to do next, and what is uncertain.',
          'Keep to the person rules: no invented facts, no guessed email presented as found. Do not send or message anything.',
        ].join('\n'),
      }
    },
  },
  check_dispute: {
    label: 'That\'s not right', kind: 'instant', needs: ['app_id', 'check', 'words'], caller: 'person',
    does: 'The person\'s "That\'s not right" on a failed check: a failed or doubtful gate is contested with --gate (gate and legitimacy) and any other failed check with --check (for example score); their words become their own role/scored line and the check stops stopping the role. Only the person can press this.',
    plan: (root, r, a) => {
      if (a.gate) {
        const clean = checkContestNeeds(a.gate, a.words)
        const check = contestCheck(root, r.app_id, { gate: clean.gate })
        return { says: `Record your words on the ${check.label.toLowerCase()} check for ${nameOf(r)}`, gate: clean.gate, label: check.label, words: clean.words }
      }
      const clean = checkDisputeNeeds(a.check, a.words)
      return { says: `Record your words on the ${clean.check} check for ${nameOf(r)}`, check: clean.check, label: clean.check, words: clean.words }
    },
    run: (root, r, a, w) => {
      if (w.by !== 'owner') throw new Error('hj op: check_dispute is the person\'s own press; run it with --by owner')
      if (a.gate) {
        const out = contestGate(root, r.app_id, { gate: a.gate, words: a.words, by: w.by, now: w.now, dryRun: w.dryRun })
        return {
          said: out.said, gate: out.gate, label: out.label, words: out.words, verdict: out.verdict,
          ...(out.contest ? { contest: out.contest } : {}), ...(out.line ? { line: out.line } : {}), ...(out.file ? { file: out.file } : {}),
        }
      }
      const out = disputeCheck(root, r.app_id, { check: a.check, words: a.words, by: w.by, now: w.now, dryRun: w.dryRun })
      return {
        said: out.said, check: out.check, label: out.label, words: out.words, verdict: out.verdict,
        ...(out.contest ? { contest: out.contest } : {}), ...(out.line ? { line: out.line } : {}), ...(out.file ? { file: out.file } : {}),
      }
    },
  },
  // Plan 033 S6: build today's morning from the campaign's own sources (the same write as `hj morning build`), so
  // Today can show the morning without waiting for the 08:00 watch tower step.
  morning_build: {
    label: "Build today's morning", kind: 'instant', needs: [],
    does: "Builds today's morning file from your rules, needs and the watch inbox (campaign/mornings/<day>.json), the same build as hj morning build. Writes through hj; Today reads it on the next load.",
    plan: () => ({ says: "Build today's morning" }),
    run: (root, _r, a, w) => {
      const out = buildMorning(root, { now: w.now, dryRun: w.dryRun })
      return {
        said: out.wrote ? `Built the morning for ${out.id}` : `Dry run: would build the morning for ${out.id}`,
        id: out.id, at: out.at, when: out.when, file: out.file, wrote: out.wrote,
      }
    },
  },
  // Plan 033 check-new-jobs: the For you need's button when "Find and check jobs" is Ask first. It queues every new
  // find waiting for the person's go-ahead (cheap outs first); the app host starts the checks, two at a time.
  checks_start: {
    label: 'Check them', kind: 'instant', needs: [],
    does: 'Starts Hax checking the new jobs the watch found while Find and check jobs asked you first. Jobs clearly out by code are put aside before any model run; the rest run one or two at a time. Nothing is sent or applied for.',
    plan: () => ({ says: 'Check the new jobs from the watch' }),
    run: (root, _r, _a, w) => {
      const out = startPendingChecks(root, { now: w.now, by: w.by, model: w.model, dryRun: w.dryRun })
      return { ...out, limit: checksPerLook(root) }
    },
  },
  // Plan 033 S5: tracks. A proposal waits in campaign/tracks.json; agreeing joins the track to the model through
  // modelAdd and starts its track agent (the app host starts hax-track-<id>); removing stops the agent and keeps the
  // track as removed so it can be brought back; Not now keeps a declined proposal for reopen.
  track_propose: {
    label: 'Propose a track', kind: 'instant', needs: ['id', 'name'],
    does: 'Proposes a career track and changes nothing else until the person agrees: one proposal in campaign/tracks.json. Agreeing adds it to the applicant model.',
    plan: (_root, _r, a) => {
      if (!TRACK_ID.test(String(a.id ?? ''))) throw new Error('track_propose: id is a lower-case track id')
      if (!String(a.name ?? '').trim()) throw new Error('track_propose: a track needs a name')
      return { says: `Propose the ${String(a.name).trim()} track`, id: a.id, name: String(a.name).trim(), aim: a.aim ?? 'Next', branches: Array.isArray(a.branches) ? a.branches : [],
        ...(Array.isArray(a.profiles) ? { profiles: a.profiles } : {}), ...(Array.isArray(a.keywords) ? { keywords: a.keywords } : {}), ...(Array.isArray(a.sector_keywords) ? { sector_keywords: a.sector_keywords } : {}),
        ...(a.how ? { how: a.how } : {}), ...(Array.isArray(a.sources) ? { sources: a.sources } : {}), ...(Array.isArray(a.rules) ? { rules: a.rules } : {}), ...(a.priority !== undefined ? { priority: a.priority } : {}), ...(a.why ? { why: a.why } : {}) }
    },
    run: (root, _r, a, w) => proposeTrack(root, a, { now: w.now, dryRun: w.dryRun }),
  },
  track_agree: {
    label: 'Agree to the track', kind: 'instant', needs: ['id'], caller: 'person', undo: 'track_remove',
    does: 'Adds a proposed track to the applicant model through modelAdd, with its aim and branches, and starts its track agent (hax-track-<id>). The proposal leaves the waiting list.',
    plan: (root, _r, a) => {
      if (!TRACK_ID.test(String(a.id ?? ''))) throw new Error('track_agree: id is a track id')
      const p = readTrackProposals(root).proposals.find((x) => x.id === a.id && x.state === 'proposed')
      if (!p) throw new Error(`track_agree: ${a.id} is not a track waiting for your yes`)
      return { says: `Agree to the ${p.name} track`, id: a.id, name: p.name }
    },
    run: (root, _r, a, w) => {
      const out = agreeTrack(root, a.id, { now: w.now, dryRun: w.dryRun })
      return { ...out, agentPreset: out.agent }
    },
  },
  track_decline: {
    label: 'Not now', kind: 'instant', needs: ['id'], caller: 'person', undo: 'track_reopen',
    does: 'Declines a proposed track for now: nothing joins the model and no agent starts; the proposal stays in campaign/tracks.json as declined so it can be reopened.',
    plan: (root, _r, a) => {
      const p = readTrackProposals(root).proposals.find((x) => x.id === a.id && x.state === 'proposed')
      if (!p) throw new Error(`track_decline: ${a.id} is not a track waiting for your yes`)
      return { says: `Not now for the ${p.name} track`, id: a.id, name: p.name }
    },
    run: (root, _r, a, w) => declineTrack(root, a.id, { now: w.now, dryRun: w.dryRun }),
  },
  track_reopen: {
    label: 'Bring it back', kind: 'instant', needs: ['id'],
    does: 'Brings a removed track back into the model and restarts its agent, or reopens a declined proposal for a yes. Undo is track_remove for a returned track and track_decline for a reopened proposal.',
    plan: (root, _r, a) => {
      if (!TRACK_ID.test(String(a.id ?? ''))) throw new Error('track_reopen: id is a track id')
      const track = readModelTrack(root, a.id)
      if (track && track.values.state === 'removed') return { says: `Bring the ${track.values.name ?? a.id} track back`, id: a.id, name: track.values.name ?? a.id, state: 'track' }
      const p = readTrackProposals(root).proposals.find((x) => x.id === a.id && x.state === 'declined')
      if (p) return { says: `Reopen the ${p.name} track`, id: a.id, name: p.name, state: 'proposal' }
      throw new Error(`track_reopen: ${a.id} is not a declined proposal or a removed track`)
    },
    run: (root, _r, a, w) => {
      const out = reopenTrack(root, a.id, { now: w.now, dryRun: w.dryRun })
      return { ...out, undo: out.kind === 'track' ? 'track_remove' : 'track_decline' }
    },
  },
  track_remove: {
    label: 'Remove the track', kind: 'instant', needs: ['id'], undo: 'track_reopen',
    does: 'Removes an active track: its state becomes removed in the model and its track agent stops. The track stays in the model as Removed and can be brought back.',
    plan: (root, _r, a) => {
      const track = readModelTrack(root, a.id)
      if (!track) throw new Error(`track_remove: track/${a.id} is not in your applicant model`)
      if (track.values.state === 'removed') throw new Error(`track_remove: ${track.values.name ?? a.id} is already removed`)
      return { says: `Remove the ${track.values.name ?? a.id} track`, id: a.id, name: track.values.name ?? a.id }
    },
    run: (root, _r, a, w) => removeTrack(root, a.id, { now: w.now, dryRun: w.dryRun }),
  },
  // Plan 033 S5: the You Permissions rows. Send an application is locked to Only when I name it.
  permission_set: {
    label: 'Change a permission', kind: 'instant', needs: ['id', 'value'],
    does: 'Sets one permission row to always, ask or never in campaign/permissions.json. Send an application is locked to Only when I name it; Sign declarations and Sign in to sites are locked to Always ask; locked rows never move.',
    plan: (_root, _r, a) => {
      const row = PERMISSION_ROWS.find((r) => r.id === a.id)
      if (!row) throw new Error(`permission_set: "${a.id ?? ''}" is not one of the permissions`)
      if (row.locked) throw new Error(row.id === 'submit' ? 'permission_set: "Send an application" is locked to Only when I name it; it never moves' : `permission_set: "${row.label}" is locked to Always ask; it never moves`)
      if (!PERMISSION_VALUES.includes(a.value)) throw new Error('permission_set: value must be always, ask or never')
      return { says: `Set ${row.label} to ${a.value}`, id: a.id, label: row.label, value: a.value }
    },
    run: (root, _r, a, w) => setPermission(root, { id: a.id, value: a.value, now: w.now, dryRun: w.dryRun }),
  },
  // Plan 033 Needs you: a need the person finished stays on the board as a Done line with its Undo; marking all
  // read and its reverse write item/seen and item/unseen for the ids the app sends.
  need_done: {
    label: 'Mark as done', kind: 'instant', needs: ['id'], undo: 'need_undone',
    does: 'Keeps a need the person finished on Needs you as a done line in campaign/foryou.jsonl, so All still shows it as Done after the need has gone. need_undone brings the need back.',
    plan: (root, _r, a) => {
      const id = validateForyouId(a.id, 'id')
      const rawTitle = typeof a.title === 'string' ? a.title.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240) : ''
      const title = rawTitle || id
      doneSourceOf(id, a.source)
      return { says: `Mark ${title} done`, id, title }
    },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      const rawTitle = typeof a.title === 'string' ? a.title.replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240) : ''
      const title = rawTitle || id
      const source = doneSourceOf(id, a.source)
      const go = a.go === undefined || a.go === null ? null : validateForyouGo(a.go)
      appendForyouEvent(root, { event: 'item/done', id, by: w.by, now: w.now, dryRun: w.dryRun, extra: { title, source, ...(go ? { go } : {}), ...withMatter(root, id, w.now) } })
      return { said: `Marked ${title} done`, id, title, source, file: FORYOU_FILE }
    },
  },
  need_undone: {
    label: 'Undo done', kind: 'instant', needs: ['id'], undo: 'need_done',
    does: 'Takes back a done line in campaign/foryou.jsonl (an item/undone line), so the need shows on Needs you again.',
    plan: (root, _r, a) => { const id = validateForyouId(a.id, 'id'); return { says: `Undo done for ${id}`, id } },
    run: (root, _r, a, w) => {
      const id = validateForyouId(a.id, 'id')
      appendForyouEvent(root, { event: 'item/undone', id, by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Undid done for ${id}`, id, file: FORYOU_FILE }
    },
  },
  needs_read_all: {
    label: 'Mark all read', kind: 'instant', needs: ['ids'], undo: 'needs_unread_all',
    does: 'Marks every named item on Needs you read: one item/seen line for each id in campaign/foryou.jsonl. needs_unread_all undoes it.',
    plan: (root, _r, a) => { const ids = foryouIds(a.ids); return { says: `Mark ${ids.length} item${ids.length === 1 ? '' : 's'} read`, ids } },
    run: (root, _r, a, w) => {
      const ids = foryouIds(a.ids)
      appendForyouEvents(root, { events: ids.map((id) => ({ event: 'item/seen', id })), by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Marked ${ids.length} item${ids.length === 1 ? '' : 's'} read`, ids, file: FORYOU_FILE }
    },
  },
  needs_unread_all: {
    label: 'Mark all unread', kind: 'instant', needs: ['ids'], undo: 'needs_read_all',
    does: 'Marks every named item on Needs you unread again: one item/unseen line for each id in campaign/foryou.jsonl, the undo of needs_read_all.',
    plan: (root, _r, a) => { const ids = foryouIds(a.ids); return { says: `Mark ${ids.length} item${ids.length === 1 ? '' : 's'} unread`, ids } },
    run: (root, _r, a, w) => {
      const ids = foryouIds(a.ids)
      appendForyouEvents(root, { events: ids.map((id) => ({ event: 'item/unseen', id })), by: w.by, now: w.now, dryRun: w.dryRun })
      return { said: `Marked ${ids.length} item${ids.length === 1 ? '' : 's'} unread`, ids, file: FORYOU_FILE }
    },
  },
  // Plan 032 S4: the person's "That's not right" on a stopped or doubtful gate. Person only: Hax's op_run refuses it.
  contest_gate: {
    label: 'That\'s not right', kind: 'instant', needs: ['app_id', 'gate', 'words'], caller: 'person',
    does: 'Records the person\'s words on a stopped or doubtful gate and writes their own role/scored line with those words (MAYBE unless an APPLY or MAYBE score exists), so the gate no longer stops the role. The gate record itself is kept and marked contested; only the person can press this.',
    plan: (root, r, a) => {
      const clean = checkContestNeeds(a.gate, a.words)
      const check = contestCheck(root, r.app_id, { gate: clean.gate })
      return { says: `Record your words on the ${check.label.toLowerCase()} gate for ${nameOf(r)}`, gate: clean.gate, label: check.label, words: clean.words }
    },
    run: (root, r, a, w) => {
      if (w.by !== 'owner') throw new Error('hj op: contest_gate is the person\'s own press; run it with --by owner')
      const out = contestGate(root, r.app_id, { gate: a.gate, words: a.words, by: w.by, now: w.now, dryRun: w.dryRun })
      return {
        said: out.said, gate: out.gate, label: out.label, words: out.words, verdict: out.verdict,
        ...(out.contest ? { contest: out.contest } : {}), ...(out.line ? { line: out.line } : {}), ...(out.file ? { file: out.file } : {}),
      }
    },
  },
})

/** A done line's source: the given one or the id prefix, and it must match the id. */
function doneSourceOf(id, given) {
  const prefix = id.includes(':') ? id.slice(0, id.indexOf(':')) : ''
  const source = given === undefined || given === null ? prefix : String(given)
  if (!source || !foryouSourceOf(source)) throw new Error(`hj op: source "${String(source)}" is not in the Needs you source registry`)
  if (!id.startsWith(`${source}:`)) throw new Error(`hj op: id "${id}" must be prefixed by its source "${source}:"`)
  return source
}

/** seen_foryou's list: a nonempty array of at most 200 valid ids. */
function foryouIds(ids) {
  if (!Array.isArray(ids) || !ids.length) throw new Error('hj op: ids must be a nonempty array')
  if (ids.length > 200) throw new Error('hj op: ids can have at most 200 items')
  return ids.map((id, i) => validateForyouId(id, `ids[${i}]`))
}

/** Every operation, for a tool description, a list or the app. */
export function listOps() {
  return Object.entries(OPS).map(([name, o]) => ({ name, label: o.label, kind: o.kind, needs: o.needs, does: o.does, ...(o.undo ? { undo: o.undo } : {}), ...(o.result ? { result: o.result } : {}), ...(o.caller ? { caller: o.caller } : {}) }))
}

function opOf(name) {
  if (typeof name !== 'string' || !Object.hasOwn(OPS, name)) throw new Error(`hj op: "${name ?? ''}" is not an operation; they are ${Object.keys(OPS).join(', ')}`)
  return OPS[name]
}

/** What an operation would do, writing nothing. A task gives its brief and its result file, and whether that exists. */
export const OP_ALIASES = Object.freeze({ prepare_role: 'job_get_ready', walk_application: 'job_get_ready', mark_sent: 'job_sent' })
/** Plan 045 P1-4: the old prepare/walk/mark names are aliases of the routed job loop; one prepare/apply path. */
export const canonicalOp = (name) => OP_ALIASES[name] ?? name
export function planOp(root, name, args = {}, { now = new Date() } = {}) {
  name = canonicalOp(name)
  const o = opOf(name)
  const needsApp = (o.needs ?? []).includes('app_id')
  const r = needsApp ? roleOf(root, args.app_id, now) : null
  const p = o.plan(root, r, args)
  const out = { op: name, kind: o.kind, label: o.label, ...(r ? { app_id: r.app_id } : {}), ...p }
  if (o.undo) out.undo = o.undo
  if (o.result && r) {
    out.result = rel(r.app_id, o.result)
    out.exists = existsSync(join(folder(root, r.app_id), o.result))
  }
  return out
}

/**
 * Run an operation. An instant op writes through its checked hj write and says what it did (wrote: true unless a dry
 * run). A task op writes nothing and returns its brief (wrote: false), which the caller carries out: Hax in its own
 * chat, or the app by starting Hax on it.
 */
export function runOp(root, name, args = {}, { by, model, dryRun = false, now = new Date() } = {}) {
  name = canonicalOp(name)
  const o = opOf(name)
  if (o.kind === 'task') return { ...planOp(root, name, args, { now }), wrote: false, next: 'Carry out the brief in prompt; the result goes in the file named by result.' }
  if (by !== 'owner' && by !== 'agent') throw new Error('hj op: by must be owner or agent')
  if (typeof model !== 'string' || !model.trim()) throw new Error('hj op: model is required (the caller, for example haxjobs-app)')
  const r = (o.needs ?? []).includes('app_id') ? roleOf(root, args.app_id, now) : null
  const out = o.run(root, r, args, { by, model, dryRun, now })
  const finish = (value) => ({ op: name, kind: 'instant', ...(r ? { app_id: r.app_id } : {}), ...value, ...(o.undo ? { undo: o.undo } : {}), dry_run: dryRun, wrote: !dryRun })
  return out && typeof out.then === 'function' ? out.then(finish) : finish(out)
}
