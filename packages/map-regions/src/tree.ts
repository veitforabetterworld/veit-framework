import { segmentName, segmentsForBounds } from '@veit/brouter';
import { regionTouches, WORLD_REGION } from '@veit/region-data';

/** Region of the tree: a group (with children) or a leaf that can be downloaded. */
export type MapRegion = {
  id: string;
  parent: string | null;
  name: string;
  /** ISO 3166-1 codes; one code gets its name from `Intl.DisplayNames`. */
  iso?: string[];
  /** Simplified outline, only on leaves: polygons of one outer ring each, `[lng, lat]`. */
  area?: [number, number][][];
};

export type Position = [number, number];
type Geometry = { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] };
export type GeofabrikIndex = {
  features: Array<{
    properties: { id: string; parent?: string; name: string; 'iso3166-1:alpha2'?: string[] };
    geometry: Geometry;
  }>;
};

/** Collections that only repeat other regions. Geofabrik's Ukraine already contains the Crimea. */
const REPEATED = new Set([
  'alps', 'britain-and-ireland', 'crimean-fed-district', 'dach', 'great-britain', 'sea', 'south-africa-and-lesotho',
  'us-midwest', 'us-northeast', 'us-pacific', 'us-south', 'us-west',
]);

/** UN M.49 codes, so the names of the continents come from `Intl.DisplayNames` as well. */
const CONTINENTS: Record<string, string> = {
  africa: '002', antarctica: 'AQ', asia: '142', 'australia-oceania': '009', 'central-america': '013',
  europe: '150', 'north-america': '003', russia: 'RU', 'south-america': '005',
};

export { WORLD_REGION };

export function regionTree(index: GeofabrikIndex): MapRegion[] {
  const features = index.features.filter((f) => !REPEATED.has(f.properties.id));
  const groups = new Set(features.map((f) => f.properties.parent));
  const regions = features.map(({ properties: p, geometry }): MapRegion => {
    const continent = CONTINENTS[p.id];
    const iso = continent ? [continent] : p['iso3166-1:alpha2'];
    return {
      id: p.id,
      parent: p.parent ?? null,
      name: p.name,
      ...(iso?.length ? { iso } : {}),
      ...(groups.has(p.id) ? {} : { area: outline(geometry) }),
    };
  });
  return [{ id: WORLD_REGION, parent: null, name: 'World', iso: ['001'] }, ...regions];
}

/** Name in the given language; regions without a code keep the name of the source. */
export function regionName(region: Pick<MapRegion, 'name' | 'iso'>, locale: string): string {
  if (!region.iso) return region.name;
  try {
    const names = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' });
    const parts = region.iso.map((code) => names.of(code));
    if (parts.every((part) => part)) return new Intl.ListFormat([locale]).format(parts as string[]);
  } catch {
    // Unknown language or code.
  }
  return region.name;
}

const TOLERANCE = 0.02;

function outline(geometry: Geometry): [number, number][][] {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons
    .map((rings) => simplify(rings[0] ?? [], TOLERANCE).map(([lng, lat]): [number, number] => [round(lng), round(lat)]))
    .filter((ring) => ring.length >= 4);
}

const round = (value: number) => Math.round(value * 100) / 100;

/** Douglas-Peucker without recursion. A closed ring is split at the point farthest from its start. */
export function simplify(ring: Position[], tolerance: number): Position[] {
  if (ring.length < 5) return ring;
  const start = ring[0]!;
  let far = 0;
  let farDistance = -1;
  ring.forEach((point, i) => {
    const distance = Math.hypot(point[0] - start[0], point[1] - start[1]);
    if (distance > farDistance) [far, farDistance] = [i, distance];
  });
  const keep = new Set([0, far, ring.length - 1]);
  const open: [number, number][] = [[0, far], [far, ring.length - 1]];
  for (let part = open.pop(); part; part = open.pop()) {
    const [from, to] = part;
    let index = -1;
    let max = tolerance;
    for (let i = from + 1; i < to; i++) {
      const distance = segmentDistance(ring[i]!, ring[from]!, ring[to]!);
      if (distance > max) [index, max] = [i, distance];
    }
    if (index < 0) continue;
    keep.add(index);
    open.push([from, index], [index, to]);
  }
  return ring.filter((_, i) => keep.has(i));
}

function segmentDistance(p: Position, a: Position, b: Position): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

/** Names of the routing tiles an area touches. */
export function areaSegments(area: [number, number][][]): string[] {
  const names = new Set<string>();
  for (const ring of area) {
    const lngs = ring.map(([lng]) => lng);
    const lats = ring.map(([, lat]) => lat);
    const [west, south, east, north] = [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
    if (segmentsForBounds({ west, south, east, north }).length === 1) {
      names.add(segmentName(west, south));
      continue;
    }
    for (let lng = Math.floor(west / 5) * 5; lng < east; lng += 5) {
      for (let lat = Math.floor(south / 5) * 5; lat < north; lat += 5) {
        if (regionTouches({ area: [ring] }, [lng, lat, lng + 5, lat + 5])) names.add(segmentName(lng, lat));
      }
    }
  }
  return [...names].sort();
}
