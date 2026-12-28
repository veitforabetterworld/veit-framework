import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { RouteError, segmentName, segmentsForBounds, segmentsOf, type RouteMode, type RoutePoint } from './index.js';
import { createNodeRouter } from './node.js';

const FROM = [8.697, 50.01] as const;
const TO = [8.72, 50.0] as const;
const router = createNodeRouter();
after(() => router.close());
const folder = fileURLToPath(new URL('../test-data/segments/', import.meta.url));
const segments = Object.fromEntries(['E5_N45.rd5', 'E5_N50.rd5'].map((name) => [name, folder + name]));
const route = (points: RoutePoint[], mode: RouteMode) => router.route({ points, mode, segments });

test('Auto, Fahrrad und zu Fuß: dieselben Werte wie die Java-Fassung', async () => {
  const expected = { car: [2302, 300, 4], bike: [2419, 1792, 3], foot: [2251, 2740, undefined] } as const;
  for (const mode of ['car', 'bike', 'foot'] as const) {
    const result = await route([FROM, TO], mode);
    const [distance, duration, turns] = expected[mode];
    assert.equal(result.distanceMeters, distance);
    assert.equal(result.durationSeconds, duration);
    if (turns) assert.equal(result.turns.length, turns);
    assert.equal(result.times.length, result.coordinates.length);
  }
});

test('Hinweise und Straßenmerkmale', async () => {
  const result = await route([FROM, TO], 'car');
  assert.deepEqual(result.turns[0], { kind: 'left', index: 22, distanceMeters: 252 });
  assert.equal(result.turns.at(-1)?.kind, 'roundabout');
  assert.equal(result.turns.at(-1)?.exit, 1);
  assert.equal(result.ways[0]?.tags.maxspeed, '50');
});

test('Zwischenziel verlängert die Route', async () => {
  const direct = await route([FROM, TO], 'bike');
  const via = await route([FROM, [8.71, 50.012], TO], 'bike');
  assert.ok(via.distanceMeters > direct.distanceMeters);
});

test('fehlende Region nennt die Datei', async () => {
  await assert.rejects(
    () => route([FROM, [30, 10]], 'car'),
    (e: unknown) => e instanceof RouteError && e.code === 'region_missing' && /^E\d+_N\d+\.rd5$/.test(e.segment ?? ''),
  );
});

test('Punkt abseits jeder Straße', async () => {
  await assert.rejects(() => route([FROM, [8.72, 49.2]], 'car'), (e: unknown) => e instanceof RouteError && e.code === 'point_off_road');
});

test('Kachelnamen', () => {
  assert.equal(segmentName(7, 47), 'E5_N45.rd5');
  assert.equal(segmentName(-48, 37), 'W50_N35.rd5');
  assert.equal(segmentName(0, -0.1), 'E0_S5.rd5');
  assert.deepEqual(segmentsOf(['E5_N45-20261226.rd5']), { 'E5_N45.rd5': 'E5_N45-20261226.rd5' });
  assert.deepEqual(segmentsForBounds({ west: 5.8, south: 47.2, east: 15.1, north: 55.1 }).length, 9);
});
