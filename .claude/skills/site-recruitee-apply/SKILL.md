---
name: site-recruitee-apply
description: Apply on a Recruitee form where you fill it at the site's pace; this is the judgement around the form. Use when a role's apply page is Recruitee.
---

# Recruitee: apply

Recruitee is a careers system (no account) on `<board>.recruitee.com` or an employer's careers host under `/o/<slug>/c/new`.
Fill the form with the browser tools at the site's pace, read every field back, and stop at Send. This is for the moments
it stops.

## When the run stops

- `question`: answer from the model, the pack and the bank; only a fact only the person holds, or a binding declaration,
  goes to them. Record it with `bank_add`, then call again.
- A CAPTCHA, security check or warning: stop for the day and tell the owner (AGENTS.md, Sending: signed-in sites).
- An upload the browser refuses: fix the path or ask; never send without the CV.
- A page that is not a Recruitee form: classify it with `site-classify`; do not type into an unknown page.

## What this site never allows

- A password (there is no account), a check solved, or a page script beyond what the browser permits.
- A role the person has not named for sending; a marketing or third-party box ticked.
- An equality answer other than "prefer not to say" unless the person said otherwise (rules 9); a declaration that binds
  them.

## What a strange page means

- An employer's own careers host may frame the form; read the fields, not the host.
- The rehearsal on 2026-11-07 filled to the **Send** button in the harness browser and did not press it: the read-back
  is the proof, the press is the owner's.
- Success is the confirmation page or the acknowledgement email; a validation message is not success.
