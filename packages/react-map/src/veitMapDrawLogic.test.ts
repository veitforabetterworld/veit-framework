import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  VEIT_DRAW_DEFAULT_CIRCLE_RADIUS_M,
  veitCircleFromPoints,
  veitDrawAddVertex,
  veitDrawCanFinish,
  veitDrawFinish,
  veitDrawGeometryRing,
  veitDrawKeyAction,
  veitDrawPreview,
  veitDrawSnap,
  veitMoveVertex,
  veitRectangleFromCorners,
  type VeitDrawVertex,
} from './veitMapDrawLogic.ts';

const v = (lng: number, lat: number, snapId: string | null = null): VeitDrawVertex => ({ position: [lng, lat], snapId });
const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} ≉ ${b}`);

test('Punkt: jeder Klick ist fertig, Stützpunkte bleiben leer', () => {
  const step = veitDrawAddVertex('point', [], v(8, 50, 'p1'));
  assert.deepEqual(step, { vertices: [], complete: { type: 'point', position: [8, 50], snapId: 'p1' } });
});

test('Linie/Polygon: anhängen, gleiche Stelle zählt einmal, Mindestzahl zum Abschließen', () => {
  let vs = veitDrawAddVertex('line', [], v(8, 50)).vertices;
  vs = veitDrawAddVertex('line', vs, v(8, 50)).vertices;
  assert.equal(vs.length, 1);
  assert.equal(veitDrawCanFinish('line', vs), false);
  vs = veitDrawAddVertex('line', vs, v(8.1, 50, 'x')).vertices;
  assert.deepEqual(veitDrawFinish('line', vs), { type: 'line', coordinates: [[8, 50], [8.1, 50]], snapIds: [null, 'x'] });
  assert.equal(veitDrawFinish('polygon', vs), null);
  assert.equal(veitDrawFinish('polygon', [...vs, v(8.1, 50.1)])?.type, 'polygon');
});

test('Kreis: Mitte, dann Rand; nach einem Klick Standardradius', () => {
  const first = veitDrawAddVertex('circle', [], v(8, 50));
  assert.equal(first.complete, null);
  const done = veitDrawAddVertex('circle', first.vertices, v(8, 50.001));
  assert.equal(done.complete?.type, 'circle');
  if (done.complete?.type === 'circle') near(done.complete.radiusM, 111.2, 0.5);
  assert.deepEqual(veitDrawFinish('circle', first.vertices), { type: 'circle', center: [8, 50], radiusM: VEIT_DRAW_DEFAULT_CIRCLE_RADIUS_M });
});

test('Rechteck aus zwei Ecken: Mitte, Breite Ost–West und Höhe Nord–Süd in Metern', () => {
  const r = veitRectangleFromCorners([0, 0], [0.001, 0.0005]);
  assert.deepEqual(r.center, [0.0005, 0.00025]);
  near(r.widthM, 111.2, 0.5);
  near(r.heightM, 55.6, 0.5);
  assert.equal(r.rotationDeg, 0);
  const step = veitDrawAddVertex('rectangle', [v(0, 0)], v(0.001, 0.0005));
  assert.equal(step.complete?.type, 'rectangle');
});

test('Vorschau: Linie mit Gummiband, Polygon mit Fläche und Schluss, Kreis aus Cursor', () => {
  const line = veitDrawPreview('line', [v(0, 0), v(1, 0)], [1, 1]);
  assert.deepEqual(line.path, [[0, 0], [1, 0]]);
  assert.deepEqual(line.rubber, [[1, 0], [1, 1]]);
  assert.equal(line.area, null);
  const poly = veitDrawPreview('polygon', [v(0, 0), v(1, 0)], [1, 1]);
  assert.deepEqual(poly.area, [[0, 0], [1, 0], [1, 1]]);
  assert.deepEqual(poly.closing, [[1, 1], [0, 0]]);
  const circle = veitDrawPreview('circle', [v(8, 50)], [8, 50.001]);
  assert.equal(circle.shape?.type, 'circle');
  assert.equal(veitDrawPreview('circle', [v(8, 50)], null).shape, null);
  assert.deepEqual(veitDrawPreview(null, [v(0, 0)], [1, 1]).vertices, []);
});

test('Fangen: im Radius an den Punkt mit ID, sonst Cursor', () => {
  const pts = [{ id: 7, position: [8, 50] as [number, number] }];
  assert.deepEqual(veitDrawSnap([8.0001, 50], pts), { position: [8, 50], snapId: 7 });
  assert.deepEqual(veitDrawSnap([8.01, 50], pts), { position: [8.01, 50], snapId: null });
  assert.deepEqual(veitDrawSnap({ lat: 50, lng: 8 }, undefined), { position: [8, 50], snapId: null });
});

test('Ring: Kreis und Rechteck geschlossen, Linie ohne Ring', () => {
  const ring = veitDrawGeometryRing(veitCircleFromPoints([8, 50], [8, 50.01]), 50_000);
  assert.ok(ring && ring.length >= 49);
  assert.deepEqual(ring?.[0], ring?.[ring.length - 1]);
  const rect = veitDrawGeometryRing({ type: 'rectangle', center: [8, 50], widthM: 100, heightM: 50, rotationDeg: 0 }, 50_000);
  assert.deepEqual(rect?.[0], rect?.[rect.length - 1]);
  assert.equal(veitDrawGeometryRing({ type: 'line', coordinates: [[0, 0], [1, 1]], snapIds: [null, null] }, 1000), null);
});

test('Stützpunkt verschieben: Fang-ID läuft mit, falscher Index null', () => {
  const moved = veitMoveVertex([[0, 0], [1, 1]], 1, v(2, 2, 'p'), ['a', null]);
  assert.deepEqual(moved, { coordinates: [[0, 0], [2, 2]], snapIds: ['a', 'p'] });
  assert.equal(veitMoveVertex([[0, 0]], 3, v(1, 1)), null);
});

test('Tasten', () => {
  assert.equal(veitDrawKeyAction('Escape'), 'cancel');
  assert.equal(veitDrawKeyAction('Enter'), 'finish');
  assert.equal(veitDrawKeyAction('Backspace'), 'undo');
  assert.equal(veitDrawKeyAction('a'), null);
});
