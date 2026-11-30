---
name: site-indeed-apply
description: Fill an Indeed Apply form in the owner's signed-in Chrome, step by step at a human pace, up to "Review your application". Use when a role is applied for through Indeed and the owner has asked for the form. The owner uploads the CV and presses Submit.
metadata:
  site: uk.indeed.com
  platform: indeed
  kind: job_board
  process: apply
  bot_sensitivity: high
  version: 4
  browser: HaxJobs extension in human mode (Plan 012.5, from 2026-11-17); Claude in Chrome only if the owner asks
  proven:
    - date: 2026-11-22
      app_id: 2026-11-22-muji-python-developer
      outcome: first fill in human mode through the HaxJobs extension, by Claude Code; contact step typed, the owner uploaded the role's CV, no screeners, Review read back right; the owner pressed Submit and Muji's acknowledgement arrived in Indeed messages at 13:32
    - date: 2026-11-01
      app_id: 2026-11-01-rwa-ai-product-engineer
      outcome: filled by Claude in Claude in Chrome to Review; submitted by the owner
---

# Indeed: apply

## Before the browser

- The role has a pack and fit says APPLY; the owner asked for the form. Read the posting's screeners with
  `site-indeed-browse` first and look each one up with `hj answer` (pass the options for a choice).
- The owner is signed in to Indeed in their Chrome. A sign-in prompt is the owner's.
- One Indeed tab only. A second tab met a Cloudflare check (MetaMindz, 2026-11-01).

## Human mode (Plan 012.5)

Indeed is a high site, so the extension's tools run in human mode there (see `site-indeed-browse`): the pace block,
typing key by key, no page scripts that write, Chrome on screen. Three rules matter for a form:
- `fill` and `fill_form` click the field and type key by key; they never paste. Long answers take time (about 0.1 s a
  key): keep typed answers short, as the bank's are.
- **Upload is refused** on high sites: the owner attaches the CV.
- **Submit is the owner's press** (the pace block's `owner_presses`): the tools refuse a button named "Submit" or
  "Submit application". Stop at Review and hand over.

## Procedure

Before Submit: if `hj next` says "trace again" for this role, run `node hj/bin/hj.mjs source posting <app_id> --traced-to "<the employer's posting>" --write`; a gone or changed role goes back to fit.

1. Open the posting from a search (`site-indeed-browse`), read it once, then click **Apply now**. Indeed Apply opens
   its own steps, in the same tab or a new one; if a new tab opens, close the posting tab so one Indeed tab stays open.
2. **Contact:** name and email come prefilled from the account; check them against `person/identity.full_name` and
   `person/contact.email`. Phone: `person/contact.phone` when the form asks (person rules 5).
3. **CV:** Indeed preselects the CV stored last on the account. Since 2026-11-20 that is
   `Sam_Okafor_Cleaning_CV.pdf` (from a hands-on application), wrong for any career role; the older
   `Sam_Okafor_TCS_CV.pdf` (31 Aug) names a removed employer and must never be sent. Never accept the
   preselected file without reading its name. Ask the owner in one line to upload the role's
   `campaign/applications/<app_id>/send/` CV (name the file), then read the step back and check the parsed text
   Indeed shows matches the tailored CV.
4. **Screeners:** answer each from `hj answer`, clicking the option it names. Seen: authorised to work in the UK (Yes,
   question/right-to-work), highest education (Bachelor's), commute or relocate to a London area (Yes,
   question/office-attendance), sponsorship now or in the future (question/sponsorship-now-or-future). A question the
   bank does not know: leave it and list it for the owner.
5. **Supporting documents / cover letter:** only if the form asks. The box can be prefilled with unrelated text:
   select it with the key combo (ctrl+a, then Delete), then type the cover letter as plain paragraphs.
6. **Continue** between steps is a click; wait for the next step's heading before acting.
7. Stop at **Review your application**. Leave the job-alert toggle off.
8. Read the Review page with `take_snapshot` and compare each answer with `SEND.md`.

**Record the fill.** As soon as the review page appears, record what went in with
`node hj/bin/hj.mjs fill record <app_id> --url "<apply url>" --title "<page title>" --site indeed
--skill site-indeed-apply --skill-version 4 --fields-file <list>` (or MCP `fill_record`). Pass the fields as objects
with `kind` (text, choice, yes_no, checkbox, number, file ...), every `options` the form offered for a choice,
`bank` (the entry `answer` named) and `by` (agent, or owner when the owner gave the answer, as for the CV upload).
Never record a field you did not fill. After the fill, or after "sent", run `hj bank seen <app_id>` (MCP
`bank_seen`) and add an entry for each question it names as unknown.

9. Hand over: tell the owner the form is at Review and that Submit is theirs. For a role the owner has named for
   sending, they press Submit; once they say "sent", log `application/submitted` with `by: "owner"`.

## Stop signs

- Any CAPTCHA or check (AGENTS.md, Sending): human mode stops Indeed for the day. Touch nothing; hand it to the owner.
- A sign-in prompt: the owner signs in.
- A declaration, terms that bind the owner, or an account step: the owner's.

## Pitfalls

- The owner's Indeed profile shows an old pay preference; the owner updates it (bank platform notes).
- Indeed may send the application to the employer's own site ("Apply on company site"). That is a different site:
  classify it (`site-classify`) and use its own skill.
- Recruiter roles (T4) on Indeed often bring a recruiter message afterwards; `hj mail live` picks it up.
- Indeed Apply opens on `smartapply.indeed.com` in a new tab. Close the search tab so one Indeed tab stays open.
- In a background tab the first `Continue` on the contact step did nothing and showed no error (Muji, 2026-11-22);
  the second press moved on. Keep the Indeed tab in front while filling, and read the step heading after each press.
- The employer's acknowledgement can arrive as an Indeed message, not an email (Muji, 2026-11-22). Check Indeed
  messages before logging `response/received`; `hj mail live` will not see it.
- The terms box and Submit stay the owner's on Indeed (person rules 19 excludes human-mode sites).

## Verification

- At Review, every answer read back from the snapshot matches `SEND.md`; the CV named is the role's, not the stored
  TCS one.
