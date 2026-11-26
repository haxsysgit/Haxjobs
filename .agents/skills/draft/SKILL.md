---
name: draft
description: Draft the text for one scored role (screening answers, a cover note when the form has a field for one, or an outreach message) using only usable values from the applicant model, each sentence tagged with the model paths it rests on. Use after fit returns APPLY or MAYBE, or when the owner asks for a cover letter, an application answer, or a message for a specific role.
argument-hint: <app_id> [cover|answers|outreach]
---

# draft

Input: $ARGUMENTS (if your harness does not fill this in, the input is the `app_id` and
piece the owner named). With no piece named, draft `answers` for every written question on
the form; `cover` only if the form has a cover-letter field or the owner asks; plus
`outreach` if the treatment is T2.

The claim rules in `AGENTS.md` and the person's standing decisions (`paths.person_rules` in
`hax.person.json`) apply to every sentence, and so does the stop rule. Read `posting.md` and
`fit.md` in the role folder (`paths.applications/<app_id>` in `hax.person.json`) first; if
either is missing, run fit.

**Tools.** The mechanical steps use the `hj` campaign tools, never hand-written jq,
pandoc or Chrome commands. If your harness lists them as MCP tools (`mcp__hj__timeline_add`,
`mcp__hj__pack`, `mcp__hj__answer`, `mcp__hj__lint`, `mcp__hj__model_usable`, `mcp__hj__next`, `mcp__hj__site_set`, `mcp__hj__bank_add`, `mcp__hj__log_entry`,
`mcp__hj__timeline_status`), call those; otherwise run `node hj/bin/hj.mjs <command>` from the
campaign folder. When a tool refuses, it names the problem: fix that and call it again
(the stop rule still applies).

**Paths.** This skill names folders by their manifest key, not by one person's file name. All
of them are in `hax.person.json` at the campaign root: the role folder is
`paths.applications/<app_id>`, the answer bank is `paths.answer_bank`, the applicant model is
`paths.applicant_model`, and the person's standing decisions are `paths.person_rules`. Read
that file rather than assuming a name.

0. **Start with the briefing.** Call `brief` (MCP) or run `node hj/bin/hj.mjs brief` first: it
   gives who Hax works for, the model revision, roles in flight and their deadlines, today's
   inbox, questions waiting for the owner and the last handoff. Read only the role files you
   still need after that.
1. **Pick evidence.** Follow the requirement map in `fit.json` (or `fit.md`): for each top requirement,
   the detail paths fit cited. Use a small subset, the details that answer the posting's top requirements
   first, worded in the posting's terms; leave out true details that do not speak to it (person rules 12,
   `selection_policy` in `campaign/positioning/positioning.json`). Broader model depth does not mean a longer
   answer. `model_find` finds details by theme or skill; `model_get` reads one path; `model_usable` (with `type` or `theme`; a summary without) lists
   every value you may use.
1a. **Research the company before any "why us" sentence.** Read the employer's own site, newsroom or product pages, not just the advert, and name one thing it actually makes or does. A why-us answer that could be sent to any employer is not finished (owner, 2026-11-07).

2. **Write** into the role folder (`paths.applications/<app_id>`):
   - `answers.md`: one section per screening question, with the question text as its
     heading. Keep within any stated limit. The owner can paste questions in. First look
     the question up with `answer` and check the match makes sense: reuse the entry's
     `answer_sentences` and the paths they cite from the answer bank (`paths.answer_bank`), tailoring
     only the first and last sentence to the employer. If `answer` finds no match, draft from the model. Questions marked `owner_only` go under
     `## Questions for owner`.
   - `cover.md` (only when needed, see above): about 150 to 200 words in three short
     paragraphs, in the voice set by the person's standing decisions (`paths.person_rules`).
     Open with one concrete story (Vigilis is the lead evidence), mirror the posting's title early (targeting §3),
     and give one plain reason for this employer, drawn only from the posting. Never invent
     company facts.
   - `outreach.md` (T2): at most 90 words to an engineer or hiring manager, naming one
     specific project. Ask for a short conversation, not a job. No attachments.
3. **Tag** every claim-bearing sentence with the paths it rests on,
   `<!-- claims: achievement/vigilis-operations-system#embedded-agent experience/vigilis.title -->`. A sentence that
   names a technology must cite a path that uses it (lint checks). Voice samples
   (DECISIONS §6) may be used verbatim, tagged `<!-- voice -->`.
4. **Do not guess.** Anything the posting asks that the model cannot answer goes under
   `## Questions for owner` at the end of the file. A reframing that would help but is not
   in the model goes there too, as a proposed `derived` value (text, basis paths, rationale).
   Use it only once the owner approves it and it is added to the model.
5. **Lint** with `lint` and the `app_id` (command: `node hj/bin/hj.mjs lint <app_id>`). It
   checks only the outgoing text (answers, cover, outreach, cv, above "Questions for
   owner"). Fix and re-run until it passes. Warnings about `usage` (anything but `usable`) need a look, not a
   pass.
6. **Grow the bank.** For each new question, add an entry to the answer bank
   (`paths.answer_bank`), id `question/<slug>`, with its `wordings`, `answer_from: "draft"`, sentences that cite paths, autonomy `agent_drafts`,
   once the owner has seen the draft. Bump the bank's `revision` and add a `change_log` line.

Show the owner the draft text without the comments, and list their open questions. Next
step: pack.
