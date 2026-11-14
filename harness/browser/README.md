# HaxJobs browser (Plan 009)

The owner's own Chrome, driven by an agent through the HaxJobs extension, the way Claude in Chrome
works: tabs in a blue group per day ("Hax: DD/MM/YYYY"), one session at a time, Stop in the owner's
hands. No dependencies.

```
agent (Hax or Claude Code)
  -> bin/hax-browser-mcp.mjs      MCP server, chrome-devtools-mcp's 24 tool names (lib/tools.mjs)
       lib/server.mjs             uid map and the rules every harness gets
       lib/pipe-backend.mjs       one connection per session to the helper
  -> named pipe \\.\pipe\haxjobs-browser
  -> host/host.mjs                native helper Chrome starts: one driver at a time, upload paths
                                  checked on disk, every command logged to logs/browser/ (no values)
  -> native messaging (stdio)
  -> extension/background.js      MV3 worker: chrome.tabs, tabGroups and debugger
       extension/core.js          each tool as CDP calls, on HaxJobs group tabs only
```

| Folder | What |
|---|---|
| `extension/` | load unpacked in `chrome://extensions`; its id is fixed by the manifest key |
| `host/` | the helper, and `register.mjs` (writes `host/local/`, gitignored, and one per-user registry key) |
| `test/` | `node --test test/*.test.mjs`; `core.chrome.test.mjs` runs a throwaway headless Chrome over a pipe, no port |

Set up once (owner's yes needed for the registry key). Run it in your own terminal (the Claude
desktop app's Terminal panel is fine), not from an agent's shell inside the desktop app: that app is
a packaged Windows app, so a registry key written from inside it lands in the app's private copy of
the registry, which Chrome never reads ("Specified native messaging host not found", 2026-11-12).

```bash
node harness/browser/host/register.mjs --dry-run
```

```bash
node harness/browser/host/register.mjs
```

Then Developer mode on, Load unpacked, `harness/browser/extension`.

Edge and Brave (slice 6) run the same extension, with the same id. Register each with
`--browser edge`, `--browser brave` or `--browser all`, and load the extension in `edge://extensions`
or `brave://extensions`. Each browser's helper opens its own pipe (`haxjobs-browser`, `-edge`,
`-brave`), so a forgotten Edge in the background never holds Chrome's lock. The tool server picks the
browser with `--browser=edge` or the user variable `HJ_BROWSER_APP` (Chrome when unset); Hax's row
passes `HJ_BROWSER_APP` through, so it changes with a new HaxJobs session.

Which harness uses it:

- **Hax** (the HaxJobs DSH profile): the bundle's `mcp-browser-owner` row, mounted only when the user
  variable `HJ_BROWSER` is `owner` (then the harness browser row steps aside). Set it, then start a new
  HaxJobs session; clear it to go back. Same server name `browser`, so every `hj-policy` rule applies.
- **Claude Code**: the `hax-browser` server in `.mcp.json` (Claude Code asks once to approve it). Undo with
`node harness/browser/host/register.mjs --unregister` and Remove in `chrome://extensions`.
