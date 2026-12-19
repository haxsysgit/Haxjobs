---
name: site-github-joblist-watch
description: Read job lists kept on GitHub (SimplifyJobs New-Grad-Positions and similar READMEs) for UK graduate and junior software, AI and data roles. Use when looking for new-grad roles beyond the watch tower's boards, or when the owner mentions such a list.
metadata:
  site: github.com
  platform: github_job_list
  kind: job_list
  process: watch
  bot_sensitivity: low
  version: 1
  proven:
    - date: 2026-11-05
      run: SimplifyJobs/New-Grad-Positions, 152 UK rows (Databricks, Ocado, Sierra, RELX, Palantir, Graphcore)
---

# GitHub job lists

These are lists, not employers: each row links to the employer's own form. A good row is a lead; score
it with assess from the employer's posting, never from the list.

## Lists worth reading

| List | Use |
|---|---|
| `SimplifyJobs/New-Grad-Positions` (branch `dev`) | Yes. About 150 UK rows on 2026-11-05, updated several times a day; sections for software, AI and data |
| `speedyapply/2026-AI-College-Jobs`, `speedyapply/2026-SWE-College-Jobs` | Rarely: one to three UK rows |
| The internship lists in `campaign/sites/sources/legacy-haxjobs/Internship Job Boards 2026.txt` | No: US-centred and for interns (the watch tower drops "intern") |

## Procedure

1. Fetch the raw README: `https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/README.md`.
2. The roles are HTML tables: split on `<tr>`, then on `<td`; strip tags. Columns: company, role,
   location, application link, age. A company cell of `↳` means "same company as the row above".
3. Keep rows whose location says London, United Kingdom or UK. Drop titles the watch tower's
   `title_exclude` would drop.
4. Rows marked closed (a lock, or no link) are gone. A fire emoji marks a well-known company; it says
   nothing about the assessment.
5. Check each kept row's company against `campaign/watch/sources.json` and the timeline, so the same role
   is not reported twice. Report the rest with company, role, age and link; follow the link to score.

## Pitfalls

- The table HTML changes now and then; if the split finds no rows, read the file and adjust.
- Ages are relative ("2d", "1mo"); convert to dates the day you read them.
- Some links go through Simplify's own site first; prefer the employer's own posting URL for assess.

## Safety

- Public GitHub files; no sign-in. One fetch per run.
