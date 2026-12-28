import { fileKind, regionTouches, tileBounds, WORLD_REGION, type Bounds } from './regions.js';
import type { RegionStore } from './regionStore.js';
import { openTiles, type RegionTiles } from './tiles.js';

const PROTOCOL = 'veit-region';
/** Tile address for a vector source: tiles come from the regions on the device, everything else from the network. */
export const REGION_TILES = `${PROTOCOL}://{z}/{x}/{y}`;

type AddProtocol = (
  name: string,
  load: (request: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>,
) => void;

/** The part of a MapLibre map that is needed here. */
type TileMap = { getStyle(): { sources?: Record<string, { type: string; tiles?: string[] }> } | undefined; refreshTiles(source: string): void };

/**
 * Makes `REGION_TILES` work in the browser. One tile source for both cases, so nothing in the style changes when the
 * connection goes away: a tile that is on the device is always taken from there. `planet` is the TileJSON for the rest.
 */
export function registerRegionTiles(addProtocol: AddProtocol, store: RegionStore, planet: string): void {
  const archives = new Map<string, RegionTiles>();

  function archive(file: string): RegionTiles {
    let known = archives.get(file);
    if (!known) archives.set(file, (known = openTiles(file, store.read(file))));
    return known;
  }

  let online: Promise<string> | null = null;
  function onlineTiles(): Promise<string> {
    online ??= fetch(planet)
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
    const found = store
      .get()
      .regions.filter((region) => region.id === WORLD_REGION || regionTouches(region, bounds))
      // The world has no gaps at low zoom.
      .sort((a, b) => Number(b.id === WORLD_REGION) - Number(a.id === WORLD_REGION))
      .flatMap((region) => region.ready?.files ?? [])
      .map(({ file }) => file)
      .filter((file) => fileKind(file) === 'pmtiles');
    for (const file of found) {
      try {
        const tile = await archive(file).getZxy(z, x, y);
        if (tile) return tile.data;
      } catch {
        // Deleted meanwhile, or removed by the browser: the next one, or the network.
        archives.delete(file);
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
export function refreshRegionTiles(map: TileMap, store: RegionStore): () => void {
  const refresh = () => {
    for (const [id, source] of Object.entries(map.getStyle()?.sources ?? {})) {
      if (source.type === 'vector' && source.tiles?.[0] === REGION_TILES) map.refreshTiles(id);
    }
  };
  const ready = () => store.get().regions.map((region) => region.ready?.version ?? '').join();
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
