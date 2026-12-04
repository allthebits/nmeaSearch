# Kan-48 Part 1: nmeaSearch Implementation

## IMPLEMENTATION INSTRUCTIONS

Before making any changes, read and follow all instructions in `\AGENTS.md`.
Treat all applicable checklist requirements as part of this specification.

## Index

- [1. Purpose](#1-purpose)
- [1.1 Git Project Scope](#11-git-project-scope)
- [2. Feature Search Tab and Reuse](#2-feature-search-tab-and-reuse)
- [3. Database Contract](#3-database-contract)
- [4. Result Semantics](#4-result-semantics)
- [5. Available Result Fields](#5-available-result-fields)
- [6. Future Search and Count Queries](#6-future-search-and-count-queries)
- [7. UI Integration](#7-ui-integration)
- [8. Future PGAPI Consumer Requirements](#8-future-pgapi-consumer-requirements)
- [9. Deferred UI and Search Items](#9-deferred-ui-and-search-items)
- [10. Pre-Implementation Decisions](#10-pre-implementation-decisions)

## 1. Purpose

Add the **Feature Search** interface by reusing the GPS Search layout,
controls, form orchestration, results experience, and supporting components.
The new interface must not change existing GPS Search behavior.

This part covers:

1. Creating and positioning the Feature Search tab.
2. Reusing the GPS Search form and result components.
3. Applying the Feature Search-specific control exclusions.
4. Reusing existing result interaction behavior, including sorting,
   pagination, limits, query history, and filename behavior where applicable.
5. Defining database-view prerequisites only when the prescribed GUI cannot be
   supported by the existing read-only database contract.

This part does **not** execute feature searches or implement feature/GPS
matching behavior. Search behavior, including PostGIS feature searches and
the associated result/count query execution, is deferred to a future
specification.

### 1.1 Git Project Scope

<strong style="color: red;">Implementation of this specification must change
only the `nmeaSearch` Git project.</strong>

All required production changes, tests, and directly affected documentation
must be made in nmeaSearch. This specification must not direct implementation
changes to:

1. The `gpsVideoExtraction` Git project. Database views, indexes, migrations,
   provisioning, deprovisioning, and database-role grants are separately
   specified by `kan-48-reccomendations-part1-gpsVideoExtraction.md`.
2. The `gps-api` Git project. Service endpoints, SQL restrictions, row limits,
   timeouts, parameterized server-side filtering, and service-side enforcement
   are PGAPI responsibilities outside this specification.

This scope is validated by the project split: nmeaSearch owns the browser UI,
client-side form and result behavior, and use of the read-only database
contract; gpsVideoExtraction owns extraction schema and lifecycle; gps-api
owns API request handling and enforcement.

The database relations described below are nmeaSearch prerequisites. If a
required field is absent, the nmeaSearch implementation must identify the
contract gap and use the gpsVideoExtraction specification to resolve it; this
specification does not authorize direct schema work in another repository.

## 2. Feature Search Tab and Reuse

1. Add a new tab named exactly `Feature Search`.
2. Place it between `GPS Search` and `Nominatim Search`.
3. Reuse the major GPS Search layout, expandable form area, query-history
   controls, action controls, and results experience.
4. Reuse or extend existing components rather than copy unrelated GPS Search
   implementation. Extensions must preserve all pre-existing GPS Search
   behavior.
5. If an extension would break an existing GPS Search consumer, add a distinct
   Feature Search-specific extension point. Existing components must not begin
   depending on Feature Search-only controls or state.

### 2.1 Top Expandable Section

The Feature Search top expandable section must include the applicable GPS
Search controls except:

1. `When`
2. `Where`
3. `Movement`
4. `Address`
5. `GPS Filters`

The remaining GPS Search controls, including their existing state and display
behavior, must be retained unless a later specification explicitly replaces
them.

### 2.2 More Filters

Reuse the GPS Search `More Filters` structure, but remove these sections from
the Feature Search tab only:

1. `Advanced Filters`
2. `OSM Attributes`

Do not remove these controls from GPS Search. Their Feature Search definitions
will be supplied by a later specification.

### 2.3 Feature Search Results

Add a distinct frame-result view for Feature Search. Reuse the GPS Search
results experience without changing the existing 16-column GPS table.

The frame-result view must support the normal result lifecycle and visual
patterns needed by the GUI, including:

1. Result rendering.
2. Sorting and pagination conventions.
3. Configured record limits.
4. Existing open-filename/App Management behavior where a valid open target is
   available.
5. Empty-result and error presentation using existing application behavior.

The final sentence in `kan-48.txt` does not enumerate the required frame-result
columns; it ends at "should use the columns." Therefore, the exact visible
column list remains unresolved and must be confirmed before implementation.
The data fields in section 5 are available fields for the result renderer, not
an authorization to invent or reorder the final visible column set.

## 3. Database Contract

The nmeaSearch implementation should consume these read-only relations when
they provide the data required by the prescribed GUI:

1. `extracted_nmea_frame_result_view` as the default result source.
2. `extracted_feature_match_view` for feature facets and detection details.

`extracted_nmea_frame_result_view` supplies one row per NMEA record. A future
search implementation must use it for stable GPS/frame result identity.
Feature matching must not replace these rows with one row per detection.

`extracted_feature_match_view` supplies detection-level rows. A future search
implementation may query it for filter choices or match details, or use it in
an `EXISTS` condition while searching the NMEA result view.

<strong style="color: red;">If the GUI cannot obtain a required result or facet
field through those views, document the required database-contract change as
a prerequisite under
`kan-48-reccomendations-part1-gpsVideoExtraction.md`. Do not implement that
schema change in the nmeaSearch project, and do not query extraction tables
directly from nmeaSearch as a substitute. Do not add speculative views
unrelated to a demonstrated GUI requirement.</strong>

## 4. Result Semantics

Render one row per matching NMEA record.

A matching row may include:

1. One or more matching extracted frames.
2. Matching canonical and detected feature names.
3. Maximum matching feature confidence.
4. The associated `file_reference.full_path`.
5. GPS and address fields from `nmea_enriched_view`.

Do not render `frame_feature` directly as the default row. A frame can contain
several detections, and one NMEA record can contain several extracted frames.

Use `EXISTS` or aggregation to preserve NMEA-record identity and prevent
duplicate GPS rows.

## 5. Available Result Fields

Render or retain access to these fields in the initial frame-result area:

| Field | Database field | Purpose |
|---|---|---|
| NMEA record ID | `nmea_id` | Stable result identity |
| Date | `nmea_date` | Match date |
| Time | `nmea_time` | Match time |
| Latitude | `latitude` | GPS display |
| Longitude | `longitude` | GPS display |
| Speed | `speed_mph` | Movement context |
| Elevation | `elevation_feet` | Elevation context |
| State | `state` | Address context |
| Town | `town` | Address context |
| County | `county` | Address context |
| Postcode | `postcode` | Address context |
| Road | `road` | Address context |
| Associated filename | `full_path` | Existing filename display and source association |
| Video frame ID | `video_frame_id` | Stable extracted-frame identity |
| Video offset | `video_offset_ms` | Position within source video |
| Frame source number | `source_frame_number` | Decoder position |
| Extracted JPG path | `storage_path` | Open extracted frame |
| Frame storage state | `storage_state` | Stored/missing/corrupt indicator |
| NMEA match method | `nmea_match_method` | Match quality classification |
| NMEA match delta | `nmea_time_delta_ms` | Match quality |
| Canonical feature | `feature_name` | Stable search value |
| Feature display name | `display_name` | Human-readable result value |
| Feature category | `category` | Optional display/filter value |
| Detected name | `detected_name` | Original normalized model label |
| Detection confidence | `confidence` | Match strength |
| Model name | `model_name` | Model provenance |
| Model version | `model_version` | Result provenance |
| Model type | `model_type` | Model/provider family |
| Inference status | `inference_status` | Completed/failed status |

`full_path` must remain the exact persisted value from `file_reference`. Do
not replace the visible value with a derived MP4 path. A derived path may be
used only as an open-file or clip-navigation target.

## 6. Future Search and Count Queries

The following query patterns are future-search guidance. They are not behavior
to execute in this GUI-only specification.

Use `EXISTS` to find NMEA rows with matching detections:

```sql
SELECT nmea.*
FROM extracted_nmea_frame_result_view AS nmea
WHERE EXISTS (
    SELECT 1
    FROM extracted_feature_match_view AS match
    WHERE match.nmea_id = nmea.nmea_id
      AND match.feature_name = 'person'
      AND match.confidence >= 0.75
      AND match.inference_status = 'completed'
)
LIMIT 100;
```

Combine a PostGIS distance filter at the NMEA-record level with feature
matching:

```sql
SELECT nmea.*
FROM extracted_nmea_frame_result_view AS nmea
WHERE nmea.geom IS NOT NULL
  AND ST_DWithin(
      nmea.geom::geography,
      ST_SetSRID(ST_MakePoint(-82.64, 27.77), 4326)::geography,
      500
  )
  AND EXISTS (
      SELECT 1
      FROM extracted_feature_match_view AS match
      WHERE match.nmea_id = nmea.nmea_id
        AND match.feature_name = 'person'
        AND match.confidence >= 0.75
        AND match.inference_status = 'completed'
  );
```

Count NMEA results rather than detection rows:

```sql
SELECT COUNT(*) AS "TotalRecordCount"
FROM (
    SELECT nmea.nmea_id
    FROM extracted_nmea_frame_result_view AS nmea
    WHERE EXISTS (
        SELECT 1
        FROM extracted_feature_match_view AS match
        WHERE match.nmea_id = nmea.nmea_id
          AND match.feature_name = 'person'
          AND match.confidence >= 0.75
          AND match.inference_status = 'completed'
    )
) AS match_count;
```

Keep count and result queries separate, and apply the configured maximum
record limit consistently to NMEA rows.

## 7. UI Integration

The nmeaSearch implementation must:

1. Add the separate `Feature Search` tab described in section 2.
2. Preserve existing GPS sorting, pagination, limits, and NMEA behavior.
3. Extend, rather than replace, existing GPS form orchestration.
4. Prepare a frame-result mode without enabling feature-search execution.
5. Use `extracted_nmea_frame_result_view` as the default result source if the
   future search result mode requires it.
6. Use `extracted_feature_match_view` only for required feature facets or match
   details when applicable.
7. Render `full_path` as the associated map/source filename.
8. Keep the visible filename equal to the original `file_reference.full_path`.
9. Apply the existing filename rewrite/App Management setting only to a valid
   open-file target.
10. Display `nmea_match_method` and `nmea_time_delta_ms` only when present.
11. Display no frame or feature section for an NMEA row without a valid frame
    match.
12. Leave the existing 16-column GPS table unchanged for the MVP.

## 8. Future PGAPI Consumer Requirements

These requirements apply when the future search behavior is implemented. They
do not authorize search submission in this GUI-only specification.

The future nmeaSearch implementation must:

1. Send parameterized filter values rather than interpolating unsafe input.
2. Preserve the separate count and result requests.
3. Respect PGAPI row limits and SQL timeouts.
4. Surface PGAPI errors using existing error behavior.

PGAPI itself must expose the Kan-48 views read-only. Restriction and role
enforcement are service/database deployment requirements outside this
specification. They must not cause implementation changes in gpsVideoExtraction
or gps-api through this specification.

## 9. Deferred UI and Search Items

The following are not included in this part:

1. Execution of a feature search.
2. Generation or submission of feature-search SQL.
3. New feature or PostGIS filter definitions.
4. Multiple model-run selection behavior.
5. Frame/feature All-combination behavior.
6. Bounding-box overlays.
7. Video clip playback.
8. Event or track aggregation UI.
9. Semantic/vector search.
10. Ollama result verification.
11. `inference_metric` display.
12. Phase 2/significance search.
13. Video-level aggregation.

The Feature Search tab, its prescribed reused controls, its exclusions, and its
frame-result presentation are GUI requirements for this part and must not be
deferred with the search behavior.

## 10. Pre-Implementation Decisions

Before implementing the renderer, confirm:

1. Whether `file_reference.full_path` is always a `.map` path.
2. Whether MP4 open targets should replace `.map` with `.MP4` or use a separate
   source-path mapping.
3. Whether one NMEA record can associate with multiple video frames.
4. Whether the initial renderer shows one representative frame or a frame
   list.
5. Whether only completed inference rows are returned by default.
6. The exact visible frame-result columns, because `kan-48.txt` contains no
   completed column list.

