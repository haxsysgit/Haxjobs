---
name: site-teamtailor-apply
description: Apply on a Teamtailor form where you fill it at the site's pace; this is the judgement around the form. Use when a role's apply page is Teamtailor.
platform: teamtailor
bot_sensitivity: low
mode: fast
sign_in: none
---

# Teamtailor: apply

Teamtailor is a careers system (no password) at `<board>.teamtailor.com/jobs/<id>-<slug>/applications/new`, or an
employer's careers host serving it. Fill the form with the browser tools at the site's pace, read every field back, and
stop at Submit. The application makes a Teamtailor Connect profile. This is for the moments it stops.

## How this site is worked

Mode **fast** (bot sensitivity low): fill quickly with `fill_form`, batch and scripts; no human pacing. Sign-in: none; the form opens directly. Read every field back; a role the owner named may be submitted once; never send an unnamed role. Pay: optional free text takes `preference/pay.on_forms`; a required number without a band asks the owner; never invent a number.

## When the run stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- A CAPTCHA, security check or warning: stop for the day and tell the owner (AGENTS.md, Sending: signed-in sites).
- An upload the browser refuses: fix the path or ask; never send without the CV.
- A page that is not a Teamtailor form: classify it with `site-classify`; do not type into an unknown page.

## What this site never allows

- A password (there is none), a check solved, or a page script beyond what the browser permits.
- A role the person has not named for sending; a marketing or third-party box ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9); a declaration that binds
  them.

## What a strange page means

- No password: the form opens directly; a sign-in wall is not Teamtailor, so classify the page.
- After Submit, the Connect dashboard lists the role; an acknowledgement email within the hour is the proof.
- The 2026-11-22 run filled five text fields in one call, uploaded the CV, and reached Submit in about 70 seconds; a
  form that feels unlike that one gets a read-back, not a guess.
