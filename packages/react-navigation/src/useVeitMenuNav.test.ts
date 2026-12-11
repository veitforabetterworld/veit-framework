import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isVeitMenuEntryActive } from './useVeitMenuNav.js';

test('Start nur exakt aktiv', () => {
  assert.equal(isVeitMenuEntryActive('/', '/'), true);
  assert.equal(isVeitMenuEntryActive('/konto', '/'), false);
});

test('Bereiche auch für Unterseiten, aber nicht für Namensvettern', () => {
  assert.equal(isVeitMenuEntryActive('/admin/benutzer', '/admin'), true);
  assert.equal(isVeitMenuEntryActive('/admin', '/admin'), true);
  assert.equal(isVeitMenuEntryActive('/administration', '/admin'), false);
  assert.equal(isVeitMenuEntryActive('/admin/benutzer', '/admin', true), false);
});
