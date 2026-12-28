import { decodeTile, lngLatAt, TILE_ZOOM, tileAt, type RegionTiles } from './tiles.js';

/** Road or building with its OSM tags as far as the map data has them. */
export type NearbyFeature = { tags: Record<string, string>; points: Array<{ lat: number; lng: number }> };

const HIGHWAY: Record<string, string> = { minor: 'unclassified', track: 'track', path: 'path', service: 'service' };

/** Roads and buildings within `meters` of a point; null when the region does not have the place. */
export async function featuresNear(tiles: RegionTiles, at: { lat: number; lng: number }, meters: number): Promise<NearbyFeature[] | null> {
  const [x, y] = tileAt(at.lng, at.lat);
  const reach = meters / ((40_075_017 * Math.cos((at.lat * Math.PI) / 180)) / 2 ** TILE_ZOOM);
  const features: NearbyFeature[] = [];
  let any = false;
  for (let tx = Math.floor(x - reach); tx <= Math.floor(x + reach); tx++) {
    for (let ty = Math.floor(y - reach); ty <= Math.floor(y + reach); ty++) {
      const data = await tiles.getZxy(TILE_ZOOM, tx, ty);
      if (!data) continue;
      any = true;
      const { layers } = decodeTile(data.data);
      for (const [name, tag] of [['transportation', 'highway'], ['building', 'building']] as const) {
        const layer = layers[name];
        for (let i = 0; i < (layer?.length ?? 0); i++) {
          const feature = layer!.feature(i);
          const { class: kind, subclass, ramp } = feature.properties as { class?: string; subclass?: string; ramp?: number };
          if (tag === 'highway' && (!kind || /rail|ferry|transit|aerialway|pier|bridge|construction/.test(kind))) continue;
          for (const line of feature.loadGeometry()) {
            const near = line.some((p) => Math.abs(tx + p.x / layer!.extent - x) <= reach && Math.abs(ty + p.y / layer!.extent - y) <= reach) || crosses(line, layer!.extent, x - tx, y - ty, reach);
            if (!near) continue;
            const highway = kind === 'minor' && subclass ? subclass : (HIGHWAY[kind ?? ''] ?? `${kind}${ramp ? '_link' : ''}`);
            features.push({
              tags: tag === 'highway' ? { highway } : { building: 'yes' },
              points: line.map((p) => {
                const [lng, lat] = lngLatAt(tx + p.x / layer!.extent, ty + p.y / layer!.extent);
                return { lng, lat };
              }),
            });
          }
        }
      }
    }
  }
  return any ? features : null;
}

/** Long straight lines pass by without a point in the area. */
function crosses(line: ReadonlyArray<{ x: number; y: number }>, extent: number, x: number, y: number, reach: number): boolean {
  return line.some((p, i) => {
    const q = line[i + 1];
    if (!q) return false;
    const [px, py, dx, dy] = [p.x / extent, p.y / extent, (q.x - p.x) / extent, (q.y - p.y) / extent];
    const t = Math.max(0, Math.min(1, ((x - px) * dx + (y - py) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px + t * dx - x, py + t * dy - y) <= reach;
  });
}
