---
name: site-linkedin-browse
description: Find and read jobs on LinkedIn in the owner's signed-in Chrome at a human pace, read-only. Use when searching LinkedIn Jobs, reading a LinkedIn posting, or looking up an employer there. Never applies, saves, messages, connects or follows.
metadata:
  site: www.linkedin.com/jobs
  platform: linkedin
  kind: job_board
  process: browse
  bot_sensitivity: high
  version: 2
  browser: HaxJobs extension in human mode (Plan 012.5, from 2026-11-17)
  proven:
    - date: 2026-11-04
      run: supervised DeepSeek read (Plan 006, test6b), 5 postings with 6-second pauses, 0 checks
---

# LinkedIn: browse like a person

The owner allowed read-only job discovery in their signed-in browser at a human pace (owner,
2026-11-02). Messages, connection requests, posts, profile edits and Easy Apply submissions each need the
owner's yes.

## Human mode (Plan 012.5)

From 2026-11-17 LinkedIn is driven through the HaxJobs extension (`hax-browser` tools), and the tools put
human mode on by themselves on linkedin.com:
- the pace from the registry's `pace` block (waits, reading time, caps, 08:00 to 22:00 UK time, a break
  after 30 minutes);
- typing key by key, a curved pointer path, and no overlay;
- a stop for the day at any check.

Work with that, not round it:
- Read with `take_snapshot`. `evaluate_script` and the console are refused.
- Open directly only a search page, the feed, My Network or the owner's own profile. Reach everything else by
  clicking.
- Chrome has to be on screen; it may share the screen with another window. A refusal that names a cap, the
  hours or a break is final for that window of time. Say so and stop.
- `node harness/browser/bin/human.mjs status` shows the day's counts.

## Procedure

1. HaxJobs extension, one new page in the day's group (Claude in Chrome only if the owner asks). Search by URL:
   `https://www.linkedin.com/jobs/search/?keywords=AI%20Engineer&location=London` (proven 2026-11-04).
   LinkedIn's standard filters `&f_TPR=r86400` (last 24 hours), `&f_E=2` (entry level) and `&f_WT=2,3`
   (remote, hybrid) are not yet tried here.
2. Read the results list with `take_snapshot`. Note "Promoted" and "Easy Apply" labels; never click them.
3. Click the job title in the list; it opens in the right-hand
   pane. Read the pane in full.
4. Note: title, company, location, workplace type, pay if shown, key requirements, right-to-work wording,
   applicant count and age, and whether the poster is the employer or an agency.
5. Five to ten postings a session. Close the tab.

## Stop signs

- "Let's do a quick security check", a CAPTCHA or any check (AGENTS.md, Sending): touch nothing, tell the owner in one line,
  wait, carry on once cleared.
- A sign-in prompt: stop.

## Pitfalls

- Pop-ups: read around them; use only a plain Close button if one blocks the page.
- The same role appears as the employer's post and as agency reposts; keep the employer's.
- Applicant counts climb fast; note the time read.

## Safety

- Read only: never click Apply, Easy Apply, Save, Dismiss, Message, Connect, Follow or Set alert; never
  type into the page.
