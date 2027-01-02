import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sortRows } from './tableSort.ts';

test('sortiert Zahlen in Texten nach Wert, Leeres immer ans Ende', () => {
  const rows = ['10', '', '9', 'a'];
  assert.deepEqual(sortRows(rows, (r) => r, false, 'de'), ['9', '10', 'a', '']);
  assert.deepEqual(sortRows(rows, (r) => r, true, 'de'), ['a', '10', '9', '']);
});

test('Gleiches behält seine Reihenfolge', () => {
  const rows = [{ n: 1, k: 'x' }, { n: 1, k: 'y' }, { n: 0, k: 'z' }];
  assert.deepEqual(sortRows(rows, (r) => r.n, false, 'de').map((r) => r.k), ['z', 'x', 'y']);
  assert.deepEqual(sortRows(rows, (r) => r.n, true, 'de').map((r) => r.k), ['x', 'y', 'z']);
});
