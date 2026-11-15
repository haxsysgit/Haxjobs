# profile-watch

A general watcher for a DeepSeek Harness profile that is under construction. A profile is composed
once, at start, so while you are building one (its patch, its bundles, its plugin sources, its
presets) nothing tells you which save needs a window reload, which needs a restart, which needs a
new session, and which is already live. This plugin watches, applies what it can, and says the rest.

It has nothing to do with any particular profile or agent: every path comes from `profileContext` and
the profile's own installed bundles, so the same package works in any profile and the row names no
profile, bundle or preset. Install it wherever you are building.

## What it watches

- every file of each installed bundle that lives in a folder on this machine (a `link:` install),
  enumerated once at start: `*.js`, `*.mjs`, `*.cjs`, `*.yml`, `*.yaml`, `*.json`, minus
  `node_modules`, `.git`, `logs`, `state`, `test` and editor droppings
- the profile's own `cordis.patch.yml`, its `package.json` and `~/.dsh/cordis.patch.yml`: watched
  only to know a save happened, because HMR already reconciles those three itself

It never watches its own package folder: editing this plugin needs a restart to load the new code,
and reconciling itself mid-operation is not worth the risk. A file created after start is picked up
when the patch that mounts it is saved, or at the next start.

## How a save is applied

Each watched file is registered with `hmr.watchConfig(path, refresh)`. That matters: HMR runs its
refresh inside the transaction `reconcileProfile` requires, so the plugin calls the reconciler
directly and is serialised with every other reload path. (Registering a watcher, or a timer, of its
own and calling `runExclusive` fails: the transaction marker is an `AsyncLocalStorage` that any
watcher created inside one passes to its callbacks, which is why the first version of this plugin
was refused as a nested transaction.)

A save acts only when the file's modification time moved. HMR reports every registered file once,
just for existing, so without that check each start would publish a notice for files nobody touched.

The result decides the notice:

| What the change needs | Notice |
| --- | --- |
| nothing (plugin code the reconciler replaced, or a client file) | none, logged as `applied` |
| a window reload (any patch change: rows, presets, injected page state) | **Page stale**, with reload and dismiss |
| a restart (`restartReason`, or modules the reconciler could not replace) | **Restart needed**, with where to do it and dismiss |
| a new session (a preset row changed) | **New session**, with leave it |
| nothing applied (the patch does not compose) | **Not applied**, with the error line |

The notice is a small pill in the conversation header's own utilities seat: the list beside the
session title, in the same header block as the Chat and Trajectory tabs. It appears only while
something is pending, so a clean profile looks exactly as it did before the plugin was installed. It
opens a menu below the pill with the title, one grey line naming the file and when it was noticed,
and the actions, styled as the harness's own menu card, and it closes on a click outside it or on
Escape. It stays until it is acted on; nothing disappears on a timer and nothing reloads by itself:
the seat this half renders in cannot see the composer, so an automatic reload could throw away a
half-written message.

Restarting the app is not something the page can do on DSH NEXT, and the card says so instead of
offering a button that cannot work. The desktop host owns restarts: the old shell route
`POST /api/desktop/restart` is gone, the shell's own restart is a command on its `dsh-app:` window
that the page has no bridge to, and the Host's market endpoint `/dsh-market/api/v1/restart` is
mounted with `allowRestart: false` and reports `managedBy: desktop-host`. The card therefore says
"Quit and Restart from the tray menu", which is where that control lives.

The tab row itself is not an extension point: the conversation package renders Chat and Trajectory
from its registered views, so a plugin cannot append a control after them. The utilities seat is the
nearest seat that is in the same header block, and it is the one the shipped utilities use.
Both parts are styled from the harness's own tokens, with a 160 ms slide-and-fade for the panel and a
pulse on the dot for the two states worth noticing; reduced-motion turns both off.

## Settings

`<profile>/.profile-watch/settings.json`, written by the panel's checkbox:

```json
{ "autoReload": false, "delaySeconds": 5 }
```

The row's `config` supplies the defaults (`autoReload`, `delaySeconds`); the file wins once it
exists. Delete the file to return to the defaults.

## Routes

Same origin, loopback only:

- `GET /profile-watch/state` - the current notice, its history, and the settings in force
- `POST /profile-watch/settings` `{ autoReload }` - save the toggle
- `POST /profile-watch/consumed` `{ seq }` - the browser acted on this notice

## Install

From a session in the target profile:

- `plugin_manager`, `action: install_bundle`, `target: C:\Users\example\HJharness\harness\dsh\profile-watch`

Then restart the app once: a freshly installed plugin activates on install, but its browser half
only reaches the window when the Host serves the page. Removing it is `remove_bundle` with
`@local/dsh-profile-watch`; nothing else in the profile is touched.

## Update

The Host half is loaded from this folder by path, so an edit is picked up by the reconciler while
the plugin is running (that is what the plugin is for). An edit to the *failed* plugin is not: a
plugin that never activated is not re-imported until the app restarts. An edit to the browser half
is live through client HMR. A change to `cordis.patch.yml` here needs `set_bundle` with
`@local/dsh-profile-watch` (enabled), then a window reload.

## Tests

```bash
node --test "harness/dsh/profile-watch/test/*.test.mjs"
```

The Host tests save real files in a throwaway profile whose bundle is linked from a real folder, and
call the registered refresh the way HMR does (inside a transaction), so the registration, the
timestamp check, the reconciler call and the state route are exercised rather than mocked; the
Client tests load the browser bundle against a stub `window` and render every notice kind.

## Limits worth knowing

- The browser half reaches a window when that window boots. A window already open when the plugin is
  installed keeps running without it until it is reloaded, and nothing appears in the Host log for the
  card in that case, which is why the browser half reports `loaded`, `registered`, `shown` and
  `hidden` to `POST /profile-watch/client` and the Host writes them to its log.
- The app's own page is served only to its own window: every other request to its address, including
  this plugin's routes, is refused with 403 (with or without an `Origin` header), and so is the
  desktop shell's renderer-reload route. Reading that page from outside is not a supported route; the
  report is.
- `profileContext.startedBundles` is the list the process started with, so a bundle installed while
  the app is running is only watched after the next start.
- The profile's own patch, manifest and home patch are HMR's to reconcile. A save there produces a
  reload notice, but a restart reason HMR computes for it cannot be seen here; a change to a
  folder-installed bundle (which is what a bundle patch and its plugin code are) is fully classified.
- One save is one reconcile: there is no debounce of our own, because each refresh already runs
  inside HMR's serial queue. An editor that writes a file in several steps shows `applied` notices
  only in the log.
- The reconciler replaces modules of *running* entries only. A plugin that failed to activate keeps
  its cached module until the app restarts, which is why the card says where to restart it.
- The automatic reload dismisses whatever is typed in the composer; the countdown is the guard.
- `ctx.get('hmr')` and `reconcileProfile` are the harness's own reload contract, but they are
  internal enough that a DSH upgrade can move them; the plugin degrades to "restart needed" rather
  than failing when the service is missing.
