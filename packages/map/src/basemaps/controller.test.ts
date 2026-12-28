import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { createBasemapController } from './controller.js';
import type { BasemapDefinition } from './types.js';

type Set = { style: string | StyleSpecification; transform?: (p: StyleSpecification | undefined, n: StyleSpecification) => StyleSpecification };

/** Only what the controller needs of a map; styles by URL arrive or fail when the test says so. */
function fakeMap() {
  const handlers = new Map<string, Array<(event: object) => void>>();
  let style: StyleSpecification | undefined;
  const sets: Set[] = [];
  const fire = (type: string, event: object = {}) => [...(handlers.get(type) ?? [])].forEach((fn) => fn(event));
  const map = {
    on: (type: string, fn: () => void) => void handlers.set(type, [...(handlers.get(type) ?? []), fn]),
    off: (type: string, fn: () => void) => void handlers.set(type, (handlers.get(type) ?? []).filter((f) => f !== fn)),
    isStyleLoaded: () => false,
    getStyle: () => style,
    setStyle: (next: string | StyleSpecification, options: { transformStyle?: Set['transform'] }) => {
      sets.push({ style: next, transform: options.transformStyle });
      style = undefined;
      if (typeof next !== 'string') load(next);
    },
  };
  const load = (next: StyleSpecification) => {
    style = next;
    fire('style.load');
  };
  return { map: map as unknown as MapLibreMap, fire, load, sets, add: (id: string) => style?.layers.push({ id, type: 'background' }) };
}

const basemaps: BasemapDefinition[] = [
  { id: 'a', label: 'A', attribution: '', style: () => 'https://x/a' },
  { id: 'b', label: 'B', attribution: '', style: () => 'https://x/b' },
];
const layers = (style: string | StyleSpecification) => (typeof style === 'string' ? style : style.layers.map((l) => l.id));

it('shows a plain area when the first style does not come', () => {
  const { map, fire, sets } = fakeMap();
  let ready = 0;
  createBasemapController(map, { basemaps, basemap: 'a', theme: 'light', onStyleReady: () => ready++ });
  fire('error', { error: new Error('offline') });
  assert.equal(ready, 1);
  assert.deepEqual(layers(sets[0]!.style), ['bm-blank-background']);
});

it('keeps the host layers when a switch fails, and drops the plain area once a style loads', () => {
  const { map, fire, load, sets, add } = fakeMap();
  const controller = createBasemapController(map, { basemaps, basemap: 'a', theme: 'light' });
  load({ version: 8, sources: {}, layers: [{ id: 'base-a', type: 'background' }] });
  add('host');
  controller.setBasemap('b');
  fire('error', { error: new Error('offline') });
  assert.deepEqual(layers(sets[1]!.style), ['bm-blank-background', 'host']);
  controller.setBasemap('a');
  const next = sets[2]!.transform!(undefined, { version: 8, sources: {}, layers: [{ id: 'base-a', type: 'background' }] });
  assert.deepEqual(layers(next), ['base-a', 'host']);
});

it('ignores missing tiles', () => {
  const { map, fire, sets } = fakeMap();
  createBasemapController(map, { basemaps, basemap: 'a', theme: 'light' });
  fire('error', { sourceId: 'planet', error: new Error('404') });
  assert.equal(sets.length, 0);
});
