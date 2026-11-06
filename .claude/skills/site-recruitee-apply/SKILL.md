---
name: site-recruitee-apply
description: Fill and, on the owner's instruction, submit a Recruitee application (<board>.recruitee.com or an employer's careers host serving Recruitee, path /o/<slug>/c/new) in the owner's Chrome. Use when a role's apply page is Recruitee. No account is needed.
metadata:
  platform: recruitee
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 1
  proven:
    - date: 2026-11-05
      run: Bromcom SQL Developer (careers.bromcom.com) filled and submitted by Claude
---

# Recruitee: apply

## Before the browser

- The offer JSON (`https://<board>.recruitee.com/api/offers/`) gives `careers_apply_url`, `options_cv`,
  `options_cover_letter`, `options_phone` and `open_questions`. An employer's own host (careers.bromcom.com)
  serves the same form at `/o/<slug>/c/new`.

## Procedure

Claude in Chrome, one tab, the `/c/new` URL.

1. A cookie dialog covers the form: click "Agree to necessary". Its option checkboxes (Indeed, YouTube) are
   not form fields.
2. Upload the CV (`candidate.cv`) and the cover letter (`candidate.coverLetterFile`) with `file_upload`;
   both show their file names.
3. Name, email and phone are React-controlled: triple-click and type (form_input values may not stick).
4. **Phone**: type `07700 900000`. Typing `07700 900000` set the picker to "International" and stored
   `+07700 900000`; the +44 form switches the picker to United Kingdom.
5. Read back `[name="candidate.*"]` values and the file names, then "Send" on the owner's instruction.

## Pitfalls

- Success: URL ends `/applied`, "All done! Your application has been successfully submitted!".
