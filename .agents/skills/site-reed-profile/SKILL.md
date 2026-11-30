---
name: site-reed-profile
description: Keep the owner's Reed candidate profile (reed.co.uk/candidate-profile) up to date so recruiters searching Reed's CV database find it. Use when the CV, the target titles or the person's status change, or when the owner asks to update Reed. The owner signs in; the agent edits.
metadata:
  site: www.reed.co.uk
  platform: reed
  kind: job_board
  process: profile
  bot_sensitivity: medium
  browser: HaxJobs extension (hax-browser), no human mode
  version: 1
  proven:
    - date: 2026-11-23
      run: Claude Code filled the whole profile in the owner's signed-in Chrome; every section read back after a reload
---

# Reed: the candidate profile

Reed matters for its candidate database: agency and in-house recruiters search it by keyword, title, place and
salary, and contact people whose CV is visible. The profile and the CV are what they see. The owner signs in (the
account is theirs, from March 2026); the agent never types a password.

## Where things are

- Profile: `https://www.reed.co.uk/candidate-profile` (not `/account/profile`, which is a 404).
- CV visibility is a checkbox in Contact preferences, `https://www.reed.co.uk/account/edit/preferences`, under "Your
  CV" ("CV visibility"). The "Profile & CV visibility" banner on the profile has an unlabelled button: it is the
  banner's close, not the switch.
- Account settings (email, password, home location): `https://www.reed.co.uk/account/edit/`. Never touch the password.

## Page behaviour that costs calls

- After a reload, the first click on an "Edit ..." or "Add ..." button often does nothing; the second opens the
  dialog. Check with one `find` for a field of the dialog before clicking again, so a third click does not close it.
- A saved dialog leaves the old values on screen. Reload, `wait_for` "Desired job title", then read back.
- Snapshots carry a long country list and year lists: save them with `filePath` and read them with grep, or use `find`.
- Skills: the "Your skills" box takes Reed's own names from the "Select ..." suggestions in one click each. Free text
  goes in by typing (`fill`) and clicking "Add skill"; the chip shows only on the next `find`. Enter does nothing.
- Job type and working options are toggle buttons with no pressed state in the tree: read the result on the
  profile after saving, never from the dialog.
- Saving a work experience whose title differs from "Desired job title" asks "Update your profile?": answer "Not now"
  to keep the target title.
- "Add another location" in Looking for opened nothing on 2026-11-23.
- Two fields the surface check flags cannot be changed (2026-11-30): the phone number is required in "Edit about you" with no setting to hide it (Contact preferences has only CV visibility), and "Right to work in the UK" offers three radios, "Yes, I have via UK/Irish citizenship, EU settlement scheme/indefinite leave to remain", "Yes, I hold a valid visa with the right to work in the UK" and "No"; only the second is true, so it stays.

## What goes where (2026-11-23)

| Field | Value | From |
|---|---|---|
| CV | the latest general engineering CV PDF from an application's `send/` folder (Clarion software engineer) | `campaign/applications/*/send/` |
| Desired job title | AI Engineer | targeting §3 |
| Salary (required, numeric) | the owner's own figure; never chosen by the agent | person rules 1 |
| Location | London | `preference/location` |
| Job type | Permanent, Full-time, Graduate | `preference/contract`, person rules 16 |
| Working options | Any | `preference/location.office_days_ok` |
| Sectors and roles | IT & Telecoms: Software Engineer, Software Developer, Business Analyst, Operations Analyst, Systems/Support Analyst, 1st Line Support/Helpdesk, 2nd Line Support | targeting §3 families |
| Employment status, notice | Employed (part-time), 1 week | `person/availability` |
| Right to work | "Yes, I hold a valid visa with the right to work in the UK" (a form choice, the true one) | `person/right-to-work` |
| Work experience | Software Engineer, Vigilis Pharmacy, Aug 2024 to Feb 2026, the CV's Vigilis bullets | `experience/vigilis` |
| Qualification | University degree, Middlesex University London, to 2026, Information Technology; grade and start year blank | `education/middlesex`, person rules 2 |
| Personal statement | `campaign/surfaces/reed/profile.md`, linted | the model |

## Procedure

1. Open the profile in one new page of the day's group. Read it with a saved snapshot.
2. CV: "Update", then "Continue" on the overwrite warning, then `upload_file` on "Choose files"; `wait_for` the file
   name.
3. Each section: open the dialog, fill, read back from the dialog, save, reload, read back from the profile.
4. Any new prose goes through `node campaign/bin/lint.mjs` first.
5. Check CV visibility in Contact preferences; tick it only if it is off.

## Stop signs

A sign-in page is the owner's. A security check: stop and tell the owner.
