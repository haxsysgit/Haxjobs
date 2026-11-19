---
name: site-smartrecruiters-apply
description: Fill an application on SmartRecruiters (jobs.smartrecruiters.com/<company>/<id>, "I'm interested" opens the oneclick-ui form). Use when a packed role is on SmartRecruiters. Version 1, 2026-11-19 (Version 1 Business Analyst): text fields work, the CV upload needs the owner or the HaxJobs browser.
---

# SmartRecruiters: apply

A careers system (kind `ats`), no candidate account for "Easy apply". `bot_sensitivity: low`.

## Before the browser

The posting is public (`https://api.smartrecruiters.com/v1/companies/<company>/postings/<id>`). The form's
screening questions are not in that API; they may come on the page after **Next**.

## Procedure

1. Open the posting, press **Reject All** on the cookie banner, then the link "I'm interested". The form opens at
   `jobs.smartrecruiters.com/oneclick-ui/company/<Company>/publication/<uuid>`.
2. **Never use the "Easy Apply" drop zone at the top or "Apply With Indeed"**: the first parses the CV into the
   profile, the second signs in to Indeed.
3. The form is built from web components with **shadow roots**. In Claude in Chrome, `find`, `read_page` and
   `form_input` do not see the inputs, and `file_upload` cannot reach the Resume input (2026-11-19). What works:
   list inputs and their centres with a script that walks `shadowRoot`s, convert CSS pixels to the screenshot frame
   (multiply by screenshot width / `innerWidth`; 0.766 on the owner's screen), then click each field and type.
4. Fields: First name, Last name, Email, Confirm your email, City (type "London", then click
   "London, England, United Kingdom" in the list), Phone (number only; the picker shows +44), LinkedIn. Experience
   and Education "Add" are optional: leave them, the CV carries them. "Message to the Hiring Team" is optional.
5. **Resume**: upload through the HaxJobs browser (`upload_file` reaches shadow inputs) or ask the owner to drop
   `send/Sam_Okafor_CV.pdf` on the Resume box. Do not build a file in page script.
6. Read back with the shadow-walking script (values by input name, `files[0].name` for the Resume input
   `spl-dropzone-file-input-1`; `-2` is the Easy Apply parser).
7. Press **Next**; read the next page before filling it (screening questions, privacy box). Not yet seen.
8. Record the fill and add what the next page shows to this skill.
