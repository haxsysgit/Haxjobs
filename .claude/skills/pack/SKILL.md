---
name: pack
description: Assemble a send-ready application pack for one role (tailored CV as .docx and .pdf, answers, any cover note, and a checklist for the owner to submit by hand), lint it, and log it as staged. Use when drafts for a role are done, or when the owner says "pack it" or "get X ready to send". Never submits anything.
argument-hint: <app_id>
---

# pack

Input: $ARGUMENTS (the `app_id`). Needs `posting.md`, `fit.md` and the drafts in the role folder; if drafts are missing,
run draft. The rules in `AGENTS.md` apply, including the stop rule. Use the `hj` tools (MCP or
`node hj/bin/hj.mjs <command>`); paths come from `hax.person.json`.

0. **Briefing first.** `brief` gives the person, the model revision and the roles in flight; read only what you still need.
1. **Base CV.** Use the CV variant fit chose: the profile's base CV (`profile show <profile>`), a file in the CV folder.
   If it does not exist, build it from the model, then tell the owner it is new and needs review before first use.
   Layout: name, "London, England", the canonical email and LinkedIn URL (no phone, address or visa wording); headline
   from targeting §3, never "Junior" or "Graduate"; two or three summary lines from `core` in
   `campaign/positioning/positioning.json`, worded for the profile; experience Vigilis then Aptech, worded as in
   `campaign/surfaces/linkedin/packs/2026-10-22-xelix.md`; projects as DECISIONS §1 allows (Haxaml / FRAME, HaxJobs;
   never Pharmax); skills ordered by evidence; education. A `<!-- claims: ... -->` tag on every bullet. Lint the file:
   `lint <cv file>`.
2. **Tailor.** Copy it to `cv.md` in the role folder and reorder bullets, skills and, when the posting calls for it,
   sections (projects before experience where they answer more of `fit.json`; skills higher for a list of tools;
   experience first for years in a kind of work). Say the order and why in `cv_note`. Trim freely; never add a claim not
   in the base; keep education. Lead each job and project with the detail that answers the most requirements, preferring
   one with `measured`, `in_production` or `used_by`; list only skills of the details shown, in the posting's words.
3. **Pack** with `pack <app_id>`. In one step it lints the outgoing text and writes `<app_id>/send/`: copies without claim
   tags, the Word files, `cv.html` and the one-page PDF. If lint fails it writes nothing and shows why: fix and repack.
   Aim for one page (trim or reorder `cv.md`). If Chrome cannot print, stop: hand over `send/cv.html` and the .docx and
   report the blocker; do not look for other PDF tools or install anything.
4. **Write `<app_id>/SEND.md`**, the owner's checklist: where to apply (URL), the treatment, which file to upload, what
   to paste into which field, the deadline (`first_seen_at` + 72 hours), and the line to say afterwards:
   `sent <app_id> via <treatment>`. Fill the form-field answers with `answer` (pass the options for a choice; its `pick`
   names one) and mark each field's autonomy (`owner_confirms`, `owner_only`) from the bank, not your own caution.
5. **Log `application/staged`** with `timeline_add`: `by: agent`, your `model`, and fields `company`, `role`, `url`,
   `profile` (as on `role/scored`), `cv_variant` (the base CV's file name without `.md`), `cv_note`, and
   `claim_states_used` (the distinct statuses of every cited path). Command:
   `node hj/bin/hj.mjs timeline add application/staged --app <app_id> --by agent --model <model> --fields-file <file>`.
6. **After "sent <app_id>"** run `bank seen <app_id>`. It writes each field of the role's fill record into the bank (the
   question as worded, kind, options, answer, typed or picked, who decided) and adds the app_id to `seen_in`. Add an entry
   for every question it names as unknown, then run it again. With no fill record, pass the fields with `--fields-file`.
7. **The hiring manager, the same day.** Find the person who will manage the role: the LinkedIn posting's "Meet the
   hiring team", otherwise the company's people search by the role's team (skill `site-linkedin-people`, in the owner's
   everyday Chrome only). Record them with `hj contact add --found-via company_people --app <app_id> ...` and the reason,
   then a connection request without a note, or a message if already 1st degree (skill `site-linkedin-message`). Write
   the reason in `SEND.md` when none can be found.

Reply with the path to `SEND.md` and the deadline, then stop. Filling the form is a separate step, done only when the
owner asks; submitting is always the owner's.
