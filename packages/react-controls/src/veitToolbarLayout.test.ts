import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  resolveVeitToolbarLayout,
  resolveVeitToolbarOverflow,
  veitToolbarGroupBreaks,
  veitToolbarKeyTarget,
  veitToolbarNaturalSize,
  veitToolbarParts,
  veitToolbarPriorityOrder,
  type VeitToolbarAxisSizes,
  type VeitToolbarLayoutItem,
} from './veitToolbarLayout.ts';
import { veitToolbarTextsFor } from './veitToolbarTexts.ts';

// Maus: Knopf 36 px, Trenner 1 px + 2 × 2 px Rand, Abstand 2 px, Rand der Leiste 2 × 4 px + 2 × 1 px.
const H: VeitToolbarAxisSizes = { tool: 36, more: 36, separator: 5 };
const GAP = 2;
const CHROME = 10;

/** Brass-Bauplan: Verlauf, Ansicht, Auswahl/3D, Anordnen. */
const brass: VeitToolbarLayoutItem[] = [
  { group: 'history', priority: 3 }, // Rückgängig
  { group: 'history', priority: 3 }, // Wiederholen
  { group: 'view', priority: 2 }, // Einpassen
  { group: 'view', priority: 2 }, // Mehrfachauswahl
  { group: 'view', priority: 2 }, // 3D
  { group: 'arrange' }, // Automatisch anordnen
  { group: 'arrange' }, // Vorlage wiederherstellen
];

test('Teile: Trenner nur bei Gruppenwechsel, „Mehr“ am Ende', () => {
  assert.deepEqual(veitToolbarParts(brass, [0, 1, 2], H, false), [36, 36, 5, 36]);
  assert.deepEqual(veitToolbarParts(brass, [0, 5], H, true), [36, 5, 36, 36]);
  assert.deepEqual(veitToolbarParts([{}, {}], [0, 1], H, false), [36, 36]);
});

test('Reihenfolge nach priority, bei Gleichstand nach Position', () => {
  assert.deepEqual(veitToolbarPriorityOrder(brass), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(veitToolbarPriorityOrder([{}, { priority: 1 }, {}, { priority: 5 }]), [3, 1, 0, 2]);
});

test('alles passt: kein Überlauf', () => {
  // 7 × 36 + 2 Trenner × 5 + 8 Abstände × 2 = 252 + 10 + 16 = 278
  assert.equal(resolveVeitToolbarOverflow(brass, H, GAP, 278), null);
  assert.deepEqual(resolveVeitToolbarOverflow(brass, H, GAP, 277), [0, 1, 2, 3, 4]);
});

test('kompakt (Brass): Rückgängig bis 3D sichtbar, Anordnen im Menü', () => {
  // 5 Knöpfe + 1 Trenner + Mehr: 6 × 36 + 5 + 6 × 2 = 233
  assert.deepEqual(resolveVeitToolbarOverflow(brass, H, GAP, 233), [0, 1, 2, 3, 4]);
  assert.deepEqual(resolveVeitToolbarOverflow(brass, H, GAP, 232), [0, 1, 2, 3]);
});

test('niedrige priority geht zuerst, auch wenn sie vorn steht', () => {
  const items: VeitToolbarLayoutItem[] = [{ priority: -1 }, {}, {}, { priority: 2 }];
  // Platz für 2 Knöpfe + Mehr: 3 × 36 + 2 × 2 = 112
  assert.deepEqual(resolveVeitToolbarOverflow(items, H, GAP, 112), [1, 3]);
});

test('eingeschalteter Umschalter bleibt sichtbar, auch mit niedriger priority', () => {
  const items: VeitToolbarLayoutItem[] = [{ priority: 5 }, { priority: 5 }, { priority: 5 }, { pressed: true }];
  assert.deepEqual(veitToolbarPriorityOrder(items), [3, 0, 1, 2]);
  assert.deepEqual(resolveVeitToolbarOverflow(items, H, GAP, 112), [0, 3]);
});

test('kein Platz: nur „Mehr“', () => {
  assert.deepEqual(resolveVeitToolbarOverflow(brass, H, GAP, 40), []);
});

test('Plenivo-Karte: 11 Werkzeuge auf 375 px', () => {
  const map: VeitToolbarLayoutItem[] = [
    { group: 'select', priority: 9 },
    ...Array.from({ length: 6 }, () => ({ group: 'draw', priority: 5 })),
    ...Array.from({ length: 4 }, () => ({ group: 'signs' })),
  ];
  // Touch 44 px; Leiste bis 375 − 2 × 12 Rand − 10 = 341 px
  const touch: VeitToolbarAxisSizes = { tool: 44, more: 44, separator: 5 };
  const visible = resolveVeitToolbarOverflow(map, touch, GAP, 341);
  // 7 × 44 = 308 + Trenner 5 + Mehr 44 = 357 zu viel; 6 Knöpfe + Trenner + Mehr = 308 + 5 + 7 × 2 = 327
  assert.deepEqual(visible, [0, 1, 2, 3, 4, 5]);
});

test('senkrecht nur, wenn die Fläche hoch genug ist', () => {
  const base = { items: brass, chrome: CHROME, gap: GAP, horizontal: H, vertical: H };
  // 3 Knöpfe + Trenner + Mehr übereinander: 4 × 36 + 5 + 4 × 2 + 10 = 167
  assert.equal(resolveVeitToolbarLayout({ ...base, requested: 'vertical', box: { width: 300, height: 167 } }).orientation, 'vertical');
  const low = resolveVeitToolbarLayout({ ...base, requested: 'vertical', box: { width: 300, height: 166 } });
  assert.equal(low.orientation, 'horizontal');
  assert.equal(low.visible, null);
  // fixed: bleibt senkrecht, Überlauf nach der Höhe
  const fixed = resolveVeitToolbarLayout({ ...base, requested: 'vertical', fixed: true, box: { width: 300, height: 166 } });
  assert.equal(fixed.orientation, 'vertical');
  // 156 px innen: Rückgängig, Wiederholen, Mehr (mit Einpassen bräuchte es Trenner + Knopf = 157 px)
  assert.deepEqual(fixed.visible, [0, 1]);
});

test('waagrecht: Überlauf nach der Breite ohne Rand', () => {
  const layout = resolveVeitToolbarLayout({
    items: brass,
    requested: 'horizontal',
    box: { width: 233 + CHROME, height: 40 },
    chrome: CHROME,
    gap: GAP,
    horizontal: H,
    vertical: H,
  });
  assert.deepEqual(layout, { orientation: 'horizontal', visible: [0, 1, 2, 3, 4] });
});

test('natürliche Breite: alle Werkzeuge plus Rand', () => {
  assert.equal(veitToolbarNaturalSize(brass, H, GAP, CHROME), 288);
  assert.equal(veitToolbarNaturalSize([], H, GAP, CHROME), 0);
});

test('Tastatur: Pfeile entlang der Ausrichtung mit Umlauf, Pos1/Ende', () => {
  const ids = ['undo', 'redo', 'fit', 'more'];
  assert.equal(veitToolbarKeyTarget(ids, 'undo', 'ArrowRight', 'horizontal'), 'redo');
  assert.equal(veitToolbarKeyTarget(ids, 'undo', 'ArrowLeft', 'horizontal'), 'more');
  assert.equal(veitToolbarKeyTarget(ids, 'more', 'ArrowRight', 'horizontal'), 'undo');
  assert.equal(veitToolbarKeyTarget(ids, 'undo', 'ArrowDown', 'horizontal'), null);
  assert.equal(veitToolbarKeyTarget(ids, 'redo', 'ArrowDown', 'vertical'), 'fit');
  assert.equal(veitToolbarKeyTarget(ids, 'redo', 'ArrowUp', 'vertical'), 'undo');
  assert.equal(veitToolbarKeyTarget(ids, 'fit', 'Home', 'vertical'), 'undo');
  assert.equal(veitToolbarKeyTarget(ids, 'fit', 'End', 'horizontal'), 'more');
  assert.equal(veitToolbarKeyTarget(ids, null, 'ArrowRight', 'horizontal'), 'undo');
  assert.equal(veitToolbarKeyTarget([], null, 'Home', 'horizontal'), null);
});

test('Gruppenwechsel für Trenner im Menü', () => {
  assert.deepEqual(veitToolbarGroupBreaks(brass), [false, false, true, false, false, true, false]);
});

test('Texte de/en', () => {
  assert.equal(veitToolbarTextsFor(undefined).more, 'Mehr');
  assert.equal(veitToolbarTextsFor('en-GB').moreTitle, 'More tools');
  assert.equal(veitToolbarTextsFor('fr').more, 'More');
});
