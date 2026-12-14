import assert from 'node:assert/strict';
import test from 'node:test';

import {
  VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX,
  veitBoardColumnHead,
  veitChartExpandPlacement,
  veitEmptyStateSmall,
  veitFilterBarChipsInRow,
  veitFilterBarCountPlacement,
  veitHeadDescriptionClamp,
  veitPageHeaderDisplay,
  veitPageActionBarNoticeInRow,
  veitPageGap,
  veitSplitDetailFrame,
  veitStatTilePadding,
  veitToolShellBars,
} from './veitCompact.ts';
import { VEIT_FILTER_BAR_PARTS, type VeitFilterBarPart } from './veitFilterBarLayout.ts';

const GAP = 8;

function bar(available: number, parts: Partial<Record<VeitFilterBarPart, number>>) {
  const all = Object.fromEntries(VEIT_FILTER_BAR_PARTS.map((p) => [p, parts[p] ?? 0])) as Record<VeitFilterBarPart, number>;
  return { available, gap: GAP, parts: all };
}

test('Seite: Abstand kompakt 16 px, ab mittel 24 px', () => {
  assert.equal(veitPageGap('compact'), 'gap-4');
  assert.equal(veitPageGap('medium'), 'gap-6');
  assert.equal(veitPageGap('wide'), 'gap-6');
});

test('Liste + Detail: nur das Detail als eigene Seite ist randlos', () => {
  assert.equal(veitSplitDetailFrame('detail'), 'bare');
  assert.equal(veitSplitDetailFrame('split'), 'card');
  assert.equal(veitSplitDetailFrame('list'), 'card');
  assert.equal(veitSplitDetailFrame('sheet'), 'card');
});

test('Filterleiste ohne Suche: Chips in Zeile 1, solange genug Platz bleibt', () => {
  // 343 px (375 px Handy, 16 px Rand), „Filter (2)“ 100 px: 343 − 108 = 235 ≥ 120
  assert.equal(veitFilterBarChipsInRow(bar(343, { chips: 400, filterButton: 100 }), 'stacked'), true);
  // Mit Sortierung 150: 343 − 100 − 150 − 16 = 77 < 120 → eigene Zeile
  assert.equal(veitFilterBarChipsInRow(bar(343, { chips: 400, filterButton: 100, sort: 150 }), 'stacked'), false);
  // `minimal`: Sortierung im Sheet, zählt nicht
  assert.equal(veitFilterBarChipsInRow(bar(343, { chips: 400, filterButton: 100, sort: 150 }), 'minimal'), true);
  // Nur Chips: alles frei
  assert.equal(veitFilterBarChipsInRow(bar(VEIT_FILTER_BAR_CHIPS_ROW_MIN_PX, { chips: 400 }), 'stacked'), true);
});

test('Filterleiste: mit Suche, ohne Chips oder inline bleibt es beim Bisherigen', () => {
  assert.equal(veitFilterBarChipsInRow(bar(343, { search: 192, chips: 400 }), 'stacked'), false);
  assert.equal(veitFilterBarChipsInRow(bar(343, { filterButton: 100 }), 'stacked'), false);
  assert.equal(veitFilterBarChipsInRow(bar(1280, { chips: 400 }), 'inline'), false);
});

test('Filterleiste: Trefferzahl schmal nur beim Suchen/Filtern sichtbar', () => {
  assert.equal(veitFilterBarCountPlacement('inline', false), 'row');
  assert.equal(veitFilterBarCountPlacement('split', false), 'row');
  assert.equal(veitFilterBarCountPlacement('stacked', false), 'hidden');
  assert.equal(veitFilterBarCountPlacement('minimal', false), 'hidden');
  assert.equal(veitFilterBarCountPlacement('stacked', true), 'meta');
  assert.equal(veitFilterBarCountPlacement('minimal', true), 'meta');
});

test('Board: Spaltenkopf in den Reitern nur für Screenreader', () => {
  assert.equal(veitBoardColumnHead('pager'), 'tabs');
  assert.equal(veitBoardColumnHead('pair'), 'visible');
  assert.equal(veitBoardColumnHead('row'), 'visible');
});

test('Diagramm: Vollbild-Knopf ohne Titel in der Werkzeugzeile bzw. neben der Ablesezeile', () => {
  assert.equal(veitChartExpandPlacement({ expand: false, head: true, tools: true, readout: true }), 'none');
  assert.equal(veitChartExpandPlacement({ expand: true, head: true, tools: true, readout: true }), 'head');
  assert.equal(veitChartExpandPlacement({ expand: true, head: false, tools: true, readout: true }), 'tools');
  assert.equal(veitChartExpandPlacement({ expand: true, head: false, tools: false, readout: true }), 'readout');
  assert.equal(veitChartExpandPlacement({ expand: true, head: false, tools: false, readout: false }), 'head');
});

test('Leerzustand: kompakt klein, ohne bekannte Stufe wie bisher', () => {
  assert.equal(veitEmptyStateSmall({ size: 'md', embedded: false, stage: 'compact' }), true);
  assert.equal(veitEmptyStateSmall({ size: 'md', embedded: false, stage: 'medium' }), false);
  assert.equal(veitEmptyStateSmall({ size: 'md', embedded: false, stage: null }), false);
  assert.equal(veitEmptyStateSmall({ size: 'sm', embedded: false, stage: 'wide' }), true);
  assert.equal(veitEmptyStateSmall({ size: 'md', embedded: true, stage: 'wide' }), true);
});

test('Kennzahl: lg kompakt mit 16 px Innenabstand', () => {
  assert.equal(veitStatTilePadding('lg', 'compact'), 'p-4');
  assert.equal(veitStatTilePadding('lg', 'medium'), 'p-5');
  assert.equal(veitStatTilePadding('lg', null), 'p-5');
  assert.equal(veitStatTilePadding('md', 'compact'), 'p-4');
  assert.equal(veitStatTilePadding('sm', 'wide'), 'p-3');
});

test('Werkzeugrahmen: gestapelte Leisten teilen sich einen Abstand', () => {
  assert.deepEqual(veitToolShellBars({ tabsRow: 'none', period: false, filterBar: false }), {
    period: 'py-2',
    filterBar: 'py-2',
    content: 'pt-3',
  });
  // Reiter (ohne Abstand unten), darunter Filterleiste: diese oben 8 px, Inhalt 8 px darunter
  assert.deepEqual(veitToolShellBars({ tabsRow: 'flush', period: false, filterBar: true }), {
    period: 'py-2',
    filterBar: 'py-2',
    content: 'pt-2',
  });
  // Reiter, Zeitraum, Filterleiste: Filterleiste ohne eigenen Abstand oben
  assert.deepEqual(veitToolShellBars({ tabsRow: 'flush', period: true, filterBar: true }), {
    period: 'py-2',
    filterBar: 'pb-2',
    content: 'pt-2',
  });
  // Ansicht + Zeitraum in einer Zeile, darunter Filterleiste
  assert.deepEqual(veitToolShellBars({ tabsRow: 'padded', period: false, filterBar: true }), {
    period: 'pb-2',
    filterBar: 'pb-2',
    content: 'pt-2',
  });
  // Nur Reiter: Inhalt wie bisher 12 px darunter
  assert.equal(veitToolShellBars({ tabsRow: 'flush', period: false, filterBar: false }).content, 'pt-3');
});

test('Aktionsleiste: Hinweis in der Knopfzeile, wenn daneben genug Platz bleibt', () => {
  const m = (available: number, secondary = 0) => ({
    available,
    gap: GAP,
    parts: { backLabeled: 110, backIcon: 44, secondary, primary: 120 },
  });
  const compact = { compact: true, wrap: false };
  // 343 − (44 + 120 + 8) − 8 = 163 ≥ 120
  assert.equal(veitPageActionBarNoticeInRow(m(343), compact, false), true);
  // mit „Speichern“ 100 daneben: 343 − 280 − 8 = 55 → darüber
  assert.equal(veitPageActionBarNoticeInRow(m(343, 100), compact, false), false);
  // `secondary` steht ohnehin darüber (wrap): zählt nicht
  assert.equal(veitPageActionBarNoticeInRow(m(343, 100), { compact: true, wrap: true }, false), true);
  // `primary` in voller Breite
  assert.equal(veitPageActionBarNoticeInRow(m(343), compact, true), false);
  // breit mit Text-Zurück
  assert.equal(veitPageActionBarNoticeInRow(m(1000, 100), { compact: false, wrap: false }, false), true);
});

test('Kopf: Beschreibung kompakt zweizeilig, Hero-Titel erst ab mittel', () => {
  assert.equal(veitHeadDescriptionClamp('compact'), true);
  assert.equal(veitHeadDescriptionClamp('medium'), false);
  assert.equal(veitHeadDescriptionClamp(null), false);
  assert.equal(veitPageHeaderDisplay('display', 'compact'), false);
  assert.equal(veitPageHeaderDisplay('display', 'medium'), true);
  assert.equal(veitPageHeaderDisplay('default', 'wide'), false);
});
