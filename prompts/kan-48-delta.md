# Change Specification: Kan-48 Remaining Feature Search Implementation

## Index

- [1. Purpose](#1-purpose)
- [2. Implementation Instructions](#2-implementation-instructions)
- [3. Git Project Scope](#3-git-project-scope)
- [4. Current Baseline](#4-current-baseline)
- [5. Already Satisfied Recommendations](#5-already-satisfied-recommendations)
- [6. Remaining Recommended MVP](#6-remaining-recommended-mvp)
- [7. Later Recommendations Not Implemented](#7-later-recommendations-not-implemented)
- [8. Search Controls](#8-search-controls)
- [9. Query and Result Semantics](#9-query-and-result-semantics)
- [10. Database and Performance Work](#10-database-and-performance-work)
- [11. PGAPI and Security](#11-pgapi-and-security)
- [12. Architecture and Compatibility](#12-architecture-and-compatibility)
- [13. Implementation Tasks](#13-implementation-tasks)
- [14. Automated Tests](#14-automated-tests)
- [15. Manual Verification](#15-manual-verification)
- [16. Completion Criteria](#16-completion-criteria)
- [17. Explicit Exclusions](#17-explicit-exclusions)

## 1. Purpose

Complete the executable Feature Search behavior recommended by
`kan-48-reccomendations.md` and left outside the completed Part 1 foundation.

The existing Part 1 work supplies:

1. The Feature Search tab and result renderer.
2. Read-only extraction views and role grants.
3. A 12-column result contract.
4. Mock-data rendering and reusable detail popup behavior.

This change adds the first executable filter controls, Feature Search query
generation, PGAPI execution, count behavior, and result adaptation needed to
use real database data. The first version searches only by:

1. Feature.
2. Category.
3. Confidence.

It does not rebuild the completed result table, popup, or database foundation.

## 2. Implementation Instructions

Before making changes, read and follow all instructions in the applicable
`AGENTS.md` files. Treat all relevant repository checklist requirements as
part of this specification.

Reuse the established GPS Search form, query-history, SQL-preview, service,
sorting, pagination, filename, and error patterns. Do not create a parallel
database client, result table, or search framework when an extension of the
existing component can preserve behavior.

## 3. Git Project Scope

The remaining recommended behavior spans two Git projects:

1. `nmeaSearch`
   - Feature Search controls.
   - Search/count query construction.
   - PGAPI request execution.
   - Real result rendering and error handling.
   - Any client-side structured filter/request behavior.
2. `gpsVideoExtraction`
   - Only migration/index/view changes demonstrated by measured query-plan or
     result-contract gaps.
   - No new index may be added merely because it appears as a candidate in
     the recommendation.

`gps-api` changes are permitted only if a later implementation chooses the
structured read-only endpoint described in section 11 instead of the current
arbitrary-`SELECT` endpoint. This delta does not require that gps-api change.

## 4. Current Baseline

Implemented:

1. A distinct Feature Search tab between GPS Search and Nominatim Search.
2. A separate 12-column frame-result renderer.
   - NMEA ID
   - Date
   - Time
   - GPS-Point
   - Elevation
   - Filename
   - JPG
   - Frame ID
   - Offset ms
   - Feature
   - Category
   - Confidence
3. Sorting, pagination, limits, mock results, empty/error presentation, filename
   rewriting, and open-file behavior.
4. `extracted_feature_match_view`, which fulfills the original
   `extracted_frame_feature_view` detection-level purpose.
5. `extracted_nmea_frame_result_view`, which fulfills the one-row-per-NMEA
   result-source purpose corresponding to the original
   `extracted_frame_search_view` recommendation.
6. Versioned migration, deprovision ordering, supporting indexes, and
   read-only PGAPI grants.
7. Representative-frame selection and one-row-per-NMEA semantics.
8. A clickable NMEA ID that opens a reusable popup with:
   - Feature: Display Name, Detected Name, Frame #, Storage, NMEA Match,
     Delta ms.
   - Classification: Model name, Model version, Model type, Inference
     status.
   - Location: Speed, State, Town, County, Postcode, Road.
9. Mock-data UI verification without real query execution.
10. The Feature Search form currently retains its compact filter shell, an
    isolated `Mock Data` button, Maximum records control, deferred More Filters
    area, query-history shell, disabled SQL action, and disabled global Search
    action.

Not implemented:

1. Real Feature Search SQL generation or submission.
2. Feature Search filters and defaults.
3. Feature facet data loading.
4. Real Feature Search execution for Feature, Category, and Confidence.
5. Feature-search count queries.
6. Multiple-feature combination behavior.
7. Real mapping from matching detections into the final one-row-per-NMEA
   result object.
8. Feature Search query history and SQL-preview execution.
9. Video/clip aggregation.

## 5. Already Satisfied Recommendations

The following are not missing even though names or shapes differ from the
original recommendation:

1. Do not modify `nmea_enriched_view`.
2. Preserve the existing 16-column GPS table.
3. Use an extraction-specific detection view:
   - Implemented as `extracted_feature_match_view`.
4. Use a stable one-row-per-NMEA result view:
   - Implemented as `extracted_nmea_frame_result_view`.
5. Preserve `feature_occurrence_view`.
6. Use `file_reference.full_path` in results.
7. Preserve sorting, pagination, limits, filename behavior, and detail
   interaction patterns.
8. Grant read-only access and reject effective PGAPI extraction-table writes.
9. Track applied migrations iimpln `schema_version`.
10. Drop dependent views before referenced tables.

The original names `extracted_frame_feature_view` and
`extracted_frame_search_view` are therefore not separately required unless a
measured implementation gap demonstrates that the implemented views cannot
support the prescribed queries.

## 6. Remaining Recommended MVP

### 6.1 nmeaSearch Controls

Add a Feature Search-specific **Extracted Video** filter area containing only
the controls required by the first executable version:

1. Canonical feature multi-select.
2. Feature category multi-select.
3. Minimum confidence.

Feature and Category selections are multi-select. A result must match at least
one selected feature when features are selected and at least one selected
category when categories are selected. Confidence is a numeric minimum.

The controls may be placed in the existing **More Filters** area or as a
Feature Search-specific section within the top expandable form, but the
current UI hierarchy, compact layout, `Mock Data` button, and result table must
remain intact.

No model, model type/version, phase/stage, inference status, storage state,
NMEA-match, address, GPS distance, or movement controls are part of this first
search version.

### 6.2 Existing GPS and Address Controls

The historical Part 1 GPS-control exclusions remain in force for this first
version. No existing GPS Search coordinate, distance, address, or movement
control is reused as an active Feature Search filter.

### 6.3 Search Facets

Populate facets from read-only relations:

1. Feature choices from `feature`.
2. Category choices from distinct nonblank `feature.category` values.

Facet loading must fail visibly using existing error behavior and must not
embed inferred or hard-coded production feature catalogs in nmeaSearch.

## 7. Later Recommendations Not Implemented

The following master-document recommendations remain intentionally unbuilt:

1. Feature `All` combination mode and other multi-feature semantics beyond
   matching any selected feature.
2. Video-level and clip-level aggregation.
3. Bounding-box search or overlays.
4. Phase 2, novelty, and significance filters.
5. Source-video clip playback.
6. Temporal neighbor searches.
7. Semantic or vector search.
8. Ollama result verification.
9. Inference-metric display or model-comparison UI.
10. Materialized match counts.
11. Event/clip schema.
12. Persisted source-MP4 mapping.
13. Model name, version, and type filters.
14. Analysis phase/stage filters.
15. Inference-status, frame-storage, NMEA-match, and match-delta filters.
16. PostGIS, address, movement, and other GPS Search filters in Feature Search.

These remain excluded unless a later specification explicitly schedules them.
Their absence must not block the recommended frame-level search MVP.

## 8. Search Controls

Implement Feature Search controls as an extension of the existing form
infrastructure:

1. Use distinct IDs and state storage from GPS Search.
2. Reuse components for limit selection, query history, SQL preview, clear
   behavior, and validation where practical.
3. Do not allow Feature Search controls to mutate GPS Search state.
4. Preserve exact canonical values separately from display labels.
5. Keep detected names read-only result/detail data.
6. When multiple Feature values are selected, use `Any` semantics only.
7. When multiple Category values are selected, use `Any` semantics only.
8. Combine Feature and Category criteria with `AND`; alternatives within each
   multi-select combine with `OR`.
9. Confidence is the shared minimum applied to every candidate detection.
10. No query may be submitted when every control is empty; return a clear
    validation message instead.

Mock Data remains development/test-only and must not be submitted or treated
as a production result source.

## 9. Query and Result Semantics

### 9.1 Base Result Source

Use `extracted_nmea_frame_result_view` as the stable result identity source.

Feature, Category, and Confidence matching must use `EXISTS` against
`extracted_feature_match_view` so detection rows do not duplicate NMEA result
rows.

The count and result queries must remain separate.

### 9.2 Result Adaptation

For each matching NMEA row, provide every field required by the current
12-column renderer:

1. `nmea_id`
2. `nmea_date`
3. `nmea_time`
4. `latitude` and `longitude`, rendered as one GPS-Point value
5. `elevation_feet`
6. `full_path`
7. `storage_path`
8. `video_frame_id`
9. `video_offset_ms`
10. `feature_name`
11. `category`
12. `confidence`

Also provide every field used by the current NMEA popup:

1. `display_name`
2. `detected_name`
3. `source_frame_number`
4. `storage_state`
5. `nmea_match_method`
6. `nmea_time_delta_ms`
7. `model_name`
8. `model_version`
9. `model_type`
10. `inference_status`
11. `speed_mph`
12. `state`
13. `town`
14. `county`
15. `postcode`
16. `road`

The row must preserve the representative frame fields from
`extracted_nmea_frame_result_view` and choose one matching detection row that
supplies the feature/category/confidence and popup fields.

Recommended deterministic detection selection: after applying the active
Feature, Category, and Confidence predicates, choose the matching
`extracted_feature_match_view` row with the highest confidence, then lowest
`frame_feature_id`. This keeps all detection/model detail fields from the same
row.

If the implemented views cannot return that contract efficiently, add the
smallest approved aggregation query or view change in gpsVideoExtraction and
update the corresponding provisioning, deprovisioning, grants, and tests.

### 9.3 Count Behavior

Count distinct `nmea_id` rows from the filtered NMEA result view.

Do not count:

1. Detection rows.
2. Unaggregated inference rows.
3. Duplicate feature matches.

Apply the configured maximum record limit only to the result query, after
semantic grouping, and preserve the total count returned by the separate count
query.

### 9.4 Feature and Category Combination Behavior

Feature selections:

```sql
EXISTS (
  SELECT 1
  FROM extracted_feature_match_view AS match
  WHERE match.nmea_id = result.nmea_id
    AND match.feature_name IN (...)
)
```

Category selections use the same matching row and an `OR`/`IN` comparison
against `match.category`.

When both Feature and Category selections exist, combine both conditions on
the same `extracted_feature_match_view` row, not independent correlated
subqueries that could combine different detections. Apply the confidence
predicate to that same row.

All values must be parameterized or safely encoded using a future structured
PGAPI contract. Do not interpolate raw client input into SQL.

## 10. Database and Performance Work

Before adding new indexes:

1. Capture representative Feature, Category, and Confidence query shapes.
2. Confirm category and confidence join/filter behavior through
   `extracted_feature_match_view`.
3. Run `EXPLAIN (ANALYZE, BUFFERS)`.
4. Add only indexes that improve a verified access pattern.

Candidate coverage from the recommendation:

1. Existing `frame_feature_feature_confidence_idx`.
2. Existing `frame_feature_inference_feature_idx`.
3. Existing feature-name/category indexes.

These objects are already present where applicable; do not recreate them
speculatively. Do not add model/status, storage-state, NMEA-match, or spatial
indexes for this first version solely because they are candidates in the
master recommendation.

Add no model, Phase 2, frame-analysis, spatial, materialized aggregation, or
clip indexes until the corresponding feature is scheduled.

## 11. PGAPI and Security

Preferred implementation:

1. Continue using the existing read-only PGAPI connection role.
2. Submit only single read-only result and count requests.
3. Preserve the existing five-second timeout and row-limit behavior.
4. Surface count and result failures independently with existing error
   presentation.
5. Never grant write privileges to the read-only role.

Parameterized client values are required. If the arbitrary-`SELECT` endpoint
cannot safely support parameterized complex filters, implement a structured
read-only PGAPI endpoint in gps-api that:

1. Accepts validated typed filter objects.
2. Builds parameterized SQL server-side.
3. Applies statement timeouts and row limits.
4. Separates count and result operations.
5. Keeps this endpoint read-only.

That endpoint is an optional implementation path, not a requirement if safe
parameterized execution is otherwise available.

## 12. Architecture and Compatibility

Preserve:

1. Existing GPS Search controls, SQL, endpoint, and 16-column result table.
2. Feature Search tab placement and existing frame-result renderer.
3. Existing filename rewrite/open-file and detail-popup behavior.
4. Sorting, pagination, query history, and SQL preview interactions.
5. Existing role separation and read-only enforcement.

Reuse or extend existing form, results, service, and history modules. Do not
duplicate GPS Search implementation merely to change the source table or
filter schema.

## 13. Implementation Tasks

1. Add Feature Search control composition and isolated state.
2. Load feature and category facet choices through read-only queries.
3. Implement validation and documented defaults.
4. Implement Feature, Category, and Confidence result query generation with
   `EXISTS`.
5. Implement matching NMEA count generation.
6. Select a single deterministic matching detection and adapt all required
   fields to the established renderer and popup row contract.
7. Execute count and result requests through PGAPI using the existing service
   error handling.
8. Enable the Feature Search Search action only when a valid real query can be
   generated.
9. Integrate query history and SQL preview.
10. Implement multi-select Any semantics for Feature and Category.
11. Add PostgreSQL parameterization or the optional structured endpoint.
12. Run representative query plans and add only justified indexes.
13. Update directly affected README and operational documentation.
14. Remove or hide mock-data wiring only when real execution is proven; retain
    it behind an explicit development-only mechanism if continued testing is
    useful.

## 14. Automated Tests

Add focused tests for:

1. Feature and category facet rendering/loading.
2. Minimum-confidence validation, including blank, invalid, and out-of-range
   values.
3. Multiple Feature and Category selections use Any semantics.
4. Feature and Category criteria apply to the same detection row.
5. One-row-per-NMEA result identity.
6. Exact 12-column result mapping and exact NMEA popup mapping.
7. Deterministic highest-confidence/lowest-ID detection selection.
8. Separate count and result requests.
9. Count distinct NMEA records rather than detections.
10. Safe parameter handling or structured endpoint request validation.
11. Existing mock renderer and current GPS behavior remain regression-safe.
12. PGAPI failure, empty-result, and timeout/error presentation.

Run each repository's existing relevant suite and the full suite where
practical. Do not report completion while any relevant test fails.

## 15. Manual Verification

1. Open Feature Search.
2. Select a canonical feature and category.
3. Set minimum confidence.
4. Execute the search.
5. Confirm the result columns are NMEA ID, Date, Time, GPS-Point, Elevation,
   Filename, JPG, Frame ID, Offset ms, Feature, Category, and Confidence.
6. Confirm result rows represent NMEA records, not duplicate detections.
7. Confirm footer count equals filtered NMEA records while the table shows only
   the configured result limit.
8. Open detail popups and verify feature/model values match the same result.
9. Test multiple features and categories and confirm Any semantics within
   each control and AND semantics between the controls.
10. Open GPS Search and verify its behavior is unchanged.
11. Repeat count/result queries with `EXPLAIN` in the target environment and
    record the justified index decision.

## 16. Completion Criteria

The executable recommended MVP is complete when:

1. Real Feature, Category, and Confidence controls exist.
2. Feature and category facets load from read-only data.
3. Feature, Category, and Confidence filters execute with the documented
   same-detection semantics.
4. One-row-per-NMEA behavior is preserved.
5. Count and result queries use the correct NMEA identity.
6. Results populate the established 12-column renderer and NMEA detail popup.
7. Query history and SQL preview follow existing behavior.
8. PGAPI access remains read-only and values are parameterized.
9. Verified query plans justify all added indexes.
10. Existing GPS, Nominatim, App Management, and current mock behavior remain
    regression-safe.
11. Relevant tests and manual search verification pass.

## 17. Explicit Exclusions

The following do not belong in this delta's completion:

1. Video-level or clip aggregation.
2. Event/clip tables.
3. Bounding-box overlays.
4. Phase 2, novelty, or significance filters.
5. Source-video playback.
6. Semantic/vector search.
7. Ollama verification.
8. Inference metrics/model comparison.
9. Materialized search counts.
10. A persisted source-MP4 reference.
11. Unrequested gpsVideoExtraction or gps-api refactors.
12. Feature Search controls for model, model version/type, phase/stage,
    inference status, storage state, NMEA match, match delta, address,
    movement, or GPS distance.
13. `All` feature-combination mode.
