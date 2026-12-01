import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = {};
const { gpsSearchFormBuilder: builder } = await import('../js/modules/gps-search-form-builder.js');

function setForm(tags, inputs = {}) {
  builder.form = {
    querySelectorAll: () => tags.map(tag => ({
      querySelector: selector => ({
        value: tag[{
          '.gps-extra-tag-key': 'key',
          '.gps-extra-tag-mode': 'mode',
          '.gps-extra-tag-value': 'value'
        }[selector]]
      })
    }))
  };
  globalThis.document = {
    getElementById: id => inputs[id] === undefined ? null : { value: inputs[id] }
  };
}

test('combines JSONB existence and exact-value conditions with other filters', () => {
  setForm([
    { key: 'bridge', mode: 'exists', value: '' },
    { key: 'toll', mode: 'equals', value: 'yes' },
    { key: 'hgv:national_network', mode: 'equals', value: 'yes' }
  ], { town: 'Albany', 'gps-query-limit': '100' });
  assert.equal(builder.generateSQL(), [
    'SELECT * FROM nmea_enriched_view',
    "WHERE town = 'Albany'",
    "  AND extratags ? 'bridge'",
    `  AND extratags @> '{"toll":"yes"}'`,
    `  AND extratags @> '{"hgv:national_network":"yes"}'`,
    'LIMIT 100'
  ].join('\n'));
});

test('escapes SQL and JSON special characters and allows empty values', () => {
  setForm([
    { key: "a'\\b", mode: 'exists', value: '' },
    { key: "a'\\b", mode: 'equals', value: "x'\\\"y" },
    { key: 'empty', mode: 'equals', value: '' }
  ], { 'gps-query-limit': '-1' });
  assert.equal(builder.generateSQL(), [
    'SELECT * FROM nmea_enriched_view',
    String.raw`WHERE extratags ? $tag$a'\b$tag$`,
    `  AND extratags @> $tag$` + String.raw`{"a'\\b":"x'\\\"y"}` + `$tag$`,
    `  AND extratags @> '{"empty":""}'`
  ].join('\n'));
});

test('generates the requested SQL and quotes apostrophes', () => {
  setForm([{ key: 'bridge', mode: 'equals', value: 'true' }]);
  assert.equal(builder.generateSQL(), [
    'SELECT * FROM nmea_enriched_view',
    `WHERE extratags @> '{"bridge":"true"}'`,
    'LIMIT 2000'
  ].join('\n'));
  setForm([{ key: "driver's", mode: 'equals', value: "it's" }]);
  assert.match(builder.generateSQL(), /extratags @> '\{"driver''s":"it''s"\}'/);
});

test('uses a non-conflicting dollar quote for backslashes', () => {
  setForm([{ key: '$tag$\\', mode: 'equals', value: '$tag1$' }]);
  assert.ok(builder.generateSQL().includes('$tag2$' + String.raw`{"$tag$\\":"$tag1$"}` + '$tag2$'));
});

test('ignores blank rows but rejects a value without a key', () => {
  setForm([{ key: '', mode: 'exists', value: '' }]);
  assert.equal(builder.generateSQL(), 'SELECT * FROM nmea_enriched_view\nLIMIT 2000');
  setForm([{ key: '', mode: 'equals', value: 'yes' }]);
  assert.throws(() => builder.generateSQL(), /Enter a key/);
});

test('generates latitude-only and longitude-only GPS conditions', () => {
  setForm([], { 'gps-latitude-longitude': '44.289844', 'gps-meters-within': '', 'gps-query-limit': '-1' });
  assert.equal(builder.generateSQL(),
    'SELECT * FROM nmea_enriched_view\nWHERE latitude = 44.289844');

  setForm([], { 'gps-latitude-longitude': ',-71.273251', 'gps-meters-within': '', 'gps-query-limit': '-1' });
  assert.equal(builder.generateSQL(),
    'SELECT * FROM nmea_enriched_view\nWHERE longitude = -71.273251');
});

test('generates both-coordinate and proximity GPS conditions', () => {
  setForm([], {
    'gps-latitude-longitude': '44.289844, -71.273251',
    'gps-meters-within': '',
    'gps-query-limit': '-1'
  });
  assert.equal(builder.generateSQL(), [
    'SELECT * FROM nmea_enriched_view',
    'WHERE latitude = 44.289844',
    '  AND longitude = -71.273251'
  ].join('\n'));

  setForm([], {
    'gps-latitude-longitude': '44.289844, -71.273251',
    'gps-meters-within': '1000',
    'gps-query-limit': '-1'
  });
  assert.equal(builder.generateSQL(),
    'SELECT * FROM nmea_enriched_view\nWHERE ST_DWithin(geom::geography, ST_SetSRID(ST_MakePoint(-71.273251, 44.289844), 4326)::geography, 1000)');
});

test('meters does not activate for one coordinate or require both coordinates', () => {
  setForm([], { 'gps-latitude-longitude': '44.289844', 'gps-meters-within': '1000', 'gps-query-limit': '-1' });
  assert.equal(builder.generateSQL(),
    'SELECT * FROM nmea_enriched_view\nWHERE latitude = 44.289844');

  setForm([], { 'gps-latitude-longitude': '', 'gps-meters-within': '1000', 'gps-query-limit': '-1' });
  assert.throws(() => builder.generateSQL(), /Meters within requires both latitude and longitude/);
});

test('rejects invalid meters and malformed GPS input', () => {
  setForm([], { 'gps-latitude-longitude': '44.289844, -71.273251', 'gps-meters-within': '-100', 'gps-query-limit': '-1' });
  assert.throws(() => builder.generateSQL(), /positive whole number/);

  setForm([], { 'gps-latitude-longitude': '91, -71', 'gps-meters-within': '', 'gps-query-limit': '-1' });
  assert.throws(() => builder.generateSQL(), /Invalid Latitude \/ Longitude/);
});
