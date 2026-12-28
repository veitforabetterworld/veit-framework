import type { FilterSpecification, GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { isVeitMapShapes, mapContentLayers, mapContentSource, VEIT_MAP_ANCHORS, type VeitMapContent, type VeitMapPlace } from '../content.js';

type Loose = LayerSpecification & { source?: string; 'source-layer'?: string; filter?: FilterSpecification };
type Target = Pick<MapLibreMap, 'addLayer' | 'addSource' | 'getSource' | 'moveLayer' | 'removeLayer' | 'removeSource' | 'setFilter' | 'setLayoutProperty' | 'setPaintProperty'>;

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
/** Was sich nicht an der Ebene ändern lässt, nur mit einer neuen. */
const rebuilt = (a: Loose, b: Loose) => a.type !== b.type || a.source !== b.source || a['source-layer'] !== b['source-layer'] || a.minzoom !== b.minzoom || a.maxzoom !== b.maxzoom;

function patch(map: Target, before: Loose, after: Loose): void {
  if (!same(before.filter, after.filter)) map.setFilter(after.id, after.filter ?? null);
  for (const group of ['paint', 'layout'] as const) {
    const [old, next] = [(before[group] ?? {}) as Record<string, unknown>, (after[group] ?? {}) as Record<string, unknown>];
    for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
      if (same(old[key], next[key])) continue;
      if (group === 'paint') map.setPaintProperty(after.id, key as never, next[key] as never);
      else map.setLayoutProperty(after.id, key as never, next[key] as never);
    }
  }
}

const PLACES: ReadonlyArray<[VeitMapPlace, string | undefined]> = [
  ['underLabels', VEIT_MAP_ANCHORS.underLabels],
  ['underContent', VEIT_MAP_ANCHORS.underContent],
  ['top', undefined],
];

/** Bringt die Karte von `before` auf `after`, ohne sie neu aufzubauen: nur Daten, Farben und Ebenen, die sich ändern. */
export function updateMapContent(map: Target, before: readonly VeitMapContent[], after: readonly VeitMapContent[]): void {
  if (before === after) return;
  const old = new Map(before.map((item) => [item.id, item]));
  const next = new Map(after.map((item) => [item.id, item]));
  /** Quelle bleibt; sonst fällt sie samt Ebenen weg und kommt gegebenenfalls neu. */
  const kept = new Set(
    after.filter((item) => {
      const was = old.get(item.id);
      if (!was) return false;
      if (isVeitMapShapes(was) && isVeitMapShapes(item)) return same(was.cluster, item.cluster);
      return !isVeitMapShapes(was) && !isVeitMapShapes(item) && same(was.source, item.source);
    }).map((item) => item.id),
  );
  const oldLayers = PLACES.map(([place]) => mapContentLayers(before, place) as Loose[]);
  const newLayers = PLACES.map(([place]) => mapContentLayers(after, place) as Loose[]);
  const wanted = new Map(newLayers.flatMap((layers, place) => layers.map((layer) => [layer.id, { layer, place }] as const)));
  const shown = oldLayers.map((layers, place) =>
    layers.flatMap((layer) => {
      const target = wanted.get(layer.id);
      if (target && target.place === place && kept.has(layer.source!) && !rebuilt(layer, target.layer)) return [layer];
      map.removeLayer(layer.id);
      return [];
    }),
  );
  for (const item of before) if (!kept.has(item.id)) map.removeSource(item.id);
  for (const item of next.values()) {
    if (!kept.has(item.id)) map.addSource(item.id, mapContentSource(item));
    else {
      const was = old.get(item.id)!;
      if (isVeitMapShapes(item) && isVeitMapShapes(was) && item.data !== was.data) void (map.getSource(item.id) as GeoJSONSource).setData(item.data);
    }
  }
  PLACES.forEach(([, anchor], place) => {
    const target = newLayers[place]!;
    const staying = shown[place]!;
    const ids = new Map(staying.map((layer) => [layer.id, layer]));
    const reordered = !same(staying.map((layer) => layer.id), target.filter((layer) => ids.has(layer.id)).map((layer) => layer.id));
    let above = anchor;
    for (const layer of [...target].reverse()) {
      const was = ids.get(layer.id);
      if (!was) map.addLayer(layer, above);
      else {
        patch(map, was, layer);
        if (reordered) map.moveLayer(layer.id, above);
      }
      above = layer.id;
    }
  });
}
