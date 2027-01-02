import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linePath, niceTicks, pickIndices } from './scale.ts';

test('Achse in runden Schritten, mit Null', () => {
  assert.deepEqual(niceTicks(3, 97, 6), [0, 20, 40, 60, 80, 100]);
  assert.deepEqual(niceTicks(-120, 250, 5), [-200, -100, 0, 100, 200, 300]);
  assert.deepEqual(niceTicks(0, 0, 5), [0, 0.5, 1]);
  assert.deepEqual(niceTicks(0, 0.3, 4), [0, 0.1, 0.2, 0.3]);
});

test('Beschriftungen mit Anfang und Ende', () => {
  assert.deepEqual(pickIndices(3, 5), [0, 1, 2]);
  assert.deepEqual(pickIndices(30, 4), [0, 10, 19, 29]);
});

test('Stufen halten den Wert', () => {
  const x = (i: number) => i * 10;
  const y = (v: number) => v;
  assert.equal(linePath([1, 2], x, y, true), 'M0.0,1.0L10.0,1.0L10.0,2.0');
  assert.equal(linePath([1, 2], x, y, false), 'M0.0,1.0L10.0,2.0');
});
