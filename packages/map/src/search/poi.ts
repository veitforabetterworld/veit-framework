/** POI-Kategorien im Umkreis über Overpass. Quelle: Plenivo `utils/osmSearch.ts` (`searchPoisInRadius`). */
import { VeitSearchError, type FetchLike, type VeitPlaceResult } from './types.js';

export type VeitPoiCategory =
  | 'bakery'
  | 'train_station'
  | 'water'
  | 'sports_pitch'
  | 'golf'
  | 'swimming'
  | 'fuel'
  | 'bus_stop'
  | 'supermarket'
  | 'playground'
  | 'park'
  | 'library'
  | 'church';

/** Kategorien in empfohlener Reihenfolge; Beschriftungen in `veitPoiCategoryTexts`. */
export const VEIT_POI_CATEGORIES: readonly VeitPoiCategory[] = [
  'bakery',
  'train_station',
  'water',
  'sports_pitch',
  'golf',
  'swimming',
  'fuel',
  'bus_stop',
  'supermarket',
  'playground',
  'park',
  'library',
  'church',
];

export const veitPoiCategoryTexts: Record<'de' | 'en', Record<VeitPoiCategory, string>> = {
  de: {
    bakery: 'Bäckerei',
    train_station: 'Bahnhof',
    water: 'Gewässer',
    sports_pitch: 'Sportplatz',
    golf: 'Golfplatz',
    swimming: 'Schwimmbad',
    fuel: 'Tankstelle',
    bus_stop: 'Bushaltestelle',
    supermarket: 'Supermarkt',
    playground: 'Spielplatz',
    park: 'Park',
    library: 'Bibliothek',
    church: 'Kirche',
  },
  en: {
    bakery: 'Bakery',
    train_station: 'Train station',
    water: 'Water',
    sports_pitch: 'Sports pitch',
    golf: 'Golf course',
    swimming: 'Swimming pool',
    fuel: 'Fuel station',
    bus_stop: 'Bus stop',
    supermarket: 'Supermarket',
    playground: 'Playground',
    park: 'Park',
    library: 'Library',
    church: 'Church',
  },
};

/** Tag-Filter je Kategorie; `nw` = node und way, `n` = nur node. */
const FILTERS: Record<VeitPoiCategory, [string, 'nw' | 'n'][]> = {
  bakery: [['["shop"="bakery"]', 'nw']],
  train_station: [['["railway"="station"]', 'nw'], ['["public_transport"="station"]["train"="yes"]', 'n']],
  water: [['["natural"="water"]', 'nw'], ['["waterway"="riverbank"]', 'nw']],
  sports_pitch: [['["leisure"="pitch"]', 'nw']],
  golf: [['["leisure"="golf_course"]', 'nw']],
  swimming: [['["leisure"="swimming_pool"]', 'nw'], ['["amenity"="public_bath"]', 'n']],
  fuel: [['["amenity"="fuel"]', 'nw']],
  bus_stop: [['["highway"="bus_stop"]', 'n'], ['["public_transport"="platform"]["bus"="yes"]', 'n']],
  supermarket: [['["shop"="supermarket"]', 'nw']],
  playground: [['["leisure"="playground"]', 'nw']],
  park: [['["leisure"="park"]', 'nw']],
  library: [['["amenity"="library"]', 'nw']],
  church: [['["amenity"="place_of_worship"]["religion"="christian"]', 'nw']],
};

/** Overpass-QL für eine Kategorie im Umkreis (Radius auf 500 m … 100 km begrenzt). */
export function buildOverpassPoiQuery(category: VeitPoiCategory, lat: number, lng: number, radiusM: number): string {
  const r = Math.round(Math.max(500, Math.min(radiusM, 100_000)));
  const a = `around:${r},${lat},${lng}`;
  const lines = FILTERS[category].flatMap(([f, types]) =>
    (types === 'nw' ? ['node', 'way'] : ['node']).map((t) => `  ${t}${f}(${a});`),
  );
  return `[out:json][timeout:25];\n(\n${lines.join('\n')}\n);\nout center 120;`;
}

type OverpassElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

/** Overpass-Elemente → Treffer; ohne Namen bleibt `label` leer. */
export function parseOverpassPois(elements: readonly OverpassElement[], category: VeitPoiCategory): VeitPlaceResult[] {
  const out: VeitPlaceResult[] = [];
  const seen = new Set<string>();
  for (const el of elements) {
    const lat = el.lat ?? el.center?.lat;
    const lng = el.lon ?? el.center?.lon;
    if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const id = `ov-${el.type}-${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const t = el.tags ?? {};
    out.push({ id, lat, lng, label: t.name || t['name:de'] || t.brand || t.operator || '', kind: `poi:${category}`, source: 'overpass', data: t });
  }
  return out;
}

export const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';

/** POIs einer Kategorie im Umkreis von `radiusKm` um `center`. */
export async function searchPoisAround(
  category: VeitPoiCategory,
  center: { lat: number; lng: number },
  radiusKm: number,
  opts: { url?: string; signal?: AbortSignal; fetch?: FetchLike } = {},
): Promise<VeitPlaceResult[]> {
  const q = buildOverpassPoiQuery(category, center.lat, center.lng, radiusKm * 1000);
  const res = await (opts.fetch ?? fetch)(opts.url ?? OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' },
    body: `data=${encodeURIComponent(q)}`,
    signal: opts.signal,
  });
  if (!res.ok) throw new VeitSearchError('http_error', 'overpass', res.status);
  const data = (await res.json()) as { elements?: OverpassElement[] };
  return parseOverpassPois(data.elements ?? [], category);
}
