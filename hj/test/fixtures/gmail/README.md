# Recorded Gmail API v1 fixtures (Plan 011.5 M0)

`sandbox.json` is an invented sandbox inbox recorded in the shapes of the Gmail REST API v1 responses. No real mail,
person, address or token is in it: addresses use reserved (`applicant@example.test`, `*.example`) domains, plus the
public careers-system domains the recognition rules expect (`ashbyhq.com`, `us.greenhouse-mail.io`, `hire.lever.co`,
`linkedin.com`). It is the Gmail counterpart of the fake IMAP server in `hj/test/fake-imap.mjs` and is served by
`hj/lib/mail/providers/stub.mjs`.

## Schema (`hax.gmail-fixture/1`)

| Key | Gmail counterpart |
|---|---|
| `profile` | `users.getProfile`: `emailAddress`, `messagesTotal`, `threadsTotal`, `historyId` (the tip, `1004`) |
| `baselineHistoryId` | the history id the recording started from (`1000`) |
| `labels` | `users.labels.list`: system labels (`INBOX`, `SPAM`, `TRASH`, `UNREAD`, ...) and user labels `Label_1` (`HaxJobs/Applied`), `Label_2` (`HaxJobs/Interviews`) |
| `messages` | `users.messages.get` (`format=full`), keyed by Gmail message id: `id`, `threadId`, `labelIds`, `snippet`, `historyId`, `internalDate` (ms since epoch, string), `payload` (headers, base64url body, parts with `attachmentId` + `size`) |
| `history` | `users.history.list` entries `1001`..`1004`: `messagesAdded` for the four Acme thread messages that arrived after the baseline |
| `attachments` | `users.messages.attachments.get` responses keyed by `attachmentId`: `{ attachmentId, size, data }` with `data` base64url |

Threads are not stored separately: as in Gmail, a thread is the messages sharing a `threadId`, ordered by date.
`messagesTotal`/`threadsTotal` cover every message in `messages` (including `SPAM` and `TRASH`); list responses
(`users.messages.list`, `users.threads.list`) are derived by the stub provider.

## What is in the sandbox inbox

| Gmail id | Thread | Kind | From | Notes |
|---|---|---|---|---|
| `msg-northwind-ack` | `t-northwind-ack` | acknowledgement | Northwind via Greenhouse | read (`INBOX`) |
| `msg-helio-task` | `t-helio-task` | task | Helio Systems (`helio.example`) | `UNREAD`; Codility link; PDF attachment `att-helio-1`; deadline 20 Nov 2026 |
| `msg-meridian-interview` | `t-meridian-interview` | interview | Meridian Labs (`meridian.example`) | `UNREAD`; Calendly link |
| `msg-oakfield-rejection` | `t-oakfield-rejection` | rejection | Oakfield via Lever | read (`INBOX`) |
| `msg-linkedin-alert` | `t-linkedin-alert` | alert (noise) | LinkedIn Job Alerts | `List-Unsubscribe`/`Precedence: bulk`; job alert wording |
| `msg-adviser-lead` | `t-adviser-lead` | adviser (lead) | Maya Shah (`talentbridge.example`) | `UNREAD`; "came across your profile" |
| `msg-acme-1` | `t-acme-ai-engineer` | acknowledgement | Acme via Ashby | baseline history, added at `1001` |
| `msg-acme-2` | `t-acme-ai-engineer` | task | Acme via Ashby | added at `1002`; Codility link; PDF attachment `att-acme-2`; deadline 20 Nov 2026 |
| `msg-acme-3` | `t-acme-ai-engineer` | interview | Acme via Ashby | `UNREAD`; added at `1003`; Calendly link |
| `msg-acme-4` | `t-acme-ai-engineer` | rejection | Acme via Ashby | added at `1004` |
| `msg-spam-1` | `t-spam-1` | - | `spam.example` | `SPAM`+`UNREAD`, not in `INBOX`: never read by sync, useful for refusal tests |
| `msg-trash-1` | `t-trash-1` | - | `shop.example` | `TRASH`+`UNREAD`, not in `INBOX`: never read by sync, useful for refusal tests |

So the INBOX holds 10 messages in 7 threads (4 unread); the four-message Acme thread carries all four application reply
kinds. The Acme thread messages are the history entries after baseline `1000`, so a pass with cursor `1000` reads only
those four, while the first pass (no cursor) backfills the whole INBOX and sets the cursor to `profile.historyId`
(`1004`). `stub.addMessage(message, { labels })` appends a message and its history entry so a test can prove only new
mail is read.

## Using it

- `createStubProvider(account, { fixture? })` in `hj/lib/mail/providers/stub.mjs` loads this file by default (path
  resolved from the module, so tests work from any current directory). Pass `fixture` to load another recorded file.
- The fixture is read-only test data: tests mutate the stub's in-memory state, never this file. Each
  `createStubProvider` call loads its own copy, so tests that write and read share one provider instance (the stub is
  not a database; records and cursor on disk are the only state shared between separate CLI invocations).
- Bodies are base64url encoded as Gmail returns them; attachments live only in `attachments`, as Gmail's
  `messages.get` does not inline attachment bytes.
