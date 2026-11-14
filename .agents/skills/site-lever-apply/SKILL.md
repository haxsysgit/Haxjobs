---
name: site-lever-apply
description: Fill and, on the owner's instruction, submit a Lever job application (jobs.lever.co/<board>/<id>/apply) in the owner's Chrome. Use when a role's apply URL is on jobs.lever.co and the owner has asked for the form. No account is needed.
metadata:
  site: jobs.lever.co
  platform: lever
  kind: ats
  process: apply
  bot_sensitivity: medium
  version: 2
  proven:
    - date: 2026-11-05
      run: Healx Software Engineer (Agentic Systems) filled and submitted by Claude; no CAPTCHA challenge appeared
---

# Lever: apply

## Speed

`bot_sensitivity: medium`. Upload the CV first, then batch every text field in one `fill_form` call, then
verify and correct what the parser overwrote. Upload and submit are done deliberately, one at a time.

## Before the browser

1. Read the form with a plain GET of `https://jobs.lever.co/<board>/<id>/apply` (the EU host
   `jobs.eu.lever.co` answered 404 for Healx even though the feed is on `api.eu.lever.co`). Labels are in
   `<div class="application-label">`; custom questions in `<div class="text">` beside `cards[<uuid>][fieldN]`
   inputs. Look each up with `hj answer`.
2. The form has an hCaptcha on submit. If a challenge appears, stop and hand it to the owner.

## Procedure

Claude in Chrome, one tab.

1. **Upload the CV first** (`file_upload` on `name="resume"`). Lever parses it and overwrites name, email,
   phone, LinkedIn, GitHub and Current company. Fill the fields after the upload.
2. **Cover letter**: a separate file input inside a `cards[...]` field ("Optionally upload a cover letter").
   `file_upload` the pack's `Sam_Okafor_Cover_Letter.docx`.
3. **Text fields** (`name`, `email`, `phone`, `urls[LinkedIn]`, `urls[GitHub]`): `form_input` works.
4. **Current company** (`org`): the parser puts "Vigilis Pharmacy" there. Clear it (bank a09).
5. **Current location** (`location`): an autocomplete. Triple-click, type "London", then click
   "London, Greater London, England, GBR" in the list; the hidden `selectedLocation` then holds JSON.
6. **Custom questions**: textareas take `form_input`; Yes/No are real radios, click the option.
7. **Pronouns**: optional checkboxes, owner's; leave blank.
8. **Consent**: `consent[store]` (required, "your data will be processed as per ... Privacy Policy") is ticked
   by the agent (bank e05); `consent[marketing]` stays unticked.
9. Read every value back with one script (`[name=...]` values, radio `checked`, `files[0].name`).
10. Decline the cookie banner (Deny).
11. Submit ("Submit application") only on the owner's instruction for that role.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-lever-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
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


## Field map (Healx, 2026-11-05)

| Field | Answer | Bank |
|---|---|---|
| Full name | as the owner writes it (Sam Ifesinachi Okafor on 2026-11-05) | |
| Email, phone | canonical email, 07700 900000 | p02, a03 |
| Current location | London, Greater London, England, GBR | a05 |
| Current company | blank | a09 |
| LinkedIn, GitHub | profile URLs (the parser picked a repository URL for GitHub: replace it) | p04 |
| Notice / earliest start | Immediately | d01 |
| Permanent or contract | Permanent | g04 |
| Right to work now | Yes | b01 |
| Sponsorship now or in future | Yes | b03 |

## Pitfalls

- A checkbox read straight after a click can still say `false`; the submit went through, so the click had
  landed. Read again after a short wait before deciding.
- Success page: `.../thanks`, "Application submitted!".
