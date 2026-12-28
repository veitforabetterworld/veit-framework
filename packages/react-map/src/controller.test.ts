import assert from 'node:assert/strict';
import { it } from 'node:test';
import { VeitMapController } from './controller.ts';

it('holt die letzte Bewegung nach, sobald die Karte steht', () => {
  const map = new VeitMapController();
  const calls: unknown[] = [];
  map.move({ zoom: 3 });
  map.frame([[10, 50], [9, 51], [Number.NaN, 0]]);
  map.attach({ move: (to) => calls.push(to), frame: (bounds) => calls.push(bounds) });
  assert.deepEqual(calls, [[9, 50, 10, 51]]);
  map.frame([]);
  map.frame([1, 2, 3, 4]);
  assert.deepEqual(calls.slice(1), [[1, 2, 3, 4]]);
});

it('meldet Bewegung und Ruhe getrennt', () => {
  const map = new VeitMapController();
  const calls: string[] = [];
  map.onMoving(() => calls.push('moving'));
  const stop = map.onRest(() => calls.push('rest'));
  const view = { center: [0, 0] as [number, number], zoom: 4, bearing: 0, pitch: 0, bounds: [0, 0, 1, 1] as [number, number, number, number] };
  map.report(view, false);
  assert.equal(map.restingView(), null);
  map.report(view, true);
  stop();
  map.report(view, true);
  assert.deepEqual(calls, ['moving', 'moving', 'rest', 'moving']);
});
