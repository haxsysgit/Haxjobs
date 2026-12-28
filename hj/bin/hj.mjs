#!/usr/bin/env node
// hj: the campaign's mechanical steps, the same for every agent (Plan 005).
//   hj timeline add <event> --app <app_id> --by agent|owner --model <id> [--field key=value ...]
//                 [--fields '<json>'] [--fields-file <path>] [--dry-run]
//                 fields may not set ts, event, app_id, campaign_id, by, model or model_revision (Plan 041 S0)
//   hj timeline status [<app_id>] [--url <u>] [--company <c>] [--state <s>] [--json]     roles in flight, and APPLY/MAYBE roles not yet sent with their deadline
//   hj timeline check  [--json]     checks every timeline line; changes nothing
//   hj pack <app_id> [--out <dir>] [--no-pdf] [--json] [--dry-run [--keep <dir>]]
//                 lints the outgoing text, then writes send/ copies, docx, html and a one-page PDF
// --dry-run (or HJ_DRY_RUN=1): run every check and report, but write nothing to the campaign.
//   timeline add prints the line it would add; pack builds in a temp folder and deletes it
//   unless --keep names a folder (Plan 005.5).
//   hj answer "<question>" [--option "<choice>" ...] [--json]
//                 the matching answer-bank entry, what to do with it, and the option to pick
//   hj lint --text "<text>" | <app_id> | <files...>   a role's outgoing text, or the named files
//   hj model build [--check] [--force] [--usable]   rebuild the person's model from the objects under model/ (Plan 021)
//   hj model usable [--type t] [--theme t] [--all] [--json]   a summary of the values outgoing text may use; the
//                                  list for one type or theme, or --all (Plan 012.6: the full list is 39,000 characters)
//   hj model check [--strict] [--json]   identity, names, build and determinism; --strict refuses a legacy id
//   hj model status [--json]   revision, objects by type, the name registry, legacy ids, whether the built file matches
//   hj model names [--write] [--json]   the canonical name registry; --write regenerates it from the objects (Plan 028)
//   hj model rename <old> <new> --why <text> [--dry-run] [--json]   one object id and every reference to it, atomically
//   hj model merge <from> <into> --why <text> [--dry-run] [--json]   one object into another of its type, every reference rewritten
//   hj model migrate [--check] [--dry-run] [--json]   bring the model source to hax.model.sources/3 and rebuild the /3 model
//   hj model audit [--json]   the seven blocks, their state, what is missing, and duplicate, unused, stale, conflict and citation findings
//   hj model lease status|acquire|release [--by <name>] [--model <id>] [--ttl <minutes>] [--json]   the one writer
//   hj hold set|lift <id ...>|--company <c> --reason --by --model; hj hold list   put roles or contacts aside (013.5 E)
//   hj save <app_id ...> --reason --by --model; hj save list; hj unsave <app_id ...>   saved roles (013.5 G)
//   hj op list | plan <name> --app <id> | run <name> --app <id> --by --model   operations, the app's and Hax's (017k)
//   hj profile list|show <id> [--json]   the person's employment profiles: kind, what each sets in motion, gates (Plan 013.5)
//   hj profile route --title <t> [--file <posting>] [--json]   the profiles ranked for one posting by its own words (A2)
//   hj profile gate <id> --hours --rate|--salary --contract [--licence]   a hands-on profile's gates for one posting (A3)
//   hj next [--json]                what waits, most urgent first, each with the tool that handles it (Plan 012.6)
//   hj today [--json]               what the agent needs from its client and what it did in the last day (HaxApp's Today)
//   hj foryou [--json]              Needs you: what waits on the person, notes, activity, done lines and board state (Plan 033)
//   hj foryou tell --text <words> [--app <app_id>] [--place <place>] [--dry-run] [--json]   Hax's own note on Needs you
//   hj stale [--json]   what on Needs you is out of date and why
//   hj stale settle --id <need id> --why <words> [--dry-run] [--json]
//   hj stale undo --id <need id> [--dry-run] [--json]
//   hj foryou headline --headline <words> --about <need id|state> [--line <words>] [--actions '<json>']   Hax's For you headline
//   hj permissions show [--json]    the eight permission rows and their values (Plan 033 S5 S6)
//   hj morning [--json] [--id YYYY-MM-DD]   the morning: the message built for that day, with its needs read live (Plan 032)
//   hj morning build [--at <ISO>] [--dry-run] [--json]   build that day's morning file and print its id
//   hj jobs [--tab new|worth|ready|sent|back|later|aside] [--json] [--now <ISO time>]   every role by stage: the watch strip, tabs, rows (Plan 032)
//   hj hub [--json] [--now <ISO time>]   the recent events for the For you hub: jobs, people, mail and watch runs (Plan 033)
//   hj watch inbox [--day YYYY-MM-DD] [--json]   the watch's inbox for a day (latest when no day): read counts, roles, dropped
//   hj events [list] [--json]   upcoming events from campaign/events/upcoming.md and their folders (read-only)
//   hj agency list|show <id>|add|call|register|due   agency branches as records; calls due this week (Plan 014 S2)
//   hj scripts [--date YYYY-MM-DD] [--session <id>] [--json]   every script of a day, sorted: page scripts, one-off
//                                  edits of campaign files (with the command that covers them), reads, commands
//   hj model get <path>            one object, field or detail, with its source, status and usage
//   hj model find [--theme t] [--skill s] [--json]   details by theme or skill, strongest evidence first
//   hj model cited-by <path> [--json]                files that cite a path, roles already sent marked
//   hj fill record <app_id> --url <apply url> [--title <page title>] [--site <site>]
//                 [--skill <skill>] [--skill-version <v>] [--field <label=value> ...] [--fields-file <json list>]
//                 [--json] [--dry-run]
//                 the record of one filled form, written to the role's fill.json (Plan 008). A fields
//                 file can say per field: kind, options offered, given_as (typed, picked, ticked,
//                 uploaded, left_blank), bank (entry id) and by (agent or owner)
//   hj bank seen <app_id> [--fields-file <json list>] [--json] [--dry-run]
//                 write each answered field into the answer bank as an occurrence: the question as
//                 worded, kind, options, answer, typed or picked, who decided (owner, 2026-11-05)
//   hj refill <app_id> [--at <current url>] [--title <current title>] [--json]
//                 read the role's fill.json, check the role and the page, and print the field
//                 list to type back, in order, stopping on the review page. Never types, writes
//                 or submits (Plan 008)
//   hj where code|person|campaign|home   the absolute folder for a script or a reader (Plan 021)
//   hj document add <file> [--what "<what it is>"] [--dry-run]   keep the file byte for byte in documents/ and record
//                                  its source (Plan 021); hj document text <name> reads it into documents/text/
//   hj document list               the documents kept, and whether each has its text
//   hj onboard start <folder>     a new person's pack from the template, in an empty folder (Plan 016)
//   hj onboard show|notes|gaps     where the first session stands, the notes Hax kept, and the gaps still open
//   hj onboard view                everything the app's first-session screen draws, as JSON
//   hj onboard first               the three roles the setup deck shows, best first (Plan 016)
//   hj onboard set <state>          move one step forward: material, reading, questions, direction, first_score
//   hj onboard positioning --line "<one sentence>"   the line under "What this person is going for"
//   hj onboard finish               finish when the design's conditions hold (build, gates, an appraised work, a
//                                  kept profile, a scored posting); it moves the state to done
//   hj profile add <id> --file <json> | cut <id> --why | gates --min-hours --min-rate --zero-hour --licence --why
//                                  keep or cut a kind of work, and set a hands-on profile's gates (Plan 021)
//   hj onboard ask --about <path> --line "<their line>" [--question "<as you will ask it>"] [--dry-run]
//                                  record one question before asking it; the seventh closes the budget
//   hj onboard note --kind thin|unmeasured|unclear|conflict|passing|reach|transferable --about <path>
//                 --line "<the person's line>" --note "<what Hax noticed>" [--dry-run]
//   hj data reconcile --from <old checkout> --to <person folder> [--apply] [--json]   plan, dry-run or merge the two campaign forks into the canonical person folder (Plan 035)
//   hj data rebuild [--check] [--at <ISO>] [--json]   rebuild the canonical campaign state deterministically (Plan 035)
//   hj data audit [--at <ISO>] [--json]   audit manifest, timeline, model, rules, bank, links, state and reads (Plan 035)
//   hj data schema [--write] [--json]   print/write the canonical state JSON Schema and event vocabulary (Plan 035)
//   hj data lease status|acquire --holder <name>|release --holder <name> [--ttl <minutes>] [--json]   the one campaign writer (Plan 035)
//   hj data snapshot [--to <folder>] [--json]   copy the person folder with hashes and a tree digest (Plan 035)
//   hj data restore --from <snapshot folder> --to <empty folder> [--json]   restore into a new empty folder and verify; never overwrites (Plan 035)
//   hj data verify-snapshot --from <snapshot folder> [--json]   verify a snapshot's tree digest (Plan 035)
//   hj import campaign --from <old checkout> --to <person folder> [--replace] [--dry-run] [--json]
//                 copy an old-layout campaign into a person folder by the manifest's path keys; never secrets (Plan 022)
//   hj init <full name> [--dry-run] [--home <dir>]   one person's folder under HAXJOBS_HOME (Plan 021): manifest,
//                                  model at revision 0, documents, bank, rules, campaign, its own git history
//   hj brief [--json]              one short briefing: person, model revision, onboarding state, roles in flight,
//                                  today's inbox, questions waiting, recent outcomes, last handoff
//   hj handoff --doing <text> --next <text> [--question <text> ...] [--file <path> ...] [--dry-run]
//                                  write state/handoff.json for the next session
//   hj modelling show [--json]      Hax's modelling plan: the blocks and their actions, the selected voices and their
//                                  contributions, the route hypotheses, the search, the gaps and the person's agreement
//   hj modelling set --file <json> --model <id> [--by agent|owner] [--dry-run] [--json]   the next revision of the plan
//   hj modelling agree [--correction <text> ...] [--rule <n>=yes|no[:words] ...] --model <id> [--dry-run] [--json]   the person's agreement
//   hj modelling check [--for-action] [--json]   the plan against the model and the audit; --for-action needs agreement
//   hj modelling plan [--json]      the plan the audit and the selection rules propose, before the voices run; writes nothing
//   hj modelling merge --file <json> [--selection <json>] [--json]   the voice contributions as one voices object
//   hj modelling due [--json] [--asked]   why the plan needs work: no plan after onboarding, a model change, a route
//                                  expectation failed or a review date passed, a step marked failed, or the person asks
//   hj try <url> [--hax] [--keep] [--keep-copy] [--peak-ok]
//                 rehearse a role on DeepSeek in a throwaway copy, narrated; --hax runs it through
//                 the hax bundle's rows and starts from the brief; one line kept in logs/tries.jsonl
//   hj tidy [--yes] [--all]         list the temp folders hj left behind; --yes removes them
//   hj site find <host|url> | --platform <platform> [--json]   the shared site registry's record: kind, watch, apply,
//                                  bot sensitivity, skills, the employers this person records on it (Plan 021), and for
//                                  a full URL the action and that action's skills (Plan 023)
//   hj site set "<employer>" [--add employer|agency|job_board] key=value key+=value ... [--dry-run]
//   hj site set --platform <platform> key=value key+=value ... [--dry-run]
//                 change one site record, checked by the source check before it is written (Plan 012.6)
//   hj bank add question/<slug> --wording "<as forms ask it>" ... [--answer-from <path|paths|rule|draft>]
//                 [--rule <text>] [--render <text>] [--autonomy <level>] [--category <c>] [--answer-type <t>]
//                 [--notes <text>] [--pending <text>] [--sentences-file <json>] [--dry-run]
//                 a new answer-bank entry, or new wordings for one; checked by the bank check (Plan 012.6)
//   hj bank set question/<slug> --why <reason> [--autonomy ...] [--render ...] [--remove-wording <w> [--move-to question/<slug>]]
//                 change an existing entry on the owner's word: its answer, autonomy or wordings; null removes a field
//   hj contact add|stage|show|due|route|import
//                 the network's people (Plan 013): why each was picked, each step a timeline line, caps and follow-ups
//   hj strategy list [--track <id>] [--status <s>] [--json]   one agreed way to a job, kept as data (Plan 048)
//  hj strategy show <id> | gaps <id> | changes [--json]      the record; what still stops it being agreed; its history
//  hj strategy add --file <s.json> | update <id> --file <changes.json> [--words <person's words>] [--dry-run] [--model <id>]
//  hj strategy agree <id> --words <person's words> | pause <id> | end <id> [--why <text>] | undo <change-id>
//  hj strategy prove <id> --name <what> [--about <thing>] [--words <person's words>] [--ref <file|page|message id>]
//  hj strategy job <app_id> | results [<id>] | due [--json]  what was proven, each strategy's own numbers, what is waiting
//  hj strategy move-job <app_id> --to <id> [--from <id>] | move-old [--dry-run]   old strategies become drafts; they stay
//                                                            (anything that writes also needs --model <id>)
//  hj strategy propose --file <old.json> | activate <id> | retire <id>   the older library, until slice 8 replaces it
//  hj case build <app_id> --file <case.json> --model <id> [--by agent|owner] [--dry-run] [--json]
//  hj case show|check|ready <app_id> [--json]
//  hj case audit <app_id> [--record --verdict pass|fail --issues <text> ... --model <id>] [--json]
//  hj case critic <app_id> [--record --advance yes|no --probability <0..1> --for <text> --against <text> --improvement <text> --model <id>] [--json]
//  hj lead add <app_id> --company <c> --role <r> [--url <u>] [--channel <c>] [--sender <s>] [--org <o>] [--received-at <iso>] [--message-ref <ref>] [--message-file <path>] [--model <id>] [--dry-run] [--json]
//  hj research list [--track <id>] [--json]
//  hj research add --file <note.json> [--dry-run] [--json]   append-only research note with sources
//  hj path list|show <app_id>|create <app_id> --strategy <id> [--track <id>] [--owner <agent>]|step <app_id> --id <step> --status <s> [--note <text>]|outcome <app_id> --outcome <s> [--note <text>] [--json]
//   hj job list [--json]
//   hj job show <app_id> [--json]              the job ledger: owner track agent, strategy, state, next, blockers, scopes
//   hj job route <app_id>|--all [--strategy <id>] [--dry-run] [--json] route the job(s) to the fitting active track and strategy path (idempotent)
//   hj job update <app_id> --state <state> [--next <text>] [--note <text>] [--json]
//   hj job brief <app_id> [--phase prepare|apply] [--json]   the track agent's brief for this job
//   hj path migrate [--dry-run] [--json]   move the old generic way-ins to researched strategy paths (one-time; idempotent)
//   hj way show|bin|restore
//                 the way in for every sent career job (Plan 034): the sent job, its track agent, plan and next step
//   hj log --title <t> --agent "<harness>, <model>" --asked <text> --done <step> ... [--file <path> ...]
//                 [--check <how>] [--undo <how>] [--not-done <text>] [--replication <text>] [--date YYYY-MM-DD]
//                 the work-log entry, its WORKLOG.md index line, and a replication line (Plan 012.6)
// Exit codes: 0 ok, 1 refused or problems found, 2 usage.
import { instructions } from '../lib/instructions.mjs'
import { readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { display, findRoot, paths, modelRevision, assertWritableRoot } from '../lib/root.mjs'
import { readStrategies, showStrategy, proposeStrategy, updateStrategy, activateStrategy, retireStrategy, readResearch, addResearch, readPath, readPaths, showPath, createPath, updatePathStep, setPathOutcome, asStrategyText } from '../lib/strategies.mjs'
import { readJobs as readJobLedger, readJob as readJobRecord, routeJob, updateJob, trackJobBrief } from '../lib/jobteam.mjs'
import { migrateWayIns } from '../lib/migrate.mjs'
import { homeDir } from '../lib/home.mjs'
import { append, readTimeline, check, roleStatus, STATES, ASSESS_FROM, PACK_FROM, boundaryEvent } from '../lib/timeline.mjs'
import { pack, packCv } from '../lib/pack.mjs'
import { loadBank, answer } from '../lib/answer.mjs'
import { lint, CODE_ROOT } from '../lib/lint.mjs'
import { usable, usableView, asText, get, findDetails, cited, loadModel } from '../lib/model.mjs'
import { nextSteps, asNextText, forAgent } from '../lib/next.mjs'
import { today, asTodayText } from '../lib/today.mjs'
import { foryou, asForyouText, foryouTell } from '../lib/foryou.mjs'
import { writeHeadline } from '../lib/foryou-headline.mjs'
import { staleFindings, settleStale, unsettleStale } from '../lib/stale.mjs'
import { truthSummary } from '../lib/needs-truth.mjs'
import { buildMorning, readMorning, asMorningText } from '../lib/morning.mjs'
import { scriptsReport, asScriptsText } from '../lib/scripts.mjs'
import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { tryRun, screen } from '../lib/try.mjs'
import { tidy, PREFIXES } from '../lib/tidy.mjs'
import { brief, asBriefText, handoff } from '../lib/state.mjs'
import { marketData, asMarketText } from '../lib/market.mjs'
import { modellingShow, modellingSet, modellingAgree, modellingCheck, asModellingText, proposePlan, asPlanText, mergeVoices as mergeModellingVoices, modellingDue, asModellingDueText } from '../lib/modelling.mjs'
import { recordFill } from '../lib/fill.mjs'
import { recordSeen } from '../lib/bank.mjs'
import { planRefill, verifyPage } from '../lib/refill.mjs'
import { homedir, tmpdir } from 'node:os'
import { report, asReportText, inboxIndex, cvBaseAliases } from '../lib/report.mjs'
import { checkSource, asSourceText, checkSavedPosting, asPostingText, traceSavedPosting } from '../lib/source.mjs'
import { asTraceText } from '../lib/trace.mjs'
import { mailAccounts, mailSync, mailReview, mailDecide, mailPropose, mailApply, mailLive } from '../lib/mail/index.mjs'
import { mailSearch, mailThread, mailMessage, mailAttachment, mailLabels, mailLabelCreate, mailFile, mailDraft } from '../lib/mail/tools.mjs'
import { mailForJob, mailNeeds, mailPeople, mailActivity } from '../lib/mail/places.mjs'
import { mailNotify, NOTIFY_KINDS } from '../lib/mail/notify.mjs'
import { mailToolPolicy, setMailToolPermission, switchesFromPermissions, MAIL_TOOL_IDS, TOOL_PERMISSION_VALUES } from '../lib/mail/tool-permissions.mjs'
import { siteSet, bankAdd, bankSet, logEntry, recordWrite } from '../lib/write.mjs'
import { listOps, planOp, runOp } from '../lib/ops.mjs'
import { readJobs, readRoleUniverse } from '../lib/jobs.mjs'
import { readRoster, listAgents, readProposals, readChangeLog, addNote as addAgentNote, briefForAgent } from '../lib/agents.mjs'
import { accept as acceptSuggestion, refuse as refuseSuggestion, review as teamReview, setState as setTeamState, edit as editTeamAgent, suggest as suggestTeam } from '../lib/team-life.mjs'
import { AGENT_ENV, commandRefusal, giveJob, takeBackJob } from '../lib/roles.mjs'
import { handOver, takeJob } from '../lib/teamtalk.mjs'
import { addRecord as addTeamRecord, readRecord as readTeamRecord, readTeamInbox, ackWakes, inboxCounts, plainSummary as teamPlainSummary, RECORD_KINDS } from '../lib/teamrecord.mjs'
import { waitingSteps, runStrategyLook } from '../lib/strategyclock.mjs'
import { generalLook, generalRecipes } from '../lib/boarduse.mjs'
import { tickWakeWorker, readWorkerState, startWakeWorkerLoop } from '../lib/wakeworker.mjs'
import { planWorkerInstall } from '../lib/workerservice.mjs'
import { readQueue, queueCounts } from '../lib/wakequeue.mjs'
import { resolve as resolvePath } from 'node:path'
import { watchInboxForRead } from '../lib/watchinbox.mjs'
import { readRecipes, readRecipe, addRecipe, updateRecipe, removeRecipe, readRecipeChanges, undoRecipeChange, dryRunRecipe, runRecipe, readRecipeRuns } from '../lib/watchrecipes.mjs'
import { runWatch, writeWatchInbox, lookFailed, LOOK_FAILED_MESSAGE, OLD_LISTS_MESSAGE } from '../lib/watchloop.mjs'
import { readStrategyRecords, readStrategy, readChanges as readStrategyChanges, addStrategy, updateStrategy as updateStrategyRecord, pauseStrategy, endStrategy, undoChange, gapsOf, moveOld } from '../lib/strategy.mjs'
import { agreeFromHax, pageOpens } from '../lib/strategyhax.mjs'
import { recordProof } from '../lib/strategyproof.mjs'
import { jobStrategy, moveJobStrategy, strategyResults } from '../lib/strategyrecord.mjs'
import { watchHealth, watchHealthLine } from '../lib/watchhealth.mjs'
import { importOldWatch } from '../lib/watchmigrate.mjs'
import { runProactive, runBudget, readRunReport, listRunReports, DEFAULT_BRIEF } from '../lib/proactiverun.mjs'
import { runBoundedHax, buildBoundedBrief } from '../lib/boundedhax.mjs'
import { needsQuality, sourceHealth, wakeCatchUp, plainSummary } from '../lib/team-metrics.mjs'
import { makeFetchText, makeSavedFetchText } from '../lib/watchfetch.mjs'
import { readHub, asHubText } from '../lib/hub.mjs'
import { workshopView, asWorkshopText } from '../lib/workshop.mjs'
import { modelCheck, modelStatus, modelNames } from '../lib/modelmanage.mjs'
import { modelAudit, asAuditText } from '../lib/modelaudit.mjs'
import { viewModel } from '../lib/modelview.mjs'
import { leaseAcquire, leaseRelease, leaseShow, asLeaseText, setWriter, writerName } from '../lib/modellease.mjs'
import { addContact, stageContact, showContacts, contactIdsOf, dueContacts, importContacts, hiringManagerRoute, researchContact, reachContact } from '../lib/contact.mjs'
import { readWayIns, showWayIn, binWayIn, restoreWayIn, planWayIn, wayInFile, advanceContact } from '../lib/wayin.mjs'
import { rightToWorkDates, postingGates, asGatesText } from '../lib/gates.mjs'
import { seniorityCheck, asSeniorityText, postingTitle } from '../lib/seniority.mjs'
import { savePosting } from '../lib/posting.mjs'
import { findSite, asSiteText } from '../lib/sites.mjs'
import { add as documentAdd, text as documentText, list as documentList, asText as asDocumentText } from '../lib/document.mjs'
import { where as onboardingWhere, note as addNote, notes as listNotes, asNotesText, set as setOnboarding, ask as askOnboard, gaps as onboardGaps, asGapsText, positioning as setPositioning, finish as finishOnboarding, view as onboardView, firstThree, needs as onboardNeeds } from '../lib/onboard.mjs'
import { modelSet, modelAdd, modelHistory, modelRename, modelMerge, modelMigrate } from '../lib/modelset.mjs'
import { cvEdit } from '../lib/cv.mjs'
import { setHold, liftHold, listHolds, asHoldList } from '../lib/hold.mjs'
import { loadAgencies, addBranch, recordCall, setRegistration, setReminders, dueCalls, asAgencyList, asAgencyShow, asAgencyDue } from '../lib/agency.mjs'
import { readEvents, asEventsText } from '../lib/events.mjs'
import { defaultBankPath, readBank, updateBank, credentialList, setCredential, removeCredential, isValidName, maskOf } from '../lib/cred.mjs'
import { importChromeLogins } from '../lib/chrome-import.mjs'
import { saveRoles, unsaveRoles, listSaved, asSavedList } from '../lib/save.mjs'
import { recordReview, checkReview } from '../lib/review.mjs'
import { checkLive, liveChecksDue, asCheckText } from '../lib/surface.mjs'
import { runsOf, summary as runsSummary } from '../lib/runs.mjs'
import { writeMap, checkMap, where, asWhereText } from '../lib/repomap.mjs'
import { initPackAt, initPerson } from '../lib/init.mjs'
import { importCampaign, asImportText } from '../lib/importer.mjs'
import { reconcileCampaign, planReconcile, asReconcileText } from '../lib/data/reconcile.mjs'
import { rebuildCanonicalState, readCanonicalState, STATE_FILE } from '../lib/data/state.mjs'
import { auditCampaign, asAuditText as asDataAuditText } from '../lib/data/audit.mjs'
import { schemaDocument, STATE_SCHEMA } from '../lib/data/schema.mjs'
import { leaseShow as dataLeaseShow, leaseAcquire as dataLeaseAcquire, leaseRelease as dataLeaseRelease, leaseExpired as dataLeaseExpired, asLeaseText as asDataLeaseText } from '../lib/data/lease.mjs'
import { snapshotCampaign, restoreSnapshot, verifySnapshot } from '../lib/data/snapshot.mjs'

import { status as repoStatus, commitSince } from '../lib/git.mjs'
import { profileList, showProfile, loadProfiles, route, asRouteText, gate, asGateText, profileOf, withProfiles, profileIds, asListText as asProfileList, asShowText as asProfileShow, addProfile, cutProfile, setGates, setAssess, setCovers } from '../lib/profile.mjs'
import { buildCase, checkCase, readCase, caseMarkdown, caseReady, auditBrief, saveAudit, criticBrief, saveCritic, leadAdd, readAudit, readCritic } from '../lib/case.mjs'
import { readChain, asChainText } from '../lib/assess/records.mjs'
import { saveForm, saveSource } from '../lib/assess/form.mjs'
import { saveFacts } from '../lib/assess/facts.mjs'
import { briefFor, saveSecond, asSecondText } from '../lib/assess/second.mjs'
import { saveLegitimacy, asLegitimacyText } from '../lib/assess/legitimacy.mjs'
import { saveClass, asClassText } from '../lib/assess/class.mjs'
import { saveGates, asGatesText as asAssessGatesText } from '../lib/assess/gates.mjs'
import { readPermissions, LEVERS } from '../lib/permissions.mjs'
import { saveEvidence, asEvidenceText } from '../lib/assess/evidence.mjs'
import { saveScore, asScoreText } from '../lib/assess/score.mjs'
import { saveAgainst, asAgainstText } from '../lib/assess/against.mjs'
import { reviewBrief, saveReview, asReviewText } from '../lib/assess/review.mjs'
import { commitAssessment, overrideAssessment, verifyAssess } from '../lib/assess/commit.mjs'
import { writePage } from '../lib/assess/page.mjs'
import { replay } from '../lib/assess/replay.mjs'
import { saveDraftPlan, asPlanText as asDraftPlanText } from '../lib/draft/plan.mjs'
import { saveCompany, asCompanyText } from '../lib/draft/company.mjs'
import { saveDraftWrite, asDraftWriteText } from '../lib/draft/check.mjs'
import { mustPassDraft } from '../lib/letter-check.mjs'
import { readBrief, saveRead, asReadText } from '../lib/draft/read.mjs'
import { commitDraft, asCommitText } from '../lib/draft/commit.mjs'
import { saveCvPlan } from '../lib/pack/cv-plan.mjs'
import { saveRewords, asRewordText } from '../lib/pack/reword.mjs'
import { saveTailor, asTailorText } from '../lib/pack/tailor.mjs'
import { commitPack, verifyPack, packShow } from '../lib/pack/commit.mjs'
import { replayDraft } from '../lib/draft/replay.mjs'

const USAGE = `usage:
  hj timeline add <event> --app <app_id> --by agent|owner --model <id> [--field key=value ...] [--fields '<json>'] [--fields-file <path>] [--dry-run]
                 fields may not set ts, event, app_id, campaign_id, by, model or model_revision; caller-supplied legacy timestamps are refused
  hj timeline status [<app_id>] [--url <u>] [--company <c>] [--state <s>] [--json]
  hj timeline check [--json]
  hj timeline report [--json]
  hj pack <app_id> [--out <dir>] [--no-pdf] [--json] [--dry-run [--keep <dir>]]
  hj pack cv <app_id> --model <id> [--dry-run]   the plan and a base cv.md
  hj pack tailor <app_id> --file <cv.md> --model <id> [--dry-run]   the whole CV rewritten for the role, checked against the model
  hj pack reword <app_id> --file <lines.json> --model <id> [--dry-run]   a further checked line change
  hj pack commit <app_id> --model <id> [--dry-run]   the tailored CV to one page, SEND.md and application/staged
  hj answer "<question>" [--option "<choice>" ...] [--json]
  hj lint <app_id> | <files...>
  hj model build [--check] [--force] [--usable]
  hj model usable [--type <type>] [--theme <theme>] [--all] [--json]
  hj model check [--strict] [--json]
  hj model status [--json]
  hj model names [--write] [--json]
  hj model rename <old> <new> --why <text> [--dry-run] [--json]
  hj model merge <from> <into> --why <text> [--dry-run] [--json]
  hj model migrate [--check] [--dry-run] [--json]
  hj model audit [--json]
  hj model view [--json]
  hj model lease status|acquire|release
  hj modelling show|set|agree|check|plan|merge|due|market-data
  hj next [--json]
  hj today [--json]
  hj foryou [--json]
  hj foryou tell --text <words> [--app <app_id>] [--place <place>] [--dry-run] [--json]
  hj stale [--json]
  hj stale settle --id <need id> --why <words> [--dry-run] [--json]
  hj stale undo --id <need id> [--dry-run] [--json]
  hj foryou headline --headline <words> --about <need id|clear|working|first> [--line <words>] [--actions '<json>'] [--model <id>] [--dry-run] [--json]
  hj permissions show [--json]
  hj morning [--json] [--id <YYYY-MM-DD>]
  hj morning build [--at <ISO time>] [--dry-run] [--json]
  hj jobs [--tab new|worth|ready|sent|back|later|aside] [--json] [--now <ISO time>]
  hj hub [--json] [--now <ISO time>]
  hj workshop [--json] [--now <ISO time>]
  hj watch inbox [--day YYYY-MM-DD] [--json]
  hj events [list] [--json]
  hj cred list [--json]   saved credentials: names, hosts, logins and dates; never a password
  hj cred set <name> --host <host> [--host <host> ...] [--login <email>]   save a password for a site (owner's terminal only)
  hj cred show <name>     show one saved password (owner's terminal only)
  hj cred remove <name>   remove one saved credential (owner's terminal only)
  hj cred import-chrome [--host <host>] [--login <email>] [--chrome-dir <dir>] [--dry-run]   import saved logins from Linux Chrome (owner's terminal only; never prints passwords)
  hj agency list [--json]
  hj agency show <id> [--json]
  hj agency add --agency <a> --branch <b> --phone <number> [--email <email>] --desks a,b --checked-url <url> [--checked-at YYYY-MM-DD] [--put-forward app_id,...] [--dry-run] [--json]
  hj agency call <id> --said "..." [--answered-by <who>] [--next <what>] [--date YYYY-MM-DD] [--dry-run] [--json]
  hj agency register <id> --status none|started|registered [--account <text>] [--step <text>] [--documents a,b] [--dry-run] [--json]
  hj agency reminders --on|--off [--call-after <working days>] [--reply-after <working days>] [--dry-run] [--json]
  hj agency due [--json]
  hj hold set <id ...> | --company <name>  --reason <the owner's words> --by agent|owner --model <id> [--until YYYY-MM-DD] [--dry-run]
  hj hold lift <id ...> | --company <name>  --reason <words> --by --model [--dry-run]
  hj hold list [--json]
  hj bin set|lift|list ...    the same as hj hold, in the owner's word (person rules 27)
  hj save <app_id ...> --reason <words> --by agent|owner --model <id> [--kind apply_later|mid_fill] [--by-date YYYY-MM-DD] [--url <u> --company <c> --role <r>] [--dry-run]
  hj save list [--json]
  hj op list [--json]   the operations: one thing the person asks for, with the app's button and Hax's tool as callers
  hj op plan <name> [--app <app_id> | --path <model path>] [--json]   what it would do; a task gives Hax's brief
  hj op run <name> [--app <app_id> | --path <model path>] [--value <v>|--value-json <json>] [--expect <v>|--expect-json <json>] [--words <w>] [--gate <g>] [--check <c>] --by owner|agent --model <id> [--client <who>] [--reason <words>] [--by-date YYYY-MM-DD] [--dry-run] [--json]
  hj unsave <app_id ...> --reason <words> --by agent|owner --model <id> [--dry-run]
  hj posting gates <app_id>|--file <posting> [--profile <profile>] [--json]
  hj posting save <app_id> --url <posting url> [--file <text read in the browser>] [--force] [--dry-run] [--json]
  hj profile list [--json]
  hj profile show <id> [--json]
  hj profile route --title <title> [--file <posting>] [--json]
  hj profile gate <id> [--hours <n|a-b>] [--rate <amount/h|a-b>] [--salary <amount/yr>] [--contract <text>] [--licence <what it asks for>] [--site office|public|industrial] [--json]
  hj scripts [--date YYYY-MM-DD] [--session <id>] [--json]
  hj model get <path>
  hj model find [--theme <theme>] [--skill <skill>] [--json]
  hj model cited-by <path> [--json]
  hj model set <path> <value>|--value-json <json> --source "<the owner's words>" [--source-name <slug>]|--source-id <id> --why <why> [--expect <old>|--expect-json <json>] [--status s] [--usage u] [--usage-note n] [--dry-run] [--json]
  hj model set <path> --source "... "|--source-id <id> --why <why> [--status s] [--usage u] [--usage-note n] [--dry-run] [--json]   correct only the meta; the value stands
  hj model set <object-id> --source ...|--source-id <id> --why <why> [--status s] [--usage u] [--usage-note n] [--dry-run] [--json]   correct only the object's default meta
  hj model history <path> --on YYYY-MM-DD --was <old>|--was-json <json> --now <current>|--now-json <json> --source ...|--source-id <id> --why <why> [--dry-run] [--json]   record a change already in the value
  hj model add <type/slug> --values '<json>'|--values-file <f> --source ...|--source-id <id> --why <why> [--status s] [--usage u] [--dry-run]
  hj pack --cv <base CV file> [--label <word>] [--out <dir>] [--no-pdf] [--json] [--dry-run]
  hj cv edit <base CV file> --replace "<old>" "<new>" [--replace ...] [--dry-run] [--json]
  hj fill record <app_id> --url <apply url> [--title <page title>] [--site <site>] [--skill <skill>] [--skill-version <v>] [--field <label=value> ...] [--fields-file <json list>] [--json] [--dry-run]
  hj bank seen <app_id> [--fields-file <json list> [--site <site>]] [--json] [--dry-run]
  hj refill <app_id> [--at <current url>] [--title <current title>] [--json]
  hj where code|person|campaign|home
  hj document add <file> [--what <what it is>] [--dry-run]
  hj document text <name> [--force] [--print]
  hj document list [--json]
  hj onboard show [--json]
  hj onboard start <folder> --name "<full name>" [--json] [--dry-run]   a new pack from the template, in an empty folder
  hj onboard view
  hj onboard first [--json]   the three roles the setup deck shows, best first
  hj onboard needs [--json]   the one card Hax still needs to ask today
  hj onboard notes [--json]
  hj onboard gaps [--theme <theme>] [--json]
  hj onboard set <state> [--dry-run]
  hj onboard positioning --line "<one sentence>" [--dry-run]
  hj onboard finish [--dry-run]
  hj profile add <id> --file <json> [--dry-run]
  hj profile cut <id> --why "<the person's reason>" [--dry-run]
  hj profile covers <id> --remove <title> [--remove <title> ...] --why "<the person's reason>" [--dry-run]
  hj assess config --file <json> [--why <text>] [--dry-run]   the person's assess key (thresholds, pay bands, target titles)
  hj assess status <app_id> [--json]   every step of the assess chain, its state and hash, and the next step
  hj assess form <app_id> [--url <form URL>] [--file <page text>] [--dry-run]   the application form's questions, saved as assess/form.md
  hj assess source <app_id> --url <url> | --file <text file> --name <label> [--dry-run]   a pay listing, review page or the employer's pages, saved under assess/sources/
  hj assess facts <app_id> --file <input.json> --model <id> [--by agent|owner] [--dry-run] [--json]   the advert read into quoted fields, checked by code
  hj assess second <app_id> [--file <labels.json> --reader "<model>, fresh context" --model <id>] [--dry-run]   the blind second reading, or its recorded answer
  hj assess legitimacy <app_id> --model <id> [--dry-run]   the posting, gig-platform, gig-term, messaging, pay and employer rules
  hj assess class <app_id> --model <id> [--dry-run]   career, operator, hands-on, gig, scam or uncertain, from the agreed duties
  hj assess gates <app_id> [--file <resolutions.json>] --model <id> [--dry-run]   out of scope, right to work, place, the stopgap gates and seniority
  hj assess evidence <app_id> --file <input.json> --model <id> [--dry-run]   every requirement and duty matched to the model, and the profile by coverage
  hj assess score <app_id> --model <id> [--dry-run]   the score from the records and the person's own weights
  hj assess against <app_id> --file <input.json> --model <id> [--dry-run]   the three reasons against, checked against the negative facts
  hj assess review <app_id> [--verdict agree|disagree --notes <text> --reviewer "<model>, fresh context" --model <id>] [--dry-run]   the fresh review brief, or its recorded answer
  hj assess commit <app_id> --found-via <way> --model <id> [--dry-run]   the role/scored line, from the chain
  hj assess override <app_id> --verdict APPLY|MAYBE|SKIP --words "<his words>" --model owner   the owner's own line
  hj assess status <app_id> [--page]   also write assess.md beside the records
  hj assess replay [--dry-run] [--json]   read-only: what assess says about the roles already scored, the old agent calls it changes, and your overrides
  hj draft plan <app_id> [--cover] [--outreach] [--lead <path> --lead-why <text>] --model <id> [--dry-run] [--json]   the plan for each answer: route, evidence, lead, terms, limit
  hj draft company <app_id> --file <facts.json> --model <id> [--dry-run] [--json]   the company facts, each quoted from the employer's own pages
  hj draft write <app_id> --piece answers|cover|outreach --file <draft.md> --model <id> [--asks <asks.json>] [--dry-run] [--json]   the agent's sentences, checked against the plan, the voice rules and the advert
  hj draft read <app_id> [--file <reading.json> --reader "<model>, fresh context" --model <id>] [--dry-run]   the recruiter's blind brief, or its recorded reading
  hj draft commit <app_id> --model <id> [--dry-run] [--json]   the chain current, the bank proposals and draft/commit.json
  hj draft replay [--dry-run] [--json]   read-only: the new voice rules over every answers, cover and message, and every CV line not in a base CV
  hj profile gates --min-hours <n> --min-rate <n> --zero-hour refuse|allow --licence name_missing|skip --why "<words>" [--dry-run]
  hj onboard ask --about <path> --line "<their line>" [--question "<wording>"] [--dry-run]
  hj onboard note --kind <kind> --about <path> --line "<their line>" --note "<what Hax noticed>" [--dry-run]
  hj data reconcile --from <old checkout> --to <person folder> [--apply] [--json]
  hj data rebuild [--check] [--at <ISO>] [--json]        rebuild the canonical campaign state deterministically (Plan 035)
  hj data audit [--at <ISO>] [--json]                    audit manifest, timeline, model, rules, bank, links, state and reads
  hj data schema [--write] [--json]                      print/write the canonical state JSON Schema and event vocabulary
  hj data lease status|acquire --holder <name>|release --holder <name> [--ttl <minutes>] [--json]   the one campaign writer
  hj data snapshot [--to <folder>] [--json]              copy the person folder with hashes and a tree digest
  hj data restore --from <snapshot folder> --to <empty folder> [--json]   restore into a new empty folder and verify; never overwrites
  hj data verify-snapshot --from <snapshot folder> [--json]
  hj import campaign --from <old checkout> --to <person folder> [--replace] [--dry-run] [--json]
  hj init <full name> [--dry-run] [--home <dir>]
  hj brief [--json]
  hj handoff --doing <text> --next <text> [--question <text> ...] [--file <path> ...] [--dry-run] [--json]
  hj try <url> [--hax] [--keep] [--keep-copy] [--peak-ok]
  hj tidy [--yes] [--all]
  hj source check "<company name>" [--website <url>] [--add employer|agency] [--why <text>] [--write] [--json]
  hj source posting <app_id> [--company <name>] [--url <url>] [--source-kind <kind>] [--posted YYYY-MM-DD] [--traced-to <url>] [--write] [--model <id>] [--dry-run] [--json]
  hj site find <host|url> | --platform <platform> [--json]
  hj site set "<employer>" [--add employer|agency|job_board] key=value key+=value ... [--dry-run] [--json]
  hj site set --platform <platform> key=value key+=value ... [--dry-run] [--json]
  hj bank add question/<slug> --wording "<text>" ... [--answer-from <path|rule|draft>] [--rule <text>] [--render <text>] [--autonomy <level>] [--category <c>] [--answer-type <t>] [--notes <text>] [--pending <text>] [--sentences-file <json>] [--dry-run] [--json]
  hj contact add --role <r> --company <c> --kind <kind> --found-via <via> --reason <why this person> [--name <n>] [--profile <url>] [--url <where read>] [--connected] [--app <app_id>] [--strategy <id>] --model <id> [--by owner] [--dry-run]
  hj contact stage <contact_id> <requested|connected|messaged|replied|led_to|closed> --model <id>|--by owner [--note] [--project <path>] [--channel <c>] [--kind message|email|comment] [--message-id <id>] [--reason <r>] [--received-at <date>] [--app <app_id>] [--existing-ts <ts> --existing-app <app_id>] [--dry-run]
  hj contact show [<contact_id>] [--stage <stage>] [--json]
  hj contact due [--json]
  hj contact route <app_id> [--json]
  hj contact import <contacts.jsonl> --model <id> [--dry-run]
  hj contact research <contact_id> --what <what they posted or built> [--url <where read>] [--on YYYY-MM-DD] --model <id> [--dry-run]
  hj contact reach <contact_id> [--email <address> --email-source <url> [--email-guessed]] [--linkedin <url>] [--github <url>] [--x <url>] [--site <url>] [--best linkedin_request|linkedin_message|email|event|other] [--why <text>] --model <id> [--dry-run]
                         how to reach one person: public work email found or marked a guess, socials, best route (Plan 034)
  hj way show [<app_id>] [--json]      the way in for every sent career job: people, plan, next step, due day (Plan 034)
  hj way plan <app_id> --first <contact_id> --channel connection_request|message|email|event --opener <text>|--opener-file <file> --why <reason> [--action <next step>] [--due YYYY-MM-DD] --model <id>|--by owner [--dry-run]
                         who goes first, by which channel, with the linted opener and the next step's due day (Plan 034)
  hj way bin <app_id> --reason <words> --by owner --model <id> [--dry-run]
  hj way restore <app_id> --by owner --model <id> [--dry-run]
  hj bank set question/<slug> --why "<the owner's words>" [--autonomy <level>] [--answer-from ...] [--rule ...] [--render ...] [--notes ...] [--pending ...] [--remove-wording "<text>" ... [--move-to question/<slug>]] [--dry-run] [--json]
  hj log --title <t> --agent "<harness>, <model>" --asked <text> --done <step> ... [--file <path> ...] [--check <how>] [--undo <how>] [--not-done <text>] [--replication <text>] [--date YYYY-MM-DD] [--dry-run]
  hj mail accounts [--json]
  hj mail permissions [--json]   the Gmail connector's per-tool permissions: Always allow, Needs approval or Never
  hj mail permission set <tool> <always|ask|never> [--json]   set one Gmail connector tool permission
  hj mail connect [--label apply] [--json]   desktop OAuth: Google sign-in in the browser, token in the person's secrets folder
  hj mail disconnect [--label apply] [--json]   revoke the sign-in with Google and delete its token record
  hj mail sync [--account <label>] [--since YYYY-MM-DD] [--dry-run] [--json]
  hj mail review [--list] [--all] [--json]
  hj mail decide <record id> --kind <kind> [--app <app_id>] [--by agent|owner] [--json]
  hj mail live --model <id> [--min-confidence 0.8] [--json]
  hj mail propose --model <id> [--min-confidence 0.8] [--json]
  hj mail apply <proposals file> [--only 1,2,5] [--json]
  hj mail job <app_id> [--json]   a job's mail: kind, date, sender name and domain, subject, deadline, Gmail link
  hj mail needs [--json]   mail that asks something of you and is not in the timeline yet (as Needs you shows it)
  hj mail people [--json]   people who wrote in person, with their kinds of mail and jobs
  hj mail activity [--since YYYY-MM-DD] [--json]   what Hax did with mail, by day
  hj mail search "<query>" [--account <label>] [--max 20] [--page-token <token>] [--json]
  hj mail thread <thread_id> [--format plain|metadata|full] [--account <label>] [--json]
  hj mail message <message_id> [--format plain|metadata|full] [--account <label>] [--json]
  hj mail attachment <message_id> --filename <name> [--index <n>] | <attachment_id> [--account <label>] [--json]
  hj mail labels [--account <label>] [--json]
  hj mail label-create <name> [--account <label>] [--json]
  hj mail file <thread_id>|--message <message_id> [--add <label> ...] [--remove <label> ...] [--archive] [--account <label>] [--json]
  hj mail draft --body <text> (--reply-to <message_id> | --to <address> --subject <text>) [--cc <addresses>] [--thread <thread_id>] [--account <label>] [--json]
  hj mail notify --kind morning|urgent [--account <label>] [--json]
  hj review record <public draft> --reviewer <who> --fresh-context --reader <who it is for> --does <what it does for the owner> --read-before <what was read> ... --research <what was read> ... --verdict pass|revise [--notes <text>] --model <id> [--by agent|owner] [--dry-run] [--json]
  hj review check <public draft> [--json]
  hj surface check <surface> --live <file of the live page text> [--live <file> ...] --model <id> [--by agent|owner] [--dry-run] [--json]
  hj surface due [--json]
  hj runs [--days <n>] [--chat <id>] [--json]   how Hax's runs went, counted from its saved chats
  hj map check [--json]                 what has drifted between the repo, repo-map.json and REPO-MAP.md
  hj map --write                        write REPO-MAP.md from repo-map.json and the code
  hj map where <path> [--json]          what a path is for and how it may change
  hj instructions [--write] [--json]    PERSON.md, the person's pack as one file for Hax, current or rewritten`

const dry = (opt) => opt['dry-run'] === true || process.env.HJ_DRY_RUN === '1'
const NUMERIC = new Set(['score', 'model_revision'])

function parse(argv, switches = [], multi = []) {
  const pos = [], opt = { field: [], option: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) { pos.push(a); continue }
    const key = a.slice(2)
    if (key === 'json' || key === 'no-pdf' || key === 'dry-run' || key === 'keep-copy' || key === 'peak-ok' || switches.includes(key)) { opt[key] = true; continue }
    const val = argv[++i]
    if (val === undefined) usage(`missing value for ${a}`)
    if (key === 'field' || key === 'option' || multi.includes(key)) { (opt[key] ??= []).push(val); continue }
    else opt[key] = val
  }
  for (const key of multi) if (!Array.isArray(opt[key])) opt[key] = []
  // An agent signs its own name on job and team records, whatever it typed.
  if (AGENT && AGENT !== 'hax' && ['job', 'team'].includes(cmd)) Object.assign(opt, { by: cmd === 'team' ? `agent:${AGENT}` : AGENT, who: `agent:${AGENT}` })
  return { pos, opt }
}

function usage(msg) {
  if (msg) console.error(`hj: ${msg}`)
  console.error(USAGE)
  process.exit(2)
}

function fieldsFrom(opt) {
  const out = {}
  if (opt['fields-file']) Object.assign(out, JSON.parse(readFileSync(opt['fields-file'], 'utf8').replace(/^﻿/, '')))
  if (opt.fields) Object.assign(out, JSON.parse(opt.fields))
  for (const f of opt.field) {
    const eq = f.indexOf('=')
    if (eq < 1) usage(`--field needs key=value, got "${f}"`)
    const k = f.slice(0, eq), v = f.slice(eq + 1)
    out[k] = NUMERIC.has(k) && /^-?\d+$/.test(v) ? Number(v) : v
  }
  return out
}

function timeline(sub, { pos, opt }) {
  const root = findRoot()
  const person = paths(root)
  const file = person.timeline
  const campaignId = person.campaign.id
  const campaignAliases = person.campaign.aliases ?? []
  if (sub === 'add') {
    const event = pos[0]
    if (!event || !opt.app || !opt.by || !opt.model) usage('timeline add needs <event>, --app, --by and --model')
    let line
    try {
      const e = boundaryEvent({
        ts: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
        event, app_id: opt.app, campaign_id: campaignId, model_revision: modelRevision(root),
        by: opt.by, model: opt.model,
      }, fieldsFrom(opt), 'hj timeline add')
      // A correction may name a line written under the campaign's old id; the new line's own id is set above, never the caller's.
      line = append(file, e, { dryRun: dry(opt), campaignId, aliases: campaignAliases, profiles: profileIds(root), verifyAssess: ASSESS_FROM ? (x) => verifyAssess(root, x) : null, verifyPack: PACK_FROM ? (x) => verifyPack(root, x) : null })
    } catch (err) {
      console.error(err.message)
      process.exit(1)
    }
    if (dry(opt)) {
      console.log(`dry run: the event passes every check and would be line ${readTimeline(file).events.length + 1}; nothing written.`)
      console.log(line)
      return
    }
    console.log(`added ${event} for ${opt.app} (line ${readTimeline(file).events.length})`)
    // Plan 012.6: the fill record is written before Submit (2026-11-19, Example Co 68653: refused after it); say so when it is missing.
    if (event === 'application/submitted' && !existsSync(join(person.applications, opt.app, 'fill.json'))) console.log(`warning: ${opt.app} has no fill record (fill.json); if the agent filled the form, record it with hj bank seen --fields-file`)
    return
  }
  if (sub === 'status') {
    // Tidy (2026-12-01): the state of the roles named; with none, counts by state.
    const { events, bad } = readTimeline(file)
    const r = refused(() => roleStatus(events, { app_id: opt.app ?? pos[0] ?? null, url: opt.url ?? null, company: opt.company ?? null, state: opt.state === 'bin' ? 'held' : (opt.state ?? null), contactIds: contactIdsOf(root) }))
    if (bad.length) r.unreadable_lines = bad.map((b) => b.line)
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const c = r.counts
    console.log(`${Object.entries(c).filter(([k, n]) => n && k !== 'overdue').map(([k, n]) => `${n} ${k === 'held' ? 'in the bin' : k.replace('_', ' ')}`).join(', ')}${c.overdue ? ` (${c.overdue} to send past the 72-hour deadline)` : ''}.`)
    if (!r.roles) {
      // Plan 035: timeline status counts timeline job roles only (offers heard-back; known contacts excluded). The 22
      // watch-inbox roles are in brief and Jobs; name the scope so 404 here and 426 there are not read as a mismatch.
      try { const u = readRoleUniverse(root, { now: new Date() }); if (u.inbox_roles) console.log(`Timeline roles only: ${u.timeline_roles}. Watch-inbox roles (${u.inbox_roles}) are included in brief and Jobs (${u.counts.total} roles there).`) } catch { /* no watches */ }
      console.log(`Name an app_id, --url, --company or --state (${STATES.join(', ')}) to see those roles.`); return
    }
    if (!r.roles.length) { console.log('No role matches.'); return }
    for (const x of r.roles) console.log(`  ${x.app_id}  ${x.state === 'held' ? 'in the bin' : x.state}${x.verdict ? ` ${x.verdict} ${x.score ?? ''}` : ''}${x.profile ? ` [${x.profile}]` : ''}${x.due ? `  due ${x.due.slice(0, 16).replace('T', ' ')} UTC` : ''}  latest ${x.latest.event} ${x.latest.ts.slice(0, 10)}`)
    for (const e of r.roles[0].events ?? []) console.log(`    ${e.ts}  ${e.event}${e.kind ? ` ${e.kind}` : ''}`)
    for (const l of r.roles[0].links ?? []) console.log(`    linked: ${l.direction === 'from' ? `${l.relation === 'continues' ? 'carries on' : 'reposts'} ${l.app_id}` : `${l.relation === 'continues' ? 'carried on in' : 'reposted as'} ${l.app_id}`} (${l.reason})`)
    if (r.more) console.log(`  (+${r.more} more; ${r.hint})`)
    if (bad.length) console.log(`Unreadable lines: ${bad.map((b) => b.line).join(', ')}`)
    return
  }
  if (sub === 'report') {
    let profiles = null
    try { profiles = loadProfiles(root) } catch { /* no profiles: the report without kind and profile */ }
    const roleInfo = (id) => {
      const dir = join(paths(root).applications, id)
      const json = (rel) => { try { return JSON.parse(readFileSync(join(dir, rel), 'utf8'))?.data ?? null } catch { return null } }
      const plan = json('draft/plan.json')
      const review = json('assess/review.json')
      const cv = json('pack/cv-plan.json')
      return {
        lead_detail: plan?.lead ?? undefined,
        piece_route: plan?.pieces?.find((p) => p.lead)?.route ?? plan?.pieces?.[0]?.route ?? undefined,
        reader_verdict: review?.verdict ?? undefined,
        cv_order: cv ? (cv.projects_first ? 'projects first' : 'experience first') : undefined,
      }
    }
    const r = report(readTimeline(file).events, { profileOf: profiles ? (row) => profileOf(profiles, row) : null, inbox: person.watchInbox ? inboxIndex(person.watchInbox) : null, roleInfo, cvAliases: profiles ? cvBaseAliases(profiles) : null })
    console.log(opt.json ? JSON.stringify(r, null, 2) : asReportText(r))
    return
  }
  if (sub === 'plan') {
    const r = refused(() => proposePlan(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asPlanText(r))
    return
  }
  if (sub === 'merge') {
    if (!opt.file) usage('modelling merge needs --file <drafts.json>')
    const drafts = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^﻿/, ''))
    const selection = opt.selection ? JSON.parse(readFileSync(opt.selection, 'utf8').replace(/^﻿/, '')) : null
    const r = refused(() => mergeModellingVoices(drafts, selection))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(JSON.stringify(r, null, 2))
    return
  }
  if (sub === 'check') {
    const r = check(file, campaignId, { aliases: campaignAliases })
    if (opt.json) console.log(JSON.stringify(r, null, 2))
    else {
      console.log(`${r.lines} lines checked: ${r.lines - r.errors.length} fine (${r.legacy} written before ${'2026-11-03'} under the older rules), ${r.errors.length} with problems.`)
      for (const e of r.errors) console.log(`  line ${e.line}${e.app_id ? ` (${e.event}, ${e.app_id})` : ''}: ${e.error}`)
    }
    process.exit(r.errors.length ? 1 : 0)
  }
  usage(`unknown timeline command "${sub ?? ''}"`)
}

async function packCmd({ pos, opt }) {
  const root = findRoot()
  if (pos[0] === 'show') {
    if (!pos[1]) usage('pack show needs an app_id')
    const r = packShow(root, pos[1])
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.app_id}: ${r.score ? r.score.verdict + ' ' + r.score.score + ' (' + r.score.class + ', ' + r.score.profile + ')' : 'not scored'}`)
    for (const p of r.pieces) console.log('  ' + p.route.padEnd(6) + ' ' + p.question + (p.lead ? ' [lead ' + p.lead + ']' : ''))
    if (r.send) console.log('  SEND.md: ' + r.send.split('\n').length + ' lines')
    return
  }
  if (pos[0] === 'commit') {
    if (!pos[1]) usage('pack commit needs an app_id')
    if (!opt.model) usage('pack commit needs --model <id>')
    const r = await commitPack(root, pos[1], { treatment: opt.treatment ?? 'T1', by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.dry_run ? 'dry run: would write SEND.md and the staged line; nothing written' : 'wrote ' + r.send + ' and the application/staged line'}: pack_sha ${r.pack_sha}`)
    return
  }
  if (pos[0] === 'tailor') {
    if (!pos[1]) usage('pack tailor needs an app_id')
    if (!opt.file) usage('pack tailor needs --file <cv.md>')
    if (!opt.model) usage('pack tailor needs --model <id>')
    const r = saveTailor(root, pos[1], readFileSync(opt.file, 'utf8'), { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asTailorText(r))
    return
  }
  if (pos[0] === 'cv' || pos[0] === 'reword') {
    if (!pos[1]) usage('pack ' + pos[0] + ' needs an app_id')
    if (!opt.model) usage('pack ' + pos[0] + ' needs --model <id>')
    if (pos[0] === 'cv') {
      const r = saveCvPlan(root, pos[1], { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
      if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
      console.log(`${r.dry_run ? 'dry run: would write cv.md; nothing written' : 'wrote ' + r.file + ' and cv.md'}: ${r.data.units.filter((u) => u.kept).length} units, ${r.data.imported} imported, ${r.data.dropped.length} dropped; ${r.data.cv_note}`)
      return
    }
    if (!opt.file) usage('pack reword needs --file <rewords.json>')
    let list
    try { list = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('pack reword: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveRewords(root, pos[1], list, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asRewordText(r))
    return
  }
  const app = opt.cv ?? pos[0]
  if (!app) usage('pack needs <app_id>, or --cv <base CV file>')
  const r = opt.cv
    ? await packCv(opt.cv, { root: findRoot(), out: opt.out, label: opt.label, pdf: !opt['no-pdf'], dryRun: dry(opt), keep: opt.keep })
    : await pack(app, { root: findRoot(), out: opt.out, pdf: !opt['no-pdf'], dryRun: dry(opt), keep: opt.keep })
  if (opt.json) console.log(JSON.stringify(r, null, 2))
  else if (r.ok) {
    const pages = r.pdf ? ` (PDF ${r.pdf.pages} page${r.pdf.pages === 1 ? '' : 's'})` : ''
    if (r.dry_run) console.log(`dry run: ${app} packs cleanly: ${r.files.join(', ')}${pages}. ${r.kept ? `Files kept in ${r.kept}.` : 'Built in a temp folder and deleted; nothing written to the campaign.'}`)
    else console.log(`packed ${app}${r.out ? ` into ${r.out}` : ''}: ${r.files.join(', ')}${pages}`)
    for (const w of r.warnings) console.log(`warning: ${w}`)
  } else console.error(`hj pack ${app}: ${r.error}`)
  process.exit(r.ok ? 0 : 1)
}

function answerCmd({ pos, opt }) {
  const q = pos.join(' ')
  if (!q) usage('answer needs the question text')
  const root = findRoot()
  const r = answer(loadBank(root), q, opt.option, loadModel(root))
  if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
  const b = r.best
  if (!b) {
    console.log(`No bank entry matches "${q}" well enough (best: ${r.matches[0] ? `${r.matches[0].id} at ${r.matches[0].score}` : 'none'}).`)
    console.log('Draft it from the model, and add a new entry once the owner has seen it.')
    return
  }
  console.log(`${b.id} (${b.category}, match ${b.score}): ${b.todo}.`)
  if (b.pick) console.log(`Pick this option: "${b.pick}"`)
  if (b.answer !== null) for (const [p, v] of Object.entries(b.answer)) console.log(`From ${p}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
  else if (b.answer_from === 'rule') console.log(`Rule: ${b.rule}`)
  if (b.render) console.log(`How to give it: ${b.render}`)
  if (b.sentences) for (const x of b.sentences) console.log(`  ${x.text}${x.cites?.length ? ` <!-- claims: ${x.cites.join(' ')} -->` : ''}`)
  if (b.notes) console.log(`Notes: ${b.notes}`)
  const others = r.matches.slice(1).filter((m) => m.score >= 0.5)
  if (others.length) console.log(`Also close: ${others.map((m) => `${m.id} (${m.score})`).join(', ')}`)
}

function lintCmd({ pos, opt }) {
  let tmp = null
  if (typeof opt.text === 'string') {
    tmp = join(mkdtempSync(join(tmpdir(), 'hj-lint-')), 'text.md')
    writeFileSync(tmp, opt.text.endsWith('\n') ? opt.text : `${opt.text}\n`)
    pos = [tmp]
  }
  if (!pos.length) usage('lint needs --text "<text>", an app_id or file paths')
  let r
  try { r = lint(findRoot(), pos) } finally { if (tmp) rmSync(dirname(tmp), { recursive: true, force: true }) }
  console.log(tmp ? r.report.split(tmp).join('text') : r.report)
  process.exit(r.ok ? 0 : 1)
}

function modelCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'build') {
    // Plan 021: the builder is code at the checkout; the person folder is its argument.
    const args = [join(CODE_ROOT, 'hj', 'model', 'build.mjs'), root]
    for (const flag of ['--check', '--force', '--usable']) if (opt[flag.slice(2)]) args.push(flag)
    const r = spawnSync(process.execPath, args, { encoding: 'utf8' })
    if (r.stdout) process.stdout.write(r.stdout)
    if (r.stderr) process.stderr.write(r.stderr)
    process.exitCode = r.status ?? 1
  } else if (sub === 'usable') {
    const u = usableView(root, { all: opt.all === true, type: opt.type ?? null, theme: opt.theme ?? null })
    if (opt.json) console.log(JSON.stringify(u, null, 1))
    else if (u.items) console.log(asText(u))
    else console.log(`model revision ${u.revision}: ${u.total} usable values\n  by type: ${Object.entries(u.by_type).map(([k, n]) => `${k} ${n}`).join(', ')}\n  by usage: ${Object.entries(u.by_usage).map(([k, n]) => `${k} ${n}`).join(', ')}\n${u.hint}`)
  } else if (sub === 'get') {
    if (!pos[0]) usage('model get needs a path, for example person/contact.email or achievement/example-evaluation#golden-set')
    const r = get(root, pos[0])
    console.log(JSON.stringify(r, null, 1))
    if (!r.ok) process.exit(1)
  } else if (sub === 'find') {
    if (!opt.theme && !opt.skill) usage('model find needs --theme and/or --skill')
    const r = findDetails(root, { theme: opt.theme ?? null, skill: opt.skill ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.details.length} details${opt.theme ? ` with theme ${opt.theme}` : ''}${opt.skill ? ` using ${opt.skill}` : ''}:`)
    for (const d of r.details) console.log(`${d.path}${d.measured ? ' [measured]' : ''}${d.in_production ? ' [in production]' : ''}${d.usage !== 'usable' ? ` [${d.usage}]` : ''}
  ${d.text}`)
  } else if (sub === 'cited-by') {
    if (!pos[0]) usage('model cited-by needs a path')
    const r = cited(root, pos[0])
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(r.files.length ? r.files.map((x) => `${x.file}${x.sent ? ' (sent)' : ''}`).join('\n') : `no file cites ${pos[0]}`)
  } else if (sub === 'lease') {
    const action = pos[0] ?? 'status'
    if (action === 'status') {
      const lease = leaseShow(root)
      if (opt.json) { console.log(JSON.stringify({ lease, file: paths(root).modelSources + '/LEASE.json' }, null, 1)); return }
      console.log(asLeaseText(lease, root))
      return
    }
    if (action === 'acquire') {
      if (!opt.by) usage('model lease acquire needs --by <name>')
      const lease = refused(() => leaseAcquire(root, { holder: opt.by, model: opt.model ?? 'unknown', ttlMinutes: opt.ttl ? Number(opt.ttl) : 60 }))
      if (opt.json) { console.log(JSON.stringify(lease, null, 1)); return }
      console.log(asLeaseText(lease, root))
      return
    }
    if (action === 'release') {
      if (!opt.by) usage('model lease release needs --by <name>')
      const r = refused(() => leaseRelease(root, { holder: opt.by }))
      if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
      console.log(r.released ? 'model lease released' : 'no model lease to release')
      return
    }
    usage('model lease takes status, acquire or release')
  } else if (sub === 'set') {
    const value = opt['value-json'] !== undefined ? JSON.parse(opt['value-json']) : pos[1]
    if (!pos[0] || (value === undefined && !opt.usage && !opt.status && !opt['usage-note'])) usage('model set needs <path> and either a value (or --value-json), or --usage, --status or --usage-note to correct only the meta, with --source "<the owner\'s words>" or --source-id, and --why')
    const expect = opt['expect-json'] !== undefined ? JSON.parse(opt['expect-json']) : opt.expect
    const r = withLease(root, opt, () => modelSet(root, { path: pos[0], value, expect, source: opt.source ?? null, sourceId: opt['source-id'] ?? null, sourceName: opt['source-name'] ?? null, why: opt.why, status: opt.status ?? null, usage: opt.usage ?? null, usageNote: opt['usage-note'] ?? null, dryRun: dry(opt) }), dry(opt))
    printModelChange(r, opt)
  } else if (sub === 'history') {
    if (!pos[0]) usage('model history needs <path>, --on YYYY-MM-DD, --was and --now, --source or --source-id, and --why')
    const was = opt['was-json'] !== undefined ? JSON.parse(opt['was-json']) : opt.was
    const now = opt['now-json'] !== undefined ? JSON.parse(opt['now-json']) : opt.now
    const r = withLease(root, opt, () => modelHistory(root, { path: pos[0], on: opt.on, was, now, source: opt.source ?? null, sourceId: opt['source-id'] ?? null, sourceName: opt['source-name'] ?? null, why: opt.why, dryRun: dry(opt) }), dry(opt))
    printModelChange(r, opt)
  } else if (sub === 'add') {
    if (!pos[0] || (!opt.values && !opt['values-file'])) usage('model add needs <type/slug>, --values \'<json>\' or --values-file, --source or --source-id, and --why')
    const values = JSON.parse(opt['values-file'] ? readFileSync(opt['values-file'], 'utf8') : opt.values)
    let r
    try { r = withLease(root, opt, () => modelAdd(root, { id: pos[0], values, source: opt.source ?? null, sourceId: opt['source-id'] ?? null, sourceName: opt['source-name'] ?? null, why: opt.why, status: opt.status, usage: opt.usage, dryRun: dry(opt) }), dry(opt)) } catch (err) { r = { ok: false, error: err.message } }
    printModelChange(r, opt)
  } else if (sub === 'migrate') {
    const r = withLease(root, opt, () => modelMigrate(root, { check: opt.check === true, dryRun: dry(opt) }), opt.check === true || dry(opt))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1) }
    if (r.check) {
      console.log(r.needs_migration ? `the model needs migration: ${r.from ?? 'no source schema'} -> ${r.to}${r.built !== r.to.replace('sources/', '') ? ` (built file ${r.built ?? 'missing'})` : ''}; run hj model migrate` : `the model is at ${r.to}; no migration needed`)
      process.exit(r.ok ? 0 : 1)
    }
    if (!r.ok) { console.error(r.error); process.exit(1) }
    if (r.dry_run) console.log(`dry run: would migrate ${r.from_schema ?? 'no source schema'} to ${r.to_schema}; nothing written`)
    else console.log(r.migrated ? `migrated the model to ${r.to_schema}, revision ${r.revision}` : `the model is at ${r.to_schema}, revision ${r.revision}`)
  } else if (sub === 'rename' || sub === 'merge') {
    const what = sub === 'rename' ? ['old', 'new'] : ['from', 'into']
    if (!pos[0] || !pos[1] || !opt.why) usage(`model ${sub} needs <${what[0]}> <${what[1]}> --why <text>`)
    const r = withLease(root, opt, () => sub === 'rename'
      ? modelRename(root, { from: pos[0], to: pos[1], why: opt.why, dryRun: dry(opt) })
      : modelMerge(root, { from: pos[0], into: pos[1], why: opt.why, dryRun: dry(opt) }), dry(opt))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    if (!r.ok) { console.error(r.error); process.exit(1) }
    const did = sub === 'rename' ? `renamed ${r.from} to ${r.to}` : `merged ${r.from} into ${r.into}`
    console.log(r.dry_run ? `dry run: would have ${did}; nothing written` : `${did}: ${r.citations.length} file${r.citations.length === 1 ? '' : 's'} rewritten, ${r.objects_changed} object${r.objects_changed === 1 ? '' : 's'} changed, model revision ${r.revision}`)
  } else if (sub === 'view') {
    const r = refused(() => viewModel(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`the model at revision ${r.revision}`)
    for (const s of r.sections) {
      console.log(`\n${s.title} (${s.state}): ${s.why}`)
      if (!s.facts.length) console.log('  nothing here yet')
      for (const f of s.facts) console.log(`  ${f.label}: ${f.display}${f.usage !== 'usable' ? ` [${f.meaning}]` : ''}`)
    }
  } else if (sub === 'audit') {
    const r = refused(() => modelAudit(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1) }
    console.log(asAuditText(r))
    if (!r.ok) process.exit(1)
  } else if (sub === 'check') {
    const r = modelCheck(root, { strict: opt.strict === true })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1) }
    if (r.ok) {
      console.log(`the model is sound: revision ${r.status.revision}, ${r.status.objects} objects, ${r.status.names} names`)
      for (const w of r.warnings) console.log(`  legacy: ${w}`)
    } else {
      console.error(`model: ${r.problems.length} problem${r.problems.length === 1 ? '' : 's'}:`)
      for (const p of r.problems) console.error(`  ${p}`)
      for (const w of r.warnings) console.error(`  legacy: ${w}`)
      process.exit(1)
    }
  } else if (sub === 'status') {
    const r = modelStatus(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); process.exit(r.ok ? 0 : 1) }
    console.log(`model revision ${r.revision}: ${r.objects} objects, ${r.names} names, ${r.legacy} legacy id${r.legacy === 1 ? '' : 's'}`)
    console.log(`  by type: ${Object.entries(r.by_type).map(([k, n]) => `${k} ${n}`).join(', ')}`)
    if (r.blocks) console.log(`  blocks: ${r.blocks.rich} rich, ${r.blocks.thin} thin, ${r.blocks.empty} empty (hj model audit)`)
    if (r.lease) console.log(`  lease: ${r.lease.holder} (${r.lease.model ?? 'unknown'}) until ${r.lease.expires}`)
    console.log(`  built file: ${r.built_matches ? 'matches the objects' : 'differs; run hj model build'}`)
    if (r.problems?.length) { for (const p of r.problems) console.error(`  ${p}`); process.exit(1) }
  } else if (sub === 'names') {
    const r = withLease(root, opt, () => modelNames(root, { write: opt.write === true, dryRun: dry(opt) }), !opt.write || dry(opt))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.dry_run ? 'dry run: would write' : r.written ? 'wrote' : 'registry'} ${r.file}${r.changed ? ' (changed)' : ' (in step with the objects)'}`)
    for (const [id, e] of Object.entries(r.names.names)) console.log(`  ${id}${e.legacy ? ' (legacy)' : ''}: ${e.key} -> ${e.canonical}${e.aliases?.length ? ` [${e.aliases.join(', ')}]` : ''}`)
  } else usage(`unknown model command "${sub ?? ''}"`)
}

function withLease(root, opt, fn, skip = false) {
  if (skip) return fn()
  const holder = opt.by ?? writerName('hj CLI')
  setWriter(holder)
  const lease = refused(() => leaseAcquire(root, { holder, model: opt.model ?? 'unknown', ttlMinutes: opt.ttl ? Number(opt.ttl) : 60 }))
  const release = () => { try { leaseRelease(root, { holder }) } catch { /* the write already reported */ } }
  // refused() exits the process, and process.exit skips finally: release before any exit (028 review B1).
  let r
  try { r = fn() } catch (err) { release(); console.error(err.message); process.exit(1) }
  release()
  return r
}

function printModelChange(r, opt) {
  if (opt.json) console.log(JSON.stringify(r, null, 1))
  else if (!r.ok) console.error(r.error)
  else {
    const what = r.meta_only
      ? `${r.path} ${r.default_meta ? 'default meta' : 'meta'}: usage ${r.usage_was ?? 'unset'} -> ${r.usage ?? 'unset'}${r.usage_note ? `; note "${r.usage_note}"` : ''}${r.status ? `; status ${r.status}` : ''} (value unchanged)`
      : r.history_entry
        ? `${r.path} history: ${r.on} ${JSON.stringify(r.was)} -> ${JSON.stringify(r.now)} (value unchanged)`
        : r.path ? `${r.path} ${JSON.stringify(r.was)} -> ${JSON.stringify(r.now)}` : `added ${r.id}`
    console.log(`${r.dry_run ? 'dry run: the change builds cleanly; nothing written' : `model revision ${r.revision}`}: ${what} (source ${r.source}${r.source_written ? ', new' : ''})`)
    if (r.cited_by) console.log(r.cited_by.length ? `files that cite ${r.path}:\n${r.cited_by.map((c) => `  ${c.file}${c.sent ? ' (sent: already out, cannot change)' : ''}`).join('\n')}` : `no file cites ${r.path}`)
  }
  process.exit(r.ok ? 0 : 1)
}

function cvCmd(sub, argv) {
  if (sub !== 'edit') usage(`unknown cv command "${sub ?? ''}"`)
  const name = argv[0]
  const pairs = []
  let dryRun = process.env.HJ_DRY_RUN === '1', json = false
  for (let i = 1; i < argv.length; i++) {
    if (argv[i] === '--replace') { if (argv[i + 2] === undefined) usage('--replace needs "<old>" "<new>"'); pairs.push([argv[i + 1], argv[i + 2]]); i += 2 }
    else if (argv[i] === '--dry-run') dryRun = true
    else if (argv[i] === '--json') json = true
    else usage(`cv edit: unknown argument ${argv[i]}`)
  }
  const r = cvEdit(findRoot(), name, pairs, { dryRun })
  if (json) console.log(JSON.stringify(r, null, 1))
  else if (r.ok) console.log(`${r.dry_run ? 'dry run: ' : ''}${r.file}: ${r.replaced} replacement${r.replaced === 1 ? '' : 's'}, lint clean${r.dry_run ? '; nothing written' : ''}`)
  else console.error(r.error)
  process.exit(r.ok ? 0 : 1)
}

/** A JSON list of field objects from --fields-file, or none. */
function fieldList(opt) {
  if (!opt['fields-file']) return []
  const list = JSON.parse(readFileSync(opt['fields-file'], 'utf8').replace(/^﻿/, ''))
  if (!Array.isArray(list)) { console.error('--fields-file must hold a JSON list of fields'); process.exit(2) }
  return list
}

// Plan 012.6: a refusal is one plain message and exit 1, never a stack trace.
const refused = (fn) => { try { return fn() } catch (err) { console.error(err.message); process.exit(1) } }

function siteCmd(sub, { pos, opt }) {
  if (sub === 'find') {
    // Plan 021: the registry is shared code, so a skill asks for a site by name instead of reading a file.
    const root = findRoot()
    const host = pos[0] ?? null
    if (!host && !opt.platform) usage('site find needs a host or URL, or --platform <platform>')
    const r = findSite(root, { host, platform: opt.platform ?? null })
    console.log(opt.json ? JSON.stringify(r, null, 1) : asSiteText(r))
    return
  }
  if (sub !== 'set') usage(`unknown site command "${sub ?? ''}"`)
  const name = opt.platform ? null : pos[0]
  const sets = opt.platform ? pos : pos.slice(1)
  if (!opt.platform && !name) usage('site set needs an employer name, or --platform <platform>')
  if (!sets.length && !opt.add) usage('site set needs at least one key=value')
  const r = refused(() => siteSet(findRoot(), { name, platform: opt.platform, sets, add: opt.add ?? null, dryRun: dry(opt) }))
  if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
  console.log(`${r.dry_run ? 'dry run: ' : ''}${r.added ? 'added' : 'changed'} ${r.entry} in ${r.file}${r.dry_run ? ' (nothing written)' : ''}`)
  const short = (v) => { const t = JSON.stringify(v); return t.length > 90 ? `${t.slice(0, 40)} ... ${t.slice(-40)}` : t }
  for (const c of r.changed) console.log(`  ${c.key}: ${short(c.from)} -> ${short(c.to)}`)
}

// Plan 013 slice 1: the network's people and their steps.
function holdCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'list') {
    const l = listHolds(root)
    console.log(opt.json ? JSON.stringify(l, null, 1) : asHoldList(l))
    return
  }
  if (sub !== 'set' && sub !== 'lift') usage(`unknown bin (hold) command "${sub ?? ''}"`)
  if (!opt.reason || !opt.by || !opt.model) usage('hold set|lift needs --reason (the owner\'s words), --by and --model')
  const args = { ids: pos, company: opt.company ?? null, reason: opt.reason, by: opt.by, model: opt.model, dryRun: dry(opt) }
  try {
    if (sub === 'set') {
      if (opt.by === 'agent' && opt['owner-directed'] !== true) usage('hold set by an agent needs --owner-directed (the owner\'s words) or job_aside with a case, reason and auditor record')
      const r = setHold(root, { ...args, until: opt.until })
      console.log(`${r.dry_run ? 'dry run: would bin' : 'binned'} ${r.held.length}${r.held.length ? `: ${r.held.join(', ')}` : ''}`)
      for (const x of r.skipped) console.log(`  left as it is: ${x.id} (${x.why})`)
    } else {
      const r = liftHold(root, args)
      console.log(`${r.dry_run ? 'dry run: would lift' : 'lifted'} ${r.lifted.length}: ${r.lifted.join(', ')}`)
    }
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 014 S2: agency branches as records. The call sheet moves into campaign/network/agencies.json; the owner calls,
// and the reason and short script come from the record.
function agencyCmd(sub, { pos, opt }) {
  const root = findRoot()
  try {
    if (sub === 'list') {
      const d = loadAgencies(root)
      console.log(opt.json ? JSON.stringify(d.branches, null, 1) : asAgencyList(d))
      return
    }
    if (sub === 'import-chrome') {
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('cred import-chrome reads Chrome saved passwords, so it needs a terminal; an agent cannot import passwords')
      const hostArg = Array.isArray(opt.host) ? opt.host[0] : opt.host
      const out = importChromeLogins({ bankPath: defaultBankPath(), chromeDir: opt['chrome-dir'] || undefined, host: hostArg || null, login: opt.login || null, dryRun: opt['dry-run'] === true })
      if (json) { console.log(JSON.stringify(out, null, 2)); return }
      if (!out.found) { console.log('No matching saved logins were found in Chrome.'); return }
      const verb = out.dry_run ? 'would update' : 'updated'
      const addVerb = out.dry_run ? 'would add' : 'added'
      console.log(`Chrome logins: ${out.found} found, ${out.updated} ${verb}, ${out.added} ${addVerb}. Passwords are not shown and are not in any log.`)
      for (const e of out.entries) console.log(`${e.action === 'update' ? verb : addVerb} ${maskOf(e.name)}  ${e.host}${e.login ? ` · login ${e.login}` : ''}`)
      return
    }
    if (sub === 'show') {
      if (!pos[0]) usage('agency show needs a branch id; hj agency list names them')
      const d = loadAgencies(root)
      const b = d.branches.find((x) => x.id === pos[0])
      if (!b) { console.error(`hj agency show: no branch "${pos[0]}" in ${d.file}`); process.exit(1) }
      console.log(opt.json ? JSON.stringify(b, null, 1) : asAgencyShow(b, d.person))
      return
    }
    if (sub === 'due') {
      const d = loadAgencies(root)
      const due = dueCalls(d, { now: new Date() })
      console.log(opt.json ? JSON.stringify(due, null, 1) : asAgencyDue(due))
      return
    }
    if (sub === 'add') {
      if (!opt.agency || !opt.branch || !opt.phone) usage('agency add needs --agency, --branch and --phone')
      const r = addBranch(root, { agency: opt.agency, branch: opt.branch, phone: opt.phone, email: opt.email ?? null, desks: opt.desks, checkedUrl: opt['checked-url'] ?? null, checkedAt: opt['checked-at'] ?? null, putForward: opt['put-forward'] ?? [], dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would add' : 'added'} ${r.id}: ${r.branch.agency} ${r.branch.branch}, ${r.branch.phone}${r.dry_run ? ' (nothing written)' : ''}`)
      return
    }
    if (sub === 'call') {
      if (!pos[0] || !opt.said) usage('agency call needs <id> --said "<what was said>"')
      const r = recordCall(root, pos[0], { date: opt.date, answeredBy: opt['answered-by'], said: opt.said, nextStep: opt.next, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would record' : 'recorded'} a call for ${r.id} on ${r.call.date}: ${r.call.said}`)
      return
    }
    if (sub === 'register') {
      if (!pos[0] || !opt.status) usage('agency register needs <id> --status none|started|registered')
      const r = setRegistration(root, pos[0], { status: opt.status, account: opt.account, step: opt.step, documentsAsked: opt.documents, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would set' : 'set'} ${r.id} registration to ${r.registration.status}${r.registration.step ? ` (${r.registration.step})` : ''}`)
      return
    }
    if (sub === 'reminders') {
      if (!opt.on && !opt.off) usage('agency reminders needs --on or --off [--call-after <working days>] [--reply-after <working days>]')
      const r = setReminders(root, { on: Boolean(opt.on), callAfter: opt['call-after'], replyAfter: opt['reply-after'], dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would turn' : 'turned'} call reminders ${r.reminders.on ? 'on' : 'off'}${r.reminders.on && r.reminders.call_after_working_days ? `, a call every ${r.reminders.call_after_working_days} working days` : ''}`)
      return
    }
    usage(`unknown agency command "${sub ?? ''}"`)
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 017k: operations. A run that writes records itself in the day's work log as op_run, with its caller.
async function opCmd(sub, { pos, opt }) {
  const root = findRoot()
  const say = (r, text) => console.log(opt.json ? JSON.stringify(r, null, 1) : text)
  try {
    if (sub === 'list') { const ops = listOps(); say({ ops }, ops.map((o) => `${o.name.padEnd(18)} ${o.kind.padEnd(8)} ${o.label}: ${o.does}`).join('\n')); return }
    const name = pos[0]
    const value = opt['value-json'] !== undefined ? JSON.parse(opt['value-json']) : opt.value
    const expect = opt['expect-json'] !== undefined ? JSON.parse(opt['expect-json']) : opt.expect
    const ids = opt['ids-json'] !== undefined
      ? JSON.parse(opt['ids-json'])
      : opt.ids !== undefined ? String(opt.ids).split(',').map((s) => s.trim()).filter(Boolean) : undefined
    const args = {
      ...(opt.app ? { app_id: opt.app } : {}),
      ...(opt['contact-id'] ? { contact_id: opt['contact-id'] } : {}),
      ...(opt.key ? { key: opt.key } : {}),
      ...(opt.path ? { path: opt.path } : {}),
      ...(value !== undefined ? { value } : {}),
      ...(expect !== undefined ? { expect } : {}),
      ...(opt.words ? { words: opt.words } : {}),
      ...(opt.gate ? { gate: opt.gate } : {}),
      ...(opt.check ? { check: opt.check } : {}),
      ...(opt.name ? { name: opt.name } : {}),
      ...(opt.tool ? { tool: opt.tool } : {}),
      ...(opt.group ? { group: opt.group } : {}),
      ...(opt.aim ? { aim: opt.aim } : {}),
      ...(opt['branches-json'] !== undefined ? { branches: JSON.parse(opt['branches-json']) } : {}),
      ...(opt.profile ? { profile: opt.profile } : {}),
      ...(opt.why ? { why: opt.why } : {}),
      ...(opt.quote ? { quote: opt.quote } : {}),
      ...(opt.text !== undefined ? { text: opt.text } : {}),
      ...(opt.ask ? { ask: opt.ask } : {}),
      ...(opt.id ? { id: opt.id } : {}),
      ...(opt.index !== undefined ? { index: Number(opt.index) } : {}),
      ...(opt.agree ? { agree: opt.agree === 'yes' || opt.agree === 'true' } : {}),
      ...(opt.reason ? { reason: opt.reason } : {}),
      ...(opt.paper ? { paper: opt.paper } : {}),
      ...(opt['by-date'] ? { by_date: opt['by-date'] } : {}),
      ...(opt.label ? { label: opt.label } : {}),
      ...(opt.title ? { title: opt.title } : {}),
      ...(opt.source ? { source: opt.source } : {}),
      ...(opt['go-json'] !== undefined ? { go: JSON.parse(opt['go-json']) } : {}),
      ...(ids !== undefined ? { ids } : {}),
    }
    if (sub === 'plan') { const r = planOp(root, name, args); say(r, r.kind === 'task' ? `${r.title}\nresult: ${r.result}${r.exists ? ' (exists)' : ''}\n\n${r.prompt}` : r.says); return }
    if (sub === 'run') {
      const r = await runOp(root, name, args, { by: opt.by, model: opt.model, dryRun: dry(opt) })
      if (r.wrote) recordWrite(root, { tool: 'op_run', args: { name, ...args, by: opt.by, model: opt.model }, result: r, client: opt.client ?? 'hj op (command line)' })
      const undoArg = r.app_id ? `--app ${r.app_id}` : r.id ? `--id ${r.id}` : Array.isArray(r.ids) ? `--ids ${r.ids.join(',')}` : ''
      say(r, r.kind === 'task' ? `${r.title}: a task for Hax, nothing written.\n\n${r.prompt}` : `${r.dry_run ? 'dry run: would do: ' : ''}${r.said}${r.undo ? ` (undo: hj op run ${r.undo}${undoArg ? ` ${undoArg}` : ''})` : ''}`)
      return
    }
    usage(`unknown op command "${sub ?? ''}"`)
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 033 Needs you. Read needs no arguments; `tell` posts one of Hax's own notes through the board contract.
// Plan 047: the stale pass. A read by default; settle and undo are checked writes that record themselves.
function staleCmd({ pos, opt }) {
  const root = findRoot()
  try {
    if (pos[0] === 'settle' || pos[0] === 'undo') {
      const tool = pos[0] === 'settle' ? 'stale_settle' : 'stale_undo'
      const r = pos[0] === 'settle'
        ? settleStale(root, { id: opt.id, why: opt.why, by: 'owner', dryRun: dry(opt) })
        : unsettleStale(root, { id: opt.id, by: 'owner', dryRun: dry(opt) })
      if (r.wrote) recordWrite(root, { tool, args: { id: opt.id, ...(opt.why ? { why: opt.why } : {}) }, result: r, client: 'hj stale (command line)' })
      console.log(opt.json ? JSON.stringify(r, null, 2) : `${r.dry_run ? 'dry run: ' : ''}${r.said}`)
      return
    }
    if (pos.length) usage(`unknown stale command "${pos[0]}"`)
    const r = staleFindings(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(r.findings.length ? `Out of date on Needs you (${r.findings.length} of ${r.checked}):\n` + r.findings.map((f) => `  ${f.id}\n    ${f.title}\n    ${f.say}`).join('\n') : `Nothing on Needs you is out of date (${r.checked} checked).`)
  } catch (err) { console.error(`hj stale: ${err.message}`); process.exit(1) }
}

function foryouCmd({ pos, opt }) {
  const root = findRoot()
  try {
    if (pos[0] === 'tell') {
      const r = foryouTell(root, { text: opt.text, app_id: opt.app ?? null, place: opt.place ?? null, dryRun: dry(opt) })
      if (r.wrote) recordWrite(root, { tool: 'foryou_tell', args: { text: opt.text, app_id: opt.app ?? null, place: opt.place ?? null }, result: r, client: 'hj foryou (command line)' })
      console.log(opt.json ? JSON.stringify(r, null, 2) : `${r.dry_run ? 'dry run: would add' : 'added'} ${r.id}: ${r.text}${r.go ? ` (${r.go.place}${r.go.app_id ? ` ${r.go.app_id}` : ''})` : ''}`)
      return
    }
    if (pos[0] === 'headline') {
      let actions = []
      if (opt.actions) { try { actions = JSON.parse(opt.actions) } catch { usage('--actions must be JSON: [{"kind":"need","label":"Look at it"}]') } }
      const r = writeHeadline(root, { headline: opt.headline, line: opt.line ?? '', about: opt.about, actions, model: opt.model ?? null, dryRun: dry(opt) })
      if (r.wrote) recordWrite(root, { tool: 'foryou_headline', args: { headline: opt.headline, line: opt.line ?? '', about: opt.about, actions }, result: r, client: 'hj foryou (command line)' })
      console.log(opt.json ? JSON.stringify(r, null, 2) : `${r.dry_run ? 'dry run: would write' : 'wrote'} the For you headline: ${r.headline}`)
      return
    }
    if (pos.length) usage(`unknown foryou command "${pos[0]}"`)
    if (opt.truth === true || opt.truth === 'on' || opt.truth === 'true') {
      const r = foryou(root, { truth: true })
      if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
      console.log(`${truthSummary(r.truth)}\n${asForyouText({ ...r, needs: r.truth.needs })}`)
      return
    }
    const r = foryou(root)
    console.log(opt.json ? JSON.stringify(r, null, 2) : asForyouText(r))
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 032 S3: the morning, built once at the fixed hour and read with its needs checked live.
function morningCmd({ pos, opt }) {
  const json = opt.json === true
  try {
    const root = findRoot()
    if (pos[0] === 'build') {
      if (pos.length > 1) usage('morning build takes no arguments beyond --at, --dry-run and --json')
      const r = buildMorning(root, { at: opt.at, dryRun: dry(opt) })
      if (json) { console.log(JSON.stringify(r, null, 2)); return }
      console.log(r.dry_run ? `dry run: would build morning ${r.id} (${r.file}); nothing written` : `built morning ${r.id}: ${r.file}`)
      return
    }
    if (pos.length) usage(`unknown morning command "${pos[0]}"`)
    const r = readMorning(root, { id: opt.id ?? null })
    if (json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asMorningText(r))
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 032 S4: Jobs. One read for the watch strip, the stage tabs and one tab's rows; nothing written.
function jobsCmd({ opt }) {
  const json = opt.json === true
  try {
    const root = findRoot()
    const now = opt.now === undefined ? undefined : new Date(opt.now)
    if (now && Number.isNaN(now.getTime())) throw new Error(`hj jobs: --now "${opt.now}" is not a time like 2026-12-14T09:20:00Z`)
    const r = readJobs(root, { tab: opt.tab ?? null, now })
    if (json) { console.log(JSON.stringify(r, null, 2)); return }
    const w = r.watch
    const read = [w.read.boards ? `${w.read.boards} boards` : null, w.read.sites ? `${w.read.sites} sites` : null, w.read.notices ? `${w.read.notices} notices` : null].filter(Boolean).join(', ') || 'nothing read yet'
    console.log(`Jobs, ${r.at}. Watch: last looked ${w.last_run_when ?? 'never'} (${read}); found ${w.found}; next look ${w.next_run_when ?? '?'}.`)
    console.log(r.tabs.map((t) => `${t.label} ${t.count}`).join(' · '))
    if (r.rows) {
      if (!r.rows.length) console.log('No role in that tab.')
      for (const row of r.rows) console.log(`  ${row.app_id}  ${row.company ?? ''}${row.role ? `, ${row.role}` : ''}  [${row.stage_label}]  ${row.answer ?? ''}`)
    }
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 053b slice 6a: the Workshop's live bench.
function workshopCmd({ opt }) {
  const json = opt.json === true
  try {
    const root = findRoot()
    const now = opt.now === undefined ? undefined : new Date(opt.now)
    if (now && Number.isNaN(now.getTime())) throw new Error(`hj workshop: --now "${opt.now}" is not a time like 2026-12-14T09:20:00Z`)
    const r = workshopView(root, { ...(now ? { now } : {}) })
    console.log(json ? JSON.stringify(r, null, 2) : asWorkshopText(r))
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 033 stream B: the For you hub's recent items (timeline events and watch runs of the last 14 days).
function hubCmd({ opt }) {
  const json = opt.json === true
  try {
    const root = findRoot()
    const now = opt.now === undefined ? undefined : new Date(opt.now)
    if (now && Number.isNaN(now.getTime())) throw new Error(`hj hub: --now "${opt.now}" is not a time like 2026-12-14T09:20:00Z`)
    const r = readHub(root, { now })
    console.log(json ? JSON.stringify(r, null, 2) : asHubText(r))
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}



// Plan 042 S9: run one wake tick or the small worker loop. Only watch and read handlers are wired; it never submits,
// sends or signs in. The background login service is installed only when the owner asks.
function runWatchForWorker(root, { report = false, hax = false } = {}) {
  return (async () => {
    const started = Date.now()
    const now = new Date()
    let summary
    // Plan 048: only someone who had a watch before strategies has a general look; a strategy's own boards run as its step.
    const general = generalLook(root)
    const recipes = general === 'recipes' ? generalRecipes(root) : []
    if (general === null) {
      summary = { ok: true, source: 'none', recipes: 0, candidates: 0, errors: 0 }
    } else if (recipes.length) {
      const out = await runWatch(root, { fetchText: makeFetchText({}), dryRun: false, now, recipes, by: 'hax', model: 'deepseek-flash' })
      if (lookFailed(out)) throw new Error(LOOK_FAILED_MESSAGE)
      const inbox = out.candidates.length ? writeWatchInbox(root, out.candidates, { now, run: 'worker' }) : null
      summary = { ok: true, source: 'recipes', recipes: recipes.length, candidates: out.candidates.length, errors: out.errors.length, inbox: inbox?.day ?? null }
    } else {
      throw new Error(OLD_LISTS_MESSAGE)
    }
    if (report) {
      const r = runProactive(root, { now: new Date(), brief: 'Background watch run: read the saved watch recipes, check today\'s inbox and write a plain report.', ms: Date.now() - started })
      summary.report = r.run?.path ?? null
      summary.report_status = r.status
    }
    if (hax) {
      try {
        const { runInProfile } = await import('../../harness/dsh/haxjobs/contract/run.mjs')
        const runner = async ({ brief: b, cwd, timeoutMs }) => runInProfile({ brief: b, cwd, timeoutMs, env: { HAXJOBS_WORKSPACE: cwd } })
        const out = await runBoundedHax(root, { now: new Date(), runner })
        summary.hax = { status: out.status, ok: out.ok, report: out.run?.path ?? null, tokens: out.usage?.tokens ?? 0 }
      } catch (error) { summary.hax = { status: 'error', error: String(error?.message ?? error).slice(0, 200) } }
    }
    return summary
  })()
}
const workerHandlers = (root) => ({ strategy_look: (wake) => runStrategyLook(root, wake.payload.strategy, wake.payload.step, { fetchText: makeFetchText({}), run: wake.id }) })
async function workerCmd({ pos, opt }) {
  const sub = pos[0] ?? 'status'
  const json = opt.json === true
  const say = (obj, plain) => { if (json) console.log(JSON.stringify(obj, null, 2)); else console.log(plain ?? JSON.stringify(obj, null, 2)) }
  try {
    const root = findRoot()
    if (sub === 'status') {
      const state = readWorkerState(root)
      const counts = (() => { try { return queueCounts(root) } catch { return null } })()
      say({ worker: state, queue: counts }, `Worker: last run ${state.last_at ?? 'never'}${state.last_ok === false ? ` (failed: ${state.last_error ?? 'unknown'})` : ''}; ${counts?.pending ?? 0} pending, ${counts?.running ?? 0} running, ${counts?.done ?? 0} done wake(s).`); return process.exit(0)
    }
    if (sub === 'tick') {
      const report = opt.report === 'on' || opt.report === true
      const out = await tickWakeWorker(root, { now: new Date(), handlers: workerHandlers(root), runWatch: () => runWatchForWorker(root, { report, hax: opt.hax === 'on' }), enqueueSchedule: opt.schedule !== 'off' && opt.schedule !== false })
      say(out, out.busy ? 'Another worker is busy with a wake.' : !out.claimed ? 'No wake is due.' : out.state === 'done' ? `Ran ${out.claimed.kind} wake ${out.claimed.id}.` : `Wake ${out.claimed.id} ${out.state}${out.error ? `: ${out.error}` : ''}.`); return process.exit(0)
    }
    if (sub === 'unit') {
      const here = new URL('..', import.meta.url).pathname
      const planned = planWorkerInstall({ home: process.env.HOME || homedir(), code: resolvePath(here, '..'), node: process.execPath, haxjobsHome: process.env.HAXJOBS_HOME || null, root, write: opt.write === true || opt.write === 'true' || opt.write === 'on' })
      return say(planned, `Worker unit path: ${planned.path}${planned.written ? ' (written)' : ' (not written)'}\n\n${planned.unit}`)
    }
    if (sub === 'run') {
      const ms = Math.max(5000, Number(opt.interval ?? 60000))
      const report = opt.report === 'on' || opt.report === true
      const stop = startWakeWorkerLoop(root, { intervalMs: ms, now: () => new Date(), handlers: workerHandlers(root), runWatch: () => runWatchForWorker(root, { report, hax: opt.hax === 'on' }), log: (m, e) => console.warn(m, e?.message ?? e ?? ''), unref: false })
      const end = () => { stop(); process.exit(0) }
      process.on('SIGINT', end); process.on('SIGTERM', end)
      console.log(`HaxJobs worker is watching the wake queue every ${Math.round(ms / 1000)}s. It only looks and reads; it never submits, sends or signs in.`)
      return
    }
    usage('worker status | tick [--schedule on|off] [--report on] [--hax on] [--json] | unit [--write] | run [--interval 60000] [--report on] [--hax on]')
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}


// Plan 042 S8: one bounded report run. Hax's model work happens around it; this records tokens/time, checks the caps,
// writes a plain report and leaves a shared note. It never sends, submits or signs in.
async function metricsCmd({ opt }) {
  try {
    const root = findRoot()
    const now = new Date()
    let needs = []
    try {
      // Map the For you needs into the plain measures shape: Hax working notes count as Hax-owned; owner decisions do not.
      const HAX_SOURCES = new Set(['watch', 'reply', 'application', 'contact'])
      needs = (foryou(root, { now }).needs ?? []).map((n) => ({
        id: String(n.id), kind: String(n.kind ?? 'need'), why_owner: String(n.urgent_why ?? n.title ?? n.id),
        source: HAX_SOURCES.has(String(n.source)) ? 'hax' : 'owner',
        created_at: n.at ?? null, resolved_at: null,
        status: n.put_away === true ? 'put_away' : n.snoozed === true ? 'snoozed' : n.done ? 'done' : 'open',
        ...(n.done ? { outcome: 'done' } : {}),
      }))
    } catch { needs = [] }
    let runs = []
    try { runs = readRecipeRuns(root) } catch { runs = [] }
    let wakes = []
    try { wakes = readQueue(root) } catch { wakes = [] }
    const out = {
      at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'),
      needs: needsQuality(needs, { now }),
      sources: sourceHealth(runs, { now }),
      wakes: wakeCatchUp(wakes, { now }),
    }
    out.summary = plainSummary({ needs: out.needs, sources: out.sources, wakes: out.wakes, now })
    if (opt.json === true) return console.log(JSON.stringify(out, null, 2))
    console.log(out.summary.text ?? String(out.summary))
    return
  } catch (err) { console.error(err.message); process.exit(1) }
}

async function runCmd({ pos, opt }) {
  const sub = pos[0] ?? 'report'
  const json = opt.json === true
  const say = (obj, plain) => { if (json) console.log(JSON.stringify(obj, null, 2)); else console.log(plain ?? JSON.stringify(obj, null, 2)) }
  try {
    const root = findRoot()
    if (sub === 'start') {
      const budget = runBudget(root)
      const brief = opt.agent ? briefForAgent(root, { id: opt.agent }) : buildBoundedBrief(root, { now: new Date(), brief: opt.brief ?? DEFAULT_BRIEF, budget })
      const live = opt.live === true || opt.live === 'true' || opt.live === 'on'
      if (!live) return say({ dry_run: true, brief, budget }, `${brief}\nDry run. Nothing was spent. Run with --live true to start a real Hax session (it spends model tokens and needs the account signed in).`)
      if (dryRun(opt)) return say({ dry_run: true, brief, budget }, 'Dry run. Nothing was spent.')
      const { runInProfile } = await import('../../harness/dsh/haxjobs/contract/run.mjs')
      const runner = async ({ brief: b, cwd, timeoutMs }) => runInProfile({ brief: b, cwd, timeoutMs, env: { HAXJOBS_WORKSPACE: cwd } })
      const out = await runBoundedHax(root, { now: new Date(), brief: opt.agent ? brief : (opt.brief ?? DEFAULT_BRIEF), runner, model: opt.model ?? 'deepseek-flash' })
      if (json) return say(out)
      console.log(`Bounded run ${out.ok ? 'finished' : `stopped (${out.status})`}: ${out.run?.path ?? 'no report'}; tokens ${out.usage?.tokens ?? 0}, time ${Math.round((out.usage?.ms ?? 0) / 1000)}s.`)
      return
    }
    if (sub === 'limits') { const b = runBudget(root); return say(b, `Run limits: ${b.token_budget} tokens, ${b.time_budget_min} minutes; helpers ${b.helpers ? 'on' : 'off'}.`) }
    if (sub === 'brief') { return say({ brief: DEFAULT_BRIEF }, DEFAULT_BRIEF) }
    if (sub === 'show') { const r = readRunReport(root, pos[1] ?? opt.id); if (!r) throw new Error('no report with that run id'); return say(r, r.text) }
    if (sub === 'list') { const list = listRunReports(root, { limit: Number(opt.limit ?? 8) }); if (json) return say({ reports: list }); if (!list.length) return console.log('No run reports yet.'); for (const r of list) console.log(`  ${r.id}: ${r.title} - ${r.result || 'no result line'}`); return }
    if (sub !== 'report') usage('run report [--tokens-in N] [--tokens-out N] [--ms N] [--brief "..."] [--dry-run] [--json] | run limits | run brief | run start [--live true] [--brief "..."] | run list [--limit N] | run show <run-id>')
    const num = (k) => Number(opt[k] ?? opt[k.replace(/-([a-z])/g, (_, c) => c.toUpperCase())] ?? 0) || 0
    const dryRun = opt['dry-run'] === true || opt.dryrun === true
    const out = await runProactive(root, { now: new Date(), brief: opt.brief ?? DEFAULT_BRIEF, inputTokens: num('tokens-in'), outputTokens: num('tokens-out'), ms: num('ms'), dryRun, reportId: opt.id ?? null })
    if (json) return say(out)
    if (dryRun) return console.log(`Dry run: would write a report. Tokens ${out.usage.input_tokens + out.usage.output_tokens} of ${out.budget.token_budget}; time ${Math.round(out.usage.ms / 1000)}s of ${out.budget.time_budget_min} min.`)
    console.log(`Bounded run ${out.status === 'ok' ? 'finished' : 'stopped at a limit'}: report ${out.run.path}; ${out.report.counts.fresh_roles} new role(s), ${out.report.counts.owner_decisions} owner decision(s). Nothing was sent or submitted.`)
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 042 S2: Hax's team proposals and the person's decisions, from the terminal or an agent's shell.
async function teamCmd({ pos, opt }) {
  const json = opt.json === true
  const say = (obj, plain) => { if (json) console.log(JSON.stringify(obj, null, 2)); else console.log(plain ?? JSON.stringify(obj, null, 2)) }
  try {
    const sub = pos[0]
    const root = findRoot()
    if (!sub || sub === 'show' || sub === 'list') {
      const out = { roster: readRoster(root), agents: listAgents(root), proposals: readProposals(root, { state: 'proposed' }), changes: readChangeLog(root) }
      if (json) return say(out)
      const lines = ['Team: Hax is lead.']
      for (const a of out.agents) lines.push(`  ${a.team_name ? `${a.team_name}, ` : ''}${a.name} (${a.id}) [${a.state}] ${a.purpose}${a.owned_jobs?.length ? ` | jobs: ${a.owned_jobs.length}` : ''}`)
      if (!out.agents.length) lines.push('  No named agents. Hax alone.')
      for (const p of out.proposals.proposals) lines.push(`  Waiting proposal ${p.id}: ${p.summary} (${(p.agents ?? []).map((a) => a.name).join(', ') || p.kind})`)
      return console.log(lines.join('\n'))
    }
    if (sub === 'brief') {
      const id = pos[1] ?? opt.id
      if (!id) usage('team brief <agent-id> [--job <app_id>] [--json]')
      const brief = briefForAgent(root, { id, job: opt.job ?? null })
      return say({ schema: 'hax.agentBrief/1', agent_id: id, brief }, brief)
    }
    if (sub === 'run') {
      const id = pos[1] ?? opt.id
      if (!id) usage('team run <agent-id> [--job <app_id>] [--live true] [--json]')
      const brief = briefForAgent(root, { id, job: opt.job ?? null })
      const live = opt.live === true || opt.live === 'true' || opt.live === 'on'
      if (!live) return say({ dry_run: true, agent_id: id, brief }, `${brief}\nDry run. Nothing was spent. Run with --live true to start a bounded Hax session for this agent (it spends model tokens and needs the account signed in).`)
      const { runInProfile } = await import('../../harness/dsh/haxjobs/contract/run.mjs')
      const runner = async ({ brief: b, cwd, timeoutMs }) => runInProfile({ brief: b, cwd, timeoutMs, env: { HAXJOBS_WORKSPACE: cwd } })
      const out = await runBoundedHax(root, { now: new Date(), brief, runner, model: opt.model ?? 'deepseek-flash' })
      return say(out, `Agent run ${out.ok ? 'finished' : `stopped (${out.status})`}: ${out.run?.path ?? 'no report'}; tokens ${out.usage?.tokens ?? 0}, time ${Math.round((out.usage?.ms ?? 0) / 1000)}s.`)
    }
    if (sub === 'review') return say(teamReview(root))
    if (sub === 'propose') {
      if (AGENT !== 'hax') throw new Error('only Hax suggests agents, in the app. Ask Hax there')
      const file = opt.file ?? pos[1]
      if (!file) usage('team propose <file.json> [--json]')
      const doc = JSON.parse(readFileSync(file, 'utf8'))
      const out = suggestTeam(root, { kind: doc.kind ?? 'team', agents: doc.agents, summary: doc.summary, model: opt.model ?? doc.model })
      return say(out, out.said)
    }
    if (sub === 'accept' || sub === 'reject') {
      const id = pos[1] ?? opt.id
      if (!id) usage(`team ${sub} <proposal-id> [--why "reason"] [--json]`)
      const out = sub === 'accept' ? acceptSuggestion(root, { id, why: opt.why ?? 'Accepted from the command line.' }) : refuseSuggestion(root, { id, why: opt.why ?? 'Not now, from the command line.' })
      return say(out, sub === 'accept' ? `Accepted ${id}; the team is updated.` : `Rejected ${id}; nothing changed.`)
    }
    if (sub === 'edit') {
      const id = pos[1] ?? opt.id; const file = opt.file ?? pos[2]
      if (!id || !file) usage('team edit <agent-id> --file patch.json [--why "reason"] [--json]')
      const a = JSON.parse(readFileSync(file, 'utf8'))
      const out = editTeamAgent(root, { id, name: a.name, team_name: a.team_name, tone: a.tone, kinds: a.kinds, words: a.words, purpose: a.purpose, instructions: a.instructions, area: a.area, why: opt.why ?? a.why ?? 'Edited.' })
      return say(out, `Edited ${id}.`)
    }
    if (sub === 'state') {
      const id = pos[1] ?? opt.id; const state = pos[2] ?? opt.state
      if (!id || !state) usage('team state <agent-id> active|paused|removed [--why "reason"] [--json]')
      const out = setTeamState(root, { id, state, why: opt.why ?? `Set ${state} from the command line.` })
      return say(out, `${id} is now ${state}.`)
    }
    if (sub === 'note') {
      const id = pos[1] ?? opt.id; const text = opt.text ?? pos.slice(2).join(' ')
      if (!id || !text) usage('team note <agent-id> --text "note" [--why "reason"] [--json]')
      const out = addAgentNote(root, { id, text, who: opt.who ?? 'hax', why: opt.why ?? 'Note added.', by: 'hax' })
      return say(out, `Note added to ${id}.`)
    }
    if (sub === 'assign' || sub === 'release') {
      const id = pos[1] ?? opt.id; const job = pos[2] ?? opt.job
      if (!id || !job) usage(`team ${sub} <agent-id> <job-id> [--why "reason"] [--json]`)
      const out = sub === 'assign' ? giveJob(root, { id, job, why: opt.why ?? 'Assigned from the command line.', by: 'hax' }) : takeBackJob(root, { id, job, why: opt.why ?? 'Released from the command line.', by: 'hax' })
      return say(out, sub === 'assign' ? `${job} is now owned by ${id}.` : `${job} released from ${id}.`)
    }
    if (sub === 'record' || sub === 'note' || sub === 'handover' || sub === 'share') {
      const kind = opt.kind ?? (sub === 'note' ? 'note' : sub === 'handover' ? 'handover' : sub === 'share' ? 'source_finding' : 'note')
      const text = opt.text ?? pos.slice(1).join(' ')
      if (!text) usage('team record --kind note|handover|decision|source_finding|job_update|agent_note --text "..." [--marks agent-id,hax] [--about job-id] [--by hax] [--json]')
      const marks = typeof opt.marks === 'string' ? opt.marks.split(',').map((x) => x.trim()).filter(Boolean) : []
      // Plan 047: a handover that names a job and one agent moves (Hax) or offers (an agent) that job.
      const others = marks.filter((m) => m !== 'hax')
      if (sub === 'handover' && opt.about && (others.length === 1 || (AGENT && AGENT !== 'hax' && !others.length))) {
        const out = handOver(root, { by: AGENT ?? 'hax', to: others[0] ?? 'hax', job: opt.about, text, dryRun: opt['dry-run'] === true })
        return say(out, out.said)
      }
      const out = addTeamRecord(root, { kind, text, by: opt.by ?? 'hax', ...(opt.about ? { about: opt.about } : {}), marks, ...(opt.data ? { data: JSON.parse(opt.data) } : {}) }, { dryRun: opt['dry-run'] === true })
      return say(out, out.said ?? 'Recorded.')
    }
    if (sub === 'take') {
      const job = pos[1] ?? opt.about
      if (!job) usage('team take <job-id> [--json]')
      const out = takeJob(root, { by: AGENT ?? 'hax', job })
      return say(out, out.said)
    }
    if (sub === 'log') {
      const entries = readTeamRecord(root, { ...(opt.app ? { appId: opt.app } : {}), ...(opt.agent ? { agent: opt.agent } : {}), ...(opt.kind ? { kind: opt.kind } : {}), ...(opt.limit ? { limit: Number(opt.limit) } : { limit: 30 }) })
      if (json) return say(entries)
      if (!entries.length) return console.log('The shared team record is empty.')
      for (const e of entries) console.log(`  ${e.at} ${e.kind} by ${e.by}${e.about ? ` about ${e.about}` : ''}: ${e.text}${e.marks?.length ? ` [to ${e.marks.join(', ')}]` : ''}`)
      return
    }
    if (sub === 'inbox' || sub === 'wakes') {
      const agent = opt.agent ?? pos[1] ?? 'hax'
      const box = readTeamInbox(root, { agent })
      if (json) return say(box)
      if (!box.wakes.length) return console.log(`${agent} has no unread wake-ups.`)
      for (const w of box.wakes) console.log(`  ${w.key}: ${w.kind} ${w.message ?? ''}`)
      return
    }
    if (sub === 'ack') {
      const agent = opt.agent ?? pos[1] ?? 'hax'
      let keys = []
      if (opt.key) keys = [opt.key]
      else keys = pos.slice(opt.agent ? 1 : 2)
      if (!keys.length) keys = readTeamInbox(root, { agent }).wakes.map((w) => w.key)
      if (!keys.length) return console.log(`${agent} has no unread wake-ups to acknowledge.`)
      const out = ackWakes(root, { agent, ids: keys })
      return say(out, `Acknowledged ${out.acked?.length ?? 0} wake-up(s); ${out.already?.length ?? 0} were already read.`)
    }
    if (sub === 'counts') {
      const out = inboxCounts(root)
      return say(out, teamPlainSummary(out))
    }
    usage('team show | review | propose <file> | accept <id> | reject <id> | edit <id> --file | state <id> active|paused|removed | note <id> --text | record --text ... | log | inbox | ack | counts | assign <id> <job> | release <id> <job> [--json]')
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 032 S4: the watch inbox as JSON (the same shape the watch tower writes).
// Plan 042 S6: saved recipes the watch runs, with a plain change log, dry run and undo.
async function watchRecipeCmd(pos, opt, json) {
  const root = findRoot()
  const sub = pos[0]
  const say = (obj, plain) => { if (json) console.log(JSON.stringify(obj, null, 2)); else console.log(plain ?? JSON.stringify(obj, null, 2)) }
  if (!sub || sub === 'list') {
    const list = readRecipes(root)
    if (json) return say({ recipes: list, runs: readRecipeRuns(root).slice(-10) })
    if (!list.length) return console.log('No watch recipes yet. Hax can add one with: hj watch recipe add --file recipe.json')
    for (const r of list) console.log(`  ${r.id} v${r.version}: ${r.title} (${r.sources.length} sources, ${r.searches.length} searches)`)
    return
  }
  if (sub === 'show') {
    const r = readRecipe(root, pos[1] ?? opt.id)
    if (!r) throw new Error(`watch recipe "${pos[1] ?? opt.id}" not found`)
    return say(r, JSON.stringify(r, null, 2))
  }
  if (sub === 'add' || sub === 'update') {
    const file = opt.file ?? pos[2] ?? pos[1]
    if (!file) usage(`watch recipe ${sub} --file recipe.json [--summary "why"] [--json]`)
    const doc = JSON.parse(readFileSync(file, 'utf8'))
    const out = sub === 'add'
      ? addRecipe(root, doc, { by: 'hax', model: opt.model ?? null, summary: opt.summary ?? doc.summary })
      : updateRecipe(root, pos[1] ?? doc.id, doc, { by: 'hax', model: opt.model ?? null, summary: opt.summary ?? doc.summary })
    return say(out, sub === 'add' ? `Added recipe ${out.id} v${out.version}.` : `Updated recipe ${out.id} to v${out.version}.`)
  }
  if (sub === 'remove') {
    const id = pos[1] ?? opt.id; if (!id) usage('watch recipe remove <id> [--why] [--json]')
    const out = removeRecipe(root, id, { by: 'hax', model: opt.model ?? null, summary: opt.why })
    return say(out, `Removed recipe ${id}. Run hj watch changes to find the change id, then hj watch undo <change-id> to bring it back.`)
  }
  if (sub === 'dry-run' || sub === 'run') {
    const id = pos[1] ?? opt.id; if (!id) usage(`watch recipe ${sub} <id> --input snapshot.json [--json]`)
    const input = opt.input ? JSON.parse(readFileSync(opt.input, 'utf8')) : undefined
    const out = sub === 'dry-run' ? await dryRunRecipe(root, id, { input }) : await runRecipe(root, id, { input, now: new Date(), by: 'hax', model: opt.model ?? null })
    return say(out, `${sub === 'dry-run' ? 'Dry run' : 'Ran'} recipe ${out.recipe_id} v${out.recipe_version}: ${out.candidates?.length ?? 0} candidate(s), stopped: ${out.stopped ?? 'no'}.`)
  }
  usage('watch recipe list|show <id>|add --file|update <id> --file|remove <id>|dry-run <id> --input <file>|run <id> --input <file> [--json]')
}
function watchCmd(sub, { pos, opt }) {
  const json = opt.json === true
  try {
    if (sub === 'run') {
      return (async () => {
        const root = findRoot()
        const all = readRecipes(root)
        let recipes = all
        if (opt.recipe) recipes = all.filter((r) => r.id === opt.recipe)
        if (!recipes.length) throw new Error(opt.recipe ? `watch recipe "${opt.recipe}" not found` : 'No watch recipes are saved yet. Add one with: hj watch recipe add --file recipe.json')
        const live = opt.live === true || opt.live === 'true' || opt.live === 'on'
        if (!opt.saved && !live) usage('watch run --saved <folder> [--dry-run] [--write] [--recipe id] [--json] (or --live true for real reads)')
        const fetchText = opt.saved ? makeSavedFetchText({ baseDir: opt.saved }) : makeFetchText({})
        const dryRun = opt.write !== true
        const now = new Date()
        const out = await runWatch(root, { fetchText, dryRun, now, recipes, by: 'hax', model: opt.model ?? 'deepseek-flash' })
        let inbox = null
        if (!dryRun && out.candidates.length) inbox = writeWatchInbox(root, out.candidates, { now, run: 'manual' })
        const summary = { at: out.at, dry_run: dryRun, recipes: out.recipes.length, candidates: out.candidates.length, errors: out.errors.length, inbox: inbox ? { day: inbox.day, roles: inbox.roles?.length ?? 0 } : null }
        if (json) return console.log(JSON.stringify({ ...summary, result: out }, null, 2))
        console.log(`${dryRun ? 'Dry run' : 'Watch run'}: ${out.recipes.length} recipe(s), ${out.candidates.length} candidate(s), ${out.errors.length} error(s)${inbox ? `, inbox ${inbox.day} has ${inbox.roles?.length ?? 0} role(s)` : ''}.`)
        for (const c of out.candidates.slice(0, 10)) console.log(`  ${c.title ?? '(untitled)'}${c.employer ? ` at ${c.employer}` : ''}${c.url ? ` | ${c.url}` : ''}`)
      })()
    }
    if (sub === 'health') {
      const h = watchHealth(findRoot(), { now: new Date() })
      if (json) return console.log(JSON.stringify(h, null, 2))
      console.log(watchHealthLine(h))
      for (const s of h.sources) console.log(`  ${s.source_id} (${s.source_type}): ${s.runs} run${s.runs === 1 ? '' : 's'}, ${s.errors} error${s.errors === 1 ? '' : 's'}, ${s.empty_runs} empty, ${s.candidates} candidate${s.candidates === 1 ? '' : 's'}${s.stale ? ', stale' : ''}`)
      return
    }
    if (sub === 'import-old') {
      const out = importOldWatch(findRoot(), { now: new Date(), model: opt.model ?? 'deepseek-flash', write: opt.write === true || opt.write === 'true' || opt.write === 'on' })
      if (json) return console.log(JSON.stringify(out, null, 2))
      console.log(`${out.dry_run ? 'Dry import' : 'Import'}: ${out.drafts.length} recipe draft${out.drafts.length === 1 ? '' : 's'} from ${out.counts.careers_sites} old careers site${out.counts.careers_sites === 1 ? '' : 's'}.`)
      for (const d of out.drafts) console.log(`  draft ${d.id}: ${d.sources.length} source${d.sources.length === 1 ? '' : 's'}`)
      for (const u of out.unsupported) console.log(`  not imported: ${u.what ?? u.id} (${u.file}) - ${u.why}`)
      if (!out.dry_run) { for (const a of out.added) console.log(`  added ${a.id} v${a.version}`); for (const r of out.refused) console.log(`  refused ${r.id}: ${r.error}`) }
      if (out.dry_run) console.log('Nothing was written. Review this list, then run with --write on when ready (live is an owner gate).')
      return
    }
    if (sub === 'recipe' || sub === 'recipes') return watchRecipeCmd(sub === 'recipes' ? [] : pos, opt, json)
    if (sub === 'changes') { const list = readRecipeChanges(findRoot()); if (json) return console.log(JSON.stringify({ changes: list }, null, 2)); for (const c of list.slice(-10)) console.log(`  ${c.id} ${c.at} ${c.recipe_id} v${c.version}: ${c.summary}${c.undoable === false ? ' (not undoable)' : ''}`); if (!list.length) console.log('No watch recipe changes yet.'); return }
    if (sub === 'undo') { const id = pos[0] ?? opt.id; if (!id) usage('watch undo <change-id> [--json]'); const out = undoRecipeChange(findRoot(), id, { by: 'hax', model: opt.model ?? null }); return console.log(json ? JSON.stringify(out, null, 2) : `Undid ${id}; recipe ${out.recipe_id} is now v${out.restored?.version ?? out.entry?.version ?? '?'}.`) }
    if (sub !== 'inbox') usage(`unknown watch command "${sub ?? ''}": hj watch inbox [--day YYYY-MM-DD] [--json]; hj watch run ...; hj watch health; hj watch import-old; hj watch recipe ...; hj watch changes|undo ...`)
    if (pos.length) usage('watch inbox takes no arguments beyond --day and --json')
    const root = findRoot()
    const r = watchInboxForRead(root, { day: opt.day ?? null })
    if (json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`Watch inbox${r.day ? ` for ${r.day}` : ''}${r.run ? ` (${r.run})` : ''}: ${r.roles.length} role${r.roles.length === 1 ? '' : 's'}, read ${r.read.boards} boards, ${r.read.sites} sites, ${r.read.notices} notices.`)
    for (const role of r.roles) console.log(`  ${role.company ?? ''}${role.role ? `: ${role.role}` : ''}${role.place ? ` | ${role.place}` : ''}${role.url ? ` | ${role.url}` : ''}`)
    for (const d of r.dropped) console.log(`  dropped: ${d.count} (${d.reason})`)
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Upcoming events: the read-only view of campaign/events/upcoming.md and its matched folders.
function eventsCmd(sub, { pos, opt }) {
  const json = opt.json === true
  try {
    if (sub && sub !== 'list' && !String(sub).startsWith('--')) usage(`unknown events command "${sub}": hj events [list] [--json]`)
    if (pos.some((part) => part !== 'list')) usage('events takes no arguments beyond list and --json')
    const r = readEvents(findRoot())
    console.log(json ? JSON.stringify(r, null, 2) : asEventsText(r))
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(err.message)
    process.exit(1)
  }
}

// Plan 013.6: the owner's credentials bank. `list` is safe for any caller and never shows a value; `set`, `show`
// and `remove` need the owner's terminal, so an agent's shell cannot set, read or remove a password.
function promptHidden(label) {
  return new Promise((resolvePromise, reject) => {
    const stdin = process.stdin, stdout = process.stdout
    if (!stdin.isTTY || !stdout.isTTY) { reject(new Error('needs a terminal for the password')); return }
    stdout.write(label)
    let value = ''
    const wasRaw = stdin.isRaw
    const cleanup = () => {
      stdin.removeListener('data', onData)
      process.removeListener('SIGINT', onSig)
      try { stdin.setRawMode(!!wasRaw) } catch { /* the terminal may be gone */ }
      stdin.pause()
    }
    const finish = (err) => { cleanup(); stdout.write('\n'); if (err) reject(err); else resolvePromise(value) }
    const onData = (chunk) => {
      for (const ch of String(chunk)) {
        if (ch === '\r' || ch === '\n') { finish(null); return }
        if (ch === '\u0003') { finish(new Error('cancelled')); return }
        if (ch === '\u007f' || ch === '\b') { value = value.slice(0, -1); continue }
        if (ch === '\u001b') continue
        value += ch
      }
    }
    const onSig = () => finish(new Error('cancelled'))
    try { stdin.setRawMode(true) } catch { reject(new Error('needs a terminal for the password')); return }
    stdin.setEncoding('utf8')
    stdin.resume()
    stdin.on('data', onData)
    process.once('SIGINT', onSig)
  })
}

async function credCmd(sub, { pos, opt }) {
  const json = opt.json === true
  try {
    if (sub === 'list') {
      const entries = credentialList(readBank(defaultBankPath()))
      if (json) { console.log(JSON.stringify({ entries }, null, 2)); return }
      if (!entries.length) { console.log('No credentials saved yet. Run: hj cred set <name> --host <host>'); return }
      for (const e of entries) {
        const login = e.login ? ` · login ${e.login}` : ''
        const made = e.made === 'generated' ? 'made by HaxJobs' : 'set by owner'
        const used = e.last_used_at ? `last used ${e.last_used_at.slice(0, 10)}` : 'never used'
        console.log(`${maskOf(e.name)}  ${e.hosts.join(', ')}${login}  ${made}  ${e.created_at.slice(0, 10)}  ${used}`)
      }
      return
    }
    if (sub === 'set') {
      const name = pos[0]
      if (!name) usage('cred set needs <name> --host <host> [--host <host> ...] [--login <email>]')
      if (!isValidName(name)) throw new Error(`credential name must be lower-case letters, digits and hyphens (at most 64 characters), got "${name}"`)
      const hosts = (opt.host ?? []).flatMap((h) => String(h).split(',')).map((h) => h.trim()).filter(Boolean)
      if (!hosts.length) throw new Error('cred set needs --host <host> (the site the password is for)')
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('cred set needs a terminal to type the password; an agent cannot set a password')
      let login = typeof opt.login === 'string' && opt.login.trim() ? opt.login.trim() : null
      if (!login) {
        try {
          const r = get(findRoot(), 'person/contact.email')
          if (typeof r?.value === 'string' && r.value.trim()) login = r.value.trim()
        } catch { /* no person folder: no default login */ }
      }
      const first = await promptHidden(`Password for ${name} on ${hosts.join(', ')}: `)
      if (!first) throw new Error('an empty password is not saved')
      const again = await promptHidden('Again: ')
      if (first !== again) throw new Error('the two passwords did not match; nothing saved')
      updateBank(defaultBankPath(), (bank, now) => {
        setCredential(bank, { name, hosts, login, value: first, made: 'owner_set', now })
        return { changed: true }
      })
      console.log(`Saved ${maskOf(name)} for ${hosts.join(', ')}${login ? ` (login ${login})` : ''}. The password is not shown and is not in any log.`)
      return
    }
    if (sub === 'show') {
      const name = pos[0]
      if (!name) usage('cred show needs <name>')
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('cred show prints a password, so it needs a terminal; an agent cannot read a password')
      const bank = readBank(defaultBankPath())
      const e = bank.entries[name]
      if (!e) throw new Error(`no credential is saved for ${maskOf(name)}`)
      console.log(`${maskOf(name)}  ${e.hosts.join(', ')}${e.login ? `  login ${e.login}` : ''}`)
      console.log(e.value)
      return
    }
    if (sub === 'remove') {
      const name = pos[0]
      if (!name) usage('cred remove needs <name>')
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('cred remove needs a terminal; an agent cannot remove a password')
      let found = false
      updateBank(defaultBankPath(), (bank) => {
        found = removeCredential(bank, name)
        return { changed: found }
      })
      if (!found) throw new Error(`no credential is saved for ${maskOf(name)}`)
      console.log(`Removed ${maskOf(name)}.`)
      return
    }
    usage(`unknown cred command "${sub ?? ''}"`)
  } catch (err) {
    if (json) console.log(JSON.stringify({ error: err.message }))
    else console.error(`hj cred: ${err.message}`)
    process.exit(1)
  }
}

// Plan 013.5 G: saved roles, a bookmark or a half-filled form kept in view to come back to.
function saveCmd(cmd, { pos, opt }) {
  const root = findRoot()
  if (cmd === 'save' && pos[0] === 'list') {
    const l = listSaved(root)
    console.log(opt.json ? JSON.stringify(l, null, 1) : asSavedList(l))
    return
  }
  if (!pos.length || !opt.reason || !opt.by || !opt.model) usage(`${cmd} needs <app_id ...> --reason <words> --by agent|owner --model <id>`)
  try {
    if (cmd === 'save') {
      const r = saveRoles(root, { ids: pos, reason: opt.reason, kind: opt.kind ?? null, by_date: opt['by-date'] ?? null, url: opt.url ?? null, company: opt.company ?? null, role: opt.role ?? null, by: opt.by, model: opt.model, dryRun: dry(opt) })
      console.log(`${r.dry_run ? 'dry run: would save' : 'saved'} ${r.saved.length}: ${r.saved.join(', ')}`)
    } else {
      const r = unsaveRoles(root, { ids: pos, reason: opt.reason, by: opt.by, model: opt.model, dryRun: dry(opt) })
      console.log(`${r.dry_run ? 'dry run: would unsave' : 'unsaved'} ${r.unsaved.length}: ${r.unsaved.join(', ')}`)
    }
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 013.5 H: a public piece reaches the owner only with a passing fresh-context review (person rules 21).
function reviewCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (!pos[0]) usage(`review ${sub ?? ''} needs the draft file`)
  try {
    if (sub === 'plan') {
    const r = refused(() => proposePlan(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asPlanText(r))
    return
  }
  if (sub === 'merge') {
    if (!opt.file) usage('modelling merge needs --file <drafts.json>')
    const drafts = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^﻿/, ''))
    const selection = opt.selection ? JSON.parse(readFileSync(opt.selection, 'utf8').replace(/^﻿/, '')) : null
    const r = refused(() => mergeModellingVoices(drafts, selection))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(JSON.stringify(r, null, 2))
    return
  }
  if (sub === 'check') {
      const r = checkReview(root, pos[0])
      console.log(opt.json ? JSON.stringify(r, null, 1) : !r.public ? `${r.draft} is not a public piece; no review is needed.` : r.ready_for_owner ? `${r.draft}: reviewed and unchanged since; it may go to the owner.` : [`${r.draft}: not ready for the owner.`, ...r.problems.map((p) => `  - ${p}`)].join('\n'))
      if (!r.ready_for_owner) process.exitCode = 1
      return
    }
    if (sub !== 'record') usage(`unknown review command "${sub ?? ''}"`)
    const r = recordReview(root, { draft: pos[0], reviewer: opt.reviewer, freshContext: opt['fresh-context'] === true, reader: opt.reader, doesForHim: opt.does, readBefore: opt['read-before'], research: opt.research, verdict: opt.verdict, notes: opt.notes, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    console.log(opt.json ? JSON.stringify(r, null, 1) : r.dry_run ? `dry run: the review would be written to ${r.review}` : r.ready_for_owner ? `Recorded ${r.review}: pass; the draft may go to the owner.` : [`Recorded ${r.review}; not ready for the owner:`, ...r.problems.map((p) => `  - ${p}`)].join('\n'))
    if (!r.dry_run && !r.ready_for_owner) process.exitCode = 1
  } catch (err) { console.error(err.message); process.exit(1) }
}

// Plan 013.5 H: the monthly check of a live public profile against its last pack.
function runsCmd({ opt }) {
  const root = findRoot(), days = opt.days === undefined ? undefined : Number(opt.days)
  try {
    if (opt.chat) {
      const runs = runsOf(root, { days }).runs.filter((r) => r.chat === opt.chat)
      if (!runs.length) throw new Error(`runs: no chat "${opt.chat}" in these days`)
      console.log(opt.json ? JSON.stringify(runs, null, 1) : runs.map((r) => `${r.at.slice(0, 16).replace('T', ' ')}  ${r.minutes} min, ${r.steps} steps, ${r.calls} calls, ${r.refused} refused, ${r.ended}${r.faults.map((f) => `\n    ${f.tool}: ${f.why}`).join('')}`).join('\n'))
      return
    }
    const s = runsSummary(root, { days })
    if (opt.json) { console.log(JSON.stringify(s, null, 1)); return }
    console.log(`Since ${s.from}: ${s.chats} chats, ${s.calls} calls, ${s.refused} refused.${s.not_read ? ` ${s.not_read} chats are in a format this version cannot read.` : ''}`)
    for (const [who, t] of Object.entries(s.turns)) console.log(`  ${who}: ${t.count} turns, half under ${t.minutes_half_under} min, nine in ten under ${t.minutes_nine_in_ten_under} min, ${t.with_the_same_call_again} made the same call again`)
    if (s.never_worked.length) console.log(`Never worked: ${s.never_worked.map((t) => `${t.tool} (${t.calls} calls)`).join(', ')}`)
    if (s.faults.length) console.log('Faults that came back:')
    for (const f of s.faults) console.log(`  ${f.times} times on ${f.days} day${f.days === 1 ? '' : 's'}, last ${f.last}, worked ${f.worked_since} times since  ${f.tool}: ${f.why}`)
  } catch (err) { console.error(err.message); process.exit(1) }
}

function surfaceCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'due') {
    const r = liveChecksDue(root)
    console.log(opt.json ? JSON.stringify(r, null, 1) : r.map((x) => `${x.surface}: ${x.last_checked ? `last checked ${x.last_checked.slice(0, 10)} (${x.days_since} days ago, ${x.last_ok ? 'matched' : 'drifted'})` : 'never checked'}${x.due ? ', DUE' : ''}`).join('\n') || 'no surfaces in campaign/surfaces/live-check.json')
    return
  }
  if (sub !== 'check' || !pos[0] || !opt.live.length) usage('surface check needs <surface> --live <file> [--live <file> ...] --model <id>')
  try {
    const liveTexts = opt.live.map((f) => { if (!existsSync(f)) throw new Error(`no file ${f}`); return readFileSync(f, 'utf8') })
    const r = checkLive(root, { surface: pos[0], liveTexts, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    console.log(opt.json ? JSON.stringify(r, null, 1) : asCheckText(r))
    if (!r.ok) process.exitCode = 1
  } catch (err) { console.error(err.message); process.exit(1) }
}

// The repo map that keeps itself true (owner, 2026-12-01: "it will drift very quickly unless we set up a proper manager
// in the haxjobs system"). Intent in repo-map.json, the rest read from the code; REPO-MAP.md is written, never typed.
function instructionsCmd({ opt }) {
  const r = instructions(findRoot(), { write: Boolean(opt.write) })
  if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
  console.log(r.written ? `Wrote ${r.path} (${r.bytes} bytes).` : r.current ? `${r.path} is current.` : `${r.path} is out of date: run hj instructions --write.`)
  if (!r.current && !r.written) process.exitCode = 1
}

function mapCmd({ pos, opt }) {
  const root = findRoot()
  // Plan 021: a person folder has no repo map; the map belongs to the code, so reads fall back to the checkout.
  const at = existsSync(join(root, 'repo-map.json')) ? root : CODE_ROOT
  try {
    if (pos[0] === 'where') {
      if (!pos[1]) usage('map where needs <path>')
      const r = where(at, pos[1])
      console.log(opt.json ? JSON.stringify(r, null, 1) : asWhereText(r))
      return
    }
    if (opt.write) {
      if (at !== root) throw new Error(`map --write: ${display(root, join(root, 'repo-map.json'))} does not exist; the repo map is kept in the code checkout (${CODE_ROOT})`)
      const r = writeMap(root)
      console.log(`Wrote ${r.path}.${r.problems.length ? `\nStill to fix:\n- ${r.problems.join('\n- ')}` : ' No drift.'}`)
      if (r.problems.length) process.exitCode = 1
      return
    }
    if (pos[0] && pos[0] !== 'check') usage(`unknown map command "${pos[0]}"`)
    const r = checkMap(at)
    console.log(opt.json ? JSON.stringify(r, null, 1) : r.ok ? 'The repo map matches the repo.' : `The repo map has drifted:\n- ${r.problems.join('\n- ')}`)
    if (!r.ok) process.exitCode = 1
  } catch (err) { console.error(err.message); process.exit(1) }
}

async function postingCmd(sub, { pos, opt }) {
  if (sub === 'save') {
    if (!pos[0]) usage('posting save needs <app_id> --url <posting url> [--file <text>]')
    if (opt.file && !existsSync(opt.file)) { console.error(`hj posting save: no ${opt.file}`); process.exit(1) }
    try {
      const r = await savePosting(findRoot(), pos[0], { url: opt.url, text: opt.file ? readFileSync(opt.file, 'utf8') : null, force: opt.force === true, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'Would save' : 'Saved'} ${r.file} (${r.chars} characters, from ${r.how}).\n  ${r.first_lines.join('\n  ')}`)
      if (!opt.json && r.seen_as?.length) console.log(`WARNING: the same posting is already saved as ${r.seen_as.join(', ')}; check hj timeline status ${r.seen_as[0]} before applying again.`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub !== 'gates') usage(`unknown posting command "${sub ?? ''}" (hj source posting checks that a posting is real)`)
  const root = findRoot()
  let file = opt.file
  if (!file) {
    if (!pos[0]) usage('posting gates needs <app_id> (its saved posting.md) or --file <posting>')
    file = join(paths(root).applications, pos[0], 'posting.md')
  }
  if (!existsSync(file)) { console.error(`hj posting gates: no ${file}`); process.exit(1) }
  const text = readFileSync(file, 'utf8')
  const r = postingGates(text, rightToWorkDates((path) => get(root, path)))
  if (opt.profile) {
    try {
      const profiles = loadProfiles(root)
      const profile = profiles.profiles.find((p) => p.id === opt.profile)
      if (!profile) throw new Error(`hj posting gates: no profile "${opt.profile}"; the profiles are ${profiles.profiles.map((p) => p.id).join(', ')}`)
      let title = postingTitle(text)
      if (pos[0]) {
        const last = readTimeline(paths(root).timeline).events.filter((e) => e.app_id === pos[0] && e.event === 'role/scored' && typeof e.role === 'string' && e.role.trim()).at(-1)
        if (last) title = last.role
      }
      r.seniority = seniorityCheck({ text, title }, loadModel(root), profile)
    } catch (err) { console.error(err.message); process.exit(1) }
  }
  console.log(opt.json ? JSON.stringify(r, null, 1) : [asGatesText(r), r.seniority ? asSeniorityText(r.seniority) : null].filter(Boolean).join('\n'))
}

function profileCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'list') {
    const l = profileList(root)
    console.log(opt.json ? JSON.stringify(l, null, 1) : asProfileList(l))
  } else if (sub === 'show') {
    if (!pos[0]) usage('profile show needs a profile id; hj profile list names them')
    const s = showProfile(root, pos[0])
    console.log(opt.json ? JSON.stringify(s, null, 1) : asProfileShow(s))
  } else if (sub === 'route') {
    if (!opt.title) usage('profile route needs --title, and --file <posting> for the posting text')
    const r = route(loadProfiles(root), { title: opt.title, text: opt.file ? readFileSync(opt.file, 'utf8') : '' })
    console.log(opt.json ? JSON.stringify(r, null, 1) : asRouteText(r))
  } else if (sub === 'gate') {
    if (!pos[0]) usage('profile gate needs a profile id, then the facts the posting gives: --hours, --rate or --salary, --contract, --licence')
    const r = gate(root, pos[0], { hours: opt.hours, rate: opt.rate, salary: opt.salary, contract: opt.contract, licence: opt.licence, site: opt.site })
    console.log(opt.json ? JSON.stringify(r, null, 1) : asGateText(r))
  } else if (sub === 'add') {
    if (!pos[0]) usage('profile add needs the profile id')
    if (!opt.file) usage('profile add needs --file <json>, the profile object: id, name, kind, covers, lead_with, cv')
    try {
      const r = addProfile(root, { id: pos[0], profile: JSON.parse(readFileSync(opt.file, 'utf8')), dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would keep' : r.added ? 'kept' : 'changed'} profile ${r.id} in ${r.file} (${r.count} profiles)`)
    } catch (err) { console.error(err.message); process.exit(1) }
  } else if (sub === 'cut') {
    if (!pos[0] || !opt.why) usage('profile cut needs the profile id and --why "<the person\'s reason>"')
    try {
      const r = cutProfile(root, { id: pos[0], why: opt.why, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would cut' : 'cut'} profile ${r.id} (${r.count} left): ${r.why}`)
    } catch (err) { console.error(err.message); process.exit(1) }
  } else if (sub === 'covers') {
    if (!pos[0]) usage('profile covers needs the profile id')
    try {
      const r = setCovers(root, { id: pos[0], remove: opt.remove ?? [], why: opt.why, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would remove' : 'removed'} ${r.removed.join(', ')} from ${r.id}; it now covers ${r.covers.join(', ')}${r.dry_run ? ' (nothing written)' : ''}`)
    } catch (err) { console.error(err.message); process.exit(1) }
  } else if (sub === 'gates') {
    try {
      const r = setGates(root, {
        minHours: Number(opt['min-hours']), minRate: Number(opt['min-rate']), zeroHour: opt['zero-hour'], licence: opt.licence,
        officeRate: opt['office-rate'] === undefined ? null : Number(opt['office-rate']), why: opt.why, dryRun: dry(opt),
      })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would set' : 'set'} the hands-on gates in ${r.file}: ${r.gates.min_hours_per_week} hours a week, ${r.gates.min_hourly_rate_gbp} an hour, zero hours ${r.gates.zero_hour_contract}, a licence ${r.gates.licence}`)
    } catch (err) { console.error(err.message); process.exit(1) }
  } else usage(`unknown profile command "${sub ?? ''}"`)
}

async function assessCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'form') {
    if (!pos[0]) usage('assess form needs an app_id')
    const text = opt.file ? readFileSync(opt.file, 'utf8') : null
    const r = await saveForm(root, pos[0], { url: opt.url ?? null, text, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    const qs = r.fields ? `${r.fields.length} question${r.fields.length === 1 ? '' : 's'}` : 'the form text'
    console.log(`${r.dry_run ? 'dry run: would write' : 'wrote'} ${r.file} with ${qs} (${r.how})${r.dry_run ? '; nothing written' : ''}`)
    return
  }
  if (sub === 'source') {
    if (!pos[0]) usage('assess source needs an app_id')
    const r = await saveSource(root, pos[0], { url: opt.url ?? null, file: opt.file ?? null, name: opt.name ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.dry_run ? 'dry run: would write' : 'wrote'} ${r.file} (${r.chars} characters, ${r.how})${r.dry_run ? '; nothing written' : ''}`)
    return
  }
  if (sub === 'score') {
    if (!pos[0]) usage('assess score needs an app_id')
    if (!opt.model) usage('assess score needs --model <id>')
    const r = saveScore(root, pos[0], { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asScoreText(r))
    return
  }
  if (sub === 'against') {
    if (!pos[0]) usage('assess against needs an app_id')
    if (!opt.file) usage('assess against needs --file <input.json>, exactly three { text, fact } reasons')
    if (!opt.model) usage('assess against needs --model <id>')
    let input
    try { input = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('assess against: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveAgainst(root, pos[0], input, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asAgainstText(r))
    return
  }
  if (sub === 'review') {
    if (!pos[0]) usage('assess review needs an app_id')
    if (!opt.verdict) {
      console.log(opt.json ? JSON.stringify({ brief: reviewBrief(root, pos[0]) }, null, 1) : reviewBrief(root, pos[0]))
      return
    }
    if (!opt.model) usage('assess review --verdict needs --model <id>')
    const r = saveReview(root, pos[0], { verdict: opt.verdict, notes: opt.notes ?? '', reviewer: opt.reviewer ?? '', by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asReviewText(r))
    return
  }
  if (sub === 'commit') {
    if (!pos[0]) usage('assess commit needs an app_id')
    if (!opt['found-via']) usage('assess commit needs --found-via <way>')
    if (!opt.model) usage('assess commit needs --model <id>')
    const r = commitAssessment(root, pos[0], { foundVia: opt['found-via'], model: opt.model, by: opt.by ?? 'agent', dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.dry_run ? 'dry run: the line passes every check and would be written; nothing written' : 'wrote the role/scored line for ' + r.line.app_id + (r.page ? ', and ' + r.page : '')}`)
    console.log(JSON.stringify(r.line))
    return
  }
  if (sub === 'override') {
    if (!pos[0]) usage('assess override needs an app_id')
    if (!opt.verdict) usage('assess override needs --verdict APPLY|MAYBE|SKIP')
    if (!opt.words) usage('assess override needs --words "<what the owner said>"')
    const r = overrideAssessment(root, pos[0], { verdict: opt.verdict, words: opt.words })
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log('wrote the owner\'s role/scored line for ' + pos[0] + ': ' + r.line.verdict)
    return
  }
  if (sub === 'evidence') {
    if (!pos[0]) usage('assess evidence needs an app_id')
    if (!opt.file) usage('assess evidence needs --file <input.json>')
    if (!opt.model) usage('assess evidence needs --model <id>')
    let input
    try { input = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('assess evidence: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveEvidence(root, pos[0], input, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asEvidenceText(r))
    return
  }
  if (sub === 'gates') {
    if (!pos[0]) usage('assess gates needs an app_id')
    if (!opt.model) usage('assess gates needs --model <id>')
    let resolutions = []
    if (opt.file) {
      try { const parsed = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')); resolutions = Array.isArray(parsed) ? parsed : parsed.resolutions ?? [] } catch (err) { console.error('assess gates: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    }
    const r = saveGates(root, pos[0], { resolutions, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asAssessGatesText(r))
    return
  }
  if (sub === 'legitimacy') {
    if (!pos[0]) usage('assess legitimacy needs an app_id')
    if (!opt.model) usage('assess legitimacy needs --model <id>')
    const r = await saveLegitimacy(root, pos[0], { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asLegitimacyText(r))
    return
  }
  if (sub === 'class') {
    if (!pos[0]) usage('assess class needs an app_id')
    if (!opt.model) usage('assess class needs --model <id>')
    const r = saveClass(root, pos[0], { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asClassText(r))
    return
  }
  if (sub === 'second') {
    if (!pos[0]) usage('assess second needs an app_id')
    if (!opt.file) {
      const r = briefFor(root, pos[0])
      console.log(opt.json ? JSON.stringify({ app_id: pos[0], brief: r.brief }, null, 1) : r.brief)
      return
    }
    if (!opt.reader) usage('assess second --file needs --reader "<model>, fresh context"')
    if (!opt.model) usage('assess second --file needs --model <id> (the agent model recording it)')
    let labels
    try { const parsed = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')); labels = Array.isArray(parsed) ? parsed : parsed.labels } catch (err) { console.error('assess second: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveSecond(root, pos[0], labels, { reader: opt.reader, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asSecondText(r))
    return
  }
  if (sub === 'facts') {
    if (!pos[0]) usage('assess facts needs an app_id')
    if (!opt.file) usage('assess facts needs --file <input.json>, the agent\'s reading of the posting')
    if (!opt.model) usage('assess facts needs --model <id> (the agent model that read the posting)')
    let input
    try { input = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('assess facts: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = await saveFacts(root, pos[0], input, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    const d = r.data
    const pay = d.pay.quote ? 'pay ' + (d.pay.min ?? '?') + (d.pay.max !== d.pay.min ? ' to ' + d.pay.max : '') + (d.pay.unit ? ' a ' + d.pay.unit : '') : 'pay unknown'
    console.log(`${r.dry_run ? 'dry run: would write' : 'wrote'} ${r.file}: ${d.duties.length} duties, ${d.requirements.length} requirements, class lexicon ${[...new Set(d.duties.flatMap((x) => x.lexicon))].join(', ') || 'none'}, ${pay}, ${d.needs_second.length} second-reader question(s)${r.dry_run ? '; nothing written' : ''}`)
    if (d.needs_second.length) for (const q of d.needs_second) console.log('  second: ' + q)
    return
  }
  if (sub === 'replay') {
    const r = await replay(root)
    if (!dry(opt)) {
      const dir = join(root, 'deliverables', '015-assess')
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'replay.md'), r.text)
    }
    if (opt.json) { console.log(JSON.stringify({ fixtures: r.fixtures.length, roles: r.rows.length, old_verdict_changes: r.disagreements }, null, 1)); return }
    console.log(`${dry(opt) ? 'dry run: ' : ''}${r.rows.length} roles, ${r.fixtures.length} worked through, ${r.disagreements.length} old agent verdict(s) changed, 0 unanswered owner disagreements${dry(opt) ? '; nothing written' : ': deliverables/015-assess/replay.md'}`)
    for (const d of r.disagreements) console.log('  ' + d.app_id + ': old ' + d.old + ' -> ' + d.new)
    return
  }
  if (sub === 'status') {
    if (!pos[0]) usage('assess status needs an app_id (the role folder)')
    const chain = refused(() => readChain(root, pos[0]))
    if (opt.page) {
      const page = writePage(root, pos[0])
      console.log(`${opt.json ? '' : 'wrote ' + page.file + '\n'}${opt.json ? JSON.stringify({ chain, page: page.file }, null, 1) : asChainText(chain)}`)
      return
    }
    console.log(opt.json ? JSON.stringify(chain, null, 1) : asChainText(chain))
    return
  }
  if (sub === 'config') {
    if (!opt.file) usage('assess config needs --file <json>, the assess object')
    let assess
    try { assess = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error(`assess config: ${opt.file} is not valid JSON: ${err.message}`); process.exit(1) }
    const r = refused(() => setAssess(root, { assess, why: opt.why ?? null, dryRun: dry(opt) }))
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(`${r.dry_run ? 'dry run: would write' : 'wrote'} the assess key in ${r.file}: apply ${r.assess.thresholds.apply}, maybe ${r.assess.thresholds.maybe}, review from ${r.assess.review_from}${r.dry_run ? '; nothing written' : ''}`)
    return
  }
  usage(`unknown assess command "${sub ?? ''}"`)
}

function draftCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'plan') {
    if (!pos[0]) usage('draft plan needs an app_id')
    if (!opt.model) usage('draft plan needs --model <id>')
    const r = saveDraftPlan(root, pos[0], { cover: opt.cover === true, outreach: opt.outreach === true, lead: opt.lead ?? null, lead_why: opt['lead-why'] ?? null, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asDraftPlanText(r))
    return
  }
  if (sub === 'replay') {
    const r = replayDraft(root)
    if (!dry(opt)) {
      const dir = join(root, 'deliverables', '015-assess')
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
      writeFileSync(join(dir, 'replay-draft.md'), r.text)
    }
    if (opt.json) { console.log(JSON.stringify({ roles: r.apps, hits: r.hits.length, cv_lines: r.cv.length }, null, 1)); return }
    console.log(`${dry(opt) ? 'dry run: ' : ''}${r.apps} roles, ${r.hits.length} voice hit(s), ${r.cv.length} CV line(s) not in a base${dry(opt) ? '; nothing written' : ': deliverables/015-assess/replay-draft.md'}`)
    return
  }
  if (sub === 'read') {
    if (!pos[0]) usage('draft read needs an app_id')
    if (!opt.file) { console.log(readBrief(root, pos[0])); return }
    if (!opt.reader) usage('draft read --file needs --reader "<model>, fresh context"')
    if (!opt.model) usage('draft read --file needs --model <id>')
    let reading
    try { reading = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('draft read: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveRead(root, pos[0], reading, { reader: opt.reader, by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asReadText(r))
    return
  }
  if (sub === 'commit') {
    if (!pos[0]) usage('draft commit needs an app_id')
    if (!opt.model) usage('draft commit needs --model <id>')
    const r = commitDraft(root, pos[0], { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asCommitText(r))
    return
  }
  if (sub === 'write') {
    if (!pos[0]) usage('draft write needs an app_id')
    if (!opt.piece) usage('draft write needs --piece answers, cover or outreach')
    if (!opt.file) usage('draft write needs --file <draft.md>')
    if (!opt.model) usage('draft write needs --model <id>')
    const input = readFileSync(opt.file, 'utf8')
    try { mustPassDraft(root, { app_id: pos[0], piece: opt.piece, text: input, asks: opt.asks ? JSON.parse(readFileSync(opt.asks, 'utf8')) : [] }) } catch (err) { console.error(err.message); process.exit(1) }
    const r = saveDraftWrite(root, pos[0], opt.piece, input, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asDraftWriteText(r))
    return
  }
  if (sub === 'company') {
    if (!pos[0]) usage('draft company needs an app_id')
    if (!opt.file) usage('draft company needs --file <facts.json>')
    if (!opt.model) usage('draft company needs --model <id>')
    let input
    try { input = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^\uFEFF/, '')) } catch (err) { console.error('draft company: ' + opt.file + ' is not valid JSON: ' + err.message); process.exit(1) }
    const r = saveCompany(root, pos[0], input, { by: opt.by ?? 'agent', model: opt.model, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r.data, null, 1)); return }
    console.log(asCompanyText(r))
    return
  }
  usage(`unknown draft command "${sub ?? ''}"`)
}

function contactCmd(sub, { pos, opt }) {
  const root = findRoot()
  const who = { by: opt.by ?? 'agent', model: opt.model ?? (opt.by === 'owner' ? 'owner' : undefined), dryRun: dry(opt) }
  if (sub !== 'show' && sub !== 'due' && sub !== 'route' && !who.model) usage('contact: --model is needed (the agent model, or --by owner)')
  if (sub === 'add') {
    const r = refused(() => addContact(root, { name: opt.name ?? null, role: opt.role, company: opt.company, kind: opt.kind, foundVia: opt['found-via'], reason: opt.reason, url: opt.url ?? null, profileUrl: opt.profile ?? null, connected: opt.connected === true, apps: opt.app, strategy: opt.strategy ?? null, note: opt.note === true ? undefined : opt.note, ...who }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.dry_run ? 'dry run: ' : ''}contact ${r.id} (${r.record.stage}; next: ${r.record.next?.action ?? 'none'})${r.dry_run ? ', nothing written' : `, ${r.file}`}`)
    return
  }
  if (sub === 'stage') {
    const [id, stage] = pos
    if (!id || !stage) usage('contact stage <id> <requested|connected|messaged|replied|led_to|closed>')
    const existing = opt['existing-ts'] ? { ts: opt['existing-ts'], app_id: opt['existing-app'] ?? id } : undefined
    const r = refused(() => advanceContact(root, id, stage, { ...who, note: opt.note === true, referencedProject: opt.project, channel: opt.channel, kind: opt.kind, messageId: opt['message-id'], receivedAt: opt['received-at'], reason: opt.reason, company: opt.company, role: opt.role, app: opt.app[0], existing }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.dry_run ? 'dry run: ' : ''}${r.id}: ${r.stage} (${r.line.event} at ${r.line.ts}${existing ? ', linked' : ''}); next: ${r.record.next?.action ?? 'none'}${r.record.next?.due ? ` by ${r.record.next.due}` : ''}`)
    return
  }
  if (sub === 'show') {
    const r = showContacts(root, { id: pos[0], stage: opt.stage })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (!r.contacts.length) { console.log('No contacts match.'); return }
    for (const c of r.contacts) console.log(`${c.id}  ${c.name ?? '(no name yet)'}, ${c.role}, ${c.company}  [${c.stage}${c.next ? `; next: ${c.next.action} by ${c.next.due}` : ''}]  found via ${c.found.via}: ${c.found.reason}`)
    return
  }
  if (sub === 'route') {
    if (!pos[0]) usage('contact route needs an app_id')
    const r = refused(() => hiringManagerRoute(root, pos[0]))
    console.log(opt.json ? JSON.stringify(r, null, 2) : `${r.app_id} (${r.company ?? 'company not given'}): ${r.route}`)
    return
  }
  if (sub === 'due') {
    const r = dueContacts(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (!r.length) { console.log('Nothing due in the network.'); return }
    for (const d of r) console.log(`${d.due}  ${d.action}: ${d.name ?? '(no name yet)'}, ${d.company} (${d.id})`)
    return
  }
  if (sub === 'research') {
    if (!pos[0] || !opt.what) usage('contact research needs <contact_id> --what <what they posted or built>')
    const r = refused(() => researchContact(root, pos[0], { what: opt.what, url: opt.url ?? null, on: opt.on ?? null, ...who }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.dry_run ? 'dry run: would record' : 'recorded'} research for ${r.id} on ${r.entry.on}: ${r.entry.what}`)
    return
  }
  if (sub === 'reach') {
    if (!pos[0]) usage('contact reach needs <contact_id>')
    const r = refused(() => reachContact(root, pos[0], {
      ...who,
      email: opt.email,
      emailGuessed: opt['email-guessed'] === true ? true : undefined,
      emailSource: opt['email-source'],
      linkedin: opt.linkedin, github: opt.github, x: opt.x, site: opt.site,
      best: opt.best, why: opt.why,
    }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const bits = [r.reach.email ? `${r.reach.email.address}${r.reach.email.guessed ? ' (guess)' : ''}` : '', r.reach.socials.linkedin ? 'LinkedIn' : '', r.reach.best ? `best ${r.reach.best}` : ''].filter(Boolean)
    console.log(`${r.dry_run ? 'dry run: would record' : 'recorded'} reach for ${r.id}: ${bits.join(', ') || 'updated'}`)
    return
  }
  if (sub === 'import') {
    if (!pos[0]) usage('contact import <contacts.jsonl>')
    const r = refused(() => importContacts(root, pos[0], who))
    console.log(`${r.dry_run ? 'dry run: ' : ''}${r.imported.length} contacts ${r.dry_run ? 'would be' : ''} imported:\n  ${r.imported.join('\n  ')}`)
    return
  }
  usage(`unknown contact command "${sub ?? ''}"`)
}

// Plan 034: the way in. Read-only show; bin and restore a whole company's way in.

// Plan 037: the researched strategy library, research notes and job search paths ("way ins").
function jsonFileArg(opt, what) {
  if (!opt.file) usage(`${what} needs --file <json>`)
  let raw
  try { raw = readFileSync(resolve(opt.file), 'utf8') } catch (err) { throw new Error(`${what}: cannot read ${opt.file}: ${err.message}`) }
  try { return JSON.parse(raw.replace(/^\uFEFF/, '')) } catch (err) { throw new Error(`${what}: ${opt.file} is not valid JSON: ${err.message}`) }
}

const RECORD_COMMANDS = ['add', 'agree', 'pause', 'end', 'undo', 'gaps', 'changes', 'job', 'results', 'due', 'prove', 'move-job', 'move-old']

/** Plan 048: the one strategy record. Returns false when the command is for a strategy still in the older library. */
async function recordCmd(root, sub, { pos, opt }) {
  const who = { by: opt.by ?? 'hax', model: opt.model ?? null, words: opt.words ?? null, why: opt.why ?? null, summary: opt.summary ?? null, dryRun: dry(opt), ...(opt.now ? { now: new Date(opt.now) } : {}) }
  const mine = ['show', 'update', 'activate', 'retire'].includes(sub) && pos[0] && /^[a-z0-9][a-z0-9-]{1,63}$/.test(pos[0]) && readStrategy(root, pos[0])
  if (!RECORD_COMMANDS.includes(sub) && !mine) return false
  const say = (obj, line) => console.log(opt.json ? JSON.stringify(obj, null, 2) : line)
  const need = (value, how) => { if (!value) usage(`strategy ${how}`); return value }
  const file = () => jsonFileArg(opt, `strategy ${sub}`)
  const IN_APP = Boolean(process.env.HJ_CODE || process.env.HAX_IN_APP === '1')
  // A command is never the person's own press, whoever typed it.
  if (opt.by === 'person') usage(`strategy ${sub} does not take --by person: only the person's own press in the app is theirs`)
  const would = (done, will) => (who.dryRun ? will : done)
  try {
    if (['add', 'update', 'agree', 'pause', 'end', 'retire', 'undo', 'move-old', 'move-job', 'prove'].includes(sub) && !who.model) throw new Error(`strategy: add --model <id>, the model doing this (${sub} records it)`)
    if (sub === 'activate') throw new Error(`strategy: "${pos[0]}" is agreed with hj strategy agree ${pos[0]} --words "<the person's words>"`)
    if (sub === 'show') say(mine, JSON.stringify(mine, null, 2))
    else if (sub === 'changes') { const all = readStrategyChanges(root); say({ changes: all }, all.slice(-10).map((c) => `  ${c.id} ${c.at} ${c.strategy_id}: ${c.summary}`).join('\n') || 'No changes yet.') }
    else if (sub === 'gaps') { const s = readStrategy(root, need(pos[0], 'gaps <id>')); if (!s) throw new Error(`strategy: there is no strategy "${pos[0]}"`); const gaps = gapsOf(root, s); say({ gaps }, gaps.map((g) => `  still needed: ${g}`).join('\n') || 'Nothing is missing. The person can agree it.') }
    else if (sub === 'add') { const s = addStrategy(root, file(), who); say(s, `${would('Added', 'Would add')} draft strategy ${s.id}.`) }
    else if (sub === 'update') { const s = updateStrategyRecord(root, pos[0], file(), who); say(s, `${would('Updated', 'Would update')} ${s.id} to v${s.version}.`) }
    else if (sub === 'agree') { const s = agreeFromHax(root, need(pos[0], 'agree <id> --words <words>'), { ...who, inApp: IN_APP }); say(s, `${would('Agreed', 'Would agree')} ${s.id} v${s.version}. This approves no application or message.`) }
    else if (sub === 'pause' || sub === 'end' || sub === 'retire') { const out = (sub === 'pause' ? pauseStrategy : endStrategy)(root, need(pos[0], `${sub} <id>`), who); say(out, [`${would(sub === 'pause' ? 'Paused' : 'Ended', sub === 'pause' ? 'Would pause' : 'Would end')} ${out.strategy.id}.`, ...out.also_paused.map((id) => `  ${id} is paused too, because it builds on it. Tell the person.`)].join('\n')) }
    else if (sub === 'undo') { const s = undoChange(root, need(pos[0], 'undo <change-id>'), who); say(s, `${would('Undid', 'Would undo')} ${pos[0]}.`) }
    else if (sub === 'prove') { await pageOpens(opt.ref); const p = recordProof(root, { strategy: need(pos[0], 'prove <id> --name <what>'), name: opt.name, about: opt.about ?? null, words: opt.words ?? null, ref: opt.ref ?? null }, { ...who, inApp: IN_APP }); say(p, `${would('Recorded', 'Would record')} ${p.name}${p.about ? ` for ${p.about}` : ''}.`) }
    else if (sub === 'job') {
      const j = jobStrategy(root, need(pos[0], 'job <app_id>'))
      const word = { done: 'done', to_do: 'to do', not_tracked: 'not tracked' }
      say(j, j.strategies.length ? [...j.strategies.flatMap((s) => [`${j.app_id}: ${s.title} (version ${s.version})`, ...s.steps.map((x) => `  ${word[x.status].padEnd(12)}${x.label}${x.done_at ? ` (${x.done_at.slice(0, 10)})` : ''}`)]), j.next ? `Next: ${j.next.label}` : 'Every step the app can see is done.'].join('\n') : `${j.app_id} is not on a strategy yet.`)
    }
    else if (sub === 'results') { const all = strategyResults(root, { id: pos[0] ?? null }); say({ strategies: all }, all.map((r) => `  ${r.title}: ${r.signs.map((s) => `${s.label} ${s.count}`).join(', ')}; ${r.jobs} jobs, ${r.people} people, ${r.failed_runs} failed runs, ${r.model_tokens === null ? 'model use not known' : `${r.model_tokens} tokens`}`).join('\n') || 'No strategies yet.') }
    else if (sub === 'due') { const all = waitingSteps(root); say({ due: all }, all.map((d) => `  ${d.due_at} ${d.title}: ${d.label}${d.about_name ? ` (${d.about_name})` : ''}`).join('\n') || 'Nothing is due.') }
    else if (sub === 'move-job') { const j = moveJobStrategy(root, need(pos[0], 'move-job <app_id> --to <id>'), need(opt.to, 'move-job <app_id> --to <id>'), { ...who, from: opt.from ?? null }); say(j, `${would('Moved', 'Would move')} ${j.app_id}: ${j.strategies.map((s) => `${s.id} v${s.version}`).join(', ')}.`) }
    else if (sub === 'move-old') { const out = moveOld(root, who); say(out, [`${out.dry_run ? 'Would draft' : 'Drafted'} ${out.moved.length}: ${out.moved.map((s) => s.id).join(', ') || 'none'}.`, ...out.refused.map((r) => `  refused ${r.id}: ${r.why}`), 'The old strategies are left as they are.'].join('\n')) }
  } catch (error) { console.error(error.message); process.exitCode = 1 }
  return true
}

async function strategyCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  if (await recordCmd(root, sub, { pos, opt })) return
  if (sub === 'list' || !sub) {
    const records = readStrategyRecords(root)
    const moved = new Set(records.map((s) => s.id))
    let list = readStrategies(root).strategies.filter((x) => !moved.has(x.id))
    if (opt.track) list = list.filter((x) => x.track === opt.track)
    if (opt.status) list = list.filter((x) => x.status === opt.status)
    const mine = records.filter((s) => (!opt.track || s.tracks.includes(opt.track)) && (!opt.status || s.status === opt.status))
    if (opt.json) { console.log(JSON.stringify([...mine, ...list], null, 2)); return }
    if (!list.length && !mine.length) { console.log('No strategies yet. Hax writes them with hj strategy add.'); return }
    for (const s of mine) console.log(`${s.id}  v${s.version}  [${s.status}]  ${s.title}  · ${s.tracks.join(', ') || s.goal}`)
    for (const x of list) console.log(`${x.id}  v${x.version}  [${x.status}]  ${x.title}  · track ${x.track} · people ${x.people_policy} · reviewed ${x.reviewed_at}`)
    return
  }
  if (sub === 'show') {
    if (!pos[0]) usage('strategy show needs <id>')
    const x = showStrategy(root, pos[0])
    console.log(opt.json ? JSON.stringify(x, null, 2) : asStrategyText(x))
    return
  }
  if (sub === 'propose') {
    const input = jsonFileArg(opt, 'strategy propose')
    const r = proposeStrategy(root, input, { now, dryRun: dry(opt), by: opt.by ?? 'agent', model: opt.model ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'update') {
    if (!pos[0]) usage('strategy update needs <id>')
    const patch = jsonFileArg(opt, 'strategy update')
    const r = updateStrategy(root, pos[0], patch, { now, dryRun: dry(opt), by: opt.by ?? 'agent', model: opt.model ?? null, why: opt.why ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'activate') {
    if (!pos[0]) usage('strategy activate needs <id>')
    const r = activateStrategy(root, pos[0], { by: opt.by ?? 'agent', model: opt.model ?? null, words: opt.words ?? null, now, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'retire') {
    if (!pos[0]) usage('strategy retire needs <id>')
    const r = retireStrategy(root, pos[0], { by: opt.by ?? 'agent', model: opt.model ?? null, why: opt.why ?? null, now, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  usage(`strategy: unknown command "${sub ?? ''}" (list, show, ${RECORD_COMMANDS.join(', ')}, update, propose, activate, retire)`)
}

function caseCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  const appId = pos[0]
  const say = (value, text) => { console.log(opt.json ? JSON.stringify(value, null, 2) : text) }
  if (sub === 'build') {
    if (!appId) usage('case build needs <app_id>')
    const input = jsonFileArg(opt, 'case build')
    const r = buildCase(root, appId, input, { by: opt.by ?? 'agent', model: opt.model ?? null, dryRun: dry(opt), now })
    say({ app_id: r.app_id, wrote: r.wrote, case_sha: r.case_sha, files: r.files, warnings: r.warnings, dry_run: r.dry_run }, `${r.dry_run ? 'dry run: would write' : 'wrote'} ${r.files[0]} and ${r.files[1]}\ncase sha ${r.case_sha}${r.warnings.length ? `\nwarnings: ${r.warnings.join('; ')}` : ''}`)
    return
  }
  if (sub === 'show') {
    if (!appId) usage('case show needs <app_id>')
    const held = readCase(root, appId)
    if (!held) { say({ app_id: appId, case: null }, `No hiring case for ${appId} yet.`); return }
    const out = { app_id: appId, case: held.case, case_sha: held.sha, audit: readAudit(root, appId), critic: readCritic(root, appId), ready: caseReady(root, appId) }
    say(out, caseMarkdown(held.case) + `\n---\ncase sha ${held.sha}\n${out.ready.ready ? 'Ready for the owner to name a send.' : `Not ready: ${out.ready.reasons.join('; ')}`}`)
    return
  }
  if (sub === 'check') {
    if (!appId) usage('case check needs <app_id>')
    const r = checkCase(root, appId)
    say(r, r.ok ? `${appId}: case checks pass${r.warnings.length ? ` (${r.warnings.length} warning${r.warnings.length === 1 ? '' : 's'})` : ''}` : `${appId}: case checks failed:\n- ${r.errors.join('\n- ')}`)
    return
  }
  if (sub === 'ready') {
    if (!appId) usage('case ready needs <app_id>')
    const r = caseReady(root, appId)
    say(r, r.ready ? `${appId}: ready for the owner to name a send (case ${r.case_sha.slice(0, 12)}).` : `${appId}: not ready (${r.state}):\n- ${r.reasons.join('\n- ')}`)
    return
  }
  if (sub === 'audit') {
    if (!appId) usage('case audit needs <app_id>')
    if (!opt.record) {
      const b = auditBrief(root, appId)
      say(b, b.brief)
      return
    }
    const r = saveAudit(root, appId, { verdict: opt.verdict, issues: opt.issues ?? [], model: opt.model ?? null, by: opt.by ?? 'agent', now }, { dryRun: dry(opt) })
    say(r, `${r.dry_run ? 'dry run: would record' : 'recorded'} auditor ${r.audit.verdict} for ${appId} (case ${r.case_sha.slice(0, 12)})${r.audit.issues.length ? `\n- ${r.audit.issues.join('\n- ')}` : ''}`)
    return
  }
  if (sub === 'critic') {
    if (!appId) usage('case critic needs <app_id>')
    if (!opt.record) {
      const b = criticBrief(root, appId)
      say(b, b.brief)
      return
    }
    const advanceRaw = String(opt.advance ?? '').toLowerCase()
    const advance = ['yes', 'true', 'advance', '1'].includes(advanceRaw) ? true : ['no', 'false', 'reject', '0'].includes(advanceRaw) ? false : undefined
    const r = saveCritic(root, appId, { advance, probability: opt.probability, reasons_for: opt.for ?? [], reasons_against: opt.against ?? [], improvements: opt.improvement ?? [], model: opt.model ?? null, by: opt.by ?? 'agent', now }, { dryRun: dry(opt) })
    say(r, `${r.dry_run ? 'dry run: would record' : 'recorded'} critic ${r.critic.advance ? 'advance' : 'reject'} (${r.critic.probability}) for ${appId} (case ${r.case_sha.slice(0, 12)})`)
    return
  }
  usage(`case: unknown command "${sub ?? ''}" (build, show, check, ready, audit, critic)`)
}

function leadCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  const say = (value, text) => { console.log(opt.json ? JSON.stringify(value, null, 2) : text) }
  if (sub === 'add') {
    const appId = pos[0]
    if (!appId) usage('lead add needs <app_id>')
    let message = opt.message ?? undefined
    if (opt['message-file']) {
      try { message = readFileSync(resolve(opt['message-file']), 'utf8') } catch (err) { throw new Error(`lead add: cannot read ${opt['message-file']}: ${err.message}`) }
    }
    const r = leadAdd(root, appId, {
      company: opt.company, role: opt.role, url: opt.url, source_text: message,
      lead: { channel: opt.channel, sender: opt.sender, organisation: opt.org, received_at: opt['received-at'], message_ref: opt['message-ref'] },
    }, { by: opt.by ?? 'agent', model: opt.model ?? null, dryRun: dry(opt), now })
    say(r, `${r.dry_run ? 'dry run: would record' : 'recorded'} lead ${r.app_id}: ${r.role} at ${r.company} (${r.lead.channel}${r.lead.sender ? `, ${r.lead.sender}` : ''})`)
    return
  }
  usage(`lead: unknown command "${sub ?? ''}" (add)`)
}

function researchCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  if (sub === 'list' || !sub) {
    let notes = readResearch(root).notes
    if (opt.track) notes = notes.filter((x) => x.track === opt.track)
    if (opt.json) { console.log(JSON.stringify(notes, null, 2)); return }
    if (!notes.length) { console.log('No research notes yet.'); return }
    for (const n of notes) console.log(`${n.ts}  ${n.track}  [${n.confidence}]  ${n.question}  (${n.sources?.length ?? 0} source${n.sources?.length === 1 ? '' : 's'})`)
    return
  }
  if (sub === 'add') {
    const input = jsonFileArg(opt, 'research add')
    const r = addResearch(root, input, { now, dryRun: dry(opt), by: opt.by ?? 'agent', model: opt.model ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  usage(`research: unknown command "${sub ?? ''}" (list, add)`)
}

function pathCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  if (sub === 'list' || !sub) {
    const list = readPaths(root).paths
    if (opt.json) { console.log(JSON.stringify(list, null, 2)); return }
    if (!list.length) { console.log('No job search paths yet.'); return }
    for (const x of list) console.log(`${x.app_id}  [${x.state}]  ${x.track ?? 'no track'} · ${x.strategy_id ? `${x.strategy_id} v${x.strategy_version}` : 'no strategy'} · ${x.owner_agent} · next: ${x.next_action ?? 'none'}`)
    return
  }
  if (sub === 'show') {
    if (!pos[0]) usage('path show needs <app_id>')
    const x = showPath(root, pos[0])
    if (opt.json) { console.log(JSON.stringify(x, null, 2)); return }
    console.log(`${x.app_id} [${x.state}] track ${x.track ?? '-'} · strategy ${x.strategy_id ?? '-'} v${x.strategy_version ?? '-'} · owner ${x.owner_agent}`)
    for (const s of x.steps) console.log(`  [${s.status}] ${s.id}: ${s.label} (${s.actor}${s.tool ? `, ${s.tool}` : ''})${s.note ? ` — ${s.note}` : ''}`)
    for (const b of x.blockers ?? []) console.log(`  blocked: ${b.label} (${b.status})${b.note ? ` — ${b.note}` : ''}`)
    if (x.outcome) console.log(`  outcome: ${x.outcome.status}${x.outcome.note ? ` — ${x.outcome.note}` : ''}`)
    return
  }
  if (sub === 'create') {
    if (!pos[0]) usage('path create needs <app_id> --strategy <id>')
    const r = createPath(root, pos[0], { strategy: opt.strategy ?? null, track: opt.track ?? null, ownerAgent: opt.owner ?? null, now, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'step') {
    if (!pos[0] || !opt.id || !opt.status) usage('path step needs <app_id> --id <step> --status <pending|agent|waiting_owner|done|blocked|skipped>')
    const r = updatePathStep(root, pos[0], opt.id, { status: opt.status, note: opt.note ?? null, due: opt.due ?? null, by: opt.by ?? 'agent', model: opt.model ?? null, now, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'outcome') {
    if (!pos[0] || !opt.outcome) usage('path outcome needs <app_id> --outcome <submitted|rejected|offer|withdrawn|no_response|not_applied|closed>')
    const r = setPathOutcome(root, pos[0], { outcome: opt.outcome, note: opt.note ?? null, by: opt.by ?? 'agent', model: opt.model ?? null, now, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'migrate') {
    const r = migrateWayIns(root, { now, dryRun: dry(opt), by: opt.by ?? 'hax', model: opt.model ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${r.dry_run ? ' (dry run, nothing written)' : ''}`)
    for (const x of r.results) console.log(`  ${x.app_id}: ${x.action}${x.strategy ? ` -> ${x.strategy}` : ''}${x.contacts ? ` (${x.contacts} contact${x.contacts === 1 ? '' : 's'})` : ''}`)
    return
  }
  usage(`path: unknown command "${sub ?? ''}" (list, show, create, step, outcome, migrate)`)
}


// Plan 037 Block 3: the job ledger, automatic routing and track-agent job briefs.
function jobCmd(sub, { pos, opt }) {
  const root = findRoot()
  const now = opt.now ? new Date(opt.now) : new Date()
  if (sub === 'list' || !sub) {
    const list = readJobLedger(root).jobs
    if (opt.json) { console.log(JSON.stringify(list, null, 2)); return }
    if (!list.length) { console.log('No jobs routed yet.'); return }
    for (const j of list) console.log(`${j.app_id}  [${j.state}]  ${j.track?.name ?? 'Hax (unassigned)'} · ${j.agent} · ${j.strategy_id ? `${j.strategy_id} v${j.strategy_version}` : 'no strategy'} · next: ${j.next ?? 'none'}`)
    return
  }
  if (sub === 'show') {
    if (!pos[0]) usage('job show needs <app_id>')
    const j = readJobRecord(root, pos[0])
    if (!j) throw new Error(`job: ${pos[0]} has no ledger yet (hj job route ${pos[0]})`)
    if (opt.json) { console.log(JSON.stringify(j, null, 2)); return }
    console.log(`${j.app_id} [${j.state}] ${j.company ?? ''}${j.role ? ', ' + j.role : ''}\n  owner: ${j.track?.name ?? 'Hax (unassigned)'} (${j.agent})\n  strategy: ${j.strategy_id ? `${j.strategy_id} v${j.strategy_version}` : 'none'} · path: ${j.path_id ?? 'none'}\n  next: ${j.next ?? 'none'}\n  blockers: ${(j.blockers ?? []).map((b) => b.label ?? b.step ?? b).join('; ') || 'none'}\n  write scopes: ${(j.write_scopes ?? []).join(', ')}`)
    return
  }
  if (sub === 'route') {
    if (opt.all) {
      const ids = [...new Set([...readJobLedger(root).jobs.map((j) => j.app_id), ...readPaths(root).paths.map((p) => p.app_id)])]
      const out = []
      for (const id of ids) { try { out.push(routeJob(root, id, { now, dryRun: dry(opt), by: opt.by ?? 'hax', model: opt.model ?? null })) } catch (error) { out.push({ app_id: id, error: String(error?.message ?? error) }) } }
      const routed = out.filter((r) => r.track).length
      if (opt.json) { console.log(JSON.stringify({ routed, total: out.length, jobs: out.map((r) => ({ app_id: r.app_id, track: r.track?.id ?? null, agent: r.job?.agent ?? null, strategy: r.strategy?.id ?? null, error: r.error ?? null })) }, null, 2)); return }
      console.log(`Rerouted ${routed} of ${out.length} jobs to active tracks${dry(opt) ? ' (dry run, nothing written)' : ''}`)
      return
    }
    if (!pos[0]) usage('job route needs <app_id> or --all')
    const r = routeJob(root, pos[0], { now, dryRun: dry(opt), by: opt.by ?? 'hax', model: opt.model ?? null, title: opt.title ?? null, company: opt.company ?? null, url: opt.url ?? null, profile: opt.profile ?? null, cls: opt.class ?? null, strategyOverride: opt.strategy ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.created ? 'Routed' : 'Rerouted'} ${r.job.app_id}: ${r.track ? `${r.track.name} (${r.job.agent})` : 'Hax (no active track fits)'} · ${r.strategy ? `${r.strategy.id} v${r.strategy.version}` : 'no strategy'}${r.path ? ` · path ${r.path.steps.length} steps` : ''}${r.job.state ? ` · state ${r.job.state}` : ''}${dry(opt) ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'update') {
    if (!pos[0]) usage('job update needs <app_id> --state <state> [--next <text>]')
    if (!opt.state) usage('job update needs --state <state>')
    const r = updateJob(root, pos[0], { state: opt.state, ...(opt.next !== undefined ? { next: opt.next } : {}), ...(opt.note !== undefined ? { note: opt.note } : {}) }, { now, dryRun: dry(opt), by: opt.by ?? 'hax', model: opt.model ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.said}${dry(opt) ? ' (dry run, nothing written)' : ''}`)
    return
  }
  if (sub === 'brief') {
    if (!pos[0]) usage('job brief needs <app_id>')
    const r = trackJobBrief(root, pos[0], { phase: opt.phase ?? 'prepare', now })
    if (opt.json) { console.log(JSON.stringify({ prompt: r }, null, 2)); return }
    console.log(r)
    return
  }
  usage(`job: unknown command "${sub ?? ''}" (list, show, route, update, brief)`)
}

function wayCmd(sub, { pos, opt }) {
  const root = findRoot()
  try {
    const now = opt.now ? new Date(opt.now) : new Date()
    if (sub === 'show' || !sub) {
      const r = pos[0] ? { at: now.toISOString().replace(/\.\d{3}Z$/, 'Z'), way: showWayIn(root, pos[0], { now }) } : readWayIns(root, { now })
      if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
      const list = pos[0] ? (r.way ? [r.way] : []) : r.ways
      if (!list.length) { console.log('No way in yet: a sent career job opens one.'); return }
      for (const w of list) {
        const agent = w.track?.name ? `${w.track.name} agent` : 'Hax'
        console.log(`${w.app_id}  ${w.company ?? 'Unknown employer'}${w.role ? `, ${w.role}` : ''}  [${w.state}${w.binned ? ', binned' : ''}; ${agent}; next: ${w.next?.action ?? 'none'}${w.due ? ` by ${w.due}` : ''}]${w.people.length ? `  people: ${w.people.length}` : ''}`)
      }
      return
    }
    if (sub === 'plan') {
      if (!pos[0]) usage('way plan needs <app_id>')
      if (!opt.model && !opt.by) usage('way plan needs --model <id> or --by owner')
      const opener = opt['opener-file'] ? readFileSync(resolve(opt['opener-file']), 'utf8') : opt.opener
      const r = refused(() => planWayIn(root, pos[0], {
        first: opt.first, channel: opt.channel, opener, why: opt.why,
        action: opt.action ?? null, due: opt.due ?? null,
        by: opt.by ?? 'agent', now, dryRun: dry(opt),
      }))
      if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
      if (r.dry_run) { console.log(`dry run: the opener lints and the plan would be: ${r.plan.first_contact} first by ${r.plan.channel}, next ${r.plan.next.action} by ${r.plan.next.due}; nothing written`); return }
      console.log(`${r.said}: ${r.plan.first_contact} first by ${r.plan.channel}, next ${r.plan.next.action} by ${r.plan.next.due}${r.file ? ` (${r.file})` : ''}`)
      return
    }
    if (sub === 'bin') {
      if (!pos[0] || !opt.reason) usage('way bin needs <app_id> --reason <words>')
      const r = refused(() => binWayIn(root, pos[0], { reason: opt.reason, by: opt.by ?? 'owner', model: opt.model, now, dryRun: dry(opt) }))
      if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
      console.log(`${r.dry_run ? 'dry run: would bin' : 'binned'} ${r.app_id}${r.dry_run ? ', nothing written' : ` (${display(root, wayInFile(root, r.app_id))})`}`)
      return
    }
    if (sub === 'restore') {
      if (!pos[0]) usage('way restore needs <app_id>')
      const r = refused(() => restoreWayIn(root, pos[0], { by: opt.by ?? 'owner', model: opt.model, now, dryRun: dry(opt) }))
      if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
      console.log(`${r.dry_run ? 'dry run: would bring back' : 'brought back'} ${r.app_id}`)
      return
    }
    usage(`unknown way command "${sub ?? ''}"`)
  } catch (err) { console.error(err.message); process.exit(1) }
}

function modellingCmd(sub, { opt }) {
  const root = findRoot()
  if (sub === 'show') {
    const plan = refused(() => modellingShow(root))
    if (opt.json) { console.log(JSON.stringify({ plan, file: display(root, join(paths(root).modelSources, 'modelling.json')) }, null, 2)); return }
    console.log(asModellingText(plan))
    return
  }
  if (sub === 'set') {
    if (!opt.file) usage('modelling set needs --file <plan.json>')
    if (!opt.model) usage('modelling set needs --model <id> (for example deepseek-flash)')
    const plan = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^﻿/, ''))
    const r = refused(() => modellingSet(root, plan, { by: opt.by ?? 'agent', model: opt.model, reason: opt.reason ?? null, dryRun: dry(opt) }))
    if (!dry(opt)) recordWrite(root, { tool: 'modelling_set', args: { by: opt.by ?? 'agent', model: opt.model, reason: opt.reason ?? null }, result: r, client: 'hj modelling (command line)' })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (r.dry_run) { console.log(`dry run: would write modelling plan revision ${r.revision}; nothing written.`); return }
    console.log(`modelling plan revision ${r.revision}, written ${r.written}`)
    return
  }
  if (sub === 'agree') {
    if (!opt.model) usage('modelling agree needs --model <id> (for example deepseek-flash)')
    // --rule <n>=yes|no[:the person's words], once per proposed rule.
    const rules = (opt.rule ?? []).map((s) => {
      const m = /^(\d+)=(yes|no)(?::(.*))?$/.exec(String(s).trim())
      if (!m) usage('modelling agree --rule takes <n>=yes or <n>=no, with the person\'s words after a colon')
      return { index: Number(m[1]), answer: m[2], words: m[3]?.trim() || null }
    })
    const r = refused(() => modellingAgree(root, { corrections: opt.correction, rules, model: opt.model, reason: opt.reason ?? null, dryRun: dry(opt) }))
    if (!dry(opt)) recordWrite(root, { tool: 'modelling_agree', args: { corrections: opt.correction, rules, model: opt.model, reason: opt.reason ?? null }, result: r, client: 'hj modelling (command line)' })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (r.dry_run) { console.log(`dry run: would write modelling plan revision ${r.revision}; nothing written.`); return }
    console.log(`modelling plan agreed, revision ${r.revision}${r.plan.agreed.corrections.length ? `; corrections kept: ${r.plan.agreed.corrections.join(' | ')}` : ''}`)
    return
  }
  if (sub === 'due') {
    const r = refused(() => modellingDue(root, { asked: opt.asked === true }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asModellingDueText(r))
    return
  }
  if (sub === 'market-data') {
    const r = refused(() => marketData(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asMarketText(r))
    return
  }
  if (sub === 'plan') {
    const r = refused(() => proposePlan(root))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(asPlanText(r))
    return
  }
  if (sub === 'merge') {
    if (!opt.file) usage('modelling merge needs --file <drafts.json>')
    const drafts = JSON.parse(readFileSync(opt.file, 'utf8').replace(/^﻿/, ''))
    const selection = opt.selection ? JSON.parse(readFileSync(opt.selection, 'utf8').replace(/^﻿/, '')) : null
    const r = refused(() => mergeModellingVoices(drafts, selection))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(JSON.stringify(r, null, 2))
    return
  }
  if (sub === 'check') {
    const r = refused(() => modellingCheck(root, { forAction: opt['for-action'] === true }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1) }
    if (r.ok) console.log(`the modelling plan is sound${opt['for-action'] ? ' and agreed for action' : ''}`)
    else { console.error(`modelling: ${r.problems.length} problem${r.problems.length === 1 ? '' : 's'}:`); for (const p of r.problems) console.error(`  ${p}`); process.exit(1) }
    return
  }
  usage(`unknown modelling command "${sub ?? ''}": show, set, agree or check`)
}

async function dataCmd(sub, { pos, opt }) {
  if (sub === 'reconcile' || sub === 'plan-reconcile') {
    if (!opt.from || !opt.to) usage(`data ${sub} needs --from <old checkout> and --to <person folder>`)
    if (sub === 'reconcile' && opt.apply) assertWritableRoot(opt.to, 'data reconcile')
    if (sub === 'plan-reconcile') {
      const p = planReconcile({ from: opt.from, to: opt.to })
      console.log(opt.json ? JSON.stringify(p, null, 2) : asReconcileText(p, true))
      return
    }
    const r = await reconcileCampaign({ from: opt.from, to: opt.to, apply: Boolean(opt.apply), force: Boolean(opt.force), now: new Date() })
    if (opt.json) console.log(JSON.stringify(r, null, 2)); else console.log(r.text)
    if (!r.dry_run && r.plan.problems.length) process.exit(1)
    return
  }
  const root = findRoot()
  if (sub === 'schema') {
    const doc = schemaDocument()
    if (opt.write) {
      const target = join(CODE_ROOT, 'hj', 'data', 'campaign-schema.json')
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, JSON.stringify(doc, null, 2) + '\n')
      console.log(`wrote ${display(CODE_ROOT, target)} (${STATE_SCHEMA}, ${doc['x-event-vocabulary'].length} event names)`)
      return
    }
    if (opt.json) { console.log(JSON.stringify(doc, null, 2)); return }
    console.log(`${STATE_SCHEMA}: ${Object.keys(doc.properties.entities.properties).length} entity groups, ${Object.keys(doc.properties.projections.properties).length} projections, ${doc['x-event-vocabulary'].length} event names. Use --json for the JSON Schema.`)
    return
  }
  if (sub === 'rebuild') {
    if (!opt.check) assertWritableRoot(root, 'data rebuild')
    const r = await rebuildCanonicalState(root, { check: Boolean(opt.check), at: opt.at ? new Date(opt.at) : null, holder: opt.holder || undefined })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1) }
    if (r.check) {
      console.log(r.ok ? `data rebuild --check: ok; state matches at ${r.at} (${r.built_checksum.slice(0, 12)}).` : `data rebuild --check: ${r.problems.join('; ')} (stored ${r.stored_checksum?.slice(0, 12)}, built ${r.built_checksum?.slice(0, 12)}).`)
      process.exit(r.ok ? 0 : 1)
    }
    console.log(`rebuilt ${r.file} at ${r.at}: checksum ${r.checksum.slice(0, 12)}, digest ${r.digest.slice(0, 12)}; roles ${r.state.projections.brief.roles.total}, mail to decide ${r.state.entities.mail.to_decide}, rules ${r.state.entities.rules.standing + r.state.entities.rules.right_to_work + r.state.entities.rules.voice + r.state.entities.rules.nameable}, bank ${r.state.entities.bank.entries}.`)
    return
  }
  if (sub === 'audit') {
    const a = await auditCampaign(root, { at: opt.at ? new Date(opt.at) : new Date() })
    if (opt.json) console.log(JSON.stringify(a, null, 2)); else console.log(asDataAuditText(a))
    process.exit(a.ok ? 0 : 1)
  }
  if (sub === 'lease') {
    const action = pos[0] || 'status'
    const now = new Date()
    if (action === 'status') {
      const lease = dataLeaseShow(root); const active = lease && !dataLeaseExpired(lease, now) ? lease : null
      if (opt.json) console.log(JSON.stringify({ active, lease, expired: Boolean(lease && !active) }, null, 2)); else console.log(asDataLeaseText(active, root))
      return
    }
    if (action === 'acquire') {
      assertWritableRoot(root, 'data lease acquire')
      if (!opt.holder) usage('data lease acquire needs --holder <name> [--ttl <minutes>] [--model <id>]')
      const lease = dataLeaseAcquire(root, { holder: opt.holder, model: opt.model || 'unknown', ttlMinutes: opt.ttl ? Number(opt.ttl) : 60, reason: opt.reason || null, now })
      console.log(opt.json ? JSON.stringify(lease, null, 2) : asDataLeaseText(lease, root))
      return
    }
    if (action === 'release') {
      assertWritableRoot(root, 'data lease release')
      if (!opt.holder) usage('data lease release needs --holder <name>')
      const r = dataLeaseRelease(root, { holder: opt.holder })
      console.log(opt.json ? JSON.stringify(r, null, 2) : (r.released ? 'data lease released.' : 'no data lease to release.'))
      return
    }
    usage(`unknown data lease command "${action}"`)
  }
  if (sub === 'snapshot') {
    const r = snapshotCampaign(root, { to: opt.to || null, label: opt.label || null, now: new Date() })
    console.log(opt.json ? JSON.stringify(r, null, 2) : `snapshot: ${r.dir}\n  files ${r.files}; tree ${r.tree_digest.slice(0, 12)}; timeline ${r.key.timeline?.slice(0, 12)}; model ${r.key.model?.slice(0, 12)}; bank ${r.key.bank?.slice(0, 12)}.`)
    return
  }
  if (sub === 'restore') {
    if (!opt.from || !opt.to) usage('data restore needs --from <snapshot folder> and --to <empty folder>')
    const r = restoreSnapshot(opt.from, opt.to, { now: new Date() })
    console.log(opt.json ? JSON.stringify(r, null, 2) : `restored ${r.files} files to ${r.to}; tree ${r.tree_digest.slice(0, 12)} matches the snapshot.`)
    return
  }
  if (sub === 'verify-snapshot') {
    if (!opt.from) usage('data verify-snapshot needs --from <snapshot folder>')
    const r = verifySnapshot(opt.from)
    console.log(opt.json ? JSON.stringify(r, null, 2) : (r.ok ? `snapshot ok: ${r.files} files, tree ${r.digest.slice(0, 12)}.` : `snapshot FAILED: digest ${r.digest.slice(0, 12)} != expected ${r.expected.slice(0, 12)}`))
    process.exit(r.ok ? 0 : 1)
  }
  usage(`unknown data command "${sub ?? ''}"`)
}

function logCmd({ opt }) {
  const r = refused(() => logEntry(findRoot(), { title: opt.title, agent: opt.agent, asked: opt.asked, done: opt.done, files: opt.file, check: opt.check, undo: opt.undo, notDone: opt['not-done'], replication: opt.replication, date: opt.date, dryRun: dry(opt) }))
  if (r.dry_run) { console.log(`dry run: would append to ${r.files.join(', ')}; nothing written.\n${r.entry}`); return }
  console.log(`logged: ${r.files.join(', ')}`)
}

function bankCmd(sub, { pos, opt }) {
  if (sub === 'add') {
    const sentences = opt['sentences-file'] ? JSON.parse(readFileSync(opt['sentences-file'], 'utf8')) : undefined
    const r = refused(() => bankAdd(findRoot(), { id: pos[0], wordings: opt.wording, answerFrom: opt['answer-from'] === 'null' ? null : opt['answer-from'], rule: opt.rule, pending: opt.pending, render: opt.render, autonomy: opt.autonomy, category: opt.category, answerType: opt['answer-type'], notes: opt.notes, sentences, dryRun: dry(opt) }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.dry_run ? 'dry run: ' : ''}${r.id}: ${r.added_wordings} wording${r.added_wordings === 1 ? '' : 's'} in ${r.file}, revision ${r.revision}${r.dry_run ? ' (nothing written)' : ''}`)
    return
  }
  if (sub === 'set') {
    const sentences = opt['sentences-file'] ? JSON.parse(readFileSync(opt['sentences-file'], 'utf8')) : undefined
    const val = (k) => opt[k] === undefined ? undefined : opt[k] === 'null' ? null : opt[k]
    const r = refused(() => bankSet(findRoot(), { id: pos[0], why: opt.why, answerFrom: val('answer-from'), rule: val('rule'), pending: val('pending'), render: val('render'), autonomy: opt.autonomy, category: opt.category, answerType: opt['answer-type'], notes: val('notes'), sentences, removeWordings: opt['remove-wording'], moveTo: opt['move-to'], dryRun: dry(opt) }))
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const what = [...r.changed, ...r.removed_wordings.map((w) => `wording "${w}" removed`), ...(r.moved ? [`${r.moved} occurrence(s) moved`] : [])]
    console.log(`${r.dry_run ? 'dry run: ' : ''}${r.id}: ${what.join(', ')} in ${r.file}, revision ${r.revision}${r.dry_run ? ' (nothing written)' : ''}`)
    return
  }
  if (sub !== 'seen') usage(`unknown bank command "${sub ?? ''}"`)
  let r
  try {
    r = recordSeen(findRoot(), { appId: pos[0], fields: opt['fields-file'] ? fieldList(opt) : null, site: opt.site, dryRun: dry(opt) })
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
  if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
  const n = r.recorded.length
  console.log(`${r.dry_run ? 'dry run: ' : ''}${n} answer${n === 1 ? '' : 's'} recorded${r.dry_run ? ' (nothing written)' : n ? ` in ${r.file}, revision ${r.revision}` : ''}`)
  for (const x of r.recorded) console.log(`  ${x.id}  ${x.question}`)
  if (r.already.length) console.log(`${r.already.length} already recorded for this role, left as they were.`)
  for (const x of r.skipped) console.log(`  skipped: ${x.question} (${x.reason})`)
  if (r.unmatched.length) {
    console.log(`${r.unmatched.length} question${r.unmatched.length === 1 ? '' : 's'} the bank does not know yet; add an entry for each:`)
    for (const u of r.unmatched) console.log(`  - ${u.question}${u.options ? ` [${u.options.join(' / ')}]` : ''} = ${u.given ?? ''}`)
  }
}

function fillCmd(sub, { pos, opt }) {
  if (sub !== 'record') usage(`unknown fill command "${sub ?? ''}"`)
  let r
  try {
    r = recordFill(findRoot(), {
      appId: pos[0], url: opt.url, pageTitle: opt.title, site: opt.site,
      skill: opt.skill, skillVersion: opt['skill-version'], fields: [...(opt.field ?? []), ...fieldList(opt)], dryRun: dry(opt),
    })
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
  if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
  const n = r.record.fields.length
  const fields = `${n} field${n === 1 ? '' : 's'}`
  if (r.dry_run) console.log(`dry run: ${r.record.app_id} records ${fields} and would write ${r.file}; nothing written.`)
  else console.log(`fill recorded for ${r.record.app_id}: ${r.file} (${fields})`)
}

function refillCmd({ pos, opt }) {
  let p
  try {
    p = planRefill(findRoot(), pos[0])
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
  if (opt.at) {
    const v = verifyPage(p, { url: opt.at, title: opt.title })
    if (opt.json) { console.log(JSON.stringify({ plan: p, page: v }, null, 2)); process.exit(v.ok ? 0 : 1) }
    if (v.ok) {
      console.log(`page check: every check matches (${v.checks.map((c) => c.name).join(', ')}). Safe to fill from this plan.`)
      return
    }
    for (const c of v.checks.filter((x) => !x.ok)) {
      console.log(`page check failed on the ${c.name}: the record is "${c.recorded}" and the page is "${c.seen}".`)
    }
    console.log('Nothing was filled. Stop and say which page you are on.')
    process.exit(1)
  }
  if (opt.json) { console.log(JSON.stringify(p, null, 2)); return }
  console.log(`refill plan for ${p.app_id} (read only: nothing is typed, written or sent)`)
  console.log(`  page: ${p.url}`)
  if (p.page_title) console.log(`  title to expect: ${p.page_title}`)
  const bits = [p.site && `site ${p.site}`, p.skill && `skill ${p.skill}${p.skill_version ? ` ${p.skill_version}` : ''}`].filter(Boolean)
  if (bits.length) console.log(`  ${bits.join(', ')}`)
  if (p.filled_at) console.log(`  recorded ${p.filled_at}${p.timeline_event ? `; timeline event in force ${p.timeline_event.event} ${p.timeline_event.ts}` : ''}`)
  console.log(`  ${p.count} field${p.count === 1 ? '' : 's'}, in this order:`)
  p.fields.forEach((f, i) => console.log(`    ${i + 1}. ${f.label} = ${f.value === '' ? '(blank: nothing was recorded)' : f.value}`))
  if (p.blanks.length) console.log(`  blank and named: ${p.blanks.join(', ')}`)
  console.log('  Stop on the review page. hj refill never presses Submit, ticks a declaration or solves a check.')
}

function briefCmd({ opt }) {
  const r = brief(findRoot())
  console.log(opt.json ? JSON.stringify(r, null, 2) : asBriefText(r))
}

function handoffCmd({ opt }) {
  let r
  try {
    r = handoff(findRoot(), { doing: opt.doing, next: opt.next, questions: opt.question ?? [], files: opt.file ?? [], dryRun: dry(opt) })
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
  if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
  if (r.dry_run) console.log(`dry run: the handoff passes every check and would be written to ${r.file}; nothing written.`)
  else console.log(`handoff written to ${r.file}`)
}

async function tryCmd({ pos, opt }) {
  if (!pos[0]) usage('try needs the posting URL')
  const r = await tryRun(findRoot(), pos[0], { hax: opt.hax === true, keep: opt.keep === true, keepCopy: opt['keep-copy'], peakOk: opt['peak-ok'] })
  console.log(screen(r))
  process.exit(r.ok ? 0 : 1)
}

const KIND = {
  'hj-try-': 'copies of the campaign kept by hj try --keep-copy, or from a try that stopped',
  'hj-dry-': 'dry-run packs', 'hj-dry-pack-': 'dry-run packs', 'hj-lint-': 'lint scratch files',
  'hj-chrome-': 'throwaway Chrome profiles from printing the CV', 'hj-pack-': 'pack test output',
  'hj-timeline-': 'timeline test campaigns', 'hj-ledger-': 'ledger test campaigns (before Plan 011)', 'hj-mcp-': 'MCP server test campaigns',
  'hj-tryroot-': 'hj try test campaigns', 'hj-act-': 'activity log tests',
}

function tidyCmd({ opt }) {
  const r = tidy(tmpdir(), { yes: opt.yes === true, all: opt.all === true, root: findRoot() })
  const mb = (b) => `${(b / 1e6).toFixed(1)} MB`
  if (!r.found.length) console.log(`Nothing to tidy in ${tmpdir()}${opt.all ? '' : ' (folders younger than an hour are left alone; --all includes them)'}.`)
  else {
    console.log(`${opt.yes ? 'Removed' : 'Would remove'} ${r.found.length} folder${r.found.length === 1 ? '' : 's'} hj left in ${tmpdir()} (${mb(r.found.reduce((n, f) => n + f.bytes, 0))}):`)
    const kinds = new Map() // grouped by kind: hj-try-, hj-timeline-, ...
    for (const f of r.found) {
      const k = PREFIXES.filter((p) => f.name.startsWith(p)).sort((a, b) => b.length - a.length)[0]
      const g = kinds.get(k) ?? { n: 0, bytes: 0, oldest: 0 }
      kinds.set(k, { n: g.n + 1, bytes: g.bytes + f.bytes, oldest: Math.max(g.oldest, f.age_h) })
    }
    for (const [k, g] of kinds) console.log(`  ${k}*  ${g.n} folder${g.n === 1 ? '' : 's'}, ${mb(g.bytes)}, oldest ${g.oldest} h  (${KIND[k] ?? 'hj temp files'})`)
    for (const f of r.failed) console.log(`  could not remove ${f.name} (${f.error}); it may be in use`)
    if (!opt.yes) console.log('Nothing removed yet. Run hj tidy --yes to remove them.')
  }
  if (r.marker === 'stale' || r.marker === 'removed') console.log(`An old try marker (logs/.try-active) ${r.marker === 'removed' ? 'was removed' : 'is left from a try that did not finish; --yes removes it'}.`)
  if (r.marker === 'live') console.log('A try is running now (logs/.try-active); its folder is left alone.')
  process.exit(r.failed.length ? 1 : 0)
}

// Plan 011 slice 3 and Plan 011.5: read and act on mail. Counts and labels only on accounts/sync; mail content only
// when the person asks for a thread, message or attachment. No token or client secret is ever printed here.
async function mailCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'accounts') {
    const r = mailAccounts(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (r.note) console.log(r.note)
    for (const a of r.accounts) {
      if (a.provider === 'gmail') console.log(`${a.label}: Gmail; ${a.connected ? 'connected' : a.needs_reconnect ? `reconnect needed (${a.reconnect_reason ?? 'sign-in needed'})` : 'not connected'}; last read ${a.synced_at ?? 'never'}; ${a.records} records kept`)
      else console.log(`${a.label}: ${a.provider ?? 'imap'} ${a.host ?? ''} ${(a.mailboxes ?? []).join(', ')}; password ${a.password_set ? 'set' : 'NOT set'}; last read ${a.synced_at ?? 'never'}; ${a.records} records kept`)
    }
    if (!r.accounts.length && r.gmail_client_ready === false) console.log('No Gmail sign-in is set up on this computer yet.')
    return
  }
  if (sub === 'permissions') {
    const r = mailToolPolicy(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    for (const g of r.groups) {
      console.log(`${g.label}: ${g.note}`)
      for (const t of r.tools.filter((x) => x.group === g.id)) console.log(`  ${t.name.padEnd(28)} ${t.value.padEnd(6)} (${t.id})`)
    }
    return
  }
  if (sub === 'permission') {
    if (pos[0] !== 'set' || !pos[1] || !pos[2]) usage('mail permission set needs <tool> <always|ask|never>')
    if (!MAIL_TOOL_IDS.includes(pos[1])) usage(`mail permission set: "${pos[1]}" is not a Gmail connector tool`)
    if (!TOOL_PERMISSION_VALUES.includes(pos[2])) usage('mail permission set: value must be always, ask or never')
    const r = setMailToolPermission(root, { tool: pos[1], value: pos[2], dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.dry_run ? 'dry run: would save: ' : 'Saved: '}${r.said.replace(/^Saved: /, '')}`)
    return
  }
  if (sub === 'connect') {
    const label = opt.label ?? 'apply'
    const { connectMailAccount, hasClientConfig, scopesFor } = await import('../lib/mail/auth.mjs')
    if (!opt.json && hasClientConfig(root)) console.log(`Opening Google sign-in in your browser to connect ${label}...`)
    const r = await connectMailAccount(root, { label, scopes: scopesFor(switchesFromPermissions(root)) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`Connected ${r.label}. The sign-in is stored in the person's secrets folder; Hax never sees the token.`)
    return
  }
  if (sub === 'disconnect') {
    const label = opt.label ?? 'apply'
    const { disconnectMailAccount } = await import('../lib/mail/auth.mjs')
    const r = await disconnectMailAccount(root, { label })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (!r.removed && !r.revoked) console.log(`No Gmail account or token for ${r.label}; nothing to disconnect.`)
    else console.log(`Disconnected ${r.label}${r.revoked ? ' (revoked with Google)' : ' (local record removed; Google revoke did not answer)'}.`)
    return
  }
  if (sub === 'sync') {
    const r = await mailSync(root, { account: opt.account ?? null, since: opt.since ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); process.exit(r.results.some((x) => x.error) ? 1 : 0) }
    if (!r.results.length) console.log('No accounts yet: connect your email (hj mail connect) or write accounts.json in the mail folder and .secrets.env in the app secrets folder.')
    for (const x of r.results) {
      if (x.error) { console.log(`${x.account}: stopped, ${x.error}`); continue }
      const boxes = (x.mailboxes ?? []).map((m) => m.unread_unchanged === null ? `${m.mailbox} ${m.messages} (read-only: Gmail state unchanged)` : `${m.mailbox} ${m.messages}${m.from_scratch ? ' (from the start)' : ''}, unread ${m.unseen_before ?? '?'} before and ${m.unseen_after ?? '?'} after${m.unread_unchanged === false ? ' (CHANGED: stop and tell the owner)' : ''}`).join(', ')
      console.log(`${x.account}: ${x.fetched} read${boxes ? ` (${boxes})` : ''}; ${x.dry_run ? 'dry run, nothing kept' : `${x.new_records} new records, ${x.already_kept} already kept`}`)
    }
    process.exit(r.results.some((x) => x.error) ? 1 : 0)
  }
  if (sub === 'live') {
    const r = await mailLive(root, { model: opt.model, minConfidence: opt['min-confidence'] !== undefined ? Number(opt['min-confidence']) : 0.8 })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); process.exit(r.stopped ? 1 : 0) }
    for (const x of r.reads) console.log(`${x.account}: ${x.error ? `stopped, ${x.error}` : `${x.new_records} new, unread ${x.unread_unchanged === false ? 'CHANGED' : x.unread_unchanged === null ? 'read-only' : 'unchanged'}`}`)
    if (r.stopped) { console.log(`Nothing written: ${r.stopped}.`); process.exit(1) }
    console.log(`${r.written.length} lines written to the timeline${r.written.length ? ':' : '.'}`)
    for (const e of r.written) console.log(`  ${e.received_at}  ${e.app_id}  ${e.kind}${e.deadline ? ` (deadline ${e.deadline})` : ''}`)
    for (const x of r.refused) console.log(`  refused ${x.n}: ${x.error}`)
    console.log(`${r.waiting} lines wait for the owner's yes (hj mail propose); ${r.to_decide} messages wait for a decision (hj mail review).`)
    process.exit(0)
  }
  if (sub === 'job') {
    const id = opt.app ?? pos[0]
    if (!id) usage('mail job needs an app_id')
    const rows = mailForJob(root, id)
    if (opt.json) { console.log(JSON.stringify({ app_id: id, mail: rows }, null, 2)); return }
    if (!rows.length) console.log('No mail tied to this job.')
    for (const m of rows) console.log(`${m.when ?? '?'}  ${m.kind_label.padEnd(14)} ${m.from.name} (${m.from.domain})  "${m.subject}"${m.deadline ? `  due ${m.deadline_when}` : ''}  [${m.how}]`)
    return
  }
  if (sub === 'needs') {
    const needs = mailNeeds(root, { now: new Date() })
    if (opt.json) { console.log(JSON.stringify({ needs }, null, 2)); return }
    if (!needs.length) console.log('No mail waits on you.')
    for (const n of needs) console.log(`${n.title}\n  ${n.say}${n.due ? `\n  due ${n.due.slice(0, 10)}` : ''}`)
    return
  }
  if (sub === 'people') {
    const people = mailPeople(root)
    if (opt.json) { console.log(JSON.stringify({ people }, null, 2)); return }
    if (!people.length) console.log('No one has written in person yet.')
    for (const p of people) console.log(`${p.last_when ?? '?'}  ${p.name} (${p.domain})  ${p.messages} message${p.messages === 1 ? '' : 's'}: ${Object.entries(p.kinds).map(([k, n]) => `${n} ${k}`).join(', ')}${p.apps.length ? `  jobs: ${p.apps.join(', ')}` : ''}`)
    return
  }
  if (sub === 'activity') {
    if (opt.since && !/^\d{4}-\d{2}-\d{2}$/.test(opt.since)) usage('mail activity --since takes YYYY-MM-DD')
    const r = mailActivity(root, { since: opt.since ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const t = r.total
    console.log(`${t.read} read, ${t.noise} noise, ${t.tied} tied to a job (${t.by_timeline} through the timeline), ${t.ambiguous} could be several jobs, ${t.unsorted} not sorted yet.`)
    for (const d of r.days) console.log(`${d.on}  ${d.read} read, ${d.noise} noise${d.tied ? `, ${d.tied} tied` : ''}${d.ambiguous ? `, ${d.ambiguous} unclear` : ''}${d.unsorted ? `, ${d.unsorted} not sorted` : ''}`)
    return
  }
  if (sub === 'search') {
    const q = opt.q ?? pos[0]
    if (q === undefined || q === '') usage('mail search needs a query, for example: hj mail search "from:acme"')
    const r = await mailSearch(root, { q, account: opt.account ?? null, max: opt.max ? Number(opt.max) : 20, page_token: opt['page-token'] ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (!r.threads.length) console.log('No threads matched.')
    for (const t of r.threads) console.log(`${t.id}  ${String(t.date ?? '').slice(0, 10)}  ${t.from ?? ''}  ${t.message_count ?? '?'} msg  "${t.subject ?? ''}"`)
    if (r.next_page_token) console.log(`More: hj mail search ${JSON.stringify(q)} --page-token ${r.next_page_token}`)
    return
  }
  if (sub === 'thread') {
    const id = opt.thread ?? pos[0]
    if (!id) usage('mail thread needs a thread_id')
    const r = await mailThread(root, { thread_id: id, format: opt.format ?? 'plain', account: opt.account ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const th = r.thread ?? {}
    console.log(`${th.id ?? id}  "${th.subject ?? ''}"  (${th.messages?.length ?? 0} messages)`)
    for (const m of th.messages ?? []) console.log(`\n--- ${m.date ?? ''} ${m.from?.name ?? ''} <${m.from?.address ?? ''}>\nSubject: ${m.subject ?? ''}\n${m.text ?? ''}`)
    return
  }
  if (sub === 'message') {
    const id = opt.message ?? pos[0]
    if (!id) usage('mail message needs a message_id')
    const r = await mailMessage(root, { message_id: id, format: opt.format ?? 'plain', account: opt.account ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const m = r.message ?? {}
    console.log(`From: ${m.from?.name ? `${m.from.name} <${m.from.address}>` : m.from?.address ?? ''}\nDate: ${m.date ?? ''}\nSubject: ${m.subject ?? ''}\n\n${m.text ?? ''}`)
    return
  }
  if (sub === 'attachment') {
    const mid = opt.message ?? pos[0], aid = opt.attachment ?? pos[1] ?? null
    if (!mid || (!aid && !opt.filename && opt.index === undefined)) usage('mail attachment needs <message_id> and --filename <name> [--index <n>] or an attachment id')
    const r = await mailAttachment(root, { message_id: mid, attachment_id: aid, filename: opt.filename ?? null, index: opt.index ?? null, account: opt.account ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.filename}: ${r.size} bytes, ${r.mime_type}; saved at ${r.path}`)
    return
  }
  if (sub === 'labels') {
    const r = await mailLabels(root, { account: opt.account ?? null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    for (const l of r.labels) console.log(`${l.id}  ${l.name}  (${l.type ?? 'user'})`)
    return
  }
  if (sub === 'label-create') {
    const name = opt.name ?? pos[0]
    if (!name) usage('mail label-create needs a label name')
    const r = await mailLabelCreate(root, { name, account: opt.account ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(r.dry_run ? `dry run: would create label "${name}"` : `Created label "${r.label?.name ?? name}" (${r.label?.id ?? '?'}).`)
    return
  }
  if (sub === 'file') {
    const threadId = opt.thread ?? (opt.message ? null : pos[0] ?? null)
    const messageId = opt.message ?? null
    if (!threadId && !messageId) usage('mail file needs a thread_id or --message <message_id>')
    const r = await mailFile(root, { thread_id: threadId, message_id: messageId, add_labels: opt.add ?? [], remove_labels: opt.remove ?? [], archive: opt.archive === true, account: opt.account ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (r.dry_run) { console.log(`dry run: would add [${r.would?.add_label_ids ?? ''}] and remove [${r.would?.remove_label_ids ?? ''}]`); return }
    console.log(`Filed ${r.thread_id ? `thread ${r.thread_id}` : `message ${r.message_id}`}: added [${(r.added ?? []).join(', ')}], removed [${(r.removed ?? []).join(', ')}].`)
    return
  }
  if (sub === 'draft') {
    const to = opt.to ?? (opt['reply-to'] ? null : pos[0]), body = opt.body ?? (opt['reply-to'] ? pos[0] : pos[1])
    if ((!to && !opt['reply-to']) || !body) usage('mail draft needs --body <text> and --to <address> or --reply-to <message_id>')
    const r = await mailDraft(root, { thread_id: opt.thread ?? null, reply_to_message_id: opt['reply-to'] ?? null, to, cc: opt.cc ?? null, subject: opt.subject ?? '', body, account: opt.account ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(r.dry_run ? `dry run: would draft to ${r.would?.draft?.to ?? 'the recipient'}` : `Draft created (${r.draft?.id ?? '?'}); the person sends it from Gmail.`)
    return
  }
  if (sub === 'notify') {
    const kind = opt.kind ?? pos[0]
    if (!kind) usage(`mail notify needs --kind ${NOTIFY_KINDS.join('|')}`)
    const r = await mailNotify(root, { kind, account: opt.account ?? null, dryRun: dry(opt) })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(r.dry_run ? `dry run: would send "${r.would_send?.subject}" to the signed-in address` : `Sent "${r.sent?.subject}" to the signed-in address.`)
    return
  }
  if (sub === 'review') {
    // --list lists every record for review and --dry-run rehearses; neither writes. Only a plain review persists new
    // recognitions and matches (Plan 035 review: --list used to write nine records silently).
    const r = mailReview(root, { all: opt.all === true, dryRun: dry(opt) || opt.list === true })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    const fmt = (o) => Object.entries(o).map(([k, v]) => `${k} ${v}`).join(', ') || 'none'
    console.log(`${r.counts.records} records. Kinds: ${fmt(r.counts.kind)}. Matches: ${fmt(r.counts.match)}.`)
    const rows = opt.list ? r.rows : r.questions
    if (rows.length) console.log(opt.list ? 'Every record:' : `${r.questions.length} for a decision (hj mail decide):`)
    for (const x of rows) console.log(`  ${x.id}  ${x.date.slice(0, 10)}  ${x.account}  ${x.from_domain}  ${x.kind}${x.suspicious ? ' (SUSPICIOUS)' : ''}  ${x.app_id ?? x.match}${x.candidates.length && !x.app_id ? ` [${x.candidates.join(' | ')}]` : ''}  "${x.subject}"`)
    return
  }
  if (sub === 'decide') {
    const r = mailDecide(root, pos[0], { kind: opt.kind, app_id: opt.app ?? null, by: opt.by ?? 'agent' })
    console.log(opt.json ? JSON.stringify(r, null, 2) : `${r.id}: ${r.kind}, ${r.app_id ?? r.match}`)
    return
  }
  if (sub === 'propose') {
    const r = mailPropose(root, { model: opt.model, by: opt.by ?? 'agent', minConfidence: opt['min-confidence'] !== undefined ? Number(opt['min-confidence']) : 0 })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    if (!r.events.length) console.log('Nothing to propose: every matched reply is already in the timeline.')
    r.events.forEach((e, i) => console.log(`  ${i + 1}. ${e.received_at}  ${e.app_id}  ${e.kind}${e.deadline ? ` (deadline ${e.deadline})` : ''}  ${e.from_domain}  "${e.subject}"`))
    if (r.file) console.log(`
${r.events.length} lines proposed in ${r.file}. Nothing is written until: hj mail apply <file> [--only 1,2,...]`)
    for (const x of r.skipped) console.log(`  not proposed: ${x.id} ${x.error ?? 'below the confidence asked'}`)
    return
  }
  if (sub === 'apply') {
    const r = mailApply(root, pos[0], { only: opt.only ? String(opt.only).split(',').map(Number) : null })
    if (opt.json) { console.log(JSON.stringify(r, null, 2)); return }
    console.log(`${r.added.length} lines written to the timeline.`)
    for (const x of r.refused) console.log(`  ${x.n}: ${x.error}`)
    process.exit(r.refused.length ? 1 : 0)
  }
  usage(`unknown mail command "${sub ?? ''}"`)
}

async function sourceCmd(sub, { pos, opt }) {
  if (sub === 'posting') {
    if (!pos[0]) usage('source posting needs an app_id')
    const person = paths(findRoot())
    if (opt.write && !opt['traced-to']) usage('source posting --write needs --traced-to <the employer\'s own posting>')
    let r = checkSavedPosting(person, pos[0], { company: opt.company, url: opt.url, sourceKind: opt['source-kind'], postedAt: opt.posted, tracedTo: opt['traced-to'] })
    let trace = null
    if (opt['traced-to']) {
      trace = await traceSavedPosting(person, pos[0], opt['traced-to'], { write: opt.write === true, dryRun: dry(opt), model: opt.model ?? 'deepseek-flash' })
      r = { ...r, trace }
    }
    if (opt.json) console.log(JSON.stringify(r, null, 1))
    else {
      console.log(asPostingText(r))
      if (trace) console.log(asTraceText(trace))
    }
    process.exit(r.verdict === 'suspect' ? 1 : 0)
  }
  if (sub !== 'check' || !pos[0]) usage('source check needs a company name')
  if (opt.add && !['employer', 'agency'].includes(opt.add)) usage('--add takes employer or agency')
  const root = findRoot()
  const person = paths(root)
  const r = await checkSource({ sites: person.sites, secrets: person.secrets }, pos.join(' '), { write: opt.write === true && !dry(opt), add: opt.add, website: opt.website, why: opt.why })
  if (opt.json) console.log(JSON.stringify(r, null, 1)); else console.log(asSourceText(r))
  process.exit(r.verdict === 'fail' ? 1 : 0)
}

// Plan 021: the material the person gave, kept as given and read as text.
function documentCmd(sub, { pos, opt }) {
  const root = findRoot()
  if (sub === 'add') {
    if (!pos[0]) usage('document add needs the path of the file to keep')
    try {
      const r = documentAdd(root, { file: resolve(pos[0]), what: opt.what ?? null, dryRun: dry(opt) })
      if (opt.json) { console.log(JSON.stringify({ ...r, file: display(root, r.file) }, null, 1)); return }
      const said = r.dry_run ? 'dry run: would keep' : r.already ? 'already kept' : 'kept'
      console.log(`${said} ${display(root, r.file)} as ${r.source}${r.onboarding ? `; onboarding is at ${r.onboarding}` : ''}`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'text') {
    if (!pos[0]) usage('document text needs the document\'s name, as hj document list shows it')
    try {
      const r = documentText(root, { name: pos[0], force: opt.force === true })
      if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
      console.log(`${r.text} (${r.characters} characters)`)
      if (opt.print) console.log(r.preview + (r.truncated ? '\n[more in the file]' : ''))
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'list' || !sub) {
    const rows = documentList(root)
    console.log(opt.json ? JSON.stringify(rows, null, 1) : asDocumentText(rows))
    return
  }
  usage(`unknown document command "${sub}"`)
}

// Plan 021: where the first session stands, and what Hax noticed and did not ask.
function onboardCmd(sub, { pos, opt }) {
  // Plan 016: a new pack in a folder the caller names, before there is any person to find.
  if (sub === 'start') {
    if (!pos[0]) usage('onboard start needs the folder for the new person\'s pack')
    try {
      const r = initPackAt(resolve(pos[0]), { name: opt.name, dryRun: dry(opt) })
      if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
      console.log((r.dry_run ? 'dry run: would make ' : 'made ') + r.dir + ' for ' + r.name + ': ' + r.files.length + ' files' + (r.git ? ', with its own history' : '') + '. Onboarding is at material.')
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  const root = findRoot()
  if (!sub || sub === 'show') {
    const w = onboardingWhere(root)
    if (opt.json) { console.log(JSON.stringify(w ?? { state: 'done' }, null, 1)); return }
    console.log(w ? `Onboarding: ${w.label}. Next: ${w.step} (${w.tool}). Questions asked: ${w.questions_asked} of about ${w.of_about}.` : 'Onboarding is finished, or this folder is not onboarding.')
    return
  }
  if (sub === 'note') {
    try {
      const r = addNote(root, { kind: opt.kind, about: opt.about, line: opt.line, note: opt.note, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would note' : 'noted'} ${r.id} (${r.count} notes) in ${r.file}`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'view') {
    console.log(JSON.stringify(onboardView(root), null, 1))
    return
  }
  if (sub === 'needs') {
    const r = onboardNeeds(root)
    if (opt.json) { console.log(JSON.stringify(r, null, 1)); return }
    console.log(r.card ? r.card.question + ' (' + r.waiting + ' waiting)' : 'Nothing else Hax needs to ask today.')
    return
  }
  if (sub === 'first') {
    const r = firstThree(root)
    console.log(opt.json ? JSON.stringify(r, null, 1) : (r.roles.length
      ? r.roles.map((x, i) => (i + 1) + '. ' + (x.company ?? x.app_id) + (x.role ? ' - ' + x.role : '') + ' (' + (x.verdict ?? '?') + (x.score !== null && x.score !== undefined ? ', ' + x.score : '') + ')').join('\n')
      : 'No role is scored yet: the first three come after the setup answers.'))
    return
  }
  if (sub === 'notes') {
    const rows = listNotes(root)
    console.log(opt.json ? JSON.stringify(rows, null, 1) : asNotesText(rows))
    return
  }
  if (sub === 'gaps') {
    const rows = onboardGaps(root, { theme: opt.theme ?? null })
    console.log(opt.json ? JSON.stringify(rows, null, 1) : asGapsText(rows))
    return
  }
  if (sub === 'set') {
    if (!pos[0]) usage('onboard set needs a state: material, reading, questions, direction or first_score')
    try {
      const r = setOnboarding(root, { state: pos[0], dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would move' : 'moved'} onboarding from ${r.from} to ${r.state}`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'ask') {
    try {
      const r = askOnboard(root, { about: opt.about, line: opt.line, question: opt.question ?? null, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would record' : 'recorded'} question ${r.n} of about ${r.of_about} (${r.about}); the state is ${r.state}`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'positioning') {
    try {
      const r = setPositioning(root, { line: opt.line, dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: would write' : 'wrote'} the positioning line in ${r.file}: ${r.line}`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  if (sub === 'finish') {
    try {
      const r = finishOnboarding(root, { dryRun: dry(opt) })
      console.log(opt.json ? JSON.stringify(r, null, 1) : `${r.dry_run ? 'dry run: the first session passes' : 'the first session is finished'}: model revision ${r.model_revision}, ${r.profiles} profile(s), ${r.scored} posting(s) scored`)
    } catch (err) { console.error(err.message); process.exit(1) }
    return
  }
  usage(`unknown onboard command "${sub}"`)
}

function whereCmd({ pos }) {
  const what = pos[0]
  if (!what) usage('where needs code, person, campaign or home')
  let value
  if (what === 'code') value = CODE_ROOT
  else if (what === 'person') value = findRoot()
  else if (what === 'campaign') value = dirname(paths(findRoot()).timeline)
  else if (what === 'home') value = homeDir()
  else usage(`unknown place "${what}": code, person, campaign or home`)
  console.log(value)
}

function importCmd(sub, { opt }) {
  if (sub !== 'campaign') usage('import: only "campaign" is known: hj import campaign --from <old checkout> --to <person folder>')
  if (!opt.from || !opt.to) usage('import campaign needs --from <old checkout> and --to <person folder>')
  try {
    const r = importCampaign({ from: resolve(opt.from), to: resolve(opt.to), replace: opt.replace === true, dryRun: dry(opt) })
    console.log(opt.json ? JSON.stringify(r, null, 1) : asImportText(r))
  } catch (err) { console.error(err.message); process.exit(1) }
}

function initCmd({ pos, opt }) {
  const name = pos.join(' ').trim() || opt.name || ''
  const home = opt.home ? resolve(opt.home) : undefined
  try {
    const r = initPerson(name, { ...(home ? { home } : {}), dryRun: dry(opt) })
    if (r.dry_run) {
      console.log(`dry run: would make ${r.dir} for ${r.name} (id ${r.id}), ${r.files.length} files and a local history. Nothing written.`)
      return
    }
    console.log(`Made ${r.dir}`)
    console.log(`  ${r.files.length} files, and its own history (first commit: ${r.git})`)
    console.log(`  ${r.settings} names ${r.id} as the open person`)
    console.log(`Next: cd ${r.dir} && hj brief, or open it in the app (HAXJOBS_HOME=${r.home}).`)
  } catch (err) {
    console.error(err.message)
    process.exit(1)
  }
}

// Plan 021: a write made with the command line is committed in the person folder at once, one commit per command, so
// every change has an undo like the tools' writes. Only folders under HAXJOBS_HOME have a history of their own; the
// campaign repo's commits stay the owner's. A history failure never fails the command.
const CLI_HISTORY = (() => {
  try {
    const root = findRoot()
    return { root, before: repoStatus(root) }
  } catch {
    return null
  }
})()
process.on('exit', (code) => {
  if (code !== 0 || !CLI_HISTORY) return
  try {
    commitSince(CLI_HISTORY.root, CLI_HISTORY.before, process.argv.slice(2, 4).join(' '))
  } catch {
    // say nothing: the command's own result matters more than its history
  }
})

const [cmd, sub, ...rest] = process.argv.slice(2)
const all = [sub, ...rest].filter((x) => x !== undefined)

// Plan 035: the code checkout's campaign copy is archived read-only. Reads and tests still use it; write commands refuse
// before touching anything, and name the canonical person folder. `import`, `init`, `try` and `data` write their own
// target after their own checks; dry runs are allowed everywhere.
function cliReadOnly(c = cmd, s = sub, args = all) {
  if (args.includes('--dry-run') || process.env.HJ_DRY_RUN === '1') return true
  const has = (x) => args.includes(x)
  switch (c) {
    case 'help': case '--help': case '-h': case 'where': case 'brief': case 'next': case 'jobs': case 'hub': case 'today': case 'workshop':
    case 'answer': case 'lint': case 'scripts': case 'events': case 'try': case 'init': case 'import': case 'data': case 'ledger':
    case 'log': case 'handoff':
      // worklog/WORKLOG/lab replication and state/handoff are records, not campaign evidence; the repo copy keeps its
      // own handoff and worklog for the next coding session while the campaign evidence stays read-only.
      return true
    case 'timeline': return ['check', 'status', 'report'].includes(s)
    case 'model': {
      if (['get', 'find', 'cited-by', 'usable', 'status', 'audit', 'check', 'view'].includes(s)) return true
      if (s === 'build' || s === 'migrate') return has('--check')
      if (s === 'names') return !has('--write')
      if (s === 'lease') return ['status', 'check'].includes(args[0])
      return false
    }
    case 'map': return s === 'check' || s === 'where' || has('--write') || s === '--write'
    case 'instructions': return !has('--write')
    case 'profile': return ['list', 'show', 'route', 'gate'].includes(s)
    case 'posting': return s === 'gates' || s === 'check'
    case 'site': return s === 'find'
    case 'agency': return ['list', 'show', 'due'].includes(s)
    case 'contact': return ['show', 'due', 'route'].includes(s)
    case 'way': return s === 'show'
    case 'strategy': return ['list', 'show', 'gaps', 'changes', 'job', 'results', 'due'].includes(s) || (s === 'move-old' && has('--dry-run'))
    case 'research': return s === 'list'
    case 'case': return ['show', 'check', 'ready'].includes(s) || (['audit', 'critic'].includes(s) && !has('--record'))
    case 'path': return ['list', 'show'].includes(s)
    case 'job': return ['list', 'show', 'brief'].includes(s)
    case 'document': return ['list', 'text'].includes(s)
    case 'onboard': return ['view', 'show', 'notes', 'gaps', 'first'].includes(s)
    case 'foryou': return s !== 'tell' && s !== 'headline'
    case 'stale': return s !== 'settle' && s !== 'undo'
    case 'morning': return s !== 'build'
    case 'watch': return s === 'inbox'
    case 'mail': return ['accounts', 'permissions', 'people', 'activity'].includes(s)
    case 'review': return s === 'check'
    case 'hold': case 'bin': return s === 'list'
    case 'save': return s === 'list'
    case 'surface': return s === 'due'
    case 'runs': return true
    case 'cred': return ['list', 'reveal'].includes(s)
    case 'source': return !has('--write') && !has('--add')
    default: return false
  }
}
// Plan 047: a command an agent runs carries the agent's name, stamped by the app. The same roles judge it as an app tool.
const AGENT = process.env[AGENT_ENV] || null
if (AGENT) {
  let no = null
  try { no = commandRefusal(findRoot(), { agent: AGENT, cmd, sub, args: all, readOnly: cliReadOnly() }) } catch { /* no person folder here: the command says what it needs */ }
  if (no) { console.error(`hj: refused (${no.rule}): ${no.reason}`); process.exit(1) }
}
if (!cliReadOnly()) {
  try {
    const guardRoot = findRoot()
    assertWritableRoot(guardRoot, `hj ${cmd}${sub ? ` ${sub}` : ''}`.trim())
  } catch (err) {
    if (/archived read-only/.test(String(err?.message))) { console.error(err.message); process.exit(1) }
    // No campaign root in cwd (e.g. a command that does not need one): leave it to the command to report what it needs.
  }
}
if (cmd === 'ledger') { console.error('hj ledger was renamed hj timeline (Plan 011, 2026-11-15); run: node hj/bin/hj.mjs timeline ' + [sub, ...rest].filter(Boolean).join(' ')); process.exit(1) }
if (cmd === 'where') whereCmd(parse(all))
else if (cmd === 'document') documentCmd(sub, parse(rest, ['force', 'print']))
else if (cmd === 'onboard') onboardCmd(sub, parse(rest))
else if (cmd === 'init') initCmd(parse(all, ['dry-run']))
else if (cmd === 'import') importCmd(sub, parse(all, ['replace']))
else if (cmd === 'timeline') timeline(sub, parse(rest))
else if (cmd === 'pack') packCmd(parse(all))
else if (cmd === 'answer') answerCmd(parse(all))
else if (cmd === 'lint') lintCmd(parse(all))
else if (cmd === 'model') modelCmd(sub, parse(rest, ['all', 'check', 'force', 'usable', 'write', 'strict']))
else if (cmd === 'cv') cvCmd(sub, rest)
else if (cmd === 'fill') fillCmd(sub, parse(rest))
else if (cmd === 'bank') bankCmd(sub, parse(rest, [], ['wording', 'remove-wording']))
else if (cmd === 'site') siteCmd(sub, parse(rest))
else if (cmd === 'scripts') { const o = parse(all).opt; const r = scriptsReport(findRoot(), { date: o.date, session: o.session ?? null }); console.log(o.json ? JSON.stringify(r, null, 2) : asScriptsText(r)) }
else if (cmd === 'today') { const o = parse(all).opt; const r = today(findRoot()); console.log(o.json ? JSON.stringify(r, null, 2) : asTodayText(r)) }
else if (cmd === 'next') { const o = parse(all).opt; const r = nextSteps(findRoot()); console.log(o.json ? JSON.stringify(forAgent(r), null, 2) : asNextText(r)) }
else if (cmd === 'team') { teamCmd(parse(all)).catch((e) => { console.error(e.message); process.exit(1) }) }
else if (cmd === 'worker') { workerCmd(parse(all)) }
else if (cmd === 'metrics') metricsCmd(parse(all))
else if (cmd === 'run') { runCmd(parse(all)) }
else if (cmd === 'permissions') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  const { pos, opt } = parse(all)
  if (pos[0] !== 'show') usage('permissions show [--json]')
  const r = readPermissions(findRoot())
  const warn = r.invalid ? `\nWarning: ${r.error ?? 'saved permissions could not be read'}. Every row is closed (refused) until the file is fixed.` : r.state === 'defaults' ? '\nNote: no saved permissions file; the documented default rows apply.' : r.state === 'migrated' ? '\nNote: the older permissions file was read as migrated rows; save once to write the current format.' : ''
  console.log(opt.json ? JSON.stringify(r, null, 2) : `What Hax may do (${r.at}):\n` + r.rows.map((row) => `  ${row.label.padEnd(36)} ${row.locked ? `${LEVERS.named} (locked)` : LEVERS[row.value] ?? row.value}`).join('\n') + warn)
}
else if (cmd === 'foryou') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  foryouCmd(parse(all))
}
else if (cmd === 'stale') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  staleCmd(parse(all))
}
else if (cmd === 'morning') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  morningCmd(parse(all))
}
else if (cmd === 'jobs') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  jobsCmd(parse(all))
}
else if (cmd === 'watch') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  watchCmd(sub, parse(rest))
}
else if (cmd === 'hub') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  hubCmd(parse(all))
}
else if (cmd === 'workshop') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  workshopCmd(parse(all))
}
else if (cmd === 'events') {
  if (process.argv.slice(2).includes('--help')) { console.log(USAGE); process.exit(0) }
  eventsCmd(sub, parse(all))
}
else if (cmd === 'cred') credCmd(sub, parse(rest, [], ['host'])).catch((err) => { console.error(`hj cred: ${err.message}`); process.exit(1) })
else if (cmd === 'data') dataCmd(sub, parse(rest, ['apply', 'force', 'write', 'check'])).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'log') logCmd(parse(all, [], ['done', 'file']))
else if (cmd === 'refill') refillCmd(parse(all))
else if (cmd === 'brief') briefCmd(parse(all))
else if (cmd === 'handoff') handoffCmd(parse(all, [], ['question', 'file']))
else if (cmd === 'modelling') modellingCmd(sub, parse(rest, ['for-action', 'asked'], ['correction', 'rule']))
else if (cmd === 'tidy') tidyCmd(parse(all, ['yes', 'all']))
else if (cmd === 'try') tryCmd(parse(all, ['keep', 'hax']))
else if (cmd === 'source') sourceCmd(sub, parse(rest, ['write'])).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'profile') profileCmd(sub, parse(rest, [], ['remove']))
else if (cmd === 'assess') assessCmd(sub, parse(rest)).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'draft') draftCmd(sub, parse(rest, ['cover', 'outreach']))
else if (cmd === 'posting') postingCmd(sub, parse(rest, ['force'])).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'hold' || cmd === 'bin') holdCmd(sub, parse(rest, ['owner-directed'], ['id']))
else if (cmd === 'agency') agencyCmd(sub, parse(rest, ['on', 'off']))
else if (cmd === 'save' || cmd === 'unsave') saveCmd(cmd, parse(all))
else if (cmd === 'op') opCmd(sub, parse(rest)).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'review') reviewCmd(sub, parse(rest, ['fresh-context'], ['read-before', 'research']))
else if (cmd === 'runs') runsCmd(parse([sub, ...rest].filter((x) => x !== undefined)))
else if (cmd === 'surface') surfaceCmd(sub, parse(rest, [], ['live']))
else if (cmd === 'map') mapCmd(parse(all, ['write', 'json']))
else if (cmd === 'instructions') instructionsCmd(parse(all, ['write', 'json']))
else if (cmd === 'contact') contactCmd(sub, parse(rest, ['connected', 'note', 'email-guessed'], ['app']))
else if (cmd === 'way') wayCmd(sub, parse(rest))
else if (cmd === 'job') jobCmd(sub, parse(rest, ['all']))
else if (cmd === 'strategy') await strategyCmd(sub, parse(rest))
else if (cmd === 'research') researchCmd(sub, parse(rest))
else if (cmd === 'case') { try { caseCmd(sub, parse(rest, ['record'], ['issues', 'for', 'against', 'improvement'])) } catch (err) { console.error(err.message); process.exit(1) } }
else if (cmd === 'lead') { try { leadCmd(sub, parse(rest)) } catch (err) { console.error(err.message); process.exit(1) } }
else if (cmd === 'path') pathCmd(sub, parse(rest))
else if (cmd === 'mail') mailCmd(sub, parse(rest, ['list', 'all', 'archive'], ['add', 'remove'])).catch((err) => { console.error(err.message); process.exit(1) })
else if (cmd === 'help' || cmd === '--help' || cmd === '-h') { console.log(USAGE); process.exit(0) }
else usage(cmd ? `unknown command "${cmd}"` : '')
