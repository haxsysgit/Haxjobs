---
name: site-ashby-apply
description: Fill an Ashby job application (jobs.ashbyhq.com/<board>/<job id>/application) in the owner's Chrome up to the Submit button. Use when a role's apply URL is on jobs.ashbyhq.com and the owner has asked for the form to be filled. No account is needed.
metadata:
  site: jobs.ashbyhq.com
  platform: ashby
  kind: ats
  process: apply
  bot_sensitivity: low
  version: 5
  proven:
    - date: 2026-11-22
      app_id: 2026-11-22-stratos-product-engineer
      outcome: filled and submitted by Claude Code through the extension on the owner's naming; 7 fields read back right first time (name, email, CV, "Do you require Visa sponsorship?" No from question/sponsorship-now, office 3 days Yes, salary "Open to discussion", how did you hear Other); success page; acknowledgement email the same hour
    - date: 2026-11-14
      app_id: 2026-11-02-juro-ai-engineer
      outcome: rehearsal by Claude Code through the HaxJobs extension in a background tab (hidden page); 12 fields read back right, radios and yes or no buttons included; the extension reloaded itself mid-fill and every value survived; not submitted
    - date: 2026-11-14
      app_id: 2026-11-14-faculty-ml-engineer
      outcome: Hax (DSH, HaxJobs profile) filled the form from the fill record and SEND.md, uploaded the CV through the extension, and pressed Submit on the owner's naming; page showed "Success".
    - date: 2026-11-07
      app_id: 2026-11-07-humaans-forward-deployed-engineer
      outcome: filled and submitted by Claude on the owner's instruction; acknowledgement email within a minute
    - date: 2026-11-01
      app_id: 2026-10-26-elevenlabs-internal-ai-transformation
      outcome: filled by Claude, submitted by the owner
    - date: 2026-11-05
      run: Checkout.com Commercial AI Solutions Specialist filled and submitted by Claude on the owner's instruction
    - date: 2026-11-02
      app_id: 2026-11-02-lendable-ai-engineer
      outcome: submitted by the owner
    - date: 2026-11-02
      app_id: 2026-11-02-elevenlabs-fullstack-studio
      outcome: Submit pressed with the owner's permission; refused by a per-candidate cap
    - date: 2026-11-04
      app_id: 2026-11-04-lendable-junior-analyst
      outcome: filled to the CV upload; the owner finishes
---

# Ashby: apply

Ashby is a careers system (kind `ats`) with one form per role and no candidate account. The posting and
the full form can be read before the browser: fit reads the questions through Ashby's public GraphQL
(`ApiJobPosting`, as `campaign/bin/watch.mjs` does for knock-outs).

## When to use

- The apply URL is `https://jobs.ashbyhq.com/<board>/<job id>`; the form is the `/application` tab.
- The role has a pack and the owner asked for the form.

## Speed

`bot_sensitivity: low`. Fill as fast as the tools allow: one `fill_form` call for every text field, then the
upload, then one read-back snapshot. Target under two minutes from page open to Submit. (2026-11-07: three
fields plus a long answer filled in one call, 0.5 s, and the whole form in about five seconds.)

## Before the browser

1. Read the form's questions (fit did; else the GraphQL query) and look each up with `hj answer`,
   passing the options for a choice. Knock-outs (long-term right to work, clearance, enrolment) mean
   stop: fit should already have scored SKIP.
2. Check the employer's application cap: ElevenLabs refused a fourth application in a short period
   ("we are limiting applications to give everyone a chance"). Spend scarce applications on the best role.
   Faculty states its cap on the form itself: 3 applications across all open positions in any 90 days.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

Claude in Chrome, new tab, `.../application`.

1. **Name, Email:** text fields; `form_input` works on them. Email is the canonical one (person/contact.email).
2. **Location:** a combobox. Click it, type "United Kingdom" (or London if the list is cities), then
   click the matching option. Typing alone does not set it.
3. **Resume:** `file_upload` on the resume file input with `send/Sam_Okafor_CV.pdf` works in
   Claude in Chrome. Confirm the file name shows as attached. Hax through the HaxJobs extension uploads it
   too (`upload_file` on the "CV*" input; 2026-11-14), which shows the file name and a Replace button.
   Take the input under the "CV" label, not the "Choose File" button of "Autofill from resume" above it.
4. **Never press "Autofill from resume":** it overwrites typed fields with parsed guesses.
5. **LinkedIn, GitHub, website:** text fields (person/contact.links).
6. **Written questions:** paste from the role's `send/answers.md` (tags stripped), one per field.
7. **Choices** (yes/no buttons, radios, selects): click the option the bank names. Right-to-work
   multi-choice: bank question/sponsorship-now-or-future's choice rule (Lendable's five-way question took "temporary right to work ...
   sponsorship in the future").
8. **Questions only the owner can answer** ("How did you hear about us?" when unknown, "Have you used
   our product?", a personal financial relationship): leave them and list them.
9. **Consent boxes:** the owner's.
10. Read every value back with one read-only script before handing over.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site <site>
--skill site-ashby-apply --skill-version <v> --field "<label>=<value>" ...` (or MCP `fill_record`), one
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


## Field map

| Ashby field | Answer | Bank | Whose |
|---|---|---|---|
| Name, Email | Sam Okafor, canonical email | person/identity.full_name, person/contact.email | agent_fills |
| Location | United Kingdom (or London) | person/contact.city | agent_fills |
| Resume | the pack's PDF | | agent_fills (file_upload) |
| LinkedIn, GitHub | profile URLs | person/contact.links | agent_fills |
| Right to work (multi-choice) | per choice rule | question/sponsorship-now-or-future | agent_fills |
| Salary | Open to discussion | question/salary-expectations | agent_fills |
| Notice period | Immediately | question/start-date, question/notice-period | agent_fills |
| Office days | Yes | question/office-attendance | agent_fills |
| How did you hear | the honest channel, or the careers page | question/how-did-you-hear | agent_fills if known |
| Phone (required) | country_code and number together | question/phone (person/contact.phone) | agent_fills |
| Right to work text box | I have full right to work in the UK. (No end date: owner, 2026-11-23.) | question/right-to-work, question/sponsorship-now-or-future | agent_fills |
| Reasonable adjustments | blank | question/reasonable-adjustments | owner_only |
| Required privacy box | tick | question/privacy-processing | agent_fills (owner, 2026-11-05) |
| Optional consent, marketing, survey | blank | | owner_only |
| "Contact you about job opportunities for up to 1 year" | unticked | | owner_only (Faculty, owner 2026-11-14: leave it) |

## Pitfalls

- Radios (pronouns, "How did you hear") and the yes or no pairs are clicked, not filled. Read them back with a script: a
  checked radio shows in the snapshot as `checked`, a chosen yes or no button carries an `_active` class. Through the
  extension in a tab Chrome counts as hidden (opened in the background, or the window covered), a click is sent to the
  element as page events and lands; before 2026-11-14 such clicks returned and did nothing.
- A required number for salary with no band posted is the owner's (person rules 1, bank question/salary-expectations): leave it blank and name it.

- The combobox (location) needs a click on the option.
- The Submit button is "Submit Application"; a refused submit shows a red banner and keeps the form.
- Ashby sends an acknowledgement email within minutes of a real submission (Lendable, 2026-11-02).
- Yes/No questions are a pair of buttons over a hidden checkbox: click the "Yes" button (`find` names them
  "Yes"/"No" per question); `form_input` on the hidden checkbox does not count.
- Most inputs are not in `read_page`'s interactive list until scrolled; list them with one script
  (`div[class*=_fieldEntry]` holds each label and input) and take refs from `find`.
- A diversity survey and third-party consent ("allow Blue EMI to contact you for up to 2 years") sit above
  Submit: both optional, both left blank.
- Choice questions (radios) are not inside `div[class*=_fieldEntry]`, so the listing script misses them; `find` names each option and a click by ref sets it (Humaans, 2026-11-07).
- The GraphQL `FormFieldEntry` has `field` and `isRequired` only; asking for `descriptionPlain` fails validation.
- Some boards carry an invisible reCAPTCHA (`g-recaptcha-response` input) (AGENTS.md, Sending). It did not challenge on Humaans; if a challenge appears, stop and hand it to the owner.
- The success text varies by employer: Humaans showed "successfully submitted" with "You will hear from the team in the next few working days!". Match on "successfully submitted".
- Success shows "Your application was successfully submitted. We'll contact you if there are next steps." on the
  same URL (Checkout.com, 2026-11-05).
- Faculty (2026-11-14) keeps the same URL and replaces the whole form with a "Success" status: "Your
  application was successfully submitted. We will always aim to contact you within 10 working days...".
  The Submit button is gone from the snapshot, which is the simplest proof it went in.

- Checkout.com (2026-11-19) carries an optional diversity survey (age, gender, LGBTQIA+, pronouns, ethnicity) above
  Submit: left blank. A `wait_for` on "error" matched hidden text on the success page: wait on "successfully
  submitted" alone.
- Lendable asks "Do you have a loan/credit card/auto loan with us?" (required): bank question/customer-relationship is
  owner_only. Fill the rest, record the fill, and leave that radio and Submit to the owner.
  The owner answered "Not applicable" on 2026-11-19.
- Claude in Chrome on Lendable (2026-11-19): `file_upload` set the file on the Resume input twice while Ashby showed
  "<file> failed to upload" and an empty Resume box; Submit then refused with "Missing entry for required field:
  Resume". The third upload went through (an S3 POST answering 204, the box showing the file name and Replace). After
  any upload, check the Resume box text, not `input.files`; if it failed, press "Delete file" and upload again. Old
  error toasts stay on screen after success. Lendable's success text: "Thank you so much for applying to Lendable!"
  under a "Success" heading, Submit button gone.

- HappyRobot (2026-11-29, extension): a choice question's radio did not take from `fill_form` or a click on the radio's
  uid (`input.checked` stayed false). A click on the option's label text (`find` returns it as a plain text element
  next to the radio) set it. Read radios back with `.ashby-application-form-input-radio-group-option input` checked.
- SolveAI (2026-11-29): a click refused for a stale uid sent nothing, but a `wait_for` on "Success" still matched
  hidden text on the form. Wait on "successfully submitted" with `visible: true`, and `find` the Submit button again
  just before pressing it.
- Some boards' GraphQL (`ApiJobPosting` asking for `field`) answers "Unidentified server error" (BJAK, HappyRobot,
  Cognition, 2026-11-29): read those forms in the browser instead (`div[class*=_fieldEntry]` and `fieldset` texts).

## Safety

- Normal pace; one tab. Submit only on the owner's yes for that role.

## Verification

- A read-only script lists every input's value; compare with `SEND.md`.
- After submit: the acknowledgement email confirms it (record what the page shows the first time Claude presses Submit successfully).
