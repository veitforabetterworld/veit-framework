import assert from 'node:assert/strict';
import { it } from 'node:test';
import { mountKeys } from './nativeOrder.ts';

const keys = (...lists: string[][]) => lists.reduce<Map<string, number>>(mountKeys, new Map());
const same = (a: Map<string, number>, b: Map<string, number>) => [...b].filter(([id, key]) => a.get(id) === key).map(([id]) => id);

it('baut nur neu auf, was über einer neuen Ebene liegt', () => {
  const first = keys(['a', 'c', 'd']);
  assert.deepEqual(same(first, mountKeys(first, ['a', 'c', 'd', 'e'])), ['a', 'c', 'd']);
  assert.deepEqual(same(first, mountKeys(first, ['a', 'b', 'c', 'd'])), ['a']);
  assert.deepEqual(same(first, mountKeys(first, ['a', 'd'])), ['a', 'd']);
  assert.deepEqual(same(first, mountKeys(first, ['c', 'a', 'd'])), ['c']);
});
