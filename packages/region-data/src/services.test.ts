import assert from 'node:assert/strict';
import { it } from 'node:test';
import { gzipSync } from 'node:zlib';
import { GeoJSONVT } from '@maplibre/geojson-vt';
import { fromGeojsonVt } from '@maplibre/vt-pbf';
import { zxyToTileId } from 'pmtiles';
import { collectPlaces, writePlaceIndex } from './build.js';
import { createDeviceServices, createRegionServices, openPlaceIndex, RouteError, searchPlaces, type MapServices, type OfflineRoute, type ReadBytes } from './index.js';
import { startsAlmost } from './placeIndex.js';
import { words } from './text.js';

type Feature = [layer: string, properties: Record<string, unknown>, ...line: [number, number][]];

const varint = (value: number): number[] => (value < 128 ? [value] : [(value % 128) + 128, ...varint(Math.floor(value / 128))]);

/** Map file (PMTiles 3) with the features at zoom 14. */
function mapFile(features: Feature[]): Uint8Array {
  const layers = new Map<string, GeoJSONVT>();
  for (const name of new Set(features.map(([layer]) => layer))) {
    const own = features.filter(([layer]) => layer === name).map(([, properties, ...line]) => ({
      type: 'Feature' as const,
      properties,
      geometry: line.length === 1 ? { type: 'Point' as const, coordinates: line[0]! } : { type: 'LineString' as const, coordinates: line },
    }));
    layers.set(name, new GeoJSONVT({ type: 'FeatureCollection', features: own } as never, { maxZoom: 14, buffer: 64, extent: 4096 }));
  }
  const at = ([lng, lat]: [number, number]) => [((lng + 180) / 360) * 16384, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 16384].map(Math.floor) as [number, number];
  const all = features.flatMap(([, , ...line]) => line.map(at));
  const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
  const tiles: Array<{ id: number; data: Uint8Array }> = [];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x++) {
    for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
      const found = [...layers].flatMap(([name, index]) => {
        const tile = index.getTile(14, x, y);
        return tile ? [[name, tile] as const] : [];
      });
      if (found.length) tiles.push({ id: zxyToTileId(14, x, y), data: gzipSync(fromGeojsonVt(Object.fromEntries(found) as never, { version: 2, extent: 4096 })) });
    }
  }
  tiles.sort((a, b) => a.id - b.id);
  let offset = 0;
  const directory = Uint8Array.from([
    ...varint(tiles.length),
    ...tiles.flatMap(({ id }, i) => varint(id - (tiles[i - 1]?.id ?? 0))),
    ...tiles.flatMap(() => varint(1)),
    ...tiles.flatMap(({ data }) => varint(data.length)),
    ...tiles.flatMap(({ data }) => varint((offset += data.length) - data.length + 1)),
  ]);
  const head = Buffer.alloc(127);
  head.write('PMTiles');
  head[7] = 3;
  const start = 127 + directory.length;
  for (const [position, value] of [[8, 127], [16, directory.length], [24, start], [32, 2], [40, start + 2], [48, 0], [56, start + 2], [64, offset]] as const) head.writeBigUInt64LE(BigInt(value), position);
  head.set([1, 1, 2, 1, 14, 14], 96);
  return Buffer.concat([head, directory, Buffer.from('{}'), ...tiles.map(({ data }) => data)]);
}

const reader = (file: Uint8Array): ReadBytes => async (offset, length) => file.slice(offset, offset + length);
const place = (kind: string, name: string, at: [number, number], more = {}): Feature => ['place', { class: kind, name, rank: 5, ...more }, at];
const street = (name: string, ...line: [number, number][]): Feature => ['transportation_name', { class: 'minor', name }, ...line];
const house = (housenumber: string, at: [number, number]): Feature => ['housenumber', { housenumber }, at];

const map = mapFile([
  place('city', 'Frankfurt am Main', [8.682, 50.111], { 'name:en': 'Frankfort' }),
  place('suburb', 'Nordend', [8.69, 50.125]),
  place('village', 'Dörfchen', [8.9, 50.2]),
  street('Bäckerstraße', [8.68, 50.112], [8.69, 50.112]),
  street('Bäckerstraße', [8.9, 50.201], [8.902, 50.201]),
  street('Straße des 17. Juni', [8.684, 50.108], [8.688, 50.108]),
  house('12 a', [8.685, 50.1122]),
  house('14', [8.686, 50.1122]),
  ['poi', { class: 'cafe', subclass: 'cafe', name: 'Café Größenwahn' }, [8.691, 50.126]],
  ['poi', { class: 'bus', subclass: 'bus_stop', name: 'Bushalt Nordend' }, [8.691, 50.127]],
  ['mountain_peak', { class: 'peak', name: '富士山', 'name:latin': 'Fujisan' }, [8.95, 50.21]],
  ['transportation', { class: 'primary' }, [8.68, 50.112], [8.69, 50.112]],
  ['transportation', { class: 'bridge' }, [8.68, 50.112], [8.69, 50.112]],
  ['building', { render_height: 3 }, [8.685, 50.1122], [8.6851, 50.1122]],
]);

const places = await collectPlaces(reader(map));
const index = writePlaceIndex(places);
const found = async (text: string, near?: { lng: number; lat: number }) => (await searchPlaces(await openPlaceIndex(reader(index)), { text, near })).map((hit) => `${hit.kind} ${hit.name} | ${hit.context}`);

it('compares words without accents, umlauts and the ways to write a street', () => {
  assert.deepEqual(words('Große Müller-Straße'), words('grosse MUELLER Str.'.replace('.', '')));
  assert.deepEqual(words('Hauptstraße'), words('Hauptstr.'));
  for (const text of ['frankfrut', 'frnkfurt', 'frankkfurt', 'frankfirt']) assert.ok(startsAlmost('frankfurt', text), text);
  assert.ok(!startsAlmost('frankfurt', 'freiburg'));
});

it('finds places, streets with their town, houses and points of interest', async () => {
  assert.equal((await found('frankf'))[0], 'city Frankfurt am Main | ');
  assert.deepEqual(await found('baeckerstr 12a frankfurt'), ['address Bäckerstraße 12a | Nordend, Frankfurt am Main']);
  assert.equal((await found('Bäckerstraße 99 Frankfurt'))[0], 'street Bäckerstraße | Nordend, Frankfurt am Main');
  assert.equal((await found('17. juni'))[0], 'street Straße des 17. Juni | Frankfurt am Main');
  assert.deepEqual(await found('grossenwahn'), ['poi Café Größenwahn | Nordend, Frankfurt am Main']);
  assert.equal((await found('60311 Frankfurt'))[0], 'city Frankfurt am Main | ');
  assert.equal((await found('Frankfort'))[0], 'city Frankfurt am Main | ');
  assert.equal((await found('Fujisan'))[0]!.split(' |')[0], 'peak Fujisan');
  assert.equal((await found('富士'))[0]!.split(' |')[0], 'peak Fujisan');
  assert.deepEqual(await found('bushalt'), []);
  assert.deepEqual(await found('gibtesnicht'), []);
});

it('prefers what is near', async () => {
  assert.equal((await found('Bäckerstraße', { lng: 8.9, lat: 50.2 }))[0], 'street Bäckerstraße | Dörfchen');
  assert.equal((await found('Bäckerstraße', { lng: 8.68, lat: 50.11 }))[0], 'street Bäckerstraße | Nordend, Frankfurt am Main');
});

const area: [number, number][][] = [[[8, 50], [9.5, 50], [9.5, 51], [8, 51], [8, 50]]];
const route = (highway: string): OfflineRoute => ({ coordinates: [], distanceMeters: 1, durationSeconds: 1, ascentMeters: 0, times: [], turns: [], ways: [{ distanceMeters: 1, tags: { highway, maxspeed: '70' } }] });
const local = (router: () => Promise<OfflineRoute>) => createRegionServices({ regions: () => [{ area, map: { file: 'm', read: reader(map) }, places: { file: 'p', read: reader(index) } }], router });

it('knows roads and buildings around a point, with the speed limit of the routing data', async () => {
  const at = { lng: 8.685, lat: 50.1121 };
  const near = (await local(async () => route('primary')).surroundings(at, 40))!;
  assert.deepEqual(near.map(({ tags }) => tags), [{ highway: 'primary', maxspeed: '70' }, { building: 'yes' }]);
  assert.deepEqual((await local(async () => route('residential')).surroundings(at, 40))![0]!.tags, { highway: 'primary' }, 'another road');
  assert.equal(await local(async () => route('primary')).surroundings({ lng: 20, lat: 50 }, 40), null);
});

it('asks the server only for what the device cannot answer', async () => {
  const remote: MapServices = {
    search: async () => [{ id: 'x', kind: 'city', name: 'Hamburg', context: '', lng: 10, lat: 53, score: 200 }],
    surroundings: async () => [],
    route: async () => route('remote'),
  };
  let online = true;
  let failure = new RouteError('region_missing', '');
  const both = createDeviceServices({ local: local(async () => Promise.reject(failure)), remote, online: () => online });
  assert.deepEqual((await both.search({ text: 'frankfurt am' })).slice(0, 2).map(({ name }) => name), ['Hamburg', 'Frankfurt am Main']);
  assert.equal((await both.route([], 'car')).ways[0]!.tags.highway, 'remote');
  failure = new RouteError('no_route', '');
  await assert.rejects(both.route([], 'car'), { code: 'no_route' });
  online = false;
  failure = new RouteError('region_missing', '');
  await assert.rejects(both.route([], 'car'), { code: 'region_missing' });
  assert.equal((await both.search({ text: 'frankfurt' }))[0]!.name, 'Frankfurt am Main');
});
