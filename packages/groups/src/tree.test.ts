import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  veitEffectiveAdmins,
  veitFlattenGroupTree,
  veitGroupDescendantIds,
  veitGroupPath,
  veitGroupTree,
  veitIsEffectiveAdmin,
  type VeitGroup,
} from './tree.js';

const g = (id: string, name: string, parentId: string | null = null): VeitGroup => ({
  id,
  name,
  parentId,
  rootId: id,
  createdAt: '2026-12-14T00:00:00Z',
});

const verein = g('v', 'Unser Verein e.V.');
const vorstand = g('vs', 'Vorstand', 'v');
const kasse = g('k', 'Kasse', 'vs');
const fest = g('f', 'Planungsteam Sommerfest 2026', 'v');
const hide = g('h', 'Hide and Seek Projekt');
const all = [kasse, fest, hide, vorstand, verein];

describe('veitGroupPath', () => {
  it('liefert die Vorfahren bis zur Gruppe, Wurzel zuerst', () => {
    assert.deepEqual(veitGroupPath(all, 'k').map((x) => x.id), ['v', 'vs', 'k']);
    assert.deepEqual(veitGroupPath(all, 'h').map((x) => x.id), ['h']);
  });
  it('unbekannte Gruppe: leer; fehlender Vorfahr: Pfad beginnt darunter', () => {
    assert.deepEqual(veitGroupPath(all, 'x'), []);
    assert.deepEqual(veitGroupPath([kasse, vorstand], 'k').map((x) => x.id), ['vs', 'k']);
  });
  it('bricht Zyklen ab', () => {
    const a = g('a', 'A', 'b');
    const b = g('b', 'B', 'a');
    assert.deepEqual(veitGroupPath([a, b], 'a').map((x) => x.id), ['b', 'a']);
  });
});

describe('veitGroupTree', () => {
  it('baut den Baum, Geschwister nach Name', () => {
    const tree = veitGroupTree(all);
    assert.deepEqual(tree.map((n) => n.group.name), ['Hide and Seek Projekt', 'Unser Verein e.V.']);
    const v = tree[1]!;
    assert.deepEqual(v.children.map((n) => n.group.id), ['f', 'vs']);
    assert.equal(v.children[1]!.children[0]!.group.id, 'k');
    assert.equal(v.children[1]!.children[0]!.depth, 2);
  });
  it('Untergruppe ohne bekannte Elterngruppe wird Wurzel', () => {
    const tree = veitGroupTree([kasse, hide]);
    assert.deepEqual(tree.map((n) => [n.group.id, n.depth]), [['h', 0], ['k', 0]]);
  });
  it('Zyklen werden Wurzeln, darunter hängende Gruppen bleiben erhalten', () => {
    const a = g('a', 'A', 'b');
    const b = g('b', 'B', 'a');
    const c = g('c', 'C', 'a');
    const flat = veitFlattenGroupTree(veitGroupTree([a, b, c]));
    assert.deepEqual(flat.map((n) => [n.group.id, n.depth]), [['a', 0], ['c', 1], ['b', 0]]);
  });
  it('sortiert natürlich und ohne Groß-/Kleinschreibung', () => {
    const tree = veitGroupTree([g('1', 'Team 10'), g('2', 'team 2'), g('3', 'Alpha')]);
    assert.deepEqual(tree.map((n) => n.group.name), ['Alpha', 'team 2', 'Team 10']);
  });
  it('veitFlattenGroupTree: Tiefensuche', () => {
    assert.deepEqual(veitFlattenGroupTree(veitGroupTree(all)).map((n) => n.group.id), ['h', 'v', 'f', 'vs', 'k']);
  });
});

describe('veitGroupDescendantIds', () => {
  it('alle Untergruppen rekursiv, ohne die Gruppe selbst', () => {
    assert.deepEqual(veitGroupDescendantIds(all, 'v').sort(), ['f', 'k', 'vs']);
    assert.deepEqual(veitGroupDescendantIds(all, 'k'), []);
  });
});

describe('veitEffectiveAdmins', () => {
  const members = {
    v: [{ sub: 'anna', admin: true }, { sub: 'ben', admin: false }],
    vs: [{ sub: 'ben', admin: true }, { sub: 'carla', admin: false }],
    k: [{ sub: 'dora', admin: true }, { sub: 'anna', admin: false }],
  };
  it('Admins werden nach unten vererbt, Mitgliedschaft nicht', () => {
    assert.deepEqual(veitEffectiveAdmins(all, members, 'k'), ['anna', 'ben', 'dora']);
    assert.deepEqual(veitEffectiveAdmins(all, members, 'vs'), ['anna', 'ben']);
    assert.deepEqual(veitEffectiveAdmins(all, members, 'v'), ['anna']);
    assert.deepEqual(veitEffectiveAdmins(all, new Map(Object.entries(members)), 'f'), ['anna']);
  });
  it('veitIsEffectiveAdmin', () => {
    assert.equal(veitIsEffectiveAdmin(all, members, 'k', 'anna'), true);
    assert.equal(veitIsEffectiveAdmin(all, members, 'v', 'dora'), false);
    assert.equal(veitIsEffectiveAdmin(all, members, 'h', 'anna'), false);
  });
});
