---
name: discover-sweep
description: "Find roles on the boards nobody picked, on employers' own careers sites, and in public contract award notices. Lists every board the careers systems we read host (Ashby, Greenhouse, Lever, Workable, Recruitee) from Common Crawl's public index, reads them all, adds Workable's own job search and the Hacker News \"Who is hiring\" thread, reads the standard careers sites (sitemap plus schema.org JobPosting) listed in careers-sites.json, and reads Contracts Finder and Find a Tender awards for the kinds of work and places in notices.json, writing new roles and employers to watch to the watch-tower inbox with how each was found. Use for the weekly discovery run, after a Google site: search names new boards, or when the owner asks to find more roles."
metadata:
  process: discover
  bot_sensitivity: low
  version: 3
  proven:
    - date: 2026-11-27
      run: about 10,000 boards listed from Common Crawl CC-MAIN-2026-47; first full sweep, Workable search and Hacker News written to the inbox (Plan 015 Part B)
    - date: 2026-11-30
      run: "traverse on OCS (1,380 job pages) and Sodexo (553), each read through its sitemap and JobPosting; Mitie's empty 202 named a browser read (Plan 014 S3)"
    - date: 2026-11-30
      run: "notices read 14 days of Contracts Finder (1,065 notices, 115 matched) and Find a Tender (388, 29) and wrote 144 contract-winner lines as employers to watch; a same-window rerun wrote nothing new (Plan 014 S7)"
---

# Discover: the board sweep and employers' own careers sites (Plan 015 Part B, Plan 014 S3)

The watch tower (`site-ats-watch`) reads the boards in `campaign/watch/sources.json`, picked by hand. The careers
systems it reads host thousands more, and AI and agent startups hire on them (owner, 2026-11-27: "most building agents
roles wont come from there, so think outside the box"). Big employers also post on their own careers sites, which no
board lists: those are read by `traverse` when they publish a sitemap and a schema.org JobPosting. The experiment behind
this skill is `deliverables/014-discovery/experiment-2026-11-27.md`; the careers sites brief is
`deliverables/014-discovery/brief-s3-careers-sites.md`.

Public APIs and pages only, no sign-in, nothing personal in any address. Settings in `campaign/watch/sweep.json`, the
careers sites in `campaign/watch/careers-sites.json`, and the notice queries and places in
`campaign/watch/notices.json`.

## Commands

```bash
node campaign/bin/discover.mjs all          # weekly: list boards if the list is a week old, then sweep, workable, hn, traverse, notices
node campaign/bin/discover.mjs boards       # list every board Common Crawl knows (about ten minutes; its index answers 502 at busy times, retried)
node campaign/bin/discover.mjs boards --from <file>   # add the boards named by careers addresses in a file
node campaign/bin/discover.mjs sweep [--ats ashby] [--limit 200] [--dry-run]
node campaign/bin/discover.mjs workable [--dry-run]
node campaign/bin/discover.mjs hn [--dry-run]
node campaign/bin/discover.mjs traverse [<id> ...] [--limit <n>] [--dry-run]
node campaign/bin/discover.mjs notices [--days 7] [--dry-run]
node campaign/bin/discover.mjs probe <careers url>
```

Run one at a time: each remembers what it read in `campaign/watch/sweep-seen.json`,
`campaign/watch/careers-postings.json` or `campaign/watch/notices-seen.json` (not in git) and two at once would
overwrite each other.

## Employers' own careers sites

`campaign/watch/careers-sites.json` has one entry per employer: `id`, `employer`, `reader`, `sitemap`, `job_url` (an
expression a job page's address matches), `found_via` (`traverse:<id>`) and a `note`. `reader` is `sitemap-jsonld` (the
command reads it) or `browser` (listed, not read; the note says why and which skill). Adding an employer is one entry,
never code; `probe` prints a suggested entry for a careers address, and writes nothing.

`traverse` reads each sitemap (following an index one level), keeps the addresses matching `job_url`, drops what is already
in `careers-postings.json` or the timeline, and fetches the rest at most 4 at a time with 300 ms between starts, a 30 s
timeout and 3 tries. It keeps a role when the title and place pass `campaign/watch/sources.json`'s filters and the place
is in the United Kingdom, runs the posting check (`checkListing`) and writes the rest to the inbox with the pay, hours,
contract and "found via traverse:<id>". It prints per site: job pages listed, new, fetched, kept, blocked or not. A site
marked `browser` gets one line, "<employer>: read in the browser (<note>)". A blocked fetch stops that site for the run
and says "blocked at <url>: read it in the browser".

## Contract award notices: employers before the advert

A company that wins a cleaning, security, catering or software contract, or opens a site to run, hires for it before
the advert goes up. `notices` reads the last `days` days (default 7, `--days` overrides) of award notices from
Contracts Finder (below the threshold too) and Find a Tender (above it), following each API's `links.next` for at most
20 pages, 300 ms apart. Settings in `campaign/watch/notices.json`: one query per kind of work, with its profile ids, CPV
prefixes and a words expression, plus `places` (an expression, or null to use `campaign/watch/sources.json`'s location
rule) and `days`. A notice is kept when a CPV id starts with one of a query's prefixes or its words match the title, and
its place matches. The place is the delivery address, else the buyer's, as locality, region and postcode.

A kept notice is an employer to watch, not a role: one inbox line names the winner(s), "won", the title, the buyer, the
place, the value, the award date, the matching query ids, the link and "found via notice:<source>". `notices-seen.json`
(not in git) remembers each notice page so a later run does not write it again (an amendment with a second release is
the same notice). It prints per source: notices read, matched, new. The net effect is one command per week that names
contractors to check on their own careers site and with their agencies, for a site that has just been won.

## What lands in the inbox

`campaign/watch/inbox/<date>.md` gets one section per run, AI and agent titles first, then the other titles in scope
(the watch tower's title filter, a stricter remote rule, no PhDs, gig adverts or "agent" jobs that are a person's).
Every line ends with `found via sweep:<ats>`, `board:workable`, `board:hn`, `traverse:<id>` or `notice:<source>`: assess
copies it into `role/scored` (`found_via`), and `hj timeline report` counts calls by it. A notice line names an employer
to watch, not a role; a role later found through it takes `notice:<source>`. A Hacker News line also names a contact (an
email or a link): keep it for the approach to a person (Plan 016).

A board read for the first time reports roles of the last 7 days only; later reads report every role new since. A swept
role is PLAUSIBLE until its employer is checked (`hj source check`), as the assess gates step says.

## Google site: searches feed it

Google honours `site:` (Bing, DuckDuckGo and the search tool did not, 2026-11-27). In the built-in browser, at a
person's pace, search for example `site:jobs.ashbyhq.com "AI engineer" London` with `&tbs=qdr:w` (the past week), save
the result addresses to a file in the scratchpad, and run `boards --from <file>`. A bot check stops the searching for
the day and goes to the owner (AGENTS.md, Stop rule). Part C turns these searches into data (`campaign/watch/queries.json`).

## Things that trip it up

- Common Crawl's index answers 502 or 503 at busy times: the command retries five times; a page it still cannot read
  is named in its output, and a later `boards` run fills the gap.
- Contracts Finder and Find a Tender answer a burst with "The rate limit has been exceeded" (200 with text, not JSON):
  `notices` waits and retries a page, then names a source it could not read. Run the other work first and try that source
  again later, rather than looping on it.
- Greenhouse feeds give the last update, not the first posting, for some boards: a long-open role can look fresh.
- Workable's search includes recruitment agencies (Station, 2026-11-27): check the employer before assess.
- A normal careers page loads a human-check widget and names it in its markup (OCS, 78 times on 2026-11-30): the
  challenge check reads visible text, not script and attribute names, so a job page is not mistaken for a bot check.
- A careers site that answers a script with an empty 202 (Mitie, 2026-11-30) is listed as `browser`, never worked round:
  read it in the HaxJobs browser. `probe` names the block and writes nothing.
- A sitemap that lists thousands of pages makes a first run long (about 10 minutes for 1,900 pages at a person's pace);
  `--limit <n>` per site caps it, and `--dry-run` shows what would be written without writing.
- A direct call to a VC portfolio board's search API (Getro) with its origin set by hand was refused by Claude Code's
  permission check: leave those boards to their public pages.
