const FEATURE_VALUES = [
  ['person', 'Pedestrian', 'pedestrian', 'transport'],
  ['traffic_light', 'Traffic Light', 'traffic signal', 'infrastructure'],
  ['bridge', 'Bridge', 'overpass', 'structure']
];

const mockRows = Array.from({ length: 125 }, (_, index) => {
  const [featureName, displayName, detectedName, category] =
    FEATURE_VALUES[index % FEATURE_VALUES.length];
  const missing = index === 124;
  const sourceNumber = 700000 + index;
  const frameNumber = 1000 + index;
  const day = String((index % 28) + 1).padStart(2, '0');
  const second = String(index % 60).padStart(2, '0');
  const separator = index % 2 === 0 ? '/' : '\\';
  const sourcePath =
    `${index % 2 === 0 ? '/demo' : 'C:\\demo'}${separator}trip`
    + `${separator}route-${index + 1}.map`;
  const jpgPath =
    `${index % 2 === 0 ? '/demo' : 'C:\\demo'}${separator}frames`
    + `${separator}frame-${String(frameNumber).padStart(8, '0')}.jpg`;

  return {
    nmea_id: sourceNumber,
    nmea_date: `2026-07-${day}`,
    nmea_time: `12:${String(index % 60).padStart(2, '0')}:${second}`,
    latitude: missing ? null : (30.1 + index / 1000).toFixed(6),
    longitude: missing ? null : (-81.4 - index / 1000).toFixed(6),
    geom: null,
    speed_mph: missing ? null : 35 + index % 35,
    elevation_feet: missing ? null : 10 + index % 200,
    state: index % 2 === 0 ? 'Florida' : 'Georgia',
    town: index % 3 === 0 ? 'Sampletown' : 'Mockville',
    county: index % 2 === 0 ? 'Demo County' : 'Example County',
    postcode: `000${String(index % 100).padStart(2, '0')}`,
    road: index % 4 === 0 ? null : `Example Road ${index + 1}`,
    file_ref_id: 500 + index,
    full_path: sourcePath,
    video_frame_id: frameNumber,
    source_frame_number: 200000 + index,
    video_offset_ms: 1666 * index,
    presentation_timestamp: index * 1.666,
    storage_path: jpgPath,
    storage_state: index % 5 === 0 ? 'archived' : 'stored',
    nmea_match_method: index % 4 === 0 ? 'nearest' : 'exact',
    nmea_time_delta_ms: index % 4 === 0 ? 120 : 0,
    frame_inference_id: 8000 + index,
    model_name: index % 2 === 0 ? 'demo-yolo.pt' : 'demo-rtdetr.pt',
    model_type: index % 2 === 0 ? 'yolo' : 'rtdetr',
    model_version: `mock-v${(index % 3) + 1}`,
    confidence_threshold: 0.35,
    analysis_phase: 1,
    analysis_stage: index % 2,
    inference_status: 'completed',
    frame_feature_id: 9000 + index,
    detected_name: detectedName,
    confidence: Number((0.55 + (index % 40) / 100).toFixed(2)),
    feature_id: index % FEATURE_VALUES.length + 1,
    feature_name: featureName,
    display_name: displayName,
    category
  };
});

export const FEATURE_MOCK_DATA_001 = Object.freeze({
  rows: Object.freeze(mockRows),
  count: mockRows.length,
  TotalRecordCount: mockRows.length
});
