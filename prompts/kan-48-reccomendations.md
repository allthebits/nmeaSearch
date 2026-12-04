# Recommendations: Searching Extracted Video Features from nmeaSearch

## Index

- [1. Scope](#1-scope)
- [2. Existing nmeaSearch Query Architecture](#2-existing-nmeasearch-query-architecture)
- [3. Available gpsVideoExtraction Data](#3-available-gpsvideoextraction-data)
- [4. Search Data-Model Recommendation](#4-search-data-model-recommendation)
  - [4.1 Feature-occurrence view](#41-feature-occurrence-view)
  - [4.2 Frame-level view](#42-frame-level-view)
  - [4.3 `feature_occurrence_view`](#43-feature_occurrence_view)
- [5. Existing `nmea_enriched_view`](#5-existing-nmea_enriched_view)
- [6. View Indexes and Performance](#6-view-indexes-and-performance)
- [7. More Filters Recommendations](#7-more-filters-recommendations)
- [8. GPS Filters Recommendations](#8-gps-filters-recommendations)
- [9. Feature-Combinations](#9-feature-combinations)
- [10. Frame-Result Renderer](#10-frame-result-renderer)
- [11. Video-Level Aggregation](#11-video-level-aggregation)
- [12. Count and Limit Behavior](#12-count-and-limit-behavior)
- [13. Database Security and PGAPI](#13-database-security-and-pgapi)
- [14. Migration and Deployment](#14-migration-and-deployment)
- [15. Recommended MVP](#15-recommended-mvp)
- [16. Key Risks](#16-key-risks)
- [17. Unresolved Decisions](#17-unresolved-decisions)

## 1. Scope

NOTE:  This file produced kan-48-recommnedations-part1-nmeaSearch.md, kan-48-recommnedations-part1-gpsVideoExtraction.md
```bash
Simplify kan-48-reccomendations.md into what is needed in order to search for matches to be rendered into the results area as mentioned in section "10. Frame-Result Renderer". 
Add the associated: file_reference.full_path to this list of fields to be rendered in the results.
What table modifications, new views and/or indexes are required. What other details are required for this?
Write this out to kan-48-reccomendations-part1.md

In file kan-48-reccomendations-part1.md, in section "6. Views" provide an explanation for what each view will be used for, ensureing it is clear the purpose of the view for the application.
--

In kan-48-reccomendations-part1.md - what will the initial  Search UI look like, and what kinds of searches will I be able to do.
--

In kan-48-reccomendations-part1.md - section 11 Deferred Items, change this to a numbered bulleted list
--

Should kan-48-reccomendations-part1.md be implemented in nmeaSearch or gpsVideoExtraction
-- 

Convert kan-48-reccomendations-part1.md into 2 files:
    1. kan-48-reccomendations-part1-nmeaSearch.md - will comntain ONLY parts to be implemented in nmeaSearch
    2. kan-48-reccomendations-part1-gpsVideoExtraction.md - will comntain ONLY parts to be implemented in gpsVideoExtraction
```

This document reviews how nmeaSearch **More Filters** and **GPS Filters** can
search extracted video features stored by gpsVideoExtraction.

No source code was changed during this review.

The recommendations cover existing nmeaSearch behavior, available
gpsVideoExtraction objects, UI and SQL patterns, proposed database views,
security, performance and a recommended MVP.

## 2. Existing nmeaSearch Query Architecture

nmeaSearch is a static browser application that sends SQL to a configured
PostgreSQL API endpoint.

The active GPS search form is
[gps-search-form-builder.js](/mnt/wsl/develop/git/nmeaSearch/js/modules/gps-search-form-builder.js).
It generates SQL beginning with:

```sql
SELECT * FROM nmea_enriched_view
```

It then adds `AND` conditions from date/time, state/town/county/postcode,
speed/elevation, road/class/type, record ID, OSM fields, latitude/longitude,
distance, and JSONB `extratags` conditions.

The form supports an editable SQL preview and query history. Search submission
sends SQL in a JSON `{"sql": "..."}` request through
[apiService.js](/mnt/wsl/develop/git/nmeaSearch/js/services/apiService.js).

The existing results table is fixed at 16 GPS-oriented columns in
[nmeaSearch.html](/mnt/wsl/develop/git/nmeaSearch/nmeaSearch.html).
Extracted-frame results should use a separate results mode or a replaceable
results renderer. The existing 16-column GPS table should remain unchanged for
normal NMEA searches.

## 3. Available gpsVideoExtraction Data

The gpsVideoExtraction PostgreSQL migrations provide:

| Object | Purpose |
|---|---|
| `video_frame` | One extracted sampled frame, including source video reference, video offset, JPG path, NMEA association and storage state |
| `analysis_execution` | Persistent pending, running, completed, failed or blocked frame-analysis state |
| `frame_inference` | Model, model version, provider type, phase/stage, threshold and inference status |
| `feature` | Canonical feature name, display name, category, interest flag and interest weight |
| `feature_alias` | Alternative detected names mapped to canonical features |
| `frame_feature` | One detected feature occurrence, confidence and optional bounding box |
| `frame_analysis` | Novelty, significance, decision reason and Phase 2 selection |
| `feature_occurrence_view` | Canonical feature occurrence counts |
| `inference_metric` | Model request attempts, duration, retries and success/error metrics |

The primary relationship is:

```text
nmea_enriched_view
  -> video_frame.nmea_enriched_id
  -> video_frame.id
  -> frame_inference.video_frame_id
  -> frame_feature.frame_inference_id
  -> feature.id
```

`file_reference.full_path` is reached through
`video_frame.file_ref_id -> file_reference.id`.
The source MP4 mapping is currently derived by replacing the video suffix with
`.map`; it is not represented explicitly as a source-video column.

Important search-quality fields include:

- `video_frame.nmea_match_method`: `exact`, `nearest`, `interpolated` or
  `unavailable`
- `video_frame.nmea_time_delta_ms`
- `video_frame.storage_state`: `stored`, `archived`, `purged`, `missing` or
  `corrupt`
- `frame_feature.confidence`
- `frame_inference.status`
- `frame_inference.model_name` and `model_version`
- `frame_analysis.requires_phase2`,
  `novelty_score` and `significance_score`

## 4. Search Data-Model Recommendation

Do not make `nmea_enriched_view` return extraction results directly.

It represents one GPS record and is used by existing nmeaSearch queries.
Adding extraction joins would create duplicate GPS rows for frames, feature
occurrences and model runs, alter existing count behavior and couple GPS search
performance to extraction state.

Preserve `nmea_enriched_view` and add extraction-specific views.

### 4.1 Feature-occurrence view

Create `extracted_frame_feature_view`, one row per detected feature occurrence:

```sql
CREATE OR REPLACE VIEW extracted_frame_feature_view AS
SELECT
    frame.id AS video_frame_id,
    frame.file_ref_id,
    frame.nmea_enriched_id,
    frame.source_frame_number,
    frame.video_offset_ms,
    frame.presentation_timestamp,
    frame.storage_path,
    frame.storage_state,
    frame.nmea_match_method,
    frame.nmea_time_delta_ms,
    source.full_path,
    inference.id AS frame_inference_id,
    inference.model_name,
    inference.model_type,
    inference.model_version,
    inference.confidence_threshold,
    inference.analysis_phase,
    inference.analysis_stage,
    inference.status AS inference_status,
    detected.id AS frame_feature_id,
    detected.detected_name,
    detected.confidence,
    detected.bbox_x1,
    detected.bbox_y1,
    detected.bbox_x2,
    detected.bbox_y2,
    feature.id AS feature_id,
    feature.feature_name,
    feature.display_name,
    feature.category,
    feature.is_interesting,
    feature.interest_weight,
    nmea.id AS nmea_id,
    nmea.nmea_date,
    nmea.nmea_time,
    nmea.latitude,
    nmea.longitude,
    nmea.geom,
    nmea.speed_mph,
    nmea.elevation_feet,
    nmea.state,
    nmea.town,
    nmea.county,
    nmea.postcode,
    nmea.road,
    nmea.class,
    nmea.type,
    nmea.extratags
FROM video_frame AS frame
JOIN file_reference AS source
  ON source.id = frame.file_ref_id
LEFT JOIN nmea_enriched_view AS nmea
  ON nmea.id = frame.nmea_enriched_id
JOIN frame_inference AS inference
  ON inference.video_frame_id = frame.id
JOIN frame_feature AS detected
  ON detected.frame_inference_id = inference.id
JOIN feature
  ON feature.id = detected.feature_id;
```

Use this view for one canonical feature, bounding boxes, model/provider
filtering, confidence filtering and detection-level result lists.

### 4.2 Frame-level view

Create `extracted_frame_search_view`, one row per frame:

```sql
CREATE OR REPLACE VIEW extracted_frame_search_view AS
SELECT
    frame.id AS video_frame_id,
    frame.file_ref_id,
    frame.nmea_enriched_id,
    frame.source_frame_number,
    frame.video_offset_ms,
    frame.presentation_timestamp,
    frame.storage_path,
    frame.storage_state,
    frame.nmea_match_method,
    frame.nmea_time_delta_ms,
    frame.width,
    frame.height,
    source.full_path,
    nmea.nmea_date,
    nmea.nmea_time,
    nmea.latitude,
    nmea.longitude,
    nmea.geom,
    nmea.speed_mph,
    nmea.elevation_feet,
    nmea.state,
    nmea.town,
    nmea.county,
    nmea.postcode,
    nmea.road,
    nmea.class,
    nmea.type,
    nmea.extratags,
    analysis.requires_phase2,
    analysis.novelty_score,
    analysis.significance_score,
    analysis.decision_reason,
    analysis.analysis_version
FROM video_frame AS frame
JOIN file_reference AS source
  ON source.id = frame.file_ref_id
LEFT JOIN nmea_enriched_view AS nmea
  ON nmea.id = frame.nmea_enriched_id
LEFT JOIN LATERAL (
    SELECT
        result.requires_phase2,
        result.novelty_score,
        result.significance_score,
        result.decision_reason,
        result.analysis_version
    FROM frame_analysis AS result
    WHERE result.video_frame_id = frame.id
    ORDER BY result.created_at DESC, result.id DESC
    LIMIT 1
) AS analysis ON TRUE;
```

Use this view for frame pagination and frame-result rendering. Feature matching
should use `EXISTS` so one frame remains one result row:

```sql
SELECT frame.*
FROM extracted_frame_search_view AS frame
WHERE EXISTS (
    SELECT 1
    FROM extracted_frame_feature_view AS detected
    WHERE detected.video_frame_id = frame.video_frame_id
      AND detected.feature_name = 'person'
      AND detected.confidence >= 0.75
      AND detected.inference_status = 'completed'
);
```

### 4.3 `feature_occurrence_view`

Keep `feature_occurrence_view` for catalog and occurrence-count facets.

Do not use it as the main frame-search view because it has no frame, video,
GPS or timestamp fields.

## 5. Existing `nmea_enriched_view`

No initial modification is recommended.

Keep it backward-compatible and authoritative for:

- NMEA record identity
- Date and time
- Speed and elevation
- Latitude and longitude
- PostGIS geometry
- Address fields
- OSM extra tags
- `full_path`

The extraction views join to it by NMEA record ID. A future materialized
summary view may be justified for repeated video/road aggregation, but it
should not replace `nmea_enriched_view`.

## 6. View Indexes and Performance

Views do not create indexes. Add indexes to underlying tables only after
validating the access pattern with `EXPLAIN (ANALYZE, BUFFERS)`.

Candidate indexes:

```sql
CREATE INDEX IF NOT EXISTS frame_feature_feature_confidence_idx
    ON frame_feature (feature_id, confidence DESC);

CREATE INDEX IF NOT EXISTS frame_inference_frame_status_idx
    ON frame_inference (video_frame_id, status);

CREATE INDEX IF NOT EXISTS frame_analysis_video_frame_created_idx
    ON frame_analysis (video_frame_id, created_at DESC);

CREATE INDEX IF NOT EXISTS video_frame_nmea_storage_idx
    ON video_frame (nmea_enriched_id, storage_state);

CREATE INDEX IF NOT EXISTS video_frame_file_offset_idx
    ON video_frame (file_ref_id, video_offset_ms);
```

Confirm existing geometry and NMEA indexes before adding more indexes.

## 7. More Filters Recommendations

Add an **Extracted Video** section under **More Filters** with:

- Canonical feature
- Feature category
- Detected name
- Minimum confidence
- Match mode: Any or All
- Model name
- Model version
- Model type/provider
- Analysis phase
- Analysis stage
- Inference status
- Frame storage state
- NMEA match method
- Maximum NMEA match delta
- Phase 2 required
- Minimum significance score
- Minimum novelty score

Recommended defaults:

- Include only `completed` inference results.
- Include only `stored` frames.
- Exclude `unavailable` NMEA matches.
- Do not require `feature.is_interesting`.
- Preserve raw `detected_name` separately from canonical `feature_name`.

Recommended facet queries:

```sql
SELECT id, feature_name, display_name, category
FROM feature
ORDER BY display_name, feature_name;
```

```sql
SELECT DISTINCT model_type, model_name, model_version
FROM frame_inference
WHERE status = 'completed'
ORDER BY model_type, model_name, model_version;
```

## 8. GPS Filters Recommendations

Reuse the existing latitude/longitude and meters-within controls. Apply
`ST_DWithin` to `nmea_enriched_view.geom`, reached through
`video_frame.nmea_enriched_id`.

```sql
SELECT frame.*
FROM extracted_frame_search_view AS frame
WHERE frame.geom IS NOT NULL
  AND ST_DWithin(
      frame.geom::geography,
      ST_SetSRID(ST_MakePoint(-82.64, 27.77), 4326)::geography,
      500
  )
  AND EXISTS (
      SELECT 1
      FROM extracted_frame_feature_view AS detected
      WHERE detected.video_frame_id = frame.video_frame_id
        AND detected.feature_name = 'person'
  );
```

Useful combinations include person detections near a point, traffic lights in
a state or county, vehicles over a configured speed, features on a road, Phase
2 frames in a postcode and rare features in a geographic region.

## 9. Feature-Combinations

### Any

```sql
SELECT frame.*
FROM extracted_frame_search_view AS frame
WHERE EXISTS (
    SELECT 1
    FROM extracted_frame_feature_view AS detected
    WHERE detected.video_frame_id = frame.video_frame_id
      AND detected.feature_name IN ('person', 'bicycle')
);
```

### All

```sql
SELECT frame.*
FROM extracted_frame_search_view AS frame
WHERE EXISTS (
    SELECT 1
    FROM extracted_frame_feature_view AS detected
    WHERE detected.video_frame_id = frame.video_frame_id
      AND detected.feature_name = 'person'
)
AND EXISTS (
    SELECT 1
    FROM extracted_frame_feature_view AS detected
    WHERE detected.video_frame_id = frame.video_frame_id
      AND detected.feature_name = 'bicycle'
);
```

Do not add one join per feature. This is less stable for frame identity and
can multiply result rows.

## 10. Frame-Result Renderer

Add a dedicated extracted-frame result view rather than expanding the existing
16-column GPS table.

Recommended fields:

- Frame ID
- Source `full_path`
- Video offset milliseconds
- Storage state
- Extracted JPG `storage_path`
- NMEA record ID
- Date and time
- Latitude and longitude
- Speed
- Elevation
- NMEA match method
- NMEA match delta
- Detected/canonical feature names
- Maximum confidence
- Model name
- Model version
- Novelty score
- Significance score
- Phase 2 required
- Decision reason

The existing filename rewrite and `openfile:` behavior can open an extracted
JPG if `storage_path` is passed through the configured rewrite rules. Source
video playback should wait until a stable MP4-to-frame mapping is defined.

## 11. Video-Level Aggregation

For clip or video-level results, aggregate matching frames in SQL.

Recommended result fields:

- Distinct `file_ref_id`
- Source `full_path`
- First matching offset
- Last matching offset
- Matching frame count
- Maximum confidence
- Distinct detected features
- Maximum significance
- Maximum novelty
- GPS extent

Example:

```sql
SELECT
    detected.file_ref_id,
    source.full_path,
    MIN(detected.video_offset_ms) AS first_offset_ms,
    MAX(detected.video_offset_ms) AS last_offset_ms,
    COUNT(DISTINCT detected.video_frame_id) AS matching_frame_count,
    MAX(detected.confidence) AS maximum_confidence
FROM extracted_frame_feature_view AS detected
JOIN file_reference AS source
  ON source.id = detected.file_ref_id
WHERE detected.feature_name = 'person'
GROUP BY detected.file_ref_id, source.full_path
ORDER BY last_offset_ms DESC;
```

Do not synthesize event boundaries until an event or clip table exists.

## 12. Count and Limit Behavior

The existing count wrapper should preserve the active result mode:

- Count `video_frame_id` for frame searches.
- Count distinct `file_ref_id` for video searches.
- Count detection rows only for explicit detection-result searches.
- Apply limits after result semantic grouping.
- Use `DISTINCT` or `EXISTS` to prevent duplicate frame rows.

Do not wrap a feature view and report it as a frame count if it contains one
row per detection.

## 13. Database Security and PGAPI

Confirm whether PGAPI and gpsVideoExtraction use the same PostgreSQL database
and role.

If they do, grant only read access to:

- `nmea_enriched_view`
- `extracted_frame_feature_view`
- `extracted_frame_search_view`
- `feature_occurrence_view`
- `feature`
- `frame_inference`

Do not grant PGAPI write access to extraction tables.

PGAPI must retain SQL statement restrictions, result limits and timeouts.

If arbitrary SQL is too broad for exposing new relations, add a read-only
endpoint that accepts structured filters and constructs parameterized SQL
server-side. This would reduce SQL injection risk and keep the existing SQL
preview as an advanced diagnostic feature.

## 14. Migration and Deployment

In gpsVideoExtraction, add a migration under `sql/migrations/` that:

1. Creates `extracted_frame_feature_view`.
2. Creates `extracted_frame_search_view`.
3. Adds supporting indexes.
4. Updates `sql/deprovision.sql`.

The migration should be transactional and replay-safe.

Lifecycle requirements:

- Views are created before application use.
- Existing tables and `nmea_enriched_view` remain unchanged.
- No existing extracted frame or feature data is rewritten.
- Deprovisioning drops views before dependent tables.
- Applied view changes are documented in `schema_version`.

## 15. Recommended MVP

Implement:

1. Canonical feature multi-select.
2. Feature category multi-select.
3. Minimum confidence.
4. Completed inference status.
5. Stored frame state.
6. Reliable NMEA match method.
7. Existing coordinate, address and GPS filters.
8. `extracted_frame_feature_view` for detection search.
9. `extracted_frame_search_view` for frame results.
10. A dedicated frame-result table and extracted-JPG link.
11. Existing query-history and SQL-preview patterns.

Add later:

- Feature All combinations
- Video-level aggregation
- Bounding-box search
- Phase 2 and significance filters
- Source-video clip playback
- Temporal neighbor searches
- Semantic image search
- Inference metrics and model comparison

## 16. Key Risks

| Risk | Recommendation |
|---|---|
| Duplicate rows | Use frame and feature views deliberately; use `EXISTS` for combination searches |
| Wrong counts | Count frame IDs or video IDs according to the active result mode |
| False detections | Use confidence, model provenance and reliable GPS association; do not treat descriptions as corrected detections |
| Stale model results | Preserve model name and version and show result provenance |
| Missing JPGs | Default to `storage_state = 'stored'` |
| Weak GPS association | Exclude `unavailable` and expose match method and delta |
| Existing GPS regression | Do not modify `nmea_enriched_view` in the initial integration |
| PGAPI permissions | Expose read-only views and avoid direct write-table access |
| Unbounded searches | Use count guards and limits for feature/GPS combinations |

## 17. Unresolved Decisions

Before implementation, confirm:

1. Whether PGAPI and gpsVideoExtraction use the same PostgreSQL database.
2. Whether PGAPI can read new views.
3. How MP4 source paths map to `file_reference.full_path`.
4. Whether frame `storage_path` values are host-accessible and rewritable.
5. Whether the default result mode is detection, frame or video.
6. Whether one frame can be searched across multiple model runs.
7. Whether source-video clip navigation belongs in the MVP.
