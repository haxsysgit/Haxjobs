# Third-party notices

HaxJobs is MIT-licensed (see [LICENSE](LICENSE)). It uses the third-party software, fonts and tools listed here. The full
licence texts are kept in [`licenses/`](licenses/).

This page covers the direct dependencies and assets that ship in, or build, the public repository. Transitive
dependencies are distributed under their own licences inside each package; run a full licence/SBOM scan before shipping
a packaged release.

## Runtime and application dependencies

| Component | Version | Licence | Used for | Licence text |
|---|---|---|---|---|
| DeepSeek Harness (`@deepseek-ai/dsh` and DSH Next desktop) | 0.3.0-rc.1 / 2.0.27-next | MIT | Agent runtime, sessions, tools, transport, profiles | [`licenses/dsh/deepseek-harness-LICENSE`](licenses/dsh/deepseek-harness-LICENSE) |
| Cordis (`@deepseek-ai/cordis`) | 4.2.0 | MIT | Plugin composition runtime | [`licenses/dsh/cordis-LICENSE`](licenses/dsh/cordis-LICENSE) |
| `react`, `react-dom` | 19.3.1 | MIT | UI runtime | [`licenses/npm/react-LICENSE`](licenses/npm/react-LICENSE), [`licenses/npm/react-dom-LICENSE`](licenses/npm/react-dom-LICENSE) |
| `react-router-dom` | 6.30.6 | MIT | UI routing | [`licenses/npm/react-router-dom-LICENSE.md`](licenses/npm/react-router-dom-LICENSE.md) |
| `gsap` | 3.15.1 | GSAP standard no-charge licence | New v3 interface motion | [`licenses/npm/gsap-LICENSE.md`](licenses/npm/gsap-LICENSE.md) |
| `@gsap/react` | 2.1.2 | GSAP standard no-charge licence | React lifecycle wrapper for GSAP | [`licenses/npm/gsap-LICENSE.md`](licenses/npm/gsap-LICENSE.md) |
| `framer-motion` | 11.18.2 | MIT | Legacy drag and prototype motion | [`licenses/npm/framer-motion-LICENSE.md`](licenses/npm/framer-motion-LICENSE.md) |
| `three` | 0.187.0 | MIT | 3D Hax mascot in the app shell | [`licenses/npm/three-LICENSE`](licenses/npm/three-LICENSE) |
| `clsx` | 2.1.1 | MIT | Class name helper in the sidebar and conversation bundles | [`licenses/npm/clsx-LICENSE`](licenses/npm/clsx-LICENSE) |
| `lexical` and `@lexical/*` | 0.49.0 | MIT | Conversation composer editor | [`licenses/npm/lexical-LICENSE`](licenses/npm/lexical-LICENSE) |
| `google-auth-library` | 11.4.0 | Apache-2.0 | Gmail OAuth connector | [`licenses/npm/google-auth-library-LICENSE`](licenses/npm/google-auth-library-LICENSE) |
| `imapflow` | 2.10.0 | MIT | IMAP mail reading | [`licenses/npm/imapflow-LICENSE.txt`](licenses/npm/imapflow-LICENSE.txt) |
| `mailparser` | 3.14.1 | MIT | Mail parsing | [`licenses/npm/mailparser-LICENSE`](licenses/npm/mailparser-LICENSE) |
| `esbuild` | 0.28.2 | MIT | Build tool for the client bundles (not needed at runtime) | [`licenses/npm/esbuild-LICENSE.md`](licenses/npm/esbuild-LICENSE.md) |
| `@playwright/mcp` | 0.0.87 | Apache-2.0 | Local lab browser tool, not shipped in the app | [`licenses/npm/playwright-mcp-LICENSE`](licenses/npm/playwright-mcp-LICENSE) |

The standard Apache License 2.0 text is also at [`licenses/Apache-2.0.txt`](licenses/Apache-2.0.txt).

## Fonts

The app bundles these webfonts under the SIL Open Font License 1.1:

| Font | Used for | Copyright and licence |
|---|---|---|
| Archivo | HaxJobs interface display/body text | © 2020 The Archivo Project Authors. [`licenses/fonts/archivo-OFL.txt`](licenses/fonts/archivo-OFL.txt) |
| Newsreader | HaxJobs editorial headings and voice | © 2020 The Newsreader Project Authors. [`licenses/fonts/newsreader-OFL.txt`](licenses/fonts/newsreader-OFL.txt) |
| Public Sans | HaxJobs interface text | © 2015 The Public Sans Project Authors. [`licenses/fonts/public-sans-OFL.txt`](licenses/fonts/public-sans-OFL.txt) |
| IBM Plex Mono | Code and monospace text | © 2017 IBM Corp. (Reserved Font Name "Plex"). [`licenses/fonts/ibm-plex-mono-OFL.txt`](licenses/fonts/ibm-plex-mono-OFL.txt) |

## Project assets

The HaxJobs name, logo, mascot and app icon (`harness/dsh/haxjobs/brand/`, `harness/dsh/hax/icon.svg`) are project assets
created for HaxJobs and covered by the repository's MIT licence unless a separate notice says otherwise.

## Test fixtures

`lab/fixtures/pages/` contains recorded public job-site pages and forms used only as local test fixtures. They are not
part of the shipped app and may be subject to the relevant sites' terms; do not reuse them outside testing.

## Reporting a licence issue

If a notice is missing or wrong, open an issue or use the security contact in [SECURITY.md](SECURITY.md). We would
rather fix it before a packaged release.
