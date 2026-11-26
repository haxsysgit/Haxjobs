---
name: site-indeed-browse
description: Find and read jobs on Indeed UK in the owner's signed-in Chrome at a human pace, read-only. Use when searching Indeed for roles, reading an Indeed posting, or checking an employer found on Indeed. Never applies, saves or messages.
metadata:
  site: uk.indeed.com
  platform: indeed
  kind: job_board
  process: browse
  bot_sensitivity: high
  version: 2
  browser: HaxJobs extension in human mode (Plan 012.5, from 2026-11-17); Claude in Chrome only if the owner asks
  proven:
    - date: 2026-11-17
      run: human mode through the extension (Plan 012.5 S5), owner watching; "AI Engineer" in London searched, two postings read, 0 checks
    - date: 2026-11-04
      run: supervised DeepSeek read (Plan 006, test6a3) in the owner's Chrome, 5 postings and page 2, 0 checks, 69 s
    - date: 2026-11-01
      run: Cloudflare "Verify you are human" on a second posting tab; stopped for the owner
---

# Indeed: browse like a person

Indeed is bot-sensitive (Cloudflare checks). The owner allowed read-only discovery in their signed-in Chrome at a
human pace (AGENTS.md, Sending). Saving, applying, messaging and job alerts each need the owner's yes.

## When to use

- A search for roles on Indeed, or a posting link (`uk.indeed.com/viewjob?jk=...`, `to.indeed.com/...`).
- **Search with the Indeed connector first** wherever it is loaded (`search_jobs`, `get_job_details`; Claude Code has it
  too). No browser, no pace, no check page, and a dozen searches take seconds (2026-11-22: six searches and six full
  adverts in one step, against about 25 minutes for five adverts in the browser). Search the engineering titles of
  targeting §3 first, then the stepping-stone families. Use the browser only for what the connector lacks (the
  newest-first list, the "Apply" target).

## Human mode (Plan 012.5)

From 2026-11-17 Indeed is driven through the HaxJobs extension (`hax-browser` tools in Claude Code, `browser` tools
in Hax). On indeed.com the tools put human mode on by themselves:
- the pace from the registry's `pace` block for indeed (gaps of 0.5 to 2 s, reading time, caps per hour and day,
  08:00 to 22:00 UK time, a 5-minute break after 30 minutes);
- typing key by key, a curved pointer path, wheel scrolling, and no overlay;
- a stop for the day at any check page.

Work with that, not round it:
- Read with `take_snapshot`. A page script may only read (it runs in an isolated world); one that clicks, types,
  fetches or logs is refused. Upload and drag are refused: the owner uploads files on these sites.
- Open directly only the URLs the pace block lists: the home page, a search (`/jobs?...` or `/q-...-jobs.html`) and
  `myjobs.indeed.com`. Reach a posting by clicking its card.
- Chrome has to be on screen (it may share the screen with another window). A minimised window, a locked screen or a
  display that has gone to sleep counts as hidden, and a click then waits and gives up. Ask the owner to bring
  Chrome back; never fall back to another browser to get round it.
- A refusal that names a cap, the hours or a break is final for that window of time. Say so and stop.
- `node harness/browser/bin/human.mjs status` shows the day's counts.

## Procedure

1. One new page in the day's HaxJobs tab group. Never a second Indeed tab at the same time: the 2026-11-01 check came
   on a second tab.
2. Search by URL, never by typing personal data: `https://uk.indeed.com/jobs?q=AI+Engineer&l=London` (proven
   2026-11-17). Search terms from targeting §3 and the stepping-stone families. `&fromage=3` (last three days) and
   `&sort=date` are standard Indeed parameters not yet tried here.
3. Read the results with `take_snapshot`. Each card has `heading "full details of <title>"` with a
   `button "full details of <title>"` beside it, labels such as "Easily apply", "Urgently needed" and
   "Top-rated employer", and `button "Save job Toggle"` and `button "Not interested"`. Never click those two.
4. Open a posting by clicking its `button "full details of <title>"`. It opens in `region "Job Post Details"` on the
   same page, with `button "Return to Search Result"`, the title, and the company as
   `link "<company> (opens in a new tab)"`. Read the region in full before the next click. Take uids from the latest
   snapshot only: the list re-renders.
5. Note for each: title, company, location, pay if shown, hours, key requirements, any right-to-work wording, and
   whether it is the employer's own listing or an agency's (agency = treatment T4).
6. Next page: click "Next" or the page number. Ten to twenty postings a session is plenty; the caps are higher, the
   habit is lower.
7. Close the page.

## Stop signs

- A CAPTCHA, "Just a moment...", "Verify you are human" or any check (AGENTS.md, Sending): human mode stops the site for the day by itself.
  Touch nothing; in a supervised run say in one line what is on screen and wait. Never solve it.
  `node harness/browser/bin/human.mjs clear indeed` lifts the stop only on the owner's word, after they cleared it.
- A sign-in or password prompt: stop; the owner signs in.

## Pitfalls

- Smooth scrolling kept the list moving after the wheel step, and on 2026-11-17 a click landed on the card below
  (card 31 for 30). The extension now aims once the list stops and re-aims before the press; still check the region's
  heading names the role you meant.
- Opening a posting changes the URL; human mode counts the search once per words and place, not once per posting.
- The company link opens a new tab: do not click it while browsing, because a second Indeed tab is the known trigger.
- `to.indeed.com` short links redirect to the posting; let them.
- Sponsored results repeat; skip duplicates.
- Many London "AI Engineer" listings are agencies hiding the client (2026-11-17: "Information Tech Consultants");
  record them as agency roles.

## Safety

- Read only: never click Apply, Save, Not interested, Message, Follow or job alerts; never type into the page beyond
  the search URL.
- One tab, human pace, a modest number of postings per session.
