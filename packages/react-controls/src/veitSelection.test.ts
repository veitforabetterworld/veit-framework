import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitSelectionCountLabel, veitSelectionTextsFor } from './veitSelectionTexts.js';

test('Texte je Sprache, unbekannt → Englisch', () => {
  assert.equal(veitSelectionTextsFor('de-DE').selectAll, 'Alle');
  assert.equal(veitSelectionTextsFor('fr').selectAll, 'All');
  assert.equal(veitSelectionTextsFor('de', { selectAll: 'Alle wählen' }).selectAll, 'Alle wählen');
});

test('Zähler', () => {
  assert.equal(veitSelectionCountLabel(veitSelectionTextsFor('de'), 3), '3 ausgewählt');
  assert.equal(veitSelectionCountLabel(veitSelectionTextsFor('en'), 1), '1 selected');
});
