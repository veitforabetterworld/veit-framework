import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { it } from 'node:test';
import { bundledOsmBasemap, regionOsmStyle } from './osmStyle.js';
import { buildRegionTree, regionContains, regionTouches, searchRegions, tileBounds, type RegionListItem } from './regions.js';
import { createRegionStore, RegionRequestError, regionProgress, type RegionApi, type RegionFiles, type RegionStore } from './regionStore.js';

const box = (w: number, s: number, e: number, n: number): [number, number][][] => [[[w, s], [e, s], [e, n], [w, n], [w, s]]];
const build = { version: '20261227', bytes: 10 };
const list: RegionListItem[] = [
  { id: 'world', parent: null, name: 'Welt', build: { ...build, bytes: 4 } },
  { id: 'europe', parent: null, name: 'Europa' },
  { id: 'germany', parent: 'europe', name: 'Deutschland' },
  { id: 'thueringen', parent: 'germany', name: 'Thüringen', area: box(10, 50, 12, 51), build },
  { id: 'hessen', parent: 'germany', name: 'Hessen', area: box(8, 50, 10, 51), build },
  { id: 'asia', parent: null, name: 'Asien' },
  { id: 'japan', parent: 'asia', name: 'Japan', area: box(130, 30, 140, 40) },
];
const [, , , thueringen, hessen] = list as [never, never, never, RegionListItem, RegionListItem];

it('shows only what can be downloaded, sorted, and finds it without umlauts or by group', () => {
  const tree = buildRegionTree(list, 'de');
  assert.deepEqual(tree.map((n) => n.id), ['europe']);
  assert.deepEqual(tree[0]!.children[0]!.children.map((n) => n.id), ['hessen', 'thueringen']);
  assert.deepEqual(searchRegions(tree, 'thur').map((r) => [r.region.id, r.path]), [['thueringen', ['Europa', 'Deutschland']]]);
  assert.equal(searchRegions(tree, 'deutsch').length, 2);
  assert.equal(searchRegions(tree, ' ').length, 0);
});

it('knows which region a place or a view is in', () => {
  assert.equal(regionContains(hessen, [9, 50.5]), true);
  assert.equal(regionContains(hessen, [11, 50.5]), false);
  assert.equal(regionTouches(hessen, [9.9, 50.4, 10.1, 50.6]), true);
  assert.equal(regionTouches(hessen, [0, 0, 60, 60]), true);
  assert.equal(regionTouches(hessen, [7, 50.4, 11, 50.6]), true, 'crosses without a corner inside');
  assert.equal(regionTouches(hessen, [11, 50.4, 12, 50.6]), false);
  assert.deepEqual(tileBounds(0, 0, 0).map(Math.round), [-180, -85, 180, 85]);
});

function setup() {
  const data = new Map<string, Buffer>();
  const disk = new Map<string, Buffer[]>();
  const env = { free: 1e12, metered: false, fail: null as Error | null, corrupt: 0, index: null as string | null, requests: [] as string[], hold: null as Promise<void> | null };
  const content = (file: string) => {
    if (!data.has(file)) data.set(file, randomBytes(file.startsWith('world') ? 4 : 10));
    return data.get(file)!;
  };
  const parts = (file: string) => [0, 4, 8].map((at) => content(file).subarray(at, at + 4)).filter((part) => part.length);
  const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
  const api: RegionApi = {
    list: async () => list,
    manifest: async (file) => ({ bytes: content(file).length, chunkBytes: 4, sha256: parts(file).map(sha) }),
    part: async (file, part) => {
      if (env.fail) throw env.fail;
      await env.hold;
      env.requests.push(`${file.split('-')[0]}/${part}`);
      const bytes = Uint8Array.from(parts(file)[part]!);
      if (env.corrupt-- > 0) bytes[0]! ^= 1;
      return bytes;
    },
  };
  const files: RegionFiles = {
    readIndex: async () => env.index,
    writeIndex: async (text) => void (env.index = text),
    writePart: async (file, part, bytes) => {
      const written = disk.get(file) ?? [];
      assert.equal(written.length, part, 'parts come in order, each once');
      disk.set(file, [...written, Buffer.from(bytes)]);
    },
    remove: async (file) => void disk.delete(file),
    freeBytes: async () => env.free,
    sha256: async (bytes) => sha(bytes),
    metered: async () => env.metered,
  };
  const create = () => createRegionStore({ files, api, retryMs: 5 });
  const complete = (file: string) => Buffer.concat(disk.get(file) ?? []).equals(content(file));
  return { env, disk, create, complete };
}

async function until(store: RegionStore, check: () => boolean): Promise<void> {
  if (check()) return;
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timeout ${JSON.stringify(store.get().regions)}`)), 1000);
    const stop = store.subscribe(() => {
      if (!check()) return;
      clearTimeout(timer);
      stop();
      resolve();
    });
  });
}
const region = (store: RegionStore, id: string) => store.get().regions.find((r) => r.id === id);
const HESSEN = 'hessen-20261227.pmtiles';

it('downloads the overview and the region, checks every part and keeps them for the next start', async () => {
  const { env, create, complete } = setup();
  env.corrupt = 1;
  const store = create();
  await store.download([hessen], list);
  await until(store, () => !!region(store, 'hessen')?.ready);
  assert.ok(complete(HESSEN) && complete('world-20261227.pmtiles'));
  assert.deepEqual(env.requests, ['world/0', 'world/0', 'hessen/0', 'hessen/1', 'hessen/2']);
  await new Promise((resolve) => setTimeout(resolve, 5));
  const next = create();
  await next.open();
  assert.equal(region(next, 'hessen')!.ready!.version, '20261227');
});

it('goes on where it stopped: after a pause, a restart and without a connection', async () => {
  const { env, create, complete } = setup();
  const store = create();
  await store.download([hessen], list);
  await until(store, () => (region(store, 'hessen')?.load?.parts ?? 0) >= 1);
  await store.pause('hessen');
  const before = region(store, 'hessen')!.load!;
  assert.equal(before.wait, 'paused');
  assert.ok(regionProgress(before) > 0 && regionProgress(before) < 1);
  env.fail = new TypeError('Failed to fetch');
  const next = create();
  await next.open();
  assert.equal(region(next, 'hessen')!.load!.wait, 'paused');
  await next.resume('hessen');
  await until(next, () => region(next, 'hessen')!.load?.wait === 'offline');
  env.fail = null;
  await until(next, () => !!region(next, 'hessen')!.ready);
  assert.ok(complete(HESSEN));
});

it('asks before using mobile data and stops when the space is not enough', async () => {
  const { env, create } = setup();
  env.metered = true;
  const store = create();
  await store.download([hessen], list);
  await until(store, () => region(store, 'hessen')?.load?.wait === 'metered');
  await store.resume('world', { metered: true });
  env.free = 0;
  await store.resume('hessen', { metered: true });
  await until(store, () => region(store, 'hessen')?.load?.wait === 'space');
});

it('keeps the old file until the update is complete, and reports what the server refuses', async () => {
  const { env, disk, create } = setup();
  const store = create();
  await store.download([hessen], list);
  await until(store, () => !!region(store, 'hessen')?.ready);
  env.fail = new RegionRequestError(404);
  await store.download([{ ...hessen, build: { version: '20270101', bytes: 10 } }], list);
  await until(store, () => region(store, 'hessen')?.load?.wait === 'failed');
  assert.equal(region(store, 'hessen')!.ready!.version, '20261227');
  env.fail = null;
  await store.resume('hessen');
  await until(store, () => region(store, 'hessen')?.ready?.version === '20270101');
  await new Promise((resolve) => setTimeout(resolve, 5));
  assert.deepEqual([...disk.keys()].sort(), ['hessen-20270101.pmtiles', 'world-20261227.pmtiles']);
});

it('deletes a region while it loads, and the overview with the last one', async () => {
  const { env, disk, create } = setup();
  const store = create();
  await store.download([hessen, thueringen], list);
  await until(store, () => (region(store, 'hessen')?.load?.parts ?? 0) >= 1);
  await store.remove('hessen');
  assert.equal(region(store, 'hessen'), undefined);
  await until(store, () => !!region(store, 'thueringen')?.ready);
  assert.ok(![...disk.keys()].includes(HESSEN));
  await store.remove('thueringen');
  assert.deepEqual([store.get().regions.length, disk.size, env.index], [0, 0, '[]']);
});

it('draws the standard map from the app itself, and natively every region with its own source', () => {
  const basemap = bundledOsmBasemap({ assets: 'https://x/map-assets', source: { type: 'vector', tiles: ['t'] } });
  const online = basemap.style('light');
  assert.ok(typeof online !== 'string' && !JSON.stringify(online).includes('__TILEJSON_DOMAIN__'));
  const regions = ['world', 'hessen', 'thueringen'].map((id) => ({ id, url: `pmtiles://${id}` }));
  for (const theme of ['light', 'dark'] as const) {
    const style = regionOsmStyle({ assets: 'asset://map-assets', theme, regions });
    assert.equal(new Set(style.layers.map((l) => l.id)).size, style.layers.length);
    for (const layer of style.layers) {
      if (!('source' in layer)) continue;
      assert.ok(style.sources[layer.source as string], layer.id);
      if (layer.id.endsWith(':world')) assert.ok(layer.maxzoom! <= 6);
      else assert.ok(layer.minzoom! >= 6);
    }
  }
});
