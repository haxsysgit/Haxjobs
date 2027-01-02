# hj-conversation (fork)

HaxJobs' fork of `@deepseek-ai/dsh-client-ui-conversation` 0.3.0-rc.3, the browser conversation plugin
that owns the conversation assembly, hero, composer bar, attachments, quotes, slash/@ triggers and queue
(Plan 033; owner direction 2026-12-15: "take DSH's conversation/composer stack as the base for Hax,
fork the client plugin pieces we need, fit them to HaxJobs, and mount them").

- `src/` is DSH's shipped source (MIT), copied unchanged except the HaxJobs edits listed below.
- `lib/client.js` is built from it by `node build.mjs` (esbuild + `harness/dsh/bin/fork-build.mjs`).
- `lib/index.js` is the host half: DSH's `Config` schema and settings registration, loading schemastery from
  the installed DSH's app.asar (no runtime `node_modules` needed, as the retired 018.5 fork did).
- `harness/dsh/bin/fork-sync.mjs` diffs `src/` against the installed package; `surface.json` declares the line budget.

## HaxJobs edits in this fork

- **Composer (`src/client/skeleton/InputBar.tsx`, `InputBar.module.css`)**: one compact rounded box. `+` opens
  the file/image picker directly; placeholder `Message Hax` (composer) / `Ask Hax anything` (hero); the
  permission preset, plan, agent-preset, model/effort and right-hand toolbar seats and the composer
  stats/context-meter row are not drawn. DSH's draft editor, attachments rail, dock (todo, queue), keymap,
  submission/queue/stop machine, quote nodes, reference chips and command/mention triggers stay untouched.
- **Hero/workspace (`ConversationContent.tsx`, `EmptyHero.tsx`)**: the hero workspace/Local/branch/preset row
  is hidden once a workspace is known (kept only as the no-workspace recovery); DSH's preview badge and
  fish brand fallback are not drawn, leaving the `conversation.hero.brand.mark` seat for HaxJobs.
- **Copy (`locales.ts`)**: English composer placeholders changed to `Message Hax` / `Ask Hax anything`.
- **Width axis (`ConversationMainPanel.tsx`)**: the main occurrence passes no `widthControls` local component, so
  the conversation renders no drag-width handles of its own. `ConversationWidthControls.tsx` stays identical to
  upstream and unused; the adaptive column (64% of the conversation body, clamped between 680px and 880px) comes
  from CSS in `harness/dsh/haxjobs/hj-shell/app/v3/chat.css` (Plan 059 slice 3A). The rail keeps its own adjustment.

## Mount

`harness/dsh/bin/web-bundle.mjs` replaces the generated `ui-conversation` row with row id `hj-conversation`
and the relative row `../dsh-hj-conversation/lib/index.js`. The row id keeps
the `hj-*` convention; the client module id is the package name `@haxsys/dsh-hj-conversation`.
