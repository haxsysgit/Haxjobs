---
name: site-linkedin-connect
description: Prepare a LinkedIn connection request to a recruiter or hiring lead at a human pace; this is the judgement around the human-mode tools. Use when the owner asks to reach a recruiter or lead.
platform: linkedin
bot_sensitivity: high
mode: human
sign_in: account
---

# LinkedIn connect: prepare and send within the caps

Find the person, write the note and send it in human mode within the caps in `campaign/network/network.json`
(person rules 20; Plan 034). The first line carries the reason this person would answer, never how they were found.
Record who was reached with `hj contact stage` after the request is sent. Posts and comments still wait for the
owner's yes.

## How this site is worked

Mode **human** (bot sensitivity high): human mode turns on automatically; no scripts, batch, fast typing or automated uploads; work at the site's pace within its caps and stop on any check. Sign-in: account. The owner is already signed in in their Chrome; a sign-in wall stops the run.

## When the run stops

- The daily or weekly invitation cap is reached: stop and tell the owner; it resets on its own.
- A CAPTCHA, security check or warning (AGENTS.md, Sending: signed-in sites): stop for the day and tell the owner;
  never solve or get round it.
- The pace block or caps refuse an action: wait until they say, or stop; do not hurry.
- The note field is missing or the profile needs Premium: say so; the owner decides.

## What this site never allows

- A request over the cap, a message beyond the connection note, or a second follow-up (one at most, then close).
- Mass invites, the same note to many people, or a note that flatters without a fact.
- A password, a check solved, or a page script beyond what human mode permits.

## What a strange page means

- "Connect" hidden or only "Follow": report it; a follow is not a connection and is not pressed.
- A note box that eats the note or counts characters wrong: paste nothing; tell the owner.
- A profile that redirects to a hiring team page: use the named person; do not guess an address.
