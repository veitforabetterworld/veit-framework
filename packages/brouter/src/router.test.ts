import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RouteError, segmentName, segmentsForBounds, type OfflineRouter } from './index.js';
import { createNodeRouter } from './node.js';

const FROM = [8.697, 50.01] as const;
const TO = [8.72, 50.0] as const;
let router: OfflineRouter;
before(async () => {
  router = await createNodeRouter(fileURLToPath(new URL('../test-data/segments', import.meta.url)));
});

test('Auto, Fahrrad und zu Fuß: dieselben Werte wie die Java-Fassung', () => {
  const expected = { car: [2302, 300, 4], bike: [2419, 1792, 3], foot: [2251, 2740, undefined] } as const;
  for (const mode of ['car', 'bike', 'foot'] as const) {
    const route = router.route([FROM, TO], mode);
    const [distance, duration, turns] = expected[mode];
    assert.equal(route.distanceMeters, distance);
    assert.equal(route.durationSeconds, duration);
    if (turns) assert.equal(route.turns.length, turns);
    assert.equal(route.times.length, route.coordinates.length);
  }
});

test('Hinweise und Straßenmerkmale', () => {
  const route = router.route([FROM, TO], 'car');
  assert.deepEqual(route.turns[0], { kind: 'left', index: 22, distanceMeters: 252 });
  assert.equal(route.turns.at(-1)?.kind, 'roundabout');
  assert.equal(route.turns.at(-1)?.exit, 1);
  assert.equal(route.ways[0]?.tags.maxspeed, '50');
});

test('Zwischenziel verlängert die Route', () => {
  const direct = router.route([FROM, TO], 'bike');
  const via = router.route([FROM, [8.71, 50.012], TO], 'bike');
  assert.ok(via.distanceMeters > direct.distanceMeters);
});

test('fehlende Region nennt die Datei', () => {
  assert.throws(
    () => router.route([FROM, [30, 10]], 'car'),
    (e: unknown) => e instanceof RouteError && e.code === 'region_missing' && /^E\d+_N\d+\.rd5$/.test(e.segment ?? ''),
  );
});

test('Punkt abseits jeder Straße', () => {
  assert.throws(() => router.route([FROM, [8.72, 49.2]], 'car'), (e: unknown) => e instanceof RouteError && e.code === 'point_off_road');
});

test('Kachelnamen', () => {
  assert.equal(segmentName(7, 47), 'E5_N45.rd5');
  assert.equal(segmentName(-48, 37), 'W50_N35.rd5');
  assert.equal(segmentName(0, -0.1), 'E0_S5.rd5');
  assert.deepEqual(segmentsForBounds({ west: 5.8, south: 47.2, east: 15.1, north: 55.1 }).length, 9);
});
