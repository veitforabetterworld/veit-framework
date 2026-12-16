import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  parseVeitCssLength,
  readVeitGridMetrics,
  VEIT_GRID_ITEM_KINDS,
  veitGridColumns,
  veitGridSpan,
  veitGridStage,
  type VeitGridItemKind,
} from './veitGridLogic.ts';

// Werte direkt aus theme.css, damit Test und Doku-Tabelle nicht von den Tokens abweichen.
const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const themeVar = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1] ?? '';
const columnsAt = (item: VeitGridItemKind, width: number) => {
  const metrics = readVeitGridMetrics(item, width, themeVar);
  assert.ok(metrics, `Tokens für ${item} fehlen`);
  return veitGridColumns(width, metrics);
};

test('Stufe des Rasters wie die Container-Queries: genau an 700/1100 px, ohne Hysterese', () => {
  assert.equal(veitGridStage(699), 'compact');
  assert.equal(veitGridStage(700), 'medium');
  assert.equal(veitGridStage(1099.5), 'medium');
  assert.equal(veitGridStage(1100), 'wide');
});

test('CSS-Längen in px', () => {
  assert.equal(parseVeitCssLength('9rem'), 144);
  assert.equal(parseVeitCssLength(' 0.75rem '), 12);
  assert.equal(parseVeitCssLength('12px'), 12);
  assert.equal(parseVeitCssLength('4'), 4);
  assert.equal(parseVeitCssLength('1rem', 20), 20);
  assert.ok(Number.isNaN(parseVeitCssLength('')));
  assert.ok(Number.isNaN(parseVeitCssLength('calc(1rem + 2px)')));
});

test('Spalten: so viele wie passen, mindestens 1, höchstens max', () => {
  const tile = { min: 144, max: 8, gap: 12 };
  assert.equal(veitGridColumns(343, tile), 2);
  assert.equal(veitGridColumns(299, tile), 1); // 2 × 144 + 12 = 300
  assert.equal(veitGridColumns(300, tile), 2);
  assert.equal(veitGridColumns(100, tile), 1); // schmaler als die Mindestbreite: eine volle Spalte
  assert.equal(veitGridColumns(5000, tile), 8);
  assert.equal(veitGridColumns(0, tile), 1);
  // Bei genau max Spalten (Deckel greift) keine Rundungsfehler.
  for (const width of [1400, 1777.7, 2048, 3333]) assert.equal(veitGridColumns(width, { min: 10, max: 7, gap: 12 }), 7);
});

test('Spaltenzahlen der Doku-Tabelle (343 / 1400 px) aus den Tokens in theme.css', () => {
  const expected: Record<VeitGridItemKind, [number, number]> = {
    choice: [2, 4],
    'choice-icon': [4, 8],
    stat: [2, 7],
    tile: [2, 7],
    card: [1, 4],
    media: [2, 6],
    companion: [1, 2],
  };
  for (const item of VEIT_GRID_ITEM_KINDS) {
    assert.deepEqual([columnsAt(item, 343), columnsAt(item, 1400)], expected[item], item);
  }
});

test('Zielbilder: Kacheln auf 375 px zwei Spalten, Lampen-Galerie 2 / 3 / 5, Begleitkarten höchstens 2', () => {
  assert.equal(columnsAt('tile', 375), 2);
  // Lampdesigner-Galerie (Seite mit 16/24/48 px Rand): 343, 720, 1184 px Inhalt.
  assert.equal(columnsAt('media', 343), 2);
  assert.equal(columnsAt('media', 720), 3);
  assert.equal(columnsAt('media', 1184), 5);
  assert.equal(columnsAt('companion', 2400), 2);
  assert.equal(columnsAt('choice', 2400), 4);
});

test('Symbol-Kacheln (choice-icon): 4 Spalten im 336-px-Inspector, auch abzüglich Innenabstand', () => {
  assert.equal(columnsAt('choice-icon', 336), 4);
  assert.equal(columnsAt('choice-icon', 304), 4);
  assert.equal(columnsAt('choice-icon', 2400), 8);
});

test('Spannweite: nie breiter als das Raster, full immer ganze Zeile', () => {
  assert.equal(veitGridSpan(2, 3), 2);
  assert.equal(veitGridSpan(2, 2), 2);
  assert.equal(veitGridSpan(2, 1), 1);
  assert.equal(veitGridSpan(2, null), 1); // vor der ersten Messung: sicher
  assert.equal(veitGridSpan('full', 1), 'full');
  assert.equal(veitGridSpan(1, 5), 1);
});
