import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = { bootstrap: {} };

const {
  APP_MANAGEMENT_CONFIGURATION_KEY,
  ROAD_ADDRESS_FIELD_SETTING,
  getRoadAddressFieldName,
  normalizeAddressText,
  getRoadAddress
} = await import('../js/modules/gps-search-results.js');

function storageWith(values) {
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    }
  };
}

test('returns no address field when configuration is absent', () => {
  assert.equal(getRoadAddressFieldName(storageWith({})), '');
  assert.equal(getRoadAddress({}, storageWith({})), '');
});

test('reads RoadColDBFieldName from App Management configuration', () => {
  const storage = storageWith({
    [APP_MANAGEMENT_CONFIGURATION_KEY]: JSON.stringify([
      { name: 'Other', value: 'name' },
      { name: ROAD_ADDRESS_FIELD_SETTING, value: 'display_name' }
    ])
  });
  assert.equal(getRoadAddressFieldName(storage), 'display_name');
  assert.equal(getRoadAddress(
    { road: 'Main St', display_name: '1 Main St, Albany, NY 12207' },
    storage
  ), '1 Main St, Albany, NY 12207');
});

test('recognizes a direct RoadColDBFieldName local-storage value', () => {
  const storage = storageWith({ [ROAD_ADDRESS_FIELD_SETTING]: 'full_address' });
  assert.equal(getRoadAddressFieldName(storage), 'full_address');
  assert.equal(getRoadAddress(
    { road: 'Main St', full_address: '100 Main St, Albany, NY' },
    storage
  ), '100 Main St, Albany, NY');
});

test('handles malformed JSON and invalid field names safely', () => {
  assert.equal(getRoadAddressFieldName(storageWith({
    [APP_MANAGEMENT_CONFIGURATION_KEY]: '{not-json'
  })), '');

  const storage = storageWith({
    [ROAD_ADDRESS_FIELD_SETTING]: 'not a valid column'
  });
  assert.equal(getRoadAddress(
    { road: 'Main St', 'not a valid column': 'Some address' },
    storage
  ), '');
});

test('returns plain-address state for missing, empty, whitespace, or non-string values', () => {
  const storage = storageWith({ [ROAD_ADDRESS_FIELD_SETTING]: 'display_name' });
  assert.equal(getRoadAddress({ road: 'Main St' }, storage), '');
  assert.equal(getRoadAddress({ display_name: null }, storage), '');
  assert.equal(getRoadAddress({ display_name: '   ' }, storage), '');
  assert.equal(getRoadAddress({ display_name: 12345 }, storage), '');
  assert.equal(normalizeAddressText('  1 Main St  '), '  1 Main St  ');
  assert.equal(normalizeAddressText('   '), '');
});
