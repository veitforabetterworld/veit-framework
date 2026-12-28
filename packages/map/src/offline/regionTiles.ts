import type { Map as MapLibreMap } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { OPENFREEMAP_PLANET_SOURCE } from '../basemaps/raster.js';
import type { BrowserRegionFiles } from './browserFiles.js';
import { regionTouches, tileBounds, WORLD_REGION, type Bounds } from './regions.js';
import type { LocalRegion, RegionStore } from './regionStore.js';

const PROTOCOL = 'veit-region';
/** Tile address for a vector source: tiles come from the regions on the device, everything else from OpenFreeMap. */
export const REGION_TILES = `${PROTOCOL}://{z}/{x}/{y}`;

type AddProtocol = (
  name: string,
  load: (request: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>,
) => void;

/**
 * Makes `REGION_TILES` work in the browser. One tile source for both cases, so nothing in the style changes when the
 * connection goes away: a tile that is on the device is always taken from there.
 */
export function registerRegionTiles(addProtocol: AddProtocol, store: RegionStore, files: BrowserRegionFiles): void {
  const archives = new Map<string, PMTiles>();

  function archive({ file, chunkBytes }: { file: string; chunkBytes: number }): PMTiles {
    let known = archives.get(file);
    if (!known) {
      known = new PMTiles({ getKey: () => file, getBytes: async (offset, length) => ({ data: await files.read(file, chunkBytes, offset, length) }) });
      archives.set(file, known);
    }
    return known;
  }

  let online: Promise<string> | null = null;
  function onlineTiles(): Promise<string> {
    online ??= fetch(OPENFREEMAP_PLANET_SOURCE)
      .then(async (response) => {
        if (!response.ok) throw new Error(`tiles: ${response.status}`);
        return ((await response.json()) as { tiles: string[] }).tiles[0]!;
      })
      .catch((error: unknown) => {
        online = null;
        throw error;
      });
    return online;
  }

  async function local(z: number, x: number, y: number): Promise<ArrayBuffer | null> {
    await store.open().catch(() => undefined);
    // The outlines are simplified; a tile at the border must not be missed for that.
    const [west, south, east, north] = tileBounds(z, x, y);
    const bounds: Bounds = [west - 0.03, south - 0.03, east + 0.03, north + 0.03];
    const candidates = store.get().regions.filter((region): region is LocalRegion & Required<Pick<LocalRegion, 'ready'>> => !!region.ready);
    const found = candidates
      .filter((region) => region.id === WORLD_REGION || regionTouches(region, bounds))
      // The world has no gaps at low zoom.
      .sort((a, b) => Number(b.id === WORLD_REGION) - Number(a.id === WORLD_REGION))
      .map((region) => region.ready);
    for (const ready of found) {
      try {
        const tile = await archive(ready).getZxy(z, x, y);
        if (tile) return tile.data;
      } catch {
        // Deleted meanwhile, or removed by the browser: the next one, or the network.
        archives.delete(ready.file);
      }
    }
    return null;
  }

  addProtocol(PROTOCOL, async ({ url }, abort) => {
    const [z, x, y] = url.slice(PROTOCOL.length + 3).split('/').map(Number) as [number, number, number];
    const data = await local(z, x, y);
    if (data) return { data };
    const address = (await onlineTiles()).replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));
    const response = await fetch(address, { signal: abort.signal });
    // Without content: nothing there (sea). An error keeps the coarser tile on the map.
    if (response.status === 204 || response.status === 404) return { data: new ArrayBuffer(0) };
    if (!response.ok) throw new Error(`tile: ${response.status}`);
    return { data: await response.arrayBuffer() };
  });
}

/** Vector source of the regions for `bundledOsmBasemap`. */
export const REGION_SOURCE = { type: 'vector' as const, tiles: [REGION_TILES], maxzoom: 14 };

/** Loads tiles again that were missing: after a download, and once the device is online. Returns the cleanup. */
export function refreshRegionTiles(map: MapLibreMap, store: RegionStore): () => void {
  const refresh = () => {
    for (const [id, source] of Object.entries(map.getStyle()?.sources ?? {})) {
      if (source.type === 'vector' && source.tiles?.[0] === REGION_TILES) map.refreshTiles(id);
    }
  };
  const ready = () => store.get().regions.map((region) => region.ready?.file ?? '').join();
  let before = ready();
  const stop = store.subscribe(() => {
    const now = ready();
    if (now !== before) refresh();
    before = now;
  });
  addEventListener('online', refresh);
  return () => {
    stop();
    removeEventListener('online', refresh);
  };
}
