# Roadmap and current status

HaxJobs is an open-source, local-first job-search workspace built on DeepSeek Harness (DSH). The public repository holds
the working product code and its public story. Detailed engineering plans and the maintainer's own search stay private.

## Now: a stable base

HaxJobs is in active development. The current work is a stable base for the app:

- HaxJobs runs as a DSH application with its own app bundle and profile home. It can keep a locked copy of its pinned
  DSH and keep numbered app versions with a way back.
- Its profiles and DSH data live in HaxJobs' own home, separate from the desktop app's shared DSH home.
- It can keep numbered app versions and go back when an update fails.
- The app lists its parts in `harness/dsh/surfaces.json`. A guard limits Hax when a safety part is missing.
- The current app surface is For you, Hax, Team (with Under the desk), Jobs and A job, Network, You, and Needs you
  beside Notifications.
- The public test suite and boundary check run in CI. The code here is the working product code, not a stale export.

Clean-slate onboarding is still being built. Until it is ready, a person folder can be created and inspected through the
CLI, and the synthetic demo person shows the shape of a populated folder.

## Next

1. **Hax's roles and routing.** Clearer roles and handoffs for Hax and the track agents, so work moves through the
   search with less friction.
2. **Clean-slate onboarding and a growing model.** A new person can start in the app, answer Hax's questions with their
   documents, and see their model grow through small cards in the places where they work.
3. **Packaging and distribution.** A standalone HaxJobs desktop app with its own shell and installers, independent of
   the DSH Next desktop app, and public npm packages under `@haxjobs/*` published from GitHub Actions. Packaging starts
   with npm and the developer install, across Linux, macOS and Windows.

## What is not being built yet

- A hosted or multi-user service. HaxJobs is local-first.
- Mass applications or unattended sends. The product prepares; the person names and approves what leaves.
- A marketing site or launch campaign. The repository is where the product lives; a site can come later.
- Real campaign data in this repository. Never.

## How to follow

Watch this repository, its pull requests and releases. The story starts in [README.md](../README.md) and
[VISION.md](VISION.md). Contributions follow [CONTRIBUTING.md](../CONTRIBUTING.md) and [AGENTS.md](../AGENTS.md).
