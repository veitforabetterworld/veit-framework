import assert from 'node:assert/strict';
import { it } from 'node:test';
import { rankMapHits, type VeitMapHit } from './hits.js';

const hit = (name: string, geometry: GeoJSON.Geometry): VeitMapHit => ({ id: 'e', properties: { name }, geometry });
const area = hit('Fläche', { type: 'Polygon', coordinates: [] });
const line = hit('Linie', { type: 'LineString', coordinates: [] });
const near = hit('nah', { type: 'Point', coordinates: [10, 50] });
const far = hit('fern', { type: 'Point', coordinates: [10.001, 50] });
const names = (hits: VeitMapHit[]) => hits.map((h) => h.properties.name);

it('nimmt den nächsten Punkt vor Linie und Fläche', () => {
  assert.deepEqual(names(rankMapHits([area, line, far, near], [area], [10, 50])), ['nah', 'fern', 'Linie', 'Fläche']);
});
it('zählt Flächen nur, wenn der Finger darauf ist', () => assert.deepEqual(names(rankMapHits([area, line], [], [10, 50])), ['Linie']));
