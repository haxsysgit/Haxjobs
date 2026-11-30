---
name: site-greenhouse-apply
description: Fill and, on the owner's instruction, submit a Greenhouse job application (job-boards.greenhouse.io/<board>/jobs/<id> or the .eu host) in the owner's Chrome through the HaxJobs extension. Use when a role's apply page is on Greenhouse and the owner has asked for the form, or for a rehearsal. No account is needed.
metadata:
  site: job-boards.greenhouse.io
  platform: greenhouse
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 2
  proven:
    - date: 2026-11-14
      run: PolyAI Forward Deployed Engineer (SKIP, rehearsal, Plan 009 slice 8) filled by Claude Code through the extension and stopped before Submit; 13 fields right on read-back at the first try, CV uploaded, 1m 16s, 23 browser calls, no failures (the owner then pressed Submit by hand)
    - date: 2026-11-14
      run: PhysicsX AI Engineer Evals filled and submitted by Claude Code through the extension on the owner's naming; 19 fields, confirmation page "Thank you for applying to PhysicsX!"; 4m 17s including one rewrite (255-character limit)
---

# Greenhouse: apply

## Speed

`bot_sensitivity: low`. Batch every text field in one `fill_form` call, upload the CV, then the dropdowns one
by one, then read back. Target: under two minutes on a form seen before.

## Before the browser

1. Read the form from the public API, not the page: `https://boards-api.greenhouse.io/v1/boards/<board>/jobs/<id>?questions=true`
   (the main host answers for EU boards too; `boards-api.eu.greenhouse.io` did not answer on 2026-11-14). Each
   question has its label, `required`, and field types; a choice has `values` with the exact options. Save them in
   `posting.md` and look each up with `hj answer` (pass the options).
2. Knock-outs are in the questions, not the posting: PolyAI's "right to work ... without needing visa sponsorship,
   now or in the future? ... unable to offer sponsorship" is a SKIP (answer bank question/sponsorship-now-or-future, inverted wording: the honest
   pick is No).
3. **Length limits.** A question the API calls `input_text` is a one-line box with `maxlength` 255 on the page
   (PhysicsX, 2026-11-14: four answers of 400 to 700 characters were cut off silently). The API does not say
   so. Draft every `input_text` answer to 255 characters or fewer; only `textarea` takes long text. After
   filling, read back each answer's `value.length` against `maxLength`.
4. The page has an invisible reCAPTCHA on submit (AGENTS.md, Sending). A visible challenge means stop and hand it to the owner.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Extension tools (`mcp__hax-browser__*`; `mcp__browser__*` in Hax with `HJ_BROWSER=owner`). The form is one page,
under the posting, so there is no separate review page: the filled form with "Submit application" showing is the
review state.

1. `new_page` on the job URL (the form is on the same page; no Apply click needed).
2. **Read only the form.** The page puts the whole posting above the form, so a full snapshot is about 250
   nodes. Use `take_snapshot` with `interactive: true` (fields, buttons and options only), or `find` for one field
   ("attach", "location"); both give uids the other tools accept (Plan 012.6, replacing the save-and-grep of
   2026-11-14). Each new snapshot renumbers the uids (`1_`, `2_`, ...): always use the latest.
3. **Text fields in one call** (`fill_form`): First Name, Last Name (given name only where first and last are
   separate, bank person/identity.middle_name note), Email, Phone (the number without +44), LinkedIn, the typed questions, salary
   ("Open to discussion", question/salary-expectations), notice ("Immediately", question/start-date, question/notice-period).
4. **CV**: `upload_file` on the `button "Attach"` with `value="No file chosen"` inside `group "Resume/CV*"` (the
   first of the two Attach buttons; the second group is the cover letter). Files must be in the applications folder.
5. **Dropdowns** are react-select comboboxes. The reliable way, whether or not Chrome is the window in front:
   `click` the combobox, `type_text` the start of the option ("London", "Prefer not", "Job Board"), check the
   highlighted option with `evaluate_script` (`[class*="option--is-focused"]`), then `press_key` **Tab**, which
   picks it and leaves the box. Clicking the option from a snapshot also works, but on PhysicsX three of those
   clicks failed with "no box on the page": the menu had closed, most likely because Chrome was not the focused
   window. Never press Enter to choose: it is the one key that could submit the form.
   - Phone **Country**: click, `type_text` "United Kingdom", click `option "United Kingdom +44"`.
   - **Location (City)** is type-to-search: click, `type_text` "London", `wait_for` "London, England", then click
     `option "London, England, United Kingdom"` (the list also offers East London, South Africa and London, Ontario).
   - Yes/No questions: click, then the option.
6. **Read back** with one `evaluate_script`: input and textarea values by id, the `[class*="single-value"]`
   texts for the dropdowns (the combobox itself shows no value in a snapshot after a pick), and the file name.
   Phone comes back reformatted with a leading 0 and the country code in the country picker: that is right.
7. **Record**: `hj fill record <app_id> --site greenhouse --skill site-greenhouse-apply --skill-version 1
   --fields-file <list>` with kind, options and given_as per field, then `hj bank seen <app_id>`; add an entry
   or a variant for each question it names as unknown.
8. **Submit** only for a role the owner has named: click `button "Submit application"`, then check the page
   with `list_pages` or `evaluate_script` (`location.href` ends `/confirmation`, text "Thank you for applying to
   ..."). Do not trust a `wait_for` on words like "required": they are on the form too. Then log
   `application/submitted` and look for the acknowledgement email. A rehearsal stops before this step.
9. **Equality monitoring** (optional, on some boards): gender and ethnicity get "Prefer not to answer" (person
   rules 9); disability and other monitoring questions are left blank for the owner.

## Seen 2026-11-19 (Wireless Logic, submitted)

- `Location (City)` was required on the page but is not in the API's questions: expect it on every board.
- A multi-select of three sponsorship answers renders as checkboxes; tick only the one the bank names and read all
  three back.
- An SMS-consent Yes/No can be required: answer No (question/recruiting-sms-consent).
- After Submit the tab navigates, so a script run straight after it fails with "target navigated"; run a fresh one.
  Success: URL ends `/confirmation`.

## Element hooks (2026-11-14)

| Field | Hook |
|---|---|
| First, last name, email | `textbox "First Name"` and so on; ids `first_name`, `last_name`, `email` |
| Phone | `combobox "Country"` plus `textbox "Phone"` in `group "Phone"`; id `phone` |
| Location | `combobox "Location (City)"`, id `candidate-location` |
| Custom questions | ids `question_<number>`; the label is the textbox or combobox name |
| CV | `group "Resume/CV*"` › `button "Attach" value="No file chosen"`; after upload the group shows the file name and "Remove file" |
| Submit | `button "Submit application"` |

## Seen 2026-11-29 (United Media, submitted)

- An `upload_file` made through a uid from the first snapshot, taken before the form had finished drawing, reported
  success and attached nothing; a fill on that snapshot failed with "no box on the page". Take the snapshot again once
  the form is drawn, then upload.
- After a good upload the Resume file input is removed and the group shows the file name: check the "Resume/CV"
  group's text, not `input[type=file]` (only the cover letter input is left).
- Visa questions for the EU and the US sit beside the UK one: question/visa-other-country (Yes), not
  question/sponsorship-now.
