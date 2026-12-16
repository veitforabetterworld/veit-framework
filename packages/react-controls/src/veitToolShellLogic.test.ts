import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Node lädt die Quelle direkt (Type Stripping), daher mit Endung .ts.
import {
  resolveVeitToolShellNesting,
  resolveVeitToolShellRow,
  veitToolShellFabClearance,
  veitToolShellParts,
  veitToolShellPrimaryPlacement,
  veitToolShellTexts,
  veitToolShellTextsFor,
  veitToolShellWorkspace,
} from './veitToolShellLogic.ts';

test('Primäraktion: im Kopf, schwebend nur auf einer Seite ab Stufe 2 (nur Icons)', () => {
  const at = (variant: 'page' | 'widget' | 'embed', headerLevel: 0 | 1 | 2 | 3, hasPrimary = true) =>
    veitToolShellPrimaryPlacement({ variant, hasPrimary, headerLevel });
  assert.equal(at('page', 0), 'header');
  assert.equal(at('page', 1), 'header');
  assert.equal(at('page', 2), 'floating');
  assert.equal(at('page', 3), 'floating');
  // Widget: Kachel ist zu klein für einen schwebenden Knopf, die Aktion bleibt als Icon im Kopf.
  assert.equal(at('widget', 3), 'header');
  // Einbettung: nur Ansehen.
  assert.equal(at('embed', 0), 'none');
  assert.equal(at('page', 3, false), 'none');
});

test('Teile je Variante', () => {
  const page = veitToolShellParts('page');
  assert.ok(page.back && page.actions && page.primary && page.filterBar && page.panels);
  assert.ok(!page.openFull && !page.brand);
  const widget = veitToolShellParts('widget');
  assert.ok(widget.openFull && widget.tabs && widget.primary);
  assert.ok(!widget.filterBar && !widget.actions && !widget.panels && !widget.back);
  const embed = veitToolShellParts('embed');
  assert.ok(embed.brand && embed.filterBar && embed.panels);
  assert.ok(!embed.actions && !embed.primary && !embed.back && !embed.openFull);
});

test('Reiter und Ansicht: eine Zeile, wenn beide passen, sonst Ansicht darunter', () => {
  const w = { available: 600, gap: 12, tabs: 400, views: 180 };
  assert.equal(resolveVeitToolShellRow(w), 'single');
  assert.equal(resolveVeitToolShellRow({ ...w, views: 189 }), 'stacked');
  // genau passend
  assert.equal(resolveVeitToolShellRow({ ...w, views: 188 }), 'single');
  // nur eines von beiden: nichts zu stapeln
  assert.equal(resolveVeitToolShellRow({ ...w, views: 0 }), 'single');
  assert.equal(resolveVeitToolShellRow({ ...w, tabs: 0, views: 900 }), 'single');
  // vor der ersten Messung (alles 0)
  assert.equal(resolveVeitToolShellRow({ available: 0, gap: 0, tabs: 0, views: 0 }), 'single');
});

test('Inhalt an VeitWorkspace: scroll, locked, canvas', () => {
  assert.deepEqual(veitToolShellWorkspace('scroll'), { asSurface: false, surfaceMode: 'top', mainFill: false, padded: true });
  assert.deepEqual(veitToolShellWorkspace('locked'), { asSurface: false, surfaceMode: 'top', mainFill: true, padded: true });
  assert.deepEqual(veitToolShellWorkspace('canvas'), { asSurface: true, surfaceMode: 'fill', mainFill: false, padded: false });
});

test('Texte de/en mit gleichen Schlüsseln', () => {
  assert.deepEqual(Object.keys(veitToolShellTexts.de).sort(), Object.keys(veitToolShellTexts.en).sort());
  assert.equal(veitToolShellTextsFor(undefined).openFull, 'Vollansicht öffnen');
  assert.equal(veitToolShellTextsFor('de-AT').settings, 'Einstellungen');
  assert.equal(veitToolShellTextsFor('en-GB').openFull, 'Open full view');
  assert.equal(veitToolShellTextsFor('fr').back, 'Back');
});

test('theme.css: Widget-Höhen S < M < L als Tokens, sichere Zone unten nur einmal definiert', () => {
  const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
  const rem = (name: string) => Number(new RegExp(`${name}:\\s*([\\d.]+)rem`).exec(css)?.[1]);
  const s = rem('--veit-tool-widget-s');
  const m = rem('--veit-tool-widget-m');
  const l = rem('--veit-tool-widget-l');
  assert.ok(s > 0 && s < m && m < l, `${s} < ${m} < ${l}`);
  assert.ok(rem('--veit-tool-fab-clearance') > rem('--veit-tool-fab'));
  for (const name of ['--spacing-tool-widget-s', '--spacing-tool-widget-m', '--spacing-tool-widget-l', '--spacing-tool-fab', '--spacing-tool-fab-clearance']) {
    assert.match(css, new RegExp(`${name}:`), name);
  }
  assert.equal(css.match(/--spacing-safe-bottom:/g)?.length, 1);
});

test('Verschachtelt: kein eigener Kopf, Variante der äußeren Hülle, keine Primäraktion', () => {
  assert.deepEqual(resolveVeitToolShellNesting({ variant: 'page', outer: null }), { variant: 'page', header: true, primary: true });
  assert.deepEqual(resolveVeitToolShellNesting({ variant: 'embed', outer: null }), { variant: 'embed', header: true, primary: true });
  // Werkzeug im Widget der Startseite: Teile des Widgets (keine Filterleiste, keine Panels), Kopf hat das Widget.
  assert.deepEqual(resolveVeitToolShellNesting({ variant: 'page', outer: 'widget' }), { variant: 'widget', header: false, primary: false });
  assert.deepEqual(resolveVeitToolShellNesting({ variant: 'embed', outer: 'embed' }), { variant: 'embed', header: false, primary: false });
  // Werkzeug als Teil einer anderen Werkzeugseite (Belegungskalender auf der Raumseite).
  assert.deepEqual(resolveVeitToolShellNesting({ variant: 'embed', outer: 'page' }), { variant: 'page', header: false, primary: false });
});

test('Freiraum für den schwebenden Knopf: scroll und locked, nicht auf einer Fläche', () => {
  assert.equal(veitToolShellFabClearance({ content: 'scroll', floating: true }), true);
  assert.equal(veitToolShellFabClearance({ content: 'locked', floating: true }), true);
  assert.equal(veitToolShellFabClearance({ content: 'canvas', floating: true }), false);
  assert.equal(veitToolShellFabClearance({ content: 'locked', floating: false }), false);
});

test('Ansicht und Zeitraum teilen sich eine Zeile; zu schmal: Ansicht als Auswahlliste', () => {
  const w = { available: 343, gap: 12, tabs: 0, views: 230, period: 240 };
  assert.equal(resolveVeitToolShellRow(w), 'select');
  assert.equal(resolveVeitToolShellRow({ ...w, available: 1000 }), 'single');
  // Mit Reitern zählt der Zeitraum nicht für die Reiterzeile.
  assert.equal(resolveVeitToolShellRow({ ...w, tabs: 200, available: 1000 }), 'single');
});
