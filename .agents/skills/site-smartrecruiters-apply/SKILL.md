---
name: site-smartrecruiters-apply
description: Fill an application on SmartRecruiters (jobs.smartrecruiters.com/<company>/<id>, "I'm interested" opens the oneclick-ui form). Use when a packed role is on SmartRecruiters. Version 2, proven 2026-11-19 (Version 1 Business Analyst, submitted): text fields and lists work in Claude in Chrome, the CV upload needs the owner or the HaxJobs browser.
---

# SmartRecruiters: apply

A careers system (kind `ats`), no candidate account for "Easy apply". `bot_sensitivity: low`.

## Before the browser

The posting is public (`https://api.smartrecruiters.com/v1/companies/<company>/postings/<id>`). The form's
screening questions are not in that API; they may come on the page after **Next**.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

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
7. Press **Next**. Page two, "Preliminary questions" (`.../screening`), holds the employer's screening and diversity
   questions, all required on Version 1: current base salary (number; owner said 0), expected salary range (a list)
   and a figure in it (number) — with no band posted these are the owner's (question/salary-expectations); notice
   (a list: Immediate); living in the UK (radio); postcode (form-only, question/postcode); eligibility ("I hold a
   valid Visa to work in the United Kingdom", which opens "Please specify the visa you currently hold": Graduate
   Visa, question/visa-held); gender, orientation, caring, disability, ethnicity, religion ("Prefer not to say";
   for religion type "Prefer" to filter); the privacy-notice box (tick, person rules 6).
8. The lists are searchable inputs in shadow DOM. Script clicks do not open them and their options are not in the
   accessibility tree: centre the input with `scrollIntoView({block:'center'})`, real-click it, wait a second, read
   the options from a screenshot, click the option. Read every value back with the shadow-walking script.
9. Record the fill, then **Submit** (bottom right). Success: URL ends `/success`, "Application submitted!", and a
   confirmation email.
