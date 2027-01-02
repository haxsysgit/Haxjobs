---
name: strategy
description: Use when the person needs a way to get hired worked out or looked at again - at the end of setup, when they ask what they should do or how to get a job, when a strategy's review date arrives, or when what they want has changed.
---

# Strategies

A strategy is an agreed way to get this person hired. It is a contract: what Hax and the other agents will do, what the
person will do, and how everyone will know it is working. Applying to adverts is one kind. Many people are hired another
way, so start from this person and their field, never from the app's features.

**The person's message "save it as a draft" means save a draft with `strategy_save`. A plan written only in the chat,
or in a file, is not a strategy and nothing will run from it.**

## First, make the record better

Call `model_diagnose` and follow its method: find what is weak or missing in what you know about them, propose better
versions, and settle them with the person. A strategy can only be as good as the record under it. Do not start the
research while the basics are unknown: what they have done or learnt, the work they want and why, where they can work,
their right to work, and their limits (time, money, and what they have tried).

`from_the_search` in `strategy_list` is what their own applications show, counted by rule. For someone who has been
applying, start from it: settle the first one or two with them, one at a time, before the research. Each route you compare
must say which of these findings it answers, and a plan built on them says so in `why.says` with the numbers as given.

Never plan a step to learn something, or leave jobs out, over a gap they were not asked about. `strategy_save` names any such gap.

## The method, in order

1. **The field.** Search the web for how people in this work are really hired: who decides, where the work is found,
   what they look at, how long it takes, what shuts people out, what recent joiners say. Read the pages.
   Then look at the record again (`model_diagnose`): what do the people who hire here ask for that it is silent on?
   Propose those as improvements and ask, before writing.
2. **Keep your sources.** For each page you rely on, `strategy_source` with a quote copied exactly from it. Keep at
   least two. A claim with no saved source is a hunch and is called one.
3. **Compare at least three routes.** Call `strategy_starters` for the shipped shapes and the words a strategy is
   written in. At least one route you compare must not be a shipped one. Write in `notes` one line for each route:
   what it is, and why it was chosen or dropped.
4. **Write the chosen one** with `strategy_save`. The person reads every line of it, so write it to them ("you", never their
   name), in plain short words: a title of a few words, each step under ten, each thing missing in one short line.
   - `goal` and `tracks`: what they are going for.
   - `why`: the kind (research, own results or an agreed trial), how sure, and the saved sources.
   - `fit.relies_on`: each line starts with a model path, such as `project/showreel: screen scenes to send`. Say what
     is `missing`, and when it would not suit.
   - `parts`: stages in this field's own words. Each step says who does it, what starts it, the ability it uses and what
     proves it was done. Something done once, such as building a CV, starts on `agreed`; `time` repeats every week. Use an ability only if the strategy needs it. Something HaxJobs cannot do goes in
     `missing_abilities`, with the person doing it meanwhile.
     - An event proven by `look` needs a step that reads saved boards (a step on a `time` start with its boards named in
       `recipes`). If the plan reads no saved boards, prove the event with a saved `file` instead.
     - A step Hax or an agent does cannot be marked done by the person. Its `done` proof is a `record`, `mail` or `file`,
       or the step belongs to the person.
     - A step where the person picks between things carries `choices`, the answers as they would say them. The card shows
       them as buttons and you are told which one they pressed.
     - A step another step waits on in `depends_on` must have a `done` saying how it is finished and what proves it.
       Steps with no `done` can be done and forgotten, never waited on.
     - Waiting holds up **every** job, not some. When only some jobs should wait, such as those that ask for one skill,
       wait on nothing and say which jobs, and what happens to them, in the step's own label. `holds_up` in the answer to
       `strategy_save` says what a wait would stop.
     - `requirements` are extra needs beyond what the ability already declares. Give the route's needs on the strategy
       and a step's own needs on the step, each as `{ kind, ref }`: `connection` with `browser` or `mail`; `login` with
       a host; `document` with `cv` or a CV file name; `fact` with `basics` or a model path; `permission` with a
       permission row id; `approval` with an approval type; `source` with `*` or a saved recipe id; `limit` with
       `hours_per_week`, `tokens_per_week` or `runs_for_days`; `local` with `person-folder`, `model` or `app`. An
       approval is a gate at the action, never something obtained in advance. Do not invent a requirement the app cannot
       check: an unchecked one is shown missing.
     - When the app wakes you for a due step it creates that step's run and attaches it to your tools. Do not pass a run
       id and do not use the step's tools for other work. If a tool says there is no active run, stop and wait for the
       next due step. When the work is done, record the proof the step names with `strategy_prove`; the app finishes
       the run. Mail reading and contact tools need that active run.
     - No older researched plan or job search path is matched to a job. A job with no agreed plan says so: prepare
       nothing for it outside the person's own request, and suggest a plan for that kind of work. A direct owner request
       for one named role comes from the job's own button; you cannot make one yourself, and it covers that one role
       and its requirements only.
     - Each job tool belongs to the ability its contract names. Work with the tools the step's ability allows; if a tool
       refuses because the run is for another ability, do not switch tools to get round it. Timeline lines, proofs,
       contacts, mail records, model changes and task use carry the run id, and the review counts them; the person's own
       one-role requests show apart from the plans.
   - `watch-boards` (the Watchtower) is for work that is **mainly** filled from public job adverts. Where the work comes
     mainly through auditions, agents, casting, referrals, events or commissions, add no `watch-boards` step, even if
     some listings exist: the person checks those listings, or a `research` step does.
     When it does belong, find the places first: `boards_list` for what can be read, `boards_try` until what is kept is
     right for this person and what is left out is rightly left out, then `boards_save`, and name the id in the step's
     `recipes`. Tell the person two or three jobs it kept and one it left out, and why.
   - `people` or `message` belongs in it when writing to people is how this work is got, whatever kind of work it is. Leave
     both out and nobody is looked for or written to about its jobs.
   - `signs`: what would show it is working, each with the rung it leads to (a real conversation, an interview or
     trial, an offer, the job), and what a normal week or month brings.
   - `review`: a date, what would make you change it, and what would make you stop. Put every rule a count can settle
     in `review.checks` too, so it is acted on without anyone remembering it.
5. **Have it challenged.** `strategy_review` with only the id gives a brief. Start a helper with that brief and nothing
   else; the brief tells it to save its answer with `strategy_review`. An answer that is only said in a message does not
   count: check that `strategy_show` has nothing in `still_needed`, and save it yourself in the reader's words if it is
   missing, with `reader` set to `<model>, fresh context`. If it fails, change the strategy and have a
   new helper read it. If you cannot start a helper, say so and leave it a draft.
6. **Talk it through.** In the HaxJobs app, say in a sentence or two why this way suits them, then call `artifact` with
   kind `plan`, the plan id and reason `offer` for a new draft (or `result` when you have just saved or changed it), and
   stop. The plan appears as a clean card in the turn where you present it, with the real review and their decisions;
   the plan page is the deeper read through Open plan. Do not write the steps out as well, and do not draw a ```strategy
   block. Where there is no app, tell them on one screen: the goal, why this way, what you will do, what they will do,
   and how you will both know.

   A change to a plan that is running waits beside it. Save it with `strategy_save`; the old plan carries on untouched,
   and a press on "Change it" on a look back, or any earlier yes, is not the person's yes to the new words. Have a fresh
   reader read the change with `strategy_review`, then call `artifact` for the same plan with reason `decision`: the
   plan card lists what would change and has Agree. Until the change is ready it is only a line saying you are still
   working on it, so never say it is ready before. Only the person's own press of Agree puts it in place; until then the
   old plan runs and nothing new starts.
   Then read `team_review`: if a kind of work in it meets the rules there for its own agent, suggest it with `team_propose`.
7. **Their yes.** In the app it is the Agree button on the plan card: show the plan with `artifact`, or
   update it with reason `decision`, and stop; you are told when they press it.
   Where there is no app, `strategy_agree` with their words, only after they say yes to a new strategy. What they stopped
   themself, only they start again. A change to a running plan is never agreed with
   `strategy_agree`: it waits for the person's own Agree on the change. Agreeing approves no application, message or
   declaration; those still wait for them. Until that yes, do none of its steps: no CV, no look, no research for them.

## While it runs

The app starts each step when it is due and tells you what to record when it is finished. Record it with `strategy_prove`,
giving the file, page or mail that shows it, before you tell the person. The next step starts from that record and from
nothing else: an unrecorded step counts as not done, and the plan stops there without a word to anyone.

When a step makes a paper, such as a first CV, a profile or interview examples, save it with `paper_save` (a CV with
`kind: "cv"`) and name the `ref` it returns in `strategy_prove`. A paper left in the chat or written into the day's work
log is not saved for the person, and the app's own logs are not proof. If a role cannot be scored because the person has
no scoring setup, call `assess_setup` with their target titles and why; give pay only if they said it, or it stays null.

- Record a step only when it is really finished, and an event only when it has happened. The answer says what starts next.
- Say something is coming next only when that answer, or the strategy, says it will.

## Common mistakes

| Mistake | Instead |
|---|---|
| Writing the same find-and-apply plan for everyone | Put a different person in their place. If nothing changes, start again from their record and field |
| A source you did not open, or a quote from memory | Open the page, copy the words |
| Steps only a person could believe happened | Each `done` names what proves it |
| Hax's step marked done by the person | Show Hax's step with a file, mail or record, or give it to the person |
| Waiting for a step that has no `done` | Give that step a `done` with proof, or take it out of `depends_on` |
| A choice about a few jobs that every job waits for | Say in the check step which jobs wait; leave the rest free |
| An event proven by `look` with no board step | Add a step that reads saved boards, or prove it with a saved file |
| Calling a strategy failed after a quiet week | Say how much has been tried and that it is too early to tell |
| Saving a new paper in the chat or the work log | Save it with `paper_save`, then name its `ref` in `strategy_prove` |
| Agreeing it yourself because the request was clear | A draft stays a draft until they have read it |
| Treating "Change it" or an earlier yes as agreement to a change | Save the change; it waits beside the running plan for the person's own Agree on the change |

## At review

The app asks when the review date comes, when a change or stop rule is met, and when they get the job. `strategy_show`
gives `look_back`: each sign with its count, what it cost (only what was recorded), jobs it shares with another strategy,
what to suggest and why, and what earlier look backs taught.

- Say what the counts show in a line or two, then what you suggest, and show the plan artifact with `artifact` reason
  `decision`; stop there. The plan card asks them to keep going, change it, pause it or stop it, and whether what it
  showed goes into their record. In the app, change nothing before their press. After they press Change it, save the
  change with `strategy_save`: it waits beside the plan that is running. Have a fresh reader read it, then show the same
  plan artifact again with reason `decision`. The old plan carries on until they press Agree on the change, or Keep my
  plan. Where there is no app, ask them to read the change before anything new starts.
- A look back counts from the day the current version was agreed, not from an older version's days.
- Too early to tell is a real answer. Before the review date never call it failed unless its own rule says so.
- Counts come only from proof. A `mail` proof names a message in their read mail and a `file` proof a saved file: record
  those with `strategy_prove`. In the app only their own press says they did something: use the `I did this` control on a
  once-only step on the plan card or plan page, or open the plan page with `app_open` (`page: "plan"`, `id: <plan id>`)
  and ask them to mark a sign or step. Never record it for them.
- A rule in `review.checks` reads: `{"then": "change", "says": "No audition after twenty tapes", "of": "audition",
  "under": 1, "after": {"of": "tape-sent", "count": 20}}`. `then` is change or stop; `after` can also be `{"days": 30}`.
- What it showed says something about their record too: call `model_diagnose`. When you research a new way, start from
  the `learnt` lines in `strategy_list`.
