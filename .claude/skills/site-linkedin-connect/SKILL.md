---
name: site-linkedin-connect
description: Find a recruiter or hiring lead for AI and software roles at an agency or company on LinkedIn, and prepare a connection request with a note in the owner's signed-in Chrome, in human mode. The owner presses Send. Use when the owner asks to reach a recruiter, an agency's AI team or a company's engineering lead on LinkedIn.
metadata:
  site: www.linkedin.com
  platform: linkedin
  kind: job_board
  process: connect
  bot_sensitivity: high
  browser: HaxJobs extension in human mode (Plan 012.5)
  version: 1
  proven:
    - date: 2026-11-17
      run: live, owner watching; Harnham, then People, then Kiran Ramasamy (Business Manager, Data Science and AI, UK); note typed in 76 s; the owner edited it and pressed Send; no check
---

# LinkedIn: find the right person and connect with a note

The sprint in small (owner, 2026-11-17): an agency or company, its recruiter or engineering lead, a connection with a
note. The agent finds the person, drafts and lints the note, and types it. **The owner presses Send** (first week,
owner 2026-11-16; human mode refuses Send-like buttons). Where LinkedIn asks for Premium to message, leave it.

## Procedure

1. `node harness/browser/bin/human.mjs status`: check the counts, the hours and any stop.
2. Open a search page directly (the one kind of URL allowed), or type into LinkedIn's search box with `fill`, then
   press Enter. A company search: `https://www.linkedin.com/search/results/companies/?keywords=<name>`. Long phrases
   find nothing ("AI recruitment agency London" gave 0 results); search the name.
3. Click the company, then its **People** tab. Wait for "associated members", then type a keyword into "Search
   associated members by keyword" ("Machine Learning" found Harnham's AI recruiters). Press Enter.
4. Pick the person whose current title covers the owner's target roles, based where the owner works (UK), with a
   Connect button and mutual connections if possible. Prefer the team's lead over a junior consultant. Open the
   profile and read the About: it says which team they run.
5. Draft the note in `campaign/applications/<app_id>/outreach.md` (app_id `YYYY-MM-DD-<company>-<role>`), at most 200
   characters, claims tagged, `node campaign/bin/lint.mjs` exit 0. Follow person rules: no single language and no
   single city (owner, 2026-11-17: "dont constrain my abilities to python and dont constrain me eto london"). Say what
   he builds and the kind of role, and ask for a chat.
6. Click "Invite <name> to connect", then **Add a note**, then `fill` the note box (it types key by key). Read it back
   from the snapshot, including the counter ("178/200").
7. Stop. Tell the owner the dialog is ready and how many personalised invitations are left this month (LinkedIn
   shows it; on 2026-11-17 a free account had 3 left). The owner may edit the note before Send.
8. When the owner says it was sent, record the note exactly as sent in `outreach.md`, then
   `hj timeline add outreach/sent --by owner --model owner` with channel `linkedin_connection_note`, recipient_role,
   referenced_project, message_id and treatment T4 (agency) or T2 (company).

## Page behaviour that trips an agent up

- `wait_for` did not see the invite dialog's text ("Add a note") although the snapshot showed it. Read the snapshot.
- The profile has two Connect links (header and sticky bar); either opens the same dialog.
- Snapshots carry long ad and tracking URLs; filter out `tscp`, `licdn.com/dms` and `premium/redeem` when reading.
- A second tab (the company's Jobs page) appeared during the 2026-11-17 run without an agent command; check
  `list_pages` and work only in the tab you opened.

## Stop signs

Any check, CAPTCHA, "unusual activity", restriction or invitation-limit notice (AGENTS.md, Sending): human mode stops LinkedIn for the
day. Tell the owner in one line; only the owner clears it.
