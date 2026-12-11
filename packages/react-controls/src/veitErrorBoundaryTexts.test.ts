import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitErrorBoundaryTextsFor, veitResetKeysChanged } from './veitErrorBoundaryTexts.ts';

test('Fehlergrenze: Texte de/en, unbekannt Englisch', () => {
  assert.equal(veitErrorBoundaryTextsFor('de-DE').retry, 'Erneut versuchen');
  assert.equal(veitErrorBoundaryTextsFor('fr').retry, 'Try again');
  assert.equal(veitErrorBoundaryTextsFor(undefined).retry, 'Erneut versuchen');
});

test('Fehlergrenze: neu aufbauen, wenn sich ein resetKey ändert', () => {
  const keys = ['/a', 1];
  assert.equal(veitResetKeysChanged(keys, keys), false);
  assert.equal(veitResetKeysChanged(['/a', 1], ['/a', 1]), false);
  assert.equal(veitResetKeysChanged(['/a', 1], ['/b', 1]), true);
  assert.equal(veitResetKeysChanged(['/a'], ['/a', 1]), true);
  assert.equal(veitResetKeysChanged(undefined, ['/a']), true);
  assert.equal(veitResetKeysChanged(undefined, undefined), false);
  assert.equal(veitResetKeysChanged([Number.NaN], [Number.NaN]), false);
});
