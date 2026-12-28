import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { PMTiles } from 'pmtiles';
import type { ReadBytes } from './placeIndex.js';

export type RegionTiles = PMTiles;
export const TILE_ZOOM = 14;

/** Map file of a region (PMTiles, OpenMapTiles schema). */
export function openTiles(key: string, read: ReadBytes): RegionTiles {
  return new PMTiles({
    getKey: () => key,
    getBytes: async (offset, length) => {
      const bytes = await read(offset, length);
      // The archive wants a buffer of its own, not one that holds more than the piece.
      return { data: bytes.byteLength === bytes.buffer.byteLength ? (bytes.buffer as ArrayBuffer) : new Uint8Array(bytes).buffer };
    },
  });
}

export const decodeTile = (data: ArrayBuffer | Uint8Array): VectorTile => new VectorTile(new PbfReader(data));

/** Position in tiles, with fraction. */
export function tileAt(lng: number, lat: number, zoom = TILE_ZOOM): [number, number] {
  const n = 2 ** zoom;
  return [((lng + 180) / 360) * n, ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * n];
}

export function lngLatAt(x: number, y: number, zoom = TILE_ZOOM): [number, number] {
  const n = 2 ** zoom;
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
}
