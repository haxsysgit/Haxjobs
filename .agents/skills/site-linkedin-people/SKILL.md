---
name: site-linkedin-people
description: Find, read people worth reaching on LinkedIn at a human pace, read-only; judgement around human-mode tools. Use when the owner asks who to reach at a company.
platform: linkedin
bot_sensitivity: high
mode: human
sign_in: account
---

# LinkedIn people: find, read, record

Start with the owner's connections who recruit, hire or lead; then a company's People tab and post authors.
Read-only: no messages, connections or follows. For a sent job's way in, find two or three people:
hiring manager first, then the in-house recruiter, then someone on the team. Record each person worth reaching
with `hj contact add` (why, how found, `--app <app_id>`), then what they posted or built
with `hj contact research <contact_id> --what "..." --url <where read>` so the opener can be about their work. Record
a public work email where a source gives one, socials and how to reach them with
`hj contact reach <contact_id>`; mark a pattern-derived address as a guess, never as found.

## How this site is worked

Mode **human** (bot sensitivity high): human mode turns on automatically; no scripts, batch, fast typing or automated uploads; work at the site's pace within its caps and stop on any check. Sign-in: account. The owner is already signed in in their Chrome; a sign-in wall stops the run.

## When the run stops

- A CAPTCHA, security check or warning (AGENTS.md, Sending: signed-in sites): stop for the day and tell the owner;
  never solve or get round it.
- The pace block or caps refuse an action: wait until they say, or stop; do not hurry.
- A profile is private or the search is limited: say what could be read; do not guess.
- The page is not the named company: report the URL; do not record people from a wrong page.

## What this site never allows

- A message, connection, follow, like or save on the owner's account.
- A person recorded without reading them: no guessed title, team or company.
- A password, a check solved, or a page script beyond what human mode permits.
- A reading pace faster than the site's: one action at a time.

## What a strange page means

- A "people also viewed" list: it is not the company's team; do not record from it.
- A company page with no People tab: say so; the owner decides where to look.
- A profile that changes between reads: take the latest; a stale title is worse than none.
