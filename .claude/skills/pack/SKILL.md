---
name: pack
description: Assemble a send-ready application pack for one role (tailored CV as .docx and .pdf, answers, any cover note, and a checklist for the owner to submit by hand), lint it, and log it as staged. Use when drafts for a role are done, or when the owner says "pack it" or "get X ready to send". Never submits anything.
argument-hint: <app_id>
---

# pack

Input: $ARGUMENTS (if your harness does not fill this in, the input is the `app_id` the
owner named). Needs `posting.md`, `fit.md` and the drafts in the role folder
(`paths.applications/<app_id>` in `hax.person.json`); if drafts are missing, run draft. The
rules in `AGENTS.md` apply, including the stop rule.

**Tools.** The mechanical steps use the `hj` campaign tools, never hand-written jq,
pandoc or Chrome commands. If your harness lists them as MCP tools (`mcp__hj__timeline_add`,
`mcp__hj__pack`, `mcp__hj__answer`, `mcp__hj__lint`, `mcp__hj__model_usable`, `mcp__hj__next`, `mcp__hj__site_set`, `mcp__hj__bank_add`, `mcp__hj__log_entry`,
`mcp__hj__timeline_status`), call those; otherwise run `node hj/bin/hj.mjs <command>` from the
campaign folder. When a tool refuses, it names the problem: fix that and call it again
(the stop rule still applies).

**Paths.** This skill names folders by their manifest key, not by one person's file name. All
of them are in `hax.person.json` at the campaign root: the role folder is
`paths.applications/<app_id>`, the CV folder is `paths.cv_dir`, the CV style sheet is
`paths.cv_style`, the timeline is `paths.timeline`, and the person's standing decisions are
`paths.person_rules`. `hj pack` reads the same manifest, so its send file names and PDF title
follow the person rather than a name typed here.

0. **Start with the briefing.** Call `brief` (MCP) or run `node hj/bin/hj.mjs brief` first: it
   gives who Hax works for, the model revision, roles in flight and their deadlines, today's
   inbox, questions waiting for the owner and the last handoff. Read only the role files you
   still need after that.
1. **Base CV.** Use the CV variant fit chose: the profile's base CV (`cv` in `hj profile show <profile>`), a file in
   the CV folder (`paths.cv_dir`). If it does not exist,
   build it from the model first, then tell the owner it is new and needs their review
   before its first use. Layout:
   - Name, then "London, England", the canonical email, and the LinkedIn URL (DECISIONS §2
     and §4). No phone number, no address, no visa wording.
   - Headline from targeting §3, never "Junior" or "Graduate".
   - Two or three summary lines from `core` in `campaign/positioning/positioning.json`, worded for the profile.
   - Experience: Vigilis, then Aptech, worded as in
     `campaign/surfaces/linkedin/packs/2026-10-22-xelix.md`.
   - Projects as DECISIONS §1 allows them (Haxaml / FRAME, HaxJobs; never Pharmax).
   - Skills ordered by evidence; education.
   - A `<!-- claims: ... -->` tag on every bullet. Lint it with `lint` and `files` naming the
     file (command, from the campaign folder: `node hj/bin/hj.mjs lint
     <paths.cv_dir>/<cv file>`).
2. **Tailor.** Copy the base CV to `cv.md` in the role folder (`paths.applications/<app_id>`)
   and reorder bullets and skills toward the posting. Sections may move too, when the posting calls for it (owner,
   2026-11-26: "for some roles it might be important to put projects before skills or something"): projects before
   experience where the projects answer more of `fit.json` than the job does, skills higher where the posting reads as
   a list of tools to tick, experience first where the posting asks for years in a kind of work. Say the order and why
   in `cv_note`. Trim freely; never add a claim that is not in the base, and keep education on the CV. Lead each job and project
   with the detail that answers the most requirements in `fit.json`, one with `measured`, `in_production` or
   `used_by` where it exists; the skills line lists only skills of the details shown, in the posting's words.
3. **Pack** with `pack` and the `app_id` (command: `node hj/bin/hj.mjs pack <app_id>`). In one
   step it lints the outgoing text (cv, answers, cover, outreach, above "Questions for
   owner"), then writes `<app_id>/send/`: the copies without claim tags, the Word files,
   `cv.html` and the one-page CV PDF. If lint fails it writes nothing and shows the
   problems: fix the drafts and pack again. Its result gives the PDF's page count; aim for
   one page (trim or reorder `cv.md`). If it reports that Chrome could not print, stop:
   hand the owner `send/cv.html` and the .docx and report the blocker. Do not look for
   other PDF tools or install anything.

4. **Write `<app_id>/SEND.md`**, the owner's checklist: where to apply (URL), the
   treatment, which file to upload, what to paste into which field, the deadline
   (`first_seen_at` + 72 hours), and the line to say afterwards: `sent <app_id> via
   <treatment>`. Fill the form-field answers (right to work, start date, education,
   commute, declarations, salary) with `answer`, passing the form's options for any choice
   (its `pick` names the option), and mark each field with its autonomy level so the owner
   sees which ones are theirs (`owner_confirms`, `owner_only`). The autonomy level comes
   from the bank, not from your own caution.
5. **Log `application/staged`** with `timeline_add`: `event: "application/staged"`, `by:
   "agent"`, your `model`, and `fields`: `company`, `role`, `url`, `profile` (the role's employment profile, as on its `role/scored` line; required since Plan 013.5 A4), `cv_variant` (the base CV's id exactly, the file name without `.md`, such as `analysis`; how it was tailored goes in `cv_note`, so the
   report can compare CVs), `cv_note`, and
   `claim_states_used` (the distinct statuses of every cited path, as a list; `hj model get <path>` shows each one's status). Command:
   `node hj/bin/hj.mjs timeline add application/staged --app <app_id> --by agent --model <model>
   --fields-file <file>` with those fields as JSON in the file.
6. **After "sent <app_id>"**, run `hj bank seen <app_id>` (MCP `bank_seen`). It writes each field of the
   role's fill record into the bank as an occurrence: the question as the form worded it, the kind of field,
   the options offered, the answer, typed or picked, and who decided (owner, 2026-11-05), and adds the app_id
   to `seen_in`. Add an entry for every question it lists as unknown, then run it again. With no fill record,
   pass the fields (`--fields-file`, the same shape as a fill record's fields).

7. **The hiring manager, the same day** (Plan 013, owner 2026-11-22: outreach follows the jobs). Find the person
   who will manage the role: the LinkedIn posting's "Meet the hiring team", otherwise the company's people search
   by the role's team (skill `site-linkedin-people`, in the owner's everyday Chrome only). Record them with
   `hj contact add --found-via company_people --app <app_id> ...` and the reason, then a connection request without
   a note, or a message if already 1st degree (skill `site-linkedin-message`). Write the reason in the role's
   `SEND.md` when none can be found.

Reply with the path to `SEND.md` and the deadline, then stop. Filling the form is a
separate step, done only when the owner asks; submitting is always the owner's.
