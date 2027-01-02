---
name: site-reed-profile
description: Keep the Reed candidate profile up to date in the owner's signed-in browser; this is the judgement around the edits. Use when the CV, target titles or status change, or the owner asks.
platform: reed
bot_sensitivity: medium
mode: medium
sign_in: account
---

# Reed profile: keep it findable

The owner signs in to Reed; the agent edits `reed.co.uk/candidate-profile`. Recruiters searching Reed's CV database find
the profile, so it follows the CV and the target titles. Read-only outside the profile; never apply, save or message here.

## How this site is worked

Mode **medium** (bot sensitivity medium): the browser paces actions; normal edit tools are allowed. Sign-in: account. The owner must be signed in on this site; never type a password; if a sign-in page appears, stop and ask.

## When the run stops

- A sign-in, a 2FA prompt or a check: stop and hand it to the owner; never type a password.
- A page that will not load or a field the form refuses: say what was tried; do not guess values.
- A CAPTCHA, security check or warning: stop for the day and tell the owner (AGENTS.md, Sending: signed-in sites).
- The CV or the person's facts do not cover a field: leave it blank and name it in the handover; no invented dates,
  employers or skills.

## What this site never allows

- A password, a check solved, or a page script beyond what the browser permits.
- A claim not in the model: the profile mirrors the CV, it does not extend it.
- Applying, saving searches, messaging or any other signed-in write beyond the profile fields.

## What a strange page means

- The profile saves per section; read each section back after the save, and reload once at the end to see the whole.
- The page is costly to read whole: use `find` and short snapshots; the page behaviour costs calls.
- A section that moved or vanished: report it; do not recreate it from memory.
