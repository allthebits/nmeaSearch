# NMEA Search Application

## Index

- [Feature Search](#feature-search)

## Feature Search

The `Feature Search` tab is a GUI-only frame-result workspace between
`GPS Search` and `Nominatim Search`. It reuses the existing results lifecycle,
pagination, sorting, filename rewrite, and open-file behavior while omitting
GPS-only filters and deferring Feature Search filter definitions and query
execution.

The tab's first executable search version:

- Feature, Category, and Minimum Confidence controls load from the database.
- Feature and Category are multi-select with Any semantics within each
  control; Feature and Category are combined on the same detection row.
- Search and count run separately through PGAPI and preserve one result per
  NMEA record. Detection rows are filtered and reduced first; the selected
  detection supplies the associated NMEA/frame result fields.
- The search button is disabled while a query is running, the results area
  shows `Searching…`, and the footer reports the completed search time.
- Query history and SQL preview are available for Feature Search.
- The renderer accepts rows from the read-only
  `extracted_nmea_frame_result_view`.
- Feature-detail data comes from one deterministic matching detection per
  NMEA: highest confidence, then lowest detection ID.
- Existing GPS Search behavior and its 16-column table remain unchanged. Application

The second-stage renderer presents 12 prescribed columns. Its NMEA ID opens a
sectioned detail popup, path columns display basenames while preserving the
original paths in `data-full-path`, and `Feature-Mock-Data-001` can be loaded
through the isolated **Mock Data** button without contacting PGAPI. The mock
button remains a development-only fallback and is separate from real search. Application

NMEA Search is a browser-based application for querying and viewing NMEA GPS
records. It provides GPS SQL search, Nominatim search, result sorting and
pagination, App Management configuration, and Docker deployment.

## Index

- [1. Application Build and Management](#1-application-build-and-management)
  - [Application and Docker versions](#application-and-docker-versions)
  - [Build a Docker image](#build-a-docker-image)
  - [Replace a running container](#replace-a-running-container)
  - [Run without replacing the old container](#run-without-replacing-the-old-container)
- [2. Running the Application](#2-running-the-application)
- [3. Configuration](#3-configuration)
  - [Docker service origins](#docker-service-origins)
  - [App Management](#app-management)
  - [Filename rewrite configuration](#filename-rewrite-configuration)
  - [Browser filename launch](#browser-filename-launch)
- [4. Application Features](#4-application-features)
- [5. Architecture](#5-architecture)
- [6. Development](#6-development)
- [7. Reuse and Extension](#7-reuse-and-extension)
- [8. Testing](#8-testing)
- [9. Troubleshooting](#9-troubleshooting)
- [10. Component APIs and Replacement Examples](#10-component-apis-and-replacement-examples)

## 1. Application Build and Management

The application is built with Docker and served by Apache HTTP Server.
The Dockerfile copies the HTML, CSS, JavaScript modules, services, utilities,
and startup script into the Apache image.

### Application and Docker versions

There are two related version values:

1. **Application display version**

   Change `APP_VERSION` in
   [js/services/configService.js](./js/services/configService.js):

   ```javascript
   export const APP_VERSION = '1.2.6';
   ```

   The footer displays `NMEA Search Engine v` followed by this value.

2. **Docker image tag**

   Use the Docker image tag as a release identifier, for example:

   ```text
   nmea-search:1.2.6
   ```

   The Docker tag is not read from `APP_VERSION`. The application version and
   Docker tag must be updated deliberately to keep them aligned.

### Build a Docker image

Change `APP_VERSION`, verify the source code, and build a new image:

```bash
cd /home/mjkel/Development/Projects/nmeaSearch
docker build -t nmea-search:1.2.6 .
```

Building creates or updates the named image. It does not stop or replace any
running container.

List images and containers:

```bash
docker images
docker ps -a
```

### Replace a running container

Docker containers are stopped and removed by container name or container ID,
not by Docker image tag.

List running containers:

```bash
docker ps --format "table {{.Names}}\t{{.Image}}\t{{.ID}}\t{{.Status}}\t{{.Ports}}"
```

For a container named `nmea-search`, replace it as follows:

```bash
docker stop nmea-search
docker rm nmea-search

docker run -d --name nmea-search -e PGAPI=http://192.168.0.115:3000 -e NOMINATIM=http://192.168.0.115:8080 -p 8880:80 nmea-search:1.2.6
```

If the existing container has another name, replace `nmea-search` in the stop
and remove commands with that name or container ID.

After startup, verify the container:

```bash
docker ps
curl -I http://localhost:8880/
```

Open `http://localhost:8880/` in a browser.

### Run without replacing the old container

Use a new container name and host port if the existing container occupies the
same port:

```bash
docker run -d --name nmea-search-1-2-2 \
  -e PGAPI=http://192.168.0.115:3000 \
  -e NOMINATIM=http://192.168.0.115:8080 \
  -p 8881:80 \
  nmea-search:1.2.6
```

It is then available at `http://localhost:8881/`. Remove the old container only
after validating the new release.

## 2. Running the Application

The containerized application exposes the Apache site on container port `80`.
The host port can be any available port. The examples use host port `8880`.

The application uses the following external services:

- `PGAPI`: POST endpoint for NMEA SQL queries.
- `Nominatim`: reverse and text geocoding.
- Geofabrik: external reverse-geocoding links.
- Google Maps: external coordinate links.

The container entrypoint validates `PGAPI` and `NOMINATIM`, applies the values
to `js/services/configService.js`, and starts Apache.

## 3. Configuration

### Docker service origins

The Docker runtime defaults are in [docker-entrypoint.sh](./docker-entrypoint.sh):

```text
PGAPI=http://192.168.0.115:3000
NOMINATIM=http://192.168.0.115:8080
```

Pass overrides with `-e`:

```bash
docker run -d --name nmea-search \
  -e PGAPI=http://192.168.0.115:3000 \
  -e NOMINATIM=http://192.168.0.115:8080 \
  -p 8880:80 \
  nmea-search:1.2.6
```

Each origin must be an `http` or `https` URL containing a host and optional
port. A trailing slash is accepted and removed internally.

For local development, update the default placeholders in
[js/services/configService.js](./js/services/configService.js) or run through
Docker so the entrypoint substitutes the environment values.

### App Management

Open the **App Management** tab to add, edit, delete, undo, and save key/value
rows in browser local storage. The Name and Value fields accept unlimited
lengths. Row IDs remain limited to 20 characters.

Saved rows use the application-scoped local-storage key
`nmeaSearch:appManagement.configuration`. The undo list uses
`nmeaSearch:appManagement.undoConfiguration`.

Changes are picked up by result rendering from the browser's current stored
configuration, so a later search or re-render does not require an application
reload.

### Filename rewrite configuration

The results Filename column uses the `FilenameRewriteRegex` App Management
row. A direct browser-storage key with the same name is also supported.

Rules are separated by `~`, and each rule is formatted as:

```text
pattern->replacement->regex flags
```

Example:

```text
^/mnt/wsl/media->M:->i~\.map$->.MP4->i~/->\\->g
```

This performs:

1. Case-insensitive replacement of the `/mnt/wsl/media` prefix with `M:`.
2. Case-insensitive replacement of a `.map` suffix with `.MP4`.
3. Global replacement of `/` with `\`.

Rules are applied sequentially. Invalid JSON, malformed rules, unsupported
regex flags, or invalid regular expressions leave the Filename as plain text.
The visible table text remains the original database `full_path`; only the
click target is transformed.

The Feature Search JPG column uses the separate `JPGRewriteRegex` App
Management row with the same rule format. The original database
`storage_path` remains in the cell's `data-full-path`; the rewritten value is
used as the anchor's URL target. For example:

```text
^/->http://192.168.81.119:8888/->i
```

rewrites a leading `/` into the HTTP media-server origin. Missing or invalid
`JPGRewriteRegex` configuration leaves the JPG link pointed at the original
`storage_path`.

The road address configuration key is `RoadColDBFieldName`. It names the
database result field whose value should appear in the Road address modal.

### Browser filename launch

A valid filename transformation creates a link with an encoded `openfile:` URL:

```text
openfile:M%3A%5CTravel-Videos%5C2023%5Cvideo.mp4
```

The browser must have an OS handler registered for the `openfile:` protocol.
The Filename cell displays the original `full_path` while the encoded href uses
the transformed path.

No `file:`, `vlc://`, JavaScript, or data URL is constructed by the
application.

Here are the scrpts to install to set this up. Be sure to update the path references.

OpenFile.ps1 powershell script:

```bash
param(
    [Parameter(Mandatory=$true)]
    [string]$Uri
)

try {
    # Remove protocol prefix.
    # Accept both:
    #   openfile://...
    #   openfile:...
    $encodedPath = $Uri -replace '^openfile:(//)?', ''

    # Decode URL encoding:
    # %20 -> space
    # %3A -> :
    # %5C -> \
    $path = [System.Uri]::UnescapeDataString($encodedPath)

    if (-not (Test-Path -LiteralPath $path)) {
        Add-Type -AssemblyName PresentationFramework
        [System.Windows.MessageBox]::Show(
            "File not found:`n`n$path",
            "Open File",
            "OK",
            "Error"
        )
        exit 1
    }

    # Let Windows open the file using its default application.
    Start-Process -FilePath $path
}
catch {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show(
        $_.Exception.Message,
        "Open File Error",
        "OK",
        "Error"
    )

    exit 1
}
```

install-openfile.reg Registry install script:

```bash
Windows Registry Editor Version 5.00

[HKEY_CURRENT_USER\Software\Classes\openfile]
@="URL:OpenFile Protocol"
"URL Protocol"=""

[HKEY_CURRENT_USER\Software\Classes\openfile\DefaultIcon]
@="shell32.dll,0"

[HKEY_CURRENT_USER\Software\Classes\openfile\shell]

[HKEY_CURRENT_USER\Software\Classes\openfile\shell\open]

[HKEY_CURRENT_USER\Software\Classes\openfile\shell\open\command]
@="powershell.exe -NoProfile -ExecutionPolicy Bypass -File \"C:\\Users\\mjkel\\bin\\OpenFile.ps1\" \"%1\""
```

## 4. Application Features

### GPS Search

The default GPS form is the structured query builder in
[js/modules/gps-search-form-builder.js](./js/modules/gps-search-form-builder.js).
It supports:

- Date and time filters.
- State, town, postcode, and proximity/location filters.
- Speed and elevation comparisons.
- Extra-tag existence and exact-value JSONB conditions.
- Optional maximum record limits of `100`, `500`, `1,000`, `2,000`, `5,000`,
  `10,000`, or no limit.
- Editable SQL preview without execution.
- Shared query history.

The footer **Search** button sends the generated SQL to the configured PGAPI
query endpoint. The results table provides sorting, pagination, geocoding
links, extra-tag details, road address details, and Filename links.

The GPS form expands and collapses to maximize the results area. Search
submission automatically collapses the form.

The collapse control is in the GPS Search Filters card header. It changes
between `▲` and `▼`, updates `aria-expanded`, and expands or collapses the
filter body with CSS transitions. This behavior is implemented in
`js/modules/gps-form-collapse.js`; `gps.js` calls `forceCollapse()` after search
starts. The form body uses a maximum-height transition so the results region
can grow into the available space.

The structured form groups controls as WHEN, WHERE, MOVEMENT, ADDRESS, and
advanced filters. The advanced OSM Attributes section supports repeatable
`Key exists` and `Value equals` conditions. Multiple conditions are combined
with the existing filters using SQL `AND`, exact-value matching remains
case-sensitive, and conditions can be cleared together.

### Nominatim Search

The Nominatim tab uses the configured Nominatim origin to perform forward or
reverse searches and displays geocoded information.

### App Management

The App Management tab stores application key/value settings and supports add,
delete, undo, save, and row selection. It does not expose internal Docker
configuration or application credentials.

Saved rows preserve stable IDs, names, values, and item hashes:

```javascript
{
  id: 'row-id',
  name: 'SettingName',
  value: 'SettingValue',
  itemHash: 'stable-row-hash'
}
```

Selection and count fields remain UI-only state. Undo retains the deleted row
and its original position, and undo history is limited to the 20 most recent
entries.

## 5. Architecture

The browser application follows a small modular JavaScript architecture.

```text
nmeaSearch.html
├── GPS Search
│   ├── gps.js                 Orchestrates form and results
│   ├── gps-search-form-builder.js
│   │                           Active structured form
│   ├── gps-search-form.js     Legacy selectable form
│   ├── gps-query-history.js   Shared history implementation
│   ├── gps-search-results.js  Results, sorting, paging, links
│   └── gps-form-collapse.js   Expand/collapse behavior
├── Nominatim Search
│   └── nominatim.js
└── App Management
    └── tab3.js
```

Supporting modules are located under:

```text
js/main.js
js/services/apiService.js
js/services/configService.js
js/services/localStorageService.js
js/utils/bootstrap-helper.js
js/utils/domUtils.js
js/utils/gpsUtils.js
js/utils/logger.js
```

### Initialization and data flow

1. `js/main.js` initializes the Nominatim, GPS, and App Management modules.
2. The selected GPS form creates SQL and saves query history.
3. `gps.js` retrieves the count and requested rows from PGAPI.
4. `gps-search-results.js` loads relevant App Management values immediately
   before rendering.
5. Results are sorted and paged by the results component.
6. Filename and Road cells are transformed or enhanced at render time.

### Replaceable components

The GPS form and results renderer are designed as replaceable modules.
Implementations communicate through documented public methods rather than
directly modifying each other's state.

## 6. Development

No build toolchain or package install is required for source development.
The browser loads ES modules directly, with HTTP access being the preferred
way to run the application.

Useful syntax checks:

```bash
node --check js/main.js
node --check js/modules/gps.js
node --check js/modules/gps-search-results.js
node --check js/modules/tab3.js
node --check js/services/configService.js
```

The Docker build must use the repository root because the Dockerfile references
files relative to that directory.

## 7. Reuse and Extension

### Switch the GPS form implementation

Set `GPS_SEARCH_FORM_IMPLEMENTATION` in
[js/modules/gps.js](./js/modules/gps.js):

```javascript
const GPS_SEARCH_FORM_IMPLEMENTATION = 'builder'; // or 'legacy'
```

Both implementations must provide the form/query/history methods used by the
GPS orchestration module.

### Replace the search results renderer

Create a module that implements the public interface of
`gpsSearchResults`, including `init()` and `render(results)`, and update the
import in [js/modules/gps.js](./js/modules/gps.js).

Example implementations are available in:

- [js/modules/gps-search-form-example.js](./js/modules/gps-search-form-example.js)
- [js/modules/gps-search-results-example.js](./js/modules/gps-search-results-example.js)

### Add configuration

Prefer the centralized local-storage service and configuration lookup patterns:

- Use `localStorageService.getItem()` and `setItem()` for application-scoped
  browser storage.
- Store key/value sets in App Management when values are intended to be
  user-configurable.
- Reload runtime configuration immediately before rendering or executing a
  workflow that depends on it.
- Validate external URLs and persisted values before constructing requests.

### Add GPS result columns

Update the result row in
[js/modules/gps-search-results.js](./js/modules/gps-search-results.js) and the
matching header in [nmeaSearch.html](./nmeaSearch.html). Keep sorting keys,
column indexes, and the 16-column results layout synchronized.

## 8. Testing

Tests use Node's built-in test runner and are located in [tests/](./tests/).
Run the complete suite:

```bash
cd /home/mjkel/Development/Projects/nmeaSearch
node --test tests/*.test.mjs
```

Run a focused suite:

```bash
node --test tests/app-management.test.mjs
node --test tests/gps-filename-open.test.mjs
node --test tests/gps-road-address.test.mjs
node --test tests/gps-search-form-builder.test.mjs
node --test tests/gps-coordinate-parser.test.mjs
```

Diff validation:

```bash
git diff --check
```

## 9. Troubleshooting

### The container cannot start

Check that `PGAPI` and `NOMINATIM` contain valid HTTP or HTTPS origins and that
the selected host port is available:

```bash
docker logs nmea-search
docker ps -a
```

### `No such container`

`docker stop` and `docker rm` require a container name or ID, not an image tag.
Use `docker ps -a` to find the name or ID.

### A new image does not appear in the running app

Confirm that `APP_VERSION` and the Docker tag were updated, rebuild, stop and
remove the old container, and start a container from the new image. Browsers
may also cache static assets; module and stylesheet cache-busting values may
need to be updated after deployment.

### Filename column values are not clickable

Verify that:

- `full_path` is present and non-empty in the query result.
- `FilenameRewriteRegex` is saved in App Management.
- The rewrite value has valid `pattern->replacement->flags` rules.
- The transformed value is non-empty.
- A browser handler is registered for `openfile:`.

Malformed configuration intentionally leaves the Filename plain.

### JPG values are not linked to the expected URL

Verify that:

- `storage_path` is present and non-empty in the Feature Search result.
- `JPGRewriteRegex` is saved separately from `FilenameRewriteRegex`.
- The rewrite value has valid `pattern->replacement->flags` rules.
- The transformed URL uses a supported browser protocol.

### Road address text is plain instead of clickable

Verify `RoadColDBFieldName` is configured with the exact database result field
name and that the field exists and contains non-empty text in the returned row.

## 10. Component APIs and Replacement Examples

The GPS application is intentionally divided into orchestration and replaceable
presentation modules. The main module should remain responsible for search
workflow coordination, while form and result implementations provide the APIs
listed below.

### GPS search form

The active builder export is `gpsSearchFormBuilder`. The selectable legacy
export is `gpsSearchForm`. Common form methods include:

```javascript
mount(host)                     // Attach the form to a host element
init(onGenerateSQL, onSearch)   // Initialize controls and handlers
getQuery()                      // Get the generated or current SQL
setQuery(query)                 // Replace the current query
getFormValues()                 // Get current form values
saveQueryToHistory(query)       // Save a query to shared history
getQueryHistory()               // Get saved query history
renderQueryHistory(history)     // Render history controls
clear()                         // Reset form state
```

The shared query history is owned by
`js/modules/gps-query-history.js`. Both form implementations use it, so
history persistence does not need to be duplicated in a replacement.

### GPS search results

The `gpsSearchResults` export provides the rendering contract:

```javascript
init()
render(results)
renderEmpty(tbody)
getSortedResults(results)
createResultsFragment(results)
createResultRow(result)
formatDate(value)
createGpsLink(title, serviceType, latitude, longitude, tooltipText)
createExtraTagsCell(extratags)
initializePagination()
initializeTableSorting()
showExtraTagsModal(extratags)
clear()
```

An implementation replacement must preserve `render(results)` because that is
the method used by `gps.js` after a successful search. Sorting, pagination,
and modal behavior may be implemented differently, but they must not change
the overall search workflow contract.

### Form collapse

`gpsFormCollapse` provides:

```javascript
init()
toggle()
collapse()
expand()
forceCollapse()
getIsCollapsed()
```

It owns only the visible form state. Call `forceCollapse()` after submitting a
search so the form collapses immediately and the results area gains space.

### Replacement workflow

To replace the active GPS form:

1. Create a module under `js/modules/`.
2. Export an object implementing the form methods used by `gps.js`.
3. Mount the implementation into the existing form host.
4. Change `GPS_SEARCH_FORM_IMPLEMENTATION` or update the selected import.

To replace the results renderer:

1. Create a module under `js/modules/`.
2. Export an implementation with `init()` and `render(results)`.
3. Update the `gpsSearchResults` import in `js/modules/gps.js`.

The existing example modules demonstrate this pattern:

- [js/modules/gps-search-form-example.js](./js/modules/gps-search-form-example.js)
- [js/modules/gps-search-results-example.js](./js/modules/gps-search-results-example.js)

### Preservation rules

When changing or replacing a component:

- Preserve existing DOM element IDs unless both the owner and HTML are changed.
- Preserve `gps.js` as the search workflow orchestrator.
- Preserve query history and local-storage keys unless migration is intentional.
- Preserve PGAPI response handling and the count/search two-step flow.
- Preserve geocoding links and result table column meaning.
- Reload user-configurable values immediately before rendering or executing
  the operation that uses them.
- Add focused Node tests for behavior introduced or changed.
- Run `node --test tests/*.test.mjs` and `git diff --check`.

These rules allow new layouts, alternative storage backends, card views, maps,
export actions, or specialized filtering to be added without rewriting the
complete GPS search implementation.
