import assert from 'node:assert/strict';
import { it } from 'node:test';
import { sortApply, sortBlock, sortSlots, sortStep, sortTarget, type SortRow } from './sortable.ts';

const flat = (n: number): SortRow[] => Array.from({ length: n }, () => ({ depth: 0, min: 0, max: 0 }));
const tree = (...depths: number[]): SortRow[] => depths.map((depth) => ({ depth, min: 0, max: Infinity }));
/** Überschriften mit Einträgen, die nur unter einer Überschrift stehen dürfen. */
const board = (...depths: number[]): SortRow[] => depths.map((depth) => ({ depth, min: depth, max: depth }));
const named = (rows: SortRow[]) => rows.map(({ depth }, i) => ({ item: 'abcdefgh'[i]!, depth }));

it('flache Liste: nächste Stelle nach halber Höhe', () => {
  const rows = flat(3);
  assert.equal(sortTarget(rows, [40, 40, 40], 0, 19, 0).index, 0);
  assert.equal(sortTarget(rows, [40, 40, 40], 0, 21, 0).index, 1);
  assert.equal(sortTarget(rows, [40, 40, 40], 0, 900, 0).index, 2);
  assert.equal(sortTarget(rows, [40, 40, 40], 2, -900, 3).depth, 0);
  assert.deepEqual(sortApply(named(rows), 0, 1, { index: 2, depth: 0 }), { rows: [{ item: 'b', depth: 0 }, { item: 'c', depth: 0 }, { item: 'a', depth: 0 }], moved: 'a', parent: null, siblings: ['b', 'c', 'a'] });
});

it('Baum: Unterpunkte wandern mit, nie zwischen eine Zeile und ihre Kinder', () => {
  const rows = tree(0, 1, 2, 0, 0); // a(b(c)) d e
  assert.equal(sortBlock(rows, 0), 3);
  assert.deepEqual(sortSlots(rows, 0), [{ index: 0, lo: 0, hi: 0 }, { index: 1, lo: 0, hi: 1 }, { index: 2, lo: 0, hi: 1 }]);
  // e zwischen a und b kann nur unter a.
  assert.deepEqual(sortTarget(rows, [40, 40, 40, 40, 40], 4, -120, 0), { index: 1, depth: 1 });
  const result = sortApply(named(rows), 0, 3, { index: 1, depth: 1 });
  assert.deepEqual(result.rows, [{ item: 'd', depth: 0 }, { item: 'a', depth: 1 }, { item: 'b', depth: 2 }, { item: 'c', depth: 3 }, { item: 'e', depth: 0 }]);
  assert.equal(result.parent, 'd');
  assert.deepEqual(result.siblings, ['a']);
});

it('Gruppen: Einträge nur unter Überschriften, Überschriften nur zwischen Gruppen', () => {
  const rows = board(0, 1, 1, 0, 1); // A(b c) D(e)
  assert.deepEqual(sortSlots(rows, 1).map(({ index }) => index), [1, 2, 3, 4]);
  assert.deepEqual(sortSlots(rows, 3).map(({ index }) => index), [0, 3]);
  const result = sortApply(named(rows), 1, 1, sortTarget(rows, [40, 40, 40, 40, 40], 1, 80, 0));
  assert.equal(result.parent, 'd');
  assert.deepEqual(result.siblings, ['b', 'e']);
});

it('Tastatur: Schritte bis zum Rand, Einrücken nur wo möglich', () => {
  assert.equal(sortStep(flat(2), 0, 'up'), null);
  assert.deepEqual(sortStep(flat(2), 0, 'down'), { index: 1, depth: 0 });
  assert.equal(sortStep(flat(2), 1, 'in'), null);
  assert.deepEqual(sortStep(tree(0, 0), 1, 'in'), { index: 1, depth: 1 });
  assert.deepEqual(sortStep(tree(0, 1), 1, 'out'), { index: 1, depth: 0 });
  assert.deepEqual(sortStep(board(0, 1, 0, 1), 1, 'down'), { index: 2, depth: 1 });
});
