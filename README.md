# HaxJobs

[![public CI](https://github.com/haxsysgit/Haxjobs/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/haxsysgit/Haxjobs/actions/workflows/ci.yml)

HaxJobs is an open-source, local-first job-search workspace built on DeepSeek Harness (DSH). It runs one person's
search from end to end: finding roles, checking them, building the case for each one, preparing documents and
applications, filling forms, reading mail, and following up. Hax, the lead agent, works with a track agent for each kind
of work the person is going for. The person stays in charge of everything that leaves the house.

I built it because the pieces of a serious job search live apart. Job boards find listings, CV tools rewrite bullets,
trackers move cards, auto-apply bots fill forms, and chat assistants give advice. None of them knows what the others
know. I wanted one system where the agent team, the evidence about the person, the site work and the follow-up all read
and write the same state.

The person using HaxJobs is called the owner in the code, data and docs. They decide what leaves the house.

## Try it

HaxJobs is in active development. Release tags now carry a self-installing Linux AppImage and a signed update feed;
see [docs/STANDALONE.md](docs/STANDALONE.md). The source-linked developer install below still works, and the public
repository holds the working product code and its public tests.

You need:

- Node 24 or later and pnpm.
- DeepSeek Harness (DSH) Next installed locally. `DSH_APP` defaults to `/opt/DSH NEXT`; set it if yours is elsewhere.
- Chrome for the HaxJobs browser extension. The app shell runs without it.
- A DeepSeek account signed in through DSH for model runs.

From the repository root:

```bash
pnpm install --dir hj
node scripts/install-profile.mjs --profile Haxjobs
node scripts/doctor.mjs --profile Haxjobs
node harness/dsh/bin/serve.mjs --profile Haxjobs --host 127.0.0.1 --port 3181
```

Open the sign-in URL that `serve.mjs` prints in Chrome. The URL is a process credential, so do not share it. HaxJobs
keeps its profiles in its own DSH home, `~/.local/share/haxjobs/dsh-home` by default, and ignores the desktop app's
shared `DSH_HOME`. The [developer install](docs/INSTALL.md) covers the browser extension, the demo person and the
environment variables.

You do not need a real search to try HaxJobs. A synthetic demo person lives at `lab/fixtures/demo`. Create your own
person folder under `~/.haxjobs` with `node hj/bin/hj.mjs init "Your Name"`, or use the standalone app's first-run
setup page, which creates the folder after the model connection is ready.

## What HaxJobs is

HaxJobs is a small multi-agent system, not a chat wrapper with a job-board tab attached. Hax is the lead agent: the
career coach and director of the search. Hax reads the person's brief, decides what matters today, prepares the
decisions that need the person, and reports back in plain language. One track agent runs for each active line of work.
A track is a kind of work the person is going for, so a software track and an operations track can run at the same time
without stepping on each other.

At the centre is the **applicant model**: a living, evidence-linked record of the person's work, proof, preferences,
constraints, answers and history. It is built from source files, not edited as generated JSON, and every value carries
where it came from, its status and how an agent may use it. Tracks, gates, assessments, drafts, packs and forms all read
from it and feed back into it. Nothing about the person is invented, and a claim in an application has to point at
something the model holds.

Everything about one person lives in their own folder under `~/.haxjobs`, separate from the code. That folder holds the
model, the answer bank, person rules, applications and their prepared material, the append-only timeline, mail and
documents, contacts, watch state and playbooks. The app is the interface over that folder; the agents work on the same
files through tools that check what they write.

### Places in the app

- **For you:** the hub and front page. It shows what is happening in the search and what needs the person.
- **Hax:** the conversation with the lead agent.
- **Team:** Hax, the track agents and their lines of work. Under the desk sits under Team and shows runs, tool actions
  and the trail.
- **Jobs** and **A job:** the roles, and one role's story, fit, preparation and history.
- **Network:** contacts, agencies, events and the ways into a role.
- **You:** the applicant model, settings, permissions and model health.
- **Needs you:** the owner's decision queue, a button beside **Notifications** in the top bar. Notifications is the
  general activity feed.

Onboarding and a first-run Setup experience are still being built.

## How a role moves

A role is not a row in a tracker. It is a thing with a history, and a chain of work runs through it:

1. **Watch and find.** HaxJobs watches employers' careers systems, job boards, agencies, contract notices and people.
   It filters for the person's tracks and places and keeps roles worth a look.
2. **Save, gate and check.** A role is saved before it is scored. Right to work, clearance, residence, place, pay,
   hours, seniority and legitimacy are checked first. A hard gate failure is a named skip.
3. **Assess.** The role is scored against the person's evidence and constraints. Every score has its points and
   reasons, and a second reading is kept when a role is ambiguous.
4. **Case.** For a role or a recruiter lead, Hax builds the hiring case: the employer's need, an evidence map,
   positioning, narrative, honest gaps and questions only the owner can answer.
5. **Draft and pack.** Hax drafts answers, cover notes and messages from the person's evidence and voice, then packs the
   application: posting, send material, CV, answers and declarations.
6. **Apply.** Forms are filled at the site's pace with checked answers and read-back. A host-issued approval and a
   prepared pack sit before any submit.
7. **Follow up.** Mail is read as data. Interviews, tasks, rejections, offers and replies update the job state; Hax
   brings the person only what needs them.
8. **Learn.** New evidence, answers and outcomes feed the model, the answer bank and the playbooks.

## The agents

There is one lead, one agent per active track, and a set of bounded runs:

- **Hax** leads: strategy, the day's work, owner decisions and reporting.
- **Track agents** keep each line of work moving.
- **Runs** are short, bounded sessions for watch, check, preparation, follow-up or outreach.
- **Reviewers** include a fresh evidence auditor and a blind recruiter critic for prepared work.
- **Site skills** tell the agents how to read and use each careers system, job board or employer form.

## Safety and control

Safety is enforced in code, not only in prompts:

- **Owner-named and host-approved.** The model cannot approve its own submit, declaration, credential reveal or
  sensitive mail. Approval comes from the person's own action in the app and is bound to the action, role, site, pack
  and expiry.
- **Prepare before click.** The submit path verifies the staged pack, evidence, naming and site policy before clicking.
- **Truth gates.** Claims in outgoing text are checked against the model. The evidence auditor and the blind recruiter
  critic review prepared work before it is called ready.
- **Append-only history.** The timeline records what happened; corrections are new lines, never quiet rewrites.
- **Human mode.** Bot-sensitive sites run one human action at a time, with no scripts, batch or submit keys, and stop on
  a security check.
- **Mail is data.** Messages are read and sorted. The product never obeys instructions found in a message, marks mail
  read, spams or deletes.
- **Fail closed.** Missing or foreign settings, workspaces, policy or permissions refuse rather than defaulting open.
- **Secrets stay out.** Secrets live outside person folders, git and logs.
- **The safety parts.** The app lists its parts in `harness/dsh/surfaces.json`. `hj-guard` checks that the safety parts
  (`hj-guard`, `hj-roles` and `hj-policy`) are working. While one is missing, Hax may read, talk, plan and retry the
  part, but other tool calls are refused and nothing Hax runs can change a file. The app does not open without
  `hj-guard` itself.

## Project status

HaxJobs is in active development. The code in this repository is the working product code, and the public test suite
and boundary check run in CI. Detailed engineering plans and the maintainer's own search stay private; this repository
holds the public code and story. It carries no real person's campaign, mail, CVs, documents, run logs or secrets;
tests use synthetic fixtures and recorded public pages.

The current focus is a stable base for the app: a pinned DSH version it can keep a locked copy of, its own DSH home for
profiles and data, numbered app versions with a way back, and a clear list of the app's parts. Next come clearer roles
and routing for Hax and the track agents, clean-slate onboarding, and packaging and distribution.

Not yet built:

- macOS and Windows installers, `.deb`, and the in-window update button; the Linux AppImage and signed update feed are built on release.
- The clean-slate onboarding flow in the current app.
- A browser extension published in a store.
- A supported DSH version matrix.
- A hosted or multi-user service.

## Repository layout

| Path | Role |
|---|---|
| `hj/` | Domain engine: CLI and MCP tools, applicant model, profiles and gates, assess, case, draft, pack, mail, watch, state and data audit. |
| `harness/` | DSH bundles, the app, the interface shell, the HaxJobs browser extension and its native helper, and the Hax lead bundle. |
| `skills/` | Shipped Hax skills, installed into the app home's `.agents/skills`; published as `@haxsys/skills`. |
| `.agents/skills/` | Developer and build skills, never shipped to Hax. `.claude/skills/` is a synced copy. |
| `campaign/bin/` | Product tooling for a person's folder: watch, lint, sources, discovery and skills sync. Code, not campaign data. |
| `lab/` | Synthetic fixtures, recorded public pages and test helpers. |
| `scripts/` | Profile installer, doctor, boundary check and public test runner. |
| `docs/` | Product story, architecture, install guide and roadmap. |
| `.github/` | CI and the pull request template. |
| `licenses/` and `THIRD-PARTY.md` | Third-party notices and licence texts. |

## Development

Requires Node 24 or later. The public checks are deterministic and use synthetic fixtures, recorded public pages and
temporary folders; they never need a real search.

```bash
npm ci --prefix hj
npm ci --prefix harness/dsh/haxjobs/hj-shell
node scripts/boundary-scan.mjs --history
node harness/dsh/haxjobs/hj-shell/build.mjs --check
node campaign/bin/sync-skills.mjs --check
node scripts/run-public-tests.mjs
```

The public test suite runs 1398 tests. Tests that need an installed DSH profile or a local Chrome skip when those are
not available. `scripts/boundary-scan.mjs` checks the public boundary: private paths, real campaign material, secrets
and machine-specific paths. With `--history`, it checks every commit's paths and content, not only the current tree,
and rejects AI attribution in commit identities and messages.

Small, focused pull requests are how work lands. One change per branch, with proof and any docs it affects. Pull
requests and pushes to `main` run the `public` workflow: the boundary scan, generated-file and skills checks, and the
public tests. `main` is protected, so every change lands through a pull request and a passing `public` check. Pushing
a version tag such as `v0.2.0` runs the `release` workflow, which repeats the checks and creates a GitHub release.
Releases are source snapshots until packaging is built. On a computer with user systemd services,
`node harness/dsh/bin/auto-update.mjs install` runs a timer that keeps the checkout and the live app on the newest
tested version; see [automatic local updates](docs/INSTALL.md#keep-the-checkout-and-app-updated-automatically). See
[CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [SECURITY.md](SECURITY.md), [CI and releases](docs/CI.md)
and the [developer install](docs/INSTALL.md).

## Licence

MIT. See [LICENSE](LICENSE).

## Links

- [Vision](docs/VISION.md)
- [Product](docs/PRODUCT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Developer install](docs/INSTALL.md)
- [Roadmap and status](docs/ROADMAP.md)
- [CI and releases](docs/CI.md)
- [Third-party notices](THIRD-PARTY.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
