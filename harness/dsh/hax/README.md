# The Hax bundle

This is the `HaxJobs` DeepSeek Harness profile as a package in git (HaxJobs Plan 007, slices 2
and 6; the profile was called `Hax` until the owner renamed it on 2026-11-04). The profile runs `deepseek-flash` on the owner's DeepSeek account, uses the `Hax` preset
(the Creator preset's tools with the Hax persona), reads `AGENTS.md` as its only instruction
file, has the `hj` campaign tools as MCP server `hj`, and
writes one masked line per tool call to `logs/hax/`. `hj-policy` is not mounted since 2026-11-14
(owner: "remove it entirely ... for now it's in development, sandbox and policy is a blocker");
its code stays in `harness/dsh/hj-policy/` for the public release.

Because the bundle lives here, every change Creator makes to Hax is a diff Claude and the
owner can read with `git diff harness/dsh/hax`.

## What is in the bundle

| Part | What it does |
| --- | --- |
| `cordis.patch.yml` | The rows below: inserted plugins, two overrides and the `Hax` preset. |
| `persona.md` | Who Hax is, how it talks and when it stops. The human-readable sample; the preset carries the same prose. |
| `hax-activity/` | A plugin: one JSON line per tool call, masked, including any call that is refused. |
| `hax-label/` | A plugin with a browser half: the small profile label in the window's header. Its text is the row's `config.label`. |
| `snapshot.mjs` | Copies the running profile's `cordis.patch.yml` and `package.json` into `profile/`, and refuses if either holds a secret. |
| `profile/` | Written by `snapshot.mjs`. It is the profile's own settings, so changes made in the app show up in git. |

The rows, in order:

| Row | Plugin | Note |
| --- | --- | --- |
| `hax-activity` | `harness/dsh/hax/hax-activity/index.js` | Inserted first, so its `tools/pre-execute` listener wraps any later one and a refused call is still logged. Logs to `logs/hax/`. |
| `mcp-hj` | `@deepseek-ai/dsh-mcp-client` | The `hj` tools (Plan 005), run with `cwd` set to the campaign folder. |
| `mcp-browser` | `@deepseek-ai/dsh-mcp-client` | The agent's own visible Chrome. |
| `mcp-browser-owner` | `@deepseek-ai/dsh-mcp-client` | The owner's Chrome through the HaxJobs extension, when `HJ_BROWSER=owner` (Plan 009). |
| `hax-label` | `harness/dsh/hax/hax-label/index.js` | The profile label in the header. Host half publishes `config.label` to the page; the browser half (`hax-label/client.js`) draws it in `conversation.header.leading`. Added 2026-11-04. |
| `agent-default-model` | `@deepseek-ai/dsh-agent-default-model` | `deepseek-account` / `deepseek-flash`. The profile's own patch layer sits above this row, so its `reasoningEffort` wins. |
| `agent-instructions` | `@deepseek-ai/dsh-agent-instructions` | `instructionFileCandidates: [AGENTS.md]`, so `CLAUDE.md` is not read. |
| `preset-hax` | `@deepseek-ai/dsh-agent-preset` | The `Hax` preset (id `hax`, order 0): the Creator preset's tool set with the Hax persona and `AGENTS.md` as its only instruction file. It replaces the restated `standard` preset of slice 2, so it follows the mode the owner uses (reviews R1, R5, R6). It also mounts `tool-executor-ptc`, the one row Creator lacks: with it, `run_code` is the session's only direct tool and every other call happens inside the generated program (proven 6 Nov: 36 roles in two calls, 105 nested calls and no direct ones). Removing that row changes the whole tool surface, not one capability. |

Absolute paths are used for the two plugins, the MCP server and the two log folders, because
the desktop app's own working folder is not the campaign folder. This bundle is written for
this machine.

## Install

From a session in the `HaxJobs` profile, with the owner's yes:

- `plugin_manager`, `action: install_bundle`, `target: <campaign folder>/harness/dsh/hax` (on this
  machine `$HAXJOBS_ROOT/harness/dsh/hax`; on Windows it was `C:\Users\example\HJharness\...`)

It installs the package into the profile and adds it to `dsh.profile.bundles`. No other
package is installed and no build script runs. Then start a new session: existing sessions
keep the plugin revision they started with.

## Update

- Code (`hax-activity/index.js`, `hj-policy/index.js`, `hax-label/index.js` and
  `hax-label/client.js`) is loaded from this folder by absolute path, so a new session picks up
  the change with no reinstall.
- A change to `cordis.patch.yml` (a new row) needs the profile to re-read it:
  `plugin_manager`, `action: set_bundle`, `target: @local/dsh-hax`, `enabled: true`. That
  recomposes the profile live, mounts the new row, and writes no profile file. A row that is
  still not there after that needs an app restart.
- A browser half (`hax-label/client.js`) reaches the window when the Host serves the page, and
  its configured text rides the page's boot HTML. So a page loaded before the row was mounted
  has the plugin but no text: reload the window (Ctrl+R) or restart the app, then open a session.
  A plugin added to `dsh.client` that way is the normal case; nothing about it is specific to
  this bundle.
- After a DSH upgrade, re-copy
  `node_modules/@deepseek-ai/dsh-web-app/presets/cordis.patch.yml` from the installed app,
  replace the `preset-hax` plugins list with it, and re-apply the Hax persona and the two
  `instructionFileCandidates` lines. The restated tool list is pinned to DSH 0.2.1-rc.2 on
  purpose and will not pick up new tools on its own. `node harness/dsh/hax/test/` and a
  comparison with the shipped file show the difference.

## Remove

- `plugin_manager`, `action: remove_bundle`, `target: @local/dsh-hax`
- If the profile will not start, open `~/.dsh/profiles/HaxJobs/package.json` and
  remove `"@local/dsh-hax"` from `dsh.profile.bundles`. Nothing else in the profile was
  changed by the install.

## How to see the work

```bash
git diff harness/dsh/hax             # every file here, including the snapshot of the profile
node harness/dsh/hax/snapshot.mjs    # copy the profile's settings in; exit 0 clean, 1 secret, 2 wrong profile
```

- `logs/hax/YYYY-MM-DD.jsonl`: one line per tool call, from `hax-activity`.
  `ts`, `session`, `call` (the tool call id), `tool`, `input` (masked, at most 240 characters),
  `decision` (`allow` or `deny`), `ok`, then `result` (the first 200 characters of what came back,
  masked) or `error`, `ms` (the tool's time) and `gap_ms` (the time since the same session's
  previous call ended: the model deciding what to do next; absent on a session's first call).
  Added 2026-11-14 (owner: "add better descriptive and traceable logs").
- The whole session, every message and full tool output: DSH keeps it in
  `~/.dsh/sessions/<workspace>/<session>/session.v4.jsonl.zstd`, and the app shows it in the
  Trajectory tab (turns, steps, timing, each call's input and output) and exports it with `/export`.
  A line's `session` and `call` find the same call there.
- `logs/policy/`: `hj-policy`'s decisions up to 2026-11-14. No new lines since it was unmounted.

To read a day:

```bash
Get-Content logs/hax/2026-11-14.jsonl | ConvertFrom-Json | Format-Table ts, tool, ok, ms, gap_ms, result
```

## Tests

```bash
node --test "harness/dsh/hax/hax-activity/test/*.test.mjs" "harness/dsh/hax/test/*.test.mjs"
```

Pass a folder rather than a file pattern only if your Node build expands folders; the build
on this machine does not, so the patterns above are used.

## Limits worth knowing

- `failOnStartupError: true` on the `hj` MCP row means a broken `hj` server stops the session
  instead of letting the model work without the tools. If that leaves the profile unusable,
  use the removal step above.
- `hax-activity` writes with a synchronous append inside `try`/`catch`. A failed write is
  dropped, never raised, so logging cannot fail a tool call.
- `hax-label` takes the header's one leading seat (`conversation.header.leading`, a single
  slot that renders before any session exists, including the blank new-session screen). The
  seat is empty in this profile, so nothing is displaced; a second plugin that wanted the same
  seat would collide with the label. Its text is the row's `config.label` and is drawn only
  when the Host published it, so a missing config shows no label rather than an invented one.
- The profile is `~/.dsh/profiles/HaxJobs`. The agent inside it is Hax, the preset
  picked in the mode selector. `snapshot.mjs` refuses any folder whose name is not `HaxJobs`.
