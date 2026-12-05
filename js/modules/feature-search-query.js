function sqlLiteral(value) {
  const text = String(value);
  return `'${text.replaceAll("'", "''")}'`;
}

function inCondition(field, values) {
  if (!values.length) return '';
  return `${field} IN (${values.map(sqlLiteral).join(', ')})`;
}

export function normalizeFeatureSearchFilters(filters = {}) {
  const features = [...new Set(
    (filters.features ?? [])
      .map(value => String(value).trim())
      .filter(Boolean)
  )];
  const categories = [...new Set(
    (filters.categories ?? [])
      .map(value => String(value).trim())
      .filter(Boolean)
  )];
  const confidenceText = String(filters.confidence ?? '').trim();
  let confidence = null;

  if (confidenceText) {
    confidence = Number(confidenceText);
    if (
      !Number.isFinite(confidence)
      || confidence < 0
      || confidence > 1
    ) {
      throw new Error('Confidence must be a number between 0 and 1');
    }
  }

  if (!features.length && !categories.length && confidence === null) {
    throw new Error('Select a Feature or Category, or enter Confidence');
  }

  return { features, categories, confidence };
}

export function createFeatureMatchConditions(filters) {
  const normalized = normalizeFeatureSearchFilters(filters);
  const conditions = [];
  const featureCondition = inCondition(
    'match.feature_name',
    normalized.features
  );
  const categoryCondition = inCondition(
    'match.category',
    normalized.categories
  );

  if (featureCondition) conditions.push(featureCondition);
  if (categoryCondition) conditions.push(categoryCondition);
  if (normalized.confidence !== null) {
    conditions.push(`match.confidence >= ${normalized.confidence}`);
  }

  return conditions;
}

export function createFeatureMatchExists(filters) {
  return [
    'EXISTS (',
    '  SELECT 1',
    '  FROM extracted_feature_match_view AS match',
    '  WHERE match.nmea_id = result.nmea_id',
    `    AND ${createFeatureMatchConditions(filters).join('\n    AND ')}`,
    ')'
  ].join('\n');
}

export function createFeatureSearchCountSql(filters) {
  return [
    'SELECT COUNT(DISTINCT result.nmea_id) AS "TotalRecordCount"',
    'FROM extracted_nmea_frame_result_view AS result',
    `WHERE ${createFeatureMatchExists(filters)}`
  ].join('\n');
}

export function createFeatureSearchSql(filters, limit) {
  const normalizedLimit = limit === undefined ? 2000 : Number(limit);
  if (
    !Number.isInteger(normalizedLimit)
    || (normalizedLimit !== -1 && normalizedLimit < 1)
  ) {
    throw new Error('Feature query limit must be -1 or a positive whole number');
  }
  const matching = createFeatureMatchConditions(filters);
  const query = [
    'SELECT',
    '  result.nmea_id,',
    '  result.nmea_date,',
    '  result.nmea_time,',
    '  result.latitude,',
    '  result.longitude,',
    '  result.elevation_feet,',
    '  result.full_path,',
    '  result.storage_path,',
    '  result.video_frame_id,',
    '  result.video_offset_ms,',
    '  selected.feature_name,',
    '  selected.category,',
    '  selected.confidence,',
    '  selected.display_name,',
    '  selected.detected_name,',
    '  selected.source_frame_number,',
    '  selected.storage_state,',
    '  selected.nmea_match_method,',
    '  selected.nmea_time_delta_ms,',
    '  selected.model_name,',
    '  selected.model_version,',
    '  selected.model_type,',
    '  selected.inference_status,',
    '  result.speed_mph,',
    '  result.state,',
    '  result.town,',
    '  result.county,',
    '  result.postcode,',
    '  result.road',
    'FROM extracted_nmea_frame_result_view AS result',
    'JOIN LATERAL (',
    '  SELECT match.*',
    '  FROM extracted_feature_match_view AS match',
    `  WHERE match.nmea_id = result.nmea_id`,
    ...matching.map(condition => `    AND ${condition}`),
    '  ORDER BY match.confidence DESC, match.frame_feature_id ASC',
    '  LIMIT 1',
    ') AS selected ON TRUE',
    'ORDER BY result.nmea_date DESC, result.nmea_time DESC, result.nmea_id DESC'
  ].join('\n');

  return normalizedLimit === -1
    ? query
    : `${query}\nLIMIT ${normalizedLimit}`;
}

export function createFeatureFacetSql() {
  return [
    'SELECT feature_name, display_name, category',
    'FROM feature',
    'ORDER BY display_name, feature_name'
  ].join('\n');
}

export function getTotalRecordCount(results) {
  const value = results?.rows?.[0]?.TotalRecordCount
    ?? results?.rows?.[0]?.totalrecordcount
    ?? results?.rows?.[0]?.count;
  const text = String(value ?? '').trim();
  if (!/^\d+$/.test(text)) {
    throw new Error(
      'Feature count query response did not contain a valid TotalRecordCount'
    );
  }
  return text;
}
