---
name: site-workable-apply
description: Fill and submit an application on Workable (apply.workable.com/<account>/j/<shortcode>/apply). Use when a packed role's apply URL is on Workable. Version 2, proven 2026-11-19 (Ultimate Performance) and 2026-12-08 (Kroo Bank), submitted.
---

# Workable: apply

Workable is a careers system (kind `ats`), one form per role, no candidate account. `bot_sensitivity: low`: batch the
text fields, upload, read back, submit.

## Before the browser

1. The posting is public (`https://apply.workable.com/api/v2/accounts/<account>/jobs/<shortcode>`); the form is
   **not** (`/api/v1/.../form` answered 404 on 2026-11-19). Read the form on the page before deciding anything.
2. The short URL `apply.workable.com/j/<shortcode>/apply` redirects to `/<account>/j/<shortcode>/apply`.

## Procedure (Claude in Chrome, 2026-11-19)

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

1. Open `.../apply`. A cookie banner sits over the foot of the page: press **Decline all**.
2. `find` lists the fields; `read_page` interactive misses most of them until they are scrolled into view.
3. Upload the CV first (`file_upload` on the file input labelled "Resume"): Workable did not parse it into the
   other fields on 2026-11-19, but uploading first means any parse is typed over.
4. Text fields with `form_input`: First name, Last name, Email, **Headline** (required; bank question/headline),
   Phone (the number only; the country picker already shows United Kingdom +44), **Summary** (required; the
   CV's Profile lines, bank question/profile-summary). Address may come pre-filled with "London, United Kingdom":
   leave it. Cover letter is optional: leave it unless the pack has one.
   The form varies by employer. Kroo (2026-12-08) had no Headline or Summary and instead a "Details" block of
   required questions under `QA_<id>` names; read the page before filling and treat those like any other question.
5. Yes/No questions are styled buttons over hidden radios. Click YES by ref, then **check the hidden input**: on
   2026-11-19 the second question showed YES highlighted while its `input[type=radio]` stayed unchecked; a second
   click by coordinate set it. Read back with
   `[...document.querySelectorAll('fieldset')].map(g=>[...g.querySelectorAll('input[type=radio]')].map(r=>r.value+':'+r.checked))`.
6. Read back every input's value and `input[type=file].files[0].name`.
7. Record the fill (`hj fill record ... --site workable --skill site-workable-apply --skill-version 1`).
8. Submit (named roles only): the button "Submit application". Success: the URL gains `?success` and the page
   says "Your application has been submitted successfully" and that a copy goes to the email given.

## Questions seen

| Question | Answer | Bank |
|---|---|---|
| Are you legally authorised to work in the United Kingdom without sponsorship? | YES (about now) | question/right-to-work |
| Are you willing to commute to <city> 3 days a week? | YES unless impossible | question/commute-days |
| What is your current (or most recent) salary? (required number) | 0, the owner's word on 2026-12-08 | question/current-salary |
| What are your salary requirements for this role? | Open to discussion | question/salary-expectations |
| What is your current notice period? | Available to start immediately. | question/notice-period |
| What is your right to work in the UK please? (free text, examples offered) | I have full right to work in the UK. | none: no bank entry matched on 2026-12-08, fill by hand, no visa word, no date |
