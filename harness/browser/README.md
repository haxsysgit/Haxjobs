# HaxJobs browser (Plan 009)

The owner's own Chrome, driven by an agent through the HaxJobs extension, the way Claude in Chrome
works: tabs in a blue group per day ("Hax: DD/MM/YYYY"), one session at a time, Stop in the owner's
hands. No dependencies.

```
agent (Hax or Claude Code)
  -> bin/hax-browser-mcp.mjs      MCP server, chrome-devtools-mcp's 24 tool names plus find, page_text, batch (Plan 012.6), compose (Plan 013.5) and credential_list / credential_request (Plan 033 UI-4; lib/tools.mjs)
       lib/server.mjs             uid map and the rules every harness gets
       lib/pipe-backend.mjs       one connection per session to the helper
  -> named pipe \\.\pipe\haxjobs-browser (Windows) or socket in the owner-only runtime folder: $XDG_RUNTIME_DIR/haxjobs/ or ~/.haxjobs/runtime/ (Linux)
  -> host/host.mjs                native helper Chrome starts: one driver at a time, upload paths
                                  checked on disk, every command logged to logs/browser/ (no values)
  -> native messaging (stdio)
  -> extension/background.js      MV3 worker: chrome.tabs, tabGroups and debugger
       extension/core.js          each tool as CDP calls, on HaxJobs group tabs only
```

For tests and scenarios there is a second bin over recorded pages, `bin/hax-browser-recorded-mcp.mjs
--pages=lab/fixtures/pages`: the same 30 tools and JSON-RPC (both bins share `lib/stdio.mjs`), reading a page index and
its accessibility trees from files instead of Chrome, with a URL that has no recording answered by a page titled "Not
recorded". `lab/fixtures/pages/from-fill.mjs` makes a page from a fill record, taking the labels and kinds only and
never a value.

| Folder | What |
|---|---|
| `extension/` | load unpacked in `chrome://extensions`; its id is fixed by the manifest key |
| `host/` | the helper, and `register.mjs` (writes `host/local/`, gitignored, plus a per-browser manifest and, on Windows, one registry key) |
| `test/` | `node --test test/*.test.mjs`; `core.chrome.test.mjs` runs a throwaway headless Chrome over a pipe, no port |

On Linux the socket and its token live in an owner-only runtime folder (`$XDG_RUNTIME_DIR/haxjobs` when the desktop
provides one, otherwise `~/.haxjobs/runtime`, mode 0700), never in the shared temp folder. On Windows the pipe keeps
its kernel name and the token sits in the same runtime folder. `HJ_BROWSER_RUNTIME_DIR` overrides the folder,
`HJ_BROWSER_PIPE`/`HJ_BROWSER_TOKEN_FILE` override the paths, and the driver reads the token at each connect. A new
helper removes a stale socket nothing answers on and listens; a helper removes its own socket and token when it exits.

On Linux, `register.mjs` writes the native messaging manifest into each browser's own config folder
(`$XDG_CONFIG_HOME/google-chrome/NativeMessagingHosts/com.haxjobs.browser.json`, and the matching `microsoft-edge`
and `BraveSoftware/Brave-Browser` folders) and an executable `host/local/host.sh` for each browser. No registry key
or admin rights are needed. On Windows it writes the manifest and `host.cmd` files into `host/local/` and one
per-user registry key.

The generated helpers set `ELECTRON_RUN_AS_NODE=1` before starting Node, so a packaged install can use its bundled
Electron binary instead of a system Node; a plain Node binary ignores the setting.

Set up once on Linux from your own terminal:

```bash
node harness/browser/host/register.mjs --dry-run
```

```bash
node harness/browser/host/register.mjs
```

Use `--browser all` (or `--browser edge`, `--browser brave`) for the other browsers. `--extension-id <id>` allows a
different fixed extension id later, such as a store copy; by default it is the id from the manifest key.

Set up once on Windows (owner's yes needed for the registry key). Run it in your own terminal (the Claude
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
  HaxJobs session; clear it to go back. Same server name `browser`, so the tools keep their names.
  On Linux it is set in `~/.config/environment.d/haxjobs.conf` (owner, 2026-11-18), read at login, so log out
  and in after changing it; on Windows it was a user environment variable. Without it Hax gets its own
  throwaway Chrome, which is what the first Linux session did.
- **Claude Code**: the `hax-browser` server in `.mcp.json` (Claude Code asks once to approve it). Undo with
`node harness/browser/host/register.mjs --unregister` and Remove in `chrome://extensions`.

Sharing and keeping it current (slice 8, 2026-11-14):

- **Two agents.** One session drives at a time. A session with no call for 2 minutes is let go (the glow
  fades and the lock frees); when another agent is waiting, after 15 seconds. An agent turned away waits and
  retries for up to 90 seconds, through an extension reload too, and the pill names it on a second line
  ("Hax, HaxJobs profile is waiting"). Helper settings for tests: `idleMs`, `idleWhenWaitedMs`, `waitingMs`,
  `tickMs` in the host config.
- **Reload without the owner.** The helper watches `extension/` and, once no agent drives, tells the extension
  to reload itself; the helper restarts with it. A change made while an agent drives waits for it to let go.
- **Hidden pages.** Chrome gives no debugger mouse input to a tab it counts as hidden (a background tab, a
  covered window). There a click goes to the element as page events, ending in a real `click()`.
- **Drills.** `node compare/drive.mjs serve` holds a session as "Claude Code" from a fresh process (the same
  server code), and `drive.mjs call <tool> '<json>'` makes one call; `quit` ends it.

Human mode (Plan 012.5, 2026-11-17). On the sites marked `bot_sensitivity: high` in the shared site registry (`hj/data/sites/registry.json`)
(LinkedIn, Indeed, Glassdoor, Totaljobs) the tools act at a person's pace, from each site's `pace` block:

- no overlay is drawn there (a page could find `<haxjobs-overlay>`); Stop is Cancel on Chrome's debugging bar;
- a click waits until Chrome can be seen, scrolls with the wheel, and moves the pointer along a curved path to a
  varied point inside the element; keys go one at a time, held, 150 ms or more apart with the odd pause;
- `fill` clicks the field and types; page scripts, the console, styles, uploads and unlisted URLs are refused, and
  Send-like buttons are left to the owner;
- every action waits a gap plus the reading time of the last snapshot; caps per hour and day, the hours (08:00 to
  22:00 in the person's saved time zone) and a break after half an hour are counted in
  `~/.haxjobs/browser/human-<date>.json`;
- a check, CAPTCHA, restriction or sign-in page stops that site for the day. `node harness/browser/bin/human.mjs
  status` shows the day; `clear <site>` is the owner's.

The tool server loads this when it starts, so a running agent session needs a restart (or `compare/drive.mjs serve`).
