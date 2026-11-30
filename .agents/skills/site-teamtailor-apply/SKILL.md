---
name: site-teamtailor-apply
description: Fill and, on the owner's instruction, submit a Teamtailor job application (<board>.teamtailor.com/jobs/<id>-<slug>/applications/new, or a custom careers host served by Teamtailor) in the owner's Chrome through the HaxJobs extension. Use when a role's apply page is on Teamtailor and the owner has asked for the form. No password; the application makes a Teamtailor Connect profile.
metadata:
  site: <board>.teamtailor.com
  platform: teamtailor
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 1
  proven:
    - date: 2026-11-22
      app_id: 2026-11-22-elexon-hr-systems-data-ai-analyst
      outcome: filled and submitted by Claude Code through the extension on the owner's naming; 5 text fields in one fill_form call, CV uploaded, about 70 seconds from page open to Submit; the Connect dashboard listed the role and an acknowledgement email came within the hour
---

# Teamtailor: apply

Teamtailor is a careers system (kind `ats`) with one form per role. There is no password: submitting makes a
Teamtailor Connect profile for the email given, signed in by a link sent to that email. Roles are watched from
the board's RSS (`site-ats-watch`).

## Speed

`bot_sensitivity: low`. One `fill_form` call for every text field, then the upload, then one read-back snapshot,
then Submit. Target under two minutes from page open to Submit (Elexon, 2026-11-22: about 70 seconds).

## Before the browser

1. Read the advert on the employer's Teamtailor page (`https://<board>.teamtailor.com/jobs/<id>-<slug>`); the list
   of open roles is `https://<board>.teamtailor.com/jobs`, plain HTML a `curl` can read.
2. The form's fields are not in a public API. Open the form and read it before drafting anything: most forms are
   the standard five fields, but an employer can add its own questions under them.
3. If the form has a cover-letter box, write the cover note with the `draft` skill (person rules 3) and pack it,
   so `send/cover.md` exists before the browser step. Lint must pass.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

1. Open `https://<board>.teamtailor.com/jobs/<id>-<slug>/applications/new` in the day's HaxJobs tab group.
2. Cookie banner: `Decline all non-necessary cookies`.
3. Take an interactive snapshot. Ignore `Apply with LinkedIn`. The standard fields:
   - `First name Required`, `Last name Required`, `Email Required`: `person/identity`, `person/contact.email`.
   - `Phone number with country code`: the country button is already United Kingdom (+44). Type
     `person/contact.phone` without the leading 0 or +44; the page stores it with +44 in front.
   - `Drop your file or upload, Upload CV`: `upload_file` straight onto this button works (no hidden input to find).
     The file must sit in the role's `send/` folder.
   - `Drop your file or upload, Additional files`: leave empty.
   - `Cover letter`: a textbox. Paste `send/cover.md` as plain paragraphs (claim tags already stripped).
4. Fill the text fields in one `fill_form` call, then upload the CV, then take a fresh snapshot: the uids change
   after an upload. Read back every value: the CV shows as a link with the file name and a `Clear file selection`
   button.
5. Employer questions, when present, sit under the standard fields. Look each up with `hj answer` (pass the options
   for a choice), and list any the bank does not know before filling.
6. Submit only for a role the owner has named: `button "Submit application"`. The Elexon form showed no consent box
   before Submit; if one appears, a required privacy-processing box is the agent's (person rules 6) and an optional
   marketing box stays unticked.

## After Submit: Connect

Submit lands on Teamtailor Connect (`/connect/dashboard`): "Welcome to Connect", with the role under "Your
applications". That page is the proof the application went in. Connect then offers a profile:

- `/connect/questions/info` (basic details, prefilled; `Next`), `/connect/questions/locations` (pick the cities
  from `preference/location`; `Next`), `/connect/questions/pitch` (140 characters; `All done`).
- These are optional and only for the employer's talent pool. Fill them when the owner asks (they did for Elexon).
  The pitch follows the outreach rule in person rules Voice: no single language, no single city.
- Record the profile in `campaign/sites/accounts.json` (site, host, platform teamtailor, email, method "made by the
  application (Teamtailor Connect, sign-in link by email)", date). It holds no secret.

## Record

1. `hj fill record <app_id> --url <form url> --title "<page title>" --site teamtailor --skill site-teamtailor-apply
   --skill-version 1 --fields-file <list>` before pressing Submit (it refuses a role already submitted).
2. `hj timeline add application/submitted` (source teamtailor, treatment T1).
3. `hj bank seen <app_id>`. A pasted cover letter is `question/cover-letter`, not `question/cv-upload`.

## Pitfalls

- The upload changes every uid on the page. Snapshot again before clicking anything after it.
- Connect's question pages answer to the page's own `Next` button; reading the page with `evaluate_script`
  straight after a click can show the page before it moved. Wait for the URL to change, or snapshot.
- A custom careers host may not serve `/jobs.rss`; the `<board>.teamtailor.com` host does (registry watch note).
