import assert from 'node:assert/strict';
import { it } from 'node:test';
import type { VeitMapContent, VeitMapLayer } from '../content.js';
import { updateMapContent } from './content.js';

const data: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const item = (id: string, layers: VeitMapLayer[] = [{ id: `${id}-l`, type: 'fill' }], extra: Partial<VeitMapContent> = {}): VeitMapContent => ({ id, data, layers, ...extra }) as VeitMapContent;

/** Karte, die nur Reihenfolge und Aufrufe führt; wirft wie MapLibre bei fehlenden Ebenen und Quellen. */
function fake() {
  const order = ['base', 'veit-labels', 'names', 'veit-content'];
  const sources = new Set<string>();
  const calls: string[] = [];
  const at = (id?: string) => {
    if (id === undefined) return order.length;
    assert.ok(order.includes(id), `Ebene ${id} fehlt`);
    return order.indexOf(id);
  };
  const map = {
    addLayer: (layer: { id: string; source: string }, before?: string) => {
      assert.ok(sources.has(layer.source) && !order.includes(layer.id));
      order.splice(at(before), 0, layer.id);
    },
    removeLayer: (id: string) => order.splice(at(id), 1),
    moveLayer: (id: string, before?: string) => {
      order.splice(at(id), 1);
      order.splice(at(before), 0, id);
      calls.push(`move ${id}`);
    },
    addSource: (id: string) => assert.ok(!sources.has(id) && sources.add(id)),
    removeSource: (id: string) => assert.ok(sources.delete(id)),
    getSource: (id: string) => ({ setData: () => calls.push(`data ${id}`) }),
    setPaintProperty: (id: string, key: string, value: unknown) => calls.push(`${id} ${key}=${value}`),
    setLayoutProperty: (id: string, key: string, value: unknown) => calls.push(`${id} ${key}=${value}`),
    setFilter: (id: string) => calls.push(`filter ${id}`),
  };
  let shown: VeitMapContent[] = [];
  return {
    order,
    calls,
    show: (next: VeitMapContent[]) => {
      updateMapContent(map as never, shown, next);
      shown = next;
    },
  };
}

it('fügt Neues an seiner Stelle ein, auch in der Mitte', () => {
  const map = fake();
  map.show([item('a'), item('c')]);
  map.show([item('a'), item('b'), item('c'), item('p', undefined, { place: 'underContent' }), item('w', undefined, { place: 'underLabels' })]);
  assert.deepEqual(map.order, ['base', 'w-l', 'veit-labels', 'names', 'p-l', 'veit-content', 'a-l', 'b-l', 'c-l']);
  assert.deepEqual(map.calls, []);
});

it('sortiert um und entfernt', () => {
  const map = fake();
  map.show([item('a'), item('b'), item('c')]);
  map.show([item('c'), item('a')]);
  assert.deepEqual(map.order.slice(4), ['c-l', 'a-l']);
});

it('ändert nur Farbe und Daten, wenn sich nur die ändern', () => {
  const map = fake();
  const paint = (color: string): VeitMapLayer[] => [{ id: 'l', type: 'fill', paint: { 'fill-color': color, 'fill-opacity': 1 } }];
  map.show([item('a', paint('red'))]);
  map.show([item('a', paint('blue'))]);
  map.show([item('a', paint('blue'), { data: { ...data } })]);
  assert.deepEqual(map.calls, ['l fill-color=blue', 'data a']);
});

it('baut neu, wenn Platz, Art oder Quelle wechseln', () => {
  const map = fake();
  map.show([item('a')]);
  map.show([item('a', undefined, { place: 'underContent' })]);
  assert.deepEqual(map.order, ['base', 'veit-labels', 'names', 'a-l', 'veit-content']);
  map.show([item('a', [{ id: 'a-l', type: 'line' }], { place: 'underContent' })]);
  map.show([{ id: 'a', source: { type: 'raster', tiles: [] }, layers: [{ id: 'a-l', type: 'raster' }] }]);
  assert.deepEqual(map.order, ['base', 'veit-labels', 'names', 'veit-content', 'a-l']);
});
