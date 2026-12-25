# HaxJobs extension permissions

The extension does one job: let Hax work in the tabs of the day's HaxJobs tab group, one session at a time, while the
owner watches. Each permission maps to a visible feature; nothing is requested for future use.

| Permission | Why it is needed |
|---|---|
| `debugger` | Reads the page snapshot and drives clicks, typing, scrolling and file uploads in the HaxJobs tab group. Chrome shows the debugging banner while it is attached. |
| `tabs` | Finds the day's HaxJobs tab group, reads the tab URL and title, opens or closes a tab the agent is allowed to use, and switches to it. |
| `tabGroups` | Finds and names the HaxJobs group for today, so the helper acts only in that group and never in the owner's other tabs. |
| `storage` | Session-only bookkeeping for a pending credential prompt window, so a restarted service worker can match its result or closure. No passwords are stored here. |
| `nativeMessaging` | Talks to the local HaxJobs helper over the native messaging host. The helper holds the pipe, token and upload roots. |
| `alarms` | Keeps the helper connection alive through Chrome's service-worker idle timer. |
| `<all_urls>` host permission | The agent must read and fill employer career sites and job boards that the owner opens. Host access is limited at runtime to the HaxJobs tab group; the helper and human-mode registry enforce the site rules. |

Not requested: `scripting` (human mode no longer runs page scripts), `cookies`, `history`, `downloads`, `identity`,
`webRequest`, `offscreen`. `evaluate_script` is refused outright on high-sensitivity sites in human mode.
