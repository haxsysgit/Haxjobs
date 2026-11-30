---
name: site-pinpoint-apply
description: Fill a Pinpoint application (<board>.pinpointhq.com) up to the Submit button, in the harness browser or the owner's Chrome. Use when a role's apply page is Pinpoint and the owner has asked for the form, or for a rehearsal. No account is needed.
metadata:
  platform: pinpoint
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 2
  proven:
    - date: 2026-11-06
      app_id: 2026-11-05-makers-academy-ai-coach
      outcome: filled twice by Hax, submitted by the owner
    - date: 2026-11-07
      run: Makers AI Coach click-and-type pass (rehearsal, not submitted); CMap and GEEIQ posting checks
---

# Pinpoint: apply

Pinpoint is a careers system (kind `ats`) with one form per role and no candidate account. The watch tower
reads `https://<board>.pinpointhq.com/postings.json` (id, title, location only).

## Speed

`bot_sensitivity: low`. Batch every text field in one `fill_form` call, then set the comboboxes with one click
each, upload, tick the privacy box, and verify once. Target under two minutes from page open to Submit.

## Before the browser

1. Read the posting page. It carries a schema.org `JobPosting` block with the full description and, when
   stated, the salary band. One fetch gives the text without running the single-page app.
   `postings/<id>.json` answers 406; `postings.json` lists roles without descriptions.
2. Check the apply URL: take the href of the posting page's **"Apply Now"** link. Do not synthesise
   `/en/postings/<id>/applications/new`: it worked on makers on 2026-11-06 but returned 404 on cmap and
   geeiq for postings that had closed. A 404 here means the posting is gone, not that the pattern is wrong.
3. Look each question up with `hj answer`.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Work in the harness browser (isolated profile) or the owner's Chrome. Type like a person: click the field,
then type. Do not paste values.

1. **First Name, Last Name, Email:** text fields; click-then-type works.
2. **Phone:** optional; the field has a +44 country picker. Type the national number.
3. **Résumé / CV:** upload the pack's PDF. It shows as the file name on the button.
4. **Personal Summary:** optional free text; paste the role's summary from `send/answers.md` with claim tags
   stripped.
5. **Right to work:** a Yes/No pair of radios. Click the label text, not the input. A Yes is meant to reveal
   a permission-type field; it did not render on the Makers form.
6. **Sponsorship:** a required free-text box; bank question/sponsorship-now-or-future's wording ("I have full right to work in the UK and do not
   need sponsorship now"; no end date, owner 2026-11-23).
7. **Nationality:** an ARIA combobox with about 250 options. Click it, type "Nigeria" to filter, then click
   the option row.
8. **Residency Status:** a combobox with three options (3+ years ordinary residence / specific immigration
   status / does not meet). Choosing the first reveals a follow-up.
9. **"How long have you been permanently resident in the UK or EEA?"** a numeric field. It counts permanent
   residence only and says to exclude temporary study and work routes, so a graduate-route applicant
   answers 0. It is not the same as ordinary residence.
10. **Salary expectations:** free text; bank question/salary-expectations ("Open to discussion"), never a number first.
11. **Gender, age range, ethnicity:** ARIA comboboxes; click, then click the option row. Ethnicity: choose
    "Prefer not to say / share" where offered (person rules 9).
12. **Privacy box:** "(Required) Allow us to process your personal information". Click the label text; a
    click on the checkbox itself did not toggle it once.
13. **Submit Application** is the send control; "Save application for later" stores a draft explicitly.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-pinpoint-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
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


## Pitfalls

- The form keeps its state only in the page: a browser or app restart loses everything typed. Fill it when
  you are ready to submit, not hours earlier.
- Option rows carry no role prefix in the snapshot; a label like "Prefer not to share" is a monitoring
  choice, not a share control (hj-policy was fixed for this on 2026-11-07).
- Never press Enter in this form: it can submit it. Select options with the mouse.
- A required field left empty blocks Submit; the form marks it invalid rather than naming the field in a
  banner, so read the whole snapshot before blaming the send.
- Success shows a confirmation on the same page; there is no account to check afterwards.

## Safety

- Normal pace, one tab. Submit only when the owner has named the role (AGENTS.md; person rules 6).
