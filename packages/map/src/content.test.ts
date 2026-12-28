import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { StyleSpecification } from 'maplibre-gl';
import { anchoredMapStyle, mapContentAttribution, mapStyleWithContent, type VeitMapContent } from './content.js';

const base: StyleSpecification = {
  version: 8,
  sources: { b: { type: 'vector', url: 'https://x.test' } },
  layers: [
    { id: 'land', type: 'background' },
    { id: 'names', type: 'symbol', source: 'b', 'source-layer': 'place' },
  ],
};
const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const content: VeitMapContent[] = [
  { id: 'route', data, place: 'underLabels', layers: [{ id: 'route', type: 'line' }] },
  { id: 'marks', data, layers: [{ id: 'fill', type: 'fill' }, { id: 'dot', type: 'circle' }] },
  { id: 'parcels', source: { type: 'raster', tiles: [], attribution: '© Land' }, place: 'underContent', layers: [{ id: 'parcels', type: 'raster' }] },
];

it('zeichnet Inhalte an ihrem Platz und in ihrer Reihenfolge', () => {
  const style = mapStyleWithContent(anchoredMapStyle(base), content);
  assert.deepEqual(style.layers.map((l) => l.id), ['land', 'route', 'veit-labels', 'names', 'parcels', 'veit-content', 'fill', 'dot']);
  assert.equal((style.layers.at(-1) as { source: string }).source, 'marks');
  assert.deepEqual(Object.keys(style.sources), ['b', 'route', 'marks', 'parcels']);
});

it('kommt ohne Beschriftung aus', () => {
  const style = anchoredMapStyle({ ...base, layers: base.layers.slice(0, 1) });
  assert.deepEqual(style.layers.map((l) => l.id), ['land', 'veit-labels', 'veit-content']);
});

it('nennt die Quellen der Kacheln', () => assert.deepEqual(mapContentAttribution(content), ['© Land']));
