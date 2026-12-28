import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmod, mkdir, readdir, readFile, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { arch, availableParallelism, loadavg } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';
import { manifestOf, readState, regionFile, writeState, type RegionState } from './store.js';
import { regionTree, WORLD_REGION, type GeofabrikIndex } from './tree.js';

const run = promisify(execFile);
const DAY = 24 * 60 * 60 * 1000;

/** The source index as it was loaded; extracts follow its full outlines, not the simplified ones of the list. */
const INDEX_FILE = 'geofabrik.json';

const INDEX_URL = 'https://download.geofabrik.de/index-v1.json';
const PLANET_HOST = 'https://btrfs.openfreemap.com/';
const TOOL = {
  version: '1.31.2',
  arm64: 'f8bd47e7ea866863489cad588fbaf2f31f42e5821f7a03f009b3769f05801cb1',
  x64: '3ed7dbf4ec2e6dfe5e25b6f70d1ffc932729f93c86db353bf514dd71010a312f',
};
const WORLD_MAX_ZOOM = 5;

export type RegionWorkerOptions = {
  dir: string;
  /** Regions (or groups) built first, in this order. */
  first?: readonly string[];
  /** Rebuild a region when its data is older. Default 90 days: the source is a free service. */
  maxAgeDays?: number;
  /** Never fill the disk below this. Default 150 GB. */
  minFreeBytes?: number;
  /** While someone holds this lock (`flock`), no build starts, e.g. the lock of the CI runner. */
  busyLock?: string;
  log?: (line: string) => void;
  signal?: AbortSignal;
};

/** Next region to build: missing ones by priority, then the oldest that is out of date. */
export function nextRegion(state: RegionState, first: readonly string[], maxAgeDays: number, now: number): string | null {
  const parents = new Map(state.tree.map((r) => [r.id, r.parent]));
  const rank = (id: string): number => {
    if (id === WORLD_REGION) return -1;
    for (let at: string | null | undefined = id; at; at = parents.get(at)) {
      const index = first.indexOf(at);
      if (index >= 0) return index;
    }
    return first.length;
  };
  const waits = (id: string) => (state.failed[id] ? Date.parse(state.failed[id].at) > now : false);
  const candidates = state.tree.filter((r) => (r.id === WORLD_REGION || r.area) && !waits(r.id)).map((r) => r.id);
  const missing = candidates.filter((id) => !state.builds[id]).sort((a, b) => rank(a) - rank(b));
  if (missing.length) return missing[0]!;
  const age = (id: string) => now - Date.parse(state.builds[id]!.builtAt);
  return candidates.filter((id) => age(id) > maxAgeDays * DAY).sort((a, b) => age(b) - age(a))[0] ?? null;
}

/** Newest planet file in the list of the source, e.g. `areas/planet/20261227_080001_pt/tiles.pmtiles`. */
export function newestPlanet(files: string): { path: string; version: string } | null {
  const found = [...files.matchAll(/areas\/planet\/(\d{8})_\d+_pt\/tiles\.pmtiles\b/g)].sort((a, b) => (a[0] < b[0] ? 1 : -1))[0];
  return found ? { path: found[0], version: found[1]! } : null;
}

/**
 * Builds one region after the other, forever, at the lowest priority. Everything is kept in `dir`; it can be deleted
 * and is then built again.
 */
export async function runRegionWorker(options: RegionWorkerOptions): Promise<void> {
  const { dir, first = [], maxAgeDays = 90, minFreeBytes = 150e9, busyLock, signal } = options;
  const log = options.log ?? (() => undefined);
  await mkdir(dir, { recursive: true });
  // Left over from a build that was interrupted.
  for (const name of await readdir(dir)) if (name.endsWith('.tmp')) await rm(join(dir, name), { force: true });
  while (!signal?.aborted) {
    const wait = await step().catch((error: unknown) => {
      if (!signal?.aborted) log(`map-regions: ${message(error)}`);
      return 15 * 60_000;
    });
    await sleep(wait, undefined, { signal }).catch(() => undefined);
  }

  /** One step; returns how long to wait before the next. */
  async function step(): Promise<number> {
    if (await busy()) return 60_000;
    const state = await readState(dir);
    await dropOld(state);
    if (!state.treeAt || Date.now() - Date.parse(state.treeAt) > maxAgeDays * DAY) {
      const text = await (await get(INDEX_URL)).text();
      state.tree = regionTree(JSON.parse(text) as GeofabrikIndex);
      await writeFile(join(dir, INDEX_FILE), text);
      state.treeAt = new Date().toISOString();
      await writeState(dir, state);
      log(`map-regions: ${state.tree.length} regions`);
    }
    const id = nextRegion(state, first, maxAgeDays, Date.now());
    if (!id) return 6 * 60 * 60_000;
    const disk = await statfs(dir);
    if (disk.bavail * disk.bsize < minFreeBytes) {
      log('map-regions: too little free space, waiting');
      return 6 * 60 * 60_000;
    }
    const started = Date.now();
    try {
      await build(state, id);
      delete state.failed[id];
      log(`map-regions: ${id} ${Math.round(state.builds[id]!.bytes / 1e6)} MB in ${Math.round((Date.now() - started) / 1000)} s`);
    } catch (error) {
      if (signal?.aborted) return 0;
      state.failed[id] = { at: new Date(Date.now() + DAY).toISOString(), error: message(error) };
      log(`map-regions: ${id} failed, next try tomorrow: ${message(error)}`);
    }
    await writeState(dir, state);
    return 5000;
  }

  async function busy(): Promise<boolean> {
    if (loadavg()[0]! > availableParallelism() * 1.5) return true;
    if (!busyLock) return false;
    return run('flock', ['--nonblock', busyLock, 'true']).then(
      () => false,
      // 1: held by someone else. Anything else (no flock, no such file) does not block.
      (error: { code?: unknown }) => error.code === 1,
    );
  }

  async function dropOld(state: RegionState): Promise<void> {
    const due = state.old.filter((entry) => Date.parse(entry.until) < Date.now());
    if (!due.length) return;
    for (const { file } of due) await Promise.all([rm(join(dir, file), { force: true }), rm(join(dir, `${file}.json`), { force: true })]);
    state.old = state.old.filter((entry) => !due.includes(entry));
    await writeState(dir, state);
  }

  async function build(state: RegionState, id: string): Promise<void> {
    const planet = newestPlanet(await (await get(`${PLANET_HOST}files.txt`)).text());
    if (!planet) throw new Error('no planet file in the list of the source');
    const file = regionFile(id, planet.version);
    const tmp = join(dir, `${file}.tmp`);
    const area = join(dir, 'area.geojson.tmp');
    const args = ['extract', PLANET_HOST + planet.path, tmp, '--download-threads=4'];
    if (id === WORLD_REGION) args.push(`--maxzoom=${WORLD_MAX_ZOOM}`);
    else {
      const index = JSON.parse(await readFile(join(dir, INDEX_FILE), 'utf8')) as GeofabrikIndex;
      const { geometry } = index.features.find((feature) => feature.properties.id === id)!;
      await writeFile(area, JSON.stringify({ type: 'Feature', properties: {}, geometry }));
      args.push(`--region=${area}`);
    }
    try {
      await tool(args);
      const manifest = await manifestOf(tmp);
      if (!manifest.bytes) throw new Error('empty file');
      await writeFile(join(dir, `${file}.json`), JSON.stringify(manifest));
      await rename(tmp, join(dir, file));
      const before = state.builds[id];
      if (before && before.version !== planet.version) {
        state.old.push({ file: regionFile(id, before.version), until: new Date(Date.now() + 14 * DAY).toISOString() });
      }
      state.builds[id] = { version: planet.version, bytes: manifest.bytes, builtAt: new Date().toISOString() };
    } finally {
      await Promise.all([rm(tmp, { force: true }), rm(area, { force: true })]);
    }
  }

  async function tool(args: string[]): Promise<void> {
    const path = await toolPath();
    await new Promise<void>((resolve, reject) => {
      const child = spawn('nice', ['-n', '19', path, ...args], { stdio: ['ignore', 'ignore', 'pipe'], signal, timeout: 6 * 60 * 60_000 });
      let tail = '';
      child.stderr.on('data', (data: Buffer) => (tail = (tail + data.toString()).slice(-500)));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`pmtiles ${code}: ${tail.trim()}`))));
    });
  }

  /** The extract tool (BSD-3) is fetched once and checked against the pinned checksum. */
  async function toolPath(): Promise<string> {
    const path = join(dir, `pmtiles-${TOOL.version}`);
    if (await readFile(`${path}.ok`).then(() => true, () => false)) return path;
    const cpu = arch() === 'arm64' ? 'arm64' : 'x64';
    const name = `go-pmtiles_${TOOL.version}_Linux_${cpu === 'x64' ? 'x86_64' : 'arm64'}.tar.gz`;
    const archive = Buffer.from(await (await get(`https://github.com/protomaps/go-pmtiles/releases/download/v${TOOL.version}/${name}`)).arrayBuffer());
    if (createHash('sha256').update(archive).digest('hex') !== TOOL[cpu]) throw new Error(`${name}: checksum differs`);
    const packed = join(dir, 'tool.tar.gz.tmp');
    await writeFile(packed, archive);
    await run('tar', ['xzf', packed, '-C', dir, 'pmtiles']);
    await rename(join(dir, 'pmtiles'), path);
    await chmod(path, 0o755);
    await writeFile(`${path}.ok`, '');
    await rm(packed, { force: true });
    return path;
  }

  async function get(url: string): Promise<Response> {
    const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5 * 60_000)]) : AbortSignal.timeout(5 * 60_000) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response;
  }
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
