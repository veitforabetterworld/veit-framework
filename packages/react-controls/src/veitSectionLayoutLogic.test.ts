import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import {
  orderVeitSections,
  resolveVeitSectionNav,
  resolveVeitSectionSpy,
  veitScrolledToEnd,
  veitSectionFromHash,
  veitSectionGroups,
  veitSectionNeighbors,
  resolveVeitSectionStage,
} from './veitSectionLayoutLogic.ts';

const sections = [
  { id: 'profil' },
  { id: 'loeschen', danger: true },
  { id: 'sicherheit' },
  { id: 'geraete' },
];

test('Gefahrenzone steht immer zuletzt, sonst bleibt die Reihenfolge', () => {
  assert.deepEqual(
    orderVeitSections(sections).map((s) => s.id),
    ['profil', 'sicherheit', 'geraete', 'loeschen'],
  );
});

test('Navigation je Stufe', () => {
  const base = { mode: 'routes' as const, narrow: 'hub' as const, count: 5 };
  assert.equal(resolveVeitSectionNav({ ...base, stage: 'wide' }), 'side');
  assert.equal(resolveVeitSectionNav({ ...base, stage: 'medium' }), 'tabs');
  assert.equal(resolveVeitSectionNav({ ...base, stage: 'compact' }), 'hub');
  assert.equal(resolveVeitSectionNav({ ...base, stage: 'compact', narrow: 'select' }), 'select');
});

test('anchor mit wenigen Abschnitten: unter breit keine Navigation; routes immer', () => {
  const few = { narrow: 'select' as const, count: 3 };
  assert.equal(resolveVeitSectionNav({ ...few, mode: 'anchor', stage: 'wide' }), 'side');
  assert.equal(resolveVeitSectionNav({ ...few, mode: 'anchor', stage: 'medium' }), 'none');
  assert.equal(resolveVeitSectionNav({ ...few, mode: 'anchor', stage: 'compact' }), 'none');
  assert.equal(resolveVeitSectionNav({ ...few, mode: 'anchor', stage: 'compact', minSections: 2 }), 'select');
  assert.equal(resolveVeitSectionNav({ ...few, mode: 'routes', stage: 'compact' }), 'select');
});

test('Scroll-Spy: letzter Abschnitt über der Lesekante, am Ende der letzte', () => {
  const tops = [
    { id: 'a', top: -400 },
    { id: 'b', top: 40 },
    { id: 'c', top: 600 },
  ];
  assert.equal(resolveVeitSectionSpy(tops, 80, false), 'b');
  assert.equal(resolveVeitSectionSpy(tops, 20, false), 'a');
  assert.equal(resolveVeitSectionSpy([{ id: 'a', top: 200 }, ...tops.slice(1)], 80, false), 'a');
  assert.equal(resolveVeitSectionSpy(tops, 80, true), 'c');
  assert.equal(resolveVeitSectionSpy([], 80, false), null);
});

test('Ende der Seite erkennen', () => {
  assert.equal(veitScrolledToEnd(1000, 800, 1800), true);
  assert.equal(veitScrolledToEnd(990, 800, 1800), false);
  // Seite ohne Scrollen: kein „Ende“, sonst wäre immer der letzte Abschnitt aktiv.
  assert.equal(veitScrolledToEnd(0, 800, 800), false);
});

test('Nachbarn in der angezeigten Reihenfolge', () => {
  const ordered = orderVeitSections(sections);
  assert.deepEqual(
    Object.values(veitSectionNeighbors(ordered, 'geraete')).map((s) => s?.id ?? null),
    ['sicherheit', 'loeschen'],
  );
  assert.deepEqual(veitSectionNeighbors(ordered, 'profil').prev, null);
  assert.deepEqual(veitSectionNeighbors(ordered, 'x'), { prev: null, next: null });
});

test('Gruppen: aufeinanderfolgend gleich, Gefahrenzone eigene letzte Gruppe', () => {
  const groups = veitSectionGroups(
    orderVeitSections([
      { id: 'a', group: 'Start' },
      { id: 'b', group: 'Start' },
      { id: 'x', group: 'Start', danger: true },
      { id: 'c', group: 'API' },
      { id: 'd' },
    ]),
  );
  assert.deepEqual(
    groups.map((g) => [g.group ?? null, g.danger, g.items.map((s) => s.id)]),
    [
      ['Start', false, ['a', 'b']],
      ['API', false, ['c']],
      [null, false, ['d']],
      [null, true, ['x']],
    ],
  );
});

test('Abschnitt aus dem URL-Hash', () => {
  assert.equal(veitSectionFromHash('#geraete', sections), 'geraete');
  assert.equal(veitSectionFromHash('geraete', sections), 'geraete');
  assert.equal(veitSectionFromHash('#unbekannt', sections), null);
  assert.equal(veitSectionFromHash('', sections), null);
  assert.equal(veitSectionFromHash('#%E0%A4%A', sections), null);
});

test('Token der Abschnittsliste in theme.css', () => {
  const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
  assert.match(css, /--veit-section-nav:\s*15rem;/);
  assert.match(css, /--grid-template-columns-veit-section:/);
});

test('Stufe: füllt die Hauptspalte einer VeitPage, gilt die Stufe der Seite', () => {
  // VeitPage width="default" bei 1280 px: Seite 1152 px (breit), Hauptspalte 1088 px.
  assert.equal(resolveVeitSectionStage('medium', 1088, { stage: 'wide', width: 1088 }), 'wide');
  // Schmaler als die Hauptspalte (z. B. in einer Karte): eigene Messung.
  assert.equal(resolveVeitSectionStage('medium', 800, { stage: 'wide', width: 1088 }), 'medium');
  // Außerhalb einer Seite oder vor der Messung: eigene Messung.
  assert.equal(resolveVeitSectionStage('compact', 1088, null), 'compact');
  assert.equal(resolveVeitSectionStage('medium', 0, { stage: 'wide', width: 1088 }), 'medium');
});
