import type { VeitMapContent, VeitMapLngLat } from '@veit/map';
import { densifyLineGeodesic } from '@veit/map/geo';
import { veitDrawGeometryRing, veitDrawPreview, type VeitDrawMode, type VeitDrawVertex } from './drawLogic.js';

/** Vorschau einer laufenden Zeichnung als Inhalt der Karte. */
export function drawContent(mode: VeitDrawMode | null, vertices: readonly VeitDrawVertex[], cursor: VeitMapLngLat | null, color: string, maxEdgeMeters: number): VeitMapContent {
  const shapes = veitDrawPreview(mode, vertices, cursor);
  const features: GeoJSON.Feature[] = [];
  const add = (kind: string, geometry: GeoJSON.Geometry) => features.push({ type: 'Feature', properties: { kind }, geometry });
  const line = (kind: string, points: VeitMapLngLat[] | null) => points && add(kind, { type: 'LineString', coordinates: densifyLineGeodesic(points, maxEdgeMeters) });
  const ring = shapes.shape ? veitDrawGeometryRing(shapes.shape, maxEdgeMeters) : shapes.area ? veitDrawGeometryRing({ type: 'polygon', coordinates: shapes.area, snapIds: [] }, maxEdgeMeters) : null;
  if (ring?.length) {
    const closed = [...ring, ring[0]!];
    add('area', { type: 'Polygon', coordinates: [closed] });
    if (shapes.shape) add('path', { type: 'LineString', coordinates: closed });
  }
  line('path', shapes.path);
  line('rubber', shapes.rubber);
  line('rubber', shapes.closing);
  for (const point of shapes.vertices) add('vertex', { type: 'Point', coordinates: point });
  const kind = (name: string) => ['==', ['get', 'kind'], name];
  const round = { 'line-cap': 'round', 'line-join': 'round' };
  return {
    id: 'veit-draw',
    data: { type: 'FeatureCollection', features },
    layers: [
      { id: 'veit-draw-area', type: 'fill', filter: kind('area'), paint: { 'fill-color': color, 'fill-opacity': 0.18 } },
      { id: 'veit-draw-path', type: 'line', filter: kind('path'), layout: round, paint: { 'line-color': color, 'line-width': 3 } },
      { id: 'veit-draw-rubber', type: 'line', filter: kind('rubber'), layout: round, paint: { 'line-color': color, 'line-width': 2, 'line-dasharray': [2, 2] } },
      { id: 'veit-draw-vertex', type: 'circle', filter: kind('vertex'), paint: { 'circle-color': '#ffffff', 'circle-radius': 6, 'circle-stroke-color': color, 'circle-stroke-width': 2 } },
    ],
  };
}
