/**
 * Kacheln im Web-Mercator-Schema (XYZ, EPSG:3857). Baut auf den Helfern von `@veit/map/world3d` auf.
 */
import { tileXToLng, tileYToLat } from '../world3d/tileMath.js';
import type { GeoBounds, LngLat } from './coords.js';

/** Halber Erdumfang in Web-Mercator-Metern. */
export const WEB_MERCATOR_HALF_EXTENT_M = 20037508.342789244;
/** Größte darstellbare Breite in Web Mercator. */
export const WEB_MERCATOR_MAX_LAT = 85.05112878;

/** Rahmen einer Kachel in Grad. */
export function tileBoundsLngLat(z: number, x: number, y: number): GeoBounds {
  return { west: tileXToLng(x, z), east: tileXToLng(x + 1, z), north: tileYToLat(y, z), south: tileYToLat(y + 1, z) };
}

/** Rahmen einer Kachel in Web-Mercator-Metern (EPSG:3857), z. B. für WMS-`BBOX`. */
export function webMercatorTileBounds(z: number, x: number, y: number): GeoBounds {
  const E = WEB_MERCATOR_HALF_EXTENT_M;
  const n = 2 ** z;
  return {
    west: (x / n) * 2 * E - E,
    east: ((x + 1) / n) * 2 * E - E,
    north: E - (y / n) * 2 * E,
    south: E - ((y + 1) / n) * 2 * E,
  };
}

/** `[lng, lat]` → Web-Mercator-Meter `[x, y]`; Breite auf ±85,05° begrenzt. */
export function lngLatToWebMercator([lng, lat]: LngLat): [number, number] {
  const E = WEB_MERCATOR_HALF_EXTENT_M;
  const clamped = Math.max(-WEB_MERCATOR_MAX_LAT, Math.min(WEB_MERCATOR_MAX_LAT, lat));
  return [(lng * E) / 180, (Math.log(Math.tan(Math.PI / 4 + (clamped * Math.PI) / 360)) * E) / Math.PI];
}

/** Web-Mercator-Meter `[x, y]` → `[lng, lat]`. */
export function webMercatorToLngLat([x, y]: [number, number]): LngLat {
  const E = WEB_MERCATOR_HALF_EXTENT_M;
  return [(x * 180) / E, (Math.atan(Math.exp((y * Math.PI) / E)) * 360) / Math.PI - 90];
}

export {
  coveringTiles,
  latToTileY,
  lngToTileX,
  tileKey,
  tileLngLat,
  tileXToLng,
  tileYToLat,
  type TileId,
} from '../world3d/tileMath.js';
