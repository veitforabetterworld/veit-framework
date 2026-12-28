import { Compression, tileIdToZxy, zxyToTileId, type Entry, type Header } from 'pmtiles';
import { decodeTile, lngLatAt, openTiles, TILE_ZOOM } from './tiles.js';
import type { PlaceKind, PlaceRecord, ReadBytes } from './placeIndex.js';

type Props = Record<string, string | number | boolean | undefined>;
type Point = [x: number, y: number];
type Settlement = { name: string; also: string[]; kind: PlaceKind; lng: number; lat: number; rank: number };
/** One street within one tile. */
type Part = { name: string; also: string[]; lng: number; lat: number; length: number; houses: string };
type Spot = Omit<PlaceRecord, 'context'> & { also: string[] };

const SETTLEMENTS: Record<string, PlaceKind> = {
  city: 'city', town: 'town', village: 'village', suburb: 'suburb', quarter: 'suburb', neighbourhood: 'suburb', borough: 'suburb', hamlet: 'hamlet', isolated_dwelling: 'hamlet',
};
/** How far a place reaches in km, to tell which one a street belongs to. */
const REACH: Partial<Record<PlaceKind, number>> = { city: 7, town: 2.5, village: 1.2, suburb: 1.2, hamlet: 0.5 };
/** Layers with one point per object and what becomes of them. */
const SPOTS: Array<[layer: string, kind: (p: Props) => PlaceKind | null]> = [
  ['aerodrome_label', () => 'airport'],
  ['mountain_peak', () => 'peak'],
  ['park', () => 'park'],
  ['water_name', () => 'water'],
  ['poi', (p) => (p.class === 'railway' && p.subclass !== 'tram_stop' && p.subclass !== 'subway_entrance' ? 'station' : 'poi')],
];
/** Too many of them, and nobody looks for them by name. */
const SKIP = new Set(['bus', 'entrance', 'gate', 'toilets', 'bicycle_parking', 'parking', 'waste_basket', 'atm']);
const HOUSE_DISTANCE_M = 120;

const LATIN = /\p{Script=Latin}/u;

/** Name to show and further names; names in other scripts are shown in Latin letters. */
function names(p: Props): { name: string; also: string[] } | null {
  const local = text(p.name);
  const name = local && LATIN.test(local) ? local : text(p['name:latin']) || local;
  if (!name) return null;
  const also = [local, text(p['name:de']), text(p['name:en'])].filter((other) => other && other !== name);
  return { name, also: [...new Set(also)] };
}
const text = (value: Props[string]) => (typeof value === 'string' ? value.trim() : '');

/** Reads all places, streets and house numbers out of the map file of a region. */
export async function collectPlaces(read: ReadBytes): Promise<PlaceRecord[]> {
  const settlements: Settlement[] = [];
  const spots: Spot[] = [];
  const parts: Part[] = [];
  const seen = new Set<string>();
  const once = (key: string) => !seen.has(key) && !!seen.add(key);

  for await (const { x, y, data } of detailTiles(read)) {
    const { layers } = decodeTile(data);
    const each = function* (name: string): Generator<{ p: Props; lines: Point[][] }> {
      const layer = layers[name];
      for (let i = 0; i < (layer?.length ?? 0); i++) {
        const feature = layer!.feature(i);
        yield { p: feature.properties as Props, lines: feature.loadGeometry().map((line) => line.map((q): Point => [q.x / layer!.extent, q.y / layer!.extent])) };
      }
    };
    /** Null for points of the neighbour, which are repeated at the border. */
    const here = ([px, py]: Point) => (px >= 0 && px < 1 && py >= 0 && py < 1 ? lngLatAt(x + px, y + py) : null);

    for (const { p, lines } of each('place')) {
      const kind = SETTLEMENTS[String(p.class)];
      const named = kind && names(p);
      if (!named) continue;
      for (const line of lines) {
        const at = here(line[0]!);
        if (at) settlements.push({ ...named, kind, lng: at[0], lat: at[1], rank: Number(p.rank ?? 99) });
      }
    }
    for (const [layer, kindOf] of SPOTS) {
      for (const { p, lines } of each(layer)) {
        // Areas and lines of the layer are for drawing.
        if (lines.some((line) => line.length !== 1) || SKIP.has(String(p.class))) continue;
        const kind = kindOf(p);
        const named = names(p);
        if (!kind || !named) continue;
        for (const [point] of lines) {
          const at = here(point!);
          if (at) spots.push({ ...named, kind, lng: at[0], lat: at[1], ...(layer === 'poi' ? { type: String(p.subclass ?? p.class) } : {}) });
        }
      }
    }

    const streets = new Map<string, { also: string[]; lines: Point[][] }>();
    for (const { p, lines } of each('transportation_name')) {
      if (/rail|ferry|aerialway|transit/.test(String(p.class))) continue;
      const named = names(p);
      if (!named) continue;
      const street = streets.get(named.name) ?? { also: named.also, lines: [] };
      street.lines.push(...lines);
      streets.set(named.name, street);
    }
    const metersPerTile = (40_075_017 * Math.cos((lngLatAt(x, y + 0.5)[1] * Math.PI) / 180)) / 2 ** TILE_ZOOM;
    const own = [...streets].flatMap(([name, { also, lines }]) => {
      const length = lines.reduce((sum, line) => sum + lineLength(line), 0);
      const middle = here(middleOf(lines));
      return middle ? [{ name, also, lines, length, lng: middle[0], lat: middle[1], houses: [] as string[] }] : [];
    });
    for (const { p, lines } of each('housenumber')) {
      const numbers = String(p.housenumber ?? '').split(/[;,]/).map((part) => text(part).replace(/\s+/g, '')).filter(Boolean);
      if (!numbers.length) continue;
      // Equal numbers of a tile are one feature with many points.
      for (const [point] of lines) {
        const at = here(point!);
        if (!at) continue;
        let best: (typeof own)[number] | null = null;
        let distance = HOUSE_DISTANCE_M / metersPerTile;
        for (const street of own) {
          for (const line of street.lines) {
            const d = lineDistance(point!, line, distance);
            if (d < distance) [best, distance] = [street, d];
          }
        }
        for (const number of numbers) best?.houses.push(`${number} ${e5(at[0])} ${e5(at[1])}`);
      }
    }
    for (const { name, also, length, lng, lat, houses } of own) parts.push({ name, also, lng, lat, length: length * metersPerTile, houses: houses.join(' ') });
  }

  const near = settlementFinder(settlements);
  const places: PlaceRecord[] = [];
  const main = (at: { lng: number; lat: number }, self?: Settlement) => near(at, (s) => s !== self && s.kind !== 'suburb' && s.kind !== 'hamlet');
  for (const s of settlements.sort((a, b) => a.rank - b.rank)) {
    if (!once(`${s.kind}|${s.name}|${s.lng.toFixed(2)}|${s.lat.toFixed(2)}`)) continue;
    const context = s.kind === 'city' || s.kind === 'town' || s.kind === 'village' ? '' : (main(s, s)?.name ?? '');
    places.push({ kind: s.kind, name: s.name, lng: s.lng, lat: s.lat, context, also: s.also });
  }
  for (const spot of spots) {
    if (once(`${spot.kind}|${spot.name}|${spot.lng.toFixed(3)}|${spot.lat.toFixed(3)}`)) places.push({ ...spot, context: contextOf(spot, main(spot), near) });
  }

  // The same name in the same settlement is one street.
  const streets = new Map<string, { parts: Part[]; context: string }>();
  for (const part of parts) {
    const context = contextOf(part, main(part), near);
    const key = `${part.name}|${main(part) ? context : `${part.lng.toFixed(1)},${part.lat.toFixed(1)}`}`;
    const street = streets.get(key);
    if (street) street.parts.push(part);
    else streets.set(key, { parts: [part], context });
  }
  for (const { parts: all, context } of streets.values()) {
    const { name, also, lng, lat } = all.reduce((a, b) => (b.length > a.length ? b : a));
    const [baseLng, baseLat] = [e5(lng), e5(lat)];
    const known = new Set<string>();
    const houses: string[] = [];
    for (const part of all) {
      const list = part.houses ? part.houses.split(' ') : [];
      for (let i = 0; i < list.length; i += 3) {
        if (known.has(list[i]!)) continue;
        known.add(list[i]!);
        houses.push(list[i]!, String(Number(list[i + 1]) - baseLng), String(Number(list[i + 2]) - baseLat));
      }
    }
    places.push({ kind: 'street', name, lng, lat, context, also, ...(houses.length ? { houses: houses.join(' ') } : {}) });
  }
  return places;
}

const e5 = (degrees: number) => Math.round(degrees * 1e5);

type Finder = (at: { lng: number; lat: number }, use: (s: Settlement) => boolean, reach?: number) => Settlement | null;

/** `Nordend, Frankfurt am Main` */
function contextOf(at: { lng: number; lat: number }, main: Settlement | null, near: Finder): string {
  const part = near(at, (s) => s.kind === 'suburb' || s.kind === 'hamlet', 1.5);
  return [...new Set([part?.name, main?.name].filter((name) => name))].join(', ');
}

/** Settlement whose reach fits best; null when all are far away. */
function settlementFinder(all: readonly Settlement[]): Finder {
  const CELL = 0.15;
  const cells = new Map<string, Settlement[]>();
  for (const s of all) {
    const key = `${Math.floor(s.lng / CELL)},${Math.floor(s.lat / CELL)}`;
    const cell = cells.get(key);
    if (cell) cell.push(s);
    else cells.set(key, [s]);
  }
  return (at, use, reach = 4) => {
    const [cx, cy] = [Math.floor(at.lng / CELL), Math.floor(at.lat / CELL)];
    const scale = Math.cos((at.lat * Math.PI) / 180);
    let best: Settlement | null = null;
    let least = reach;
    for (let x = cx - 2; x <= cx + 2; x++) {
      for (let y = cy - 2; y <= cy + 2; y++) {
        for (const s of cells.get(`${x},${y}`) ?? []) {
          if (!use(s)) continue;
          const distance = (Math.hypot((s.lng - at.lng) * scale, s.lat - at.lat) * 111.2) / REACH[s.kind]!;
          if (distance < least) [best, least] = [s, distance];
        }
      }
    }
    return best;
  };
}

const lineLength = (line: Point[]) => line.reduce((sum, p, i) => (i ? sum + Math.hypot(p[0] - line[i - 1]![0], p[1] - line[i - 1]![1]) : 0), 0);

/** A point on the longest line, within the tile where possible. */
function middleOf(lines: Point[][]): Point {
  const inside = (p: Point) => p[0] >= 0 && p[0] < 1 && p[1] >= 0 && p[1] < 1;
  const line = lines.reduce((a, b) => (lineLength(b) > lineLength(a) ? b : a));
  let rest = lineLength(line) / 2;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1]!, line[i]!];
    const step = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (step >= rest && step > 0) {
      const middle: Point = [a[0] + ((b[0] - a[0]) * rest) / step, a[1] + ((b[1] - a[1]) * rest) / step];
      if (inside(middle)) return middle;
      break;
    }
    rest -= step;
  }
  return lines.flat().find(inside) ?? line[0]!;
}

function lineDistance([x, y]: Point, line: Point[], limit: number): number {
  let best = limit;
  for (let i = 1; i < line.length; i++) {
    const [ax, ay] = line[i - 1]!;
    const [bx, by] = line[i]!;
    if (Math.min(ax, bx) - x > best || x - Math.max(ax, bx) > best || Math.min(ay, by) - y > best || y - Math.max(ay, by) > best) continue;
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(ax + t * dx - x, ay + t * dy - y));
  }
  return best;
}

/** All tiles of the most detailed zoom, in the order of the file, neighbours in one read. */
async function* detailTiles(read: ReadBytes): AsyncGenerator<{ x: number; y: number; data: Uint8Array }> {
  const tiles = openTiles('build', read);
  const header: Header = await tiles.getHeader();
  if (header.maxZoom < TILE_ZOOM) return;
  const [first, end] = [zxyToTileId(TILE_ZOOM, 0, 0), zxyToTileId(TILE_ZOOM + 1, 0, 0)];
  const directory = (offset: number, length: number) => tiles.cache.getDirectory(tiles.source, offset, length, header);

  const entries: Entry[] = [];
  const root = await directory(header.rootDirectoryOffset, header.rootDirectoryLength);
  const walk = async (list: Entry[]): Promise<void> => {
    for (const [i, entry] of list.entries()) {
      if (entry.tileId >= end || (list[i + 1]?.tileId ?? Infinity) <= first) continue;
      if (entry.runLength === 0) await walk(await directory(header.leafDirectoryOffset + entry.offset, entry.length));
      // The same content several times in a row is water or empty land.
      else if (entry.tileId >= first && entry.runLength === 1) entries.push(entry);
    }
  };
  await walk(root);

  const { gunzipSync } = await import('node:zlib');
  const BATCH = 4 * 1024 * 1024;
  for (let i = 0; i < entries.length; ) {
    const from = entries[i]!.offset;
    let last = i;
    while (last + 1 < entries.length && entries[last + 1]!.offset >= from && entries[last + 1]!.offset + entries[last + 1]!.length - from <= BATCH) last++;
    const to = Math.max(...entries.slice(i, last + 1).map((e) => e.offset + e.length));
    const bytes = await read(header.tileDataOffset + from, to - from);
    for (; i <= last; i++) {
      const { offset, length, tileId } = entries[i]!;
      const packed = bytes.subarray(offset - from, offset - from + length);
      const [, x, y] = tileIdToZxy(tileId);
      yield { x, y, data: header.tileCompression === Compression.Gzip ? gunzipSync(packed) : packed };
    }
  }
}
