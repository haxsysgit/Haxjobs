---
name: site-glassdoor-browse
description: Find and read jobs on Glassdoor UK in the owner's Chrome at a human pace, read-only. Use when searching Glassdoor for roles or reading a Glassdoor posting. Never applies, saves, signs in or writes a review.
metadata:
  site: www.glassdoor.co.uk
  platform: glassdoor
  kind: job_board
  process: browse
  bot_sensitivity: high
  version: 1
  browser: HaxJobs extension in human mode (Plan 012.5); Claude in Chrome only if the owner asks
  proven:
    - date: 2026-11-17
      run: human mode through the extension (Plan 012.5 S5), owner watching; "AI Engineer" search opened signed out with no check, twelve job links read from the list; opening a posting not yet done (Chrome was minimised, so clicks waited and gave up)
---

# Glassdoor: browse like a person

Glassdoor is a job board (kind `job_board`) and a review site. The owner gave the go to test it in human mode after
Indeed (`deliverables/012.5-human-mode/decision.md`, 2026-11-17). Read-only: no Apply, Easy Apply, Save, alerts,
sign-in or reviews without the owner's yes. Version 1 is proven only as far as the results list; the first posting
opened is the next proof, so read carefully and add what you learn here.

## Human mode (Plan 012.5)

The HaxJobs extension's tools put human mode on by themselves on glassdoor.co.uk and glassdoor.com: the pace block in
`campaign/sites/registry.json` (gaps, reading time, caps, 08:00 to 22:00 UK time, a break after 30 minutes), typing
key by key, a curved pointer path, no overlay, and a stop for the day at any check page.

- Read with `take_snapshot`. A page script may only read; upload and drag are refused.
- Open directly only what the pace block lists: the home page, `/Job/...` and `/Search/...`. Reach a posting by
  clicking it.
- Chrome has to be on screen. On 2026-11-17 Chrome was minimised: the search loaded, then every click waited and gave
  up, because Chrome passes no real input to a hidden page. Ask the owner to bring Chrome back; never restore the
  window yourself and never switch browser to get round it.
- A refusal naming a cap, the hours or a break is final for that window of time. Say so and stop.
- `node harness/browser/bin/human.mjs status` shows the day's counts.

## Procedure

1. One new page in the day's HaxJobs tab group. One Glassdoor tab at a time.
2. Search by URL: `https://www.glassdoor.co.uk/Job/jobs.htm?sc.keyword=AI%20Engineer` (the `/Job/jobs.htm` search
   was proven 2026-11-17, but the activity log redacts its query, so the parameter names here are Glassdoor's usual
   ones, not yet proven; correct them after the next run). Glassdoor redirected it to
   `/Job/united-kingdom-ai-engineer-jobs-SRCH_IL.0,14_KO15,26.htm`). The place fell back to **United Kingdom**, so the
   list is national: filter London, Manchester, Leeds, Glasgow and remote UK yourself (targeting §6), or set the
   location in the page's own box by clicking and typing "London" and choosing the suggestion.
3. Read the list with `take_snapshot`. Each posting is a `link "<title>"` whose URL starts
   `https://www.glassdoor.co.uk/job-listing/`. The page title says the count ("2,630 Ai engineer jobs in United
   Kingdom | Glassdoor").
4. Open a posting by clicking its title link. Read the pane or page in full before the next click. Not yet proven:
   whether it opens in a side pane or a new page, and whether a sign-in wall appears after a few postings. If a
   "Sign in to see more" or sign-up box covers the page, use only a plain Close button; if there is none, stop and
   tell the owner.
5. Note for each: title, company, location, pay if shown (Glassdoor often shows its own estimate: record it as
   "Glassdoor estimate", not as the employer's band), key requirements, right-to-work wording, and whether the
   employer or an agency posted it.
6. A posting found here is applied for on the employer's own system when it has one: find it there
   (`site-classify`, `hj source posting --traced-to <url>`). Glassdoor's own Easy Apply has no skill yet.
7. Five to ten postings a session. Close the page.

## Stop signs

- A CAPTCHA, Cloudflare page or any check (AGENTS.md, Sending): human mode stops Glassdoor for the day by itself. Touch nothing; say in one
  line what is on screen and wait for the owner.
- A sign-in or password prompt that cannot be closed: stop. Signing in is the owner's.

## Pitfalls

- The search is signed out (2026-11-17: `button "sign in"` in the header). That is fine for reading; do not sign in.
- Search terms are not matched strictly: an "AI Engineer" search listed "Senior Games Designer" and a graduate scheme
  in Edinburgh. Read titles before opening.
- Location in the URL did not hold (above).

## Safety

- Read only: never click Apply, Easy Apply, Save, Create job alert, Sign in, Follow or any review button; never type
  into the page except a place in the search box.
- One tab, human pace, a modest number of postings per session.
