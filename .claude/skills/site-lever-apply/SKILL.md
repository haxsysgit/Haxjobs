---
name: site-lever-apply
description: Fill and, on the owner's instruction, submit a Lever job application (jobs.lever.co/<board>/<id>/apply) in the owner's Chrome. Use when a role's apply URL is on jobs.lever.co and the owner has asked for the form. No account is needed.
metadata:
  site: jobs.lever.co
  platform: lever
  kind: ats
  process: apply
  bot_sensitivity: medium
  version: 3
  proven:
    - date: 2026-11-14
      run: Spotify Fullstack Engineer Backstage filled and submitted by Claude Code through the HaxJobs extension on the owner's naming; /thanks page and the acknowledgement email at once; about two minutes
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
2. The form has an hCaptcha on submit (AGENTS.md, Sending). If a challenge appears, stop and hand it to the owner.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Claude in Chrome, one tab, or the HaxJobs extension (`mcp__hax-browser__*`; `mcp__browser__*` in Hax with `HJ_BROWSER=owner`). With the extension: `upload_file` on the `button "Resume/CV ✱ ATTACH RESUME/CV"`, `fill_form` for the text boxes, the office `select` and the "No" box at once, and save snapshots to a file and search them (the demographic country list alone is about 250 options).

1. **Upload the CV first** (`file_upload` on `name="resume"`). Lever parses it and overwrites name, email,
   phone, LinkedIn, GitHub and Current company. Fill the fields after the upload.
2. **Cover letter**: a separate file input inside a `cards[...]` field ("Optionally upload a cover letter").
   `file_upload` the pack's `Sam_Okafor_Cover_Letter.docx`.
3. **Text fields** (`name`, `email`, `phone`, `urls[LinkedIn]`, `urls[GitHub]`): `form_input` works.
4. **Current company** (`org`): the parser puts "Vigilis Pharmacy" there. Clear it (bank question/current-company).
5. **Current location** (`location`): an autocomplete. Triple-click, type "London", then click
   "London, Greater London, England, GBR" in the list; the hidden `selectedLocation` then holds JSON.
6. **Custom questions**: textareas take `form_input`; Yes/No are real radios, click the option.
7. **Pronouns**: optional checkboxes, owner's; leave blank.
8. **Consent**: `consent[store]` (required, "your data will be processed as per ... Privacy Policy") is ticked
   by the agent (bank question/privacy-processing); `consent[marketing]` stays unticked.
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
| Full name | person/identity.legal_name (as the owner typed it on 2026-11-05) | question/full-name |
| Email, phone | canonical email; country_code and number together | person/contact.email, question/phone |
| Current location | London, Greater London, England, GBR | question/current-location, question/country-of-residence, question/office-locations |
| Current company | blank | question/current-company |
| LinkedIn, GitHub | profile URLs (the parser picked a repository URL for GitHub: replace it) | person/contact.links |
| Notice / earliest start | Immediately | question/start-date, question/notice-period |
| Permanent or contract | Permanent | question/permanent-or-contract |
| Right to work now | Yes | question/right-to-work |
| Sponsorship now or in future | Yes | question/sponsorship-now-or-future |

## Pitfalls

- **Current location with the extension (2026-11-14).** The parser already puts "London" in the box, so typing adds to it ("LondonLondon"): `fill` it with "London" instead. The suggestions are fetched on key-up and `type_text` sends no key events, so the list stays empty: `press_key` Backspace, then `press_key` n, `wait_for` "Greater London", and click the `StaticText "London, Greater London, England, GBR"`. A box left without a picked suggestion is emptied when it loses focus; read back `#location-input` and `#selected-location` before Submit.
- **Current company** can be required (Spotify): the owner's answer is "None" (bank question/current-company).
- **Demographic survey** (Spotify): pick the country in "What is your location?" (United Kingdom), then the UK survey's gender and ethnicity radios "Prefer not to disclose" (person rules 9); "consent to contact me about future job opportunities" stays unticked (question/future-contact-consent).
- After Submit, check `list_pages` for `/thanks`: an `evaluate_script` straight after can fail while the page changes.

- A checkbox read straight after a click can still say `false`; the submit went through, so the click had
  landed. Read again after a short wait before deciding.
- Success page: `.../thanks`, "Application submitted!".
