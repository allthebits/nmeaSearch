import assert from 'node:assert/strict';
import test from 'node:test';

import {
  convertNmeaLat,
  convertNmeaLon,
  normalizeCoordinateInput,
  parseDecimalDegrees
} from '../js/utils/gpsUtils.js';

test('normalizes Decimal Degrees latitude, longitude, and pairs', () => {
  assert.deepEqual(parseDecimalDegrees('44.289844'), {
    latitude: 44.289844,
    longitude: null,
    normalized: '44.289844'
  });
  assert.equal(parseDecimalDegrees(',-71.273251').normalized, ',-71.273251');
  assert.equal(normalizeCoordinateInput('44.289844, -71.273251').normalized,
    '44.289844, -71.273251');
});

test('converts DMS coordinates to Decimal Degrees', () => {
  const result = normalizeCoordinateInput(`27°46'03.4"N 82°38'25.1"W`);
  assert.ok(Math.abs(result.latitude - 27.767611111111112) < 1e-12);
  assert.ok(Math.abs(result.longitude - (-82.64030555555555)) < 1e-12);
  assert.equal(result.normalized, '27.7676111111, -82.6403055556');
});

test('converts NMEA DDM coordinates to Decimal Degrees', () => {
  const result = normalizeCoordinateInput('4257.8828,N,7051.6060,W');
  assert.ok(Math.abs(result.latitude - 42.96471333333333) < 1e-10);
  assert.ok(Math.abs(result.longitude - (-70.8601)) < 1e-10);
  assert.ok(Math.abs(convertNmeaLat('4257.8828,N') - 42.96471333333333) < 1e-10);
  assert.ok(Math.abs(convertNmeaLon('7051.6060,W') - (-70.8601)) < 1e-10);
});

test('supports hemisphere signs and whitespace variations', () => {
  assert.equal(normalizeCoordinateInput(`27°30'0"S`).normalized, '-27.5');
  assert.equal(normalizeCoordinateInput('27.5, -82.25').normalized, '27.5, -82.25');
  assert.equal(normalizeCoordinateInput(' @27.8109477,-82.648792,15.25z ').normalized,
    '27.8109477, -82.648792');
});

test('rejects out-of-range and malformed coordinates', () => {
  assert.throws(() => normalizeCoordinateInput('91, -71'), /Latitude must be between/);
  assert.throws(() => normalizeCoordinateInput('-91, -71'), /Latitude must be between/);
  assert.throws(() => normalizeCoordinateInput('44, -181'), /Longitude must be between/);
  assert.throws(() => normalizeCoordinateInput('44, 181'), /Longitude must be between/);
  assert.throws(() => normalizeCoordinateInput('not a coordinate'), /Malformed decimal/);
  assert.throws(() => normalizeCoordinateInput(`-27°46'03.4"N 82°38'25.1"W`),
    /Contradictory sign and hemisphere/);
});
