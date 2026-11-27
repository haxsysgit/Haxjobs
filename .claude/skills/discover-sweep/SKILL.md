---
name: discover-sweep
description: Find roles on the boards nobody picked. Lists every board the careers systems we read host (Ashby, Greenhouse, Lever, Workable, Recruitee) from Common Crawl's public index, reads them all, and adds Workable's own job search and the Hacker News "Who is hiring" thread, writing new roles to the watch-tower inbox with how each was found. Use for the weekly discovery run, after a Google site: search names new boards, or when the owner asks to find more roles.
metadata:
  process: discover
  bot_sensitivity: low
  version: 1
  proven:
    - date: 2026-11-27
      run: about 10,000 boards listed from Common Crawl CC-MAIN-2026-47; first full sweep, Workable search and Hacker News written to the inbox (Plan 015 Part B)
---

# Discover: the board sweep (Plan 015 Part B)

The watch tower (`site-ats-watch`) reads the boards in `campaign/watch/sources.json`, picked by hand. The careers
systems it reads host thousands more, and AI and agent startups hire on them (owner, 2026-11-27: "most building agents
roles wont come from there, so think outside the box"). The experiment behind this skill is
`deliverables/015-discovery/experiment-2026-11-27.md`.

Public APIs only, no sign-in, nothing personal in any address. Settings in `campaign/watch/sweep.json`.

## Commands

```bash
node campaign/bin/discover.mjs all          # weekly: list boards if the list is a week old, then sweep, workable, hn
node campaign/bin/discover.mjs boards       # list every board Common Crawl knows (about ten minutes; its index answers 502 at busy times, retried)
node campaign/bin/discover.mjs boards --from <file>   # add the boards named by careers addresses in a file
node campaign/bin/discover.mjs sweep [--ats ashby] [--limit 200] [--dry-run]
node campaign/bin/discover.mjs workable [--dry-run]
node campaign/bin/discover.mjs hn [--dry-run]
```

Run one at a time: each remembers what it read in `campaign/watch/sweep-seen.json` (not in git) and two at once would
overwrite each other.

## What lands in the inbox

`campaign/watch/inbox/<date>.md` gets one section per run, AI and agent titles first, then the other titles in scope
(the watch tower's title filter, a stricter remote rule, no PhDs, gig adverts or "agent" jobs that are a person's).
Every line ends with `found via sweep:<ats>`, `board:workable` or `board:hn`: fit copies it into `role/scored`
(`found_via`), and `hj timeline report` counts calls by it. A Hacker News line also names a contact (an email or a
link): keep it for the approach to a person (Plan 016).

A board read for the first time reports roles of the last 7 days only; later reads report every role new since. A swept
role is PLAUSIBLE until its employer is checked (`hj source check`), as fit step 4 says.

## Google site: searches feed it

Google honours `site:` (Bing, DuckDuckGo and the search tool did not, 2026-11-27). In the built-in browser, at a
person's pace, search for example `site:jobs.ashbyhq.com "AI engineer" London` with `&tbs=qdr:w` (the past week), save
the result addresses to a file in the scratchpad, and run `boards --from <file>`. A bot check stops the searching for
the day and goes to the owner (AGENTS.md, Stop rule). Part C turns these searches into data (`campaign/watch/queries.json`).

## Things that trip it up

- Common Crawl's index answers 502 or 503 at busy times: the command retries five times; a page it still cannot read
  is named in its output, and a later `boards` run fills the gap.
- Greenhouse feeds give the last update, not the first posting, for some boards: a long-open role can look fresh.
- Workable's search includes recruitment agencies (Station, 2026-11-27): check the employer before fit.
- A direct call to a VC portfolio board's search API (Getro) with its origin set by hand was refused by Claude Code's
  permission check: leave those boards to their public pages.
