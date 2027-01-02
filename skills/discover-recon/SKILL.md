---
name: discover-recon
description: Run the recon loop that finds the employers and agencies a job board never lists. Answers the saved questions in campaign/watch/recon.json by searching Google in the HaxJobs browser at a person's pace, records each search and what it named in recon-runs.jsonl inside a run budget, then checks each new name (source check, probe, careers-sites entry) before it is watched. Use for the weekly discovery run, or when a profile has too few roles.
metadata:
  process: recon
  bot_sensitivity: high
  version: 1
---

# Discover: recon, questions that find the employers (Plan 014 Part B)

Some employers never appear on a board: a cleaning contractor that holds a London office contract, an agency that
staffs events, a small AI company that hires through its own page. They are found by asking a question and searching
for the answer, the way the owner does it by hand (owner, 2026-11-30: "pure info gathering and google search and
research"). This skill makes that repeatable: the questions are data, the searches are budgeted and recorded, and a
question answered this month is not searched again.

The plan is `plans/014-discovery.md` Part B. The data are `campaign/watch/recon.json` and
`campaign/watch/recon-runs.jsonl`; the logic is `campaign/bin/lib/recon.mjs`; the commands are
`node campaign/bin/discover.mjs recon plan|record|found`.

## The two files

`campaign/watch/recon.json` (schema `hax.recon/1`) holds:

- `budget.searches_per_run`: at most this many searches a run (30 in the seed).
- one entry per question: `id`, `profiles` (ids in `campaign/profiles.json`), `question`, `searches` (the queries that
  answer it, `site:` where it helps) and `every_days` (30 in the seed, so a question is asked once a month).

`campaign/watch/recon-runs.jsonl` is append-only, one JSON line per search actually run:
`{ ts, question, search, found: [{ name, url, kind, note }], by, model }`. `kind` is `employer`, `agency`, `board` or
`list`. A search that found nothing is a line with `found: []`: that is an answer too. Never edit or reorder a line.

Changing the questions is a data edit: add or change an entry in `recon.json`, and the next `recon plan` uses it. Do
not put a person's own name, address or any personal detail in a search.

## Commands

```bash
node campaign/bin/discover.mjs recon plan
node campaign/bin/discover.mjs recon record <question id> --search "<query>" \
  [--found "<name>|<url>|<kind>|<note>" ...] --by agent|owner --model <id> [--dry-run]
node campaign/bin/discover.mjs recon found [--since YYYY-MM-DD]
```

- `recon plan` prints the searches to run now, numbered, with their question, and how much of today's budget is left.
  A question searched in the last `every_days` days is not in the list. If the budget is spent, it says so.
- `recon record` appends one line. It refuses a question not in the file, a search not listed under that question, a
  search beyond today's budget, and a bad `--by` or `--model`.
- `recon found` lists every name found so far, once, case aside, with the question and date. A name already in
  `campaign/sites/employers.json` (compared with `normaliseName`, so "Acme Ltd" and "Acme Limited" are one) says "on
  file"; a new one prints the source check and probe to run.
- `--dry-run` on `record` prints the line and writes nothing. `plan` and `found` write nothing.

## The weekly run

Run the watch tower's own steps first; this is the weekly discovery block. Read `AGENTS.md` and the person rules
before anything else.

1. `node campaign/bin/discover.mjs recon plan`. If it says the budget is spent, stop and carry the questions to the
   next run. If no question is due, nothing is searched this week.
2. Run the searches in the HaxJobs browser, on Google, in the order printed: one search at a time, at a person's pace,
   reading the results before moving to the next. Use the addresses the searches return; never sign in to anything for
   a search. A search listed with `site:` is run with it.
3. **A bot check, CAPTCHA or sign-in prompt ends the run.** Stop searching at once, keep the lines already recorded,
   and hand it to the owner in one line. Never solve, reload round, change the address or use another engine to get
   past it (AGENTS.md, Stop rule; Plan 014's STOP conditions).
4. After each search, record it:
   `node campaign/bin/discover.mjs recon record <question id> --search "<the query>" --found "<name>|<url>|<kind>|<note>" ...
   --by agent --model <your model id>`. Name every employer, agency, board or list the results named, with its own
   address and a note of what the result said. Record a search that found nothing with no `--found`: the answer "no
   one new" is data too. Recording one search at a time keeps a broken run short.
5. `node campaign/bin/discover.mjs recon found`. For each new name, in this order:
   - `node hj/bin/hj.mjs source check "<name>" --website <url> --add employer|agency --write` (Plan 012: a failed or
     suspect company is not watched);
   - `node campaign/bin/discover.mjs probe <url>` to see whether the careers page publishes a sitemap and schema.org
     JobPosting;
   - one entry in `campaign/watch/careers-sites.json`: `reader: sitemap-jsonld` when `probe` found job pages, or
     `reader: browser` with a `note` saying why and which skill reads it (a script that gets an empty 202 or a check
     page is a browser site, never worked round);
   - an employer or agency already on file is left alone, and a board or list is read through the sweep's own command.
6. Nothing is applied for from a search result. A search finds an employer or a role to read; the role is fitted from
   its own posting, and the owner names what is sent.

When you add a skill, run `node campaign/bin/sync-skills.mjs`. the site registry lists skills per platform (`hj site find --platform <platform>`),
not per process, so this skill is not added there.

## What to do with the records

The names become employers and agencies to watch: a feed joins the watch tower (`site-ats-watch`), a careers site
joins `traverse`, an agency becomes a branch record and a call (`hj agency`, Plan 014 Part C). The roles a search
leads to are fitted like any other, with `found_via` naming the way in (`recon:<question>` when the line does not name
one). A source that keeps bringing roles but no reply is for the owner to keep or drop (`hj timeline report`).

## Things that trip it up

- Google honours `site:` in the HaxJobs browser; the web search tool and some other engines did not (2026-11-27).
  Use the browser, and do not mass-search: the budget and the questions are the point.
- A search returns the same agency under several names and addresses: `foundSoFar` keeps the first line, so write the
  name as the company writes it.
- A question answered by one or two searches still marks the whole question answered for `every_days`; record what
  was run, and the remaining searches wait for the next month.
- A recorded line is evidence. Do not delete one because a later search found nothing: append a new line instead.
