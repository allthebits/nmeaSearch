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

export function createFeatureSearchCountSql(filters) {
  const matching = createFeatureMatchConditions(filters);
  return [
    'SELECT COUNT(*) AS "TotalRecordCount"',
    'FROM (',
    '  SELECT DISTINCT match.nmea_id',
    '  FROM extracted_feature_match_view AS match',
    `  WHERE ${matching.join('\n    AND ')}`,
    ') AS matching_nmea'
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
    '  selected.nmea_id,',
    '  selected.nmea_date,',
    '  selected.nmea_time,',
    '  selected.latitude,',
    '  selected.longitude,',
    '  selected.elevation_feet,',
    '  selected.full_path,',
    '  selected.storage_path,',
    '  selected.video_frame_id,',
    '  selected.video_offset_ms,',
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
    '  selected.speed_mph,',
    '  selected.state,',
    '  selected.town,',
    '  selected.county,',
    '  selected.postcode,',
    '  selected.road',
    'FROM (',
    '  SELECT DISTINCT ON (match.nmea_id)',
    '    match.*',
    '  FROM extracted_feature_match_view AS match',
    `  WHERE ${matching.join('\n    AND ')}`,
    '  ORDER BY match.nmea_id, match.confidence DESC, match.frame_feature_id ASC',
    ') AS selected',
    'ORDER BY selected.nmea_date DESC, selected.nmea_time DESC, selected.nmea_id DESC'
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
