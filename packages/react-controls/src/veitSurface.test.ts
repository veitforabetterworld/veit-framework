import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  clampVeitDockHeight,
  mergeVeitDockInsets,
  resolveVeitDockRelease,
  VEIT_DOCK_MEDIUM_PX,
  VEIT_DOCK_PEEK_MAX_PX,
  VEIT_DOCK_PEEK_MIN_PX,
  VEIT_DOCK_RAIL_PX,
  VEIT_DOCK_WIDE_PX,
  veitDockInsetFor,
  veitDockSnapCycle,
  veitDockSnapForKey,
  veitDockSnapHeights,
  veitDockSnapStep,
} from './veitDock.ts';
import { resolveVeitStageCollapsed } from './veitStageLogic.ts';
import {
  clampVeitWorkspaceSplit,
  parseVeitWorkspaceSplit,
  resolveVeitWorkspaceLayout,
  VEIT_WORKSPACE_SPLIT_INITIAL,
  type VeitWorkspaceLayoutInput,
} from './veitWorkspaceLogic.ts';

const REM = 16;

test('Dock-Maße stimmen mit theme.css überein', () => {
  const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
  const rem = (name: string) => Number(new RegExp(`${name}:\\s*([\\d.]+)rem`).exec(css)?.[1]) * REM;
  assert.equal(rem('--veit-dock-medium'), VEIT_DOCK_MEDIUM_PX);
  assert.equal(rem('--veit-dock-wide'), VEIT_DOCK_WIDE_PX);
  assert.equal(rem('--veit-dock-rail'), VEIT_DOCK_RAIL_PX);
  assert.equal(rem('--veit-dock-peek-min'), VEIT_DOCK_PEEK_MIN_PX);
  assert.equal(rem('--veit-dock-peek-max'), VEIT_DOCK_PEEK_MAX_PX);
  // Lampdesigner (Frage 48): klebende Bühne 236 px, mitscrollend 318 px.
  assert.equal(rem('--veit-stage-sticky'), 236);
  assert.equal(rem('--veit-stage-static'), 318);
});

test('Rastpunkte: peek folgt dem Inhalt zwischen 96 und 168 px, half 50 %, full ganze Höhe', () => {
  assert.deepEqual(veitDockSnapHeights(800, 120), { peek: 120, half: 400, full: 800 });
  assert.deepEqual(veitDockSnapHeights(800, 40), { peek: 96, half: 400, full: 800 });
  assert.deepEqual(veitDockSnapHeights(800, 400), { peek: 168, half: 400, full: 800 });
  // Niedrige Fläche: aufsteigend, nie höher als die Fläche.
  assert.deepEqual(veitDockSnapHeights(250, 160), { peek: 160, half: 160, full: 250 });
  assert.deepEqual(veitDockSnapHeights(80, 160), { peek: 80, half: 80, full: 80 });
});

test('Rastpunkt-Schritte, Tippen auf den Griff und Tasten', () => {
  assert.equal(veitDockSnapStep('peek', 1), 'half');
  assert.equal(veitDockSnapStep('full', 1), 'full');
  assert.equal(veitDockSnapStep('peek', -1), 'peek');
  assert.equal(veitDockSnapCycle('peek'), 'half');
  assert.equal(veitDockSnapCycle('half'), 'full');
  assert.equal(veitDockSnapCycle('full'), 'peek');
  assert.equal(veitDockSnapForKey('half', 'ArrowUp'), 'full');
  assert.equal(veitDockSnapForKey('half', 'ArrowDown'), 'peek');
  assert.equal(veitDockSnapForKey('half', 'Home'), 'peek');
  assert.equal(veitDockSnapForKey('peek', 'End'), 'full');
  assert.equal(veitDockSnapForKey('peek', 'Enter'), null);
});

test('Loslassen: nächster Rastpunkt ohne Wurf, Wurf springt in Wurfrichtung', () => {
  const h = { peek: 120, half: 400, full: 800 };
  assert.equal(resolveVeitDockRelease(h, 250, 0, 'peek'), 'peek');
  assert.equal(resolveVeitDockRelease(h, 300, 0, 'peek'), 'half');
  assert.equal(resolveVeitDockRelease(h, 650, 0, 'half'), 'full');
  // Kurzer schneller Wurf nach oben aus peek: mindestens half.
  assert.equal(resolveVeitDockRelease(h, 140, 0.9, 'peek'), 'half');
  // Wurf nach oben über half hinaus: full.
  assert.equal(resolveVeitDockRelease(h, 450, 0.9, 'peek'), 'full');
  // Wurf nach unten aus full: half.
  assert.equal(resolveVeitDockRelease(h, 760, -0.9, 'full'), 'half');
  // Wurf nach unten unter half: peek.
  assert.equal(resolveVeitDockRelease(h, 380, -0.9, 'full'), 'peek');
  assert.equal(clampVeitDockHeight(h, 40), 120);
  assert.equal(clampVeitDockHeight(h, 900), 800);
});

test('Verdeckter Bereich: Sheet unten, Seitendock nach Schreibrichtung, Zusammenführen je Seite', () => {
  assert.deepEqual(veitDockInsetFor({ placement: 'sheet', side: 'start', extent: 168 }), { top: 0, right: 0, bottom: 168, left: 0 });
  assert.deepEqual(veitDockInsetFor({ placement: 'side', side: 'start', extent: 348 }), { top: 0, right: 0, bottom: 0, left: 348 });
  assert.deepEqual(veitDockInsetFor({ placement: 'side', side: 'end', extent: 392 }), { top: 0, right: 392, bottom: 0, left: 0 });
  assert.deepEqual(veitDockInsetFor({ placement: 'side', side: 'start', extent: 348, rtl: true }), { top: 0, right: 348, bottom: 0, left: 0 });
  assert.deepEqual(
    mergeVeitDockInsets([
      { top: 0, right: 0, bottom: 0, left: 348 },
      { top: 0, right: 392, bottom: 0, left: 0 },
      { top: 0, right: 0, bottom: 0, left: 56 },
    ]),
    { top: 0, right: 392, bottom: 0, left: 348 },
  );
});

test('Bühne: Plätze mit label klappen zu, größte Ersparnis zuerst', () => {
  const row = (start: number, center: number, end: number, collapsible = { start: true, center: true, end: false }) => [
    { slot: 'topStart' as const, width: start, collapsedWidth: 36, collapsible: collapsible.start },
    { slot: 'topCenter' as const, width: center, collapsedWidth: 36, collapsible: collapsible.center },
    { slot: 'topEnd' as const, width: end, collapsedWidth: 36, collapsible: collapsible.end },
  ];
  assert.deepEqual(resolveVeitStageCollapsed(row(120, 200, 80), 500, 8), []);
  assert.deepEqual(resolveVeitStageCollapsed(row(120, 200, 80), 400, 8), ['topCenter']);
  assert.deepEqual(resolveVeitStageCollapsed(row(120, 200, 80), 200, 8), ['topStart', 'topCenter']);
  // Nicht zuklappbar: bleibt, auch wenn es nicht passt.
  assert.deepEqual(resolveVeitStageCollapsed(row(0, 0, 400), 300, 8), []);
  // Leere Plätze zählen nicht (auch kein gap).
  assert.deepEqual(resolveVeitStageCollapsed(row(0, 292, 0), 292, 8), []);
});

const base: VeitWorkspaceLayoutInput = {
  stage: 'compact',
  surfaceMode: 'fill',
  hasSurface: true,
  hasMain: false,
  hasMainTabs: false,
  mainFill: false,
  start: { compact: 'sheet', collapsible: true },
  end: { compact: 'sheet', collapsible: false, open: true },
  footerIn: 'page',
};

test('Arbeitsbereich kompakt, Karte: start und end in einem Sheet, end auf dem Stapel von start', () => {
  const layout = resolveVeitWorkspaceLayout(base);
  assert.equal(layout.overlay, true);
  assert.deepEqual(layout.docks, [{ key: 'combined', placement: 'sheet', side: 'start', parts: ['start', 'end'], collapsible: false }]);
  const closed = resolveVeitWorkspaceLayout({ ...base, end: { ...base.end!, open: false } });
  assert.deepEqual(closed.docks[0]?.parts, ['start']);
});

test('Arbeitsbereich mittel: end angedockt mit start darunter, sonst start allein (einklappbar)', () => {
  const layout = resolveVeitWorkspaceLayout({ ...base, stage: 'medium' });
  assert.deepEqual(layout.docks, [{ key: 'combined', placement: 'side', side: 'end', parts: ['start', 'end'], collapsible: false }]);
  const closed = resolveVeitWorkspaceLayout({ ...base, stage: 'medium', end: { ...base.end!, open: false } });
  assert.deepEqual(closed.docks, [{ key: 'start', placement: 'side', side: 'start', parts: ['start'], collapsible: true }]);
});

test('Arbeitsbereich breit (Frage 6): zwei Panels, linkes einklappbar', () => {
  const layout = resolveVeitWorkspaceLayout({ ...base, stage: 'wide' });
  assert.deepEqual(layout.docks, [
    { key: 'start', placement: 'side', side: 'start', parts: ['start'], collapsible: true },
    { key: 'end', placement: 'side', side: 'end', parts: ['end'], collapsible: false },
  ]);
});

test('Brass: Bühne oben, Bauplan als main, Klang/Analyse als Reiter, Inspector als Sheet', () => {
  const input: VeitWorkspaceLayoutInput = {
    ...base,
    surfaceMode: 'top',
    hasMain: true,
    hasMainTabs: true,
    mainFill: true,
    start: { compact: 'tabs', collapsible: true },
    end: { compact: 'sheet', collapsible: false, open: true },
  };
  const compact = resolveVeitWorkspaceLayout(input);
  assert.equal(compact.overlay, false);
  assert.deepEqual(compact.tabs, ['start']);
  assert.deepEqual(compact.docks.map((d) => [d.placement, d.parts]), [['sheet', ['end']]]);
  const medium = resolveVeitWorkspaceLayout({ ...input, stage: 'medium' });
  assert.deepEqual(medium.tabs, ['start']);
  assert.deepEqual(medium.docks.map((d) => [d.placement, d.side, d.parts]), [['side', 'end', ['end']]]);
  assert.equal(medium.split, true);
  const wide = resolveVeitWorkspaceLayout({ ...input, stage: 'wide' });
  assert.deepEqual(wide.tabs, []);
  assert.deepEqual(wide.docks.map((d) => d.key), ['start', 'end']);
});

test('Lampdesigner: Bühne oben, Inspector inline auf kompakt, rechts ab mittel, Fußleiste in end', () => {
  const input: VeitWorkspaceLayoutInput = {
    ...base,
    surfaceMode: 'top',
    start: null,
    end: { compact: 'inline', collapsible: false, open: true },
    footerIn: 'end',
  };
  const compact = resolveVeitWorkspaceLayout(input);
  assert.deepEqual(compact.inline, ['end']);
  assert.deepEqual(compact.docks, []);
  assert.equal(compact.footerInEnd, false);
  const medium = resolveVeitWorkspaceLayout({ ...input, stage: 'medium' });
  assert.deepEqual(medium.docks.map((d) => [d.side, d.parts]), [['end', ['end']]]);
  assert.equal(medium.footerInEnd, true);
  assert.equal(medium.split, false);
  // Bei vollflächiger Fläche oder mainFill gibt es kein inline: dann Sheet.
  assert.deepEqual(resolveVeitWorkspaceLayout({ ...input, surfaceMode: 'fill' }).docks[0]?.placement, 'sheet');
  assert.deepEqual(resolveVeitWorkspaceLayout({ ...input, hasMain: true, mainFill: true }).inline, []);
});

test('Reiter nur mit Host-Reitern; Teiler gemerkt und begrenzt', () => {
  const layout = resolveVeitWorkspaceLayout({ ...base, surfaceMode: 'top', hasMain: true, start: { compact: 'tabs', collapsible: false } });
  assert.deepEqual(layout.tabs, []);
  assert.deepEqual(layout.docks[0]?.parts, ['start', 'end']);
  assert.equal(parseVeitWorkspaceSplit(null), VEIT_WORKSPACE_SPLIT_INITIAL);
  assert.equal(parseVeitWorkspaceSplit('kaputt'), VEIT_WORKSPACE_SPLIT_INITIAL);
  assert.equal(parseVeitWorkspaceSplit('0.55'), 0.55);
  assert.equal(clampVeitWorkspaceSplit(0.05), 0.2);
  assert.equal(clampVeitWorkspaceSplit(0.95), 0.75);
});
