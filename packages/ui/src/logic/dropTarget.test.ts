import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dropStep, dropTarget, type DropZone } from './dropTarget.ts';

const card = (key: string, x: number, y: number) => ({ key, x, y, width: 100, height: 40 });
const board: DropZone[] = [
  { id: 'a', x: 0, y: 0, width: 100, height: 300, items: [card('1', 0, 0), card('2', 0, 50), card('3', 0, 100)] },
  { id: 'b', x: 120, y: 0, width: 100, height: 300, items: [] },
];

test('Spalten: Mitte der Karte entscheidet, der Gezogene zählt nicht', () => {
  assert.deepEqual(dropTarget(board, { x: 50, y: 10 }, '3', false), { zone: 'a', index: 0 });
  assert.deepEqual(dropTarget(board, { x: 50, y: 75 }, '1', false), { zone: 'a', index: 1 });
  assert.deepEqual(dropTarget(board, { x: 50, y: 290 }, '1', false), { zone: 'a', index: 2 });
  assert.deepEqual(dropTarget(board, { x: 150, y: 290 }, '1', false), { zone: 'b', index: 0 });
  assert.deepEqual(dropTarget(board, { x: 115, y: 20 }, '1', false), { zone: 'b', index: 0 });
});

test('Raster: in Leserichtung', () => {
  const grid: DropZone[] = [{ id: 'g', x: 0, y: 0, width: 220, height: 100, items: [card('1', 0, 0), card('2', 110, 0), card('3', 0, 50)] }];
  assert.deepEqual(dropTarget(grid, { x: 120, y: 20 }, '3', true), { zone: 'g', index: 1 });
  assert.deepEqual(dropTarget(grid, { x: 200, y: 20 }, '1', true), { zone: 'g', index: 1 });
  assert.deepEqual(dropTarget(grid, { x: 200, y: 90 }, '1', true), { zone: 'g', index: 2 });
});

test('Tastatur: innerhalb und in den Nachbarn', () => {
  const zones = [{ id: 'a', keys: ['1', '2'] }, { id: 'b', keys: [] }];
  assert.deepEqual(dropStep(zones, '2', 'up', false), { zone: 'a', index: 0 });
  assert.equal(dropStep(zones, '2', 'down', false), null);
  assert.deepEqual(dropStep(zones, '2', 'right', false), { zone: 'b', index: 0 });
  assert.equal(dropStep(zones, '2', 'left', false), null);
  assert.deepEqual(dropStep([{ id: 'g', keys: ['1', '2'] }], '1', 'right', true), { zone: 'g', index: 1 });
});
