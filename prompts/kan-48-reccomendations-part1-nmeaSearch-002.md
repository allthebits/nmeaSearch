# Change Specification: Feature Search Result Columns and Details

## Index

- [1. Purpose](#1-purpose)
- [2. Implementation Instructions](#2-implementation-instructions)
- [3. Git Project Scope](#3-git-project-scope)
- [4. Current Behavior](#4-current-behavior)
- [5. Required Result Columns](#5-required-result-columns)
- [6. Cell Behavior](#6-cell-behavior)
- [7. Reusable Expandable Popup](#7-reusable-expandable-popup)
- [8. NMEA ID Popup Data](#8-nmea-id-popup-data)
- [9. Feature Mock Data](#9-feature-mock-data)
- [10. Compatibility](#10-compatibility)
- [11. Implementation Tasks](#11-implementation-tasks)
- [12. Automated Tests](#12-automated-tests)
- [13. Manual Verification](#13-manual-verification)
- [14. Completion Criteria](#14-completion-criteria)
- [15. Explicit Exclusions](#15-explicit-exclusions)

## 1. Purpose

Extend the GUI-only Feature Search implementation defined by
`kan-48-reccomendations-part1-nmeaSearch.md` by:

1. Replacing the provisional Feature Search result columns with the required
   column contract.
2. Defining link, path, coordinate, and popup behavior for selected cells.
3. Adding a reusable expandable popup presentation.
4. Adding removable mock data and a `Mock Data` button so the result rendering
   can be tested before Feature Search query execution exists.

This change defines result presentation only. It does not implement a
Feature Search database query.

## 2. Implementation Instructions

Before making changes, read and follow all instructions in
[`AGENTS.md`](../AGENTS.md). Treat every applicable checklist requirement as
part of this specification.

This specification changes an existing Feature Search implementation. Preserve
the established UI architecture, GPS Search behavior, database-role contract,
filename opening behavior, pagination, sorting, query history structure, and
error presentation unless this document explicitly changes them.

Reuse existing components and utilities. Extend the existing GPS Search Extags
popup behavior rather than creating an unrelated modal pattern.

## 3. Git Project Scope

This specification authorizes changes only in the `nmeaSearch` Git project.

It extends
`kan-48-reccomendations-part1-nmeaSearch.md`; it does not authorize schema,
migration, PGAPI, gpsVideoExtraction, gps-api, or other repository changes.

## 4. Current Behavior

The Feature Search tab currently has a provisional 16-column table:

1. NMEA ID
2. Date
3. Time
4. Latitude
5. Longitude
6. Speed
7. Elevation
8. Filename
9. Frame ID
10. Offset ms
11. Frame #
12. JPG Path
13. Storage
14. NMEA Match
15. Delta ms
16. Feature

The tab:

1. Renders rows from a result object through the Feature Search renderer.
2. Supports sorting, pagination, empty-state, and error presentation.
3. Reuses filename rewrite and `openfile:` behavior for path cells.
4. Does not execute a Feature Search query.
5. Has no Feature Search mock-data action.
6. Retains the complete result row as renderer data, but does not provide the
   prescribed NMEA ID detail popup.

GPS Search has an Extags link that opens the shared `extraTagsModal`.

## 5. Required Result Columns

Replace the provisional Feature Search table with exactly these visible
columns, in this order:

| Column | Result field or expression |
|---|---|
| NMEA ID | `nmea_id` with fallback to `id` only for compatibility |
| Date | `nmea_date` |
| Time | `nmea_time` |
| GPS-Point | `latitude` and `longitude` |
| Elevation | `elevation_feet` |
| Filename | `full_path` |
| JPG | `storage_path` |
| Frame ID | `video_frame_id` |
| Offset ms | `video_offset_ms` |
| Feature | `feature_name` |
| Category | `category` |
| Confidence | `confidence` |

Remove the following provisional visible columns:

1. Standalone Latitude
2. Standalone Longitude
3. Speed
4. Frame #
5. Storage
6. NMEA Match
7. Delta ms

The removed fields remain available in the retained row data and the NMEA ID
popup where required.

## 6. Cell Behavior

### 6.1 NMEA ID

Render the ID as a link when the row contains enough data to build the popup
sections defined in section 8. Clicking it must:

1. Prevent navigation.
2. Build the popup section data from the retained row.
3. Open the reusable expandable popup.
4. Display the popup title as `NMEA Record <value>`.

If `nmea_id` and `id` are both absent, render an empty cell without a link.

### 6.2 GPS-Point

Combine `latitude` and `longitude` as:

```text
lat=<latitude>&lon=<longitude>
```

Rules:

1. Include no spaces.
2. Preserve the value formatting supplied by PostgreSQL.
3. If either coordinate is absent, render no coordinate pair.
4. If existing GPS Search URL behavior can be reused safely, the text may be
   clickable; a link is not required by this specification.

### 6.3 Filename

For `full_path`:

1. Display only the path's filename and extension.
2. Recognize both Windows `\` and POSIX `/` separators.
3. Store the original, unmodified full path on the cell as a DOM-accessible
   attribute or property. Preferred contract:
   - `data-full-path="<original path>"`
4. Preserve the existing configured rewrite/open-file behavior:
   - Visible text remains the original basename.
   - If a configured rewrite produces a valid open target, the visible
     filename is an `openfile:` link.
   - If no valid target exists, render plain text.
5. Never display a rewritten path as the visible filename.

### 6.4 JPG

Use result field `storage_path`:

1. Display only the JPG basename and extension.
2. Recognize both Windows `\` and POSIX `/` separators.
3. Store the original path as `data-full-path="<original path>"`.
4. Apply the existing filename rewrite/open-file behavior to create an open
   target where valid.
5. Never display the complete stored path when only the JPG label is required.

### 6.5 Confidence

Render `confidence` exactly as returned unless a display-formatting helper is
already established for confidence values. Do not transform it into a
percentage unless a later requirement specifies that behavior.

## 7. Reusable Expandable Popup

Extend the existing link-popup infrastructure used by GPS Search Extags. The
result must support two rendering modes without breaking Extags:

1. Existing raw-text or JSON presentation used by Extags.
2. New sectioned field-value presentation.

Define one generic section-data contract:

```json
[
  {
    "name": "Section name",
    "fields": [
      {
        "name": "Field name",
        "value": "Field value"
      }
    ]
  }
]
```

Sectioned popup requirements:

1. Render one expandable/collapsible section per array entry.
2. Every section is collapsed by default.
3. Section controls must be keyboard accessible and expose expansion state.
4. Each section displays its field-name/value pairs.
5. Include an `Expand All` control in the popup.
6. `Expand All` expands every collapsed section in that popup.
7. Opening a later popup must replace prior section data and collapse all new
   sections.
8. Null, undefined, and blank field values remain defined by name and render
   as an empty or `—` value; implementation must choose one consistently.
9. Do not use string concatenation of untrusted values to build HTML. Construct
   text nodes or use safe existing DOM helpers.
10. The popup remains reusable by Extags and other future result links.

The reusable popup API should accept at least:

1. Title.
2. Presentation mode (`raw` or `sections`).
3. Raw content or structured section data.

Do not duplicate separate Bootstrap modal markup or show/close implementations
for NMEA ID and Extags.

## 8. NMEA ID Popup Data

Transform each row into the following section array:

```text
Section: Feature
  Display Name = display_name
  Detected Name = detected_name
  Frame # = source_frame_number
  Storage = storage_state
  NMEA Match = nmea_match_method
  Delta ms = nmea_time_delta_ms

Section: Classification
  Model name = model_name
  Model version = model_version
  Model type = model_type
  Inference status = inference_status

Section: Location
  Speed = speed_mph
  State = state
  Town = town
  County = county
  Postcode = postcode
  Road = road
```

The transformation must:

1. Be implemented as a focused, testable function.
2. Return exactly the three named sections in that order.
3. Preserve every required field even when its row value is missing.
4. Preserve the original result row separately for renderer access and future
   query integration.

## 9. Feature Mock Data

Create a removable in-application mock dataset named
`Feature-Mock-Data-001`.

The dataset must:

1. Contain enough representative rows to verify:
   - Pagination.
   - Sorting.
   - Filename and JPG path reduction.
   - GPS-Point formatting.
   - NMEA ID popup sections.
   - Missing optional values.
2. Match the expected future PGAPI result shape:
   - `{ "rows": [...], "count": N, "TotalRecordCount": N }`.
3. Include all fields used by the visible columns and popup transformation.
4. Contain no real secrets, credentials, private hostnames, or sensitive local
   paths. Use synthetic or clearly fictional path examples.
5. Be isolated in one module or clearly named fixture so it can be removed in
   one coherent change later.

Add a `Mock Data` button immediately to the left of the `Maximum records`
label/control in the Feature Search form header.

Clicking `Mock Data` must:

1. Simulate a successful Feature Search response.
2. Call the existing Feature Search renderer with
   `Feature-Mock-Data-001`.
3. Reuse the normal record-count, paging, sorting, and empty/error lifecycle.
4. Not call `apiService`, PGAPI, or any database.
5. Not generate Feature Search SQL.
6. Remain separate and easy to remove.

The real global Search behavior remains disabled for the Feature Search tab;
the mock button is the only execution-like action added by this specification.

## 10. Compatibility

All existing functionality outside Feature Search must remain unchanged:

1. GPS Search columns and Extags popup behavior.
2. GPS Search query generation and execution.
3. Nominatim Search.
4. App Management.
5. Footer record-count behavior.
6. Existing filename rewrite and open-file utilities.
7. Feature Search pagination and sorting conventions.
8. No Feature Search database query or PGAPI call.

The generic popup must preserve the existing Extags title and rendered JSON
behavior exactly enough to avoid a visible GPS Search regression.

## 11. Implementation Tasks

1. Replace Feature Search table markup with the 12 required columns.
2. Update the Feature Search renderer to map only the required visible fields.
3. Add coordinate formatting and safe basename extraction for both path
   separator styles.
4. Extend path cells to retain original full paths in
   `data-full-path` while preserving optional open-file links.
5. Add a focused row-to-popup transformation function.
6. Extract or extend the GPS Extags popup logic into a reusable popup module.
7. Add structured section rendering and the `Expand All` control.
8. Keep Extags on the raw presentation mode.
9. Add NMEA ID link cells using sectioned presentation mode.
10. Add the isolated `Feature-Mock-Data-001` module.
11. Add the `Mock Data` button and connect it only to the Feature Search
    renderer.
12. Preserve all existing GPS form, query, history, result, and App Management
    behavior.
13. Add focused automated tests and update directly affected documentation.

## 12. Automated Tests

Add tests using the existing Node test runner and DOM fixtures.

Required cases:

1. Required 12-column header/renderer order.
2. GPS-Point formatting and missing-coordinate behavior.
3. POSIX and Windows filename/JPG basename extraction.
4. Original `full_path`/`storage_path` retention in DOM attributes.
5. Filename rewrite/open-file behavior remains compatible.
6. Row-to-popup transformation produces exactly the Feature, Classification,
   and Location sections in order.
7. Section rendering creates collapsed sections and an `Expand All` control.
8. `Expand All` expands every section.
9. NMEA ID link uses the reusable popup API.
10. GPS Extags continues to use raw popup mode.
11. Mock data has the expected result shape and representative fields.
12. Mock button renders without calling the API or generating SQL.
13. Empty/error/pagination/sorting behavior remains functional after the column
    reduction.
14. All pre-existing tests continue to pass.

Run:

```bash
node --test tests/*.test.mjs
```

## 13. Manual Verification

1. Start the existing static nmeaSearch application.
2. Open the `Feature Search` tab.
3. Confirm exactly 12 visible columns appear.
4. Click `Mock Data`.
5. Confirm rows, record count, pagination, sorting, and empty-value handling
   render.
6. Confirm Filename and JPG cells show basenames only and preserve their full
   paths in DOM attributes.
7. Confirm valid open targets remain clickable and visible labels remain
   unchanged.
8. Click an NMEA ID.
9. Confirm Feature, Classification, and Location sections are collapsed.
10. Click `Expand All` and confirm every section opens.
11. Return to GPS Search and open an Extags link.
12. Confirm Extags still appears as raw formatted JSON and normal GPS Search
    behavior remains unchanged.

## 14. Completion Criteria

The change is complete only when:

1. Feature Search displays exactly the prescribed 12 columns.
2. NMEA ID, GPS-Point, Filename, and JPG behavior matches this specification.
3. Original full paths remain DOM-accessible without changing visible labels.
4. The reusable popup supports raw Extags and structured expandable sections.
5. The NMEA ID popup contains the prescribed fields in the prescribed order.
6. `Feature-Mock-Data-001` is isolated and removable.
7. `Mock Data` renders simulated results without database or API use.
8. Real Feature Search query execution remains deferred.
9. Existing GPS, Nominatim, and App Management behavior remains functional.
10. All existing and new tests pass.
11. Manual mock-data verification succeeds.

## 15. Explicit Exclusions

1. Implementing Feature Search SQL, filters, or PGAPI calls.
2. Changing `gpsVideoExtraction` views or `gps-api`.
3. Adding an update endpoint or other backend behavior.
4. Implementing bounding-box overlays or video playback.
5. Adding actual feature/detail queries.
6. Changing GPS Search table columns.
7. Persisting mock data as production configuration.
8. Adding dependencies solely for popup rendering or mock data.
