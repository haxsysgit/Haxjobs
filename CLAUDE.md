# HaxJobs (Claude Code)

Imports the repository rules in `AGENTS.md`. This file holds only Claude Code notes.

@AGENTS.md

If anything here seems to contradict `AGENTS.md`, `AGENTS.md` wins and the conflict is a bug to report.

## Claude Code notes

- Record the model you are running as when a record asks for it; never invent a model id.
- Shipped Hax skills live in `skills/`. Developer skills live in `.agents/skills/`; `.claude/skills/` is their synced copy, made by `node campaign/bin/sync-skills.mjs`.
- The public repository carries no real campaign data or secrets. Do not work round a refusal or hook.
