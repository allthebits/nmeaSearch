# Change Specification: Optimize Feature Search SQL

## Index

- [1. Purpose](#1-purpose)
- [2. Implementation Instructions](#2-implementation-instructions)
- [3. Git Project Scope](#3-git-project-scope)
- [4. Current Behavior](#4-current-behavior)
- [5. Investigation Evidence](#5-investigation-evidence)
- [6. Required Changes](#6-required-changes)
- [7. Exact File Changes](#7-exact-file-changes)
- [8. Query Contract](#8-query-contract)
- [9. Architecture and Compatibility](#9-architecture-and-compatibility)
- [10. Index Strategy](#10-index-strategy)
- [11. Implementation Tasks](#11-implementation-tasks)
- [12. Automated Tests](#12-automated-tests)
- [13. Manual and Performance Verification](#13-manual-and-performance-verification)
- [14. Completion Criteria](#14-completion-criteria)
- [15. Explicit Exclusions](#15-explicit-exclusions)

## 1. Purpose

Reduce Feature Search single-criterion database time from approximately 37
seconds to below one second on representative Feature and Category searches.

Preserve:

1. The existing 12 visible result columns.
2. One result row per NMEA record.
3. Highest-confidence matching detection selection.
4. Stable popup fields from the same detection row.
5. Separate count and result requests.
6. Existing GPS Search behavior.

## 2. Implementation Instructions

Before making changes, read and follow all instructions in
[`AGENTS.md`](../AGENTS.md). Treat every applicable checklist requirement as
part of this specification.

This is a performance correction to an existing feature. Do not rebuild the
renderer, PGAPI service, form controls, popup, or database views.

## 3. Git Project Scope

Implementation is authorized only in the `nmeaSearch` Git project.

This specification does not require or authorize changes to `gps-api`,
`gpsVideoExtraction`, PostgreSQL schema, migrations, views, roles, or indexes.
PGAPI timeout enforcement is specified independently in
`kan-57-gps-api.md`.

## 4. Current Behavior

`js/modules/feature-search-query.js` generates two queries:

1. A count query beginning from
   `extracted_nmea_frame_result_view`.
2. A result query beginning from
   `extracted_nmea_frame_result_view` and using a lateral join to select a
   matching detection.

Conceptual count shape:

```sql
SELECT COUNT(DISTINCT result.nmea_id)
FROM extracted_nmea_frame_result_view AS result
WHERE EXISTS (
  SELECT 1
  FROM extracted_feature_match_view AS match
  WHERE match.nmea_id = result.nmea_id
    AND ...
);
```

Conceptual result shape:

```sql
FROM extracted_nmea_frame_result_view AS result
JOIN LATERAL (
  SELECT match.*
  FROM extracted_feature_match_view AS match
  WHERE match.nmea_id = result.nmea_id
    AND ...
  ORDER BY match.confidence DESC, match.frame_feature_id ASC
  LIMIT 1
) AS selected ON TRUE
```

## 5. Investigation Evidence

Live measurements on the configured database:

| Filter | Current count | Current result | Detection-first count | Detection-first result |
|---|---:|---:|---:|---:|
| Feature = `Agriculture` | 0.54s | 32.80s | ≤0.015s | ≤0.15s |
| Category = `animal` | 10.68s | 32.53s | ≤0.055s | ≤0.16s |

Relation scale:

| Relation | Estimated rows |
|---|---:|
| `nmea_enriched` | 1,393,651 |
| `video_frame` | 723,133 |
| `frame_feature` | 548,634 |
| `frame_inference` | 214,361 |
| `feature` | 65 |

Existing relevant indexes include:

1. `video_frame_nmea_idx`.
2. `feature_name_unique_idx`.
3. `feature_category_idx`.
4. `frame_feature_feature_idx`.
5. `frame_feature_feature_confidence_idx`.
6. `frame_feature_inference_idx`.
7. `frame_feature_inference_feature_idx`.
8. `frame_inference_frame_idx`.

The primary issue is NMEA-first correlation and repeated nested probes, not
missing base indexes.

## 6. Required Changes

### 6.1 ADDED

Add:

1. Detection-first count SQL.
2. A materialized matching-detection CTE for result SQL.
3. Generated-SQL tests proving the new join order.
4. A documented repeatable performance benchmark.

### 6.2 MODIFIED

Modify:

1. `createFeatureSearchCountSql`.
2. `createFeatureSearchSql`.
3. Tests that assert the previous NMEA-first/lateral shape.

### 6.3 REMOVED

Remove from generated Feature Search result SQL:

1. The NMEA-first `JOIN LATERAL` detection lookup.
2. The count query's dependency on
   `extracted_nmea_frame_result_view`.

Do not remove helpers still used by another tested consumer.

## 7. Exact File Changes

### 7.1 `nmeaSearch/js/modules/feature-search-query.js`

Replace the implementation of `createFeatureSearchCountSql`.

Required shape:

```js
export function createFeatureSearchCountSql(filters) {
  const matching = createFeatureMatchConditions(filters);
  return [
    'SELECT COUNT(*) AS "TotalRecordCount"',
    'FROM (',
    '  SELECT DISTINCT match.nmea_id',
    '  FROM extracted_feature_match_view AS match',
    '  WHERE ' + matching.join('\n    AND '),
    ') AS matching_nmea'
  ].join('\n');
}
```

Requirements:

1. Count directly from `extracted_feature_match_view`.
2. Count distinct `match.nmea_id`.
3. Apply Feature, Category, and Confidence predicates to the same row.
4. Do not reference `extracted_nmea_frame_result_view`.
5. Preserve SQL escaping and validation.

Replace the implementation of `createFeatureSearchSql`.

Required conceptual SQL:

```sql
SELECT <current visible and popup fields>
FROM (
  SELECT DISTINCT ON (match.nmea_id)
    match.*
  FROM extracted_feature_match_view AS match
  WHERE <Feature/Category/Confidence predicates>
  ORDER BY
    match.nmea_id,
    match.confidence DESC,
    match.frame_feature_id ASC
) AS selected
ORDER BY
  selected.nmea_date DESC,
  selected.nmea_time DESC,
  selected.nmea_id DESC
LIMIT <configured limit>;
```

Requirements:

1. The outer query must begin with `SELECT` so gps-api accepts it.
2. Detection filtering must occur inside the derived `selected` query.
3. `DISTINCT ON (match.nmea_id)` must select one detection per NMEA.
4. Select highest confidence, then lowest `frame_feature_id`.
5. Return the already-complete NMEA and frame fields from the selected match.
6. Apply sorting and the configured limit after the one-row-per-NMEA reduction.
7. No `JOIN LATERAL` remains in the generated result query.
8. Preserve no-limit behavior.

`createFeatureMatchExists` may remain only if another tested consumer uses
it. It must not be used by count or result generation for this specification.

### 7.2 `nmeaSearch/tests/feature-search.test.mjs`

Replace assertions for:

1. `COUNT(DISTINCT result.nmea_id)`.
2. `FROM extracted_nmea_frame_result_view AS result` in count SQL.
3. NMEA-first lateral result matching.

Add assertions for:

1. Count uses `SELECT DISTINCT match.nmea_id`.
2. Count does not reference `extracted_nmea_frame_result_view`.
3. Result begins with `WITH selected AS MATERIALIZED`.
4. `DISTINCT ON (match.nmea_id)` is present.
5. Feature, Category, and Confidence predicates appear on the same `match`
   row.
6. Ordering is confidence descending, frame-feature ID ascending.
7. The result query does not rejoin the representative NMEA result view for
   every selected row.
8. No `JOIN LATERAL` exists.
9. Every visible and popup result field remains present exactly once.
10. Feature-only, Category-only, combined, limited, and unlimited queries.

### 7.3 `nmeaSearch/js/modules/feature-search.js`

No intentional production change is required unless generated query behavior
requires adaptation.

Do not change:

1. Two-request count/result sequencing.
2. Total count mapping.
3. Renderer invocation.
4. Query history.
5. SQL preview.
6. Search timing.
7. Mock Data behavior.

### 7.4 `nmeaSearch/README.md`

Document:

1. Feature Search filters the matching detections before loading NMEA rows.
2. One detection is selected per NMEA by highest confidence then lowest
   detection ID.
3. Count and result queries remain separate.

## 8. Query Contract

The rewritten result query must return:

### Visible fields

1. `nmea_id`
2. `nmea_date`
3. `nmea_time`
4. `latitude`
5. `longitude`
6. `elevation_feet`
7. `full_path`
8. `storage_path`
9. `video_frame_id`
10. `video_offset_ms`
11. `feature_name`
12. `category`
13. `confidence`

Latitude and longitude form one GPS-Point column in the current 12-column UI.

### Popup fields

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

All detection/model fields must originate from the same `selected` row.

## 9. Architecture and Compatibility

1. Keep `extracted_feature_match_view` as the detection contract.
2. Keep `extracted_nmea_frame_result_view` as the representative-frame
   contract.
3. Preserve output aliases and renderer compatibility.
4. Preserve one result row per NMEA.
5. Preserve separate count and result requests.
6. Preserve GPS Search.
7. Preserve read-only PGAPI access.
8. Do not add a new database client or dependency.

## 10. Index Strategy

Do not add an index during the initial implementation.

After rewriting, collect:

1. Feature = `Agriculture`.
2. Category = `animal`.
3. Confidence = `0.35`.
4. Multi-feature and multi-category combinations.

Use `EXPLAIN (ANALYZE, BUFFERS)` for each. Add an index only if the rewritten
plan shows a remaining large scan and a new index measurably improves the
target. Existing indexes must be recorded in the benchmark notes.

## 11. Implementation Tasks

1. Rewrite `createFeatureSearchCountSql`.
2. Rewrite `createFeatureSearchSql`.
3. Preserve exact output fields and escaping.
4. Remove generated lateral result matching.
5. Update `tests/feature-search.test.mjs`.
6. Run the full nmeaSearch test suite.
7. Run measured Feature and Category plans and record execution times.
8. Update `README.md`.

## 12. Automated Tests

Add or update tests for:

1. Feature-only query.
2. Category-only query.
3. Confidence-only query.
4. Combined Feature/Category/Confidence query.
5. Materialized `selected` CTE.
6. `DISTINCT ON (match.nmea_id)`.
7. Deterministic highest-confidence/lowest-ID ordering.
8. Count without `extracted_nmea_frame_result_view`.
9. Result without `JOIN LATERAL`.
10. Exact visible and popup field coverage.
11. Limited and unlimited result behavior.
12. Existing two-request, renderer, popup, and history regressions.

Run:

```bash
cd /mnt/wsl/develop/git/nmeaSearch
node --test tests/*.test.mjs
```

## 13. Manual and Performance Verification

1. Open Feature Search.
2. Search Feature = `Agriculture`.
3. Record count time and result time from `Search Time`.
4. Search Category = `animal`.
5. Record count and result time.
6. Search a common feature with results.
7. Confirm:
   - One row per NMEA.
   - Current 12 columns.
   - Correct popup values.
   - Correct pagination and sorting.
8. Run generated queries through `EXPLAIN (ANALYZE, BUFFERS)`.
9. Confirm execution begins from the matching detection set.

Performance target:

1. Representative count below 1 second.
2. Representative result below 1 second.

## 14. Completion Criteria

1. Count and result SQL are detection-first.
2. Representative count and result execution are below one second.
3. One-row-per-NMEA semantics remain correct.
4. Detection/model/popup fields come from one deterministic row.
5. Current UI and PGAPI response behavior are unchanged.
6. No schema, migration, view, or speculative index is added.
7. All nmeaSearch tests pass.
8. Measured plan and timing evidence is recorded.

## 15. Explicit Exclusions

1. gps-api changes.
2. PostgreSQL schema/view changes.
3. New indexes without measured need.
4. New filters or result columns.
5. Video-level aggregation.
6. Materialized count/result tables.
7. PGAPI timeout implementation.
