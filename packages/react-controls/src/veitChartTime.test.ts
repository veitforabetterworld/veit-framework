import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  resolveVeitChartLayout,
  VEIT_CHART_ASPECT,
  VEIT_CHART_MIN_HEIGHT_PX,
  veitChartAspectFor,
  veitChartHeight,
  veitChartIsPortrait,
  veitChartTexts,
  veitChartTextsFor,
  veitChartTicks,
} from './veitChart.ts';
import {
  clampVeitScrubberIndex,
  VEIT_TIME_SCRUBBER_END_HOLD_MS,
  VEIT_TIME_SCRUBBER_FRAME_MS,
  veitScrubberHoldMs,
  veitScrubberIndexAt,
  veitScrubberKey,
  veitScrubberLiveIndex,
  veitScrubberNextIndex,
  veitScrubberPercent,
  veitTimeScrubberTexts,
  veitTimeScrubberTextsFor,
} from './veitTimeScrubberLogic.ts';

test('Diagramm: kompakt innen beschriftet, jede zweite Marke, ohne zweite Achse, Ablesezeile, Chips', () => {
  assert.deepEqual(resolveVeitChartLayout('compact'), {
    yLabels: 'inside',
    xTickStep: 2,
    secondaryAxis: false,
    tooltip: 'readout',
    legend: 'chips',
  });
  for (const stage of ['medium', 'wide'] as const) {
    const layout = resolveVeitChartLayout(stage);
    assert.equal(layout.xTickStep, 1);
    assert.equal(layout.secondaryAxis, true);
    assert.equal(layout.legend, 'row');
  }
});

test('Diagramm: Seitenverhältnis je Stufe mit Standard, ungültige Angaben fallen zurück', () => {
  assert.equal(veitChartAspectFor('compact'), 4 / 3);
  assert.equal(veitChartAspectFor('medium'), 2);
  assert.equal(veitChartAspectFor('wide'), VEIT_CHART_ASPECT.wide);
  assert.equal(veitChartAspectFor('wide', { wide: 3 }), 3);
  assert.equal(veitChartAspectFor('medium', { wide: 3 }), 2);
  assert.equal(veitChartAspectFor('compact', { compact: 0 }), 4 / 3);
  assert.equal(veitChartAspectFor('compact', { compact: Number.NaN }), 4 / 3);
});

test('Diagramm: Höhe aus Breite, mit Untergrenze; ohne Breite 0', () => {
  assert.equal(veitChartHeight(343, 4 / 3), 257);
  assert.equal(veitChartHeight(1000, 16 / 7), 438);
  assert.equal(veitChartHeight(80, 16 / 7), VEIT_CHART_MIN_HEIGHT_PX);
  assert.equal(veitChartHeight(0, 2), 0);
  assert.equal(veitChartHeight(300, 0), 0);
});

test('Diagramm: Marken ausdünnen behält Anfang und Ende ohne Überlappen', () => {
  const days = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
  assert.deepEqual(veitChartTicks(days, 1), days);
  assert.deepEqual(veitChartTicks(days, 2), ['Mo', 'Mi', 'Fr', 'So']);
  // 6 Marken: Index 4 liegt direkt vor dem Ende (5) und fällt weg.
  assert.deepEqual(veitChartTicks([0, 1, 2, 3, 4, 5], 2), [0, 2, 5]);
  assert.deepEqual(veitChartTicks(['a', 'b'], 2), ['a', 'b']);
  assert.deepEqual(veitChartTicks([], 2), []);
  // Gleiche Werte stören nicht (Index statt Wertvergleich).
  assert.deepEqual(veitChartTicks([1, 1, 1, 1, 1], 2), [1, 1, 1]);
});

test('Diagramm: Hochformat erkennt das Vollbild auf dem Handy', () => {
  assert.equal(veitChartIsPortrait(375, 600), true);
  assert.equal(veitChartIsPortrait(800, 340), false);
  assert.equal(veitChartIsPortrait(0, 100), false);
});

test('Diagramm: Texte de/en, unbekannte Sprache englisch', () => {
  assert.equal(veitChartTextsFor('de-DE'), veitChartTexts.de);
  assert.equal(veitChartTextsFor('fr'), veitChartTexts.en);
  assert.equal(veitChartTextsFor(undefined), veitChartTexts.de);
  assert.deepEqual(Object.keys(veitChartTexts.de).sort(), Object.keys(veitChartTexts.en).sort());
});

test('Zeitregler: Abspielen läuft durch und beginnt nach längerem Halt von vorn', () => {
  assert.equal(veitScrubberNextIndex(0, 5), 1);
  assert.equal(veitScrubberNextIndex(3, 5), 4);
  assert.equal(veitScrubberNextIndex(4, 5), 0);
  assert.equal(veitScrubberNextIndex(9, 5), 0);
  assert.equal(veitScrubberNextIndex(0, 0), 0);
  assert.equal(veitScrubberHoldMs(2, 5), VEIT_TIME_SCRUBBER_FRAME_MS);
  assert.equal(veitScrubberHoldMs(4, 5), VEIT_TIME_SCRUBBER_END_HOLD_MS);
});

test('Zeitregler: Tastatur', () => {
  assert.deepEqual(veitScrubberKey('ArrowLeft', 3, 10), { type: 'index', index: 2 });
  assert.deepEqual(veitScrubberKey('ArrowRight', 9, 10), { type: 'index', index: 9 });
  assert.deepEqual(veitScrubberKey('ArrowLeft', 0, 10), { type: 'index', index: 0 });
  assert.deepEqual(veitScrubberKey('PageUp', 7, 10), { type: 'index', index: 9 });
  assert.deepEqual(veitScrubberKey('PageDown', 7, 10), { type: 'index', index: 2 });
  assert.deepEqual(veitScrubberKey('Home', 7, 10), { type: 'index', index: 0 });
  assert.deepEqual(veitScrubberKey('End', 2, 10), { type: 'index', index: 9 });
  assert.deepEqual(veitScrubberKey(' ', 2, 10), { type: 'toggle' });
  assert.equal(veitScrubberKey('a', 2, 10), null);
  assert.equal(veitScrubberKey('ArrowLeft', 0, 0), null);
});

test('Zeitregler: Zeigerposition, Knopfposition, Grenzen', () => {
  assert.equal(veitScrubberIndexAt(0, 250, 25), 0);
  assert.equal(veitScrubberIndexAt(249, 250, 25), 24);
  assert.equal(veitScrubberIndexAt(300, 250, 25), 24);
  assert.equal(veitScrubberIndexAt(-20, 250, 25), 0);
  assert.equal(veitScrubberIndexAt(125, 250, 25), 12);
  assert.equal(veitScrubberIndexAt(10, 0, 25), 0);
  assert.equal(veitScrubberPercent(0, 4), 12.5);
  assert.equal(veitScrubberPercent(3, 4), 87.5);
  assert.equal(veitScrubberPercent(9, 4), 87.5);
  assert.equal(clampVeitScrubberIndex(2.6, 4), 3);
});

test('Zeitregler: jetzt ist das letzte beobachtete Bild', () => {
  const t = 0;
  assert.equal(
    veitScrubberLiveIndex([
      { time: t, kind: 'observed' },
      { time: t, kind: 'observed' },
      { time: t, kind: 'forecast' },
    ]),
    1,
  );
  assert.equal(veitScrubberLiveIndex([{ time: t, kind: 'forecast' }]), 0);
  assert.equal(veitScrubberLiveIndex([]), -1);
});

test('Zeitregler: Texte de/en', () => {
  assert.equal(veitTimeScrubberTextsFor('de-AT').forecast, 'Vorhersage');
  assert.equal(veitTimeScrubberTextsFor('en-US').forecast, 'Forecast');
  assert.deepEqual(Object.keys(veitTimeScrubberTexts.de).sort(), Object.keys(veitTimeScrubberTexts.en).sort());
});
