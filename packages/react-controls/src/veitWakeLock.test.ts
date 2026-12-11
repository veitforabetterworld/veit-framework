import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitFullscreenTextsFor, veitWakeLockSupported, veitWakeLockWanted } from './veitWakeLock.ts';

test('Wake Lock: Unterstützung nur mit navigator.wakeLock.request', () => {
  assert.equal(veitWakeLockSupported(undefined), false);
  assert.equal(veitWakeLockSupported({}), false);
  assert.equal(veitWakeLockSupported({ wakeLock: {} }), false);
  assert.equal(veitWakeLockSupported({ wakeLock: { request: async () => ({}) } }), true);
});

test('Wake Lock: nur gewollt und bei sichtbarer Seite', () => {
  assert.equal(veitWakeLockWanted(true, 'visible'), true);
  assert.equal(veitWakeLockWanted(true, 'hidden'), false);
  assert.equal(veitWakeLockWanted(false, 'visible'), false);
  assert.equal(veitWakeLockWanted(true, undefined), true);
});

test('Vollbild: Texte de/en', () => {
  assert.equal(veitFullscreenTextsFor('de-AT').close, 'Vollbild schließen');
  assert.equal(veitFullscreenTextsFor('en').close, 'Exit full screen');
});
