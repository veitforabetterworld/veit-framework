import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  VEIT_MAP_PRINT_DEFAULTS,
  veitBboxRing,
  veitMapPrintAspect,
  veitMapPrintFormTextsFor,
  veitMapPrintHasOrientation,
  veitMapPrintInitial,
  veitMapPrintTitle,
} from './veitMapPrintFormLogic.ts';

test('Startwerte: A4 quer mit Legende, Host überschreibt', () => {
  assert.equal(VEIT_MAP_PRINT_DEFAULTS.paper, 'a4');
  assert.equal(VEIT_MAP_PRINT_DEFAULTS.orientation, 'landscape');
  assert.equal(veitMapPrintInitial({ author: 'A. B.' }).author, 'A. B.');
  assert.equal(veitMapPrintInitial().legend, true);
});

test('Seitenverhältnis: DIN quer/hoch, aktuelle Ansicht wie die Karte', () => {
  assert.ok(Math.abs(veitMapPrintAspect({ paper: 'a4', orientation: 'landscape' }) - 297 / 210) < 1e-9);
  assert.ok(Math.abs(veitMapPrintAspect({ paper: 'a3', orientation: 'portrait' }) - 297 / 420) < 1e-9);
  assert.ok(Math.abs(veitMapPrintAspect({ paper: 'current_view', orientation: 'portrait' }, { width: 800, height: 400 }) - 2) < 1e-9);
  assert.equal(veitMapPrintHasOrientation('current_view'), false);
  assert.equal(veitMapPrintHasOrientation('a3'), true);
});

test('Titel mit Ersatz, Rahmen als Ring, Texte nach Sprache', () => {
  assert.equal(veitMapPrintTitle({ title: '  ' }, ' Karte '), 'Karte');
  assert.equal(veitMapPrintTitle({ title: 'Plan' }, 'Karte'), 'Plan');
  assert.deepEqual(veitBboxRing([1, 2, 3, 4]), [
    [1, 2],
    [3, 2],
    [3, 4],
    [1, 4],
  ]);
  assert.equal(veitMapPrintFormTextsFor('en').print, 'Create PDF');
  assert.equal(veitMapPrintFormTextsFor('de').print, 'PDF erstellen');
});
