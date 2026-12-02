import assert from 'node:assert/strict';
import test from 'node:test';

globalThis.window = {
  localStorage: {
    values: new Map(),
    getItem(key) { return this.values.has(key) ? this.values.get(key) : null; },
    setItem(key, value) { this.values.set(key, String(value)); },
    removeItem(key) { this.values.delete(key); }
  },
  confirm: () => true
};
const tab3 = await import('../js/modules/tab3.js');

test('normalizes valid rows and rejects malformed rows', () => {
  assert.equal(tab3.normalizeAppManagementRow({
    id: 'valid-id',
    name: 'Protocol',
    value: '8080'
  })?.id, 'valid-id');

  const longName = 'Name'.repeat(100);
  const longValue = 'Value'.repeat(100);
  assert.deepEqual(tab3.normalizeAppManagementRow({
    id: 'valid-id',
    name: longName,
    value: longValue
  }), {
    id: 'valid-id',
    name: longName,
    value: longValue,
    itemHash: tab3.hashAppManagementRow(longName, longValue)
  });

  assert.equal(tab3.normalizeAppManagementRow({
    id: '123456789012345678901',
    name: 'Name',
    value: 'Value'
  }), null);
  assert.equal(tab3.normalizeAppManagementRow({
    id: 'valid-id',
    name: 123,
    value: 'Value'
  }), null);
});

test('creates a unique row ID and stable row hash', () => {
  const existing = [{ id: '123456781234423482' }];
  const id = tab3.createAppManagementId(existing);
  assert.ok(id.length <= 20);
  assert.notEqual(id, existing[0].id);
  assert.equal(tab3.hashAppManagementRow('Host', '8080'),
    tab3.hashAppManagementRow('Host', '8080'));
  assert.notEqual(tab3.hashAppManagementRow('Host', '8080'),
    tab3.hashAppManagementRow('Host', '8081'));
});

test('serializes only persisted row fields', () => {
  const rows = [{
    id: 'row-id',
    name: 'Host',
    value: 'localhost',
    itemHash: 'hash',
    count: 1,
    selected: true
  }];
  assert.deepEqual(tab3.serializeAppManagementRows(rows), [{
    id: 'row-id',
    name: 'Host',
    value: 'localhost',
    itemHash: 'hash'
  }]);
});

test('detects additions, removals, updates, and order changes but ignores selection', () => {
  const saved = [{
    id: 'a',
    name: 'One',
    value: '1',
    itemHash: tab3.hashAppManagementRow('One', '1')
  }];
  assert.equal(tab3.appManagementRowsEqual(saved, saved), true);

  assert.equal(tab3.appManagementRowsEqual(
    saved,
    [{ ...saved[0], selected: true }]
  ), true);
  assert.equal(tab3.appManagementRowsEqual(saved, []), false);
  assert.equal(tab3.appManagementRowsEqual(saved, [{
    ...saved[0],
    name: 'Changed'
  }]), false);

  const reversed = [
    { ...saved[0], id: 'b' },
    { ...saved[0] }
  ];
  assert.equal(tab3.appManagementRowsEqual(saved, reversed), false);
});

test('restores an undo entry at its original index and clamps overflow indexes', () => {
  const existing = [
    { id: 'a', name: 'A', value: '1', itemHash: 'a', count: 1, selected: false },
    { id: 'c', name: 'C', value: '3', itemHash: 'c', count: 2, selected: false }
  ];
  const restored = tab3.restoreUndoEntry(existing, {
    index: 1,
    row: { id: 'b', name: 'B', value: '2', itemHash: 'b' }
  });
  assert.deepEqual(restored.map(row => row.id), ['a', 'b', 'c']);

  const clamped = tab3.restoreUndoEntry(existing, {
    index: 99,
    row: { id: 'd', name: 'D', value: '4', itemHash: 'd' }
  });
  assert.deepEqual(clamped.map(row => row.id), ['a', 'c', 'd']);
});

test('undo entries are limited to the most recent 20', () => {
  const entries = Array.from({ length: 25 }, (_, index) => ({
    index,
    deletedAt: new Date().toISOString(),
    row: { id: `id-${index}`, name: '', value: '', itemHash: 'h' }
  }));
  const limited = tab3.limitUndoEntries(entries);
  assert.equal(limited.length, 20);
  assert.equal(limited[0].index, 5);
  assert.equal(limited[19].index, 24);
});
