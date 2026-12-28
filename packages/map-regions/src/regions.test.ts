import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, it } from 'node:test';
import Fastify from 'fastify';
import type { MapServices, RegionListItem } from '@veit/region-data';
import { RouteError } from '@veit/region-data';
import { registerMapRegions } from './fastify.js';
import { registerMapServices } from './services.js';
import { CHUNK_BYTES, manifestOf, regionFile, writeState, type RegionManifest, type RegionState } from './store.js';
import { regionName, regionTree, simplify, type Position } from './tree.js';
import { newestPlanet, nextRegion } from './worker.js';

const square: Position[] = [[0, 0], [1, 0.001], [2, 0], [2, 2], [0, 2], [0, 0]];
const feature = (id: string, parent?: string, iso?: string[]) => ({
  properties: { id, parent, name: id, ...(iso ? { 'iso3166-1:alpha2': iso } : {}) },
  geometry: { type: 'Polygon' as const, coordinates: [square] },
});
const tree = regionTree({
  features: [feature('europe'), feature('germany', 'europe', ['DE']), feature('hessen', 'germany'), feature('austria', 'europe', ['AT']), feature('dach', 'europe'), feature('asia')],
});
const state = (patch: Partial<RegionState>): RegionState => ({ tree, treeAt: null, builds: {}, segments: {}, towns: null, old: [], failed: {}, ...patch });

it('keeps the tree without repeated collections and simplifies outlines of the leaves', () => {
  assert.deepEqual(tree.map((r) => r.id), ['world', 'europe', 'germany', 'hessen', 'austria', 'asia']);
  assert.equal(tree.find((r) => r.id === 'germany')!.area, undefined);
  assert.equal(tree.find((r) => r.id === 'hessen')!.area![0]!.length, 5);
  assert.equal(simplify(square, 0).length, 6);
});

it('names countries and continents in the language of the reader', () => {
  const name = (id: string, locale: string) => regionName(tree.find((r) => r.id === id)!, locale);
  assert.equal(name('germany', 'de'), 'Deutschland');
  assert.equal(name('europe', 'fr'), 'Europe');
  assert.equal(name('hessen', 'fr'), 'hessen');
  assert.equal(name('germany', 'not a language'), 'germany');
});

it('builds missing regions by priority, then the oldest', () => {
  const build = (builtAt: string) => ({ version: '1', bytes: 1, places: 1, builtAt });
  const segments = { 'E0_N0.rd5': { file: 'E0_N0-1.rd5', bytes: 1, builtAt: '2026-12-27' } };
  const now = Date.parse('2026-12-28');
  assert.equal(nextRegion(state({}), ['germany'], 90, now), 'world');
  assert.equal(nextRegion(state({ builds: { world: build('2026-12-27') } }), ['germany'], 90, now), 'hessen');
  assert.equal(nextRegion(state({ segments, builds: { world: build('2026-12-27'), hessen: { ...build('2026-12-27'), places: undefined } } }), ['germany'], 90, now), 'hessen');
  const all = { world: build('2026-12-27'), hessen: build('2026-06-01'), austria: build('2026-05-01'), asia: build('2026-12-01') };
  assert.equal(nextRegion(state({ segments, builds: all }), ['germany'], 90, now), 'austria');
  assert.equal(nextRegion(state({ segments, builds: all, failed: { austria: { at: '2026-12-29', error: '' } } }), [], 90, now), 'hessen');
  assert.equal(nextRegion(state({ segments, builds: { ...all, hessen: build('2026-12-01'), austria: build('2026-12-01') } }), [], 90, now), null);
});

it('finds the newest planet that has the needed format', () => {
  const files = 'areas/planet/20261220_080001_pt/tiles.pmtiles\nareas/planet/20261227_080001_pt/tiles.mbtiles\nareas/planet/20261214_190122_pt/tiles.pmtiles';
  assert.deepEqual(newestPlanet(files), { path: 'areas/planet/20261220_080001_pt/tiles.pmtiles', version: '20261220' });
});

const app = Fastify();
let dir: string;
const bytes = randomBytes(CHUNK_BYTES + 1000);
const file = regionFile('hessen', '20261227');

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'regions-'));
  await writeFile(join(dir, file), bytes);
  await writeFile(join(dir, `${file}.json`), JSON.stringify(await manifestOf(join(dir, file))));
  await writeState(
    dir,
    state({
      builds: { hessen: { version: '20261227', bytes: bytes.length, places: 5, builtAt: '2026-12-28' }, austria: { version: '1', bytes: 1, builtAt: '2026-12-28' } },
      segments: { 'E0_N0.rd5': { file: 'E0_N0-20261226.rd5', bytes: 7, builtAt: '2026-12-28' } },
    }),
  );
  registerMapRegions(app, {
    dir,
    authorize: (request) => {
      if (!request.headers.cookie) throw Object.assign(new Error('unauthenticated'), { statusCode: 401 });
    },
  });
});
after(async () => {
  await app.close();
  await rm(dir, { recursive: true });
});

const get = (url: string, headers: Record<string, string> = { cookie: 'x' }) => app.inject({ url, headers });

it('delivers list, checksums and parts, only to people who are signed in', async () => {
  for (const url of ['/map-regions', `/map-regions/${file}.json`, `/map-regions/${file}/0`]) assert.equal((await get(url, {})).statusCode, 401);
  const list = await get('/map-regions?locale=de');
  const hessen = (list.json() as RegionListItem[]).find((r) => r.id === 'hessen')!;
  assert.deepEqual(hessen.build, {
    version: '20261227',
    bytes: bytes.length + 12,
    files: [{ file, bytes: bytes.length }, { file: 'hessen-20261227.places', bytes: 5 }, { file: 'E0_N0-20261226.rd5', bytes: 7 }],
  });
  assert.equal((list.json() as RegionListItem[]).find((r) => r.id === 'austria')!.build, undefined, 'not offered before it is complete');
  assert.equal((await get('/map-regions?locale=de', { cookie: 'x', 'if-none-match': String(list.headers.etag) })).statusCode, 304);
  const manifest = (await get(`/map-regions/${file}.json`)).json() as RegionManifest;
  assert.equal(manifest.sha256.length, 2);
  const parts = await Promise.all([0, 1].map(async (part) => (await get(`/map-regions/${file}/${part}`)).rawPayload));
  assert.ok(Buffer.concat(parts).equals(bytes));
  parts.forEach((part, i) => assert.equal(createHash('sha256').update(part).digest('hex'), manifest.sha256[i]));
});

it('answers 404 for anything else', async () => {
  for (const url of [`/map-regions/${file}/2`, `/map-regions/${file}/-1`, '/map-regions/state/0', '/map-regions/..%2Fstate.json/0', '/map-regions/x.pmtiles.json']) {
    assert.equal((await get(url)).statusCode, 404, url);
  }
});

it('answers for devices without the region, and passes on why a route is not possible', async () => {
  const own = Fastify();
  const asked: unknown[] = [];
  const services: MapServices = {
    search: async (query) => (asked.push(query), []),
    surroundings: async () => null,
    route: async (points) => {
      asked.push(points);
      throw new RouteError('region_missing', 'x', 'E5_N45.rd5');
    },
  };
  registerMapServices(own, { services, authorize: () => undefined });
  const at = async (url: string) => (await own.inject(url)).statusCode;
  assert.equal(await at('/map-services/places?q=Zeil&lng=8.6&lat=50.1'), 200);
  assert.deepEqual(asked[0], { text: 'Zeil', near: { lng: 8.6, lat: 50.1 }, limit: undefined });
  const route = await own.inject('/map-services/route?points=8.6,50.1;8.7,50.2&mode=car');
  assert.deepEqual(asked[1], [[8.6, 50.1], [8.7, 50.2]]);
  assert.equal(route.statusCode, 422);
  assert.equal((route.json() as { route_error: { segment: string } }).route_error.segment, 'E5_N45.rd5');
  for (const url of ['route?points=8,50&mode=car', 'route?points=8,50;9,99&mode=car', 'route?points=8,50;9,51&mode=fly', 'places', 'surroundings?lng=8&lat=50&meters=9999']) assert.equal(await at(`/map-services/${url}`), 400, url);
  await own.close();
});
