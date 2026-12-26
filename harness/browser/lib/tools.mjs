// The 24 browser tools, with the names, required arguments and argument types of chrome-devtools-mcp
// 1.12.0 as the Hax bundle mounts it (Plan 009), so no skill and no hj-policy rule changes. The
// descriptions are HaxJobs' own. test/parity.test.mjs fails if this table drifts from that tool.

const pageId = { type: 'number', description: 'The page id from list_pages (a tab in the HaxJobs group)' }
const uid = { type: 'string', description: 'The uid of an element in the latest take_snapshot of this page' }
const includeSnapshot = { type: 'boolean', description: 'Return a new snapshot with the result (default false)' }
const tool = (name, description, required, properties) => ({ name, description, inputSchema: { type: 'object', required, properties } })

export const TOOLS = [
  tool('click', 'Click an element named by its uid. The cursor moves to the element\'s centre first, so the owner sees where it lands.', ['pageId', 'uid'], {
    pageId, uid, dblClick: { type: 'boolean', description: 'Double-click instead (default false)' }, includeSnapshot,
  }),
  tool('close_page', 'Close a page in the HaxJobs group. The last page of the day\'s group is never closed.', ['pageId'], { pageId }),
  tool('drag', 'Drag one element onto another, both named by uid.', ['pageId', 'from_uid', 'to_uid'], {
    pageId, from_uid: { type: 'string', description: 'The uid of the element to drag' }, to_uid: { type: 'string', description: 'The uid of the element to drop onto' }, includeSnapshot,
  }),
  tool('evaluate_script', 'Run a JavaScript function in the page and return its JSON result. Reading the page is allowed; cookies, storage, credentials and local files are refused.', ['pageId'], {
    pageId,
    function: { type: 'string', description: 'A function declaration, for example `() => document.title`; uids passed in args arrive as elements' },
    sourcePath: { type: 'string', description: 'Not supported here: scripts are given inline' },
    format: { type: 'string', enum: ['function', 'script'], description: 'Whether `function` is a function declaration (default) or a script' },
    args: { type: 'array', items: { type: 'string' }, description: 'uids of elements to pass to the function' },
    frameId: { type: 'string', description: 'Run the function in this frame id (from the snapshot URL line); cross-origin frames run in their own session. Default: the main frame' },
    filePath: { type: 'string', description: 'Save the result to this file (inside the allowed folders only)' },
    dialogAction: { type: 'string', description: 'If the script opens a dialog: only "dismiss" is allowed' },
    waitForStableDom: { type: 'boolean', description: 'Wait for the page to stop changing before returning' },
  }),
  tool('fill', 'Type text into an input or text area, choose an option in a select, or set a checkbox ("true"/"false"). Never fills a password field.', ['pageId', 'uid', 'value'], {
    pageId, uid, value: { type: 'string', description: 'The value to fill in' }, includeSnapshot,
  }),
  tool('fill_form', 'Fill several elements at once. Checked first as a whole: if one element is refused, nothing is typed.', ['pageId', 'elements'], {
    pageId,
    elements: { type: 'array', description: 'The elements to fill, from the latest snapshot', items: { type: 'object', required: ['uid', 'value'], properties: { uid: { type: 'string' }, value: { type: 'string', description: '"true" or "false" for checkboxes, "true" for a radio button' } } } },
    includeSnapshot,
  }),
  tool('get_console_message', 'Get one console message by its id from list_console_messages.', ['pageId', 'msgid'], {
    pageId, msgid: { type: 'number', description: 'The message id' },
  }),
  tool('get_css_styles', 'Get the computed CSS styles of an element.', ['pageId', 'uid'], {
    pageId, uid, pageSize: { type: 'integer', description: 'Styles per page' }, pageIdx: { type: 'integer', description: 'Page of styles, from 0' },
  }),
  tool('handle_dialog', 'Handle a browser dialog that is open. Only "dismiss" is allowed: accepting can confirm a submit, a payment or an account change.', ['pageId', 'action'], {
    pageId, action: { type: 'string', enum: ['accept', 'dismiss'], description: 'Use "dismiss"' }, promptText: { type: 'string', description: 'Not used when dismissing' },
  }),
  tool('hover', 'Move the cursor over an element.', ['pageId', 'uid'], { pageId, uid, includeSnapshot }),
  tool('select_option', 'Choose an option in a native select or an ARIA/searchable combobox: opens the list, types a filter if needed, waits for lazy options, clicks the matching option and verifies the selected label. Refuses on high-sensitivity human-mode sites (click/type at the site pace there).', ['pageId', 'uid', 'value'], {
    pageId, uid, value: { type: 'string', description: 'The answer or option label to choose' }, timeout: { type: 'integer', description: 'Milliseconds to wait for a lazy option list (default 5000)' },
  }),
  tool('lighthouse_audit', 'Not available in the HaxJobs browser extension; kept so the tool list matches.', ['pageId'], {
    pageId, mode: { type: 'string', enum: ['navigation', 'snapshot'] }, device: { type: 'string', enum: ['desktop', 'mobile'] }, outputDirPath: { type: 'string' },
  }),
  tool('list_console_messages', 'List the page\'s console messages since it loaded.', ['pageId'], {
    pageId,
    pageSize: { type: 'integer', description: 'Messages per page' },
    pageIdx: { type: 'integer', description: 'Page of messages, from 0' },
    types: { type: 'array', items: { type: 'string' }, description: 'Only these types (log, warn, error, ...)' },
    includePreservedMessages: { type: 'boolean', description: 'Include messages from earlier loads' },
    includeStackTraces: { type: 'boolean', description: 'Include stack traces' },
    serviceWorkerId: { type: 'string', description: 'Not used here' },
  }),
  tool('list_pages', 'List the pages in today\'s HaxJobs tab group. Tabs outside the group are never listed or touched.', [], {}),
  tool('network_requests', 'List bounded, redacted request metadata seen by the page since it was opened: method, URL without query or fragment, type, status, failure and duration. No headers, cookies, post bodies or response bodies are kept, and URLs are stripped of tokens, emails and long opaque ids. Newest last; up to 200 kept per tab.', ['pageId'], {
    pageId, limit: { type: 'integer', description: 'Requests to show, newest last (default 50, max 100)' }, type: { type: 'string', description: 'Only this request type (document, xhr, fetch, script, ...)' }, failedOnly: { type: 'boolean', description: 'Only failed or blocked requests' },
  }),
  tool('navigate_page', 'Go to a URL, back, forward or reload, in a page of the HaxJobs group.', ['pageId'], {
    pageId,
    type: { type: 'string', enum: ['url', 'back', 'forward', 'reload'], description: 'What to do (default url)' },
    url: { type: 'string', description: 'The URL, for type url' },
    ignoreCache: { type: 'boolean', description: 'Reload without the cache' },
    handleBeforeUnload: { type: 'string', enum: ['accept', 'dismiss'], description: 'What to do with a "leave this page?" prompt' },
    initScript: { type: 'string', description: 'Not supported here: no script is injected into a page' },
    timeout: { type: 'integer', description: 'Milliseconds to wait for the load' },
    leaveForm: { type: 'boolean', description: 'Leave a page that holds a filled form (it was sent, or is not wanted). Without it such a page is kept: open the next one with new_page (HaxJobs)' },
  }),
  tool('new_page', 'Open a URL in a new tab in today\'s HaxJobs tab group.', ['url'], {
    url: { type: 'string', description: 'The URL to open' },
    background: { type: 'boolean', description: 'Open without switching to it' },
    isolatedContext: { type: 'string', description: 'Not used here: tabs open in the owner\'s Chrome' },
    timeout: { type: 'integer', description: 'Milliseconds to wait for the load' },
  }),
  tool('press_key', 'Press a key or a combination such as "Tab" or "Shift+Tab" in the page.', ['pageId', 'key'], {
    pageId, key: { type: 'string', description: 'The key, or keys joined with "+"' }, includeSnapshot,
  }),
  tool('screencast_start', 'Record the page while the owner watches a run, only when the owner asked for the run to be recorded (Plan 013.5 L). The page sees nothing of it; the frames and a player page (index.html) are saved under logs/recordings with the session id and never leave the machine. Stops by itself after maxMinutes.', ['pageId'], {
    pageId, filePath: { type: 'string', description: 'A folder to save into instead of the recordings folder HaxJobs keeps (inside the allowed folders only)' },
    maxMinutes: { type: 'integer', description: 'Stop by itself after this many minutes (default 30, at most 120)' },
  }),
  tool('screencast_stop', 'Stop recording the page and say where the recording is (Plan 013.5 L).', ['pageId'], { pageId }),
  tool('select_page', 'Make a page of the HaxJobs group the selected one.', ['pageId'], {
    pageId, bringToFront: { type: 'boolean', description: 'Also bring the tab to the front' },
  }),
  tool('take_screenshot', 'Take a screenshot of the page or one element. Prefer take_snapshot for reading.', ['pageId'], {
    pageId,
    format: { type: 'string', enum: ['png', 'jpeg', 'webp'], description: 'Image format (default png)' },
    quality: { type: 'number', description: 'JPEG or WebP quality, 0 to 100' },
    uid: { type: 'string', description: 'Only this element' },
    fullPage: { type: 'boolean', description: 'The whole page, not only what is in view' },
    filePath: { type: 'string', description: 'Save to this file (inside the allowed folders only) instead of returning the image' },
  }),
  tool('take_snapshot', 'Read the page as its accessibility tree, each element with a uid for the other tools. Always use the latest snapshot. Prefer this to a screenshot. To spend fewer tokens: interactive (controls and headings only), root_uid (one region), max_lines, or the find tool.', ['pageId'], {
    pageId, verbose: { type: 'boolean', description: 'Include every node, not only the interesting ones' }, filePath: { type: 'string', description: 'Save to this file (inside the allowed folders only)' },
    interactive: { type: 'boolean', description: 'Only buttons, links, fields, options and headings, one per line (HaxJobs)' },
    root_uid: { type: 'string', description: 'Only this element and what is inside it: a uid from the snapshot before (HaxJobs)' },
    max_lines: { type: 'integer', description: 'At most this many element lines; the rest is counted (HaxJobs)' },
  }),
  tool('type_text', 'Type text into the focused element. Never types into a password field.', ['pageId', 'text'], {
    pageId, text: { type: 'string', description: 'The text to type' }, submitKey: { type: 'string', description: 'A key to press afterwards' },
  }),
  tool('upload_file', 'Upload files through a file input named by uid. Files must be inside the campaign applications folder. With drop, the files are dropped on the element instead, as a person drags a file onto a "drop files here" box.', ['pageId', 'uid', 'filePaths'], {
    pageId, uid, filePaths: { type: 'array', items: { type: 'string' }, description: 'Absolute paths of the files to upload' },
    drop: { type: 'boolean', description: 'Drop the files on this element (a drop box) instead of looking for a file input' }, includeSnapshot,
  }),
  // HaxJobs' own tools (Plan 012.6, and compose from Plan 013.5), beside chrome-devtools-mcp's 24: what Claude in Chrome reads with, for any model.
  tool('find', 'Find the elements whose role, name or value contain every word of the query, with uids the other tools accept. Far fewer tokens than a whole snapshot.', ['pageId', 'query'], {
    pageId, query: { type: 'string', description: 'Words to look for, e.g. "upload cv" or "button apply"' }, limit: { type: 'integer', description: 'At most this many elements (default 15)' },
  }),
  tool('page_text', 'The page\'s readable text (its main part, or one element), without uids: for saving or reading a posting.', ['pageId'], {
    pageId, uid: { type: 'string', description: 'Only the text of this element' }, maxChars: { type: 'integer', description: 'Cut the text at this many characters (default 20000)' }, filePath: { type: 'string', description: 'Save the text to this file (inside the allowed folders only)' },
  }),
  tool('batch', 'Run several actions on one page in one call, in order: click, fill, hover, press_key, type_text, wait_for, upload_file. Checked as a whole first; stops at the first step that fails. Not on sites in human mode.', ['pageId', 'actions'], {
    pageId,
    actions: { type: 'array', description: 'The steps, each { tool, ...that tool\'s arguments without pageId }', items: { type: 'object', required: ['tool'], properties: { tool: { type: 'string' } } } },
    includeSnapshot,
  }),
  // Plan 013.5 H: a message typed and read back in one call (Hax spent 68 finds on seven LinkedIn messages, 2026-11-23).
  tool('compose', 'Type a message into a text box and check it, in one call: click the box, require focus, clear what is there, type, read the box back and compare it with the text, and on a mismatch clear it and type once more. With send, then click the one button with exactly that name, only after the read-back matches. Never presses a button the owner presses.', ['pageId', 'uid', 'text'], {
    pageId, uid: { type: 'string', description: 'The uid of the message box, from the latest find or snapshot' },
    text: { type: 'string', description: 'The whole message, exactly as it should read (claim comments removed)' },
    send: { type: 'string', description: 'The exact name of the button to press once the text matches, for example "Send". Left out, the message is typed and checked but not sent' },
    to: { type: 'string', description: 'With send, who the message is for: their name exactly as the page shows it. The person sees it on the card they approve, and nothing is typed when the page does not show that name' },
  }),
  tool('wait_for', 'Wait until one of the texts appears on the page.', ['pageId', 'text'], {
    pageId,
    text: { type: 'array', items: { type: 'string' }, description: 'Texts to wait for; the first to appear wins' },
    timeout: { type: 'integer', description: 'Milliseconds to wait' },
    visible: { type: 'boolean', description: 'Only count visible text' },
    frameId: { type: 'string', description: 'Only search this frame id (from the snapshot); default searches the page and its iframes' },
  }),
  tool('wait_for_element', 'Wait until a visible element appears, by CSS selector and/or text in the page or any iframe. Returns its tag, short text and frame id; take a snapshot to act on it.', ['pageId'], {
    pageId, selector: { type: 'string', description: 'CSS selector, for example button[type=submit]' }, text: { type: 'string', description: 'Text the element must contain (case-insensitive)' }, timeout: { type: 'integer', description: 'Milliseconds to wait (default 8000)' }, frameId: { type: 'string', description: 'Only this frame id; default the page and its iframes' }, visible: { type: 'boolean', description: 'Require a visible box (default true)' },
  }),
  tool('wait_for_change', 'Wait until the page content or URL changes from the last snapshot (or from `before`). Use after a click, search or navigation that updates the page asynchronously; then take a snapshot.', ['pageId'], {
    pageId, timeout: { type: 'integer', description: 'Milliseconds to wait (default 8000)' }, frameId: { type: 'string', description: 'Watch only this frame id; default the page and its iframes' }, before: { type: 'string', description: 'Optional digest from an earlier wait_for_change; defaults to the digest of the last snapshot' },
  }),
  // Plan 033 UI-4: the owner's credential prompt and the metadata list. Passwords never come back through these.
  tool('credential_list', 'List the passwords saved for Hax: the mask name, sites, login and dates, never a password. Check here first so an existing {{cred:name}} can be used.', [], {}),
  tool('credential_request', 'Ask the owner to set or make a password for a site in a small HaxJobs prompt window, never in the chat. Use it when a sign-up needs a password Hax does not have; name the site and, when known, the login. Returns set, generated or cancelled, never the password. The owner can decline, and HaxJobs refuses sites on its deny list.', ['name', 'host'], {
  name: { type: 'string', description: 'The mask name to save, lower-case letters, digits and hyphens, for example example-site' },
  host: { type: 'string', description: 'The site the password is for, for example careers.example.com' },
    login: { type: 'string', description: 'The email or user name for the site, when known' },
  }),
]

/** The tools HaxJobs adds to chrome-devtools-mcp's list (Plan 012.6); the parity test allows exactly these. */
export const HAXJOBS_TOOLS = ['find', 'page_text', 'batch', 'compose', 'select_option', 'network_requests', 'wait_for_element', 'wait_for_change', 'credential_list', 'credential_request']
