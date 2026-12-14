import assert from 'node:assert/strict';
import test from 'node:test';

import { VEIT_CONTAINER_STAGE_MEDIUM_PX } from './veitContainerStage.ts';
import {
  resolveVeitFilterBarLevel,
  resolveVeitPageActionBarLayout,
  VEIT_FILTER_BAR_PARTS,
  veitFilterBarButtonLabel,
  veitFilterBarHasSheet,
  veitFilterBarTexts,
  veitFilterBarTextsFor,
  veitPageActionBarTextsFor,
  veitSearchInputClass,
  type VeitFilterBarPart,
} from './veitFilterBarLayout.ts';

const GAP = 8;

function bar(available: number, parts: Partial<Record<VeitFilterBarPart, number>>) {
  const all = Object.fromEntries(VEIT_FILTER_BAR_PARTS.map((p) => [p, parts[p] ?? 0])) as Record<VeitFilterBarPart, number>;
  return { available, gap: GAP, parts: all };
}

// Lampdesigner-Galerie: Suche (Mindestbreite 192), Sortierung 150, Trefferzahl 90.
const gallery = { search: 192, sort: 150, count: 90 };
// Plenivo Personen: Suche, Tag-Chips 320, zwei Selects 260, Sortierung 150, „Filter (2)“ 100.
const persons = { search: 192, chips: 320, filters: 260, sort: 150, filterButton: 100 };

test('Filterleiste: alles in einer Zeile, wenn es passt', () => {
  assert.equal(resolveVeitFilterBarLevel(bar(1280, gallery)), 'inline');
  assert.equal(resolveVeitFilterBarLevel(bar(1280, persons)), 'inline');
});

test('Filterleiste: Chips in eigene Zeile, Filter ins Sheet (split)', () => {
  // 192+320+260+150 + 3 Abstände = 946 > 768; Zeile 1 ohne Chips/Filter: 192+150+100 + 2 Abstände = 458
  assert.equal(resolveVeitFilterBarLevel(bar(768, persons)), 'split');
});

test('Filterleiste: Zeitraum rutscht in eigene Zeile (stacked)', () => {
  const calendar = { search: 192, sort: 150, period: 260, filterButton: 100, filters: 200 };
  // split: 192+150+100+260 + 3×8 = 726 > 600; stacked: 192+150+100 + 2×8 = 458
  assert.equal(resolveVeitFilterBarLevel(bar(600, calendar)), 'stacked');
});

test('Filterleiste: Handy (343 px) Suche + „Filter (n)“, Sortierung im Sheet (minimal)', () => {
  // stacked: 192+150+100 + 16 = 458 > 343; minimal: 192+100+8 = 300
  assert.equal(resolveVeitFilterBarLevel(bar(343, persons)), 'minimal');
});

test('Filterleiste: ohne Filter kein minimal (Sheet nur mit Sortierung wäre leer an Filtern)', () => {
  assert.equal(resolveVeitFilterBarLevel(bar(300, gallery)), 'stacked');
  assert.equal(resolveVeitFilterBarLevel(bar(200, gallery)), 'stacked');
});

test('Filterleiste: nichts passt → schmalste Stufe', () => {
  assert.equal(resolveVeitFilterBarLevel(bar(100, persons)), 'minimal');
  // ungemessen (0 px) ebenso
  assert.equal(resolveVeitFilterBarLevel(bar(0, persons)), 'minimal');
});

test('Filterleiste: filtersInSheet überspringt inline (Spaltenfilter von VeitDataTable)', () => {
  const table = { sort: 180, filters: 160, filterButton: 100 };
  assert.equal(resolveVeitFilterBarLevel(bar(1280, table)), 'inline');
  assert.equal(resolveVeitFilterBarLevel(bar(1280, table), { filtersInSheet: true }), 'split');
  // ohne Filter gilt inline weiter
  assert.equal(resolveVeitFilterBarLevel(bar(1280, { sort: 180 }), { filtersInSheet: true }), 'inline');
});

test('Filterleiste: Sheet-Knopf nur mit Filtern (bzw. minimal mit Sortierung), nie inline', () => {
  assert.equal(veitFilterBarHasSheet('inline', { filters: true, sort: true }), false);
  assert.equal(veitFilterBarHasSheet('split', { filters: true, sort: false }), true);
  assert.equal(veitFilterBarHasSheet('stacked', { filters: false, sort: true }), false);
  assert.equal(veitFilterBarHasSheet('minimal', { filters: false, sort: true }), true);
});

test('Filterleiste: Knopf „Filter (n)“ und Texte', () => {
  assert.equal(veitFilterBarButtonLabel(veitFilterBarTexts.de, 0), 'Filter');
  assert.equal(veitFilterBarButtonLabel(veitFilterBarTexts.de, undefined), 'Filter');
  assert.equal(veitFilterBarButtonLabel(veitFilterBarTexts.de, 3), 'Filter (3)');
  assert.equal(veitFilterBarButtonLabel(veitFilterBarTexts.en, 2), 'Filters (2)');
  assert.equal(veitFilterBarTextsFor('de-AT').today, 'Heute');
  assert.equal(veitFilterBarTextsFor('fr').today, 'Today');
  assert.equal(veitFilterBarTextsFor(undefined).today, 'Heute');
  assert.deepEqual(Object.keys(veitFilterBarTexts.de).sort(), Object.keys(veitFilterBarTexts.en).sort());
});

test('Aktionsleiste: kompakt unter der Stufengrenze, secondary bricht um, wenn es nicht passt', () => {
  const parts = { backLabeled: 100, backIcon: 36, secondary: 120, primary: 140 };
  const wide = resolveVeitPageActionBarLayout({ available: 900, gap: GAP, parts });
  assert.deepEqual(wide, { compact: false, wrap: false });
  // kompakt zählt der Pfeil: 36+120+140 + 16 = 312
  assert.deepEqual(resolveVeitPageActionBarLayout({ available: 343, gap: GAP, parts }), { compact: true, wrap: false });
  assert.deepEqual(resolveVeitPageActionBarLayout({ available: 280, gap: GAP, parts }), { compact: true, wrap: true });
  assert.deepEqual(
    resolveVeitPageActionBarLayout({ available: VEIT_CONTAINER_STAGE_MEDIUM_PX, gap: GAP, parts }),
    { compact: false, wrap: false },
  );
  // ohne secondary nie umbrechen; ungemessen nicht kompakt-geraten, aber auch kein Umbruch
  assert.deepEqual(resolveVeitPageActionBarLayout({ available: 100, gap: GAP, parts: { ...parts, secondary: 0 } }), {
    compact: true,
    wrap: false,
  });
  assert.equal(veitPageActionBarTextsFor('en').back, 'Back');
});

test('veitSearchInputClass: gleich in @veit/react-dialog (eigene Kopie, kein Paket-Kreis)', async () => {
  const dialog = await import('../../react-dialog/src/veitSearchInputClass.ts');
  assert.equal(dialog.veitSearchInputClass(true), veitSearchInputClass(true));
  assert.equal(dialog.veitSearchInputClass(false), veitSearchInputClass(false));
  assert.equal(veitSearchInputClass(), 'input w-full text-sm pl-8');
});

test('Filterleiste: Suche + Sortierung + Trefferzahl auf dem Handy ohne Zahl in Zeile 1', () => {
  // Gemessen bei 375 px (Innenbreite 343): Suche 192, „Neueste“ 113, „128 Lampen“ 81.
  // Eine Zeile bräuchte 192 + 113 + 81 + 2 × 8 = 402 > 343 → stacked (Zahl nicht in Zeile 1); ab 402 passt alles in
  // eine Zeile (ohne Chips/Filter ist das `inline`).
  const parts = { search: 192, sort: 113, count: 81 };
  assert.equal(resolveVeitFilterBarLevel(bar(343, parts)), 'stacked');
  assert.equal(resolveVeitFilterBarLevel(bar(401, parts)), 'stacked');
  assert.equal(resolveVeitFilterBarLevel(bar(402, parts)), 'inline');
  assert.equal(resolveVeitFilterBarLevel(bar(468, parts)), 'inline');
});
