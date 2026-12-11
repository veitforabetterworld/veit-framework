import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  VEIT_MAP_FRAME_MARGIN_PX,
  VEIT_MAP_FRAME_MAX_STEPS,
  VEIT_MAP_FRAME_ZOOM_STEP,
  veitMapFrameBounds,
  veitMapFrameFits,
  veitMapFramePadding,
  veitMapFrameSamples,
  veitMapFrameZoom,
} from './veitMapFrame.ts';

test('Rahmen: Dock-Rand plus fester Randabstand ringsum', () => {
  assert.deepEqual(veitMapFramePadding({ top: 0, right: 360, bottom: 0, left: 0 }), {
    top: VEIT_MAP_FRAME_MARGIN_PX,
    right: 360 + VEIT_MAP_FRAME_MARGIN_PX,
    bottom: VEIT_MAP_FRAME_MARGIN_PX,
    left: VEIT_MAP_FRAME_MARGIN_PX,
  });
});

test('Rahmen um Punkte, ungültige Punkte zählen nicht', () => {
  assert.deepEqual(
    veitMapFrameBounds([
      [8.5, 50.1],
      [9.2, 49.8],
      [Number.NaN, 0],
    ]),
    [
      [8.5, 49.8],
      [9.2, 50.1],
    ],
  );
  assert.equal(veitMapFrameBounds([]), null);
});

test('Prüfpunkte: Ecken und Kantenmitten', () => {
  const samples = veitMapFrameSamples([
    [0, 0],
    [2, 4],
  ]);
  assert.equal(samples.length, 8);
  assert.deepEqual(samples[4], [1, 0]);
  assert.deepEqual(samples[7], [2, 2]);
});

test('Passt: alle Punkte im freien Teil (mit Rundungsreserve)', () => {
  const size = { width: 800, height: 600 };
  const padding = { top: 48, right: 408, bottom: 48, left: 48 };
  assert.equal(veitMapFrameFits([{ x: 48, y: 48 }, { x: 392, y: 552 }], size, padding), true);
  assert.equal(veitMapFrameFits([{ x: 393, y: 300 }], size, padding), false);
  assert.equal(veitMapFrameFits([{ x: 47.6, y: 300 }], size, padding), true);
  assert.equal(veitMapFrameFits([{ x: Number.NaN, y: 300 }], size, padding), false);
});

test('Zoom bei Neigung: in festen Schritten heraus, bis es passt, höchstens 40 Schritte', () => {
  assert.equal(veitMapFrameZoom(12, () => true), 12);
  const z = veitMapFrameZoom(12, (zoom) => zoom <= 11.65);
  assert.ok(z <= 11.65 && z > 11.65 - VEIT_MAP_FRAME_ZOOM_STEP);
  assert.ok(Math.abs(veitMapFrameZoom(12, () => false) - (12 - VEIT_MAP_FRAME_MAX_STEPS * VEIT_MAP_FRAME_ZOOM_STEP)) < 1e-9);
});
