import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { MapRegion } from './tree.js';

/** Files are loaded and checked in parts of this size, so an interrupted download goes on where it stopped. */
export const CHUNK_BYTES = 4 * 1024 * 1024;

/** What is built of a region. `version` is the day of the map data. */
export type RegionBuild = { version: string; bytes: number; builtAt: string };
export type RegionManifest = { bytes: number; chunkBytes: number; sha256: string[] };

export type RegionState = {
  tree: MapRegion[];
  treeAt: string | null;
  builds: Record<string, RegionBuild>;
  /** Files of earlier versions; deleted after a while, so running downloads can finish. */
  old: Array<{ file: string; until: string }>;
  /** Regions whose last build failed, with the time of the next try. */
  failed: Record<string, { at: string; error: string }>;
};

const EMPTY: RegionState = { tree: [], treeAt: null, builds: {}, old: [], failed: {} };

export const regionFile = (id: string, version: string) => `${id.replaceAll('/', '~')}-${version}.pmtiles`;

export async function readState(dir: string): Promise<RegionState> {
  try {
    return { ...EMPTY, ...(JSON.parse(await readFile(join(dir, 'state.json'), 'utf8')) as Partial<RegionState>) };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return structuredClone(EMPTY);
    throw error;
  }
}

export async function writeState(dir: string, state: RegionState): Promise<void> {
  await mkdir(dir, { recursive: true });
  const tmp = join(dir, 'state.json.tmp');
  await writeFile(tmp, JSON.stringify(state));
  await rename(tmp, join(dir, 'state.json'));
}

export async function manifestOf(path: string): Promise<RegionManifest> {
  const sha256: string[] = [];
  let hash = createHash('sha256');
  let filled = 0;
  let bytes = 0;
  for await (const data of createReadStream(path) as AsyncIterable<Buffer>) {
    bytes += data.length;
    for (let rest = data; rest.length; ) {
      const part = rest.subarray(0, CHUNK_BYTES - filled);
      hash.update(part);
      filled += part.length;
      rest = rest.subarray(part.length);
      if (filled === CHUNK_BYTES) {
        sha256.push(hash.digest('hex'));
        hash = createHash('sha256');
        filled = 0;
      }
    }
  }
  if (filled) sha256.push(hash.digest('hex'));
  return { bytes, chunkBytes: CHUNK_BYTES, sha256 };
}
