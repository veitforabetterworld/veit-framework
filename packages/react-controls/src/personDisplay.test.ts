import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitPersonAvatarInitial, veitPersonInitials } from './personDisplay.js';

test('Initialen aus erstem und letztem Wort', () => {
  assert.equal(veitPersonInitials('Anna Schmidt'), 'AS');
  assert.equal(veitPersonInitials('anna maria schmidt'), 'AS');
  assert.equal(veitPersonInitials('  Ömer   Çelik '), 'ÖÇ');
});

test('ein Wort, leer und Satzzeichen', () => {
  assert.equal(veitPersonInitials('Vorstand'), 'V');
  assert.equal(veitPersonInitials(''), '?');
  assert.equal(veitPersonInitials(null), '?');
  assert.equal(veitPersonInitials('(Ben) Müller'), 'BM');
  assert.equal(veitPersonInitials('—'), '?');
});

test('Anfangsbuchstabe wie bisher', () => {
  assert.equal(veitPersonAvatarInitial('anna'), 'A');
  assert.equal(veitPersonAvatarInitial('', 'Du'), 'D');
});
