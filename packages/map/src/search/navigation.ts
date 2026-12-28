/** Karte auf einen Treffer bewegen. */
import { boundsFromCoordinates } from '../geo/distance.js';
import type { LngLatInput } from '../geo/coords.js';
import type { VeitPlaceResult } from './types.js';

export type VeitSearchTarget =
  | { type: 'point'; lat: number; lng: number }
  | { type: 'bounds'; south: number; west: number; north: number; east: number };

/** Zoom für Punkttreffer. */
export const SEARCH_POINT_ZOOM = 18;

/** Ziel eines Treffers: Fläche, wenn der Dienst eine Ausdehnung liefert, sonst Punkt. */
export function searchTargetForResult(r: Pick<VeitPlaceResult, 'lat' | 'lng' | 'bbox'>): VeitSearchTarget {
  const b = r.bbox;
  if (b && (b[0] !== b[2] || b[1] !== b[3])) return { type: 'bounds', west: b[0], south: b[1], east: b[2], north: b[3] };
  return { type: 'point', lat: r.lat, lng: r.lng };
}

/** Ziel für eine Geometrie: ein Punkt bleibt Punkt, sonst Rahmen mit `paddingMeters`. */
export function searchTargetForCoordinates(coords: readonly LngLatInput[], paddingMeters = 0): VeitSearchTarget | null {
  const b = boundsFromCoordinates(coords, paddingMeters);
  if (!b) return null;
  if (b.south === b.north && b.west === b.east) return { type: 'point', lat: b.south, lng: b.west };
  return { type: 'bounds', ...b };
}
