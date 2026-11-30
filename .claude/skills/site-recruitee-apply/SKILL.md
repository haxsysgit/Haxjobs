---
name: site-recruitee-apply
description: Fill and, on the owner's instruction, submit a Recruitee application (<board>.recruitee.com or an employer's careers host serving Recruitee, path /o/<slug>/c/new) in the owner's Chrome. Use when a role's apply page is Recruitee. No account is needed.
metadata:
  platform: recruitee
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 3
  proven:
    - date: 2026-11-07
      run: BCN Group AI Adoption Consultant (bcngroup.recruitee.com) filled to the Send button by Hax in the harness browser; not submitted (rehearsal)
    - date: 2026-11-05
      run: Bromcom SQL Developer (careers.bromcom.com) filled and submitted by Claude
---

# Recruitee: apply

## Speed

`bot_sensitivity: low`. Batch the text fields in one `fill_form` call. Radios still need a real click on the
option label, and the salary box is the owner's, so those are the only slow steps.

## Before the browser

- The offer JSON (`https://<board>.recruitee.com/api/offers/`) gives `careers_apply_url`, `options_cv`,
  `options_cover_letter`, `options_phone` and `open_questions`. An employer's own host (careers.bromcom.com)
  serves the same form at `/o/<slug>/c/new`.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Claude in Chrome, one tab, the `/c/new` URL.

1. A cookie dialog covers the form: click "Agree to necessary". Its option checkboxes (Indeed, YouTube) are
   not form fields.
2. Upload the CV (`candidate.cv`) and the cover letter (`candidate.coverLetterFile`) with `file_upload`;
   both show their file names.
3. Name, email and phone are React-controlled: triple-click and type (form_input values may not stick).
4. **Phone**: type person/contact.phone as country_code and number with no spaces. Typing the number with a leading 0 set the picker to "International" and stored
   it as +0...; the country-code form switches the picker to United Kingdom.
5. Read back `[name="candidate.*"]` values and the file names, then "Send" on the owner's instruction.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-recruitee-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
`--field` per field filled. That record is what `hj refill` brings back after a restart, so a
restart costs one step instead of retyping the form; a value missing from it stays blank and is
named rather than guessed. Never record a field you did not fill.
Say how each field was answered (owner, 2026-11-05: the bank must show whether an answer was typed or picked
from the form's options): pass the fields as objects (MCP `fill_record` `fields`, or `--fields-file` with a JSON
list) with `kind` (text, choice, yes_no, checkbox, number, file ...), every `options` the form offered for a
choice, `bank` (the entry `answer` named) and `by` (agent, or owner when the owner gave the answer); `given_as`
(typed, picked, ticked, uploaded, left_blank) is worked out when left out. After the fill, or after "sent",
run `hj bank seen <app_id>` (MCP `bank_seen`) to write them into the bank and add any question it names as
unknown.


## What the 2026-11-07 rehearsal added

- The posting page has two tabs, "Job details" and "Apply"; clicking Apply moves to `/o/<slug>/c/new`. The
  BCN host showed no cookie dialog (the Bromcom-branded host did), so look for one rather than assuming.
- Type like a person: click the field, then type. Name, email and phone all took click-then-type on this
  form; no paste-style value setting is needed.
- The phone textbox is **pre-filled `+44`**. Click it and type the national number; the field then reads
  the country code then the number. Do not type the leading zero.
- Radios: clicking the radio input itself fails ("element did not become interactive"). Click the option's
  **label text** ("Yes"/"No") instead; the radio then shows checked.
- Salary is a required numeric spinbox with GBP. The BCN posting says "Competitive, dependent on
  experience", so there is no band to read; bank question/salary-expectations leaves a required numeric field to the owner.
- "Write it here instead" opens a cover-letter textarea in place of the upload.
- Nothing is stored until "Send": abandoning the tab leaves no draft with the employer.

## Pitfalls

- Success: URL ends `/applied`, "All done! Your application has been successfully submitted!".
