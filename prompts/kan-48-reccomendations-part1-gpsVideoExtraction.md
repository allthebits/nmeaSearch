# Kan-48 Part 1: gpsVideoExtraction Database Implementation

## IMPLEMENTATION INSTRUCTIONS

Before making any changes, read and follow all instructions in `\AGENTS.md`.
Treat all applicable checklist requirements as part of this specification.

## Index

- [1. Purpose](#1-purpose)
- [1.1 Git Project Scope](#11-git-project-scope)
- [2. Required Database Relationships](#2-required-database-relationships)
- [3. Table and View Modifications](#3-table-and-view-modifications)
- [4. Detection Search View](#4-detection-search-view)
- [5. NMEA Frame-Result View](#5-nmea-frame-result-view)
- [6. Required Indexes](#6-required-indexes)
- [7. Provisioning and Deprovisioning](#7-provisioning-and-deprovisioning)
- [8. PGAPI Security](#8-pgapi-security)
- [9. Deferred Database Items](#9-deferred-database-items)
- [10. Pre-Implementation Decisions](#10-pre-implementation-decisions)

## 1. Purpose

Expose the extracted video-feature data required for a search client to find
and render matching NMEA records.

This work adds any read-only database views required by the prescribed
Feature Search GUI, performance indexes when justified, and PGAPI role grants
over the existing extraction schema. It does not implement the nmeaSearch tab,
controls, result rendering, search behavior, or PGAPI endpoint code.

<strong style="color: red;">Add a view when an inspection of the Feature Search
GUI requirements shows that the existing views do not supply a required result
or facet field. Do not add speculative views solely for future functionality,
and prefer extending an appropriate extraction-specific view over exposing
extraction tables directly to nmeaSearch.</strong>

### 1.1 Git Project Scope

<strong style="color: red;">Implementation of this specification must change
only the `gpsVideoExtraction` Git project.</strong>

All required production changes, including migrations, view definitions,
approved indexes, PGAPI database-role grants, deprovisioning definitions,
tests, and directly affected gpsVideoExtraction documentation, belong in that
project.

This specification must not direct implementation changes to:

1. The `nmeaSearch` Git project. That work is separately specified by
   `kan-48-reccomendations-part1-nmeaSearch.md`.
2. The `gps-api` Git project. PGAPI statement restrictions, row limits, SQL
   timeouts, parameterized filtering, endpoint behavior, and service-side role
   enforcement are service responsibilities outside this specification.

Database permissions required by section 8 are implemented from
gpsVideoExtraction migration or provisioning assets because they modify the
shared PostgreSQL database contract, not PGAPI application code.

This scope is validated by the project split: gpsVideoExtraction owns the
extraction tables, migrations, provisioning, deprovisioning, and database
objects consumed by the search GUI; nmeaSearch owns the browser interface; and
gps-api owns the API endpoint and request restrictions.

## 2. Required Database Relationships

The existing schema is expected to be sufficient for the MVP:

```text
nmea_enriched_view
  -> video_frame.nmea_enriched_id
  -> video_frame.id
  -> frame_inference.video_frame_id
  -> frame_feature.frame_inference_id
  -> feature.id

video_frame.file_ref_id
  -> file_reference.id
```

These relationships support:

1. One NMEA record to many extracted frames.
2. One frame to many inference runs.
3. One inference run to many detections.
4. One detection to one canonical feature.
5. Map/source association through `file_reference`.

## 3. Table and View Modifications

<strong style="color: red;">No new table or column is currently expected for
the MVP.</strong>

<strong style="color: red;">The GUI requirements take precedence over the
provisional view names and shapes in this document. If the prescribed Feature
Search controls or frame-result view require a field that cannot be supplied
by the existing relations and the proposed views, add a new read-only view or
revise a proposed view to provide that field. Such a view is part of this work
only when it has a direct GUI requirement and should be covered by
provisioning, deprovisioning, security, and migration tests.</strong>

Use the existing:

1. `nmea_enriched_view`
2. `nmea_enriched`
3. `file_reference`
4. `video_frame`
5. `frame_inference`
6. `frame_feature`
7. `feature`

<strong style="color: red;">Do not add feature arrays or frame arrays to
`nmea_enriched` or `nmea_enriched_view`.</strong>

Optional future table changes must wait until demonstrated by the MVP:

1. A persisted source-MP4 path if map-to-MP4 derivation is unreliable.
2. A clip/event table if temporal grouping is implemented.
3. A frame-feature aggregate table if query latency requires denormalization.
4. A model-specific result key if precise inference-rerun identity is needed.

## 4. Detection Search View

<strong style="color: red;">Create `extracted_feature_match_view` with one row
per detection:</strong>

<pre style="color: red; font-weight: bold;"><code>
CREATE OR REPLACE VIEW extracted_feature_match_view AS
SELECT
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
    nmea.extratags,
    source.id AS file_ref_id,
    source.full_path,
    frame.id AS video_frame_id,
    frame.source_frame_number,
    frame.video_offset_ms,
    frame.presentation_timestamp,
    frame.storage_path,
    frame.storage_state,
    frame.nmea_match_method,
    frame.nmea_time_delta_ms,
    inference.id AS frame_inference_id,
    inference.model_name,
    inference.model_type,
    inference.model_version,
    inference.confidence_threshold,
    inference.analysis_phase,
    inference.analysis_stage,
    inference.status AS inference_status,
    detection.id AS frame_feature_id,
    detection.detected_name,
    detection.confidence,
    detection.bbox_x1,
    detection.bbox_y1,
    detection.bbox_x2,
    detection.bbox_y2,
    feature.id AS feature_id,
    feature.feature_name,
    feature.display_name,
    feature.category
FROM nmea_enriched_view AS nmea
JOIN video_frame AS frame
  ON frame.nmea_enriched_id = nmea.id
JOIN file_reference AS source
  ON source.id = frame.file_ref_id
JOIN frame_inference AS inference
  ON inference.video_frame_id = frame.id
JOIN frame_feature AS detection
  ON detection.frame_inference_id = inference.id
JOIN feature
  ON feature.id = detection.feature_id;
</code></pre>

This is a provisional detection lookup view. It must be added or adjusted when
the Feature Search GUI needs its fields. It supports:

1. Feature, category, and model facet population.
2. NMEA matching by canonical feature.
3. Confidence, inference-status, frame-storage, and model filters.
4. Detection-level detail for a selected NMEA result.

It must not become the default one-row-per-NMEA result source.

## 5. NMEA Frame-Result View

<strong style="color: red;">Create `extracted_nmea_frame_result_view` with one
row per NMEA record if that shape is required by the Feature Search
frame-result view:</strong>

<pre style="color: red; font-weight: bold;"><code>
CREATE OR REPLACE VIEW extracted_nmea_frame_result_view AS
SELECT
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
    nmea.extratags,
    frames.file_ref_id,
    frames.full_path,
    frames.video_frame_id,
    frames.source_frame_number,
    frames.video_offset_ms,
    frames.storage_path,
    frames.storage_state,
    frames.nmea_match_method,
    frames.nmea_time_delta_ms,
    frames.matching_frame_count,
    frames.first_frame_offset_ms,
    frames.last_frame_offset_ms
FROM nmea_enriched_view AS nmea
LEFT JOIN LATERAL (
    SELECT
        source.id AS file_ref_id,
        source.full_path,
        MIN(frame.id) AS video_frame_id,
        MIN(frame.source_frame_number) AS source_frame_number,
        MIN(frame.video_offset_ms) AS video_offset_ms,
        MIN(frame.storage_path) AS storage_path,
        MIN(frame.storage_state) AS storage_state,
        MIN(frame.nmea_match_method) AS nmea_match_method,
        MIN(frame.nmea_time_delta_ms) AS nmea_time_delta_ms,
        COUNT(DISTINCT frame.id) AS matching_frame_count,
        MIN(frame.video_offset_ms) AS first_frame_offset_ms,
        MAX(frame.video_offset_ms) AS last_frame_offset_ms
    FROM video_frame AS frame
    JOIN file_reference AS source
      ON source.id = frame.file_ref_id
    WHERE frame.nmea_enriched_id = nmea.id
    GROUP BY source.id, source.full_path
) AS frames ON TRUE;
</code></pre>

Before implementing the lateral aggregate, establish the representative-frame
rule:

1. If one NMEA record normally has one frame, return that frame directly.
2. If one NMEA record can have several frames, select or expose a consistent
   representative frame.
3. Do not rely on independent `MIN` values to imply that every field came from
   the same representative frame.
4. Aggregate only one stable source/frame group for the MVP.

`matching_frame_count`, `first_frame_offset_ms`, and `last_frame_offset_ms`
must not substitute for an explicitly selected representative frame.

The view must:

1. Preserve one row per NMEA record.
2. Expose the associated `file_reference.full_path`.
3. Support GPS/PostGIS filtering.
4. Support count and pagination by NMEA record.
5. Leave all feature matching to `extracted_feature_match_view`.

## 6. Required Indexes

<strong style="color: red;">Retain existing extraction indexes, then add only
indexes justified by query plan validation:</strong>

<pre style="color: red; font-weight: bold;"><code>
CREATE INDEX IF NOT EXISTS video_frame_nmea_storage_idx
    ON video_frame (nmea_enriched_id, storage_state);

CREATE INDEX IF NOT EXISTS video_frame_file_nmea_offset_idx
    ON video_frame (file_ref_id, nmea_enriched_id, video_offset_ms);

CREATE INDEX IF NOT EXISTS frame_inference_video_status_idx
    ON frame_inference (video_frame_id, status);

CREATE INDEX IF NOT EXISTS frame_feature_feature_confidence_idx
    ON frame_feature (feature_id, confidence DESC);

CREATE INDEX IF NOT EXISTS frame_feature_inference_feature_idx
    ON frame_feature (frame_inference_id, feature_id);
</code></pre>

<strong style="color: red;">Do not remove:</strong>

1. <strong style="color: red;">`video_frame_file_ref_idx`</strong>
2. <strong style="color: red;">`video_frame_nmea_idx`</strong>
3. <strong style="color: red;">`video_frame_storage_state_idx`</strong>
4. <strong style="color: red;">`frame_inference_frame_idx`</strong>
5. <strong style="color: red;">`frame_feature_inference_idx`</strong>
6. <strong style="color: red;">`frame_feature_feature_idx`</strong>
7. <strong style="color: red;">`frame_feature_feature_confidence_idx`</strong>

Confirm geometry support in `nmea_enriched_view` and run
`EXPLAIN (ANALYZE, BUFFERS)` before adding speculative indexes.

## 7. Provisioning and Deprovisioning

<strong style="color: red;">Implement every GUI-required view and approved
index through the existing migration system. Keep migration and
deprovisioning behavior consistent:</strong>

1. <strong style="color: red;">Migrations must be transactional and
   restartable.</strong>
2. <strong style="color: red;">Applied migrations must be version
   tracked.</strong>
3. <strong style="color: red;">Deprovisioning must drop dependent views before
   their referenced tables.</strong>
4. <strong style="color: red;">Provisioning tests must verify the new
   objects.</strong>
5. <strong style="color: red;">Deprovisioning tests must verify ordered
   cleanup.</strong>

## 8. PGAPI Security

<strong style="color: red;">Grant the PGAPI database role read-only access to
the views required by the Feature Search GUI, including:</strong>

1. <strong style="color: red;">`nmea_enriched_view`</strong>
2. <strong style="color: red;">`extracted_feature_match_view`</strong>
3. <strong style="color: red;">`extracted_nmea_frame_result_view`</strong>
4. <strong style="color: red;">`feature`</strong>
5. <strong style="color: red;">`frame_inference`</strong>

<strong style="color: red;">The PGAPI role must not receive write access to
extraction tables. If PGAPI accepts arbitrary SQL, all exposed search views
must remain read-only and no extraction table may be writable by that
role.</strong>

PGAPI statement restrictions, row limits, SQL timeouts, parameterized filters,
and count/query separation remain service responsibilities.

## 9. Deferred Database Items

The following are not part of the MVP:

1. Event and clip tables.
2. `inference_metric` display schema work.
3. Phase 2/significance query views.
4. Video-level aggregation.
5. Materialized match counts.
6. Semantic/vector-search schema.
7. A persisted source-MP4 reference.

Search queries, feature/GPS filter execution, and search-result aggregation are
also deferred to a future specification. This deferral does not remove
read-only views that are directly necessary to populate or present the
prescribed Feature Search GUI.

## 10. Pre-Implementation Decisions

Before implementing the database contract, confirm:

1. Whether PGAPI and gpsVideoExtraction use the same PostgreSQL database.
2. Whether PGAPI can receive read access to the proposed views.
3. Whether `file_reference.full_path` is always a `.map` path.
4. Whether one NMEA record can associate with multiple video frames.
5. Whether only completed inference rows should be searched by default.
6. Which representative-frame rule the result view must enforce.
7. Which exact frame-result columns are required, because the source
   specification's column list is incomplete.

