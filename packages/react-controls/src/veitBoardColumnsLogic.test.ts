import assert from 'node:assert/strict';
import { test } from 'node:test';

import { veitBoardActiveIndex, veitBoardColumnCollapsed, veitBoardColumnsMode, veitBoardColumnsTextsFor } from './veitBoardColumnsLogic.ts';
import { resolveVeitContainerStage } from './veitContainerStage.ts';

test('Darstellung je Containerstufe', () => {
  assert.equal(veitBoardColumnsMode(resolveVeitContainerStage(375)), 'pager');
  assert.equal(veitBoardColumnsMode(resolveVeitContainerStage(768)), 'pair');
  assert.equal(veitBoardColumnsMode(resolveVeitContainerStage(1280)), 'row');
});

test('eingeklappt nur mittel und breit', () => {
  assert.equal(veitBoardColumnCollapsed('pager', true), false);
  assert.equal(veitBoardColumnCollapsed('pair', true), true);
  assert.equal(veitBoardColumnCollapsed('row', true), true);
  assert.equal(veitBoardColumnCollapsed('row', undefined), false);
});

test('aktive Spalte: nächste linke Kante', () => {
  // 343 px breite Spalten, 12 px Abstand
  const offsets = [0, 355, 710, 1065];
  assert.equal(veitBoardActiveIndex(0, offsets), 0);
  assert.equal(veitBoardActiveIndex(170, offsets), 0);
  assert.equal(veitBoardActiveIndex(180, offsets), 1);
  assert.equal(veitBoardActiveIndex(1065, offsets), 3);
  assert.equal(veitBoardActiveIndex(5000, offsets), 3);
  assert.equal(veitBoardActiveIndex(0, []), -1);
});

test('Texte de/en', () => {
  assert.equal(veitBoardColumnsTextsFor(undefined).columns, 'Spalten');
  assert.equal(veitBoardColumnsTextsFor('en-US').expand, 'Expand column');
});
