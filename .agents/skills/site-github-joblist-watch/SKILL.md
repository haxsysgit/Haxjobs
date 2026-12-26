---
name: site-github-joblist-watch
description: Read job lists kept on GitHub (SimplifyJobs New-Grad-Positions and similar READMEs) for graduate and junior roles in the person's places. Use when looking for new-grad roles beyond the watch tower's boards, or when the owner mentions such a list.
metadata:
  site: github.com
  platform: github_job_list
  kind: job_list
  process: watch
  bot_sensitivity: low
  version: 1
  proven:
    - date: 2026-11-05
      run: SimplifyJobs/New-Grad-Positions, rows in the person's places
---

# GitHub job lists

These are lists, not employers: each row links to the employer's own form. A good row is a lead; score
it with assess from the employer's posting, never from the list.

## Lists worth reading

| List | Use |
|---|---|
| `SimplifyJobs/New-Grad-Positions` (branch `dev`) | Yes. Several hundred rows, updated several times a day; filter to the person's places and the software, AI and data sections |
| `speedyapply/2026-AI-College-Jobs`, `speedyapply/2026-SWE-College-Jobs` | A few rows in the person's places |
| Local internship lists in the person's campaign | No: usually intern-only (the watch tower drops "intern") |

## Procedure

1. Fetch the raw README: `https://raw.githubusercontent.com/SimplifyJobs/New-Grad-Positions/dev/README.md`.
2. The roles are HTML tables: split on `<tr>`, then on `<td`; strip tags. Columns: company, role,
   location, application link, age. A company cell of `↳` means "same company as the row above".
3. Keep rows whose location is in the person's saved country and places, using the same place filter as the watch
   tower. Drop titles the watch tower's `title_exclude` would drop. Do not assume London or the United Kingdom.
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
