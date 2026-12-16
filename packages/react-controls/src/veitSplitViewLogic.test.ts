import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  resolveVeitSplitViewLayout,
  VEIT_SPLIT_DETAIL_MIN_PX,
  VEIT_SPLIT_GAP_PX,
  VEIT_SPLIT_LIST_MAX_PX,
  VEIT_SPLIT_LIST_MIN_PX,
  VEIT_SPLIT_TWO_COLUMN_PX,
  veitSplitEdgeSwipe,
  veitSplitListWidth,
} from './veitSplitViewLogic.ts';

const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
const themeVar = (name: string) => new RegExp(`${name}:\\s*([^;]+);`).exec(css)?.[1]?.trim() ?? '';
const rem = (value: string) => Number.parseFloat(value) * 16;

test('Tokens in theme.css stimmen mit den Konstanten überein', () => {
  assert.equal(rem(themeVar('--veit-split-list-min')), VEIT_SPLIT_LIST_MIN_PX);
  assert.equal(rem(themeVar('--veit-split-list-max')), VEIT_SPLIT_LIST_MAX_PX);
  assert.equal(themeVar('--veit-split-list-share'), '25%');
});

test('zwei Spalten erst, wenn Liste und Detail mit Mindestbreite passen', () => {
  assert.equal(VEIT_SPLIT_TWO_COLUMN_PX, VEIT_SPLIT_LIST_MIN_PX + VEIT_SPLIT_GAP_PX + VEIT_SPLIT_DETAIL_MIN_PX);
  // Tablet 768 mit 24 px Seitenrand (Zielbild Sprachassistent): nebeneinander, Liste 260 px.
  assert.ok(768 - 2 * 24 >= VEIT_SPLIT_TWO_COLUMN_PX);
  assert.ok(375 < VEIT_SPLIT_TWO_COLUMN_PX);
});

test('Listenbreite: ein Viertel, zwischen 260 und 360 px', () => {
  assert.equal(veitSplitListWidth(768), 260);
  assert.equal(veitSplitListWidth(1280), 320);
  assert.equal(veitSplitListWidth(2000), 360);
});

test('Anordnung je Breite und Auswahl', () => {
  assert.deepEqual(resolveVeitSplitViewLayout({ twoColumn: true, selected: false, narrowDetail: 'page' }), { kind: 'split' });
  assert.deepEqual(resolveVeitSplitViewLayout({ twoColumn: true, selected: true, narrowDetail: 'sheet' }), { kind: 'split' });
  assert.deepEqual(resolveVeitSplitViewLayout({ twoColumn: false, selected: false, narrowDetail: 'page' }), {
    kind: 'list',
  });
  assert.deepEqual(resolveVeitSplitViewLayout({ twoColumn: false, selected: true, narrowDetail: 'page' }), {
    kind: 'detail',
  });
  assert.deepEqual(resolveVeitSplitViewLayout({ twoColumn: false, selected: true, narrowDetail: 'sheet' }), {
    kind: 'sheet',
  });
});

test('Zurück-Wisch nur vom linken Rand', () => {
  assert.equal(veitSplitEdgeSwipe(10, 0), true);
  assert.equal(veitSplitEdgeSwipe(132, 100), true);
  assert.equal(veitSplitEdgeSwipe(200, 100), false);
});
