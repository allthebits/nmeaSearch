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
