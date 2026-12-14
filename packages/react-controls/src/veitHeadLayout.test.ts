import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  resolveVeitBreadcrumbs,
  resolveVeitHeadLayout,
  resolveVeitPageAsideBeside,
  veitPageAsideNeedPx,
} from './veitHeadLayout.ts';

const head = (available: number, title: number, actions: number, description = 0) =>
  resolveVeitHeadLayout({ available, gap: 12, parts: { title, description, actions } });

test('Kopf: Aktionen neben dem Titel, wenn beides in eine Zeile passt', () => {
  assert.equal(head(400, 200, 188), 'inline');
  assert.equal(head(400, 200, 188.4), 'inline');
  assert.equal(head(400, 200, 189), 'stacked');
});

test('Kopf mit Beschreibung: Aktionen unter den Titel, wenn die Beschreibung daneben zu schmal würde', () => {
  // 375-px-Handy (343 px Innenbreite): kurzer Titel und Knopf passen, die Beschreibung bliebe aber ein Streifen.
  assert.equal(head(343, 120, 110), 'inline');
  // Breitere Aktionen (> 160 px) gehen unter den Titel, die Beschreibung bliebe sonst ein Streifen.
  assert.equal(head(343, 120, 170, 600), 'stacked');
  // Kurze Beschreibung, die ganz neben die Aktionen passt, zählt nur mit ihrer Breite.
  assert.equal(head(343, 120, 110, 180), 'inline');
  // Breit: Textspalte mindestens 320 px neben den Aktionen.
  assert.equal(head(900, 200, 170, 1200), 'inline');
  assert.equal(head(501, 200, 170, 1200), 'stacked');
  assert.equal(head(502, 200, 170, 1200), 'inline');
});

test('Kopf ohne Aktionen bleibt einzeilig, auch wenn der Titel umbricht', () => {
  assert.equal(head(100, 400, 0), 'inline');
});

test('Brotkrumen: kompakt nur die Elternseite, sonst die Kette, ohne Einträge nichts', () => {
  const crumbs = [
    { label: 'Karte', to: '/' },
    { label: 'Main', to: '/gewaesser/main' },
  ];
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'compact'), { mode: 'parent', parent: crumbs[1] });
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'medium'), { mode: 'chain', items: crumbs });
  assert.deepEqual(resolveVeitBreadcrumbs(crumbs, 'wide'), { mode: 'chain', items: crumbs });
  assert.deepEqual(resolveVeitBreadcrumbs([], 'wide'), { mode: 'none' });
  assert.deepEqual(resolveVeitBreadcrumbs(undefined, 'compact'), { mode: 'none' });
});

test('Begleitspalte: Platzbedarf aus Hauptspalte 36 rem, Abstand 1,5 rem und Spalte 18/22 rem', () => {
  assert.equal(veitPageAsideNeedPx('sm'), 888);
  assert.equal(veitPageAsideNeedPx('md'), 952);
  assert.equal(veitPageAsideNeedPx('sm', 20), 1110);
});

test('Begleitspalte: nebeneinander ab dem Platzbedarf, zurück erst 8 px darunter', () => {
  assert.equal(resolveVeitPageAsideBeside(887, 'sm'), false);
  assert.equal(resolveVeitPageAsideBeside(888, 'sm'), true);
  assert.equal(resolveVeitPageAsideBeside(881, 'sm', 16, true), true);
  assert.equal(resolveVeitPageAsideBeside(880, 'sm', 16, true), true);
  assert.equal(resolveVeitPageAsideBeside(879, 'sm', 16, true), false);
  assert.equal(resolveVeitPageAsideBeside(881, 'sm', 16, false), false);
});

test('Kopf: eine kurze Aktion bleibt schmal neben dem Titel', () => {
  // „Auf Karte“ 110 px mit langer Beschreibung auf dem Handy: Textspalte 221 px ≥ 160
  assert.equal(head(343, 120, 110, 600), 'inline');
  // Icon-Knopf 44 px neben langem Titel (Titel bricht um)
  assert.equal(head(343, 500, 44), 'inline');
  // zu wenig Platz für die Textspalte daneben
  assert.equal(head(280, 260, 120, 600), 'stacked');
  // „Neues Mundstück“ 150 px: Textspalte 181 px
  assert.equal(head(343, 200, 150, 600), 'inline');
  // länger als 160 px → wie bisher
  assert.equal(head(343, 260, 170), 'stacked');
});
