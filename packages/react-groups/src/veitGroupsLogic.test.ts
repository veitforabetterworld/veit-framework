import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { VeitGroup } from '@veit/groups/tree';

import {
  VEIT_SHARE_PRIVATE,
  veitGroupPathLevels,
  veitGroupPickerRows,
  veitGroupSearchKey,
  veitShareTargetIsPrivate,
  veitShareTargetValid,
  veitShareTargetWithGroups,
  veitShareTargetWithHome,
  veitToggleGroupId,
} from './veitGroupsLogic.js';
import { veitGroupsFormat, veitGroupsTextsFor } from './veitGroupsTexts.js';

const g = (id: string, name: string, parentId: string | null = null): VeitGroup => ({ id, name, parentId, rootId: id, createdAt: 't' });
const groups = [
  g('v', 'Unser Verein e.V.'),
  g('vs', 'Vorstand', 'v'),
  g('k', 'Kasse', 'vs'),
  g('f', 'Planungsteam Sommerfest 2026', 'v'),
  g('h', 'Hide and Seek Projekt'),
  g('ü', 'Übungsleiter', 'v'),
];

describe('veitGroupPathLevels', () => {
  it('kürzt stufenweise bis zum Namen', () => {
    assert.deepEqual(veitGroupPathLevels([]), []);
    assert.deepEqual(veitGroupPathLevels(['K']), [['K']]);
    assert.deepEqual(veitGroupPathLevels(['V', 'K']), [['V', 'K'], ['K']]);
    assert.deepEqual(veitGroupPathLevels(['V', 'S', 'K']), [['V', 'S', 'K'], ['V', null, 'K'], ['K']]);
    assert.deepEqual(veitGroupPathLevels(['A', 'B', 'C', 'D', 'E']), [
      ['A', 'B', 'C', 'D', 'E'],
      ['A', null, 'D', 'E'],
      ['A', null, 'E'],
      ['E'],
    ]);
  });
});

describe('veitGroupPickerRows', () => {
  it('ohne Suche: Baum in Anzeige-Reihenfolge', () => {
    const rows = veitGroupPickerRows(groups, '  ');
    assert.deepEqual(rows.map((r) => [r.group.id, r.depth]), [['h', 0], ['v', 0], ['f', 1], ['ü', 1], ['vs', 1], ['k', 2]]);
    assert.ok(rows.every((r) => r.match));
  });
  it('Suche ohne Akzente und Groß-/Kleinschreibung, Vorfahren als Kontext', () => {
    const rows = veitGroupPickerRows(groups, 'KASSE');
    assert.deepEqual(rows.map((r) => [r.group.id, r.match]), [['v', false], ['vs', false], ['k', true]]);
    assert.deepEqual(veitGroupPickerRows(groups, 'ubungs').map((r) => r.group.id), ['v', 'ü']);
    assert.deepEqual(veitGroupPickerRows(groups, 'xyz'), []);
  });
  it('Vorfahren tiefer Treffer bleiben auch neben flacheren Treffern', () => {
    const deep = [g('a', 'A'), g('b', 'B', 'a'), g('c', 'C', 'b'), g('d', 'Ziel', 'c'), g('e', 'Ziel 2', 'a')];
    assert.deepEqual(veitGroupPickerRows(deep, 'ziel').map((r) => r.group.id), ['a', 'b', 'c', 'd', 'e']);
  });
  it('veitGroupSearchKey', () => {
    assert.equal(veitGroupSearchKey('  Übungs   LEITER '), 'ubungs leiter');
  });
});

describe('veitToggleGroupId', () => {
  it('neu ans Ende, abwählen entfernt', () => {
    assert.deepEqual(veitToggleGroupId(['a', 'b'], 'c', true), ['a', 'b', 'c']);
    assert.deepEqual(veitToggleGroupId(['a', 'b'], 'a', false), ['b']);
    assert.deepEqual(veitToggleGroupId(['a'], 'a', true), ['a']);
  });
});

describe('VeitShareTarget-Wert', () => {
  const admin = (id: string) => id !== 'h';
  it('privat ist gültig, Gruppen brauchen eine Heimatgruppe', () => {
    assert.equal(veitShareTargetIsPrivate(VEIT_SHARE_PRIVATE), true);
    assert.equal(veitShareTargetValid(VEIT_SHARE_PRIVATE), true);
    assert.equal(veitShareTargetValid({ homeGroupId: null, groupIds: ['a'] }), false);
    assert.equal(veitShareTargetValid({ homeGroupId: 'b', groupIds: ['a'] }), false);
    assert.equal(veitShareTargetValid({ homeGroupId: 'a', groupIds: ['a', 'b'] }), true);
    assert.equal(veitShareTargetValid({ homeGroupId: 'a', groupIds: [] }), false);
  });
  it('erste wählbare Gruppe wird Heimatgruppe, Heimatgruppe bleibt solange gewählt', () => {
    let v = veitShareTargetWithGroups(VEIT_SHARE_PRIVATE, ['h'], admin);
    assert.deepEqual(v, { homeGroupId: null, groupIds: ['h'] });
    v = veitShareTargetWithGroups(v, ['h', 'v'], admin);
    assert.deepEqual(v, { homeGroupId: 'v', groupIds: ['h', 'v'] });
    v = veitShareTargetWithGroups(v, ['h', 'v', 'k', 'k'], admin);
    assert.deepEqual(v, { homeGroupId: 'v', groupIds: ['h', 'v', 'k'] });
    v = veitShareTargetWithGroups(v, ['h', 'k'], admin);
    assert.equal(v.homeGroupId, 'k');
    assert.equal(veitShareTargetWithGroups(v, [], admin), VEIT_SHARE_PRIVATE);
  });
  it('Heimatgruppe wechseln nur zu gewählter, erlaubter Gruppe', () => {
    const v = { homeGroupId: 'v', groupIds: ['v', 'k', 'h'] };
    assert.deepEqual(veitShareTargetWithHome(v, 'k', admin), { homeGroupId: 'k', groupIds: ['v', 'k', 'h'] });
    assert.equal(veitShareTargetWithHome(v, 'h', admin), v);
    assert.equal(veitShareTargetWithHome(v, 'x', admin), v);
  });
});

describe('Texte', () => {
  it('de/en und Überschreibungen', () => {
    assert.equal(veitGroupsTextsFor('de-AT').private, 'Privat');
    assert.equal(veitGroupsTextsFor('fr').private, 'Private');
    assert.equal(veitGroupsTextsFor('en', { private: 'Only me' }).private, 'Only me');
    assert.equal(veitGroupsFormat('{count} ausgewählt {x}', { count: 3 }), '3 ausgewählt {x}');
  });
});
