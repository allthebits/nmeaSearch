# Implementation Specification: Configurable Filename Opening for GPS Results

## 1. Project Context

Before changing code:

1. Read `AGENTS.md` completely and follow all applicable instructions.
2. Treat this specification as the authoritative requirements for this change.
3. This is a static browser application using Bootstrap 5 and native JavaScript ES modules.
4. Reuse the existing modular architecture:
   - `nmeaSearch.html` contains the GPS results table.
   - `js/modules/gps-search-results.js` renders GPS result rows.
   - `js/modules/tab3.js` and App Management persist browser-local configuration.
   - `js/services/localStorageService.js` provides application-scoped local storage.
   - `js/utils/logger.js` provides logging.
5. Preserve existing GPS search, sorting, pagination, extra-tags, Road address,
   geolocation, and Nominatim behavior.

The objective is to make each GPS result's Filename value clickable and open
the transformed filename through the host operating system or a registered
custom protocol.

## 2. Browser/Host Constraint

Normal web JavaScript cannot launch an arbitrary executable or pass a local
path directly to VLC. The browser must hand the URL to the operating system,
and the OS/browser must have an appropriate `openfile:` protocol handler.

Implementation must not:

- invoke `VLC`, `cmd.exe`, `powershell.exe`, or another executable directly;
- use Node.js APIs in the browser;
- install or assume a VLC or `openfile:` protocol handler;
- silently claim that a file opened when the browser merely attempted navigation;
- alter the application server or database.

The implementation must open the rewritten filename using the browser custom
protocol `openfile:`. The browser may block the protocol, display a confirmation,
or require the registered OS handler to be installed.

## 3. Objective

When GPS result rows are rendered:

- the Filename cell must look like a hyperlink;
- the result's existing `full_path` value must be transformed according to
  browser-local rewrite configuration;
- clicking the Filename opens the transformed target through the host system;
- rows without a valid filename or configuration remain plain text;
- existing table behavior remains unchanged.

The visible Filename value must remain the original `full_path`. The transformed
value is used only as the opened target.

## 4. App Management Configuration

### 4.1 Rewrite Configuration

Read the Filename rewrite rules from App Management configuration.

The setting name is exactly:

```text
FilenameRewriteRegex
```

The setting value is a rule list delimited by `~`.

Each rule contains three parts delimited by `->`:

```text
regex pattern -> replacement -> regex flags
```

Example:

```text
^/mnt/wsl/media->M:->i~\.map$->.MP4->i~/->\\->g
```

This means:

1. Replace a case-insensitive prefix `^/mnt/wsl/media` with `M:`.
2. Replace a case-insensitive `.map` suffix with `.MP4`.
3. Replace `/` with `\` globally.

The rules run sequentially. The output of one rule is the input to the next.

### 4.2 Storage Lookup

App Management stores configuration in:

```text
appManagement.configuration
```

That value is a JSON array of:

```json
[
  {
    "id": "20-character-id",
    "name": "FilenameRewriteRegex",
    "value": "^/mnt/wsl/media->M:->i~\\.map$->.MP4->i~/->\\\\->g",
    "itemHash": "hash"
  }
]
```

For compatibility, first support a direct browser-local-storage key:

```text
FilenameRewriteRegex
```

Then fall back to the App Management configuration row whose `name` is exactly
`FilenameRewriteRegex`.

Use `localStorageService.getItem()` for both lookups.

Do not write or alter configuration from the GPS results module.

### 4.3 Open Handler

Do not add a configurable application protocol or a separate VLC setting.

The host-opening scheme is fixed:

```text
openfile:
```

The transformed filename is URI-encoded and appended to that scheme.

## 5. Rule Parsing

Implement pure reusable functions suitable for Node tests. Suggested exports:

- `getFilenameRewriteRules()`;
- `parseFilenameRewriteRules(value)`;
- `rewriteFilename(filename, rules)`;
- `createFileLink(filename)`;
- `openTransformedFilename(filename)`.

Exact names may differ, but behavior must be testable.

The parser must split only on:

- `~` between rules;
- `->` within a rule.

Do not split replacement values containing `~` or `->` unless repository
requirements introduce escaping. Keep the format explicit and document that
replacement text may not contain those delimiters.

Each rule must contain exactly three non-empty? components:

- pattern;
- replacement;
- flags.

Flags are optional only if the format allows an empty third component. Prefer
requiring flags to be present and validating that allowed characters are among:

```text
d g i m s u v y
```

Ignore duplicate flags and reject:

- malformed rule components;
- invalid regular expressions;
- unsupported regex flags;
- invalid flag combinations;
- empty patterns;
- non-string configuration values.

A malformed rule must not allow partial unsafe rewrites. The implementation may
reject the entire configuration and leave all Filename cells plain.

Log invalid configuration through `logger.error()` or `logger.warn()`.

## 6. Filename Input

The source filename is the existing database view field:

```text
full_path
```

Do not assume a different field name for this feature.

Only create a clickable Filename if:

- `full_path` is a non-empty string;
- rewrite configuration is valid;
- the transformed result is non-empty;
- an open target can be safely constructed.

If `full_path` is missing, `null`, whitespace-only, or non-string, render plain
text and do not attach a click handler.

Preserve the original `full_path` as the visible table text.

## 7. Sequential Rewrite Behavior

For each parsed rule, create a JavaScript `RegExp`:

```javascript
new RegExp(pattern, flags)
```

Apply the replacement to the current filename:

```javascript
currentFilename = currentFilename.replace(regexp, replacement)
```

Sequential rules must handle:

- case-insensitive matching;
- global matching;
- anchored prefix matching;
- suffix matching;
- slash replacement;
- backslash replacement.

Example transformation:

```text
/mnt/wsl/media/VIDEO.map
```

becomes:

```text
M:\media\VIDEO.MP4
```

Do not implement a separate `m`/`s`/`u` behavior unless JavaScript `RegExp`
natively supports it.

Replacement backslashes must be passed as literal characters. Configuration such
as `\\` must produce `\`. The parser must not interpret replacement text as
JavaScript code.

Do not evaluate replacements or configuration values.

## 8. Opening the Transformed Filename

Create a clickable anchor in `gpsSearchResults.createResultRow()` or a focused
helper called by it.

The anchor must:

- have `href="#"` for normal link styling;
- preserve `full_path` as visible text;
- call `preventDefault()`;
- open the transformed target using a user-initiated click.

Do not create or execute a popup programmatically outside the click handler.

### 8.1 `openfile:` Link Creation

Use this browser helper for Filename cells:

```javascript
function createFileLink(path) {
    const link = document.createElement("a");

    // Convert:
    // M:\Travel-Videos\2023\video.mp4
    //
    // Into:
    // openfile:M%3A%5CTravel-Videos%5C2023%5Cvideo.mp4
    link.href = "openfile:" + encodeURIComponent(path);

    // Display the original Windows path
    link.textContent = path;

    // Optional tooltip
    link.title = "Open using Windows default application";

    return link;
}
```

When used in the GPS Filename cell:

1. transform `full_path` through `FilenameRewriteRegex`;
2. pass the transformed Windows path to `createFileLink(...)`;
3. reset the visible link text to the original `full_path`;
4. do not convert the link href into `file:`, `vlc://`, or a server URL;
5. do not write executable paths or protocol names elsewhere in the application.

The visible text must always be the original `full_path`. The reusable helper
creates the encoded `openfile:` href from the transformed path. After calling
the helper, set `link.textContent = originalFullPath` so the helper's example
default does not replace the intended visible Filename.

The exact browser helper should be reusable and exportable for testing. It must
produce:

```text
openfile:M%3A%5CTravel-Videos%5C2023%5Cvideo.mp4
```

Do not use `encodeURI`, `encodeURIPath`, or manual slash replacement for this
helper. Use `encodeURIComponent(path)` so colon, backslashes, spaces, and other
path characters are encoded.

Do not validate or alter the path with an application-specific protocol.
Opening is handled by the host's registered `openfile:` handler.

There is no reliable way for browser JavaScript to report whether the OS
application opened successfully. The UI must not claim success merely because
the link was clicked.

## 9. UI Behavior

Filename links should:

- visibly resemble existing hyperlinks;
- use Bootstrap or scoped CSS;
- have an accessible label/tooltip explaining that the host system opens the file;
- do not require `target="_blank"`; the link can navigate in the current tab;
- not break table sorting or pagination.

Do not use a popup/modal for filename opening unless host application launch
requires confirmation.

Add scoped CSS only for:

- `.gps-filename-link`;
- hover/focus state;
- optional open status text.

Do not restyle unrelated links or table columns.

## 10. Testing

Add or update Node tests using the existing test runner.

Suggested test file:

- `tests/gps-filename-open.test.mjs`

Minimum coverage:

- no rewrite configuration leaves Filename plain;
- malformed configuration JSON leaves Filename plain;
- malformed rule leaves Filename plain;
- invalid regular expression leaves Filename plain;
- unsupported regex flags are rejected;
- case-insensitive prefix replacement works;
- suffix replacement works;
- global slash replacement works;
- rules run sequentially;
- an empty replacement is allowed;
- no partial rewrite occurs after a malformed rule;
- literal backslash replacement works;
- visible Filename remains `full_path`;
- missing/full_path stays plain;
- whitespace/full_path stays plain;
- direct `FilenameRewriteRegex` key is recognized;
- App Management `FilenameRewriteRegex` row is recognized;
- `createFileLink("M:\\Travel-Videos\\2023\\video.mp4")` creates
  `openfile:M%3A%5CTravel-Videos%5C2023%5Cvideo.mp4`;
- the link text is the original path passed to the helper;
- the link title is `Open using Windows default application`;
- no `file:`, `vlc://`, `javascript:`, or `data:` target is constructed;
- an invalid or empty transformed path does not create a link.

Test pure functions:

- configuration parsing;
- rule parsing;
- sequential rewrite;
- URL construction;
- safe protocol validation.

Do not launch a real application or make live network calls in tests.

## 11. Validation

Run:

```bash
node --test tests/gps-filename-open.test.mjs
node --test tests/*.test.mjs
node --check js/modules/gps-search-results.js
git diff --check
```

Browser validation:

1. Open the application through the existing project server.
2. Configure `FilenameRewriteRegex` in App Management.
3. Save configuration.
4. Run a GPS search returning a row with `full_path`.
5. Confirm Filename appears as a link only when a valid target is produced.
6. Confirm the link href starts with `openfile:` and contains an encoded path.
7. Click it and confirm the browser hands the request to the registered
   `openfile:` OS handler.
8. Confirm the browser may show a permission prompt and that launch success
   cannot be asserted in the UI.
9. Confirm sorting, pagination, extra-tags, and Road address behavior remain
   intact.

## 12. Regression Requirements

Do not change:

- GPS query SQL;
- GPS sorting;
- GPS pagination;
- extra-tags behavior;
- Road address behavior;
- App Management persistence;
- Nominatim behavior.

No database migration or server-side executable bridge is required.

Do not introduce external dependencies unless a real host-launch integration
requires one and that dependency is independently approved.

## 13. Completion Criteria

Implementation is complete only when:

- Filename cells look and behave as hyperlinks;
- rewrite rules are retrieved safely from browser configuration;
- rules run in configured order;
- transformed filenames are valid and visibly separate from the source;
- the Filename link uses `openfile:` plus `encodeURIComponent(transformedPath)`;
- the link displays the original `full_path` consistently while the href uses
  the transformed, encoded path;
- unsafe schemes are not created;
- missing/invalid configuration leaves Filename plain;
- browser limitations are documented in the UI or implementation;
- tests pass;
- existing functionality does not regress.
